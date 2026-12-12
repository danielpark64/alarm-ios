// 1.6.3 "5분 후 다시"(Android 네이티브 스누즈, 요청코드 9002)가 아직 유효한지 판정하는 순수 함수.
// rescheduleAll이 스누즈를 지우지 않게 된 뒤(포그라운드 복귀만으로 스누즈가 사라지던 문제), 일정이 바뀌어
// 그 알람이 "그 근무일·그 시각"에 더 이상 울리지 않는데도 스누즈가 울리는 일이 생겼다 — 이날 끄기·하루 근무 변경(비번)·
// 시간 변경·끄기·삭제. 판정은 발화 시각을 만드는 기존 함수(getNextFireDate·workDateOfFire)를 그대로 써서 네 번째
// 발화 계산을 따로 만들지 않는다. 취소 자체는 notifications/snooze.ts cancelSnooze 한 곳에서만 한다(1.6.4부터 iOS도).
// 순수 모듈 — logic-tests(scripts/logic-tests/snooze.test.js)가 돈다.
import { Alarm, DayOverrides } from '../constants';
import { getNextFireDate, workDateOfFire, alarmLabel } from './index';

/** 네이티브가 남긴 대기 중인 스누즈 기록(AlarmModule.getPendingSnooze) */
export type PendingSnooze = {
  baseAlarmId: number;  // JS 알람 원본 id(-1이면 옛 예약 — 판정 불가)
  workDate: string;     // 근무일(YYYY-MM-DD, 야간 퇴근은 울린 날의 전날). 빈 값이면 근무일 비교를 건너뛴다
  fireAt: number;       // 원래 알람이 울린 예정 시각(ms, 분 단위). 0이면 판정 불가
};

/**
 * 스누즈를 그대로 둘지. false면 취소해야 한다.
 * 기준: 지금 일정으로 그 알람의 "fireAt 직전 이후 첫 발화"가 정확히 fireAt이고, 그 발화의 근무일이 기록된 근무일과 같은가.
 * 기록이 없거나 판정할 정보가 없으면(옛 예약) 그대로 둔다 — 지운·끈 알람은 AlarmReceiver 비활성 게이트가 따로 막는다.
 */
export function snoozeStillDue(alarm: Alarm | undefined, snooze: PendingSnooze | null | undefined, overrides: DayOverrides = {}): boolean {
  if (!snooze || snooze.baseAlarmId < 0 || !snooze.fireAt) return true;
  if (!alarm || !alarm.active) return false;
  const fire = new Date(snooze.fireAt);
  fire.setSeconds(0, 0);
  const next = getNextFireDate(alarm, overrides, new Date(fire.getTime() - 60_000));
  if (!next || next.getTime() !== fire.getTime()) return false;
  if (snooze.workDate && workDateOfFire(alarm, next, overrides) !== snooze.workDate) return false;
  return true;
}

/**
 * 시작일이 지난 '한 번' 알람을 시작 때 자동으로 끌 때, 스누즈 대기 중인 알람이면 남겨 둔다(자정 직전 스누즈).
 * snooze: Android 네이티브 기록 하나, 또는 iOS 기록·AlarmKit 카운트다운 여러 개(notifications/snooze.ts getPendingSnoozes).
 */
export function keepOnceForSnooze(alarm: Alarm, snooze: PendingSnooze | PendingSnooze[] | null | undefined): boolean {
  const list = Array.isArray(snooze) ? snooze : snooze ? [snooze] : [];
  return alarm.rm === 'once' && list.some(s => s.baseAlarmId === alarm.id);
}

// ── 1.6.4 iOS [5분 후 다시] ─────────────────────────────────────────────────────────
// iOS 26 미만·AlarmKit 거부(Expo 알림 경로 — 11-28부터 진동만 알람도 AlarmKit)는 알림 버튼으로 미룬다. Android 네이티브 스누즈처럼 원래 알람의
// {알람 id, 근무일, 울린 시각}을 기록해 두고, rescheduleAll 끝(index.ts reconcileSnooze)에서 위 snoozeStillDue로 판정한다.
// 식별자: 본 알림 `snooze_{grp_h_m | alarm_id}`, 보조 알림 `…_rep{i}`(core.ts scheduleRepSeries/cancelRepSeries 규칙 그대로).

export const IOS_SNOOZE_PREFIX = 'snooze_';

/** iOS 스누즈 기록(AsyncStorage) — id는 본 알림 식별자, targets는 같은 시각 묶음이면 여러 개 */
export type IosSnoozeRecord = { id: string; snoozeAt: number; targets: PendingSnooze[] };

/** 응답한 알림의 data → 스누즈 식별자. 스누즈를 또 미루면 같은 식별자(덮어쓴다). */
export function iosSnoozeId(data: { snoozeId?: string; groupKey?: string; alarmId?: number } | null | undefined): string | null {
  if (data?.snoozeId) return data.snoozeId;
  if (data?.groupKey) return `${IOS_SNOOZE_PREFIX}grp_${data.groupKey}`;
  if (data?.alarmId != null) return `${IOS_SNOOZE_PREFIX}alarm_${data.alarmId}`;
  return null;
}
export function isIosSnoozeNotifId(id: string): boolean { return id.startsWith(IOS_SNOOZE_PREFIX); }
/** 보조 알림 식별자(`…_rep3`) → 기록 id */
export function iosSnoozeBaseId(id: string): string { return id.replace(/_rep\d+$/, ''); }

/**
 * 원래 알람이 울린 분(ms). 받은 알림의 표시 시각에서 보조 알림 순번×간격을 빼고 분 단위로 내린다.
 * deliveredMs가 초 단위로 오는 경우(1e12 미만)도 받는다.
 */
export function iosSnoozeOrigin(deliveredMs: number, repIndex: number | undefined, intervalSec: number): number {
  let ms = deliveredMs < 1e12 ? deliveredMs * 1000 : deliveredMs;
  ms -= (repIndex ?? 0) * intervalSec * 1000;
  const d = new Date(ms);
  d.setSeconds(0, 0);
  return d.getTime();
}

/** 미룬 알람들의 판정 대상 — 지금 목록에 없는(지운) 알람은 뺀다. 근무일은 발화 시각에서 거꾸로(야간 퇴근 = 전날). */
export function iosSnoozeTargets(alarms: Alarm[], ids: number[], fireAt: number, overrides: DayOverrides = {}): PendingSnooze[] {
  const out: PendingSnooze[] = [];
  for (const id of ids) {
    const a = alarms.find(x => x.id === id);
    if (a) out.push({ baseAlarmId: a.id, workDate: workDateOfFire(a, new Date(fireAt), overrides), fireAt });
  }
  return out;
}

/** iOS 스누즈를 그대로 둘지 — 같은 시각 묶음이면 하나라도 그대로 울리면 유지. 대상이 없으면 취소. */
export function iosSnoozeStillDue(alarms: Alarm[], rec: IosSnoozeRecord, overrides: DayOverrides = {}): boolean {
  if (!rec?.targets?.length) return false;
  return rec.targets.some(s => snoozeStillDue(alarms.find(a => a.id === s.baseAlarmId), s, overrides));
}

/** 울리고 나서 ringMs가 지난 기록 — 정리한다(대기 알림은 이미 다 울렸다) */
export function iosSnoozeExpired(rec: IosSnoozeRecord, now: number, ringMs: number): boolean {
  return now > rec.snoozeAt + ringMs;
}

// ── iOS 26+ AlarmKit [5분 후 다시](카운트다운) ─────────────────────────────────────────
// AlarmKit은 [5분 후 다시]를 누르면 시스템이 카운트다운 뒤 다시 울린다(앱 코드 없음). rescheduleAll의 cancelAllAlarmKit은
// 켜진 알람의 울림·카운트다운을 남기는데, 그 사이 일정이 바뀌었으면(이날 끄기·하루 근무 변경·시간 변경) 남기면 안 된다.

/** AlarmKit 목록 한 줄(alarmkit.ts listAlarmKit) — when: 날짜 예약이면 ms, 요일 반복이면 "weekly HH:MM" */
export type AlarmKitEntry = { id?: string; alarmId: number; state: string; when?: number | string | null };

/** 그 AlarmKit 예약이 원래 울린 시각(ms, 분 단위). 요일 반복은 지금보다 앞선 가장 가까운 그 시각. 모르면 0. */
export function alarmKitFireAt(when: number | string | null | undefined, now: number): number {
  if (typeof when === 'number') { const d = new Date(when); d.setSeconds(0, 0); return d.getTime(); }
  const m = /(\d{1,2}):(\d{2})/.exec(String(when ?? ''));
  if (!m) return 0;
  const d = new Date(now);
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  if (d.getTime() > now) d.setDate(d.getDate() - 1);
  return d.getTime();
}

const AK_SNOOZING = new Set(['countdown', 'paused']);

/**
 * cancelAllAlarmKit에 넘길 "남길 알람 id" — 켜진 알람 중, 카운트다운(다시 울림 대기) 예약이 바뀐 일정에서 더는 유효하지 않은 알람은 뺀다.
 * 울리는 중(alerting)은 판정하지 않고 남긴다(사용자가 지금 보고 있다).
 */
export function alarmKitKeepIds(alarms: Alarm[], entries: AlarmKitEntry[], overrides: DayOverrides, now: number): number[] {
  const drop = new Set<number>();
  for (const e of entries) {
    if (!AK_SNOOZING.has(e.state) || e.alarmId < 0) continue;
    const alarm = alarms.find(a => a.id === e.alarmId);
    if (!snoozeStillDue(alarm, { baseAlarmId: e.alarmId, workDate: '', fireAt: alarmKitFireAt(e.when, now) }, overrides)) drop.add(e.alarmId);
  }
  return alarms.filter(a => a.active && !drop.has(a.id)).map(a => a.id);
}

// ── 1.6.6 iOS '한 번' 알람 — 울린 날 바로 꺼짐으로 ─────────────────────────────────────
// AlarmKit은 시스템이 울리고 끄므로 앱은 끈 사실을 모른다 → 예전엔 다음 날 앱을 열 때(sd < 오늘)에야 꺼져, 울린 날 목록에 켜짐으로 남았다.
// 앱 시작·포그라운드 복귀 때(useAlarms retireFiredOnceIos) 이 판정으로 끈다. Android는 네이티브 끄기 뒷정리(afterNativeStop)가 이미 끈다.

/**
 * 울리고 끝난 '한 번' 알람 id. 조건:
 *  ① rm==='once'·켜짐·시작일 있음, 지금 일정으로 그 날짜·시각에 실제로 울리게 돼 있었다(이날 끄기 등으로 안 울린 날은 제외 — 다음 날 정리).
 *  ② 발화 시각이 지났다 — Expo 경로(iOS 26 미만·AlarmKit 거부)는 보조 알림이 다 울릴 시간(expoRingMs)까지 기다린다.
 *  ③ AlarmKit 경로면 그 알람의 AlarmKit 예약이 하나도 남지 않았다(울리는 중·다시 울림 대기·아직 예약됨이면 건드리지 않는다).
 *  ④ 스누즈 대기(keepOnceForSnooze)가 아니다.
 */
export function firedOnceAlarmIds(
  alarms: Alarm[],
  o: { now: number; viaAlarmKit: boolean; entries: AlarmKitEntry[] | null; snoozes: PendingSnooze[]; overrides?: DayOverrides; expoRingMs: number },
): number[] {
  // AlarmKit 목록을 못 읽었으면(null, 검사반 W4) 울리는 중인지 알 수 없다 — 아무것도 끄지 않고 다음 판정(앱 복귀·다음 시작)에 맡긴다
  if (o.viaAlarmKit && o.entries === null) return [];
  const entries = o.entries ?? [];
  const out: number[] = [];
  for (const a of alarms) {
    if (a.rm !== 'once' || !a.active || !a.sd) continue;
    const [y, m, d] = a.sd.split('-').map(Number);
    const fire = new Date(y, m - 1, d, a.hour, a.min, 0, 0).getTime();
    if (!Number.isFinite(fire)) continue;
    const next = getNextFireDate(a, o.overrides ?? {}, new Date(fire - 60_000));
    if (!next || next.getTime() !== fire) continue;
    if (o.now < fire + (o.viaAlarmKit ? 0 : o.expoRingMs)) continue;
    if (o.viaAlarmKit && entries.some(e => e.alarmId === a.id)) continue;
    if (keepOnceForSnooze(a, o.snoozes)) continue;
    out.push(a.id);
  }
  return out;
}

// ── 1.6.6 iOS AlarmKit 울리는 중 앱을 열 때(12-09 미니 재현) ─────────────────────────────────────
// ① 포그라운드 재예약(rescheduleAll)이 울리는 요일 반복 알람을 같은 UUID로 다시 걸면 Swift schedule()이 먼저 cancel해 울림이 끊기고
//    새 반복은 다음 주부터였다. cancelAll(keepIds)을 지나도 남는 예약은 다시 걸지 않는다(core.ts 요일 갈래가 isAlarmKitBusy로 본다).
// ② 울리는 중 앱을 열면 시스템 배너가 사라지고 앱 안에 끌 곳이 없었다 → alerting이 있으면 기존 울림 화면(AlarmRinging)을 띄운다.

/** cancelAllAlarmKit(keepIds) 뒤에도 남는 AlarmKit 예약 id(UUID) — Swift cancelAll과 같은 규칙: 예약됨이 아니고(울리는 중·다시 울림 대기·일시정지) 남길 알람 id에 속함 */
export function alarmKitSurvivorIds(entries: AlarmKitEntry[], keepIds: number[]): string[] {
  const keep = new Set(keepIds);
  return entries.filter(e => !!e.id && e.state !== 'scheduled' && keep.has(e.alarmId)).map(e => e.id as string);
}

/** 지금 울리는 중(alerting)인 AlarmKit 예약 — 앱 안 울림 화면으로 끈다. 개발 테스트 알람(alarmId -1)도 포함(울리면 끌 수 있어야 한다). */
export function alarmKitAlerting(entries: AlarmKitEntry[]): AlarmKitEntry[] {
  return entries.filter(e => e.state === 'alerting' && !!e.id);
}

/** 앱 안 울림 화면에 넘길 값 — 이름(겹치면 · 로 묶음, 목록에 없는 알람은 뺌), 근무일(첫 알람), 끌 예약 id·알람 id. 울리는 것이 없으면 null. */
export function alarmKitRingState(alarms: Alarm[], alerting: AlarmKitEntry[], overrides: DayOverrides, now: number):
  { title: string; workDate?: string; ids: string[]; alarmIds: number[] } | null {
  if (!alerting.length) return null;
  const owners = alerting.map(e => alarms.find(a => a.id === e.alarmId)).filter(Boolean) as Alarm[];
  const names = Array.from(new Set(owners.map(a => alarmLabel(a))));
  const first = alerting.find(e => owners.some(a => a.id === e.alarmId));
  const owner = first ? owners.find(a => a.id === first.alarmId) : undefined;
  const fireAt = first ? alarmKitFireAt(first.when, now) : 0;
  return {
    title: names.join(' · '),
    workDate: owner && fireAt ? workDateOfFire(owner, new Date(fireAt), overrides) : undefined,
    ids: alerting.map(e => e.id as string),
    alarmIds: Array.from(new Set(alerting.map(e => e.alarmId).filter(id => id >= 0))),
  };
}

// ── 1.6.6 verify-fix(b644736..e245ebe) WARN 보완(12-09) ─────────────────────────────────────
/** W-a: 앱 안 [끄기]·[5분 후 다시]가 요청한 것보다 적게 처리됐는지(실패·일부 실패·개수를 못 받음) — 그러면 AlarmKit 목록을 다시 읽어
 *  아직 울리는 것이 있으면 카드를 다시 띄운다(카드만 사라진 채 계속 울리면 끌 곳이 없다 — 알람-맨앞.md). */
export function alarmKitActionIncomplete(requested: number, done: number | null | undefined): boolean {
  if (requested <= 0) return false;
  return typeof done !== 'number' || done < requested;
}

/** W-b: 울림이 모두 끝났는지 — 울리는 중·다시 울림 대기·일시정지가 하나도 없으면 true. 이때만 미뤄 둔 재예약을 이벤트에서 한 번 돌린다
 *  (울리는 중에 재예약하면 그 예약을 다시 건너뛰어 또 미뤄진다). */
export function alarmKitSettled(entries: AlarmKitEntry[]): boolean {
  return entries.every(e => e.state === 'scheduled');
}
