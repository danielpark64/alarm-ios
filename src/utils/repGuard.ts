// 보조 알림(반복 울림) 계획과 "이 울림의 보조 칸" 판정 — 순수 모듈(React Native·expo import 금지, scripts/logic-tests/rep-guard.test.js가 node에서 돈다).
//
// 고친버그 47 남은 한계(12-09 사용자 결정 "1.6.6에 고침"): Android 네이티브 AlarmService는 메인이 울리는 중·폰을 쓰는 중이면
// Expo +1/+2분 보조 알림의 울릴 차례 한 칸을 지운다(scheduleExpoRepGuard). 예전엔 그 칸을 알림 본문 맨 앞 HH:MM으로 찾았는데,
// 하루 근무 변경(override)으로 시각이 바뀐 날은 본문이 원래 시각이라 보조 시각(바뀐 시각 +1분)을 원래 시각 +1분으로 계산해 못 지웠다.
// 이제는 실제 예약 정보로 찾는다 — 울림 인텐트의 triggerAt(이번 울림의 예약 시각)·baseAlarmId(JS 알람 id)와
// 보조 알림의 예약 시각·repIndex·alarmIds가 맞는 grp_* 칸만. 시각과 알람 id를 함께 보므로 같은 분에 다른 묶음 알람이 울려도 남의 칸을 안 지운다.
// ⚠️ expoRepBelongsToRing은 android AlarmService.expoRepMatchesRing(Kotlin)과 같은 규칙이어야 한다(정적 체크 W1).
import type { Alarm, DayOverrides } from '../constants';
import { ANDROID_REP_COUNT } from '../constants';
import { getNextFireDate, dayWorkFor, pad } from './index';
import { t } from '../i18n/translate';

// ── 하루 근무 변경 날 울림 문구(12-09 사용자 결정 "1.6.6에 고침") ──
// 예전엔 끄기 뒷정리가 네이티브 본문 맨 앞 HH:MM으로 보조 알림 묶음 키(grp_시_분)를 만들어서, 본문을 원래 시각으로 묶어 둬야 했다
// (22:10을 20:10으로 바꾼 날 알림 줄·워치에 "22:10 알람"). 이제 묶음 키는 울린 알람 id로 알람을 찾아 만들고(repGroupKeyForRing),
// 본문은 그날 실제로 울리는 시각으로 쓴다(ringTimeOn → ringBody).

/** 같은 시각 묶음 키 — 알람의 원래 시각("7_5"). 예약(groupRepPlan·index.ts groupRegular)과 끄기(repGroupKeyForRing)가 이것 하나만 쓴다 */
export function groupKeyOf(a: Pick<Alarm, 'hour' | 'min'>): string {
  return `${a.hour}_${a.min}`;
}

/** 근무일 ds에 이 알람이 울리는 시각 — 하루 근무 변경이 시각을 정했으면 그 시각, 아니면 원래 시각. 자정 넘는 퇴근도 근무일의 변경을 본다(발화일은 다음 날) */
export function ringTimeOn(alarm: Alarm, ds: string, overrides: DayOverrides = {}): { hour: number; min: number } {
  const dw = dayWorkFor(alarm, overrides[ds]);
  return dw?.time ? { hour: dw.time.hour, min: dw.time.min } : { hour: alarm.hour, min: alarm.min };
}

/** 울림 알림 본문("20:10 알람") — 키가 {time}으로 시작한다(9개 언어 모두 본문 맨 앞이 HH:MM) */
export function ringBody(time: { hour: number; min: number }): string {
  return t('{time} 알람', { time: `${pad(time.hour)}:${pad(time.min)}` });
}

/**
 * 네이티브로 울린 알람(baseAlarmId)을 끄거나 미룰 때 지울 Expo 보조 알림 묶음 키 — 본문이 아니라 알람 목록에서 찾는다.
 * Android 보조 알림은 로테이션이 아닌 알람의 grp_{원래 시}_{원래 분}뿐이라 로테이션·모르는 id·없는 id는 null(지울 묶음 없음).
 */
export function repGroupKeyForRing(alarms: Alarm[], baseAlarmId: number | null | undefined): string | null {
  if (baseAlarmId == null || baseAlarmId < 0) return null;
  const a = alarms.find(x => x.id === baseAlarmId);
  if (!a || a.rm === 'pattern') return null;
  return groupKeyOf(a);
}

// ── 끄기 뒷정리 — 덮어쓰인 울림과 이번 회차(12-09 verify-fix WARN-A·B) ──
// A: AlarmService는 울리는 중 새 울림이 오면 currentRinging을 덮어쓴다(같은 분 일반+로테이션, 근무 변경으로 같은 분이 된 두 묶음).
//    지금 울림의 id만 보면 덮어쓰인 일반 알람의 grp 보조가 남아 1~2분 뒤 울린다 → 네이티브가 덮어쓴 알람 id들(baseAlarmIds)을 함께 넘기고 그 전부의 묶음을 지운다.
// B: 앱이 꺼진 채 끈 기록(consumeLast*)은 시작 재예약 뒤에 처리될 수 있다 — 그때 묶음 전체를 지우면 방금 건 다음 회차 보조까지 지운다
//    → 끈 시각 기준 "이번 회차" 칸(repCancelDueBy 안에 울릴 칸)만 지운다. 이번 울림의 보조는 울린 시각 +1/+2분이고 울린 시각 ≤ 끈 시각이다.

/** 네이티브 끄기·스누즈 기록 → 처리할 알람 id(지금 울림 먼저, 덮어쓰인 것들). baseAlarmIds는 배열(이벤트) 또는 쉼표 문자열(prefs) */
export function stopRingIds(rec: { baseAlarmId?: number | null; baseAlarmIds?: unknown } | null | undefined): number[] {
  if (!rec) return [];
  const raw = rec.baseAlarmIds;
  const more = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [];
  const out: number[] = [];
  for (const v of [rec.baseAlarmId, ...more]) {
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
    if (Number.isInteger(n) && n >= 0 && !out.includes(n)) out.push(n);
  }
  return out;
}

/** 끈 울림들(지금 + 덮어쓰인 것)의 Expo 보조 묶음 키 — 중복 없이. 로테이션·모르는 id는 빠진다(repGroupKeyForRing) */
export function repGroupKeysForStop(alarms: Alarm[], ids: (number | null | undefined)[]): string[] {
  const keys: string[] = [];
  for (const id of ids) {
    const k = repGroupKeyForRing(alarms, id);
    if (k && !keys.includes(k)) keys.push(k);
  }
  return keys;
}

/** 이번 회차 보조 칸의 마지막 예약 시각 한도 — 끈 시각 + Android 보조 수 × 60초 + 여유 5초(다음 회차는 몇 시간 뒤라 안 걸린다) */
export function repCancelDueBy(stoppedAt: number): number {
  return stoppedAt + ANDROID_REP_COUNT * ANDROID_REP_INTERVAL_MS + 5_000;
}

/** Expo 예약 알림 trigger의 예약 시각(ms) — SDK·플랫폼마다 value/date/timestamp. 모르면 null */
export function scheduledTriggerAt(trigger: any): number | null {
  if (!trigger || typeof trigger !== 'object') return null;
  for (const v of [trigger.value, trigger.date, trigger.timestamp]) {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (v instanceof Date && Number.isFinite(v.getTime())) return v.getTime();
  }
  return null;
}

/**
 * 지울 보조 칸 — `${idBase}_rep{n}`만. dueBy가 있으면 그 시각까지 울릴 칸(이번 회차)만, 예약 시각을 모르면 지운다(예전처럼).
 * core.ts cancelRepSeries(단일 진입점)가 dueBy를 받을 때 이것으로 고른다.
 */
export function repSlotsToCancel(scheduled: { identifier: string; at: number | null }[], idBase: string, dueBy?: number): string[] {
  const re = new RegExp(`^${idBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}_rep\\d+$`);
  return scheduled
    .filter(n => re.test(n.identifier) && (dueBy == null || n.at == null || n.at <= dueBy))
    .map(n => n.identifier);
}

/** 같은 시각 묶음의 보조 알림 계획 — 식별자 바탕(grp_{원래 시}_{원래 분}), 기준 울림 시각(묶음에서 가장 가까운 실제 발화), 알람 id들 */
export function groupRepPlan(active: Alarm[], overrides: DayOverrides = {}): { gkey: string; idBase: string; next: Date; alarmIds: number[] } | null {
  if (!active.length) return null;
  const [first] = active;
  const gkey = groupKeyOf(first);
  const nextDates = active.map(a => getNextFireDate(a, overrides)).filter(Boolean) as Date[];
  if (!nextDates.length) return null;
  // 기준은 실제 발화 시각(하루 근무 변경·자정 넘는 퇴근 반영) — 네이티브 메인 울림의 triggerAt과 같은 값
  const next = new Date(Math.min(...nextDates.map(d => d.getTime())));
  return { gkey, idBase: `grp_${gkey}`, next, alarmIds: active.map(a => a.id) };
}

/** 보조 알림 칸들 — 식별자 `${idBase}_rep{i}`(i=1..count), 예약 시각 = 기준 + i × 간격. core.ts scheduleRepSeries가 이대로 건다 */
export function repSlots(idBase: string, next: Date, count: number, intervalMs: number): { identifier: string; repIndex: number; at: number }[] {
  return Array.from({ length: Math.max(0, count) }, (_, k) => {
    const i = k + 1;
    return { identifier: `${idBase}_rep${i}`, repIndex: i, at: next.getTime() + i * intervalMs };
  });
}

/** Android Expo 보조 알림 간격 — core.ts scheduleRepSeries·AlarmService.EXPO_REP_INTERVAL_MS와 같다 */
export const ANDROID_REP_INTERVAL_MS = 60_000;
/** 예약 시각 허용 오차 — 둘 다 초 0으로 맞춘 시각이라 사실상 같아야 한다 */
export const REP_MATCH_TOLERANCE_MS = 1_000;

/**
 * 이 보조 알림 칸이 이 울림(ring)의 것인가 — Android 네이티브 지킴이가 지워도 되는 칸인지.
 * grp_* 칸이고, 식별자 끝 번호 = repIndex, 울린 알람 id가 그 묶음(alarmIds)에 있고, 예약 시각 = 울림 예약 시각 + repIndex × 60초.
 */
export function expoRepBelongsToRing(
  rep: { identifier: string; repIndex: number; alarmIds: number[]; at: number },
  ring: { baseAlarmId: number; triggerAt: number },
): boolean {
  if (!rep.identifier.startsWith('grp_') || !rep.identifier.endsWith(`_rep${rep.repIndex}`)) return false;
  if (!(rep.repIndex >= 1) || ring.baseAlarmId < 0 || ring.triggerAt <= 0) return false;
  if (!rep.alarmIds.includes(ring.baseAlarmId)) return false;
  return Math.abs(rep.at - (ring.triggerAt + rep.repIndex * ANDROID_REP_INTERVAL_MS)) < REP_MATCH_TOLERANCE_MS;
}
