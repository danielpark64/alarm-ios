// 매월 N일 반복 — 그 달에 N일이 없으면 그 달의 마지막 날에 울린다(2026-11-29 사용자 결정 "1번 방식", 세이람과 통일).
module.exports = (U) => {
  const f = U.monthlyFiresOn;
  check('monthlyFiresOn 있음', typeof f === 'function');
  if (typeof f !== 'function') return;
  const al = (sd, extra = {}) => ({ id: 7, typeId: 'other', label: '', rm: 'monthly', days: [], cd: 2, rd: 2, snd: 'none', vib: 'pulse', sd, active: true, hour: 9, min: 0, ...extra });
  const d = s => { const [y, m, dd] = s.split('-').map(Number); return new Date(y, m - 1, dd); };
  const a31 = al('2026-01-31');
  check('31일 → 4/30에 울림', f(a31, d('2026-04-30')) === true);
  check('31일 → 4/29엔 안 울림', f(a31, d('2026-04-29')) === false);
  check('31일 → 5/31에 울림', f(a31, d('2026-05-31')) === true);
  check('31일 → 5/30엔 안 울림', f(a31, d('2026-05-30')) === false);
  check('31일 → 2026-02-28(평년)', f(a31, d('2026-02-28')) === true);
  check('30일 → 2028-02-29(윤년)', f(al('2026-01-30'), d('2028-02-29')) === true);
  check('30일 → 2028-02-28엔 안 울림', f(al('2026-01-30'), d('2028-02-28')) === false);
  check('29일 → 2028-02-29(윤년 그대로)', f(al('2026-01-29'), d('2028-02-29')) === true);
  check('29일 → 2026-02-28(평년)', f(al('2026-01-29'), d('2026-02-28')) === true);
  check('15일 → 15일만', f(al('2026-01-15'), d('2026-04-15')) && !f(al('2026-01-15'), d('2026-04-30')));
  check('말일 옵션 그대로', f(al('2026-01-10', { lastDay: true }), d('2026-04-30')) === true);
  const fmt = x => x ? `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}` : 'null';
  withNow('2026-04-01T08:00:00', () => {
    check('다음 발화 31일 알람 = 4/30', fmt(U.getNextFireDate(a31)) === '2026-04-30', fmt(U.getNextFireDate(a31)));
  });
};
