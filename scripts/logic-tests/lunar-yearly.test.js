// 음력 매년 반복 — 한 양력 해에 같은 음력 날짜가 두 번(1월·12월 말) 오는 경우 둘 다 울려야 한다(2026-11-29 관리 보고).
// 예: 음력 12월 1일 = 2024-01-11(음력 2023년)과 2024-12-31(음력 2024년). 2025년엔 0번(다음은 2026-01-19).
module.exports = (U) => {
  const f = U.lunarToSolarDatesInYear;
  check('lunarToSolarDatesInYear 있음', typeof f === 'function');
  if (typeof f !== 'function') return;
  check('2024 음력 12/1 → 두 번', JSON.stringify(f(2024, 12, 1)) === '["2024-01-11","2024-12-31"]', JSON.stringify(f(2024, 12, 1)));
  check('2025 음력 12/1 → 없음', JSON.stringify(f(2025, 12, 1)) === '[]', JSON.stringify(f(2025, 12, 1)));
  check('2026 음력 12/1 → 1월 한 번', JSON.stringify(f(2026, 12, 1)) === '["2026-01-19"]', JSON.stringify(f(2026, 12, 1)));
  check('평범한 날짜 음력 8/15(2026) 한 번', f(2026, 8, 15).length === 1, JSON.stringify(f(2026, 8, 15)));
  const fmt = d => d ? `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` : 'null';
  const al = { id: 9, typeId: 'other', label: '', rm: 'yearly', lunar: true, days: [], cd: 2, rd: 2, snd: 'none', vib: 'pulse', sd: '2023-12-01', active: true, hour: 9, min: 0 };
  withNow('2024-01-01T08:00:00', () => {
    check('2024-01-01 기준 다음 발화 = 2024-01-11(1월분)', fmt(U.getNextFireDate(al)) === '2024-01-11', fmt(U.getNextFireDate(al)));
  });
  withNow('2024-01-12T08:00:00', () => {
    check('1월분 지난 뒤 다음 발화 = 2024-12-31', fmt(U.getNextFireDate(al)) === '2024-12-31', fmt(U.getNextFireDate(al)));
  });
};
