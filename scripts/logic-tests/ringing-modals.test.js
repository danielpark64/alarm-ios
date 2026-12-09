// 1.6.6 울리는 중 다른 RN 모달이 열려 있으면 iOS가 울림 카드(AlarmRinging, Modal) present를 조용히 무시했다 —
// 울리는데 끌 곳이 없는 사고. 열린 모달을 전부 닫고(편집 중 내용은 취소) 닫히는 시간을 기다린 뒤 카드를 띄운다.
// src/utils/ringingModals.ts(순수 등록부)
module.exports = (U, M) => {
  const R = M.ringingModals;
  check('ringingModals 모듈이 있다', !!R);
  if (!R) return;
  check('등록·닫기·개수 함수가 있다', !!(R.registerRingingCloser && R.closeModalsForRinging && R.openModalCount && R.ringCardDelay));
  if (!R.registerRingingCloser) return;
  R._resetForTest && R._resetForTest();
  let a = true, b = false, closedA = 0, closedB = 0;
  const offA = R.registerRingingCloser(() => a, () => { closedA++; a = false; });
  const offB = R.registerRingingCloser(() => b, () => { closedB++; b = false; });
  check('열린 모달 수 = 1', R.openModalCount() === 1);
  check('울림 → 열린 것만 닫고 개수 1을 돌려준다', R.closeModalsForRinging() === 1 && closedA === 1 && closedB === 0);
  check('다시 부르면 닫을 것 없음(0)', R.closeModalsForRinging() === 0 && closedA === 1);
  b = true;
  offB();
  check('등록 해제된 모달은 닫지 않는다', R.closeModalsForRinging() === 0 && closedB === 0);
  // 닫기 하나가 오류를 내도 나머지는 닫는다(알람 우선)
  let c = true, d = true, closedD = 0;
  const offC = R.registerRingingCloser(() => c, () => { throw new Error('x'); });
  const offD = R.registerRingingCloser(() => d, () => { closedD++; d = false; });
  check('닫기 오류가 있어도 나머지는 닫힌다', R.closeModalsForRinging() >= 1 && closedD === 1);
  offA(); offC(); offD();
  check('닫은 것도 네이티브 창도 없으면 바로 띄운다(0ms)', R.ringCardDelay(0, false) === 0);
  check('모달을 닫았으면 닫히는 시간을 기다린다', R.ringCardDelay(2, false) >= 300);
  check('Alert·공유 창을 네이티브로 닫았어도 기다린다', R.ringCardDelay(0, true) >= 300);
  check('카드가 안 뜨면(onShow 없음) 다시 띄우는 시간·횟수가 있다', R.RING_CARD_SHOW_TIMEOUT_MS >= 800 && R.RING_CARD_MAX_RETRY >= 2);
};
