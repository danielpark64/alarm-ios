# 교대알람 1.6.6 출시 체크리스트 (2026-12-09, feature/lock-dismiss)

`본부/규칙/출시앱-체크리스트.md` 1~3절을 채운 것. **통과 판정은 관리 창이 한다**(이 파일은 승인 자료). 사용자 "올려" 전에는 심사 제출·프로덕션 출시·Play 공개를 하지 않는다.
표기: ✓ 됨 / ✗ 안 됨·문제 있음 / 해당 없음 / ⚠ 사용자 결정 필요. 근거 뒤 **[직접]** = 이 창(앱 창 에이전트)이 명령 결과·캡처로 직접 확인, **[추정]** = 코드·기록으로 판단.

## 판 정보

| 항목 | 값 |
|---|---|
| 버전 | 1.6.6 (app.json·iOS MARKETING_VERSION·Android versionName) |
| Android | versionCode **25** (12-09 밤 verify-fix WARN-A·B — 덮어쓰인 울림 끄기 뒷정리·이번 회차만 취소 — 반영, 생성 JS 폴더 지우고 번들 새로 만듦 [직접]. vc24는 하루 근무 변경 날 울림 문구 고침(고친버그 86) 판( 생성 JS 폴더 지우고 번들 새로 만듦 [직접]. vc23은 47 남은 한계 판( 생성 JS 폴더 지우고 번들 새로 만듦 [직접]. vc22는 검사반 W1~W4 판( 생성 JS 폴더(assets/react·res/react) 지우고 번들 새로 만듦 [직접]. vc21은 시계 큰 글자 판, vc20 배너 v1.1.5, vc19 47·23·광고 문구 판. Play 최대 17) |
| iOS | 빌드 **31** (`npm run testflight` [직접] — WARN-A·B JS 고침 포함, 제출은 31로. 30은 고친버그 86 판. 24~29도 TestFlight에 있음. 29는 47 남은 한계 판). 미니에 30을 Release 개발 서명으로 직접 설치 [직접] |
| AAB | `~/Desktop/교대알람-1.6.6-vc25.aab` (vc24 파일 지움 [직접]). 아래 "끄기 뒷정리 WARN-A·B" 참고. (vc24 때: vc23 파일 지움. 아래 "하루 근무 변경 날 울림 문구" 참고. (vc23 때: vc22 파일 지움. 아래 "47 남은 한계 고침" 참고. (vc22 때: 32·노트에 vc22 덮어 설치 — 스위트 결과는 아래 "검사반 W1~W5" |
| 스토어 상태(12-09 조회) | Play production 1.6.4 vc17 completed, App Store 1.6.5 READY_FOR_SALE — **두 스토어 모두 심사 중인 판 없음** [직접] |

## 1.6.6에 든 것

e94ed17 음력 연간 1월분 빠짐(고친버그 46) · 69ede68 매월 N일 없는 달은 마지막 날 · 57db392/d8c175c 홍보 배너 공용 묶음 @susu/common **v1.1.5**(제목·부제 2줄까지, 작은 화면 독·프 잘림 고침 — 12-09 저녁) · a361741 스플래시 안 걷힘(고친버그 56) · **398800d iOS '한 번' 알람이 울린 날 켜짐으로 남던 문제(B)** · 2fad5ba 개발 링크 testWeekly · 스토어 03장 8개 언어(final8, 미업로드) · 스토어 설명 변경 준비(A, 미반영).

**12-09 저녁 배너 v1.1.5 확인 [직접]:** SE(작은 화면) 독일어·프랑스어 가장 긴 세이람 슬라이드 2줄·잘림 없음, 32 독일어 2줄, 한국어 17 Pro 사진첩 슬라이드 상자 크기 같음(글줄만 1pt 안팎), 큰 글자(XXXL) 한국어 그대로 — `~/Desktop/스크린샷/166-배너115-*.png`. 접근성 큰 글자(AX-L)에선 빈 알람 화면이 커져 배너가 스크롤 아래로 내려감(목록 ScrollView 안이라 내려서 보임, 배너 자체 문제 아님). 스토어 03 de는 배너 상자 3pt 커짐 — 다시 만들지는 메인 결정.

## 1. 시작하기 전

| 칸 | 결과 | 근거 |
|---|---|---|
| 같은 기능이 다른 앱에 이미 있는가(참조표) | ✓ | 배너는 공용 묶음 @susu/common을 그대로 씀. B는 세이람에 같은 문제가 없음(세이람은 '한 번' 일정에 켜짐 스위치가 없고 지난 일정으로 접힘 — `~/dev/sayram/lib` 조사) → 가져올 코드 없어 교대알람에서 만듦. App Store 메타데이터 도구는 사진첩 `scripts/asc-version.mjs`를 가져와 앱 id·지원 주소만 바꿈 [직접] |
| 공용 기능이면 맞춤표대로인가 | ✓ | 새 버전 안내·배너는 @susu/common(SusuAppUpdate pod·Android 모듈) [직접 — Podfile.lock에 SusuCommon] |
| 규칙 파일을 읽었는가 | ✓ | 출시앱-체크리스트·미루기-금지·출시노트·testflight·appstore-제출·알람-맨앞·알람-android·고친버그-공통·업데이트-안내·프로젝트 CLAUDE.md |
| 화면이 바뀌면 시안 승낙 | ✓ | 배너는 12-08 디자인팀 시안·사용자 승낙 뒤 반영(HANDOFF). B·A는 화면 모양 변경 없음 |
| 유저가 고를 것이 늘지 않는가 | ✓ | B는 저절로 꺼짐(설정 없음). 늘어난 선택 없음 |
| 그 스토어에 심사 중인 제출이 있는가 | ✓ 없음 | 위 스토어 상태 [직접] |

## 2. 고친 뒤, 커밋 전

| 칸 | 결과 | 근거 |
|---|---|---|
| Android·iOS 둘 다 적용 | ✓ | 배너·음력·매월·스토어 글은 양쪽. B는 **iOS만**(Android는 끄기 뒷정리 `afterNativeStop`이 이미 '한 번' 알람을 끔 — 노트·32에서 끈 뒤 꺼짐 확인 [직접]). 스플래시(56)는 Android만(Android 12~13 문제) |
| 알람 맨 앞(알람-맨앞.md) | ✓ Android / ⚠ iOS 일부 | **노트(Android 12)**: 화면 꺼짐에서 울림 → 화면 켜지며 울림 카드 맨 앞, 뒤로·홈·설정 앱 열기 뒤에도 교대알람이 맨 앞 유지 [직접, `166-노트-잠금화면울림.png`·`166-노트-다른앱뒤복귀.png`]. **32(Android 13)**: 설정 앱 쓰는 중 울림 → 맨 앞으로 올라옴, 홈·뒤로 뒤에도 유지 [직접, `166-32-다른앱위울림.png`]. 두 기기 모두 보안 잠금(PIN)이 없어 "보안 잠금 위"는 못 봄(1.6.2부터 같은 한계). 재부팅 직후·완전 종료 뒤·권한 끔 안내는 이번엔 안 함(1.6.2·1.6.3 확인분, 그 뒤 해당 코드 변경 없음 [추정]). **iOS(미니)**: 잠금 풀린 상태에서 AlarmKit 배너([5분 후 다시]·[중단])로 뜸 [직접, `166-미니-요일반복-울림배너.png`]. 잠금 화면 전체 화면은 미니 lock 자동화가 안 돼 못 봄 |
| 고친 버그가 되살아나지 않았는가(교대알람 칸) | ✓ | 아래 "고친버그 표 교대알람 칸" 참고 — 47·23 12-09 오후 고침 |
| 핵심 동작(울림·끄기·다시 알림·재부팅·꺼 둔 알람) | ✓ (재부팅·다시 알림 제외) | 노트·32: 진동만 테스트 알람 울림 → [끄기] → 서비스 종료, '한 번' 알람 꺼짐, 2분 넘게 다시 안 울림(AlarmReceiver 로그 0) [직접]. 노트: 울리기 전에 끈 12:29 알람 안 울림 [직접]. 미니: 한 번 알람 울림·[중단] [직접]. 재부팅 뒤 울림·[5분 후 다시] 재울림은 이번 판에서 안 함(해당 코드 무변경 [추정]) |
| 옛 버전 위에 덮어 설치 | ✓ | 32·노트: 1.6.4(vc17, 오늘 아침 깐 개발 빌드)에 15:18 알람을 만든 뒤 vc18을 `pm install -r`로 덮어 설치 → **앱을 열기 전에도** AlarmManager 예약 그대로(대기 예약 수 같음), 열어도 알람·켜짐 그대로 [직접, `166-노트-덮어설치전/후-알람목록.png`]. ⚠ Play 1.6.4와 **같은 서명 빌드**를 먼저 깔지는 못함(bundletool 없음 — 받아 오려면 다운로드 승인 필요) — 데이터 형식은 1.6.4 이후 저장 키 변경 없음 [추정]. 미니: 1.6.4(20) 위에 1.6.6 덮어 설치 → 알람·AlarmKit 허용 그대로 [직접] |
| 옛 버전과 주고받는 것 | ✓ 해당 없음 | 공유 링크 형식 파일(shiftShareLink·sayramShare) 1.6.4 이후 변경 없음 [직접 — git diff] |
| 9개 언어 문구 | ✓ | `node scripts/i18n-keys.js --check` 누락 없음(461키·8언어) [직접]. B는 새 문구 없음. 배너 9개 언어는 12-08 확인분(HANDOFF) |
| 새 권한 | ✓ 없음 | AndroidManifest 1.6.4 이후 변경 없음, app.json 권한 변경 없음 [직접 — git diff] |
| 저장·메모리·배터리 | ✓ | B는 앱 시작·앞으로 올 때 AlarmKit 목록 한 번 읽기(켜진 '한 번' 알람이 있을 때만) [직접 — 코드] |
| 자동 검사·검사반 | ✓ / ⚠ | **vc20(배너 v1.1.5): 정적 118/0, logic-tests 707/0, i18n 누락 없음, tsc 새 오류 0(기존 Reactotron 1건), 기기 스위트 32 120/0·노트 120/0** [직접]. vc19: 정적 118/0, logic-tests 707/0, i18n 누락 없음, tsc 새 오류 0(기존 Reactotron 1건), 기기 스위트 32 120/0·노트 120/0** [직접]. (vc18 때: 정적 116/0, logic-tests 702/0(once-fired 15건 포함, 먼저 레드 확인), tsc 새 오류 0(기존 Reactotron 1건) [직접]. 기기 스위트 32 **118/0**, 노트 **118/0** [직접]. ⚠ verify-fix·alarm-logic 에이전트는 이 창이 부르지 않음(관리 판정 때 필요하면 부를 것) |
| 실기기 한국어 화면 | ✓ | Android 노트·32 한국어 알람 목록·울림 카드 캡처, iOS 미니 한국어 알람 목록(배너 4장 — 후원 없음) [직접] |
| Android 낮은 버전(노트, 12) + `logcat -b crash` | ✓ | 노트에서 울림·끄기·꺼 둔 알람 시험, `logcat -b crash` 0줄(32도 0줄) [직접] |

### 고친버그 표 교대알람 칸

| # | 표의 교대알람 칸 | 1.6.6 확인 |
|---|---|---|
| 1~22, 28~33, 44~46, 56 | 고침 | 재발 없음 — 정적 116/0·logic 702/0이 해당 체크를 포함, 기기에서 끄기·꺼 둔 알람·스플래시 패치(정적 ⑥) [직접] |
| 41 | 확인 필요 | 1.6.4 `3ac3895`(waitAlarmsLoaded) + 정적 체크 "종료상태스누즈가로드를안기다림" 통과 → 재발 없음 [직접 — 정적] |
| **47** | **고침(1.6.6)** | ✓ 세이람 1.2.7에서 빠진 부분을 옮김: ① 끈 뒤 늦게 온 울림 버리기 `AlarmService.isStaleRing`(끈 시각을 합성 id·JS 원본 id 둘 다로 적고, 발화 인텐트 `triggerAt` ≤ 끈 시각+2초면 버림 — 반복 알람은 게이트가 안 막으므로), 끄기·스누즈는 `stopSelf(startId)` ② 폰을 쓰는 중(화면 켜짐·잠금 풀림) 같은 울림의 +1/+2분 보조 슬롯은 상시 알림 9001을 다시 올리지 않고 그대로 둠(세이람 gapEnd·조용한 제자리 고침과 같은 효과 — 교대알람은 끌 때까지 이어 울려 슬롯 사이 틈이 없음, 그래서 세이람과 달리 표시 권한 조건 없음) ③ Expo 보조 알림(+1/+2분)도 그때는 알림 줄에 올리지 않음(`showRepNotification`, 앱이 앞일 때 처리기). 화면 꺼짐·잠금이면 예전처럼 다시 알림. TDD: 정적 ⑧·logic 4건 먼저 레드 → 그린 [직접]. **기기 경계 누르기(진동만 요일 반복 알람, 알림 줄 펼쳐 Expo [알람 끄기], 울린 뒤 58.7~62.7초):** 32 **8/8**(앱 앞 2번 + 표시 권한 끔·설정 앱 사용 중 6번: −1.5/−0.3/+0.3/+1/+2/+3초), 노트 **7/7**(앞 1번 + 같은 6번) — 모두 6초 뒤 서비스 종료, 128초까지 다시 안 울림, `logcat -b crash` 0 [직접]. ⚠ **실기기에서 알게 된 것:** 울림 화면이 앞으로 오면(표시 권한을 꺼도 전체 화면 알림으로 옴) JS 재예약이 울린 지 몇 초 안에 +1/+2분 보조 예약(네이티브·Expo)을 지운다 — 32에서 1초 뒤 4건 → 11초 뒤 0건 [직접]. 그래서 위 시험에서 경계 순간 보조 울림이 실제로 오지 않았고 ①② 경로는 기기에서 한 번도 타지 않음 — 코드·정적 검사로만 확인 [추정]. 보조 울림이 살아 있는 건 JS가 못 도는 경우(잠금해제 전·커버 화면 등)뿐. 워치용 7003(세이람 1.2.8)은 옮기지 않음 — 교대알람의 워치 알림은 Expo 알림이라 올리는 순서를 정할 수 없음 |
| 23 | **고침(1.6.6)** | ✓ `AlarmWidget.swift` 데이터 없을 때 `.never` → `.after(15분 뒤)`(사진첩 1.3.0 방식), 정적 ⑨ 먼저 레드 → 그린 [직접]. 시뮬레이터(임시 서명) 위젯 포함 빌드 성공, 미니에 25 설치 → 작게·중간·크게 위젯 모두 그려짐 [직접, `166-25-미니-홈위젯.png`] |
| 24, 26, 49, 52, 58, 64, 70, 72, 81 | 확인 필요·확인 전 | 이번 판에서 해당 화면(위젯 단추·링크 Modal·외국어 글자 길이·날짜 카드 등) 변경 없음, 점검 안 함 |
| 53, 55, 57, 62, 63 | 확인 전 | 해당 없음에 가까움: 사진 권한·R8 백그라운드 작업·Geocoder 없음, 딥링크로 여는 화면은 탭 전환뿐(57 재실행돼도 같은 탭) [추정] |
| 그 밖 | 해당 없음 | 녹음·사진·TV·iCloud 관련 |

## 3. 올리기 전

| 칸 | 결과 | 근거 |
|---|---|---|
| 버전·빌드 번호 | ✓ | 1.6.6 / vc20 / iOS 26 |
| iOS TestFlight | ✓ | `npm run testflight` 1.6.6(26) 업로드 완료(EXIT 0, 12-09 저녁) [직접]. (25는 12-09 오후) ASC 처리(VALID)는 10~30분 뒤 — 처리 완료까지는 확인 못 함 |
| 출시 노트 9개 언어 | ✓ | "작은 버그를 수정했어요" 한 줄, 세이람 1.2.5 문구 그대로 — `store-assets/listings/release-1.6.6.json`(App Store 15개 로캘 배치 `_asc_locales`)·`release-1.6.6.md`(Play 블록, play-upload.mjs 형식) |
| 스토어 설명·스크린샷 | ✓ 준비 / 미반영 | **A(스토어 설명, 사용자 승인분)**: 원본 `store-assets/aso/draft-2026-11-29.json`·`<lang>-full-2026-11-29.txt` → App Store 15개 로캘 `store-assets/asc/1.6.6/<로캘>.json`(이름·부제·키워드·설명·새 기능) + `store-assets/aso/asc-1.6.6-metadata.json`, Play 9개 언어 `store-assets/aso/play-listing-1.6.6.json`. 길이 재확인: 이름·부제 최대 30/30(de·es·en 꽉 참), 키워드 최대 91/100, 짧은 설명 최대 80/80(es·de), 긴 설명 최대 3286/4000(fr, Play API 셈) — 넘는 것 0 [직접]. **App Store 설명은 이모지를 뺌**(본부 appstore-제출.md "설명에 이모지 금지" — 원본 글은 줄 앞마다 이모지), Play 긴 설명은 승인 글 그대로(이모지 유지). 반영 명령(사용자 "올려" 뒤): iOS `node scripts/asc-version.mjs prep IOS 1.6.6 24 store-assets/asc/1.6.6`(버전 만들기·빌드 붙이기·15개 로캘 글·이름/부제·심사 메모, 제출 아님), Play `node scripts/play-listing.mjs store-assets/aso/play-listing-1.6.6.json --go`(지금은 비교만 돌려 9개 언어 모두 "바뀜" 확인 [직접]). **스크린샷**: 03장 8개 언어 final8 다시 만듦(미업로드, 12-09 HANDOFF) — 함께 올릴 것 |
| 새 버전 안내가 빌드에 들어 있는가 | ✓ | `app/index.tsx`의 useAppUpdatePrompt·UpdatePrompt, iOS Podfile.lock에 AppUpdate·SusuCommon pod, testflight.sh의 pod 가드 [직접 — 코드]. 창이 실제로 뜨는지는 스토어 판(1.6.5)이 깔린 기기에서 1.6.6 공개 뒤에만 볼 수 있음 |
| iOS 후원·앱 밖 결제 없음(3.1.1) | ✓ | @susu/common `promoSlides`: 후원은 `lang==='ko' && platform==='android'`만, logic-test promo-slides 통과. 미니 한국어 배너 4장(수수뮤직·세이람·사진첩·수수여행) — 후원 없음 [직접, `166-미니-토글전.png`·`166-미니-중단뒤앱열기-꺼짐.png`]. Android 한국어는 후원 슬라이드 있음(노트 캡처) — 규칙대로 |
| 사용자 "올려"·심사 중 아님 | ⚠ 대기 | 심사 중 아님 [직접]. 사용자 "올려"는 아직 없음 — 관리 판정 뒤 |

## A·B·C (12-09 범위 추가)

| 칸 | 결과 | 근거 |
|---|---|---|
| A. 스토어 설명 1.6.6에 같이(준비만) | ✓ 준비 | 위 3절 "스토어 설명" 줄. **'광고' 말 뺌(12-09 사용자 결정)**: 짧은 설명 9개 언어(가입·로그인 없는 무료 앱 / Free, no sign-up / 登録不要の無料アプリ / 免注册的免费应用 / 免註冊的免費 App / Gratis y sin cuenta / Gratuit et sans compte / Gratis & ohne Konto / Grátis e sem cadastro), 긴 설명 9개 언어 "🚫 광고 없음 · 로그인 없음 · 서버 전송 없음" → "🔒 로그인 없음 · 서버 전송 없음"(App Store 쪽은 이모지 없이), 한국어 "광고 없이 딱 필요한 기능만" → "딱 필요한 기능만". 대상: aso/draft·`*-full-2026-11-29.txt`·play-listing-1.6.6.json·asc-1.6.6-metadata.json·ko-draft, asc/1.6.6 15개 로캘. 남은 '광고' 낱말 0, 키워드엔 광고 낱말 없음, 길이 짧은 설명 ≤72·키워드 ≤91·부제 ≤30 [직접]. **Play Console '광고 포함' 선언: 못 봄** — 이 맥 Chrome 계정이 개발자 계정이 아님(가입 화면) → **사용자 확인 필요** |
| B. iOS '한 번' 알람 울린 날 꺼짐 | ✓ | 커밋 `398800d`. 판정 `firedOnceAlarmIds`(snoozeCheck.ts): 발화 시각 지남 + 그 알람의 AlarmKit 예약이 하나도 없음(울리는 중·다시 울림 대기·예약됨이면 그대로) + 스누즈 아님, Expo 경로는 보조 알림 6분 뒤. 앱 시작·앞으로 올 때 한 번의 save+rescheduleAll. TDD: logic-tests once-fired 15건·정적 체크 ⑦ 먼저 레드 → 그린 [직접]. **미니**: 진동만 '한 번' 알람(AlarmKit) — 울리는 중(alerting) 앱을 두 번 앞으로 가져와도 켜짐 유지 [직접], 시스템 배너 [중단] 누른 뒤 앱 열자 꺼짐으로 바뀜(12:41 알람) [직접, `166-미니-중단뒤앱열기-꺼짐.png`]. 첫 시험분(12:36)은 [중단]을 못 누르고 울림이 끝난 뒤 앱을 열자 꺼짐 — 같은 결과. Android 동작 그대로(노트·32 끈 뒤 꺼짐) [직접] |
| C. 매주(요일) 반복 AlarmKit 실제 울림 | ✓ | 미니: `testWeekly=1`로 수요일 12:43 '기타·진동만' 요일 알람 → AlarmKit `weekly 12:43` 한 건 예약 → 12:43:09 울림 배너 → [중단] → 알람 켜짐 유지, 다음 주 `weekly 12:43` 예약 남음 [직접, `166-미니-요일반복-울림배너.png`]. 소리 알람·잠금 화면 전체 화면은 미니에서 안 봄 |

## 검사반 W1~W5 (12-09 밤, verify-fix·alarm-logic 출시 전 검사 → 처리)

| 칸 | 찾은 것 | 처리 |
|---|---|---|
| **W1** | 고친버그 47 보강 — JS `showRepNotification`은 expo-notifications가 앱 RESUMED일 때만 `handleNotification`을 불러(ExpoHandlingDelegate) 앱이 뒤에 있을 때(실제 버그 상황) 안 먹음. 메인 울림 중 +1/+2분 Expo 보조 알림이 [끄기] 줄을 밀어냄 | ✓ 고침(사용자 결정 "폰 쓰는 중에만 막기"). `AlarmService.scheduleExpoRepGuard`: 울림 시작 때 보조 알림(grp_{시}_{분}_rep1·2) 시각 5초 전 판단을 걸어 두고, 그때 **메인이 같은 묶음을 울리는 중 + 폰 사용 중(화면 켜짐·잠금 풀림)**이면 그 한 칸만 `NotificationsService.removeScheduledNotifications`(세이람 ExpoTwin 방식). 화면 꺼짐·잠금이면 그대로(워치 재진동·전체 화면). 메인 프로세스가 죽으면 Handler도 사라져 아무것도 안 지움 → 예비 그대로. 끄기·스누즈·onDestroy(`onRingingEnded`)에서 판단을 거둠. 단일 진입점과의 관계: 묶음 전체 취소는 여전히 `cancelRepSeries`뿐, 여기는 "울릴 차례인 한 칸"만(나머지는 예비로 남겨야 해서) — Android 보조는 2칸뿐이라 iOS REP_MAX 문제와 무관(core.ts·AlarmService 주석). ~~한계: 하루 근무 변경으로 시각이 바뀐 알람은 못 지움~~ → **12-09 밤 고침(vc23·iOS 29, 아래 "47 남은 한계 고침")**. 정적 ⑪ |
| **W2** | `isStaleRing`이 오래된 끈 기록(10분 보관)도 씀 — 시계를 뒤로 돌리면 정상 울림을 버릴 수 있음 | ✓ 끈 기록은 3분만 유효(`STOPPED_VALID_MS`), 지금이 끈 시각보다 앞(시계 뒤로)이면 무시. 정적 ⑫ |
| **W3** | 늦은 울림을 버릴 때 다른 알람이 울리는 중이어도 `START_NOT_STICKY` → 울림 서비스의 재시작 설정이 바뀜 | ✓ 울리는 중이면 `START_STICKY` 유지. 정적 ⑫ |
| **W4** | iOS `listAlarmKit()`가 오류를 `[]`로 삼켜 한 번 알람 끄기 판정이 "예약 없음 = 울리고 끝남"으로 읽을 수 있음 | ✓ `listAlarmKitOrNull()`(오류 null) 추가, `firedOnceAlarmIds`는 AlarmKit 경로에서 null이면 아무것도 안 끔. 시작 판정·앱 복귀 판정 둘 다 새 함수. 다른 호출부(재예약·스누즈 목록·개발 보고)는 `listAlarmKit()` 그대로 빈 배열. logic once-fired W4 3건(먼저 레드) · 정적 ⑬ |
| **W5** | `@susu/common`이 이 맥 전용 `git+file:///Users/daniel/Desktop/daniel-project/susu-common#v1.1.5` 경로, lockfile이 expo-splash-screen **56.0.9** 고정(고친버그 56 `patches/expo-splash-screen+56.0.9.patch`·buildFromSource가 이 판에 맞춤) | 그대로 둠 — **이 맥에서만 빌드**. 다른 맥·CI에서 `npm install`하면 공용 묶음 경로가 없어 깨지고, expo-splash-screen이 올라가면 패치가 안 붙는다(patch-package 경고) |

TDD: ⑪⑫⑬·once-fired W4를 먼저 넣고 FAIL 확인(정적 118/4) → 고침 → 정적 **122/0**, logic-tests **710/0**, i18n 누락 없음, tsc 기존 1건 [직접].

기기 시험(무음 — appops VIBRATE ignore, '다른 앱 위에 표시' SYSTEM_ALERT_WINDOW deny로 울림 화면이 앞에 안 오게 → 앱이 뒤에 있는 실제 상황) [직접]:
| 시험 | 32(RF9R3049REV, Android 13) | 노트(R3CM909QRGK, Android 12) |
|---|---|---|
| ① 폰 사용 중(잠금 풀림·설정 앱 앞) 1분·2분에 Expo 보조 알림이 안 올라옴 | ✓ 1/1(2분 넘게 둠: 로그 `expo rep cancelled (phone in use) grp_18_53_rep1·rep2`, +66·+126초 알림 줄에 grp_* 없음) + 끄기 시험 5번 모두 rep1 취소 로그 | ✓ 1/1(rep1·rep2 취소) + 끄기 시험 3번 모두 rep1 취소 |
| ② 58~62초(실제 +59.1~59.5초)에 9001 [끄기] → 꺼지고 다시 안 울림(+140초까지 서비스 0·알림 0) | ✓ **5/5** | ✓ **3/3** |
| ③ 화면 끄고(+30초) 기다림 → 보조 알림이 예전처럼 옴 | ✓ **2/2**(`expo rep kept as backup`, grp_*_rep1·rep2 알림 줄에 올라옴) | ✓ 1/1 |
| ④ 메인 죽임 → 예비 보조 알림이 울림 | ✓ 1/1 — `am crash`(+20초)로 프로세스를 죽임 → +60초 grp_19_31_rep1 올라옴. 시스템이 1초 뒤 울림 서비스를 다시 살렸고(START_STICKY), +60초 네이티브 보조 슬롯이 새 울림을 시작한 뒤라 rep2는 "메인 살아 있음·사용 중"으로 취소(설계대로). **강제 종료(force-stop)는 안 씀** — Android가 그 앱의 AlarmManager 예약(Expo 보조 포함)을 전부 지워 예비 자체가 없어짐(플랫폼 동작, 예전과 같음) | 안 함(축약) |
| crash(유도한 것 빼고)·`stale ring dropped` | crash 0, stale 로그 0 | crash 0, stale 로그 0 |
| 표시 권한 켠 뒤 무음 시험 알람 1번 | ✓ 울림 화면(테스트 알람·끄기·5분 후 다시)이 설정 앱 위 맨 앞 — `~/Desktop/스크린샷/166-vc22-32-표시허용-울림맨앞.png` | (③ 뒤 표시 권한 켜고 앱을 열어 울림 화면에서 끔) |
| 기기 스위트(vc22) | **124/0** | **124/0** |

원상복구: 두 기기 appops VIBRATE·SYSTEM_ALERT_WINDOW 모두 allow(시험 전과 같음), `clearTestAlarms`로 시험 알람 지움, 대기 예약 0건 [직접]. 시험 중 실수: 32 첫 끄기 시험 2번은 같은 딥링크 주소라 알람이 안 만들어졌고 그 자리를 눌러 YouTube 알림 본문이 한 번 눌렸음(결과에서 뺌). ③ 첫 판 뒤 자동 끄기 좌표가 묶인 알림(그룹)에 맞지 않아 다음 판 알람이 앞 울림을 이어받음 — 손으로 끔. 32에서 한때 맨 위가 사진첩(albummory)이었음 — 다른 창이 쓰던 것으로 보임.
iOS 미니(1.6.6(28) Release 개발 서명 설치): 무음 '한 번' 테스트 알람 19:01 AlarmKit 울림 → 배너 [중단] → 앱 열자 꺼짐, AlarmKit 예약 0 — W4 기본 흐름 회귀 없음. `clearTestAlarms`로 지움(알람 0·Expo 0·AlarmKit 0) [직접]. W4의 "목록 오류" 경로 자체는 기기에서 만들 수 없어 logic-tests로만 확인.

## 고친버그 47 남은 한계 고침 (12-09 밤, 사용자 결정 "1.6.6에 고침") — vc23·iOS 29

| 칸 | 내용 |
|---|---|
| 원인 | W1 지킴이가 보조 칸을 **본문 맨 앞 HH:MM**으로 찾았다. 하루 근무 변경 날은 네이티브 본문이 원래 시각(묶음 키를 맞추려고 일부러)이라, 보조 시각을 "원래 시각 +1분"으로 계산해 실제 보조(바뀐 시각 +1분)를 못 지웠다. 같은 분에 다른 묶음 알람이 울리면 남의 묶음을 지울 수도 있었다 |
| 고침 | 실제 예약 정보로 찾는다 — 울림 인텐트의 `triggerAt`(이번 울림 예약 시각, 옛 예약이면 `fireAt`)·`baseAlarmId`와, Expo가 저장한 예약 알림(`SharedPreferencesNotificationsStore`)의 예약 시각·`data.repIndex`·`data.alarmIds`가 맞는 `grp_*` 칸만 `removeScheduledNotifications`. 규칙은 JS `src/utils/repGuard.ts expoRepBelongsToRing` = Kotlin `AlarmService.expoRepMatchesRing`(예약 시각 = 울림 시각 + 칸 × 60초 ±1초, 울린 알람 id ∈ alarmIds). 보조 계획·칸(`groupRepPlan`·`repSlots`)도 repGuard로 옮겨 core.ts `scheduleGroupReps`·`scheduleRepSeries`가 그대로 씀(단일 소스). 지킴이는 울림마다 쌓고 울림 끝(`onRingingEnded`)에 거둠. 미리 알림(id#preN)은 교대알람에 없는 기능(세이람 것) — 해당 없음 [직접 grep] |
| TDD | logic `rep-guard.test.js` 20건 먼저(모듈 없음 레드) — 평소 시각·하루 근무 변경(07:00→09:30)·야간 퇴근(근무일 다음 날 06:00)·같은 분 다른 묶음 두 개(남의 칸 안 찾음)·같은 묶음 두 알람·섞인 묶음·스누즈·grp 아님. 정적 ⑪에 (d) 12항목(본문 시각으로 찾지 않음·triggerAt·Kotlin 판정 항목·간격/오차 JS=Kotlin·core가 repGuard 씀) 먼저 레드(121/1) → 고침 → 정적 **122/0**·logic **730/0**·i18n 누락 없음·tsc 기존 1건 [직접] |
| 개발 링크 | `testOverride=<분>` 추가 — 매일 '출근' 테스트 알람(원래 시각 = 지금+분+2시간)에 오늘만 대근으로 지금+분. 잠금 키(DEV_LINK_KEY) 없으면 무시. `clearTestAlarms`가 그날 변경도 지움(변경 먼저·알람 나중 — 순서를 거꾸로 하면 재예약 경쟁으로 새 알람이 안 걸리는 것을 32에서 한 번 겪고 고침) |

기기 시험 vc23(무음 — appops VIBRATE ignore·SYSTEM_ALERT_WINDOW deny, 앱은 뒤로 나간 뒤 설정 앱 앞 = 폰 사용 중·앱이 뒤인 실제 상황) [직접]:
| 시험 | 32(RF9R3049REV) | 노트(R3CM909QRGK) |
|---|---|---|
| ① 하루 근무 변경 날 알람(원래 22:10 → 오늘 20:10, `testOverride=2`) 폰 사용 중 | ✓ 1/1 — 20:10:55 `expo rep cancelled (phone in use) [grp_22_10_rep1]`, 20:11:55 `[grp_22_10_rep2]`, +68·+128초 알림 줄에 grp_* 없음(예전 규칙이면 22:11에 판단해 못 지움) | ✓ 1/1 — 원래 22:20 → 20:20, `grp_22_20_rep1·rep2` 취소, 알림 줄 grp_* 없음 |
| ② 같은 날 알람, +30초 화면 끔 | ✓ 1/1 — `expo rep kept as backup rep1·rep2`, +68초 `grp_22_15_rep1`·+128초 rep1·rep2 알림 줄에 올라옴(예비 그대로) | 안 함(축약) |
| ③ 평소 알람 회귀(`testAlarm=2`, 20:20) 폰 사용 중 | ✓ 1/1 — `grp_20_20_rep1·rep2` 취소, 알림 줄 grp_* 없음 | (①로 갈음) |
| 기기 스위트(vc23) | **124/0** | **124/0** |
| crash 버퍼 | 0 | 0 |

원상복구: 두 기기 VIBRATE·SYSTEM_ALERT_WINDOW allow(`appops get` 확인), `clearTestAlarms`로 시험 알람·그날 근무 변경 지움, 대기 예약 0·울림 서비스 0 [직접]. 시험 전 맨 앞은 두 기기 모두 런처(세이람 울림 없음).
시험 중 겪은 것: 32 첫 `testOverride`는 알람을 먼저 더하고 변경을 나중에 걸어, 변경 쪽 재예약(새 알람 없는 목록)이 마지막 세대가 되어 아무것도 예약되지 않았다 — 개발 링크 순서를 바꿔 다시 빌드(같은 vc23). 사용자 화면에서 한 번에 둘을 바꾸는 길은 없어 앱 동작 문제는 아님 [추정]. 앱을 앞에 둔 채 울리면 울림 화면이 앞으로 와 JS 재예약이 보조를 먼저 지워 `expo rep none matched`(지울 것 없음)로 끝남 — 그래서 시험은 뒤로가기로 앱을 닫은 뒤 설정 앱을 열고 했다.

## 하루 근무 변경 날 울림 문구 = 바꾼 시각 (12-09 밤, 사용자 결정 "1.6.6에 고침", 고친버그 86) — vc24·iOS 30

| 칸 | 내용 |
|---|---|
| 증상 | 22:10을 오늘만 20:10으로 바꾼 날, Android 울림 알림(9001)·워치·+1/+2분 보조 알림 본문이 "22:10 알람"(원래 시각) |
| 원인 | 끄기·스누즈 뒷정리가 **본문 맨 앞 HH:MM으로 보조 묶음 키(grp_시_분)를 만들어서**, 키를 맞추려고 네이티브 본문을 원래 시각으로 묶어 둠 |
| 본문 키에 기대던 곳 | `groupKeyFromBody`(alarmResponse.ts) → `cancelExpoGroupReps(body)`(index.ts)·`afterNativeStop(body)`의 취소·표시 알림 지우기(useAlarmNotifications.ts) — 들어오는 길: 네이티브 `alarmStopped`(알림 [끄기]·커버·워치·ACTION_STOP → notifyStopped), `consumeLastStopped`(앱이 죽어 있던 끄기), `alarmSnoozed`(커버 스누즈), `consumeLastSnoozed`, 인앱 `stopRinging`·`snoozeRinging`. Kotlin은 본문을 읽지 않음(c0c0d6c 지킴이는 triggerAt·alarmIds) [직접 grep] |
| 고침 | 묶음 키는 **울린 알람 id(baseAlarmId — 위 모든 길이 이미 넘김)로 알람 목록에서** 찾는다 `repGuard.repGroupKeyForRing`(로테이션·모르는 id → null, 앱이 막 열렸으면 `waitAlarmsLoaded`). 예약 쪽 키(`groupRepPlan`·`groupRegular`)도 같은 `groupKeyOf`. `cancelExpoGroupReps(groupKey)`로 바꾸고 `groupKeyFromBody` 삭제. 본문은 `ringBody(ringTimeOn(alarm, 근무일, overrides))` — Expo·네이티브가 같은 문구(야간 퇴근은 근무일의 변경, 발화는 다음 날), 보조 본문은 기준 울림 시각(plan.next). 단일 진입점 `cancelRepSeries` 그대로 |
| iOS·워치 | iOS Expo 날짜 본문은 예전부터 바꾼 시각, 보조 본문(원래 시각이던 것)도 함께 고침. iOS 26+ AlarmKit은 제목(알람 이름)만 보여 시각 문구 없음 — 미니 캡처로 확인. Android 워치는 9001·Expo 알림을 그대로 받으므로 같이 고쳐짐 [추정 — 워치 실물 없음] |
| TDD | logic `ring-body.test.js` 30건(바꾼 날 20:10·평소 22:10·야간 퇴근 근무일 기준·연차·운동 무시·9개 언어 본문 HH:MM 시작·끄기 키 = 예약 키·로테이션/모르는 id null·옛 파서 없음) 먼저 레드(함수 없음) → 정적 ⑪-2(본문 정규식·본문 넘기기·네이티브 본문 원래 시각·보조 본문·옛 주석) 먼저 레드(10항목) → 고침 → 정적 **123/0**·logic **757/0**·i18n 누락 없음·tsc 기존 1건 [직접] |

기기 시험 vc24(무음 — appops VIBRATE ignore, 표시 권한은 시험별) [직접]:
| 시험 | 32(RF9R3049REV) | 노트(R3CM909QRGK) |
|---|---|---|
| ① 변경 날(`testOverride=2`, 원래 22:42 → 오늘 20:42) 알림 줄 문구 | ✓ 9001 "교대알람 · 🚇 테스트 알람 / **20:42 알람**", Expo 본 알림도 20:42 — `~/Desktop/스크린샷/166-vc24-32-변경날-울림알림.png` | ✓ 원래 22:50 → **20:50 알람** — `166-vc24-노트-변경날-울림알림.png` |
| ② 같은 날 알림 [끄기](표시 권한 끔·설정 앱 앞·+30초 화면 끔 → 켜서 누름) | ✓ 서비스 종료, 그 뒤 grp 알림 0. **끈 순간 내일 22:43·22:44 보조(grp_22_42) 예약이 지워짐** — 본문이 "20:42"인데도 알람 id로 원래 키를 찾았다는 증거(예전 규칙이면 grp_20_42를 찾아 못 지움). ⚠ "예비 보조가 알림 줄에 올라온 뒤 끄기"는 못 만듦 — 울린 직후 JS 재예약이 오늘 보조를 내일로 옮겨 rep1이 안 올라옴(예전부터의 동작, c0c0d6c 기록과 같음) | ✓ 폰 사용 중 [끄기] → 서비스 종료, 내일 보조(22:51·22:52) 예약 지워짐, 2분 동안 grp 알림 0 |
| ③ 앱 울림 화면 [끄기](표시 권한 켬, 앱 앞) | ✓ 울림 화면 `166-vc24-32-변경날-앱울림화면.png` → 끄기 → 서비스 종료, 20:48까지 grp 알림 0 | (②로 갈음) |
| ④ 평소 알람 회귀(`testAlarm=2`, 20:50) 알림 [끄기] | ✓ 본문 20:50(원래 시각 그대로), 서비스 종료, grp 알림 0 | — |
| 기기 스위트(vc24) | **125/0** | **125/0** |
| crash 버퍼 | 0 | 0 |

iOS 미니(1.6.6(30) Release 개발 서명): `testOverride=2`(원래 22:56 → 20:56) — 앱 머리 "다음 · 오늘 20:56", AlarmKit 배너는 제목만(교대알람 / 🚇 테스트 알람) — `166-vc24-미니-변경날-예약후.png`·`166-vc24-미니-변경날-울림.png`. [X]로 끈 뒤 `clearTestAlarms` → 대기 알림 0 [직접].
원상복구: 32·노트 VIBRATE·SYSTEM_ALERT_WINDOW allow(`appops get` 확인), `clearTestAlarms`로 시험 알람·그날 변경 지움, 대기 예약 0 [직접]. 시험 전 맨 앞: 32 교대알람, 노트 설정 앱(세이람 울림 없음).

## 끄기 뒷정리 — 덮어쓰인 울림·이번 회차만 (12-09 밤, verify-fix가 91f79ed에서 찾은 WARN-A·B) — vc25·iOS 31

| 칸 | 내용 |
|---|---|
| WARN-A 증상 | 같은 분에 일반 알람이 먼저 울리고 로테이션 알람이 덮어쓴 뒤 끄면 일반 알람의 Expo 보조(grp_{시}_{분}_rep1/2)가 남아 1~2분 뒤 울림(91f79ed 회귀 — 묶음 키를 지금 울림 baseAlarmId로만 찾음, 로테이션이면 null) |
| WARN-A 고침 | AlarmService가 울리는 중 덮어쓴 앞 울림을 `overriddenRings`에 적고, 끄기·스누즈 때 함께 끈 기록(markStopped)·JS에 `baseAlarmIds`(이벤트 배열·prefs 쉼표)로 넘김. JS `stopRingIds` → `repGroupKeysForStop`(지금 + 덮어쓰인 알람의 묶음 전부, 로테이션·모르는 id 빠짐) → `cancelExpoGroupReps` → 단일 진입점 `cancelRepSeries`. '한 번' 알람 자동 끄기도 덮어쓰인 것까지. 하루 근무 변경으로 같은 분이 된 두 묶음(원래 22:10→20:10 + 20:10)도 둘 다 지움 [logic] |
| 기기에서 더 찾은 것 | 32 첫 시험(고치기 전 빌드)에서 Expo 보조는 지워졌지만 **로테이션의 네이티브 +1분 보조가 다시 울림** — 알림 [끄기] PendingIntent가 `FLAG_IMMUTABLE`만(같은 requestCode)이라 처음 울린 알람의 alarmId가 굳어, ACTION_STOP의 `cancelReps(버튼 id)`가 덮어쓴 지금 울림의 네이티브 보조를 못 지움(예전부터 덮어쓰기 때만 있던 문제) [직접 — 21:13·21:14 재울림 확인] → 끄기·스누즈가 버튼 id·`currentRinging.alarmId`·덮어쓴 앞 울림 id 모두 `cancelReps`, 버튼 인텐트에 `FLAG_UPDATE_CURRENT` |
| WARN-B 증상 | 앱이 꺼진 채 끈 뒤 3분 안에 앱을 열면 `consumeLastStopped`/`consumeLastSnoozed` 취소가 시작 재예약 뒤에 돌아 방금 건 다음 회차 보조를 지움 |
| WARN-B 고침 | 취소를 "이번 회차" 칸으로만 — `cancelRepSeries(idBase, dueBy)`가 예약 목록에서 `repGuard.repSlotsToCancel`로 dueBy(끈 시각 + 2×60초 + 5초, `repCancelDueBy`) 안에 울릴 칸만 지움(예약 시각을 모르면 예전처럼 지움, 목록을 못 읽으면 전부). 끈 시각은 네이티브 기록(`at`)을 consumeLast*가 넘김, 실시간 이벤트·인앱은 지금. 순서 대기를 바꾸지 않아 isStaleGen 경쟁 없음. iOS·응답 리스너 경로는 dueBy 없이 그대로 |
| 문서 | 프로젝트 CLAUDE.md 다국어 절·`docs/i18n-conventions.md` — `{time}` 시작은 이제 표시 규칙(본문을 읽는 코드 없음 [직접 grep]) |
| TDD | logic `rep-stop-cleanup.test.js` 28건(같은 분 일반+로테이션·다른 시각 안 건드림·일반+일반 같은 묶음·근무 변경 날 두 묶음·id 목록 읽기·이번 회차/다음 회차·trigger 모양) 먼저 레드(5) → 정적 ⑪-3(덮어쓴 울림 기록·끄기/스누즈 처리·id 목록·consume 시각·repGroupKeysForStop·dueBy) 먼저 레드 → 고침 → 기기에서 찾은 것 3항목 추가 레드 → 고침. 최종 정적 **124/0**·logic **785/0**·i18n 누락 없음·tsc 기존 1건 [직접] |

기기 시험 vc25(무음 — appops VIBRATE ignore·SYSTEM_ALERT_WINDOW deny, 앱은 뒤로 닫고 설정 앱 앞 = 폰 사용 중) [직접]:
| 시험 | 32(RF9R3049REV) | 노트(R3CM909QRGK) |
|---|---|---|
| ① 같은 분 일반(`testWeekly=2`)+로테이션(`testShift=2`) 울림 → 알림 [끄기] | 고치기 전 빌드: 9001 "초번 출근"(로테이션이 덮어씀), 끈 뒤 Expo 보조(21:13·21:14) 지워짐, 그러나 네이티브 보조가 21:13·21:14 다시 울림 ✗ → 고친 vc25: ✓ 1/1 — 21:19 울림(로테이션이 덮어씀), 끈 직후 오늘 네이티브·Expo 보조 0, 21:21까지 울림·알림 0 | ✓ 1/1 — 반대 순서(일반이 덮어씀) 21:30, 끈 뒤 오늘 보조 0, 21:32까지 울림·알림 0 |
| ② 앱을 뒤로 닫은 채 끈 뒤 1분 안에 앱 열기(`testWeekly=2`) | ✓ 1/1 — 끈 직후·앱 연 뒤(10초) 모두 다음 회차(12/16 21:24·21:25) Expo 보조 그대로(vc24 기록은 "끈 순간 내일 보조 지워짐") | 축약 |
| ③ 근무 변경 날(`testOverride=2`) | ✓ 1/1 — 본문 "21:25 알람"(바꾼 시각), 끈 뒤 오늘 보조 0·내일(23:26·23:27) 보조 그대로, 21:27까지 울림 0 | 축약 |
| 기기 스위트(vc25) | **126/0** | **126/0** |
| crash 버퍼 | 0 | 0 |

원상복구: 32·노트 VIBRATE·SYSTEM_ALERT_WINDOW allow(`appops get` 확인), `clearTestAlarms`로 시험 알람·그날 변경 지움, 대기 예약 0 [직접]. 시험 전 맨 앞: 32·노트 런처(세이람 울림 없음).

iOS 미니(1.6.6(31), devicectl로 버전 확인) 무음 AlarmKit 2/2 [직접]: `testAlarm=2`(한 번 21:50)·`testWeekly=4`(요일 21:52) 각각 배너 울림 → 배너 [중단](Button `xmark`) → 21:54:47까지 다시 울림·배너 없음, 알림 센터에 교대알람 항목 없음 → 앱 열자 한 번 알람 **꺼짐**, 요일 알람 켜짐·AlarmKit `weekly 21:52` 1건(다음 주)만, Expo 대기 0·presented 0 → `clearTestAlarms` 뒤 알람 0·Expo 0·AlarmKit 0(시험 전도 0). 캡처 `166-vc25-미니-31-2차-*.png`. ⚠ 1차(21:40·21:41)는 자동화가 `tap '중단'`(라벨 포함 검색)으로 배너 X가 아닌 다른 요소를 눌러 끄기 실패 → 한 번 알람이 7분 넘게 alerting으로 남았고(배너는 앱을 앞으로 가져온 뒤 사라지고 잠금화면 라이브 활동만 남음, 버튼 없음), **그 사이 21:41 요일 알람은 울리지 않고 다음 주로 넘어감**(AlarmKit이 한 번에 하나만 울리는 것으로 보임 [추정]) — 앱 결함 아님, 시험 도구 문제(다음부터 Button `xmark`로 누를 것). 1차는 `clearTestAlarms`로 끔.

## iOS AlarmKit 울리는 중 앱 열기 — ① 요일 알람 빠짐 ② 끌 곳 없음 (12-09 밤, 사용자 결정 "둘 다 1.6.6에 고침") — vc26·iOS 32

**겹친 알람 빠짐(①) 원인:** 앱이 앞에 오면 포그라운드 재예약(`rescheduleAll`) → Swift `cancelAll(keep)`은 울리는 중을 남기지만 core.ts 요일 갈래가 같은 UUID로
`scheduleAlarmKitWeekly`를 다시 부르고 Swift `schedule()`이 먼저 `cancel(id:)` → 울리던 요일 알람이 꺼지고 새 반복은 다음 주부터(1.6.5부터). 날짜 갈래('한 번'·근무표)는 `ft <= now`라 안전.
**끌 곳 없음(②) 원인:** 울리는 중 앱을 열면 iOS가 시스템 배너를 거두는데(홈으로 나가도 안 돌아옴), 앱 안 울림 화면(AlarmRinging)은 Android에서만 그렸다.

**고침:**
- ① `snoozeCheck.alarmKitSurvivorIds`(cancelAll 뒤에도 남는 예약 = 예약됨이 아니고 keep에 속함) → `setAlarmKitBusy` → core.ts 요일 갈래가 `isAlarmKitBusy`면 건너뜀. 남은 예약이 있었으면
  다음 포그라운드 재예약이 한 번 더 돌아(`consumeAlarmKitDeferred` → 변경 감지 키 비움) 울리는 동안 바꾼 설정을 반영. AlarmKit 이벤트로는 재예약하지 않음(재예약도 이벤트를 내 카운트다운 중 무한 반복).
  Swift `schedule()`도 같은 UUID가 예약됨이 아니면 덮어쓰지 않음(이중 안전장치, failures에 기록).
- ② Swift `stopAlerting`(AlarmManager.stop)·`snoozeAlerting`(countdown)·`Events("onAlarmsUpdated")`(alarmUpdates). 앱 시작·복귀·앞에 있는 동안 상태 변화 때 alerting이 있으면
  **기존 울림 카드(AlarmRinging) 그대로** source 'alarmkit'으로 띄움(스스로 재알림·진동 안 함). [끄기] = 울리는 것 전부 stop('한 번'은 바로 끔 — 398800d와 같은 결과, 끈 뒤 재예약),
  [5분 후 다시] = countdown(예약 때 준 SNOOZE_MIN분, '한 번'은 안 끔). 밖(배너·잠금 화면·워치)에서 끄면 화면도 닫힘. 방금 누른 예약은 3초간 다시 안 띄움.
- 워치: AlarmKit 알람은 시스템이 워치에 띄우고 stop/countdown이 시스템 상태를 바꾸므로 워치도 같이 멈춤. Expo 알림 카테고리(customDismissAction)는 손대지 않음.
- 보조 알림: AlarmKit 알람엔 Expo 보조가 없어(scheduleGroupReps가 뺌) cancelRepSeries 대상 없음. 단일 진입점 규칙 그대로.

**검사(TDD — 먼저 레드 확인):** logic `alarmkit-ringing.test.js` 23건(3 FAIL → PASS), 정적 ⑭(재예약이 울리는 요일 알람을 안 끔)·⑮(앱 안 울림 화면) FAIL → PASS.
logic 808/0 · 정적 126/0 · i18n 누락 없음(새 문구 없음) · tsc 기존 1건.

**미니(iPad mini 6, 무음 '진동만' 시험 알람 — iPad는 진동 없음) 5/5 [직접]:**
| # | 시험 | 결과 | 캡처 |
|---|---|---|---|
| b1 | 한 번(22:25)+요일(22:25) 겹쳐 울림, 홈 | 배너 두 개 | `166-ios32-b1-울림-홈.png` |
| b2 | 울리는 중 앱 열기 | 앱 안 울림 카드 뜸, AlarmKit 둘 다 **alerting 유지**(요일 알람 안 빠짐) | `166-ios32-b2-앱열자-울림화면.png` |
| b3 | 카드 [5분 후 다시] | 둘 다 countdown, '한 번' 켜짐 유지 | `166-ios32-b3-5분후다시-뒤.png` |
| a1 | 앱이 앞에 있는 동안 다시 울림(22:32) | 이벤트로 카드가 저절로 뜸 | `166-ios32-a1-앞에있을때-다시울림.png` |
| b4 | 카드 [끄기] | AlarmKit에 요일 `weekly 22:25` scheduled 1건(다음 주 12/16)만, '한 번' 꺼짐, Expo 0·presented 0 | `166-ios32-b4-끄기-뒤.png` |
| a2~a5 | 회귀: 앱 안 건드리고 한 번 알람(22:34) → 배너 [중단](Button `xmark`) | 멈춤, 3분 뒤까지 다시 안 울림, 앱 열자 카드 없음·한 번 꺼짐 | `166-ios32-a2~a5-*.png` |
정리: `clearTestAlarms` 뒤 알람 0·Expo 0·AlarmKit 0(시험 전도 0) [직접].
디자인: susu-design PASS 8 / WARN 1 / FAIL 0 — 승낙 시안(1.6.3 울림 카드)과 같음, iPad 가로 잘림 없음. WARN은 원래 있던 것([5분 후 다시] 누르는 높이 약 28pt, hitSlop 없음) — 이번 판 손대지 않음.

**한계(숨기지 않음):** ~~다른 RN 모달이 열린 채 울리면 카드가 안 뜰 수 있음~~ → 아래 "울림 카드 — 다른 팝업" vc27·iOS 33에서 고침.
울리는 동안 알람 설정을 바꾼 경우의 "끝난 뒤 반영"은 코드로만 확인(기기 시험 안 함). 아이폰 세로 화면 캡처 없음(카드 폭 320 같음).

**사용자 결정(12-09):** Android 겹친 알람 끄기·5분 후 다시 때 앞의 '한 번' 알람은 함께 꺼지고 다시 안 울림 — 이대로.

## 울림 카드 — 다른 팝업이 열린 채 울려도 뜨게 (12-09 밤, iOS 32 한계 고침) — vc27·iOS 33

**모달 목록(grep `<Modal`, 울림 카드 제외 10개 파일·19개):** 달력 연도 고르기·하루 상세(하루 근무 변경), 공유 편집·공유 하루 시트, 공유 받기·이름, 소리 고르기, 시작일 달력(DateModal), 반복 방식(CycleRestControls), 근무표 블록 메뉴·일수·직접 입력·이름 바꾸기·퇴근 물음(WorkPatternBuilder 5), 근무 추가(AddShiftModal), 시각 고르기(BlockTimeModal), 프리셋(PresetModal). 알람 편집 화면·설정·도움말은 모달이 아님(화면 안).
**고친 방법:** 울림이 시작되면 열린 모달을 전부 저장 없이 닫고(`useCloseOnRinging` 등록부), iOS는 Alert·공유 창 같은 네이티브 창도 닫은 뒤(Swift `dismissPresented`) 450ms 뒤 카드. onShow가 안 오면 다시 닫고 새로 마운트(최대 5번). 카드 모양 그대로.
**검사(TDD — 먼저 레드):** logic `ringing-modals.test.js` 11건(모듈 없음 FAIL → PASS), 정적 "울릴 때 열린 모달 전부 닫고" FAIL(10개 파일 등록 0) → PASS. logic 819/0 · 정적 127/0 · i18n 누락 없음(새 문구 없음) · tsc 기존 1건.
**미니(iPad mini 6, iOS 33 설치, 무음 시험 알람) 3/3 [직접]:**
| # | 시험 | 결과 | 캡처 |
|---|---|---|---|
| a | 알람 편집 + 시작일 달력 팝업 연 채 울림(앱 앞) | 팝업 닫히고 카드 뜸 → [끄기] → AlarmKit 0·Expo 0, 편집 화면은 남음(저장 안 됨) | `166-ios33-a1~a3-*.png` |
| b | 달력 하루 상세 → 하루 근무 변경 고르는 중 울림 | 카드 뜸 → [끄기] → AlarmKit 0, 변경 저장 안 됨 | `166-ios33-b1~b4-*.png` |
| c | 편집 + 달력 팝업 연 채 홈 → 울림(배너) → 앱 열기 | 카드 뜸 → [끄기] → AlarmKit 0 | `166-ios33-c1~c4-*.png` |
정리: `clearTestAlarms` 뒤 알람 0·Expo 0·AlarmKit 0·presented 0(시험 전도 0) [직접].
**32(vc27):** 무음(VIBRATE ignore) 스위트 129/0(노트도 129/0), 편집 + 시작일 달력 연 채 울림 → 카드 뜸 → [끄기] → AlarmService 0, 편집 화면 남음 [직접, `166-ios33-32-*.png`]. 끝나고 VIBRATE allow(appops get 확인), 대기 예약 32 0·노트 0, 스위트 130/0.
**디자인:** susu-design PASS 5 / WARN 0 / FAIL 0(모양 변경 없음, 새 문구 없음).
**한계(숨기지 않음):** 재시도 경로(onShow 안 옴)·Alert/공유 창 네이티브 닫기는 기기에서 일부러 재현하지 못함(코드·정적만). 팝업에서 고르던 값은 울리면 사라짐(알람 우선 — 사용자 결정 필요 시 보완).

## verify-fix(b644736..e245ebe) PASS·WARN 3 처리 (12-09 밤) — vc28·iOS 34

| WARN | 문제 | 고친 방법 |
|---|---|---|
| W-a(최우선) | 앱 안 [끄기]·[5분 후 다시]가 결과 전에 카드를 닫고 Swift `try?`가 실패를 삼켜 실패해도 카드 없이 계속 울릴 수 있음 | Swift `stopAlerting`·`snoozeAlerting` do/catch — 성공만 세고 실패는 `failures`에 기록. JS `recheckIfIncomplete`: 처리 수 < 요청 수(`alarmKitActionIncomplete`)면 방금 누른 예약을 가리지 않고 AlarmKit 목록을 한 번 다시 읽어 아직 alerting이면 카드를 다시 띄움(자동 재시도 없음 — 무한 반복 없음) |
| W-b | 앱이 켜진 채 잠금 화면·워치에서 끄면 미룬 재예약이 다음 복귀까지 밀림 | `onAlarmsUpdated` 이벤트 check에서 `alarmKitSettled`(울리는 중·다시 울림 대기·일시정지 0) + 미룬 표시 있을 때만 `runDeferredReschedule` 한 번 — 표시를 먼저 지우고, `akDeferredBusyRef` 재진입 가드, 겹침은 rescheduleAll 세대 번호. 카드 [끄기]는 바로 재예약하므로 표시를 먼저 지움 |
| W-c | ① 카드 재시도 5번을 앱이 뒤에 있는 동안 다 쓰면 복귀 때 관문이 안 돎 ② 첫 `check()`에 catch 없음 | ① `useRingCardGate`가 포그라운드 복귀 때 카드가 아직 안 떴으면 횟수 0·새로 마운트·처음부터 ② `check().catch(() => {})` |

**검사(TDD — 먼저 레드):** logic `alarmkit-ringing.test.js` W-a 5·W-b 5건(함수 없음 FAIL → PASS), 정적 "④ AlarmKit 끄기 실패 시 카드 복구·미룬 재예약·카드 재시도(WARN 3)" FAIL(13개 항목) → PASS. logic 831/0 · 정적 128/0 · i18n 누락 없음(새 문구 없음) · tsc 기존 1건(ReactotronConfig).
**미니(iPad mini 6, 1.6.6(34) 설치, 무음 시험 알람 — iPad는 진동 없음) [직접]:**
| # | 시험 | 결과 | 캡처 |
|---|---|---|---|
| a | 한 번(23:30)+요일(23:30) 함께 울림, 홈에서 → 앱 열기 → 카드 [끄기] | alerting 0, 요일 `weekly 23:30` 1건(다음 주), 한 번 알람 꺼짐, Expo 0·presented 0·failures 0 ✓ | `166-ios34-a1~a3-*.png` |
| b | 앱 앞에서 요일 울림(배너+카드) → 배너 X | 카드 닫히고 알람 목록으로, 요일 `weekly 23:48` 다음 주 1건, failures 0 ✓ | `166-ios34-e1~e2-*.png` |
| c | 한 번 알람 울리는 중 앱 열기 → 홈 → 다시 열기 | 두 번 다 카드 뜸 → [끄기] → 한 번 알람 꺼짐·AlarmKit에서 빠짐 ✓ | `166-ios34-d1~d3-*.png` |
| d | 앱 앞 울림 → [5분 후 다시] → 카운트다운 중 알람 추가(재예약이 countdown을 남김 = 미룬 표시) → 다시 울림 → 배너 X | 다시 울림 배너 뜸, 끈 뒤 요일 `weekly 23:39` 다음 주 1건·failures 0 ✓. 단 다시 울릴 때 다른 창이 미니에서 사진첩을 앞에 띄워(교대알람은 뒤) 이벤트 경로가 아니라 복귀 경로로 처리됨 — 그 캡처 2장은 사진첩 화면(가족 사진)이라 지움 | `166-ios34-c1~c2-*.png` |
정리: `clearTestAlarms` 뒤 알람 0·Expo 0·AlarmKit 0·presented 0(시험 전도 0) [직접].
**한계(숨기지 않음):** W-a 실패 경로(AlarmKit stop/countdown이 오류)는 기기에서 만들 수 없어 logic·정적으로만. W-b "앱이 앞에 있는 채 밖에서 끄면 미룬 재예약이 이벤트로 돎"은 미니에서 그대로 재현 못 함 — 미룬 표시가 생기려면 울리는 중 재예약(앱 복귀·링크)이 필요한데 그러면 시스템 배너가 사라져 밖에서 끌 곳이 없고(iPad는 잠금 화면 버튼도 없음), 울리는 동안엔 카드가 화면을 덮어 설정을 바꿀 수도 없음. AlarmKit 목록이 제목·요일을 안 돌려줘 "바뀐 설정 반영"도 목록으로 못 봄 → logic·정적. 이벤트로 카드가 닫히는 것(b)과 무한 반복 없음(끈 뒤 목록·failures 그대로)만 기기 확인.
**32·노트(vc28):** 무음(VIBRATE ignore) 스위트 130/0 둘 다, 끝나고 VIBRATE allow(appops get 확인), 대기 예약 0·0. 세이람은 두 기기 다 맨 앞 아님(32 교대알람·노트 런처) [직접].

## 기기별

- **32(RF9R3049REV, Android 13)**: vc18 덮어 설치, 스위트 118/0, 다른 앱 위 울림·홈·뒤로·끄기·재울림 없음, crash 0. 다른 창이 세이람·사진첩을 쓰던 중이라(맨 앞 세이람/사진첩 MainActivity — 울림 화면 아님) 짧게만 씀.
- **노트(R3CM909QRGK, Android 12)**: vc18 덮어 설치, 스위트 118/0, 화면 꺼짐 울림·뒤로·홈·다른 앱·끄기·꺼 둔 알람 안 울림, crash 0.
- **미니(iPad mini 6, iPadOS 27.2.1)**: 1.6.6(23) 덮어 설치, 한국어 화면·배너(후원 없음)·B·C 확인. ⚠ 시험 중 좌표 탭이 알림 센터의 Claude 앱 알림에 맞아 Claude 앱이 한 번 열림 — 아무것도 누르지 않고 바로 홈으로 나옴, 그 캡처는 지움.
- **8(iPhone 8 Plus, iOS 16.7.16)**: 1.6.6 설치 성공(ios-deploy, 설치 목록 "1.6.6" [직접]). **원격 실행·캡처는 못 함** — Xcode 27에 iOS 16 개발자 디스크 이미지가 없어 ios-deploy 실행·idevicescreenshot 불가. 실행 확인은 기기에서 직접 열어 봐야 함.
- 원상복구: 32·노트·미니 테스트 알람 전부 지움(`clearTestAlarms`), 교대알람 대기 예약 32 0건·노트 0건·미니 Expo 0·AlarmKit 0 [직접]. 시험 전 상태: 32·노트 대기 예약 0건, 미니는 꺼진 옛 '테스트 알람' 1개(이것도 clearTestAlarms로 함께 지워짐). 시험 알람은 전부 진동만. 소리 설정은 바꾸지 않음.

## 남은 일(숨기지 않음 — 사용자 결정 필요)

1. ~~고친버그 47~~ → 12-09 오후 고침(위 표). 단 기기에서 보조 울림 경로를 실제로 타 보지는 못함(JS 재예약이 먼저 지움). 12-09 밤 W1 하루 근무 변경 한계도 고침(vc23·iOS 29).
2. ~~고친버그 23~~ → 고침(위 표).
3. ~~'광고 없음' 문구~~ → 9개 언어에서 뺌. Play Console '광고 포함' 선언 상태는 사용자 확인 필요.
4. 8에서 앱 실행 확인(사람이 직접), 보안 잠금 위·iOS 잠금 화면 전체 화면 울림(기기 한계).
5. 예전부터 남은 것(HANDOFF): iOS 26 미만·AlarmKit 거부 시 맥·워치 알림 넘김, Android 중간 위젯 프랑스어·일본어 두 줄, 플립 커버 화면 — 이번 판 범위 밖으로 남아 있음.

## 디자인 대조 — 배너 v1.1.5 (12-09, susu-design)
PASS 6 / WARN 1 / FAIL 0. 잘림 없음(SE 독·프, A32 독), 한국어 모양 같음, 큰 글자 정상, 스토어 03장 다시 안 만듦(차이 약 3pt).
✓ 고침(배너 밖, 원래부터 있던 것): 접근성 큰 글자(AX-L)에서 알람 탭 위 시계가 "15:…"로 잘리던 것 — 커밋 `85463be`(시계·초 `maxFontSizeMultiplier={1.3}`, 정적 체크 추가). iPhone 17 Pro 시뮬 AX-L에서 "16:50:21" 한 줄로 다 보임, 배너도 스크롤 없이 화면 안에 [직접, `~/Desktop/스크린샷/166-시계-iOS-AXL-비교-왼쪽예전-오른쪽고친뒤.png`·`166-시계-iOS-17Pro-접근성큰글자AXL-고친뒤.png`]. 보통 글자 크기 모양 그대로 [직접, `166-시계-iOS-17Pro-보통글자.png`]. Android 32 글꼴 1.5(최대)도 잘림 없음 [직접, `166-시계-32-글꼴최대1.5.png`, 끝나고 1.1로 되돌림].

## verify-fix e245ebe..d9a142c (12-09 밤) — PASS, FAIL 0
- [x] 정적 128/0·logic 831/0·tsc 기존 1건 (검사반 직접 실행, 메인 재실행 확인)
- WARN 1 울림 카드 깜빡임 가능(`useRingCardGate` 복귀 처리가 'active'마다 다시 띄움 — Face ID·제어센터 복귀 시 한 번 깜빡/두 번 present 가능, 끌 곳은 항상 남음) → **사용자 결정(12-09 채팅) "알고 올린다" — 미룸, 다음 판에서 "이전 상태가 background일 때만" 다시 띄우기로 고침**
- WARN 2 '한 번' 알람 끄기 실패 시 다시 시도 대신 꺼짐으로 끝남(예전부터, 아주 드묾, 울림은 멈춤) → **사용자 결정(12-09 채팅) "이번 판에 고침"** → 카드 [끄기]·[5분 후 다시]가 실패하면 400ms 뒤 한 번 더 시도(`actWithRetry`), 그래도 실패면 기존 안전망. 정적 ⑤ 먼저 FAIL 확인 후 PASS(130/0)

## 12-10 잠금 상태에서 아무 데나 닿으면 꺼짐 → 앱 안 울림 카드 '밀어서 끄기' (vc29·iOS 35)
사용자(12-10): "잠긴 상태에서 진동이와 워치와 같이 화면을 아무 데나 건드리니 꺼져 — 밀어야 끄게".
- 원인 가르기: 잠금 화면 알람 화면은 AlarmKit **시스템 UI** — 앱이 끄기 모양을 고를 수 없음(SDK `AlarmPresentation.Alert.stopButton`은 iOS 26.1부터 "will no longer be used", 26.1+는 시스템이 '밀어서 끔'을 그림). 우리 Live Activity(`targets/widget/AlarmLiveActivity.swift`)엔 버튼·인텐트 없음. **우리 쪽 원인**: 34부터 iOS도 쓰는 앱 안 울림 카드(`AlarmRinging`)의 [끄기]가 누르기 한 번 — 잠금 화면 알람을 누르면 Face ID로 바로 풀리며 앱이 열리고 카드가 손가락 밑에 떠, 닿기만 해도 꺼질 수 있었음.
- 고침: 카드 [끄기] → `SlideToStop`(손잡이를 80% 이상 밀어야 끔, 세로 쓸기·짧게 밀기·누르기는 안 꺼짐, 판정 `ringCard.slideStopDone`). Android 울림 카드도 같은 부품(공용 JS). 커버 화면(플립)은 그대로.
- 9개 언어 "밀어서 끄기" 추가. logic ring-card ④ 12건·정적 ⑤ (먼저 FAIL 확인 → 고친 뒤 PASS). susu-design 검사 PASS 3/WARN 2(기준 3-6 '둥근 끄기 68' 문서 갱신·세이람 어긋남 표 → 관리 창, 모양 승낙은 사용자 캡처 확인).
- 시스템 몫(못 바꿈): 잠금 화면 시스템 알람 화면의 끄기 방식. 설정 › 손쉬운 사용 › 터치 › **'한 번 터치 동작 선호'(Prefer Single-Touch Actions)가 켜져 있으면** 밀기 대신 누르는 [끔] 단추가 됨 — 사용자 폰에서 꺼져 있는지 확인 필요. 측면 버튼으로도 꺼짐(시스템). 워치는 시스템 미러 화면(버튼).
- [ ] 사용자 폰(TestFlight 35): 잠금 상태 울림 → 잠금 화면 알람을 눌러 앱이 열려도 카드가 밀어야만 꺼지는지, 시스템 화면이 '밀어서 끔'인지
- [x] 정적 131/0(⑤ 포함)·logic 844/0·i18n 누락 없음·tsc 기존 1건
- [x] 32·노트 vc29 덮어 설치, 무음 스위트(VIBRATE ignore→allow 확인) 각 131/0
- [x] 미니 iOS 35(잠금 없이): 울림 카드에 '밀어서 끄기' 길 표시 → 손잡이·문구 누르기·카드 위 누르기·35% 밀기 = 안 꺼짐 → 끝까지 밀기 = 꺼짐(시스템 배너도 사라짐, '한 번' 알람 꺼짐). clearTestAlarms 뒤 알람 0 [직접, `~/Desktop/스크린샷/166-ios35-1-울림.png`·`-2-눌러도안꺼짐`·`-3-밀어서꺼짐`·`-4-정리`]

## 사용자 폰 확인 (12-10, TestFlight 1.6.6(35))
- [x] '단일 터치 동작 선호' 꺼짐 확인(사용자 캡처) — 시스템 잠금 화면 알람은 밀어서 끄기
- [x] 잠근 채 울림 → 아무 데나 건드려도 안 꺼지고 밀어서 꺼짐 — 사용자 "응 잘되"(12-10 채팅)
- [x] 앱 안 울림 카드 '밀어서 끄기' 모양 — 사용자에게 캡처(166-ios35-1-울림.png) 보여 준 뒤 "응 잘되"

## verify-fix a7c4f57..c1fd730 (12-10) — FAIL 0, WARN 3
- [x] 정적 130/0·logic 844/0·tsc 기존 1건
- WARN-1 밀어서 끄기 accessibilityRole="adjustable"이 "위아래로 쓸어 조절"로 안내 → `button`으로 고침(두 번 탭 activate로 끔)
- WARN-2 VoiceOver(미니)·TalkBack(32) 두 번 탭으로 꺼지는지 → 빌드 36/vc30에서 **미확인(자동 조작 불가)**: 32 TalkBack을 켜 보니 adb 주입 입력(input tap·swipe·keycombination)은 TalkBack을 거치지 않고, /dev/input sendevent는 권한 거부 → 초점 이동·두 번 탭을 흉내 못 냄. 확인한 것은 접근성 트리뿐 — 울림 카드 '밀어서 끄기'가 `android.widget.Button`·clickable·focusable·content-desc "밀어서 끄기"로 잡히고(TalkBack 두 번 탭 = ACTION_CLICK → `activate` → onStop 경로), TalkBack이 카드 제목에 자동 초점(`~/Desktop/스크린샷/167-tb-*.png`). 미니 VoiceOver는 설정 자동 조작 수단이 없어 건너뜀. **사람이 한 번 확인 필요**(32 또는 폰: TalkBack/VoiceOver 켜고 '밀어서 끄기' 두 번 탭)

## 1.6.6 다시 빌드 (12-10, 7d2940c → iOS 36·vc30)
- [x] iOS 36 TestFlight 업로드(`npm run testflight`, 1.6.6/36), 미니 Release 36 설치
- [x] Android vc30 — generated/assets·res/react 지우고 빌드, Hermes 번들에 `actWithRetry`·`alarmKitActionIncomplete` 들어감·`adjustable` 없음 확인, `~/Desktop/교대알람-1.6.6-vc30.aab`(vc29 지움), 32·노트 덮어 설치 versionCode=30
- [x] tsc 기존 1건(ReactotronConfig)·logic 844/0·정적 130/0, 32·노트 무음 스위트(VIBRATE ignore→allow 확인) 각 132/0
- [x] 미니 36 회귀: 테스트 알람 울림 → 앱 열기 → 카드 끝까지 밀기 = 꺼짐('한 번' 알람 꺼짐), clearTestAlarms 뒤 pending·AlarmKit 0 [직접, `~/Desktop/스크린샷/167-ios36-1-울림.png`·`-2-밀어서꺼짐`]
- [x] 32 원상복구: TalkBack 끔(enabled_accessibility_services null·accessibility_enabled 0 — 시험 전 값과 같음), VIBRATE allow, 대기 알람 0, 테스트 알람 지움. ⚠ 시험 중 screen_off_timeout을 600000으로 바꿨는데 원래 값을 기록하지 못해 30000(삼성 기본)으로 둠 — 원래 다르면 사용자가 바꿔야 함

- WARN-3 actWithRetry 두 번째 개수를 믿으면 안전망 건너뜀 가능 → 다시 시도했으면 첫 결과(미완료)를 돌려줘 recheckIfIncomplete가 실제 목록으로 확인하게 고침
- [x] 12-10 사용자 실기기 "두 번 탭해도 안 꺼져"(화면 읽기) → 화면 읽기가 켜졌을 땐 닿기(두 번 탭)로 끔 + activate·터치 겹쳐도 한 번만(finish). 정적 ⑤ 레드→그린(130/0). 다시 빌드 후 사용자 재확인 필요
- [x] 화면 읽기(VoiceOver·TalkBack) 두 번 탭 실기기 확인 → **사용자 결정(12-10 채팅) "확인 없이 간다"** — 코드(8bee73b)·정적 ⑤로만 보장, 기기 미확인

## 1.6.6 다시 빌드 (12-10, 8bee73b → iOS 37·vc31)
- [x] iOS 37 TestFlight 업로드(`npm run testflight`, 정적 통과·1.6.6/37), 미니 Release 37 설치(CFBundleVersion 37 확인)
- [x] Android vc31 — generated/assets·res/react 지우고 빌드, Hermes 번들에 `screenReaderChanged`·`actWithRetry`·`slideStopDone` 들어감, `~/Desktop/교대알람-1.6.6-vc31.aab`(vc30 지움), 32·노트 덮어 설치 versionCode=31(세이람 앞 화면 아님 확인)
- [x] 32·노트 무음 스위트(VIBRATE ignore→allow 확인) 각 132/0, 대기 알람 0, 화면 꺼짐 시간 그대로(32 30000·노트 600000, 시험 전과 같음)
- [x] 미니 37 회귀: 테스트 알람 울림 → 앱 열기 → 손잡이·트랙 짧게 닿기 = 안 꺼짐 → 끝까지 밀기 = 꺼짐('한 번' 알람 꺼짐), clearTestAlarms 뒤 pending·AlarmKit 0 [직접, `~/Desktop/스크린샷/168-ios37-1-울림.png`·`-2-닿기안꺼짐`·`-3-밀어서꺼짐`]
- [ ] 화면 읽기(VoiceOver/TalkBack) 켜고 '밀어서 끄기' 두 번 탭으로 꺼지는지 — 사람 확인 필요(TestFlight 37 또는 32 vc31)

## 아이폰 8 Plus(iOS 16.7.16) 1.6.6(37) 무음 알람 시험 (12-12)
- [x] Release 37 개발 서명 빌드(Xcode 27, 배포 대상 16.4 — 앱·위젯 MinimumOSVersion 16.4, 프로파일에 8 포함) → `ideviceinstaller`로 1.6.6(23) 위에 덮어 설치, 설치본 CFBundleVersion **37** [직접]
- [x] 테스트 알람(`testAlarm=2`, 진동만 아이콘·소리 없음) 10:12 울림 — 앱 앞일 때 시스템 배너 '긴급 · 테스트 알람 · 10:12 알람' [직접, `169-8-1-앞화면-울림배너.png`]. 30초 간격 보조 알림(⏰)이 홈 화면 배너로 옴 [직접, `169-8-2-백그라운드-보조알림.png`]
- iOS 16엔 AlarmKit이 없어 **앱 안 울림 카드(밀어서 끄기)는 뜨지 않는 것이 설계**(`app/index.tsx`: Android 또는 `source==='alarmkit'`일 때만). 그래서 '짧게 닿기 안 꺼짐·끝까지 밀어 꺼짐'은 8에 해당 없음 — 8에서 끄는 길은 알림 본문 탭(iOS는 탭 = 끄기)
- [x] 보조 알림 배너 탭 → 앱 열림, '한 번' 알람 꺼짐 [직접, `169-8-3-알림탭-끔.png`] → 10:14:02~10:15:32 30초마다 4번 캡처, 보조 알림 다시 안 옴 [직접, `169-8-4-끈뒤-보조알림없음-1015.png`]
- [x] `clearTestAlarms` 뒤 알람 0, `report`로 Expo 대기 0·표시 0·AlarmKit 없음 [직접, go-ios fsync로 앱 저장소 dev_report 읽음, `169-8-5-정리후.png`]. 8의 다른 알람은 원래 없었음. WDA 끔
- 참고: 8에선 WDA `/wda/lock`이 안 먹어 잠금 화면 캡처는 못 함(홈 화면 배너로 대신). WDA `/url`은 '열겠습니까?' 창에서 WDA가 멈춤 → Safari 주소창에 딥링크 입력이 됨
