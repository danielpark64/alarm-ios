// 1.6.6 iOS AlarmKit 울리는 중 앱을 열 때 두 문제(12-09 미니 재현) — src/utils/snoozeCheck.ts
//  ① 울리는 요일 반복 알람이 앱을 열면 꺼지고 다음 주로 넘어감: 포그라운드 재예약이 같은 UUID로 다시 걸면 Swift schedule()이
//     먼저 cancel해 울림이 끊겼다. cancelAll(keepIds) 뒤에도 남는 예약(울리는 중·다시 울림 대기)은 다시 걸지 않는다 — alarmKitSurvivorIds.
//  ② 울리는 중 앱을 열면 시스템 배너가 사라져 끌 곳이 없음: 앱 안 울림 화면(기존 AlarmRinging)을 띄운다 — alarmKitAlerting·alarmKitRingState.
module.exports = (U, M) => {
  const S = M.snoozeCheck;
  check('alarmKitSurvivorIds가 있다', !!(S && S.alarmKitSurvivorIds));
  check('alarmKitAlerting이 있다', !!(S && S.alarmKitAlerting));
  check('alarmKitRingState가 있다', !!(S && S.alarmKitRingState));
  if (!S || !S.alarmKitSurvivorIds || !S.alarmKitAlerting || !S.alarmKitRingState) return;
  const at = (y, mo, d, h, mi) => new Date(y, mo - 1, d, h, mi, 0, 0).getTime();

  // ── ① 재예약 뒤에도 남는 예약 ──
  const W = 'UUID-WEEKLY', O = 'UUID-ONCE';
  const surv = (entries, keep) => S.alarmKitSurvivorIds(entries, keep).sort().join(',');
  check('① 울리는 요일 알람(켜짐) → 남음(다시 걸지 않음)', surv([{ id: W, alarmId: 1, state: 'alerting', when: 'weekly 07:00' }], [1]) === W);
  check('① 다시 울림 대기(countdown, 켜짐) → 남음', surv([{ id: W, alarmId: 1, state: 'countdown', when: 'weekly 07:00' }], [1]) === W);
  check('① 일시정지(paused) → 남음', surv([{ id: W, alarmId: 1, state: 'paused' }], [1]) === W);
  check('① 예약됨(scheduled) → 남지 않음(그대로 다시 건다)', surv([{ id: W, alarmId: 1, state: 'scheduled', when: 'weekly 07:00' }], [1]) === '');
  check('① 울리는 중이어도 꺼진·지운 알람(keep에 없음) → 남지 않음', surv([{ id: W, alarmId: 1, state: 'alerting' }], [2]) === '');
  check('① 일정이 바뀐 카운트다운(alarmKitKeepIds가 뺌) → 남지 않음', surv([{ id: W, alarmId: 1, state: 'countdown' }], []) === '');
  check('① 겹쳐 울림(한 번+요일) → 둘 다 남음', surv([{ id: W, alarmId: 1, state: 'alerting' }, { id: O, alarmId: 2, state: 'alerting' }], [1, 2]) === `${O},${W}`);
  check('① id 없는 줄은 무시', surv([{ alarmId: 1, state: 'alerting' }], [1]) === '');

  // ── ② 앱 안 울림 화면 판정 ──
  check('② alerting만 고른다', S.alarmKitAlerting([
    { id: 'A', alarmId: 1, state: 'alerting' }, { id: 'B', alarmId: 2, state: 'countdown' }, { id: 'C', alarmId: 3, state: 'scheduled' },
  ]).map(e => e.id).join() === 'A');
  check('② 개발 테스트 알람(alarmId -1)도 끌 수 있게 고른다', S.alarmKitAlerting([{ id: 'T', alarmId: -1, state: 'alerting' }]).length === 1);
  check('② 울리는 것이 없으면 빈 목록', S.alarmKitAlerting([]).length === 0);
  check('② id 없는 줄은 끌 수 없어 뺀다', S.alarmKitAlerting([{ alarmId: 1, state: 'alerting' }]).length === 0);

  const weekly = { id: 1, typeId: 'commute', label: '', rm: 'wdcustom', days: [2], cd: 1, rd: 1, snd: 'none', vib: 'pulse', sd: '2026-12-01', active: true, hour: 7, min: 0 };
  const once = { id: 2, typeId: 'etc', label: '약 먹기', rm: 'once', days: [], cd: 1, rd: 1, snd: 'none', vib: 'pulse', sd: '2026-12-09', active: true, hour: 7, min: 0 };
  withNow('2026-12-09T07:01:00', () => {
    const now = Date.now();
    check('② 울리는 것이 없으면 null', S.alarmKitRingState([weekly], [], {}, now) === null);
    const one = S.alarmKitRingState([weekly, once], [{ id: 'W', alarmId: 2, state: 'alerting', when: at(2026, 12, 9, 7, 0) }], {}, now);
    check('② 하나 → 그 알람 이름', !!one && one.title === '약 먹기', one && one.title);
    check('② 하나 → 끌 예약 id', !!one && one.ids.join() === 'W');
    check('② 하나 → 알람 id', !!one && one.alarmIds.join() === '2');
    check('② 근무일 = 울린 날', !!one && one.workDate === '2026-12-09', one && one.workDate);
    const two = S.alarmKitRingState([weekly, once], [
      { id: 'W', alarmId: 1, state: 'alerting', when: 'weekly 07:00' }, { id: 'O', alarmId: 2, state: 'alerting', when: at(2026, 12, 9, 7, 0) },
    ], {}, now);
    check('② 겹쳐 울림 → 이름을 · 로 묶음', !!two && two.title === `${U.alarmLabel(weekly)} · 약 먹기`, two && two.title);
    check('② 겹쳐 울림 → 둘 다 끈다', !!two && two.ids.sort().join() === 'O,W');
    const test = S.alarmKitRingState([], [{ id: 'T', alarmId: -1, state: 'alerting' }], {}, now);
    check('② 목록에 없는 알람(테스트) → 이름 비움(카드가 앱 이름으로 대신)', !!test && test.title === '' && test.ids.join() === 'T');
  });

  // ── W-a(12-09 검사반) 끄기·5분 후 다시가 일부/전부 실패하면 AlarmKit 목록을 다시 읽어 아직 울리면 카드를 다시 띄운다 ──
  check('W-a alarmKitActionIncomplete가 있다', !!S.alarmKitActionIncomplete);
  if (S.alarmKitActionIncomplete) {
    check('W-a 전부 처리 → 다시 확인 안 함', S.alarmKitActionIncomplete(2, 2) === false);
    check('W-a 0개 처리(실패) → 다시 확인', S.alarmKitActionIncomplete(1, 0) === true);
    check('W-a 일부만 처리 → 다시 확인', S.alarmKitActionIncomplete(2, 1) === true);
    check('W-a 끌 것이 없었음(0/0) → 다시 확인 안 함', S.alarmKitActionIncomplete(0, 0) === false);
    check('W-a 개수를 못 받음(오류·undefined) → 다시 확인', S.alarmKitActionIncomplete(1, undefined) === true);
  }
  // ── W-b 울림이 모두 끝났는지(울리는 중·다시 울림 대기·일시정지가 하나도 없음) — 미룬 재예약을 이벤트에서 한 번 돌릴 조건 ──
  check('W-b alarmKitSettled가 있다', !!S.alarmKitSettled);
  if (S.alarmKitSettled) {
    check('W-b 예약됨만 → 끝남', S.alarmKitSettled([{ id: 'A', alarmId: 1, state: 'scheduled' }]) === true);
    check('W-b 빈 목록 → 끝남', S.alarmKitSettled([]) === true);
    check('W-b 울리는 중 → 안 끝남', S.alarmKitSettled([{ id: 'A', alarmId: 1, state: 'alerting' }]) === false);
    check('W-b 다시 울림 대기 → 안 끝남', S.alarmKitSettled([{ id: 'A', alarmId: 1, state: 'countdown' }, { id: 'B', alarmId: 2, state: 'scheduled' }]) === false);
    check('W-b 일시정지 → 안 끝남', S.alarmKitSettled([{ id: 'A', alarmId: 1, state: 'paused' }]) === false);
  }
};
