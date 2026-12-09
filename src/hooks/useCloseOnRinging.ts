// <Modal>을 가진 컴포넌트가 울림 시작 때 스스로 닫히게 등록한다(1.6.6) — utils/ringingModals.ts 주석 참고.
// close는 "저장하지 않고 닫기"(취소)를 넘긴다 — 확인(confirm) 함수를 넘기면 울림 때문에 편집 중 값이 저장돼 버린다.
import { useEffect, useRef } from 'react';
import { registerRingingCloser } from '../utils/ringingModals';

export function useCloseOnRinging(open: boolean, close: () => void) {
  const ref = useRef({ open, close });
  ref.current = { open, close };
  useEffect(() => registerRingingCloser(() => ref.current.open, () => ref.current.close()), []);
}
