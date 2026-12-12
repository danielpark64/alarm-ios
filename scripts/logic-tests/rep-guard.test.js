// 고친버그 47 남은 한계(12-09 "1.6.6에 고침") — 폰 사용 중 Expo +1/+2분 보조 알림을 네이티브가 지울 때, 본문 시각(HH:MM)이 아니라
// 실제 예약 정보(울림 인텐트의 triggerAt·baseAlarmId ↔ 보조 알림의 예약 시각·repIndex·alarmIds)로 "이 울림의 칸"을 찾는다.
// 예전 규칙(본문 시각 → fireAtOf)은 하루 근무 변경으로 시각이 바뀐 날 보조 시각을 원래 시각으로 계산해 못 지웠다.
// repGuard.expoRepBelongsToRing은 AlarmService.expoRepMatchesRing(Kotlin)과 같은 규칙이다(정적 체크 W1).
module.exports = (U, M) => {
  const G = M.repGuard;
  check('repGuard 모듈이 있다', !!G);
  if (!G) return;
  const at = s => new Date(s).getTime();
  // core.ts scheduleGroupReps와 같은 길(groupRepPlan → repSlots)로 만든 Android 보조 알림 목록
  const repsOf = (group, ov) => {
    const p = G.groupRepPlan(group, ov);
    return p ? G.repSlots(p.idBase, p.next, 2, 60_000).map(r => ({ ...r, alarmIds: p.alarmIds })) : [];
  };
  const hit = (reps, ring) => reps.filter(r => G.expoRepBelongsToRing(r, ring)).map(r => r.identifier).sort().join(',');
  const wd = { label: '', rm: 'wdcustom', days: [0, 1, 2, 3, 4, 5, 6], snd: 'none', vib: 'pulse', active: true, cd: 2, rd: 2 };

  // ① 평소 시각 — 매일 07:00 출근, 12/10 06:00
  withNow('2026-12-10T06:00:00', () => {
    const a = { ...wd, id: 11, typeId: 'commute', hour: 7, min: 0 };
    const reps = repsOf([a], {});
    check('평소: 식별자 grp_7_0_rep1·2, 시각 07:01·07:02',
      reps.map(r => r.identifier).join(',') === 'grp_7_0_rep1,grp_7_0_rep2' && reps[0].at === at('2026-12-10T07:01:00') && reps[1].at === at('2026-12-10T07:02:00'),
      JSON.stringify(reps));
    check('평소: 07:00 울림이 두 칸을 찾는다', hit(reps, { baseAlarmId: 11, triggerAt: at('2026-12-10T07:00:00') }) === 'grp_7_0_rep1,grp_7_0_rep2');
    check('평소: 다른 알람 id 울림은 못 찾는다', hit(reps, { baseAlarmId: 12, triggerAt: at('2026-12-10T07:00:00') }) === '');
    check('평소: 스누즈 울림(07:05)은 못 찾는다', hit(reps, { baseAlarmId: 11, triggerAt: at('2026-12-10T07:05:00') }) === '');
    check('평소: 어제 울림 기록(triggerAt 0)은 못 찾는다', hit(reps, { baseAlarmId: 11, triggerAt: 0 }) === '');
  });

  // ② 하루 근무 변경 — 07:00 출근을 12/10만 대근 09:30으로. 묶음 키는 원래 시각(7_0), 보조는 09:31·09:32
  withNow('2026-12-10T06:00:00', () => {
    const a = { ...wd, id: 21, typeId: 'commute', hour: 7, min: 0 };
    const ov = { '2026-12-10': { kind: 'substitute', work: { start: { hour: 9, min: 30 }, end: { hour: 18, min: 0 } } } };
    const reps = repsOf([a], ov);
    check('변경: 보조 시각이 바뀐 시각 기준(09:31)', reps[0] && reps[0].identifier === 'grp_7_0_rep1' && reps[0].at === at('2026-12-10T09:31:00'), JSON.stringify(reps));
    check('변경: 09:30 울림이 grp_7_0 두 칸을 찾는다', hit(reps, { baseAlarmId: 21, triggerAt: at('2026-12-10T09:30:00') }) === 'grp_7_0_rep1,grp_7_0_rep2');
    check('변경: 원래 시각(07:00) 울림 기준으로는 안 찾는다', hit(reps, { baseAlarmId: 21, triggerAt: at('2026-12-10T07:00:00') }) === '');
  });

  // ③ 야간 퇴근 — 12/10 근무를 야간(22:00~06:00)으로 바꾼 날, 퇴근 알람(평소 18:00)은 근무일 다음 날 12/11 06:00에 울린다
  withNow('2026-12-10T20:00:00', () => {
    const off = { ...wd, id: 31, typeId: 'offwork', hour: 18, min: 0 };
    const ov = { '2026-12-10': { kind: 'night', work: { start: { hour: 22, min: 0 }, end: { hour: 6, min: 0 } } } };
    const reps = repsOf([off], ov);
    check('야간 퇴근: 보조가 다음 날 06:01', reps[0] && reps[0].identifier === 'grp_18_0_rep1' && reps[0].at === at('2026-12-11T06:01:00'), JSON.stringify(reps));
    check('야간 퇴근: 12/11 06:00 울림이 grp_18_0 두 칸을 찾는다', hit(reps, { baseAlarmId: 31, triggerAt: at('2026-12-11T06:00:00') }) === 'grp_18_0_rep1,grp_18_0_rep2');
    check('야간 퇴근: 근무일(12/10) 06:00 기준으로는 안 찾는다', hit(reps, { baseAlarmId: 31, triggerAt: at('2026-12-10T06:00:00') }) === '');
  });

  // ④ 같은 분에 알람 두 개 — A(07:00을 오늘 08:00으로 변경)와 B(평소 08:00). 둘 다 08:00에 울리지만 묶음이 다르다
  withNow('2026-12-10T06:00:00', () => {
    const A = { ...wd, id: 41, typeId: 'commute', hour: 7, min: 0 };
    const B = { ...wd, id: 42, typeId: 'exercise', hour: 8, min: 0 };
    const ov = { '2026-12-10': { kind: 'substitute', work: { start: { hour: 8, min: 0 }, end: { hour: 17, min: 0 } } } };
    const reps = [...repsOf([A], ov), ...repsOf([B], ov)];
    const ring = id => ({ baseAlarmId: id, triggerAt: at('2026-12-10T08:00:00') });
    check('같은 분: A 울림은 A 묶음(grp_7_0)만', hit(reps, ring(41)) === 'grp_7_0_rep1,grp_7_0_rep2', hit(reps, ring(41)));
    check('같은 분: B 울림은 B 묶음(grp_8_0)만', hit(reps, ring(42)) === 'grp_8_0_rep1,grp_8_0_rep2', hit(reps, ring(42)));
    // 예전 규칙(본문 "08:00" → grp_8_0)이면 A 울림이 B의 보조를 지웠다 — 새 규칙은 alarmIds로 막는다
  });

  // ⑤ 같은 묶음(같은 시각) 알람 두 개 — 묶음 하나의 보조를 둘이 같이 쓴다. 어느 쪽 울림이든 그 칸을 찾는다
  withNow('2026-12-10T06:00:00', () => {
    const A = { ...wd, id: 51, typeId: 'exercise', hour: 7, min: 0 };
    const B = { ...wd, id: 52, typeId: 'meal', hour: 7, min: 0 };
    const reps = repsOf([A, B], {});
    check('같은 묶음: alarmIds에 둘 다', reps[0] && reps[0].alarmIds.join(',') === '51,52', JSON.stringify(reps[0]));
    check('같은 묶음: B 울림도 grp_7_0을 찾는다', hit(reps, { baseAlarmId: 52, triggerAt: at('2026-12-10T07:00:00') }) === 'grp_7_0_rep1,grp_7_0_rep2');
  });

  // ⑥ 묶음의 다음 울림이 다른 알람(변경 안 된 07:00) 것이면 변경된 알람(08:00) 울림은 그 보조를 못 찾는다(남의 칸을 안 지움)
  withNow('2026-12-10T06:00:00', () => {
    const A = { ...wd, id: 61, typeId: 'commute', hour: 7, min: 0 };
    const B = { ...wd, id: 62, typeId: 'exercise', hour: 7, min: 0 };
    const ov = { '2026-12-10': { kind: 'substitute', work: { start: { hour: 8, min: 0 }, end: { hour: 17, min: 0 } } } };
    const reps = repsOf([A, B], ov);
    check('섞인 묶음: 다음 보조는 07:01(B 기준)', reps[0] && reps[0].at === at('2026-12-10T07:01:00'), JSON.stringify(reps[0]));
    check('섞인 묶음: A의 08:00 울림은 07:01 칸을 안 찾는다', hit(reps, { baseAlarmId: 61, triggerAt: at('2026-12-10T08:00:00') }) === '');
  });

  // ⑦ 식별자가 grp_*가 아니거나(로테이션 alarm_*·스누즈 snooze_*) 칸 번호가 어긋나면 안 찾는다
  const r0 = { identifier: 'alarm_7_rep1', repIndex: 1, alarmIds: [7], at: at('2026-12-10T07:01:00') };
  check('grp_ 아닌 식별자는 안 찾는다', !G.expoRepBelongsToRing(r0, { baseAlarmId: 7, triggerAt: at('2026-12-10T07:00:00') }));
  const r1 = { identifier: 'grp_7_0_rep2', repIndex: 1, alarmIds: [7], at: at('2026-12-10T07:01:00') };
  check('식별자 칸과 repIndex가 다르면 안 찾는다', !G.expoRepBelongsToRing(r1, { baseAlarmId: 7, triggerAt: at('2026-12-10T07:00:00') }));
};
