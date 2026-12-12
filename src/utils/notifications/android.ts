import { Platform, NativeModules } from 'react-native';
import { mainNativeId, weekdaySlotId, repSlotId } from './alarmIds';
import type { PendingSnooze } from '../snoozeCheck';

const { AlarmModule } = NativeModules;

// baseAlarmId: JS 알람 원본 id — AlarmReceiver의 비활성 차단 게이트가 activeAlarmIds(bare id
// 목록)와 비교하는 값. requestCode(합성 슬롯 id)와 별개로 반드시 함께 넘겨야 한다.
export function scheduleNative(
  requestCode: number, triggerDate: Date,
  title: string, body: string,
  recurrence: string, hour: number, min: number, calWeekday: number,
  soundOn: boolean, vibOn: boolean, volume: number,
  baseAlarmId: number,
  // 알람 소리 id(constants/alarmTones.ts)·점점 크게 — 네이티브가 원장(AlarmStore)에도 남겨 재부팅 뒤에도 같은 소리로 울린다
  tone: string = 'default', crescendo: boolean = false,
  // 근무일(YYYY-MM-DD, 1.6.3 울림 카드의 날짜) — 야간 퇴근은 근무일 다음 날 울리므로 울린 날과 다르다. 빈 값이면 울린 날로 보인다.
  workDate: string = '',
) {
  if (Platform.OS !== 'android' || !AlarmModule) return;
  AlarmModule.scheduleAlarm(requestCode, triggerDate.getTime(), title, body, recurrence, hour, min, calWeekday, soundOn, vibOn, volume, baseAlarmId, tone, crescendo, workDate);
}

// alarmId에 연결된 모든 네이티브 AlarmManager 예약 취소 (요일 슬롯 + 날짜 슬롯 + rep 슬롯 + 스누즈)
// rep(+1분/+2분) 슬롯은 AlarmReceiver가 실제 발화 시 사용한 합성 ID(mainNativeId/weekdaySlotId)를
// 기준으로 스케줄되므로, 가능한 모든 합성 ID 기준 rep 슬롯도 함께 취소함.
// 취소 대상이 알람당 약 70개라 개별 브릿지 호출 대신 배열 1회 호출(cancelAlarms)로 묶는다 —
// rescheduleAll이 알람 변경마다 전 알람을 취소하므로 브릿지 왕복이 부하의 주범이었음.
export function cancelNativeAlarms(alarmId: number) {
  if (Platform.OS !== 'android' || !AlarmModule) return;
  const ids: number[] = [];
  // bare alarmId — 구버전 예약분 방어용 (현재 예약은 전부 합성 슬롯 id 사용;
  // weekly 재예약도 AlarmReceiver가 발화 intent의 합성 weekdaySlotId 그대로 재등록함)
  ids.push(alarmId);
  for (let i = 0; i < 10; i++) ids.push(alarmId * 100 + i);
  for (let i = 0; i < 14; i++) {
    const id = mainNativeId(alarmId, i);
    ids.push(id, repSlotId(id, 1), repSlotId(id, 2));
  }
  for (let d = 0; d < 7; d++) {
    const id = weekdaySlotId(alarmId, d);
    ids.push(repSlotId(id, 1), repSlotId(id, 2));
  }
  ids.push(repSlotId(alarmId, 1), repSlotId(alarmId, 2));
  // ⚠️ 스누즈(SNOOZE_REQUEST_CODE)는 여기서 지우지 않는다(1.6.3) — rescheduleAll이 포그라운드 복귀·알람 변경마다 모든 알람에
  // 이 함수를 부르므로, 지우면 "5분 후 다시"를 누르고 앱을 다시 열기만 해도 스누즈가 사라졌다. 지운·끈 알람의 스누즈는
  // 스누즈 예약에 실린 baseAlarmId로 AlarmReceiver의 비활성 게이트가 막고, 이날 끄기·하루 근무 변경·시간 변경처럼 알람은 켜져 있어도
  // 그 근무일·그 시각에 더는 안 울리게 된 경우는 rescheduleAll 끝의 reconcileSnooze가 snooze.ts cancelSnooze로 지운다.

  if (AlarmModule.cancelAlarms) {
    AlarmModule.cancelAlarms(ids);
  } else {
    // 구 네이티브 빌드(배치 API 없음) 폴백
    ids.forEach(id => AlarmModule.cancelAlarm(id));
  }
}

// 삭제된 알람의 잔여 네이티브 예약 정리 — rescheduleAll 끝에서 한 번 호출한다.
// rescheduleAll의 cancelNativeAlarms 루프는 "남아 있는 알람"만 돌기 때문에 삭제분은
// 취소되지 않는다. 네이티브 원장(AlarmStore)에서 baseAlarmId가 살아있는 목록에 없는
// 예약을 찾아 취소하므로, JS가 삭제 id를 따로 기억할 필요가 없다.
export function syncActiveNativeAlarms(aliveIds: number[]) {
  if (Platform.OS !== 'android' || !AlarmModule?.syncActiveAlarms) return;
  AlarmModule.syncActiveAlarms(aliveIds);
}

// ── "5분 후 다시"(네이티브 스누즈, 요청코드 9002) — 1.6.3 ──────────────────────────────
// cancelNativeAlarms는 스누즈를 지우지 않는다(위 주석). 대신 rescheduleAll 끝(index.ts reconcileSnooze)이 대기 중인 스누즈를
// 읽어(getPendingSnooze) 바뀐 일정으로 판정(utils/snoozeCheck.ts snoozeStillDue)하고, 필요하면 snooze.ts cancelSnooze로 지운다.

/** 대기 중인 스누즈 — 없거나 Android가 아니면 null */
export async function getPendingSnooze(): Promise<PendingSnooze | null> {
  if (Platform.OS !== 'android' || !AlarmModule?.getPendingSnooze) return null;
  try {
    const s = await AlarmModule.getPendingSnooze();
    if (!s) return null;
    return { baseAlarmId: s.baseAlarmId ?? -1, workDate: s.workDate ?? '', fireAt: s.fireAt ?? 0 };
  } catch { return null; }
}

/**
 * Android 네이티브 스누즈(9002)와 대기 기록을 함께 지운다. 직접 부르지 말고 notifications/snooze.ts cancelSnooze(단일 진입점,
 * 플랫폼 분기)를 쓸 것 — AlarmModule.cancelSnooze는 이 파일에서만 부른다(정적 체크).
 */
export function nativeCancelSnooze() {
  if (Platform.OS !== 'android' || !AlarmModule?.cancelSnooze) return;
  AlarmModule.cancelSnooze();
}

/** 네이티브(AlarmService)가 울리는 중이고 폰을 쓰는 중(화면 켜짐·잠금 풀림)인지 — Expo 보조 알림을 알림 줄에 올릴지 판단(고친버그 47).
 *  모르면(모듈 없음·오류) false → 예전처럼 올린다. */
export async function isNativeRingingInUse(): Promise<boolean> {
  if (Platform.OS !== 'android' || !AlarmModule?.isRingingInUse) return false;
  try { return !!(await AlarmModule.isRingingInUse()); } catch { return false; }
}
