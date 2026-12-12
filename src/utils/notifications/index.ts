import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { Alarm, SNOOZE_ENABLED, DayOverrides, IOS_REP_COUNT_NEAREST, IOS_REP_COUNT_OTHERS, ANDROID_REP_COUNT } from '../../constants';
import { getNextFireDate } from '../index';
import { cancelNativeAlarms, syncActiveNativeAlarms, getPendingSnooze, isNativeRingingInUse } from './android';
import { snoozeStillDue, iosSnoozeStillDue, iosSnoozeExpired, alarmKitKeepIds, alarmKitSurvivorIds } from '../snoozeCheck';
import { scheduleAlarmTriggers, scheduleGroupReps, schedulePatternAlarmReps, cancelRepSeries } from './core';
import { cancelSnooze, cancelAllExceptSnooze, loadIosSnoozes, IOS_SNOOZE_RING_MS } from './snooze';
import { nextGen, isStaleGen } from './rescheduleGen';
import { usesAlarmKit } from '../alarmkitRoute';
import { groupKeyOf } from '../repGuard';
import { presentedToDismiss, DismissTarget, alarmCategoryActions, actionOpensApp, showRepNotification } from '../alarmResponse';
import { isAlarmKitMode, refreshAlarmKitMode, cancelAlarmKitFor, cancelAllAlarmKit, listAlarmKit, setAlarmKitBusy } from './alarmkit';
import { snoozeLabel } from '../ringCard';
import { t } from '../../i18n/translate';

Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    // 고친버그 47(1.6.6): Android 네이티브가 울리는 중 폰을 쓰는 중이면 +1/+2분 보조 알림을 올리지 않는다 —
    // 새 알림이 [알람 끄기] 줄을 밀어 그 순간 누른 자리가 본문이 됐다(showRepNotification 주석). 울림은 네이티브가 계속한다.
    const d = n.request.content.data as any;
    const isRepeat = !!d?.isRepeat;
    const show = showRepNotification(Platform.OS, isRepeat, isRepeat ? await isNativeRingingInUse() : false);
    return {
      shouldShowAlert: show, shouldPlaySound: show,
      shouldSetBadge: false, shouldShowBanner: show, shouldShowList: show,
      shouldShowInForeground: show,
    } as Notifications.NotificationBehavior;
  },
});

export async function requestNotificationPermission(): Promise<boolean> {
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') return true;
  const { status } = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: true, allowSound: true, allowCriticalAlerts: true },
  });
  return status === 'granted';
}

// alarmId 또는 그룹 alarmIds에 포함된 알림 전부 취소
export async function cancelAlarmNotifications(alarmId: number) {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all.filter(n => {
      const d = n.content.data as any;
      return d?.alarmId === alarmId ||
             (Array.isArray(d?.alarmIds) && d.alarmIds.includes(alarmId));
    }).map(n => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );
  cancelNativeAlarms(alarmId);
  await cancelAlarmKitFor(alarmId); // iOS 26+ AlarmKit 원장 — 방식과 무관하게 항상(예전 방식으로 걸린 것도 지운다)
}

export async function cancelAllNotifications() {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

// 보조 알림 전부 취소(REP_MAX까지) — 본체는 core.ts(예약 scheduleRepSeries와 짝). 쓰는 쪽은 예전처럼 여기서 가져간다.
export { cancelRepSeries };

// 네이티브로 울린 알람을 끄거나 미룰 때 그 묶음의 Expo 보조 알림 취소 — 묶음 키는 울린 알람 id로 찾는다(repGuard.repGroupKeyForRing).
// 예전엔 본문 맨 앞 HH:MM을 파싱했는데, 그래서 하루 근무 변경 날에도 본문을 원래 시각으로 둬야 했다(12-09 고침).
// dueBy: 끈 시각 기준 이번 회차 칸만(repGuard.repCancelDueBy, 12-09 WARN-B) — 없으면 묶음 전부.
export async function cancelExpoGroupReps(groupKey: string | null | undefined, dueBy?: number) {
  if (!groupKey) return;
  await cancelRepSeries(`grp_${groupKey}`, dueBy);
}

// 끈 알람의 표시된(알림 줄에 떠 있는) Expo 알림 지우기 — 1.6.2, 울림 화면에서 끈 지난 알람 알림이 알림 줄에 계속 쌓였다.
// 고르는 기준은 src/utils/alarmResponse.ts presentedToDismiss(알람 id·같은 시각 묶음만). 폰에서 지우면 워치에 브릿지된
// 같은 알림도 함께 사라진다(끈 알람이라 워치에 남을 이유가 없다). 예약된 알림은 건드리지 않는다(취소는 cancelRepSeries 몫).
export async function dismissPresentedAlarm(target: DismissTarget) {
  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    const ids = presentedToDismiss(presented.map(n => ({ identifier: n.request.identifier, data: n.request.content.data })), target);
    await Promise.all(ids.map(id => Notifications.dismissNotificationAsync(id).catch(() => {})));
  } catch {}
}

// 보조 알림(반복 울림) 묶음 전체 예약 — rescheduleAll과 refreshRepsOnly가 공유.
// 가장 가까운 묶음(또는 iOS 로테이션 알람)에는 긴 묶음(IOS_REP_COUNT_NEAREST), 나머지는 짧게.
// Android는 네이티브가 끌 때까지 울리므로 예전과 같은 +1/+2분 2개만(ANDROID_REP_COUNT).
// 반환: 끝까지 수행했으면 true, 세대가 바뀌어 중단됐으면 false.
async function scheduleAllReps(allGroups: Map<string, Alarm[]>, allPattern: Alarm[], overrides: DayOverrides, gen?: number): Promise<boolean> {
  const ios = Platform.OS === 'ios';
  // AlarmKit 알람은 보조 알림 대상이 아니다 — "가장 가까운 묶음" 계산에서도 빼야 긴 묶음이 Expo 알람에 간다.
  const expo = (a: Alarm) => !usesAlarmKit(a, isAlarmKitMode());
  const groups = new Map(Array.from(allGroups.entries()).map(([k, g]) => [k, g.filter(expo)] as [string, Alarm[]]).filter(([, g]) => g.length));
  const patternAlarms = allPattern.filter(expo);
  const nextOf = (as: Alarm[]) => Math.min(...as.map(a => getNextFireDate(a, overrides)?.getTime() ?? Infinity));
  const candidates: { key: string; next: number }[] = [
    ...Array.from(groups.entries()).map(([key, g]) => ({ key: `grp_${key}`, next: nextOf(g) })),
    ...(ios ? patternAlarms.map(a => ({ key: `alarm_${a.id}`, next: nextOf([a]) })) : []),
  ].filter(c => Number.isFinite(c.next));
  const nearestKey = candidates.length ? candidates.reduce((m, c) => (c.next < m.next ? c : m)).key : null;
  const countFor = (key: string) =>
    ios ? (key === nearestKey ? IOS_REP_COUNT_NEAREST : IOS_REP_COUNT_OTHERS) : ANDROID_REP_COUNT;

  for (const [key, group] of groups) {
    await scheduleGroupReps(group, overrides, gen, countFor(`grp_${key}`));
    if (isStaleGen(gen)) return false;
  }
  for (const alarm of patternAlarms) {
    await schedulePatternAlarmReps(alarm, overrides, gen, countFor(`alarm_${alarm.id}`));
    if (isStaleGen(gen)) return false;
  }
  return true;
}

function groupRegular(active: Alarm[]) {
  const patternAlarms = active.filter(a => a.rm === 'pattern');
  const groups = new Map<string, Alarm[]>();
  for (const a of active.filter(x => x.rm !== 'pattern')) {
    const key = groupKeyOf(a);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(a);
  }
  return { groups, patternAlarms };
}

// 보조 알림만 다시 거는 경량 경로 — 알람 응답(끄기/닫기)으로 앱이 백그라운드에서 잠깐 깨어났을 때 쓴다.
// 그 상황에서 rescheduleAll(전체 취소 → 전부 재예약)을 돌리면 iOS가 몇 초 만에 앱을 멈출 수 있어
// "취소는 됐는데 메인은 일부만 예약된" 상태로 남을 위험이 있다(앱을 안 여는 사용자는 다음 알람을
// 놓친다). 여기서는 메인 예약은 손대지 않고 보조 식별자(grp_*/alarm_*_rep*)만 지우고 다시 건다 —
// 중간에 멈춰도 잃는 건 보조 알림뿐이고, 다음 포그라운드 복귀 때 전체 재예약이 메운다.
export async function refreshRepsOnly(alarms: Alarm[], overrides: DayOverrides = {}) {
  const gen = nextGen();
  const { groups, patternAlarms } = groupRegular(alarms.filter(a => a.active));
  await Promise.all([
    ...Array.from(groups.keys()).map(key => cancelRepSeries(`grp_${key}`)),
    ...patternAlarms.map(a => cancelRepSeries(`alarm_${a.id}`)),
  ]);
  if (isStaleGen(gen)) return;
  await scheduleAllReps(groups, patternAlarms, overrides, gen);
}

// 전체 재스케줄 (같은 시간대 묶음 처리 포함)
export async function rescheduleAll(alarms: Alarm[], overrides: DayOverrides = {}) {
  // 세대 번호 — 이 호출 도중 새 rescheduleAll이 시작되면 아래 await 뒤 검사에서 즉시 중단한다
  // (자세한 배경은 rescheduleGen.ts). 취소는 멱등이라 겹쳐도 무해하고, 재예약만 마지막 호출이 맡는다.
  const gen = nextGen();
  await cancelAllExceptSnooze(); // iOS는 기록 있는 "5분 후 다시"를 남긴다(1.6.4 — 앱만 다시 열면 유지, 판정은 끝의 reconcileSnooze)
  if (isStaleGen(gen)) return;
  for (const alarm of alarms) cancelNativeAlarms(alarm.id);
  // 방식(AlarmKit/Expo)을 매번 다시 판정한다 — 설정 앱에서 권한을 바꾸거나 iOS를 올린 뒤 첫 재예약부터 따라간다.
  await refreshAlarmKitMode();
  if (isStaleGen(gen)) return;
  // AlarmKit 원장 전체 정리 — 방식과 무관하게 항상. 방식이 Expo로 바뀌었으면 AlarmKit 쪽 잔여가, 삭제된 알람이면
  // 그 id의 예약이 여기서 지워진다(Expo 쪽은 바로 위 전체 취소가 같은 역할). 켜져 있는 알람의 울림·다시 울림만 남긴다.
  // 다시 울림(카운트다운) 중인데 일정이 바뀐 알람(이날 끄기·하루 근무 변경·시간 변경)은 남기지 않는다(1.6.4 — alarmKitKeepIds).
  const akEntries = await listAlarmKit();
  if (isStaleGen(gen)) return;
  const akKeep = alarmKitKeepIds(alarms, akEntries, overrides, Date.now());
  // 1.6.6(12-09): 이 정리 뒤에도 남는 예약(울리는 중·다시 울림 대기)은 아래 예약 갈래가 다시 걸지 않는다(core.ts isAlarmKitBusy)
  setAlarmKitBusy(alarmKitSurvivorIds(akEntries, akKeep));
  await cancelAllAlarmKit(akKeep);
  if (isStaleGen(gen)) return;
  const active = alarms.filter(a => a.active);

  // 근무 시간대 로테이션 알람(rm==='pattern')은 날짜마다 시각이 달라 최상위 hour/min이
  // 첫 세그먼트 기준 레거시 값일 뿐이라, 그 값으로 hour_min 그룹핑/rep 슬롯에 묶으면
  // 실제로 무관한 알람과 잘못 묶이거나 회전 도중 반복알림이 어긋날 수 있다.
  // v1은 pattern 알람을 그룹/rep 슬롯 대상에서 제외하고 개별 스케줄링만 한다
  // (주 알람이 정확한 시각에 울리는 것 자체엔 영향 없음, +1/+2분 보조 알림만 없음).
  const { groups, patternAlarms } = groupRegular(active);

  // ── 1) 보조 알림(반복 울림) 먼저 ──────────────────────────────────────────
  // iOS는 대기 알림 64개를 넘으면 발화 시각이 먼 것부터 버리므로(순서 무관) 보조 알림은 어차피
  // 살아남지만, 중간에 중단돼도 "다음 알람의 반복 울림"부터 확보되도록 먼저 건다.
  if (!(await scheduleAllReps(groups, patternAlarms, overrides, gen))) return;

  // ── 2) 메인 트리거 ──────────────────────────────────────────────────────
  for (const alarm of patternAlarms) {
    await scheduleAlarmTriggers(alarm, overrides, undefined, gen);
    if (isStaleGen(gen)) return;
  }
  for (const [key, group] of groups) {
    // 메인 트리거 (개별, 같은 threadIdentifier로 묶음)
    for (const alarm of group) {
      await scheduleAlarmTriggers(alarm, overrides, `grp_${key}`, gen);
      if (isStaleGen(gen)) return;
    }
  }

  // 삭제된 알람의 잔여 네이티브 예약 정리 — 위 cancelNativeAlarms 루프는 "남아 있는 알람"만
  // 돌기 때문에 삭제분을 못 지운다. 반드시 재등록이 끝난 뒤에 호출해야 방금 건 예약이
  // 유령으로 오인돼 취소되지 않는다.
  syncActiveNativeAlarms(alarms.map(a => a.id));

  // 대기 중인 "5분 후 다시"가 바뀐 일정에서도 유효한지 — 아니면 취소(이날 끄기·하루 근무 변경·시간 변경·끄기·삭제)
  await reconcileSnooze(alarms, overrides, gen);
}

// 스누즈(Android 네이티브 9002)는 cancelNativeAlarms가 지우지 않는다(앱만 다시 열어도 사라지던 문제). 그래서 재예약이 끝날 때마다
// 대기 중인 스누즈를 읽어, 지금 일정으로 그 알람이 "그 근무일·그 시각"에 더는 울리지 않으면 지운다. 그대로 울리면 둔다.
// iOS Expo 스누즈(1.6.4)도 같다 — cancelAllExceptSnooze가 남긴 기록을 같은 snoozeStillDue로 판정하고, 다 울린 기록은 정리한다.
async function reconcileSnooze(alarms: Alarm[], overrides: DayOverrides, gen: number) {
  if (Platform.OS === 'ios') {
    const recs = await loadIosSnoozes();
    if (isStaleGen(gen)) return; // 더 새로운 rescheduleAll이 같은 판정을 다시 한다
    const now = Date.now();
    for (const r of recs) {
      if (iosSnoozeExpired(r, now, IOS_SNOOZE_RING_MS) || !iosSnoozeStillDue(alarms, r, overrides)) {
        await cancelSnooze(r.id);
        if (isStaleGen(gen)) return;
      }
    }
    return;
  }
  const snooze = await getPendingSnooze();
  if (isStaleGen(gen)) return; // 더 새로운 rescheduleAll이 같은 판정을 다시 한다
  if (!snooze) return;
  if (!snoozeStillDue(alarms.find(a => a.id === snooze.baseAlarmId), snooze, overrides)) cancelSnooze();
}

// 단일 알람 재스케줄 (개별 변경 시 fallback용)
export async function scheduleAlarm(alarm: Alarm, overrides: DayOverrides = {}) {
  if (!alarm.active) return;
  setAlarmKitBusy([]); // 아래 cancelAlarmNotifications가 이 알람의 AlarmKit 예약을 다 지운다 — 지난 rescheduleAll의 남은 예약 표로 건너뛰지 않게
  await cancelAlarmNotifications(alarm.id);
  await scheduleAlarmTriggers(alarm, overrides, `grp_${alarm.hour}_${alarm.min}`);
  await scheduleGroupReps([alarm], overrides, undefined, Platform.OS === 'ios' ? IOS_REP_COUNT_OTHERS : ANDROID_REP_COUNT);
}

// 알림(폰 배너/잠금화면 + 워치로 브릿지되는 것)의 액션 버튼 구성.
//
// ⚠️ 워치를 직접 테스트할 수단이 없으므로(보유 기기 없음) 여기 구성이 곧 워치 동작을 결정한다.
// 폰-워치 표준 Bluetooth 알림 브릿지는 이 알림을 그대로 워치에 띄우고, 워치에서 누른 액션이
// 그대로 이 앱의 응답 리스너로 돌아온다. 즉 아래 버튼 목록 = 워치에서 사용자가 보게 될 버튼.
export async function registerNotificationCategories() {
  // 버튼 구성은 alarmCategoryActions(순수 함수, logic-tests) 한 곳에서 — 순서·문구는 세이람과 같다: [알람 끄기, 5분 후 다시].
  // - iOS(1.6.4): [5분 후 다시]를 켠다. iOS 26 미만·AlarmKit 거부는 Expo 알림으로 울리므로(11-28부터 진동만 알람도 AlarmKit), 응답 리스너가
  //   5분 뒤 Expo 알림(+ 보조 알림)을 다시 건다(notifications/snooze.ts scheduleIosSnooze). iOS는 Doze가 없어 Expo 예약이 정확하다.
  // - Android: 알림·워치 스누즈는 계속 끈다. 그 경로는 Expo 예약만 걸고 네이티브 AlarmManager는 안 걸어서 Doze 구간에
  //   들어가면 스누즈가 안 울린다(워치에서 버튼이 크게 보여 누르기 쉬운데 가장 약한 경로). Android의 [5분 후 다시]는
  //   울림 카드·커버 화면의 네이티브 스누즈 한 길이다. SNOOZE_ENABLED(false)와 묶어 둔다.
  const titles: Record<'stop' | 'snooze', string> = { stop: t('알람 끄기'), snooze: snoozeLabel() };
  const actions = alarmCategoryActions(Platform.OS, SNOOZE_ENABLED).map(id => ({
    identifier: id, buttonTitle: titles[id],
    options: { isDestructive: false, isAuthenticationRequired: false, opensAppToForeground: actionOpensApp(Platform.OS, id) },
  }));

  if (Platform.OS === 'ios') {
    // customDismissAction: 워치/배너에서 그냥 닫기(스와이프 등)만 해도 응답 리스너가 호출되도록 함.
    // 꺼져 있으면(기본값) 단순 닫기는 이벤트가 안 와서 +1분/+2분 재알림 취소가 누락된다.
    // 워치에서의 "닫기"는 커스텀 액션이 아니라 시스템 기본 닫기인 경우가 많아 이 옵션이 필수.
    await Notifications.setNotificationCategoryAsync('alarm', actions, { customDismissAction: true });
  } else {
    // Android는 customDismissAction 옵션이 없다. 대신 네이티브 알림이 setOngoing(true)이라
    // 스와이프로 지워지지 않아, 끄기를 누르지 않고 알림만 치우는 경로 자체가 막혀 있다.
    await Notifications.setNotificationCategoryAsync('alarm', actions);
  }
}
