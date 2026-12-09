// 울림 카드가 뜰 때 열린 RN 모달을 모두 닫는 등록부(1.6.6, 12-09) — 순수 모듈(React·RN 없음, logic-tests가 직접 돌린다).
//
// 왜: iOS는 이미 떠 있는 모달(알람 편집 안 소리 고르기·반복 방식·하루 근무 변경 팝업·공유 창 등) 위로 두 번째 모달을
// 조용히 무시한다(ios_nested_modal_silent_fail). 울림 카드(AlarmRinging)도 Modal이라, 다른 모달이 열린 채 울리면
// 카드가 안 떠서 울리는데 끌 곳이 없었다(알람-맨앞.md 위반). 그래서 울림이 시작되면 열린 모달을 전부 닫고
// (편집 중 내용은 저장하지 않고 취소 — 알람 우선) 닫히는 시간을 기다린 뒤 카드를 띄운다(hooks/useRingCardGate).
//
// ⚠️ <Modal>을 가진 컴포넌트는 반드시 hooks/useCloseOnRinging(열림, 닫기)로 여기에 등록한다 — 정적 체크(test-alarm-suite '울릴 때 열린 모달 전부 닫고')가
//    파일마다 <Modal> 수만큼 useCloseOnRinging이 있는지 본다. 울림 카드(AlarmRinging) 자신만 예외.
type Entry = { isOpen: () => boolean; close: () => void };
const entries = new Set<Entry>();

export function registerRingingCloser(isOpen: () => boolean, close: () => void): () => void {
  const e: Entry = { isOpen, close };
  entries.add(e);
  return () => { entries.delete(e); };
}

// 열린 모달을 전부 닫는다. 반환: 닫은 개수(0이면 기다릴 것 없이 바로 카드). 닫기 하나가 오류를 내도 나머지는 닫는다.
export function closeModalsForRinging(): number {
  let n = 0;
  for (const e of Array.from(entries)) {
    let open = false;
    try { open = e.isOpen(); } catch {}
    if (!open) continue;
    n++;
    try { e.close(); } catch {}
  }
  return n;
}

export function openModalCount(): number {
  let n = 0;
  for (const e of entries) { try { if (e.isOpen()) n++; } catch {} }
  return n;
}

// 모달 닫힘 애니메이션(fade ≈ 300ms)이 끝나기 전에 띄우면 iOS가 또 무시한다 — 닫은 게 있으면 그만큼 기다린다.
export const RING_CARD_CLOSE_WAIT_MS = 450;
// 띄웠는데 onShow가 이 시간 안에 안 오면(알 수 없는 창에 막힘) 다시 닫고 카드를 새로 마운트해 다시 띄운다.
export const RING_CARD_SHOW_TIMEOUT_MS = 1500;
export const RING_CARD_MAX_RETRY = 5;

export function ringCardDelay(closedModals: number, nativeDismissed: boolean): number {
  return closedModals > 0 || nativeDismissed ? RING_CARD_CLOSE_WAIT_MS : 0;
}

export function _resetForTest() { entries.clear(); }
