import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { Alarm, DayOverrides, ShiftPeriod, IOS_REP_INTERVAL_SEC, ANDROID_REP_COUNT, REP_MAX, notifSoundFor, normalizeTone, groupTone, crescendoOn } from '../../constants';
import { getType, pad, getNextFireDate, lunarToSolarDatesInYear, monthlyFiresOn, effectiveShift, effectiveTime, dayWorkFor, isOverridableAlarm, isHolidaySkipped, skipsStatutoryHoliday, overnightFrom, alarmLabel, workDateOfFire } from '../index';
import { isStatutoryHoliday } from '../../constants/holidays';
import { roleLabel } from '../workPattern';
import { scheduleNative } from './android';
import { weekdaySlotId, mainNativeId } from './alarmIds';
import { isStaleGen } from './rescheduleGen';
import { usesAlarmKit, alarmKitUuid } from '../alarmkitRoute';
import { groupRepPlan, repSlots, ringTimeOn, ringBody, repSlotsToCancel, scheduledTriggerAt } from '../repGuard';
import { isAlarmKitMode, scheduleAlarmKitDate, scheduleAlarmKitWeekly, isAlarmKitBusy } from './alarmkit';
import { getAlarmDefaults } from '../../hooks/useAlarmDefaults';
// ⚠️ 이 파일엔 지역 변수 t(시각 객체)가 있어 번역 함수는 tr로 가져온다
import { t as tr } from '../../i18n/translate';

function getVibrationPattern(vib: string): number[] | undefined {
  if (vib === 'none') return undefined;
  return [0, 200, 150, 200, 150, 200];
}

// 알림 소리 — ⚠️ iOS는 소리가 없는 알림엔 진동도 하지 않는다(진동은 소리 재생에 붙어 온다).
// 그래서 "진동만"은 iOS에서 0.5초 무음 파일(silent_short.wav)을 소리로 붙여 iOS가 "소리를 재생했다"고
// 보고 진동을 울리게 한다 — 실제 소리는 안 난다(2026-10-10, 진동만 모드가 iOS에서 무음 배너로만 뜨던 문제).
// Android는 vibrate 패턴을 따로 주므로 소리 없음 = undefined 그대로.
// tone: 알람마다 고른 소리(2026-11-23) — 파일 이름은 constants/alarmTones.ts 한 곳에서만 정한다.
export function notifSound(soundOn: boolean, tone?: unknown): string | boolean | undefined {
  return notifSoundFor(Platform.OS, soundOn, tone, __DEV__);
}
// iOS 시간 민감 알림 — 집중 모드·방해금지를 뚫고 뜬다(app.entitlements time-sensitive 필요).
const iosInterruption: Partial<Notifications.NotificationContentInput> =
  Platform.OS === 'ios' ? { interruptionLevel: 'timeSensitive' } : {};

function makeId(alarmId: number, suffix: string): string {
  return `alarm_${alarmId}_${suffix}`;
}

function nextJsWeekday(h: number, m: number, jsDay: number): Date {
  const now = new Date();
  const d = new Date(); d.setHours(h, m, 0, 0);
  let diff = (jsDay - now.getDay() + 7) % 7;
  if (diff === 0 && d <= now) diff = 7;
  d.setDate(d.getDate() + diff);
  return d;
}
function appDayToCalendar(d: number): number { return d === 6 ? 1 : d + 2; }
function appDayToJs(d: number): number       { return d === 6 ? 0 : d + 1; }

// ── 근무 시간대 로테이션(rm==='pattern') 전용 경로 — 날짜마다 시각/라벨이 달라서
// 일반 알람처럼 title/bodyText를 루프 밖에서 한 번만 계산할 수 없다. 세그먼트가 바뀌지
// 않는 일반 알람 경로(아래 scheduleAlarmTriggers 본문)는 이 분기와 완전히 분리해서
// 한 글자도 건드리지 않는다 — 가장 많이 테스트된 영역이라 회귀 위험을 최소화하기 위함.
async function schedulePatternAlarmTriggers(alarm: Alarm, overrides: DayOverrides, threadIdentifier?: string, gen?: number) {
  const type    = getType(alarm.typeId);
  const soundOn = alarm.snd === 'default';
  const vibOn   = alarm.vib === 'pulse';
  const volume  = getAlarmDefaults().volume;
  const role    = alarm.groupRole ?? 'commute';
  const tone    = normalizeTone(alarm.tone);
  const cres    = crescendoOn(alarm);
  // iOS 26+ AlarmKit 경로 — 발화일 계산(override·skips·dayOffset)은 아래 루프 그대로 쓰고, 마지막 예약만 AlarmKit으로 건다.
  const viaAK   = usesAlarmKit(alarm, isAlarmKitMode());

  const p2 = (n: number) => String(n).padStart(2, '0');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  let nativeIdx = 0;
  // ds는 "근무일"이다. 퇴근 알람은 어제 근무일(i=-1)부터 본다 — 어젯밤 야간 근무의 퇴근이 오늘 아침에
  // 울려야 하기 때문(overnightFrom). 네이티브 슬롯은 알람당 14개(cancelNativeAlarms가 idx 0~13만 지움)라
  // 15번째가 생기지 않게 nativeIdx로 끊는다.
  for (let i = overnightFrom(alarm); i < 14 && nativeIdx < 14; i++) {
    const date = new Date(today); date.setDate(today.getDate() + i);
    const ds = `${date.getFullYear()}-${p2(date.getMonth()+1)}-${p2(date.getDate())}`;
    if (alarm.sd && ds < alarm.sd) continue;

    // 하루 근무 변경(dayOverride)이 있으면 그날의 기존 판정(세그먼트/휴식/skips)을 전부 대체한다.
    // 없으면(dw===null) 지금까지와 똑같이 skips→effectiveShift/effectiveTime 순으로 판정한다.
    // ⚠️ "이날만 끄기(skips)"는 override가 없을 때만 확인한다 — 날짜기반 루프(아래
    // scheduleAlarmTriggers 본문)도 반드시 같은 우선순위(override > skips)를 따라야 한다.
    // 한쪽만 순서가 다르면 "달력엔 대근인데 이 알람만 안 울린다" 같은 불일치가 생긴다.
    const dw = dayWorkFor(alarm, overrides[ds]);
    let shiftInfo: { shift: ShiftPeriod; shiftCustom?: string } | null;
    let t: { hour: number; min: number; dayOffset?: number } | null;
    if (dw) {
      if (!dw.fires) continue;
      t = dw.time ? { ...dw.time, dayOffset: dw.dayOffset } : null;
      if (!t) continue;
      shiftInfo = dw.shift ? { shift: dw.shift } : effectiveShift(alarm, ds);
    } else {
      if (alarm.skips?.includes(ds)) continue; // 이날만 끄기
      shiftInfo = effectiveShift(alarm, ds); // 휴식일이면 null
      if (!shiftInfo) continue;
      t = effectiveTime(alarm, ds); // 이 역할(퇴근 등)이 이 세그먼트에 없으면 null
      if (!t) continue;
    }

    const ft = new Date(date); ft.setHours(t.hour, t.min, 0, 0);
    if (t.dayOffset) ft.setDate(ft.getDate() + t.dayOffset); // 자정 넘는 근무의 퇴근 — 근무일 다음 날
    if (ft <= new Date()) continue;

    const title    = `${type.icon} ${shiftInfo ? roleLabel(shiftInfo, role) : tr(type.label)}`;
    const bodyText = tr('{time} 알람', { time: `${pad(t.hour)}:${pad(t.min)}` });
    const content = {
      title, body: bodyText,
      sound: notifSound(soundOn, tone),
      vibrate: getVibrationPattern(alarm.vib),
      // ⚠️ pattern 알람은 groupKey를 넣지 않는다 — 보조 알림이 그룹(grp_*)이 아니라 알람별(alarm_{id}_rep*)로
      // 걸리므로, 응답 리스너가 groupKey 분기로 가면 엉뚱한 식별자를 취소하고 실제 보조 알림은 남는다.
      data: { alarmId: alarm.id, rm: alarm.rm, tone },
      categoryIdentifier: 'alarm',
      ...iosInterruption,
      ...(threadIdentifier ? { threadIdentifier } : {}),
    } as Notifications.NotificationContentInput;

    if (viaAK) {
      await scheduleAlarmKitDate(alarm.id, ds, ft, title, tone, alarm.snd); // Expo 알림은 걸지 않는다(두 번 울림 방지)
    } else {
      await Notifications.scheduleNotificationAsync({
        identifier: makeId(alarm.id, `date_${ds}`),
        content,
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: ft },
      });
    }
    if (isStaleGen(gen)) return; // 더 새로운 rescheduleAll이 시작됨 — 이 호출은 여기서 멈춘다
    scheduleNative(mainNativeId(alarm.id, nativeIdx), ft, title, bodyText, 'once', t.hour, t.min, -1, soundOn, vibOn, volume, alarm.id, tone, cres, ds);
    nativeIdx++;
  }
}

// ── 메인 트리거만 예약 (rep 슬롯 제외) ────────────────────────────────
// gen: rescheduleAll이 넘기는 세대 번호 — 각 await 뒤에 isStaleGen(gen)이면 즉시 중단(rescheduleGen.ts 참고).
// 단일 알람 경로(scheduleAlarm)처럼 세대 관리 밖에서 부를 땐 생략하면 된다.
export async function scheduleAlarmTriggers(alarm: Alarm, overrides: DayOverrides = {}, threadIdentifier?: string, gen?: number) {
  if (!alarm.active) return;
  if (alarm.rm === 'pattern') {
    if (alarm.pattern?.length) await schedulePatternAlarmTriggers(alarm, overrides, threadIdentifier, gen);
    return;
  }

  const type     = getType(alarm.typeId);
  const title    = `${type.icon} ${alarmLabel(alarm)}`;
  const bodyText = tr('{time} 알람', { time: `${pad(alarm.hour)}:${pad(alarm.min)}` });
  const soundOn  = alarm.snd === 'default';
  const vibOn    = alarm.vib === 'pulse';
  const volume   = getAlarmDefaults().volume;
  const tone     = normalizeTone(alarm.tone);
  const cres     = crescendoOn(alarm);
  const viaAK    = usesAlarmKit(alarm, isAlarmKitMode()); // iOS 26+ AlarmKit 경로(로테이션 루프와 같은 판정)

  const baseContent = {
    title, body: bodyText,
    sound: notifSound(soundOn, tone),
    vibrate: getVibrationPattern(alarm.vib),
    data: { alarmId: alarm.id, rm: alarm.rm, groupKey: `${alarm.hour}_${alarm.min}`, tone },
    categoryIdentifier: 'alarm',
    ...iosInterruption,
    ...(threadIdentifier ? { threadIdentifier } : {}),
  } as Notifications.NotificationContentInput;

  // "이날만 끄기"가 예약 창(14일) 안에 있으면 요일 알람도 날짜 기반으로 전환
  // (주간 반복 트리거는 특정 날짜 하나만 뺄 수 없기 때문)
  const p2d = (n: number) => String(n).padStart(2, '0');
  const now0 = new Date();
  const todayDs = `${now0.getFullYear()}-${p2d(now0.getMonth()+1)}-${p2d(now0.getDate())}`;
  const hasUpcomingSkips = (alarm.skips ?? []).some(s => s >= todayDs);
  // 하루 근무 변경도 같은 이유로 요일 알람을 날짜 기반으로 전환시켜야 한다 — WEEKLY 트리거는
  // 특정 날짜 하나만 골라 시각을 바꾸거나 끌 수 없다. isOverridableAlarm이 아니면(운동·식사 등)
  // override가 있어도 이 알람과 무관하므로 전환하지 않는다.
  const end13 = new Date(now0); end13.setDate(end13.getDate() + 13);
  const end13Ds = `${end13.getFullYear()}-${p2d(end13.getMonth()+1)}-${p2d(end13.getDate())}`;
  // 퇴근 알람은 어제 날짜의 override도 본다 — 어제 야간으로 넣은 대근·특근의 퇴근이 오늘 아침이라,
  // 어제 것을 빼면 WEEKLY 경로로 내려가 그 퇴근 알람이 예약되지 않는다.
  const yday = new Date(now0); yday.setDate(yday.getDate() + overnightFrom(alarm));
  const fromDs = `${yday.getFullYear()}-${p2d(yday.getMonth()+1)}-${p2d(yday.getDate())}`;
  const hasUpcomingOverride = isOverridableAlarm(alarm)
    && Object.keys(overrides).some(ds => ds >= fromDs && ds <= end13Ds);
  // 법정공휴일도 같은 이유로 날짜 기반 전환이 필요한데, 이쪽은 이유가 하나 더 있다.
  // ⚠️ 네이티브(AlarmScheduling.nextWeeklyTrigger)는 recurrence='weekly' 예약을 JS와 무관하게
  // 자체 재계산해서 발화 때마다 스스로 다음 주를 다시 잡는다(AlarmReceiver). 그래서 WEEKLY
  // 경로로 내려보내면 JS에서 아무리 공휴일을 걸러도 네이티브 알람이 그대로 울린다.
  // 날짜 기반('once')으로 내려보내야 공휴일이 실제로 빠진다.
  // 그 알람이 울리는 요일과 겹치는 공휴일만 센다 — 안 그러면 주말에만 걸린 공휴일 때문에
  // 평일 알람까지 불필요하게 14일 창 방식으로 바뀐다.
  const hasUpcomingHoliday = skipsStatutoryHoliday(alarm) && (() => {
    for (let i = 0; i < 14; i++) {
      const d = new Date(now0); d.setDate(d.getDate() + i);
      const ds = `${d.getFullYear()}-${p2d(d.getMonth()+1)}-${p2d(d.getDate())}`;
      const dow = (d.getDay() + 6) % 7; // 0=월 ~ 6=일
      if (!(alarm.days || []).includes(dow)) continue;
      if (isStatutoryHoliday(ds)) return true;
    }
    return false;
  })();

  // ── wdcustom (요일 선택) ──────────────────────────────────────────
  if (alarm.rm === 'wdcustom' && alarm.days.length > 0 && !hasUpcomingSkips && !hasUpcomingOverride && !hasUpcomingHoliday) {
    // AlarmKit은 요일 반복을 한 건(.relative weekly)으로 건다 — Expo WEEKLY처럼 앱을 안 열어도 끝없이 반복된다.
    if (viaAK) {
      // 1.6.6(12-09): 같은 요일 예약이 지금 울리는 중·다시 울림 대기면 다시 걸지 않는다 — 다시 걸면 Swift가 먼저 cancel해
      // 울림이 끊기고 새 반복은 다음 주부터였다(앱을 열면 울리던 알람이 꺼짐). 바뀐 설정은 울림이 끝난 뒤 재예약에서 반영(isAlarmKitBusy 주석).
      if (isAlarmKitBusy(alarmKitUuid(alarm.id, 'weekly'))) return;
      await scheduleAlarmKitWeekly(alarm.id, alarm.days, alarm.hour, alarm.min, title, tone, alarm.snd);
      return;
    }
    const iw = (d: number) => (d + 2) % 7 || 7;
    for (const d of alarm.days) {
      await Notifications.scheduleNotificationAsync({
        identifier: makeId(alarm.id, `cwd${d}`),
        content: baseContent,
        trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: iw(d), hour: alarm.hour, minute: alarm.min },
      });
      if (isStaleGen(gen)) return;
      scheduleNative(weekdaySlotId(alarm.id, d), nextJsWeekday(alarm.hour, alarm.min, appDayToJs(d)), title, bodyText, 'weekly', alarm.hour, alarm.min, appDayToCalendar(d), soundOn, vibOn, volume, alarm.id, tone, cres);
    }
    return;
  }

  // ── 날짜 기반 (once / cycle / rest) ──────────────────────────────
  const p2 = (n: number) => String(n).padStart(2, '0');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  let nativeIdx = 0;
  // 퇴근 알람은 어제 근무일(i=-1)부터 — 로테이션 루프와 같은 이유(overnightFrom). 어제 날짜에서 실제로
  // 예약되는 건 "자정 넘는 override 퇴근"뿐이고, 나머지는 발화 시각이 이미 지나 아래 ft<=now에서 걸러진다.
  for (let i = overnightFrom(alarm); i < 14 && nativeIdx < 14; i++) {
    const date = new Date(today); date.setDate(today.getDate() + i);
    const ds = `${date.getFullYear()}-${p2(date.getMonth()+1)}-${p2(date.getDate())}`;
    if (alarm.sd && ds < alarm.sd) continue;
    let fires = false;
    if (alarm.rm === 'once') fires = ds === alarm.sd;
    else if (alarm.rm === 'wdcustom') {
      const dow = (date.getDay() + 6) % 7; // 0=월 ~ 6=일
      fires = (alarm.days || []).includes(dow);
    }
    else if (alarm.rm === 'cycle') {
      const s = new Date(alarm.sd || ds); s.setHours(0,0,0,0);
      const d = Math.round((date.getTime() - s.getTime()) / 86400000);
      fires = d >= 0 && d % (alarm.cd || 1) === 0;
    } else if (alarm.rm === 'rest') {
      const s = new Date(alarm.sd || ds); s.setHours(0,0,0,0);
      const d = Math.round((date.getTime() - s.getTime()) / 86400000);
      const p = (alarm.cd || 2) + (alarm.rd || 1);
      fires = d >= 0 && (d % p) < (alarm.cd || 2);
    } else if (alarm.rm === 'monthly') {
      fires = monthlyFiresOn(alarm, date);
    } else if (alarm.rm === 'yearly' && alarm.sd) {
      const [, sdM, sdD] = alarm.sd.split('-').map(Number);
      if (alarm.lunar) {
        fires = lunarToSolarDatesInYear(date.getFullYear(), sdM, sdD).includes(ds);
      } else if (sdM === 2 && sdD === 29) {
        const y = date.getFullYear();
        const isLeap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
        fires = date.getMonth() === 1 && date.getDate() === (isLeap ? 29 : 28);
      } else {
        fires = date.getMonth() === sdM - 1 && date.getDate() === sdD;
      }
    }
    if (fires && alarm.skips?.includes(ds)) fires = false; // 이날만 끄기
    // 법정공휴일 — 교대근무가 아닌 출퇴근 알람만. 바로 아래 dayWorkFor가 fires를 통째로
    // 대체하므로, 공휴일에 특근/대근을 걸어둔 날은 이 줄과 무관하게 정상 발화한다.
    if (fires && isHolidaySkipped(alarm, ds)) fires = false;

    // 하루 근무 변경 — dayWorkFor는 출근/퇴근 타입이 아닌 알람이면 항상 null이라
    // 운동·식사·생일 등 나머지 알람 종류는 이 블록의 영향을 전혀 받지 않는다.
    // 있으면 위에서 계산한 fires/시각을 통째로 대체한다(연차=강제 미발화, 대근=시각 지정).
    let hh = alarm.hour, mm = alarm.min;
    const dw = dayWorkFor(alarm, overrides[ds]);
    if (dw) {
      fires = dw.fires;
      if (dw.time) { hh = dw.time.hour; mm = dw.time.min; }
    }
    if (!fires) continue;

    const ft = new Date(date); ft.setHours(hh, mm, 0, 0);
    if (dw?.dayOffset) ft.setDate(ft.getDate() + dw.dayOffset); // 자정 넘는 override 퇴근 — 근무일 다음 날
    if (ft <= new Date()) continue;

    // 본문은 그날 실제로 울리는 시각(하루 근무 변경이면 바꾼 시각, 근무일 ds 기준) — Expo·네이티브(알림 줄 9001·워치)가 같은 문구.
    // 예전엔 네이티브 본문을 원래 시각으로 묶어 뒀다(끄기 뒷정리가 본문 HH:MM으로 묶음 키를 만들었기 때문). 12-09부터 묶음 키는
    // 울린 알람 id로 찾으므로(repGuard.repGroupKeyForRing) 본문을 바꿔도 보조 알림 취소가 어긋나지 않는다.
    const dayBody = ringBody(ringTimeOn(alarm, ds, overrides));
    if (viaAK) {
      await scheduleAlarmKitDate(alarm.id, ds, ft, title, tone, alarm.snd); // Expo 알림은 걸지 않는다(두 번 울림 방지)
    } else {
      await Notifications.scheduleNotificationAsync({
        identifier: makeId(alarm.id, `date_${ds}`),
        content: dayBody === bodyText ? baseContent : { ...baseContent, body: dayBody },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: ft },
      });
    }
    if (isStaleGen(gen)) return;
    scheduleNative(mainNativeId(alarm.id, nativeIdx), ft, title, dayBody, 'once', hh, mm, -1, soundOn, vibOn, volume, alarm.id, tone, cres, ds);
    nativeIdx++;
    if (alarm.rm === 'once') break;
  }
}

// 보조 알림(`${idBase}_rep1..REP_MAX`) 전부 취소 — 그룹(grp_{h}_{m})·알람별(alarm_{id})·iOS 스누즈(snooze_*) 공용.
// 없는 식별자는 조용히 무시되므로 상한까지 돌려도 안전하다. 취소 지점이 여러 곳(응답 리스너·인앱 끄기·
// 스누즈·네이티브 끄기)이라 반드시 이 함수를 쓴다 — 예전처럼 rep1/rep2만 직접 지우면 iOS의 긴 묶음이 남는다.
// 예외 하나(검사반 W1, 12-09): Android 네이티브 AlarmService가 메인 울림 중·폰 사용 중일 때 "울릴 차례인 한 칸"(grp_{시}_{분}_rep{i})만
// 직접 지운다(scheduleExpoRepGuard 주석) — 묶음 전체를 지우는 길은 여전히 이 함수뿐이다.
// (1.6.4에 index.ts에서 옮겨 옴 — 예약 scheduleRepSeries와 짝으로 두고, notifications/snooze.ts가 순환 import 없이 쓰게. index.ts가 다시 내보낸다)
// dueBy(12-09 verify-fix WARN-B): 주면 그 시각까지 울릴 칸(이번 회차)만 지운다 — 판정은 repGuard.repSlotsToCancel.
// Android 네이티브 끄기 뒷정리 전용. 앱이 꺼진 채 끈 기록을 시작 재예약 뒤에 처리해도 방금 건 다음 회차 보조를 지우지 않는다.
export async function cancelRepSeries(idBase: string, dueBy?: number) {
  if (dueBy != null) {
    try {
      const all = await Notifications.getAllScheduledNotificationsAsync();
      const ids = repSlotsToCancel(all.map(n => ({ identifier: n.identifier, at: scheduledTriggerAt(n.trigger) })), idBase, dueBy);
      await Promise.all(ids.map(id => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
      return;
    } catch {} // 목록을 못 읽으면 예전처럼 전부 지운다(끈 뒤 울리는 쪽보다 덜 울리는 쪽)
  }
  await Promise.all(
    Array.from({ length: REP_MAX }, (_, i) =>
      Notifications.cancelScheduledNotificationAsync(`${idBase}_rep${i + 1}`).catch(() => {})),
  );
}

// ── 보조 알림(반복 울림) 공통 — 식별자 `${idBase}_rep{i}` (i=1..count), 간격은 플랫폼별.
// iOS: 30초 간격(소리가 30초라 끊김 없이 이어짐), Android: 60초 간격(네이티브가 이미 끌 때까지 울리므로 보조일 뿐).
// 64개 한도 검사는 하지 않는다 — iOS는 넘치면 "발화 시각이 먼 것"부터 버리는데, 보조 알림은 가장 가까운
// 알림이라 살아남고, 버려진 먼 메인 슬롯은 다음 재예약(앱 열기·알람 울림 뒤 응답) 때 다시 채워진다.
// 예전엔 "60개 넘으면 보조 포기"였는데 그건 더 중요한 쪽을 우리가 먼저 버리는 거꾸로 된 순서였다.
export async function scheduleRepSeries(
  idBase: string, base: Notifications.NotificationContentInput, data: Record<string, unknown>,
  next: Date, count: number, gen?: number,
) {
  const intervalMs = (Platform.OS === 'ios' ? IOS_REP_INTERVAL_SEC : 60) * 1000;
  // 칸(식별자·예약 시각)은 repGuard.repSlots 한 곳에서 — Android 네이티브 지킴이(AlarmService.expoRepMatchesRing)가
  // 같은 규칙(예약 시각 = 울림 시각 + repIndex × 60초, data.repIndex·alarmIds)으로 "이 울림의 칸"을 찾는다(고친버그 47)
  for (const slot of repSlots(idBase, next, count, intervalMs)) {
    if (isStaleGen(gen)) return;
    const i = slot.repIndex;
    await Notifications.scheduleNotificationAsync({
      identifier: slot.identifier,
      content: { ...base, data: { ...data, isRepeat: true, repIndex: i, isLast: i === count } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(slot.at),
      },
    });
  }
}

// ── 같은 시간대 알람 묶음 보조 알림 ───────────────────────────────────
// count: 이 묶음에 줄 보조 알림 수(rescheduleAll이 가장 가까운 묶음엔 많이, 나머지엔 적게 준다)
export async function scheduleGroupReps(group: Alarm[], overrides: DayOverrides = {}, gen?: number, count = ANDROID_REP_COUNT) {
  // AlarmKit 알람은 끌 때까지 시스템이 울리므로 보조 알림(반복 울림)을 걸지 않는다 — 걸면 끈 뒤에 Expo가 또 울린다.
  const active = group.filter(a => a.active && !usesAlarmKit(a, isAlarmKitMode()));
  if (!active.length || count <= 0) return;

  // 묶음 키(원래 시각)·기준 울림 시각(하루 근무 변경·자정 넘는 퇴근 반영)·알람 id — repGuard.groupRepPlan 한 곳에서(고친버그 47)
  const plan = groupRepPlan(active, overrides);
  if (!plan) return;
  const { gkey, next } = plan;

  // 묶음 라벨: 알람이 여러 개면 합침
  const label = active.length === 1
    ? alarmLabel(active[0])
    : active.map(a => alarmLabel(a)).join(' · ');
  const hasSound = active.some(a => a.snd === 'default');
  const hasVib   = active.some(a => a.vib === 'pulse');

  const repBase = {
    title: `⏰ ${label}`,
    // 기준 울림 시각(plan.next — 하루 근무 변경·자정 넘는 퇴근 반영)의 시각. 원래 시각을 쓰면 바꾼 날 보조 알림이 원래 시각으로 떴다(12-09)
    body: ringBody({ hour: next.getHours(), min: next.getMinutes() }),
    sound: notifSound(hasSound, groupTone(active)),
    vibrate: hasVib ? [0,200,150,200,150,200] : undefined,
    categoryIdentifier: 'alarm',
    threadIdentifier: `grp_${gkey}`,
    ...iosInterruption,
  } as Notifications.NotificationContentInput;

  await scheduleRepSeries(plan.idBase, repBase, {
    // 네이티브 지킴이가 "이 울림의 칸"인지 볼 때 쓴다(울린 알람 id가 여기 있어야 지운다) — 빼지 말 것
    alarmIds: plan.alarmIds,
    // 단일 알람이면 alarmId도 넣는다 — 수신 리스너의 '한 번' 알람 마지막 보조 자동 비활성화가
    // data.alarmId를 보는데, alarmIds만 있으면 그 조건이 항상 거짓이라 불발됐다.
    alarmId: active.length === 1 ? active[0].id : undefined,
    groupKey: gkey,
    rm: active.length === 1 ? active[0].rm : 'group',
    tone: groupTone(active),
  }, next, count, gen);
}

// ── 근무표 로테이션(rm==='pattern') 알람 보조 알림 — iOS 전용 ─────────────
// 로테이션 알람은 날짜마다 시각이 달라 hour_min 묶음에 못 넣어 보조 알림이 아예 없었다(= iOS에서
// 교대 근무자의 출퇴근 알람이 한 번 30초 울리고 끝). 알람별로 다음 발화 기준 묶음을 건다.
// Android는 네이티브가 끌 때까지 울리고, 네이티브 끄기 경로의 Expo 취소(cancelExpoGroupReps — repGroupKeyForRing은 로테이션이면 null)가
// grp_* 식별자만 알기 때문에 여기 alarm_{id}_rep*는 Android에선 걸지 않는다.
export async function schedulePatternAlarmReps(alarm: Alarm, overrides: DayOverrides = {}, gen?: number, count = 0) {
  if (Platform.OS !== 'ios' || !alarm.active || count <= 0) return;
  if (usesAlarmKit(alarm, isAlarmKitMode())) return; // AlarmKit 알람엔 보조 알림 없음(scheduleGroupReps 주석)
  const next = getNextFireDate(alarm, overrides);
  if (!next) return;
  // 제목은 본 알림과 같은 규칙 — "근무일"의 근무조로 만든다(자정 넘는 퇴근은 발화일이 근무일 다음 날).
  // alarmLabel만 쓰면 본 알림은 "야간 출근"인데 30초 뒤 보조는 "출근"으로 달라진다.
  let label = alarmLabel(alarm);
  if (alarm.rm === 'pattern') {
    const ds = workDateOfFire(alarm, next, overrides);
    const dw = dayWorkFor(alarm, overrides[ds]);
    const shiftInfo = dw?.shift ? { shift: dw.shift } : effectiveShift(alarm, ds);
    // 근무조를 못 찾으면 본 알림과 같은 폴백(타입 이름)
    label = shiftInfo ? roleLabel(shiftInfo, alarm.groupRole ?? 'commute') : tr(getType(alarm.typeId).label);
  }
  const repBase = {
    title: `⏰ ${label}`,
    body: tr('{time} 알람', { time: `${pad(next.getHours())}:${pad(next.getMinutes())}` }),
    sound: notifSound(alarm.snd === 'default', alarm.tone),
    categoryIdentifier: 'alarm',
    ...iosInterruption,
  } as Notifications.NotificationContentInput;
  await scheduleRepSeries(`alarm_${alarm.id}`, repBase, { alarmId: alarm.id, rm: alarm.rm, tone: normalizeTone(alarm.tone) }, next, count, gen);
}
