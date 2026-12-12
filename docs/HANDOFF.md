# 교대알람(AlarmApp) 인수인계 — 2026-11-25(1.6.3 vc16 준비)

새 대화에서 이 파일을 먼저 읽고 이어서 작업한다. 프로젝트 규칙은 `CLAUDE.md`, 버그 이력은 `.claude/bugs.md`, 여러 앱 현황은 `~/Desktop/daniel-project/본부/현황판.md`.
**사용자에게 보이는 모든 글은 한국어로 쓴다**(전역 규칙).

## 지금 상태 한 줄
- **12-12 1.6.6 양쪽 올림(사용자 '둘다 올려', 관리 판정 아홉 번째 통과):** feature/lock-dismiss → main 합침 `fbd4e56`(c289b1d와 앱 코드 차이 0). iOS 1.6.6(37) 심사 제출 WAITING_FOR_REVIEW(제출 d88a88f5) — 버전 만들고 빌드 37 붙이고 새 기능만 15개 로캘 '작은 버그를 수정했어요'(설명·키워드·이름·스크린샷은 1.6.5 그대로). Play 1.6.6 vc31 프로덕션 API 업로드·검토 전송(커밋 14053566582756132977, 출시 노트 9개 언어 `store-assets/listings/release-1.6.6.md`). **둘 다 검토 중 — 재제출 금지.** 이번에 안 올린 것(사용자 결정 필요): 스토어 설명 변경 A(`store-assets/asc/1.6.6/`·`store-assets/aso/play-listing-1.6.6.json`)·03장 8개 언어 final8 — 체크리스트는 '승인분', 이 파일 12-09는 '승인 대기'로 엇갈림. Play '광고 포함' 선언 콘솔 확인도 남음.
- **12-12 아이폰 8 Plus(iOS 16) 1.6.6(37) 무음 알람 시험 OK:** Release 37 덮어 설치(CFBundleVersion 37), 울림 배너·30초 보조 알림 → 배너 탭으로 끔 → 2분간 다시 안 울림, clearTestAlarms 뒤 대기 0. iOS 16은 앱 안 울림 카드가 없는 설계(AlarmKit 없음)라 밀어서 끄기는 해당 없음. 자세히는 `docs/release-1.6.6-checklist.md` 끝.
- **12-10 1.6.6 다시 빌드(8bee73b, 화면 읽기 두 번 탭 끄기 포함):** iOS 37(TestFlight 업로드·미니 Release 설치, 밀어서 끄기·짧게 닿기 안 꺼짐 회귀 OK)·vc31(`~/Desktop/교대알람-1.6.6-vc31.aab`, vc30 지움, 번들 `screenReaderChanged` 확인, 32·노트 설치·무음 스위트 132/0). VoiceOver/TalkBack 두 번 탭 실제 확인은 사람 몫(체크리스트).
- **12-10 1.6.6 다시 빌드(7d2940c):** iOS 36(TestFlight 업로드·미니 설치, 밀어서 끄기 회귀 OK)·vc30(`~/Desktop/교대알람-1.6.6-vc30.aab`, vc29 지움, 32·노트 설치·스위트 132/0). WARN-2 TalkBack/VoiceOver 두 번 탭은 adb로 흉내 불가 → 미확인, 사람 확인 필요(체크리스트).
- **12-10 잠금 상태 아무 데나 닿으면 꺼짐 → 앱 안 울림 카드 [끄기]를 밀어서 끄기로(vc29·iOS 35, 고친버그 89):** 잠금 화면 시스템 알람 화면은 AlarmKit이 그려 앱이 못 바꿈(26.1+ 밀어서 끔, '한 번 터치 동작 선호' 켜면 단추). 우리 카드만 `SlideToStop`으로. 사용자 폰 잠금 확인·susu-design WARN(기준 3-6 문서·세이람 어긋남 표, 관리 창) 남음. 체크리스트 12-10 절.
**11-29 다음 판(feature/lock-dismiss, 스토어 안 올림):** iOS 1.6.5(23) 판매 중 확인(11-28 공개). 
- **공용 동작 변경 — 매월 N일 반복:** 그 달에 N일이 없으면 그 달 마지막 날에 울림(31일→4/30, 29~31일→2월 말). 사용자 결정 "1번 방식"(관리 경유, 세이람과 통일). 판정 단일 진입점 `monthlyFiresOn`(utils/index.ts) — getNextFireDate·달력·core 예약이 모두 이것만 씀. "매월 말일" 옵션은 그대로(화면 변경은 승낙 따로). "다음 알람" 미리보기는 매월 알람이면 62일까지 훑음. logic-test `monthly-short.test.js`.
- **음력 매년 반복 1월분 누락 고침**(e94ed17, 고친버그 46): `lunarToSolarDatesInYear` + includes. `lunarToSolarInYear`는 폼 미리보기 전용.
- **스토어 글 시안**(76c271f) `store-assets/aso/` 9개 언어 — Play 반영은 사용자 승낙 대기, iOS는 다음 판 제출 때.
- **1.6.6에 넣을 것(사용자 11-30 "다음번 업데이트 때 광고에 세이람 말하는 사진첩 넣어서"):** 알람 탭 홍보 배너(`src/utils/promoSlides.ts`·PromoBanner, 한국어 화면만). 세이람은 이미 있음(깔려 있으면 숨김). **말하는 사진첩 슬라이드 추가 — iOS만**(App Store id 6829163878, Play엔 없음). ~~깔려 있으면 숨기기~~ → **12-06 사용자 바로잡음: 자기 앱만 빼고 깔려 있어도 소개**(`본부/규칙/홍보-배너.md`) — albummory 쿼리 추가 불필요, 세이람 숨김도 이 규칙에 맞는지 확인. **시안은 susu-design 에이전트(디자인팀)가 만든다(12-08 규칙)** — 앱 창이 직접 그리지 않음. 배너 원본은 공용 묶음 `~/Desktop/daniel-project/susu-common`(v1.0.0) — 1.6.6에서 쓸지 사용자에게 먼저 확인. 출시 앱은 손대는 화면만 기준에 맞춤. 슬라이드 모양은 시안 먼저 → 승낙 → 코드. 순서 규칙: iOS 한국어 먼저. **11-30 사용자: 배너를 9개 언어 전체에(지금은 `lang==='ko'`만, AlarmsTab 70행).** 세이람·사진첩은 9개 언어 지원 앱이라 전 언어. **개발자 후원은 한국어만**(사용자 확정). 수수뮤직·수수여행도 9개 언어 전체(12-02 사용자 "응 해야지 세이람도 말사도" — 세이람·사진첩 배너도 9개 언어로, 단 그 두 앱엔 교대알람 소개를 넣지 않음 — 11-30 사용자 결정, 규칙 `본부/규칙/홍보-배너.md`). 배너가 다른 언어에도 뜨면 스토어 스크린샷 02(알람 목록) 8개 언어 재촬영.
- **12-09 1.6.6 출시 준비 끝(관리 판정·사용자 '올려' 대기):** 1.6.6 / Android vc18(`~/Desktop/교대알람-1.6.6-vc18.aab`) / iOS 빌드 24(TestFlight). 출시 노트 '작은 버그를 수정했어요' 9개 언어(`store-assets/listings/release-1.6.6.*`). iOS '한 번' 알람 울린 날 꺼짐(398800d, 미니 확인), 요일 반복 AlarmKit 울림 미니 확인(testWeekly 링크 2fad5ba). 스토어 설명 변경 준비만(`store-assets/asc/1.6.6/`, `store-assets/aso/play-listing-1.6.6.json`, `scripts/asc-version.mjs`·`scripts/play-listing.mjs` — 반영은 '올려' 뒤). 32·노트 스위트 118/0. 체크리스트 `docs/release-1.6.6-checklist.md` — ✗ 고친버그 47(다음 판으로 남김, 사용자 결정 필요), ⚠ 위젯 `.never`(23)·'광고 없음' 문구·8 실행 확인(사람이)·옛 Play 서명판 위 덮어 설치는 못 함.
- **12-09 오후 1.6.6 다시 빌드(사용자 "셋 다 1.6.6에"):** vc19(`~/Desktop/교대알람-1.6.6-vc19.aab`, vc18 지움)·iOS 25(TestFlight 업로드, 미니 설치). ① 고친버그 47(세이람 1.2.7 이식: isStaleRing·끄기 stopSelf(startId)·폰 사용 중 보조 슬롯 9001 제자리·Expo 보조 알림 안 올림) — 경계 누르기 32 8/8·노트 7/7. 단 울림 화면이 앞에 오면 JS 재예약이 +1/+2분 보조 예약을 몇 초 안에 지워 보조 경로는 기기에서 못 탐 ② 위젯 빈 데이터 `.after(15분)`(고친버그 23), 미니 위젯 확인 ③ 스토어 설명 9개 언어에서 '광고' 말 뺌(Play '광고 포함' 선언은 사용자 확인 필요). 스위트 32·노트 120/0. 체크리스트 갱신. 남은 ⚠: 8(iOS 16) 실행은 사람 확인, 보안 잠금 위·iOS 잠금 화면 전체 화면 미확인. **12-09 지시: 앞으로 알람 기기 시험은 무음(소리·진동 끔), 진동 확인만 마지막에 짧게 한 번.**
- **12-09 저녁 1.6.6 다시 빌드 — 배너 @susu/common v1.1.5(제목·부제 2줄까지, 줄 높이 19/15, 글자 1.3배까지, 한국어 낱말 줄바꿈):** vc20(`~/Desktop/교대알람-1.6.6-vc20.aab`, vc19 지움)·iOS 26(TestFlight 업로드, 미니 설치·실행). 정적 118/0·로직 707/0·i18n 누락 없음·tsc 기존 1건, 32·노트 스위트 120/0. 캡처 `~/Desktop/스크린샷/166-배너115-*.png`: SE 독일어·프랑스어 세이람 슬라이드 2줄로 잘림 없음(프랑스어는 부제도 2줄 'rendez-/vous'), 32 독일어 제목 2줄, 한국어(17 Pro 사진첩) 배너 상자 그대로·글줄 1pt 안팎 이동, 큰 글자 XXXL 한국어 1줄 그대로. ⚠ 한 언어 안 슬라이드 높이가 가장 긴 것에 맞춰져 독일어 17 Pro는 수수뮤직 장도 3줄 높이(빈 칸 생김). 스토어 03(de, Pro Max 조건)은 배너 상자 124→133px(3pt) — 메인 판단 대기. ⚠ **Gradle 함정:** 의존성만 바꾸면 `createBundleReleaseJsAndAssets`가 UP-TO-DATE로 옛 JS를 넣는다 — `app/build/generated/assets/react`·`res/react` 지우고 다시 빌드(번들에서 바뀐 문구 확인).
- **12-09 저녁 1.6.6 다시 빌드 — 알람 탭 시계 큰 글자 잘림 고침(85463be, 시계·초 maxFontSizeMultiplier 1.3):** vc21(`~/Desktop/교대알람-1.6.6-vc21.aab`, vc20 지움)·iOS 27(TestFlight 업로드, 미니 설치·실행). tsc 기존 1건·로직 707/0·정적 119/0, 32·노트 스위트 121/0. 캡처 `~/Desktop/스크린샷/166-시계-*.png`: 17 Pro 시뮬 AX-L "16:50:21" 한 줄(예전 "15:…"와 나란히 비교), 보통 글자 모양 그대로, 32 글꼴 1.5도 잘림 없음. 시뮬 글자 크기 large·32 font_scale 1.1·두 기기 VIBRATE allow 되돌림. 체크리스트 디자인 WARN → 고침.
- **12-09 밤 1.6.6 다시 빌드 — 출시 전 검사반(verify-fix·alarm-logic) W1~W5 처리(`2155888`):** vc22(`~/Desktop/교대알람-1.6.6-vc22.aab`, vc21 지움)·iOS 28(TestFlight 업로드, 미니 설치). **W1** 고친버그 47 보강 — JS 판정은 앱이 RESUMED일 때만 불려 앱이 뒤에 있으면 안 먹었다 → `AlarmService.scheduleExpoRepGuard`가 Expo 보조 알림(grp_{시}_{분}_rep1·2) 5초 전에 "메인 울림 중 + 폰 사용 중"이면 그 한 칸만 `NotificationsService.removeScheduledNotifications`(세이람 ExpoTwin 방식). 화면 꺼짐·잠금이면 그대로(워치·전체 화면), 메인 프로세스가 죽으면 Handler도 없어 예비 그대로. **단일 진입점 규칙과의 관계:** 묶음 전체 취소는 여전히 `cancelRepSeries`뿐 — 네이티브는 "울릴 차례인 한 칸"만, 메인이 살아 있을 때만(나머지는 예비). 한계: 하루 근무 변경으로 시각이 바뀐 알람은 본문 시각과 묶음 키가 달라 못 지움(예전처럼 올라옴). **W2** 끈 기록 3분만·시계 뒤로면 무시 **W3** 울리는 중 늦은 울림 버릴 때 START_STICKY **W4** `listAlarmKitOrNull`(오류 null) → 한 번 알람 끄기 판정 건너뜀 **W5** 이 맥 전용(@susu/common git+file·splash 56.0.9 패치) — 이 맥에서만 빌드. 정적 122/0·로직 710/0·i18n 누락 없음·tsc 기존 1건. 기기: 32·노트 vc22 — ①폰 사용 중 보조 알림 안 올라옴 32 6/6·노트 4/4, ②+59초 [끄기] 32 5/5·노트 3/3, ③화면 꺼짐 보조 유지 32 2/2·노트 1/1, ④am crash 뒤 예비 울림 32 1/1, 스위트 124/0 둘 다, 표시 권한 켠 울림 맨 앞 캡처, appops 원복. 미니 28 한 번 알람 끈 뒤 꺼짐. 체크리스트 `docs/release-1.6.6-checklist.md` "검사반 W1~W5".
- **12-09 밤 1.6.6 다시 빌드 — 고친버그 47 남은 한계 고침(사용자 결정 "1.6.6에 고침"):** vc23(`~/Desktop/교대알람-1.6.6-vc23.aab`, vc22 지움)·iOS 29(TestFlight 업로드, 미니 설치). W1 지킴이가 보조 칸을 본문 HH:MM으로 찾아 하루 근무 변경 날엔 못 지웠다 → 울림 인텐트 `triggerAt`·`baseAlarmId`와 Expo 저장소의 예약 시각·`repIndex`·`alarmIds`로 찾음(`AlarmService.expoRepMatchesRing` = JS `src/utils/repGuard.ts expoRepBelongsToRing`, 보조 계획 `groupRepPlan`·`repSlots`를 core.ts가 씀). 같은 분 다른 묶음은 alarmIds로 갈림. logic `rep-guard` 20건·정적 ⑪(d) 먼저 레드. 개발 링크 `testOverride=<분>`(오늘만 대근으로 시각 바꾼 매일 출근 테스트 알람, `clearTestAlarms`가 그날 변경도 지움). 기기(무음·표시 권한 끔·설정 앱 앞): 변경 날 보조 취소 32·노트 1/1, 화면 끄면 예비 유지 32 1/1, 평소 알람 회귀 32 1/1, 스위트 124/0 둘 다, appops 원복·대기 0. 정적 122/0·로직 730/0·i18n 누락 없음·tsc 기존 1건.
- **12-09 1.6.6 남은 일 처리:** 고친버그 56번 스플래시 고침(a361741, 32·노트 각 6/6) · 32 배너 한국어 5장/영어 4장 확인, 32 lang=system 복원 · 배너 중국어 '수수뮤직'→Susu Music(@susu/common v1.1.4, d8c175c) · 스토어 03(출퇴근 알람 목록) 8개 언어 배너 보이게 다시 만듦 — 아이폰·아이패드(deb306b·7bde79a, 아이패드 상태 표시줄 날짜도 각 언어), Play(4c206a5) · final8 216장 확인 문제 0. 옛 03은 store-assets/store-shots/archive-2026-12-09/. **1.6.6 남은 것:** 버전 올리기(release 에이전트)·출시 노트 '작은 버그를 수정했어요' 9개 언어·체크리스트 채워 관리 판정·사용자 '올려'. 스토어 설명 변경(store-assets/aso/) 승인 대기.
- **12-09 밤 1.6.6 다시 빌드 — 하루 근무 변경 날 울림 문구 = 바꾼 시각(고친버그 86):** vc24(`~/Desktop/교대알람-1.6.6-vc24.aab`, vc23 지움)·iOS 30(TestFlight 업로드, 미니 설치). 끄기·스누즈 뒷정리가 본문 HH:MM으로 보조 묶음 키를 만들던 것을 울린 알람 id로(`repGuard.repGroupKeyForRing`, `groupKeyFromBody` 삭제) → 네이티브·Expo·보조 본문이 그날 실제 시각(`ringTimeOn`·`ringBody`). 정적 123/0·logic 757/0·i18n 누락 없음·tsc 기존 1건, 32·노트 스위트 125/0, 변경 날 알림 '20:42 알람'·[끄기] 뒤 보조 없음(32·노트), 앱 울림 화면 끄기·평소 회귀 32. 자세히 `docs/release-1.6.6-checklist.md`.
- **12-09 밤 1.6.6 다시 빌드 — verify-fix WARN-A·B(끄기 뒷정리):** vc25(`~/Desktop/교대알람-1.6.6-vc25.aab`, vc24 지움)·iOS 31(TestFlight 업로드, 미니 설치). A: 같은 분 일반+로테이션에서 로테이션이 덮어쓴 뒤 끄면 일반 알람 Expo 보조가 남던 회귀 → AlarmService `overriddenRings`로 덮어쓴 울림을 적어 끌 때 함께 끄고 JS에 `baseAlarmIds`로 넘김(`repGroupKeysForStop`). 기기에서 더 찾음: 알림 [끄기] PendingIntent가 IMMUTABLE만이라 첫 울림 id가 굳어 덮어쓴 지금 울림의 네이티브 +1/+2분 보조가 다시 울림 → 끄기·스누즈가 지금 울림·덮어쓴 울림 id 모두 cancelReps + UPDATE_CURRENT. B: consumeLast* 취소가 시작 재예약 뒤에 돌아 다음 회차 보조를 지우던 것 → `cancelRepSeries(idBase, dueBy)`로 이번 회차 칸만(`repCancelDueBy`·`repSlotsToCancel`). CLAUDE.md `{time}` 규칙은 표시 규칙으로 고쳐 씀. 정적 124/0·logic 785/0·i18n 누락 없음·tsc 기존 1건, 32·노트 스위트 126/0, 기기 32 3/3·노트 1/1(체크리스트 "끄기 뒷정리 WARN-A·B").
- **12-09 밤 1.6.6 다시 빌드 — iOS AlarmKit 울리는 중 앱 열기 두 문제(사용자 "둘 다 1.6.6에 고침"):** vc26(`~/Desktop/교대알람-1.6.6-vc26.aab`, vc25 지움 — JS 공용 파일이 바뀌어 올림, Android 동작은 그대로)·iOS 32(TestFlight 업로드, 미니 설치). ① 울리는 요일 반복 알람이 앱을 열면 꺼지고 다음 주로 → 재예약 뒤에도 남는 예약(울리는 중·다시 울림 대기)은 다시 걸지 않음(`alarmKitSurvivorIds`·`isAlarmKitBusy`, Swift `schedule()`도 덮어쓰지 않음), 바뀐 설정은 다음 복귀 재예약(`consumeAlarmKitDeferred`). ② 울리는 중 앱을 열면 시스템 배너가 사라져 끌 곳이 없음 → 기존 울림 카드(AlarmRinging)를 iOS에서도 source 'alarmkit'으로(시작·복귀·앞에 있을 때 `onAlarmsUpdated`), [끄기]=AlarmKit stop·[5분 후 다시]=countdown. logic 808/0·정적 126/0(⑭⑮ 레드→그린)·i18n 누락 없음·tsc 기존 1건, 미니 5/5(`166-ios32-*.png`), 32·노트 스위트 128/0·32 울림 카드 끄기 회귀, susu-design PASS 8/WARN 1(원래 있던 [5분 후 다시] 누르는 높이). 한계(다른 모달이 열린 채 울림)는 아래 vc27·iOS 33에서 고침. 체크리스트 "iOS AlarmKit 울리는 중 앱 열기".
- **12-09 밤 1.6.6 다시 빌드 — 다른 팝업이 열린 채 울리면 iOS 울림 카드가 안 뜨던 한계 고침:** vc27(`~/Desktop/교대알람-1.6.6-vc27.aab`, vc26 지움)·iOS 33(TestFlight 업로드, 미니 설치). 울림 시작 때 열린 RN 모달 19개(10개 파일)를 저장 없이 닫고(`useCloseOnRinging` 등록부 `ringingModals.ts`), iOS는 Alert·공유 창도 Swift `dismissPresented`로 닫은 뒤 카드, onShow 안 오면 다시 띄움(`useRingCardGate`). logic 819/0·정적 127/0(새 체크 레드→그린 — 새 <Modal>은 등록 안 하면 FAIL)·i18n 누락 없음·tsc 기존 1건, 미니 3/3(`166-ios33-*.png`), 32·노트 스위트 129/0·32 편집+달력 연 채 울림 끄기, susu-design PASS 5. 체크리스트 "울림 카드 — 다른 팝업".
- **12-09 밤 1.6.6 다시 빌드 — verify-fix(b644736..e245ebe) PASS·WARN 3 처리:** vc28(`~/Desktop/교대알람-1.6.6-vc28.aab`, vc27 지움)·iOS 34(TestFlight 업로드, 미니 설치). W-a 앱 안 [끄기]·[5분 후 다시] 실패 시 카드가 사라진 채 울림 → Swift가 실패 기록·성공 수만 반환, JS가 적으면 AlarmKit 목록을 다시 읽어 카드 다시(`recheckIfIncomplete`). W-b 앱 켠 채 밖에서 끄면 미룬 재예약이 늦던 것 → `onAlarmsUpdated`에서 울림 모두 끝(`alarmKitSettled`)+미룬 표시일 때 한 번(표시 먼저 지움·재진입 가드). W-c 카드 재시도 소진 → 복귀 때 초기화, 첫 check catch. logic 831/0·정적 128/0(④ 레드→그린)·i18n 누락 없음·tsc 기존 1건, 미니 4건(`166-ios34-*.png`), 32·노트 스위트 130/0. 한계: W-a 실패·W-b 이벤트 재예약은 기기 재현 불가(logic·정적). 체크리스트 "verify-fix WARN 3".
- **12-08 배너 공용 부품 교체 완료(57db392, @susu/common v1.1.3 — 사진첩 Play 공개로 Android에도 사진첩).** 9개 언어 전부, 후원은 한국어+Android만. 확인: 정적 114/0·로직 686/0·iOS 시뮬 한국어 사진첩 슬라이드(직접 봄). **남은 것:** 32·노트 배너 화면 촬영(한국어·영어, 사진첩·후원 슬라이드) — 12-08 밤 세이람 시험 중이라 못 함, 32 앱 언어가 lang=ko로 고정돼 있으니 찍은 뒤 lang=system 복원 · 스토어 스크린샷 02 8개 언어 재촬영.
- **1.6.6에 같이 고칠 것 — 고친버그 56번(12-02 관리 전달):** Android 12~13(API 31~33)에서 앱을 켜는 도중 화면이 꺼지거나 잠기면 시작 화면(스플래시)이 안 걷힘. 교대알람은 expo-splash-screen 56.0.9, `SplashScreenManager.kt` 79줄(S..TIRAMISU 우회 코드). 사진첩 고침(커밋 `103d530`): `patches/expo-splash-screen+56.0.16.patch` + package.json Android buildFromSource ["expo-splash-screen"] — 버전이 달라 패치를 56.0.9에 맞춰야 함. 시험: 32(Android 13)·노트(Android 12)에서 앱 켜는 중 화면 끄기/잠그기. **iOS 기기 시험은 미니·8로만 — 사용자 폰(17 Pro Max)은 12-04부터 직접 연결 금지, TestFlight로만(`본부/규칙/testflight.md`).** 55번(R8·백그라운드 작업)은 해당 없음. **업그레이드 원칙(12-02, `본부/규칙/출시앱-체크리스트.md` 0번):** 찾은 문제는 그 판에서, 체크리스트 전 칸·기기 칸은 실기기, 제출 전 체크리스트 보이고 "올려" 받기.
- 8(iPhone 8+, iOS 16)에 1.6.5 Release 설치됨(ios-deploy, 실행 확인은 기기에서 직접).
**1.6.5 iOS — 2026-11-28 App Store 심사 제출(빌드 23, WAITING_FOR_REVIEW) — 재제출 금지.** 사용자 "다 완성되면 애플 구글에 올리고" 직접 승인. 내용(iOS만): 잠금 화면 [알람 끄기]가 앱을 열지 않고 처리(1628e3e), iOS 26+ 진동만 알람도 AlarmKit(무음 30초)으로 울려 맥·워치로 넘어가지 않음(bfefbbf), iOS 26+ 요일 반복 알람 예약 안 되던 문제(1b9deed). 출시 노트 15개 로캘 `store-assets/listings/release-1.6.5.json`. TestFlight 22는 진단 전 시험판, 23이 제출본. Android는 변경 없어 Play 1.6.4(vc17) 그대로 — 올리지 않음.
- **11-28 폰 직접 시험(워치 없음·맥 iPhone 알림 켬·진동만·실제 예약 경로):** 잠금+앱 종료 / 잠금+실행 중 / 해제+홈 / 해제+앱 화면 — 4개 모두 진동·끄기·다시 안 울림 통과. 원인 확정: 일반 알림은 맥 iPhone 알림이 켜지면 맥에만 뜸(켬/끔 재현), 이어폰 무관. 요일 반복 수정 뒤 '기타' weekly 08:00 예약 확인, report=1의 alarmkit.failures 0건. 고친버그-공통 44·45 추가, 관리에 세이람용 자료 전달.
- **남은 일:** 요일 반복 알람 실제 울림 확인(다음 기회 — '기타'는 사용자가 끔) · AlarmKit '한 번' 알람은 울린 날 목록에 켜짐으로 남음(다음 날 꺼짐, 1.6.3부터 소리 알람도 같음 — 앱 열 때 끄면 울림 중 꺼질 위험이라 보류) · iOS 26 미만·AlarmKit 거부는 맥·워치 라우팅 문제 남음 · feature/lock-dismiss를 main에 합치기 · 출시 노트는 앞으로 "작은 버그를 수정했습니다"만(사용자 11-28, 이번 1.6.5는 그대로 둠).
**1.6.4 iOS 다시 알림 — feature/ios-snooze(11-25, main 미병합·번호 안 올림).** 아이폰 알람에 [5분 후 다시](세이람과 문구·순서·5분 같게). AlarmKit은 snoozeMin 5(카운트다운, 일정 바뀌면 `alarmKitKeepIds`로 취소), Expo 경로(iOS 26 미만·거부·진동만)는 알림 버튼 → `notifications/snooze.ts scheduleIosSnooze`(기록 {알람 id, 근무일, 울린 시각}, `reconcileSnooze`가 `snoozeStillDue`로 판정, 앱만 열면 유지). 취소 단일 진입점 `snooze.ts cancelSnooze`. Android 알림·워치 스누즈는 계속 끔. 시뮬(알림 버튼·5분 뒤 예약·시간 변경/연차면 사라짐·다시 열면 유지)·32 스위트 112/0 확인. 남은 것: 폰에서 AlarmKit 울림 화면 [5분 후 다시] 버튼·카운트다운 뒤 재울림·카운트다운 중 근무 변경(시뮬은 버튼이 안 그려짐), 출시 노트 초안 `store-assets/listings/release-1.6.4.json`.
**1.6.3: Play vc16 11-25 19시대 검토로 보냄(1.6.2 Play 공개 확인 뒤) — 재제출 금지. App Store는 1.6.2(빌드 15) 심사 통과 즉시 1.6.3(빌드 16) 버전 만들어 제출(사용자 승인됨, 되묻지 않음).** 1.6.3(vc16·iOS 빌드 16) 준비 끝(11-25): `feature/ring-card`를 main에 병합(7ad90af), AAB `~/Desktop/교대알람-1.6.3-vc16.aab`(vc15 AAB는 1.6.2 심사 끝날 때까지 둠), TestFlight 16 VALID, 출시 노트 `store-assets/listings/release-1.6.3.json`(iOS는 "안정성 개선" 한 줄 — 울림 카드·스누즈는 Android 전용), 체크리스트·대조표 `docs/출시-체크리스트-1.6.3.md`. 노트에서 울림 카드(한국어·영어, 야간 퇴근=근무일)·끄기·5분 후 재울림·스누즈 뒤 근무 변경/시간 변경이면 안 울림·앱 다시 열기 유지·맨 앞(화면 꺼짐·영상 위·뒤로·홈·본문 누름·종료 뒤)·울림 중 새 버전 안내 안 뜸·허용 안내 확인, 캡처 `~/Desktop/스크린샷/163-노트-*`·`163-32-*`. 올릴 때: Play는 `~/.playconsole/play-upload.mjs`로 vc16 + 노트, iOS는 버전 1.6.3 만들고 빌드 16 연결 + iOS 글. 남은 것: 스토어 스크린샷 9개 언어 재촬영(시안 승낙 필요), 보안 잠금 위 실기기(두 기기 보안 잠금 없음), 플립 커버, iOS 실기기(TestFlight 16).
**1.6.2(vc15·iOS 빌드 15) — 11-25 두 스토어 제출: Play production 검토 중(vc15), App Store WAITING_FOR_REVIEW — 재제출 금지.** 사용자 "올려" 직접(11-25). 체크리스트 `docs/출시-체크리스트-1.6.2.md`, 출시 노트 `store-assets/listings/release-1.6.2.json`. 다음: 공개 뒤 Play판 1.6.1 폰에서 새 버전 안내 확인, 폰 TestFlight 15 확인. 1.6.3은 위 줄.
**1.6.3 울림 카드 — main 병합됨(7ad90af, 11-25).** 시안 `docs/시안/울림화면-카드-시안.html` "바꿀 모양" — JS `AlarmRinging.tsx`·커버 `CoverAlarmActivity.kt` 같은 카드(밤하늘·근무 이름·근무일 날짜·보라 원 끄기·"5분 후 다시"), 시간·이모지 없음. 스누즈는 네이티브 ACTION_SNOOZE 한 길(지금 울림의 소리·진동 설정 유지, baseAlarmId 게이트, rescheduleAll이 스누즈를 더는 안 지움, JS `alarmSnoozed`로 Expo 보조 취소). 근무일은 예약→원장(`wdate`)→울림으로 전달. 32·노트 확인, 플립 커버는 기기 없어 못 봄. 캡처 `~/Desktop/스크린샷/울림카드-*`.
vc15 추가: 새 버전 안내(6e08162, ⚠️ iOS 빌드 14엔 AppUpdate pod가 빠져 있었음 → pod install, testflight.sh에 가드) · 울리자마자 끄면 지연 맨앞 호출 취소(`AlarmService.cancelPendingRingLaunch`) · 최근 앱 낡은 울림 인텐트면 잠금 위 플래그 바로 해제(`MainActivity.isStaleRingingIntent`) · 저장 직후 허용 안내(알림 권한→다른 앱 위 표시→전체 화면 알림, `useAlarmScreenAsk.askAfterSave`) · 설정에 배터리 최적화 줄(창으로는 절대 안 띄움). 스위트 32·노트 107/0.
1.6.2 = ① 울리는 중 Expo 알림 본문 누름 → Android는 끄지 않고 울림 화면(판정 `src/utils/alarmResponse.ts` responseAction, iOS는 그대로 끔) ② 끈 뒤 잠금 위 표시 해제(`MainActivity.onRingingEnded` ← AlarmService 끄기·스누즈·onDestroy, 커버 화면도 닫음) ③ 끈 알람의 표시된 알림 지우기(`dismissPresentedAlarm`) ④ 표시 권한 안내 "교대알람"/RotaWake ⑤ 울림 화면·상시 알림에 앱 이름(세이람 1.2.3 모양, AlarmKit 제목엔 안 붙임 — 시스템이 앱 이름 표시). 근무표 알람 울림 제목은 이미 근무일 기준 근무 이름("초번 출근", 자정 넘는 "야간 퇴근") — 32·노트 확인. 개발 딥링크 `testShift=<분>[&night=1]` 추가.
남은 것: iOS 실기기 확인(TestFlight 15), 스토어 스크린샷 9개 언어 재촬영(공유 줄·오늘 버튼 변경분, 시안 승낙 필요), 32 잠금 위 확인(32는 화면 잠금 없음), 검사반 에이전트 미실행, 안드로이드 카톡 공유는 노트 카톡 미로그인이라 대화방 선택 전까지만(링크는 공유 글에 들어감 확인).

(이전) **1.6.1 — Play vc13 공개(11-24 확인), iOS 빌드 12 심사 대기 — 재제출 금지.** (업로드는 서비스 계정 키 `~/.playconsole/play-upload.mjs`) 1.6.1 = 근무표 링크 바로 열기(유니버설 링크/App Links)·보낸 사람 이름, 새 형식 [업데이트] 안내, 알람 화면 맨 앞(Android)·시간 민감 알림(iOS), 달력 '오늘' 버튼 항상, 공유 탭 이름 줄바꿈. 출시 노트 `store-assets/listings/release-1.6.1.json`. App ID에 Associated Domains를 ASC API로 켬. 1.6.0은 두 스토어 공개 중.

**1.6.2에 고칠 것 — 알람 맨 앞 실기기 점검(11-25, 1.6.1 vc13, 32·노트, 스크린샷 `~/Desktop/스크린샷/맨앞161-*`):**
1. 울리는 중 Expo 알림 본문을 누르면 울림 화면 대신 알람이 꺼짐 — `src/hooks/useAlarmNotifications.ts` 응답 리스너가 액션/본문 탭을 구분 안 함. `DEFAULT_ACTION_IDENTIFIER`는 끄지 말고 울림 화면 열기(워치·잠금 '알람 끄기'는 그대로).
2. 끈 뒤에도 MainActivity가 보안 잠금 위에 남음(잠금 해제 없이 앱 사용 가능) — `MainActivity.kt` `applyRingingWindowFlags`의 showWhenLocked를 끈 시점에 해제.
3. 지난 알림이 알림 줄에 쌓임 / 표시 권한 안내 문구 '"알람"을 찾아주세요' → '교대알람'.
통과: 잠금 위·뒤로·홈·다른 앱·전체 화면 영상 위·완전 종료 뒤·재부팅 직후·아이콘 누름·권한 끔 안내. 한계: 표시 권한 끔+화면 켜짐이면 알림 줄만(안내로 대응), iOS 진동만 알람·iOS 26 미만은 시간 민감 알림. 확인 못 함: 32의 2·4·6(PIN 잠금), Android 14+ 전체 화면 알림 안내, 안드로이드 카톡 공유.
32에 꺼진 '테스트 알람' 3개 남음(예약 0건) — 잠금 풀면 `clearTestAlarms=1` 딥링크로 지우기.
11-25 아이폰 카톡 글 공유 실패는 카카오톡 쪽 문제였고 저절로 풀림(메모 앱도 같이 실패) — 코드 수정 없음.

### iOS 1.6.0 제출 내용 (2026-11-23)
- 15개 로캘: 새 기능 = `store-assets/listings/release-1.6.0.md`의 App Store 글. 설명 = 1.5.3 설명 + "하루 근무 변경" 다음에 공유 단락 + 아이폰 안내 단락에 AlarmKit 한 줄(iOS 26 이상 무음·집중 모드에서도). fr·de는 4000자 때문에 무음 안내 문장을 AlarmKit 문장으로 바꾸고 위젯 단락을 줄임. 키워드는 기존 + 공유 낱말(공유/share/共有/共享/分享/compartir/partage/teilen/compartilhar).
- 스크린샷: `~/Desktop/스크린샷/store-1.6.0/{iphone63,ipad13}/<언어>/01~08`(만든 도구 `tools/store-160.py`·`store-160-copy.json`, 미리보기 `미리보기-<언어>.jpg`). APP_IPHONE_61·APP_IPAD_PRO_3GEN_129 각 8장, 240장 처리 완료.
- 나라: 175곳 중 174곳. 중국 본토는 Apple이 CANNOT_SELL(허가 필요)로 막음. 새 나라 자동 포함 켜짐.
- 심사 메모: 1.6.0 새 기능(AlarmKit·메시지 링크 공유(서버·로그인 없음)·소리 고르기) + 앱 기본 설명을 영어로 새로 씀(옛 2.1 답변 긴 글은 4000자 때문에 줄임).
- 시뮬(아이폰 17 Pro·아이패드 Pro 13)은 clearAll·공유 지움·한국어로 되돌림.

## 다음 판 1.6.0 = AlarmKit 알람 + 근무표 공유 (2026-11-22 사용자 지시, 총괄 창 전달)
- 사용자 원문: "교대알람 ios26 알람 잘되 새이람도 같이 적용해줘 이 내용하고 데이타 공유 도 다음 버전에 같이 적용해줘 지금 이미지 올린것 통과되면 바로 올리게 작업해줘 이 버전 까지 올리면 일단 걔획한건 다 올리는거야"
- **AlarmKit 알람은 사용자가 폰에서 잘 울린다고 확인(2026-11-22).** 1.5.4는 따로 내지 않고 1.6.0에 근무표 공유와 함께 넣는다. 전 세계 출시도 같은 판(`본부/가족공유-준비.md`).
- 근무표 공유 시안: `docs/시안/근무표공유-시안.html`(11-22, 승낙 기다림 — 화면 4장과 정할 것 6가지).
- 순서: 근무표 공유 시안 → 사용자 승낙 → 개발(Opus) → 점검 → TestFlight·내부 테스트까지 미리. 1.5.3·Play 스크린샷 결과 전에는 재제출 금지, 심사 제출은 사용자에게 한 번 확인.
- **세이람이 가져갈 AlarmKit 파일:** `modules/alarmapp-alarmkit/`(Swift 모듈·podspec·expo-module.config.json), `src/utils/alarmkitRoute.ts`(분기 한 곳), `src/utils/notifications/alarmkit.ts`(직렬 큐), core.ts의 `viaAK` 세 갈래, `targets/widget/AlarmLiveActivity.swift`(+`AlarmWidget.swift`·`expo-target.config.js` 등록), 권한 문구 `NSAlarmKitUsageDescription`(`app.json` + `locales/*.json` 9개), Swift가 부르는 소리 `alarm_long.wav`·`silent_short.wav`, 테스트 `scripts/logic-tests/alarmkit.test.js`·정적 체크. 전체 목록은 `git show --stat fcc8938`.
  - 주의: ① 진동만 알람은 AlarmKit에 못 넣음(기존 방식 유지) ② AlarmKit 알람엔 보조(rep) 알림을 걸지 않음 ③ 재예약 때 AlarmKit 전체 정리는 원장(UserDefaults UUID→id) 기준, 울리는 중인 켜진 알람만 보존 ④ AlarmKit은 약한 링크 — iOS 26 미만에서 죽지 않게 ⑤ 모듈 이름·App Group은 세이람 것으로 바꿀 것 ⑥ Android는 무관.
- 알람 소리 고르기(앱에 넣은 소리 여러 개 중 선택)는 사용자에게 제안만 함, 아직 미정.

## 진행 중 — 알람 소리 고르기 (1.6.0, 2026-11-23, 세이람도 같은 작업 진행 예정)
- **현재: 개발 완료(2026-11-23).** 시안 승낙 → 구현 → Android 32·노트 Release 설치(기기 테스트 88/88) → 폰 Release 설치 → TestFlight.
  - 표 한 곳: `src/constants/alarmTones.ts`(id·이름·iOS 파일 `assets/sounds/tone_*.caf`·Android `res/raw/snd_*.m4a`), 네이티브 `AlarmTones.kt`.
  - 전달: core.ts(`notifSound(soundOn, tone)`·data.tone) → `scheduleNative(…, tone, crescendo)` → AlarmModule → AlarmStore(`tone`/`cres`) →
    AlarmScheduling 인텐트 → AlarmReceiver(본·+1/+2분 rep) → AlarmService(`AlarmTones.rawRes`, 스누즈도 같은 소리). AlarmKit은 `sound` 필드.
  - UI: `src/components/AlarmForm/ToneSelector.tsx`(일반·근무표 폼 둘 다, 진동만이면 흐림), 미리듣기 `src/utils/tonePreview.ts`(미디어 음량 3초, Android AlarmModule.previewTone / iOS AlarmappAlarmKit.previewSound).
  - 점점 크게(Android): 켜면 2%에서 20초. 꺼져 있으면 예전 그대로(15%에서 15초 페이드).
  - 테스트: `scripts/logic-tests/alarm-tone.test.js`, 정적 체크 ⑦(하드코딩 금지·파일 존재·30초·전달 경로).
  - iOS `ios/`는 git 밖 — 이번엔 xcodeproj(ruby)로 caf 6개를 리소스에 직접 넣음. prebuild하면 app.json sounds로 다시 들어감.
  - 아직 실제 알람 소리(고른 소리로 울리는지)는 사람이 귀로 확인 못 함.
- 소리: freesound CC0 6개, 고음질 미리듣기 mp3를 `~/Desktop/알람소리/01~06_*.mp3`에 받아 둠
  (디지털비프 20초·종소리행진 31·옛날자명종 31·마림바 77·잔잔한피아노 34·오르골왈츠 59초). 30초 이하로 자를 것.
- 설계(시안): 알람 수정 화면에 "알람 소리" 한 줄 → 시트에서 기본+6개, 누르면 3초 미리듣기. 알람마다 저장, 기존 알람은 '기본'.
  점점 크게 토글도 뺌(11-23, Android 기본이 이미 15초 페이드인 — 네이티브 crescendo 경로는 항상 false로 남김). 폰 벨소리는 뺌(11-23 결정). 근무표 알람도 알람당 소리 하나(11-23 결정). 개발 중.
- 가져갈 때 주의:
  ① iOS 알림 소리는 앱 번들 안 파일만, 30초 이하·CAF(IMA4) 권장(~1MB 이하). AlarmKit은 `.named(파일명)`.
     iOS는 폰 벨소리·음량 조절 불가.
  ② Android 소리 파일은 `res/raw`(이름 소문자·영문), 실제 울림은 네이티브 AlarmService가 재생 → 알람에 소리 id를 넘겨
     AlarmManager 예약 데이터·`AlarmStore`(부팅 복구)에도 저장해야 함. Expo 알림 채널은 소리가 채널 단위라 소리별 채널 필요.
  ③ 진동만 모드는 기존 무음 파일(`silent_short.wav`) 경로 유지 — iOS 진동이 안 오는 사고 방지.
  ④ 재알림(rep 묶음)·스누즈·워치 끄기도 같은 소리로 울리는지 확인. 소리 이름 9개 언어 번역.
- 교대알람 현재 소리 파일: `assets/alarm_long.wav`(기본), `assets/silent_short.wav`, android `res/raw/` 같은 이름.

- **1.6.0 출시 뒤 고쳐 둔 것(다음 판에 포함, 기기 미확인 — 2026-11-24):** 공유 탭 이름 칸을 옆 스크롤 → 줄바꿈(`ShareBar.tsx`, 화면 끝 잘림 해결).
- 달력 '오늘' 버튼을 항상 보이게(세이람과 같게, 11-24, 32 확인). 달력 머리 줄이 바뀌어 다음 판 스토어 스크린샷 재촬영 대상.
  안내 페이지(`docs/s/index.html`, 이미 배포됨): Android는 intent:// 로 열기(32 크롬 확인), LINE 안 브라우저면 `openExternalBrowser=1`로 Safari/Chrome에서 다시 열기(미확인).

## 끝남 — iOS 26 AlarmKit 알람 (2026-11-21 구현·커밋 fcc8938, 11-22 폰에서 사용자 확인)
- **Fable 직접 점검(11-21):** 정적 76/0, logic-tests 248/0, i18n 누락 없음, tsc 새 오류 0(기존 Reactotron 1건). 코드: 분기는 `usesAlarmKit` 한 곳, 세 예약 지점 모두 AlarmKit이면 Expo 미예약, 요일 weekly는 이날끄기·근무변경·공휴일 없을 때만. 시뮬 스샷은 다이내믹 아일랜드뿐 — **전체 화면 울림·끄기 버튼은 실기기 미확인.**
- ⚠️ 사용자 폰(iOS 27)의 실제 소리 알람 110·111·112가 이미 AlarmKit으로 옮겨져 있음(27건). 첫 실제 울림 때 끄기 확인 필요.
- 남은 일: 폰 수동 확인(3환경·무음/집중·끈/삭제 알람 안 울림·이날끄기·권한 끄면 기존 방식·워치), 8은 프로파일에 UDID 없어 미설치(iOS 16 미확인). 다시 울림 버튼은 `SNOOZE_ENABLED=false`라 숨김. 1.5.3 심사 결과 뒤 1.5.4로 번호 올려 제출.
- 목표: iOS 26 이상은 AlarmKit으로 기본 시계 알람처럼 울림(무음·집중 모드 통과, 시스템 울림 화면). **자동 전환**(권한 허용 → AlarmKit, 거부·iOS 26 미만 → 기존 Expo 방식), 설정 항목 없음. Android 무변경.
- 분기 한 곳: `src/utils/alarmkitRoute.ts` `usesAlarmKit(alarm, 모드)` = iOS 26+ & 권한 허용 & **소리 알람(snd='default')**. 진동만 알람은 Expo(무음 파일 방식) 유지 — AlarmKit엔 "진동만" API가 없음.
- 구조: 네이티브 `modules/alarmapp-alarmkit`(UserDefaults 원장 UUID→알람 id, AlarmKit 약한 링크), JS `src/utils/notifications/alarmkit.ts`(직렬 큐). core.ts 세 예약 지점이 `viaAK`로 갈라지고 보조(rep) 알림은 AlarmKit 알람에 안 건다. 요일 반복은 AlarmKit weekly 한 건, 나머지는 기존 14일 루프 그대로 날짜별 예약(UUID = 알람 id+근무일 해시라 겹쳐도 덮어씀). rescheduleAll은 매번 모드 재판정 → AlarmKit 전체 정리(울리는 중인 켜진 알람만 보존) → 재예약.
- 위젯 확장에 `AlarmLiveActivity.swift`(카운트다운용, 울림 화면은 시스템이 그림). `[다시 울림]`은 `SNOOZE_ENABLED`(지금 false)를 따른다 — 켜면 5분 카운트다운 버튼이 생김.
- 개발 딥링크: `akTest=<분>`(무음 AlarmKit 테스트 알람, 앱을 앞으로 가져오면 재예약이 지움), `report=1`에 `alarmkit` 항목(권한·모드·예약 목록).
- **남은 일:** 폰(iOS 26+) 수동 확인 — 잠금/백그라운드/앱 화면 3환경, 무음 모드, 끈 알람이 안 울리는지, 잠금 화면 울림 화면에 끄기 버튼이 보이는지(시뮬은 Dynamic Island 형태만 확인). 8(iOS 16) 기존 방식 확인. 그 뒤 1.5.3 심사 결과 → 1.5.4로 번호 올려 제출.
- 버전 번호는 아직 1.5.3 그대로.

## 스토어 상태 (2026-11-21)
- **iOS 1.5.3(빌드 7)**: App Store 심사 대기(WAITING_FOR_REVIEW), 통과하면 자동 출시. 내용 = 새 스크린샷 8장(15개 로캘, 아이폰 6.3·아이패드 13) + 위젯 날짜 두 줄 꺾임 수정. 확인: `node ~/.appstoreconnect/asc-submit.mjs com.danielpark.alarmapp 1.5.3`(확인만, `--go` 금지).
  - 판매 중인 판은 1.5.2(위젯 추가).
- **Play 스토어 등록정보**: 9개 언어(ko-KR en-US ja-JP zh-CN zh-TW es-ES fr-FR de-DE pt-BR) 휴대전화 스크린샷을 새 8장으로 바꿔 **검토로 전송함**. 통과하면 자동 반영(관리형 게시 꺼짐). 확인: Play Console → 교대알람 → 게시 개요.
  - **AI 애셋 선언은 "애셋 라벨 지정 안함"** — 사용자가 직접 고른 값("AI 라벨은 항상 사용하지 않은 것으로"). 다음에도 사용자에게 확인하고 같은 값으로.
  - 그래픽 이미지(1024×500)·짧은 설명("확실하게 울리는 알람")은 안 바꿈.
- **Android 1.5.2(vc11)**: AAB `~/Desktop/교대알람-1.5.2-vc11.aab` 준비됨, **아직 안 올림**. 세이람이 Play에 공개된 뒤 사용자가 올린다. 위젯 수정은 iOS만이라 Android는 그대로.

## 스토어 스크린샷 (새 방식, 모든 앱 공통)
- 방법: `~/.claude/store-screenshots.md`(본부 `규칙/스토어-이미지.md`). 종이 콜라주 + 큰 문구, 1·2번 장은 폰이 이음매에 걸쳐 이어짐.
- 8장 순서: 01-hero, 02-calendar, 03-reliable, 04-widget, 05-rotation, 06-override, 07-cycle, 08-everyday.
- 다시 뽑기: `tools/store-pano-all.sh` → `tools/store-final8.sh`. 문구는 `tools/store-pano-copy.json`·`store-shot-copy.json`(9개 언어).
- 결과물: `store-assets/store-shots/final8/{play,iphone63,ipad13}/<언어>/`(Play 업로드용 JPEG는 `final8/play-jpg/`). 위젯 원본 캡처는 `store-assets/screenshots/widget-2026-11-21/`. **둘 다 용량 때문에 git에 없음(.gitignore), 맥에만 있다.**
- 시안 페이지: https://claude.ai/artifact/7ucdhp5bhr6QYsKriA1AhQ
- Play Console 올리는 법: 크롬 u/2 → 스토어 등록정보 → 기본 등록정보 수정 → 언어별로 예전 장 삭제 → 애셋 추가에 8장 업로드(순서가 섞이니 삭제 후 애셋 목록에서 1→8 순서로 다시 추가) → 다음 → AI 선언 → 저장 → 게시 개요에서 검토 전송.

## 남은 일 / 사용자 결정 대기
1. **심사 결과 확인**(애플·구글 메일). 거절이면 사유를 보고 고친다.
2. 사용자가 TestFlight 빌드 7로 **실제 폰에서 위젯 확인**(수정은 시뮬레이터 캡처로만 확인함).
3. 다른 언어 아이폰 스크린샷 4번 장에 작은 한국어("교대알람" 위젯 이름표, 아이패드는 상태바 날짜)가 남아 있음 — 지적되면 시뮬레이터 시스템 언어를 바꿔 다시 찍는다.
4. Android 중간 위젯: 프랑스어·일본어에서 글이 두 줄로 접힘(미수정).
5. Play 짧은 설명의 단정 문구("확실하게 울리는") 손볼지, 그래픽 이미지를 새 가로 그림(`tools/store-banner.py`)으로 바꿀지.
6. ~~1.6.0 "근무표 공유"~~ 끝남(Play 11-23 공개, iOS 심사 중). 다음 판(1.6.1)은 위 48~49줄의 작은 수정 묶음뿐 — 새 기능 계획 없음.
7. 나중 후보: 위젯에 세이람 일정.
8. 2027-10-01까지 공휴일 표에 2029년분 추가(예약 작업 있음). 8+(iOS 16.7)는 Xcode 16.4가 있어야 설치 가능(보류).

## 시뮬레이터에 남겨 둔 것
- iPhone 17 Pro(90DC76C2…)·iPad Pro 13(M5)(3FABDE8C…): 교대알람 설치, 데모 근무표, 3페이지에 위젯, 상태바 9:41 고정. 스크린샷 다시 찍을 때 재사용. 세이람 위젯 페이지는 건드리지 말 것.

## 기기
| 이름 | 식별자 | 비고 |
|---|---|---|
| 32 (Galaxy A32, Android 13) | adb `RF9R3049REV` | 주 테스트·스크린샷 기기, 알람 0개 |
| 노트 (Note10+, Android 12) | adb `R3CM909QRGK` | 알람 0개 |
| 폰 (iPhone 17 Pro Max) | `00008150-000C61A11AE9401C` | 사용자 실사용 기기 — 데이터 건드리지 말 것 |
| 미니 (iPad mini 6) | `00008110-00061C9C02FB801E` | 사용자 알람 105/106 있음 → `clearAll` 금지, `clearTestAlarms`만 |
| 8+ | `eb9c87802243c86d7f63cb0b04cd15784f60d8cc` | iOS 16.7, 위 3번 참고 |

- **테스트 알람은 모든 기기에서 진동만**(사용자 지시).
- iOS 화면 캡처가 안 돼서 `report=1` 딥링크로 상태를 AsyncStorage에 저장 후 devicectl로 꺼내 읽는다.

## 자주 쓰는 명령
```bash
# 정적 검사(71개) — 알람 파일 수정 시 필수
./scripts/test-alarm-suite.sh --static
# Android 빌드(lintVital은 환경 문제로 제외)
cd android && ./gradlew bundleRelease assembleRelease -x lintVitalAnalyzeRelease -x lintVitalReportRelease -x lintVitalRelease
# iOS 빌드(미니 대상, 같은 app.app을 폰에도 설치 가능)
xcodebuild -workspace ios/app.xcworkspace -scheme app -configuration Release -destination 'id=00008110-00061C9C02FB801E' -allowProvisioningUpdates DEVELOPMENT_TEAM=T5Z6ACK2PU CODE_SIGN_STYLE=Automatic build
xcrun devicectl device install app --device <UDID> ~/Library/Developer/Xcode/DerivedData/app-amzralgzijzqardetzrduialcpmj/Build/Products/Release-iphoneos/app.app
# 개발 딥링크(잠금 키 필요, 같은 URL은 1회만 처리되므로 n=<임의 숫자> 추가)
adb -s RF9R3049REV shell am start -a android.intent.action.VIEW -d "alarmapp://?k=1ef80163d089870d\&lang=en\&tab=calendar\&n=1" com.danielpark.alarmapp
```
딥링크 종류: `testAlarm=<분>`, `testPattern=night`, `demo=1`/`demo=2`(스크린샷용), `clearAll=1`, `clearTestAlarms=1`, `report=1`, `lang=<코드|system>`, `tab=calendar|alarms|share|settings|add`.

## 일하는 방식 (사용자 요청)
- TDD: 정적 체크·로직 테스트 먼저 → FAIL 확인 → 수정 → PASS.
- 변경마다 에이전트로 검증: verify-fix(커밋 전), alarm-logic(알람 로직), bug-tracker(이력), android-build / ios-build.
- Android 알람은 Expo 알림 + 네이티브 AlarmManager **둘 다** 예약·취소.
- 작업이 끝나면 **커밋·푸시 여부를 사용자에게 묻는다.** "마무리"라고 하면 커밋 → 푸시 → 현황판·이 파일 갱신 → 짧은 보고까지 한 번에(대화 비우기·리모트는 건드리지 않음)(`~/.claude/CLAUDE.md` 본부 절).
- 배터리를 더 쓰는 방식(iOS 백그라운드 오디오 등)은 하지 않는다.
- 자격증명 입력·결제·법적 선언은 사용자가 직접. Play Console 스토어 등록정보(스크린샷)는 사용자가 시키면 크롬(u/2 프로필, Susu Development)으로 Claude가 올린다. AAB 업로드는 사용자가 직접.
- 계획은 Fable, 실행은 Opus 에이전트(`model: "opus"`), 결과 점검은 Fable이 직접.

## 2026-11-26 미니 실기기 확인(1.6.4 빌드 18, iPadOS 27.2.1, 진동만, `scripts/ios-device-test.sh` 자동 조작 — main ddaa35c)
- (a) 진동만 알람 알림에 [알람 끄기]·[5분 후 다시] 둘 다 있음 — 통과(`~/Desktop/스크린샷/미니-164-07-펼친알림.png`)
- (b) 앱 백그라운드에서 [5분 후 다시] → `snooze_grp_*` + 보조 10개 예약, 5분 뒤 다시 옴 — 통과
- **(c) 앱 완전 종료 상태에서 [5분 후 다시] → 남은 보조 알림은 지워지는데 스누즈가 예약되지 않음(대기 0개) — 두 번 재현, 실패.**
  추정 원인: 응답 리스너(`useAlarmNotifications.ts` s2)가 `loaded`를 기다리지 않아, 콜드 스타트 때 `alarmsRef.current`가 `[]`인 채
  `iosSnoozeTargets`/`snoozeStillDue`를 돌려 targets가 비고 `scheduleIosSnooze`를 건너뜀(뒷정리는 알람 목록이 필요 없어 그대로 됨).
  고칠 방향: 스누즈 판정 전에 알람 로드를 기다리기(또는 AsyncStorage에서 직접 읽기) + 로직 테스트로 "빈 목록이면 로드 후 판정" 고정.
- (d) 미룬 뒤 알람 시간을 바꿔 저장 → 대기 스누즈 11개 → 0개 — 통과
- (e) 잠금 화면 [알람 끄기]: 자동 잠그기(`mobile: lock`)가 안 되고 암호 유무도 확정 못 함(devicectl `passcodeRequired: false`는 풀린 상태 값) — 미확인
- 끝: clearTestAlarms → 알람 0·대기 알림 0·AlarmKit 0 확인

## 2026-11-26 01:23 — 1.6.4 (c) 고침, 미니에서 재확인 중 멈춤(사용자 시스템 재부팅)
- 원인 2개: ① 종료 상태 알림 버튼 응답을 리스너 등록 전에 놓침 → `getLastNotificationResponseAsync`+`handleResponseOnce`(`801bf2c`) ② 알람 로드 전 판정 → `waitAlarmsLoaded`(`f6c374e`). 경쟁 수정 `1b27904`.
- 미니(Release, 801bf2c): 종료 상태에서 [5분 후 다시] → `snooze_grp_1_22`+보조 10개 예약됨(통과). 재부팅 뒤 다시: 01:38:28 종료 상태에서 [5분 후 다시] → 01:43:27 다시 옴 — **통과**(`~/Desktop/스크린샷/미니-164-c4-5분뒤재울림.png`).
- 남은 것: 5분 뒤 재울림 확인, TestFlight 19(현재 18은 이 수정 전), (e) 잠금 화면 끄기, verify-fix 1회, 1.6.3 App Store 제출(1.6.2 통과 뒤).
- 미니 시험 도구: main `scripts/ios-device-test.sh`(브랜치엔 없음 — scratchpad 복사본으로 씀). 정리: clearTestAlarms 함, 현황판 미니 줄 지움.
## 2026-11-26 오전 — 1.6.3 App Store 제출 · 미니 소리 시험 못 함
- App Store 1.6.2 판매 시작 확인 뒤 1.6.3 버전을 만들고 빌드 16 연결·15개 언어 노트("안정성 개선")를 넣어 **심사 제출(WAITING_FOR_REVIEW)**. 사용자 승인분.
- 미니 소리 시험(10:31~, 사용자 허락): **못 함**. WDA가 기기에서 "Timed out while enabling automation mode"로 3번 실패(설치 앱은 1.6.4(18), 잠금 상태 passcodeRequired=false).
  미니 화면이 꺼져 있거나 "UI 자동화 허용" 확인을 기기에서 기다리는 것으로 보임 — 사용자가 미니 화면을 켜 두면 이어서 한다.
  남은 것: AlarmKit 시스템 화면·소리·[5분 후 다시]·카운트다운, (e) 잠금화면 [알람 끄기]. Appium·WDA는 끔(남은 프로세스 없음 확인).
- **13:14 다시 시도 — 됨**(사용자가 미니 화면을 켜 둠 → 10:31 실패는 화면 꺼짐이 원인으로 보임). 소리 시험 결과(캡처 `~/Desktop/스크린샷/ios-1.6.4-sound-*.png`):
  - 통과: AlarmKit으로 소리 알람이 울림(auth authorized, mode true). 잠금 풀린 상태라 시스템이 전체 화면 대신 위쪽 배너로 띄움(정상 동작) — 배너에 [다시 울림]·[끄기] 버튼.
  - 통과: [다시 울림] → 배너 닫힘, 알림 센터에 "🚇 테스트 알람 4:40" 카운트다운 → 13:21에 정확히 다시 울림.
  - 통과: [끄기] → 멈춤, 카운트다운 사라짐. 정리 뒤 알람 0·Expo 예약 0·AlarmKit 예약 0.
  - 못 함: 잠금 화면 전체 화면 알람·(e) 잠금화면 [알람 끄기] — 미니에서 lock 자동화가 안 됨. 사용자 아이폰에서 볼 것.
  - Appium·WDA 끔(남은 프로세스 없음).
- **2026-11-26 오후 사용자 직접 "마무리 올려" — 1.6.4 업로드 승인됨.** 주간 사용량 95%에 닿아 여기서 멈춤(11-28 토 10시 뒤 이어서).
  이어서 할 순서: verify-fix 1회 → `docs/출시-체크리스트-1.6.4.md` 작성(✗ 없어야) → feature/ios-snooze를 main에 병합 → 정적 스위트 →
  AAB vc17 빌드(`~/Desktop/교대알람-1.6.4-vc17.aab`) → Play 업로드(노트 release-1.6.4.json). iOS는 App Store 1.6.3(11-26 제출, WAITING_FOR_REVIEW) 통과 즉시 빌드 19로 제출 — 다시 묻지 않음.
- **2026-11-26 오후 1.6.4 올림(사용자 직접 "사용량 무시하고 전부 올려줘")**: verify-fix가 종료 상태 [알람 끄기] 로드 전 처리 버그 지적 → 3ac3895 고침·미니 확인.
  Play vc17 production 검토로 보냄(편집 14401461705857977423). iOS 빌드 20 TestFlight 업로드 — App Store 1.6.3(WAITING_FOR_REVIEW) 통과 즉시 1.6.4 버전 만들고 빌드 20·iOS 노트 넣고 제출(되묻지 않음). 체크리스트 `docs/출시-체크리스트-1.6.4.md`. **재제출 금지.**
- **2026-11-27 iOS 1.6.4(빌드 20) 심사 제출(WAITING_FOR_REVIEW)** — 1.6.3 판매 시작 확인 뒤. 15개 언어 노트. **재제출 금지.** Play 1.6.4 공개(총괄 확인).
  남은 일: 잠금 화면 [알람 끄기] 사용자 아이폰 확인 · 스토어 스크린샷 9개 언어 재촬영(시안 승낙 필요) · 플립 커버 · 보안 잠금 기기 · 세이람 고친버그 41 확인(총괄 경유).
- **2026-11-27 1.6.5 A안 미니 확인(가지 feature/lock-dismiss, 1628e3e)** — 진동만 테스트 알람, 앱 종료 상태에서 알림 센터 [알람 끄기]:
  앱이 앞으로 안 열리고 백그라운드로 처리(상태 2) · 그 뒤 70초 보조 알림 안 옴 · 대기 예약 0 · '한 번' 알람만 꺼지고 목록 유지(41번 표 위험 없음).
  잠긴 상태는 지문이라 자동 시험 불가 — 잠금 해제 상태에서 확인. 남은 일: 1.6.5로 합치기(vc18·빌드 21·9개 언어 노트), 1.6.4 심사 통과 뒤 사용자 "올려"로 업로드.
  참고: `ios-device-test.sh link`는 주소 전체(`alarmapp://?k=…&…&n=난수`)를 넘겨야 한다 — 같은 주소는 앱이 한 번만 처리.
- **2026-11-28 잠금 화면 진동 알람 끄기 — AlarmKit 진동 시험 준비** — A안(opensAppToForeground:false)은 잠긴 화면에서 실패(미니·폰: [알람 끄기]가 암호를 요구, 재알림 계속).
  AlarmKit 무음(silent_short.wav 0.5초): 잠긴 미니에서 [끄기]가 바로 보이고 암호 없이 꺼짐(사용자 확인), 그러나 **폰 화면이 꺼진 상태에선 진동 없음**(화면 켜졌을 땐 옴, 사용자 폰).
  → 시험 파일 2개 추가(assets/quiet_30s.wav 거의 안 들림·silent_30s.wav 무음, 30초)와 링크 `akTest=1&akSnd=quiet|long0`. TestFlight 1.6.5(22) 업로드.
  iOS 1.6.4 READY_FOR_SALE 확인(11-28). 다음: 폰에서 두 파일로 진동 여부 → 오면 진동만 알람도 AlarmKit, 안 오면 사용자 결정. 세이람은 결과 나올 때까지 대기(관리 지시).
  11-28 아침 폰 확인(사용자): 진동만 "기타" 07:50 알림은 왔음(잠금 화면에 3개) — 워치 착용 중엔 **워치만 진동**, 폰은 화면 켰을 때만 진동(iOS가 잠긴 폰 알림을 워치로 보냄, 앱 문제 아님).
  → 앞의 "AlarmKit 무음은 화면 꺼지면 진동 없음"도 워치 때문일 수 있음. **워치 뺀 상태 재시험 필요**. 사용자가 "워치 빼니 알람 자체가 안 옴"이라 함 — 손으로 맞춘 시각 문제인지 미확인.
  다음(사용자 귀가 후): 워치 뺀 채 ① `testAlarm=2`(Expo 진동만) ② `akTest=1&akSnd=quiet` ③ `akSnd=long0`을 내가 링크로 보내 차례로 확인. 폰은 TestFlight 1.6.5(22) 필요.
