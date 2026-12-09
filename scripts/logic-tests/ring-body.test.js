// 하루 근무 변경 날 울림 알림 문구(12-09 사용자 결정 "1.6.6에 고침") — Android 네이티브 울림 알림(9001)·Expo 본문·보조 알림 본문에
// 바꾼 시각 대신 원래 시각이 떴다(22:10을 20:10으로 바꾼 날 "22:10 알람"). 예전엔 JS 끄기 뒷정리가 본문 맨 앞 HH:MM으로
// 보조 알림 묶음 키(grp_시_분)를 만들어서 본문을 원래 시각으로 묶어 둬야 했다. 이제 묶음 키는 울린 알람 id(baseAlarmId)로 알람을 찾아
// 만들고(repGroupKeyForRing), 본문은 그날 실제로 울리는 시각(ringTimeOn — 근무일 기준, 자정 넘는 퇴근도 근무일의 변경을 본다)으로 쓴다.
module.exports = (U, M) => {
  const G = M.repGuard;
  check('repGuard 모듈이 있다(본문)', !!G);
  if (!G) return;
  check('ringTimeOn 함수가 있다', typeof G.ringTimeOn === 'function');
  check('ringBody 함수가 있다', typeof G.ringBody === 'function');
  check('repGroupKeyForRing 함수가 있다', typeof G.repGroupKeyForRing === 'function');
  if (typeof G.ringTimeOn !== 'function' || typeof G.ringBody !== 'function' || typeof G.repGroupKeyForRing !== 'function') return;
  const wd = { label: '', rm: 'wdcustom', days: [0, 1, 2, 3, 4, 5, 6], snd: 'none', vib: 'pulse', active: true, cd: 2, rd: 2 };
  const hm = (t) => `${String(t.hour).padStart(2, '0')}:${String(t.min).padStart(2, '0')}`;

  // ① 바꾼 날 — 22:10 출근을 12/10만 20:10으로(사용자 보고 사례)
  const a = { ...wd, id: 51, typeId: 'commute', hour: 22, min: 10 };
  const ov = { '2026-12-10': { kind: 'substitute', work: { start: { hour: 20, min: 10 }, end: { hour: 6, min: 0 } } } };
  check('바꾼 날 시각 = 바꾼 시각(20:10)', hm(G.ringTimeOn(a, '2026-12-10', ov)) === '20:10', JSON.stringify(G.ringTimeOn(a, '2026-12-10', ov)));
  check('바꾼 날 본문 = "20:10 알람"', G.ringBody(G.ringTimeOn(a, '2026-12-10', ov)) === '20:10 알람', G.ringBody(G.ringTimeOn(a, '2026-12-10', ov)));
  // ② 평소 — 다른 날은 원래 시각
  check('평소 시각 = 원래 시각(22:10)', hm(G.ringTimeOn(a, '2026-12-11', ov)) === '22:10');
  check('평소 본문 = "22:10 알람"', G.ringBody(G.ringTimeOn(a, '2026-12-11', {})) === '22:10 알람');
  // ③ 야간 퇴근 — 12/10 근무를 야간(22:00~06:30)으로 바꾼 날, 퇴근(평소 18:00)은 12/11 06:30에 울린다. 근무일(12/10) 기준으로 본다
  const off = { ...wd, id: 52, typeId: 'offwork', hour: 18, min: 0 };
  const ovN = { '2026-12-10': { kind: 'night', work: { start: { hour: 22, min: 0 }, end: { hour: 6, min: 30 } } } };
  check('야간 퇴근: 근무일(12/10) 기준 시각 06:30', hm(G.ringTimeOn(off, '2026-12-10', ovN)) === '06:30');
  check('야간 퇴근: 다음 날(12/11) 근무일은 원래 18:00', hm(G.ringTimeOn(off, '2026-12-11', ovN)) === '18:00');
  // 연차(근무 없음) — 시각은 원래대로(울리지 않으니 본문은 쓰이지 않는다)
  check('연차 날은 원래 시각', hm(G.ringTimeOn(a, '2026-12-10', { '2026-12-10': { kind: 'annual' } })) === '22:10');
  // 출퇴근이 아닌 알람(운동)은 변경의 영향 없음
  const ex = { ...wd, id: 53, typeId: 'exercise', hour: 7, min: 5 };
  check('운동 알람은 변경 무시', hm(G.ringTimeOn(ex, '2026-12-10', ov)) === '07:05');

  // ④ 9개 언어 — 본문이 늘 HH:MM으로 시작(알림 본문 키 규칙)
  const langs = (M.lang && M.lang.LANGS) || [];
  check('언어 목록 9개', langs.length === 9, String(langs.length));
  for (const l of langs) {
    setLang(l);
    const b = G.ringBody({ hour: 20, min: 10 });
    check(`${l}: 본문이 "20:10"으로 시작`, /^20:10/.test(b), b);
  }
  setLang('ko');

  // ⑤ 끄기 뒷정리의 묶음 키 — 본문이 아니라 울린 알람 id로 찾는다. 바꾼 날에도 원래 시각 키(예약 grp_{원래 시}_{원래 분}과 같음)
  const alarms = [a, off, ex, { ...wd, id: 54, typeId: 'commute', rm: 'pattern', hour: 6, min: 0 }];
  check('묶음 키: 바꾼 날 울린 22:10 알람 → 22_10', G.repGroupKeyForRing(alarms, 51) === '22_10');
  check('묶음 키: 운동 07:05 → 7_5', G.repGroupKeyForRing(alarms, 53) === '7_5');
  check('묶음 키: 로테이션 알람(Android 보조 없음) → null', G.repGroupKeyForRing(alarms, 54) === null);
  check('묶음 키: 모르는 id → null', G.repGroupKeyForRing(alarms, 99) === null);
  check('묶음 키: id 없음(-1) → null', G.repGroupKeyForRing(alarms, -1) === null);
  check('묶음 키: undefined → null', G.repGroupKeyForRing(alarms, undefined) === null);
  // 예약 쪽 묶음 키와 같은 규칙(groupRepPlan)
  withNow('2026-12-10T06:00:00', () => {
    const p = G.groupRepPlan([a], ov);
    check('예약 묶음 키와 끄기 묶음 키가 같다', p && p.gkey === G.repGroupKeyForRing(alarms, 51), p && p.gkey);
  });
  // 옛 본문 파서는 없어야 한다(본문으로 키를 만들면 바꾼 날 키가 어긋난다)
  check('본문에서 묶음 키를 만드는 groupKeyFromBody가 없다', !M.alarmResponse || typeof M.alarmResponse.groupKeyFromBody !== 'function');
};
