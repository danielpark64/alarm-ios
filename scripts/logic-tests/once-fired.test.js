// 1.6.6 iOS '한 번' 알람 — 울린 뒤 그날 바로 꺼짐으로(src/utils/snoozeCheck.ts firedOnceAlarmIds).
// AlarmKit은 시스템이 울리고 끄므로 앱이 끈 사실을 모른다 → 예전엔 다음 날 앱을 열 때(sd < 오늘)에야 꺼졌다.
// 조건: 발화 시각이 지났고, 그 알람의 AlarmKit 예약이 하나도 남지 않았으며(울리는 중·다시 울림 대기·예약됨이면 건드리지 않음),
//       스누즈 대기도 아니다. Expo 경로(iOS 26 미만·AlarmKit 거부)는 보조 알림이 다 울릴 시간(expoRingMs)이 지난 뒤에만.
module.exports = (U, M) => {
  const S = M.snoozeCheck;
  check('firedOnceAlarmIds가 있다', !!(S && S.firedOnceAlarmIds));
  if (!S || !S.firedOnceAlarmIds) return;
  const at = (y, mo, d, h, mi, s = 0) => new Date(y, mo - 1, d, h, mi, s, 0).getTime();
  const once = { id: 20, typeId: 'etc', label: '', rm: 'once', days: [], cd: 1, rd: 1, snd: 'default', vib: 'pulse', sd: '2026-12-09', active: true, hour: 14, min: 30 };
  const daily = { ...once, id: 21, rm: 'daily' };
  const ring = 6 * 60 * 1000;
  const run = (o) => S.firedOnceAlarmIds(o.alarms ?? [once], { now: o.now, viaAlarmKit: o.ak ?? true, entries: o.entries === undefined ? [] : o.entries, snoozes: o.snoozes ?? [], overrides: {}, expoRingMs: ring });

  check('AlarmKit: 울리기 전(14:29) → 그대로', run({ now: at(2026, 12, 9, 14, 29) }).length === 0);
  check('AlarmKit: 울리고 꺼서 예약이 사라짐(14:31) → 끔', run({ now: at(2026, 12, 9, 14, 31) }).join() === '20');
  check('AlarmKit: 울리는 중(alerting) → 그대로', run({ now: at(2026, 12, 9, 14, 31), entries: [{ alarmId: 20, state: 'alerting', when: at(2026, 12, 9, 14, 30) }] }).length === 0);
  check('AlarmKit: 다시 울림 대기(countdown) → 그대로', run({ now: at(2026, 12, 9, 14, 36), entries: [{ alarmId: 20, state: 'countdown', when: at(2026, 12, 9, 14, 30) }] }).length === 0);
  check('AlarmKit: 아직 예약됨(scheduled, 시계 오차) → 그대로', run({ now: at(2026, 12, 9, 14, 30, 5), entries: [{ alarmId: 20, state: 'scheduled', when: at(2026, 12, 9, 14, 30) }] }).length === 0);
  check('AlarmKit: 다른 알람의 울림은 상관없음 → 끔', run({ now: at(2026, 12, 9, 14, 31), entries: [{ alarmId: 99, state: 'alerting' }] }).join() === '20');
  check('스누즈 대기(Expo 기록) → 그대로', run({ now: at(2026, 12, 9, 14, 40), snoozes: [{ baseAlarmId: 20, workDate: '', fireAt: at(2026, 12, 9, 14, 30) }] }).length === 0);
  check('Expo 경로: 보조 알림이 도는 중(14:33) → 그대로', run({ now: at(2026, 12, 9, 14, 33), ak: false }).length === 0);
  check('Expo 경로: 보조 알림 시간도 지남(14:37) → 끔', run({ now: at(2026, 12, 9, 14, 37), ak: false }).join() === '20');
  check('이미 꺼진 알람 → 대상 아님', run({ now: at(2026, 12, 9, 15, 0), alarms: [{ ...once, active: false }] }).length === 0);
  check('반복 알람(매일) → 대상 아님', run({ now: at(2026, 12, 9, 15, 0), alarms: [daily] }).length === 0);
  check('내일 날짜의 한 번 알람 → 그대로', run({ now: at(2026, 12, 9, 15, 0), alarms: [{ ...once, sd: '2026-12-10' }] }).length === 0);
  check('그날 끄기(skips)로 안 울린 날 → 그대로(다음 날 시작 때 정리)', run({ now: at(2026, 12, 9, 15, 0), alarms: [{ ...once, skips: ['2026-12-09'] }] }).length === 0);
  check('시작일 없는 한 번 알람 → 건드리지 않음', run({ now: at(2026, 12, 9, 15, 0), alarms: [{ ...once, sd: '' }] }).length === 0);
  check('어제 울린 한 번 알람(예약 없음) → 끔', run({ now: at(2026, 12, 9, 9, 0), alarms: [{ ...once, sd: '2026-12-08' }] }).join() === '20');
  // 12-09 검사반 W4 — AlarmKit 목록을 못 읽으면(listAlarmKitOrNull → null) "예약이 없다"와 구분한다.
  // 예전엔 오류를 빈 목록([])으로 바꿔, 울리는 중·다시 울림 대기인 한 번 알람을 "울리고 끝남"으로 보고 꺼 버릴 수 있었다.
  check('W4 AlarmKit 목록 오류(null) → 아무것도 끄지 않음', run({ now: at(2026, 12, 9, 14, 31), entries: null }).length === 0);
  check('W4 AlarmKit 목록 오류(null)여도 어제 것도 건드리지 않음', run({ now: at(2026, 12, 9, 9, 0), alarms: [{ ...once, sd: '2026-12-08' }], entries: null }).length === 0);
  check('W4 Expo 경로는 AlarmKit 목록이 필요 없음(null이어도 끔)', run({ now: at(2026, 12, 9, 14, 37), ak: false, entries: null }).join() === '20');
};
