// 끄기 뒷정리 — 덮어쓰인 울림과 "이번 회차" 보조 알림(12-09 verify-fix WARN-A·B, 1.6.6)
// WARN-A: AlarmService는 울리는 중 새 울림이 오면 currentRinging을 덮어쓴다. 같은 분에 일반 알람이 먼저 울리고 로테이션 알람이 덮어쓴 뒤 끄면
//   baseAlarmId가 로테이션 것이라 묶음 키가 null → 일반 알람의 grp_{시}_{분}_rep1/2가 남아 1~2분 뒤 울렸다.
//   → 네이티브가 그 울림 동안 덮어쓴 알람 id들을 함께 넘기고(baseAlarmIds), JS는 그 전부의 묶음을 지운다(repGroupKeysForStop).
// WARN-B: 앱이 꺼진 채 끈 뒤 3분 안에 앱을 열면 consumeLastStopped 취소가 시작 재예약 뒤에 돌아 방금 건 다음 회차(내일) 보조를 지웠다.
//   → 취소를 "이번 회차" 칸(끈 시각 + 보조 수 × 60초 + 여유 안에 울릴 칸)으로만 한정한다(repCancelDueBy·repSlotsToCancel).
module.exports = (U, M) => {
  const G = M.repGuard;
  check('repGuard 모듈이 있다(끄기 뒷정리)', !!G);
  if (!G) return;
  for (const f of ['repGroupKeysForStop', 'repCancelDueBy', 'repSlotsToCancel', 'scheduledTriggerAt', 'stopRingIds'])
    check(`${f} 함수가 있다`, typeof G[f] === 'function');
  if (['repGroupKeysForStop', 'repCancelDueBy', 'repSlotsToCancel', 'scheduledTriggerAt', 'stopRingIds'].some(f => typeof G[f] !== 'function')) return;

  const wd = { label: '', rm: 'wdcustom', days: [0, 1, 2, 3, 4, 5, 6], snd: 'none', vib: 'pulse', active: true, cd: 2, rd: 2 };
  const reg = { ...wd, id: 1, typeId: 'exercise', hour: 7, min: 0 };
  const rot = { ...wd, id: 2, typeId: 'commute', rm: 'pattern', hour: 7, min: 0 };
  const other = { ...wd, id: 3, typeId: 'exercise', hour: 8, min: 0 };
  const alarms = [reg, rot, other];

  // ① 같은 분 일반+로테이션 — 로테이션이 덮어쓴 뒤 끔: 지금 울림(2) + 덮어쓰인 울림(1)
  check('예전 방식(현재 id만)은 null — 회귀 재현', G.repGroupKeyForRing(alarms, 2) === null);
  const k1 = G.repGroupKeysForStop(alarms, [2, 1]);
  check('덮어쓰인 일반 알람 묶음(7_0)을 지운다', JSON.stringify(k1) === '["7_0"]', JSON.stringify(k1));
  // ② 다른 시각 묶음은 안 건드린다
  check('다른 시각 묶음(8_0)은 안 지운다', !k1.includes('8_0'));
  // 일반+일반 같은 분이면 같은 묶음 하나(중복 없음)
  const reg2 = { ...wd, id: 4, typeId: 'meal', hour: 7, min: 0 };
  check('같은 분 일반+일반 = 같은 묶음 하나', JSON.stringify(G.repGroupKeysForStop([...alarms, reg2], [4, 1])) === '["7_0"]');
  // 모르는·빈 id는 무시
  check('모르는·빈 id 무시', JSON.stringify(G.repGroupKeysForStop(alarms, [-1, 999, undefined, null])) === '[]');

  // ③ 하루 근무 변경 날 — 22:10 출근(X)을 오늘만 20:10으로 바꿔 20:10 일반 알람(Y)과 같은 분에 울림. 묶음은 원래 시각이라 둘이 다르다
  const X = { ...wd, id: 11, typeId: 'commute', hour: 22, min: 10 };
  const Y = { ...wd, id: 12, typeId: 'exercise', hour: 20, min: 10 };
  const k3 = G.repGroupKeysForStop([X, Y], [12, 11]).sort();
  check('근무 변경 날 같은 분 두 묶음 모두(20_10·22_10)', JSON.stringify(k3) === '["20_10","22_10"]', JSON.stringify(k3));

  // ④ 네이티브 기록 → 끈 알람 id 목록(지금 울림 먼저, 덮어쓰인 것들, 중복·빈 값 제거)
  check('stopRingIds: 지금+덮어쓰인 것', JSON.stringify(G.stopRingIds({ baseAlarmId: 2, baseAlarmIds: [1, 2] })) === '[2,1]');
  check('stopRingIds: 쉼표 문자열(prefs)', JSON.stringify(G.stopRingIds({ baseAlarmId: 2, baseAlarmIds: '1,2' })) === '[2,1]');
  check('stopRingIds: 옛 기록(목록 없음)', JSON.stringify(G.stopRingIds({ baseAlarmId: 5 })) === '[5]');
  check('stopRingIds: 빈 값', JSON.stringify(G.stopRingIds({ baseAlarmId: -1 })) === '[]');

  // ⑤ 이번 회차 한정 — 07:00 울림을 07:00:30에 끔(앱 꺼진 채). 앱을 07:01:00에 열어 시작 재예약이 내일 07:01·07:02 보조를 건 뒤 취소가 돈다
  const T = new Date('2026-12-10T07:00:00').getTime();
  const stopAt = T + 30_000;
  const due = G.repCancelDueBy(stopAt);
  check('dueBy는 끈 시각 + 2분 이상', due >= stopAt + 120_000, String(due - stopAt));
  check('dueBy는 끈 시각 + 3분 미만(다음 회차 안 건드림)', due < stopAt + 180_000, String(due - stopAt));
  const DAY = 86_400_000;
  const tomorrow = [
    { identifier: 'grp_7_0_rep1', at: T + DAY + 60_000 },
    { identifier: 'grp_7_0_rep2', at: T + DAY + 120_000 },
  ];
  check('앱 꺼진 채 끈 뒤 시작: 다음 회차(내일) 보조는 남긴다', JSON.stringify(G.repSlotsToCancel(tomorrow, 'grp_7_0', due)) === '[]');
  const today = [
    { identifier: 'grp_7_0_rep1', at: T + 60_000 },
    { identifier: 'grp_7_0_rep2', at: T + 120_000 },
    { identifier: 'grp_7_5_rep1', at: T + 5 * 60_000 + 60_000 },
    { identifier: 'grp_7_05_rep1', at: T + 60_000 },
    { identifier: 'alarm_7_0_rep1', at: T + 60_000 },
  ];
  const c = G.repSlotsToCancel(today, 'grp_7_0', due);
  check('이번 회차 보조 두 칸 지움', JSON.stringify(c) === '["grp_7_0_rep1","grp_7_0_rep2"]', JSON.stringify(c));
  check('예약 시각을 모르면 지운다(예전처럼)', JSON.stringify(G.repSlotsToCancel([{ identifier: 'grp_7_0_rep1', at: null }], 'grp_7_0', due)) === '["grp_7_0_rep1"]');
  check('dueBy 없으면 묶음 전부(iOS·응답 리스너 경로)', JSON.stringify(G.repSlotsToCancel(tomorrow, 'grp_7_0')) === '["grp_7_0_rep1","grp_7_0_rep2"]');
  // 근무 변경 날: grp_22_10의 보조가 바꾼 시각 20:11·20:12에 걸려 있어도 이번 회차로 지운다
  const T2 = new Date('2026-12-10T20:10:00').getTime();
  const ovReps = [{ identifier: 'grp_22_10_rep1', at: T2 + 60_000 }, { identifier: 'grp_22_10_rep2', at: T2 + 120_000 }];
  check('근무 변경 날 이번 회차(바꾼 시각) 보조 지움', G.repSlotsToCancel(ovReps, 'grp_22_10', G.repCancelDueBy(T2 + 10_000)).length === 2);

  // ⑥ Expo 예약 trigger에서 예약 시각 읽기(플랫폼·버전별 모양)
  check('trigger.value', G.scheduledTriggerAt({ type: 'date', value: 123 }) === 123);
  check('trigger.date(숫자)', G.scheduledTriggerAt({ type: 'date', date: 456 }) === 456);
  check('trigger.date(Date)', G.scheduledTriggerAt({ date: new Date(789) }) === 789);
  check('trigger.timestamp', G.scheduledTriggerAt({ timestamp: 42 }) === 42);
  check('모르는 trigger → null', G.scheduledTriggerAt({ type: 'daily' }) === null && G.scheduledTriggerAt(null) === null);
};
