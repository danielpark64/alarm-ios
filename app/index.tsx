import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  View, TextInput, TouchableOpacity, Alert,
  StyleSheet, StatusBar, Platform, BackHandler,
} from 'react-native';
import { Text } from '../src/components/common/AppText';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import * as Linking from 'expo-linking';
import { useT, LANGS, type LanguageSetting } from '../src/i18n';
import { syncWidget } from '../src/utils/widgetSync';
import { rescheduleAll, registerNotificationCategories } from '../src/utils/notifications';
import { alarmKitEnv, alarmKitFailures, isAlarmKitMode, listAlarmKit, scheduleAlarmKitTest } from '../src/utils/notifications/alarmkit';
import { getPendingSnooze } from '../src/utils/notifications/android';
import { cancelSnooze } from '../src/utils/notifications/snooze';
import * as Notifications from 'expo-notifications';
import { useAlarms } from '../src/hooks/useAlarms';
import { useDayOverrides } from '../src/hooks/useDayOverrides';
import { useAlarmNotifications } from '../src/hooks/useAlarmNotifications';
import { useAlarmScreenAsk } from '../src/hooks/useAlarmScreenAsk';
import { useAppUpdatePrompt } from '../src/hooks/useAppUpdatePrompt';
import { UpdatePrompt } from '../src/components/common/UpdatePrompt';
import { useSelectMode } from '../src/hooks/useSelectMode';
import { useHolidaySync, refreshHolidays } from '../src/hooks/useHolidaySync';
import { useSayramShare } from '../src/hooks/useSayramShare';
import { publishOwnShare } from '../src/utils/sayramShareNative';
import { useShiftShare } from '../src/hooks/useShiftShare';
import { ClockHeader } from '../src/components/Home/ClockHeader';
import { TodayShiftRow } from '../src/components/Home/TodayShiftRow';
import { NextAlarmLine } from '../src/components/Home/NextAlarmLine';
import { CalendarView } from '../src/components/Home/CalendarView';
import { AlarmsTab } from '../src/components/Home/AlarmsTab';
import { SettingsView } from '../src/components/Home/SettingsView';
import { ShareTab } from '../src/components/Home/ShareTab';
import { HelpScreen } from '../src/components/Help/HelpScreen';
import { BottomNav, HomeTab } from '../src/components/Home/BottomNav';
import { AlarmForm, AlarmFormHandle } from '../src/components/AlarmForm';
import { AlarmRinging } from '../src/components/AlarmRinging';
import { useRingCardGate } from '../src/hooks/useRingCardGate';
import { CycleAlarmTutorial, SpotlightRect } from '../src/components/Tutorial/CycleAlarmTutorial';
import { RotationTutorialEvent } from '../src/components/AlarmForm/RotationWizard';
import { cycleTutorialStepsKo, rotationTutorialStepsKo } from '../src/content/tutorialSteps.ko';
import { nextAlarmParts, getRepLimitedIds, getNextFireDate, todayStr } from '../src/utils';
import { Alarm, ShiftPeriod, DEV_LINK_KEY } from '../src/constants';
import { Palette } from '../src/constants/colors';
import { useColors, useThemeSetting } from '../src/hooks/useTheme';

export default function App() {
  const insets = useSafeAreaInsets();
  const C = useColors();
  const { theme } = useThemeSetting();
  const s = makeStyles(C);
  const { alarms, loaded, addAlarm, updateAlarm, deleteAlarms, toggleAlarm, submitWorkPattern } = useAlarms();
  const { overrides, overridesLoaded, setOverride } = useDayOverrides(alarms);
  const shiftShare = useShiftShare(); // 근무표 보내기(설정 항목)·받기 신호 — 받은 근무는 [공유] 탭에서만 쓴다
  useHolidaySync();
  const { notifGranted, requestPermission, overlayGranted, requestOverlayPermission, tick, ringing, stopRinging, snoozeRinging, startupPermsDone } = useAlarmNotifications(alarms, updateAlarm, loaded);
  // 울림 카드 관문(1.6.6) — 울리면 열린 모달을 닫고 카드를 띄운다. iOS 일반(Expo) 알림은 카드를 안 그리니 대상 아님
  const ringCard = useRingCardGate(!!ringing && (Platform.OS === 'android' || ringing.source === 'alarmkit'));
  // 알람 화면 권한 안내(3일에 한 번) — Android 14+ 전체 화면 알림, iOS 26+ AlarmKit 거부. 표시 권한이 꺼져 있으면
  // 아래 showOverlayPrompt가 먼저 묻고 이건 묻지 않는다(창 두 개가 겹치지 않게).
  // 1.6.2: 알람 저장 직후에도 꺼진 허용(알림·다른 앱 위에 표시·전체 화면 알림)을 한 실행에 한 번 안내 — '다른 앱 위에 표시'는 아래 같은 안내 창을 쓴다
  const screenAsk = useAlarmScreenAsk(alarms, loaded, startupPermsDone && overlayGranted !== false, () => showOverlayPrompt());
  const screenAskSettled = screenAsk.settled;
  // 저장 직후 안내를 미룰 때 — 울리는 중·따라하기 중·새 버전 안내·표시 권한 안내가 떠 있으면 이번엔 안 묻는다(창이 겹치지 않게)
  const askBlockedRef = useRef<() => boolean>(() => false);
  const askAfterSave = (armed: boolean) => screenAsk.askAfterSave(armed, () => askBlockedRef.current());
  // 새 버전 안내(1.6.3)가 시작 창들과 겹치지 않게 — 표시 권한 안내가 떠 있는지·답했는지, 첫 실행 따라하기 권유를 띄웠는지
  const [overlayAskOpen, setOverlayAskOpen] = useState(false);
  const [overlayAskAnswered, setOverlayAskAnswered] = useState(false);
  const [firstRunPrompt, setFirstRunPrompt] = useState(false);
  const { selectMode, selectedIds, enterSelectMode, toggleSelect, selectAll, exitSelectMode } = useSelectMode();
  // 메인 화면은 달력 — 교대근무자는 약속 잡을 때 근무표(달력)부터 본다.
  // 탭은 저장하지 않는다 — 앱을 새로 켜면 항상 달력(공유 탭에 있다가 꺼도 마찬가지).
  const [tab, setTab] = useState<HomeTab>('calendar');
  const [editAlarm, setEditAlarm] = useState<Alarm|null>(null);
  // 저장 후 이동할 목적지 — 하단 내비 탭을 눌러서 저장한 경우, 저장 콜백이 기본으로
  // 가는 화면(알람 목록) 대신 사용자가 실제로 누른 탭으로 보내주기 위해 기억해둠
  const [pendingNav, setPendingNav] = useState<HomeTab | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [editTypeId, setEditTypeId] = useState<string>('commute');
  const editFormRef = useRef<AlarmFormHandle>(null);
  const [highlightId, setHighlightId] = useState<number|null>(null);
  // N일 주기 알람 따라하기 — 현재 진입점 없음(사용법 안내의 배너와 첫 실행 팝업을 근무표 따라하기로 일원화).
  // 아래 tutorialStep 계열 로직은 그대로 살아 있어서, 배너나 팝업에서 setTutorialStep(0)만 다시 호출하면 동작한다.
  const [tutorialStep, setTutorialStep] = useState<number|null>(null);
  const [spotlightRect, setSpotlightRect] = useState<SpotlightRect|null>(null);
  const tutorialTypeRef = useRef<View>(null);
  const tutorialTimeRef = useRef<View>(null);
  const tutorialLabelRef = useRef<TextInput>(null);
  const tutorialCycleRef = useRef<View>(null);
  const tutorialPresetRef = useRef<View>(null);
  const tutorialDateChipRef = useRef<View>(null);
  const tutorialCloseBtnRef = useRef<View>(null); // N일 주기/N일 후 휴식 팝업의 닫기(확인) 버튼 — 7단계 타겟
  const tutorialAddBtnRef = useRef<View>(null);
  const tutorialDeleteBtnRef = useRef<View>(null);
  const addFormRef = useRef<AlarmFormHandle>(null);

  // 1~7: 추가 폼 스크롤 영역, 8: 추가 폼 상단바(스크롤 불필요), 9: 추가 직후 열리는 수정 화면의 삭제 버튼
  const TUTORIAL_TARGETS: Record<number, React.RefObject<any>> = {
    1: tutorialTypeRef, 2: tutorialTimeRef, 3: tutorialLabelRef, 4: tutorialCycleRef,
    5: tutorialPresetRef, 6: tutorialDateChipRef, 7: tutorialCloseBtnRef, 8: tutorialAddBtnRef,
    9: tutorialDeleteBtnRef,
  };
  const TUTORIAL_LAST_STEP = cycleTutorialStepsKo.length - 1;

  const exitTutorial = () => {
    setTutorialStep(null);
    setSpotlightRect(null);
    setEditAlarm(null);
    setTab('alarms');
  };

  const handleTutorialAdvance = () => {
    if (tutorialStep === 0) { setTab('add'); setTutorialStep(1); return; }
    if (tutorialStep === TUTORIAL_LAST_STEP) { setTutorialStep(null); setEditAlarm(null); return; }
    if (tutorialStep !== null && tutorialStep < TUTORIAL_LAST_STEP) setTutorialStep(tutorialStep + 1);
  };

  // 4단계(반복방식)는 "다음"으로 건너뛸 수 없게 하고, 실제로 "N일 주기"를 선택해야만 다음 단계로 진행
  // — 건너뛰면 5~7단계가 가리켜야 할 일수/시작일자 UI가 아직 화면에 없어 멈춘 것처럼 보이는 문제 방지
  const handleTutorialRmChange = (rm: string) => {
    if (tutorialStep === 4 && rm === 'cycle') setTutorialStep(5);
  };

  // 6단계(시작일자)도 "다음"으로 건너뛸 수 없게 하고, 실제로 캘린더에서 날짜를 선택/확인해야 다음 단계로 진행
  const handleTutorialCalendarClose = () => {
    if (tutorialStep === 6) setTutorialStep(7);
  };

  // 5단계(며칠마다) — N일 주기/N일 후 휴식 팝업이 진짜 <Modal>이라 튜토리얼 오버레이가 그 위로
  // 보이지 않는다(네이티브 모달이 항상 위에 뜸). 그래서 "다음" 버튼 대신 프리셋을 실제로 눌러야
  // 진행되게 하고(AddShiftModal의 말번/비번 버튼 선례와 동일한 패턴), 텍스트만 먼저 안내해둔다.
  const handleTutorialPresetPick = () => {
    if (tutorialStep === 5) setTutorialStep(6);
  };

  // 7단계(다음 알람 날짜 확인) — 같은 이유로 팝업의 닫기(확인) 버튼을 실제로 눌러야 진행됨
  const handleTutorialRepeatConfigClose = () => {
    if (tutorialStep === 7) setTutorialStep(8);
  };

  // 단계가 바뀔 때마다 가리킬 실제 버튼의 화면상 위치를 측정 — 레이아웃이 막 바뀐 직후라 한 프레임 늦춰서 측정
  useEffect(() => {
    const targetRef = tutorialStep !== null ? TUTORIAL_TARGETS[tutorialStep] : undefined;
    if (!targetRef) { setSpotlightRect(null); return; }
    // 추가 버튼(8)은 스크롤 영역 밖 상단바에 고정돼 있어 스크롤이 필요 없음. 9단계는 수정 화면(editFormRef) 스크롤 영역
    const scrollFormRef = tutorialStep === 9 ? editFormRef : addFormRef;
    if (tutorialStep !== 8) scrollFormRef.current?.scrollTargetIntoView(targetRef);
    // Android는 measureInWindow가 상태바(top inset)를 제외한 좌표를 돌려줌 — 오버레이는
    // useWindowDimensions 기준 전체 화면 좌표계라 status bar 높이만큼 위로 어긋나서 렌더됨.
    // (실측: insets.top=31.33dp인 기기에서 y값이 정확히 그만큼 작게 나옴, 2026-07-27 확인.
    // 지연 시간과 무관하게 항상 고정으로 어긋나므로 타이밍 문제가 아니라 좌표계 보정이 필요한 문제.)
    const androidTopInsetFix = Platform.OS === 'android' ? insets.top : 0;
    const measure = () => targetRef.current?.measureInWindow((x: number, y: number, width: number, height: number) => {
      if (width > 0 && height > 0) setSpotlightRect({ x, y: y + androidTopInsetFix, width, height });
    });
    // 탭 전환/모드 전환/스크롤 직후라 네이티브 레이아웃이 아직 안 끝났을 수 있어 세 번 측정 (늦은 값으로 덮어씀).
    const t1 = setTimeout(measure, 150);
    const t2 = setTimeout(measure, 450);
    const t3 = setTimeout(measure, 900);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [tutorialStep, tab, insets.top]);

  // ── 근무표 만들기 튜토리얼 — 기본값 그대로 "초번 1일 → 말번 1일 → 비번 1일" 3일 주기를 따라 만든다.
  // "N일 주기" 튜토리얼과 별개 상태로 두어 서로 영향을 주지 않음(동시에 하나만 진입 가능).
  const [rotationTutorialStep, setRotationTutorialStep] = useState<number|null>(null);
  const [rotationSpotlightRect, setRotationSpotlightRect] = useState<SpotlightRect|null>(null);
  const rotationShiftGridRef = useRef<View>(null);
  const rotationNextBtnRef = useRef<View>(null);
  const rotationOffworkYesBtnRef = useRef<View>(null);
  const rotationAddChipRef = useRef<View>(null);
  const rotationFinishBtnRef = useRef<View>(null);
  const rotationLateBtnRef = useRef<View>(null);
  const rotationRestBtnRef = useRef<View>(null);

  const ROTATION_TUTORIAL_TARGETS: Record<number, React.RefObject<any>> = {
    1: rotationShiftGridRef, 2: rotationNextBtnRef, 3: rotationOffworkYesBtnRef, 4: rotationNextBtnRef,
    5: rotationAddChipRef, 6: rotationLateBtnRef, 7: rotationNextBtnRef, 8: rotationOffworkYesBtnRef,
    9: rotationNextBtnRef, 10: rotationAddChipRef, 11: rotationRestBtnRef, 12: rotationFinishBtnRef,
    13: tutorialAddBtnRef,
  };
  const ROTATION_TUTORIAL_LAST_STEP = rotationTutorialStepsKo.length - 1;

  const exitRotationTutorial = () => {
    setRotationTutorialStep(null);
    setRotationSpotlightRect(null);
    setTab('alarms');
  };

  // 인트로/완료 단계만 오버레이 자체 cta 버튼으로 넘어감 — 중간 단계는 전부 실제 조작(onShiftPick/onTutorialEvent)으로만 진행
  const handleRotationAdvance = () => {
    if (rotationTutorialStep === 0) { setTab('add'); setRotationTutorialStep(1); return; }
    if (rotationTutorialStep === ROTATION_TUTORIAL_LAST_STEP) { exitRotationTutorial(); return; }
  };

  // ShiftSelector에서 "초번"을 실제로 골라야 다음 단계로 — RotationWizard 진입 트리거이므로 여기서만 감지 가능
  const handleRotationShiftPick = (shift: ShiftPeriod) => {
    if (rotationTutorialStep === 1 && shift === 'early') setRotationTutorialStep(2);
  };

  // RotationWizard 안에서 벌어지는 각 실제 조작(다음/네/완료/+/말번/비번/여기서 반복) 이벤트 —
  // 지금 단계가 기대하는 이벤트와 일치할 때만 한 칸 전진(순서를 벗어난 조작은 무시)
  const ROTATION_STEP_EVENTS: Record<number, RotationTutorialEvent> = {
    2: 'commuteNext', 3: 'offworkYes', 4: 'offworkDone', 5: 'addOpen', 6: 'shiftPicked',
    7: 'commuteNext', 8: 'offworkYes', 9: 'offworkDone', 10: 'addOpen', 11: 'restPicked', 12: 'finish',
  };
  const handleRotationWizardEvent = (event: RotationTutorialEvent) => {
    if (rotationTutorialStep !== null && ROTATION_STEP_EVENTS[rotationTutorialStep] === event) {
      setRotationTutorialStep(rotationTutorialStep + 1);
    }
  };

  // 근무표 튜토리얼 화면은 짧아서(칩 줄 + 버튼 몇 개) 스크롤 없이 measureInWindow만으로 충분 —
  // RotationWizard는 AlarmForm의 wizard 분기(contentRef가 없는 별도 ScrollView)에서 렌더링되므로
  // scrollTargetIntoView는 여기서 쓰지 않는다(호출해도 contentRef가 없어 조용히 무시됨).
  useEffect(() => {
    const targetRef = rotationTutorialStep !== null ? ROTATION_TUTORIAL_TARGETS[rotationTutorialStep] : undefined;
    if (!targetRef) { setRotationSpotlightRect(null); return; }
    // Android는 measureInWindow가 상태바(top inset)를 제외한 좌표를 돌려줌 — 위 주기 알람
    // 튜토리얼 쪽 주석 참고. 실측으로 원인 확정(2026-07-27): 근무표 튜토리얼 1단계에서 어긋난
    // 것도 동일한 원인이었고, 타이밍(딜레이) 문제가 아니라 좌표계 보정이 필요한 문제였음.
    const androidTopInsetFix = Platform.OS === 'android' ? insets.top : 0;
    const measure = () => targetRef.current?.measureInWindow((x: number, y: number, width: number, height: number) => {
      if (width > 0 && height > 0) setRotationSpotlightRect({ x, y: y + androidTopInsetFix, width, height });
    });
    const t1 = setTimeout(measure, 150);
    const t2 = setTimeout(measure, 450);
    const t3 = setTimeout(measure, 900);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [rotationTutorialStep, tab, insets.top]);

  const showOverlayPrompt = () => { setOverlayAskOpen(true); Alert.alert(
    t('표시 권한 설정 방법'),
    t('알람이 울릴 때 화면에 바로 떠서 끄기 버튼을 누를 수 있게 하려면 권한이 필요해요.\n\n"설정으로 이동"을 누르면 "다른 앱 위에 표시"라는 제목의 화면이 열려요.\n\n1. 그 목록에서 "교대알람"을 찾아주세요\n2. "교대알람" 옆에 있는 스위치를 켜주세요\n3. 켠 다음에는 화면 왼쪽 위 ← 버튼을 눌러 앱으로 돌아와주세요'),
    [
      { text: t('취소'), style: 'cancel', onPress: () => { setOverlayAskOpen(false); setOverlayAskAnswered(true); } },
      { text: t('설정으로 이동'), onPress: () => { setOverlayAskOpen(false); setOverlayAskAnswered(true); requestOverlayPermission(); } },
    ]
  ); };

  // 권한이 꺼져 있으면 앱을 켤 때마다 자동으로 한 번 안내 (배너만으로는 못 알아챌 수 있음)
  // overlayGranted === null은 "아직 확인 전"이라 여기선 무시 — false로 확정된 경우에만 안내
  useEffect(() => {
    if (overlayGranted === false) showOverlayPrompt();
  }, [overlayGranted]);

  // 언어가 바뀌면 알림·위젯 문구를 새 언어로 다시 만든다 — 예약된 알림의 제목/본문과 위젯 payload는
  // 예약 시점의 언어로 굳어 있어서, 재예약하지 않으면 화면만 바뀌고 알림은 이전 언어로 뜬다.
  // 첫 로드 때는 useAlarms가 이미 (언어 설정을 읽은 뒤) 재예약하므로 건너뛴다.
  const { lang, t, setSetting: setLangSetting } = useT();
  const langRef = useRef(lang);
  useEffect(() => {
    if (!loaded || langRef.current === lang) { langRef.current = lang; return; }
    langRef.current = lang;
    // 알림 액션 버튼('알람 끄기')도 등록 시점 언어로 굳으므로 카테고리부터 다시 등록한다.
    registerNotificationCategories().catch(() => {});
    if (lang === 'ko') refreshHolidays().catch(() => {}); // 한국어로 바꾼 순간 공휴일 표를 최신으로(게이트 때문에 그동안 건너뛰었을 수 있다)
    syncWidget(alarms, overrides);
    rescheduleAll(alarms, overrides);
  }, [lang, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // 세이람 자동 공유 — 근무표와 내 공유 스위치를 창구에 둔다(같은 폰의 세이람만 읽는다).
  // 알람·하루 근무 변경·언어·스위치·날짜가 바뀔 때와 앱 시작 때 —
  // 내용이 같으면 publishOwnShare가 다시 쓰지 않는다. 저장된 스위치·override를 읽기 전에는 쓰지 않는다.
  const { mine: shareMine, mineLoaded: shareMineLoaded } = useSayramShare();
  const shareDay = todayStr(); // 날짜가 바뀔 때만 다시 계산(tick은 1분마다라 215일치를 매번 다시 만들게 된다)
  useEffect(() => {
    if (!loaded || !overridesLoaded || !shareMineLoaded) return;
    publishOwnShare(alarms, overrides, shareMine);
  }, [alarms, overrides, lang, shareMine, loaded, overridesLoaded, shareMineLoaded, shareDay]);

  // 알람이 하나도 없는 신규 사용자는 빈 달력 대신 알람 탭(빈 상태 안내)에서 시작
  useEffect(() => {
    if (loaded && alarms.length === 0) setTab('alarms');
  }, [loaded]);

  // 근무표 공유 링크로 열리면 [공유] 탭으로 옮긴 뒤 받기 팝업(팝업은 ShiftShareProvider가 띄운다).
  // 위 "알람 없으면 알람 탭" 다음에 둬야 첫 실행이 링크로 열려도 공유 탭이 이긴다.
  const { incomingSeq } = shiftShare;
  useEffect(() => {
    if (!loaded || incomingSeq === 0) return;
    handleNavPress('share'); // 알람을 고치던 중이면 저장할지 먼저 묻는다
  }, [incomingSeq, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // Android 뒤로가기 — 공유 탭에서는 앱을 끄지 않고 내 달력 탭으로 돌아간다
  useEffect(() => {
    if (Platform.OS !== 'android' || tab !== 'share' || showHelp || editAlarm) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setTab('calendar');
      return true;
    });
    return () => sub.remove();
  }, [tab, showHelp, editAlarm]);

  // ── 개발용 딥링크: alarmapp://?k=<DEV_LINK_KEY>&testAlarm=<분>[&snd=default] ────────────────────────
  // N분 뒤 울리는 '한 번' 테스트 알람을 만든다(기본 진동만). iPhone은 adb처럼 화면을 자동 조작할
  // 수단이 없어, 반복 울림·진동 테스트를 돌릴 때 터미널에서 알람을 만들 유일한 통로다:
  //   xcrun devicectl device process launch --device <id> --payload-url "alarmapp://?k=<키>&testAlarm=3" com.danielpark.alarmapp
  // 같은 URL은 한 번만 처리하고, 로드 전엔 기다린다(알람 목록이 비어 있을 때 저장하면 덮어쓴다).
  const url = Linking.useURL();
  // iOS 위젯을 누르면 달력으로(targets/widget의 widgetURL). 개발용 링크와 달리 잠금 키가 없고 탭만 바꾼다.
  // 같은 주소를 다시 눌러도 동작해야 해서 useURL이 아니라 이벤트로 받는다.
  useEffect(() => {
    const open = (u: string | null) => { if (u && Linking.parse(u).queryParams?.widget != null) setTab('calendar'); };
    Linking.getInitialURL().then(open).catch(() => {});
    const sub = Linking.addEventListener('url', e => open(e.url));
    return () => sub.remove();
  }, []);
  const handledUrlRef = useRef<string | null>(null);
  useEffect(() => {
    if (!loaded || !url || handledUrlRef.current === url) return;
    handledUrlRef.current = url;
    const q = Linking.parse(url).queryParams ?? {};
    if (q.k !== DEV_LINK_KEY) return; // 잠금 키가 없으면 무시(constants의 DEV_LINK_KEY 주석 참고)
    // alarmapp://?k=…&report=1 — 현재 상태(언어·알람·대기/표시된 알림)를 AsyncStorage 'dev_report'에 JSON으로 남긴다.
    // 화면을 캡처할 수 없는 기기(iPad·iPhone)에서 터미널로 결과를 확인하는 용도:
    //   xcrun devicectl device copy from --device <id> --domain-type appDataContainer --domain-identifier com.danielpark.alarmapp \
    //     --source "Library/Application Support/com.danielpark.alarmapp/RCTAsyncLocalStorage_V1/manifest.json" --destination <파일>
    if (q.report != null) {
      (async () => {
        const fmtT = (tr: any) => {
          if (tr?.type === 'timeInterval' && typeof tr?.seconds === 'number') return new Date(Date.now() + tr.seconds * 1000).toISOString();
          if (typeof tr?.value === 'number') return new Date(tr.value).toISOString();
          const dc = tr?.dateComponents;
          if (dc?.year != null) return new Date(dc.year, (dc.month ?? 1) - 1, dc.day ?? 1, dc.hour ?? 0, dc.minute ?? 0, dc.second ?? 0).toISOString();
          if (dc?.weekday != null) return `weekly:${dc.weekday} ${dc.hour}:${dc.minute}`;
          return JSON.stringify(tr ?? null).slice(0, 60);
        };
        const pending = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
        const presented = await Notifications.getPresentedNotificationsAsync().catch(() => []);
        const report = {
          at: new Date().toISOString(), platform: Platform.OS, lang, langSetting: await AsyncStorage.getItem('language_v1'),
          header: next ? `${next.label} · ${next.when}` : null,
          alarms: alarms.map(a => ({ id: a.id, typeId: a.typeId, rm: a.rm, label: a.label, active: a.active, snd: a.snd, vib: a.vib, role: a.groupRole })),
          pending: pending.map(n => ({ id: n.identifier, when: fmtT(n.trigger), title: n.content.title, body: n.content.body, sound: (n.content as any).sound ?? null }))
            .sort((a, b) => String(a.when).localeCompare(String(b.when))),
          alarmkit: { ...alarmKitEnv(), mode: isAlarmKitMode(), scheduled: await listAlarmKit(), failures: alarmKitFailures() },
          presented: presented.map(n => ({ id: n.request.identifier, title: n.request.content.title, body: n.request.content.body, date: new Date(n.date).toISOString() })),
        };
        await AsyncStorage.setItem('dev_report', JSON.stringify(report));
      })();
      return;
    }
    // alarmapp://?k=…&updatePreview=1 — 새 버전 안내 창 모양만 띄운다(스토어 확인 없이, 시작 창 순서·울림 검사는 그대로). 캡처용
    if (q.updatePreview != null) { appUpdate.preview(); return; }
    // alarmapp://?k=…&akTest=<분> — iOS 26+ AlarmKit 무음 테스트 알람(앱 알람 목록과 무관, 울림 화면 확인용).
    if (q.akTest != null) {
      scheduleAlarmKitTest(Math.max(1, parseInt(String(q.akTest), 10) || 1), typeof q.akSnd === 'string' ? q.akSnd : undefined);
      return;
    }
    // alarmapp://?k=…&lang=en|ja|…|system — 언어 설정을 바꾼다(기기 테스트에서 언어별 화면을 찍는 용도).
    if (typeof q.lang === 'string' && (q.lang === 'system' || (LANGS as readonly string[]).includes(q.lang))) {
      setLangSetting(q.lang as LanguageSetting);
      if (typeof q.tab === 'string' && ['calendar', 'alarms', 'share', 'settings', 'add'].includes(q.tab)) setTab(q.tab as any);
      return;
    }
    if (typeof q.tab === 'string' && ['calendar', 'alarms', 'share', 'settings', 'add'].includes(q.tab)) { setTab(q.tab as any); return; }
    // alarmapp://?k=…&testPattern=night — 오늘 시작 "야간 2일(22:00~다음날 06:00) → 비번 2일" 근무표(진동만)를 만든다.
    // 자정 넘는 근무의 퇴근이 근무일 다음 날로 예약되는지 dumpsys alarm으로 확인하는 용도.
    // alarmapp://?k=…&testShift=<분>[&night=1] — N분 뒤 울리는 근무표 알람(진동만, 1.6.2 근무 이름 확인용).
    //   기본: 오늘 시작 "초번 1일(출근 N분 뒤) → 비번 1일" → 울림 제목 "초번 출근".
    //   night=1: 어제 시작 "야간 1일(22:00 출근, 퇴근 N분 뒤 = 자정 넘어 오늘) → 비번 1일" → 근무일(어제) 기준 "야간 퇴근".
    //   blockId 'tn1'이라 clearTestAlarms가 지운다.
    if (q.testShift != null) {
      const mins = Math.max(1, parseInt(String(q.testShift), 10) || 3);
      const t = new Date(Date.now() + mins * 60_000);
      const night = q.night != null;
      const d = new Date(); if (night) d.setDate(d.getDate() - 1);
      const p2 = (n: number) => String(n).padStart(2, '0');
      const sd = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
      const at = { hour: t.getHours(), min: t.getMinutes() };
      submitWorkPattern(undefined, [
        night
          ? { blockId: 'tn1', shift: 'night', days: 1, commuteTime: { hour: 22, min: 0 }, hasOffwork: true, offworkTime: at }
          : { blockId: 'tn1', shift: 'early', days: 1, commuteTime: at, hasOffwork: false },
        { blockId: 'tn2', shift: 'none', days: 1, isRest: true, hasOffwork: false },
      ], sd, 'none', 'pulse');
      setTab('alarms');
      return;
    }
    if (q.testPattern === 'night') {
      const d = new Date(); const p2 = (n: number) => String(n).padStart(2, '0');
      const sd = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
      submitWorkPattern(undefined, [
        { blockId: 'tn1', shift: 'night', days: 2, commuteTime: { hour: 22, min: 0 }, hasOffwork: true, offworkTime: { hour: 6, min: 0 } },
        { blockId: 'tn2', shift: 'none', days: 2, isRest: true, hasOffwork: false },
      ], sd, 'none', 'pulse');
      setTab('alarms');
      return;
    }
    // alarmapp://?k=…&demo=1 — 스토어 스크린샷용 데모 데이터: "초번 → 말번 → 비번" 근무표 + 식사 알람(전부 진동만).
    // 언어별 스크린샷을 같은 데이터로 찍기 위한 것. 정리는 clearAll(테스트 기기 전용).
    // demo=1은 근무표, demo=2는 식사 알람 — 두 저장이 같은 렌더의 alarms를 보고 서로 덮어쓰지 않게 링크를 나눈다.
    if (q.demo != null) {
      const d = new Date(); d.setDate(d.getDate() - 20);
      const p2 = (n: number) => String(n).padStart(2, '0');
      const sd = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
      if (q.demo === '2') {
        addAlarm({ typeId: 'meal', label: '', hour: 12, min: 30, rm: 'wdcustom', days: [0, 1, 2, 3, 4, 5, 6], cd: 3, rd: 1, snd: 'none', vib: 'pulse', sd });
      } else {
        submitWorkPattern(undefined, [
          { blockId: 'tn1', shift: 'early', days: 1, commuteTime: { hour: 5, min: 40 }, hasOffwork: true, offworkTime: { hour: 15, min: 0 } },
          { blockId: 'tn3', shift: 'late', days: 1, commuteTime: { hour: 13, min: 40 }, hasOffwork: true, offworkTime: { hour: 23, min: 0 } },
          { blockId: 'tn2', shift: 'none', days: 1, isRest: true, hasOffwork: false },
        ], sd, 'none', 'pulse');
      }
      setTab('calendar');
      return;
    }
    // alarmapp://?k=…&clearAll=1 — 알람 전부 삭제(테스트 정리용)
    if (q.clearAll != null) {
      if (alarms.length) deleteAlarms(new Set(alarms.map(a => a.id)));
      setTab('alarms');
      return;
    }
    // alarmapp://?dumpPending=1 — 지금 iOS/Expo에 걸려 있는 대기 알림을 발화 시각순으로 띄운다(진단용).
    // iOS는 64개를 넘으면 조용히 버리므로 "무엇이 실제로 남았는지"는 이 방법으로만 볼 수 있다.
    if (q.dumpPending != null) {
      (async () => {
        const all = await Notifications.getAllScheduledNotificationsAsync();
        const p2 = (n: number) => String(n).padStart(2, '0');
        const rows = all.map(n => {
          // iOS의 Expo 트리거는 {type:'calendar', dateComponents:{...}} 또는 {type:'date', value} 등 형태가 섞여 있다.
          const tr = n.trigger as any;
          const dc = tr?.dateComponents;
          let t = Infinity, label = JSON.stringify(tr ?? null).slice(0, 36);
          // iOS에서 DATE 트리거는 UNTimeIntervalNotificationTrigger({type:'timeInterval', seconds})로 돌아온다.
          if (tr?.type === 'timeInterval' && typeof tr?.seconds === 'number') { const d = new Date(Date.now() + tr.seconds * 1000); t = d.getTime(); label = `≈${d.getMonth()+1}/${d.getDate()} ${p2(d.getHours())}:${p2(d.getMinutes())}`; }
          else if (typeof tr?.value === 'number') { const d = new Date(tr.value); t = d.getTime(); label = `${d.getMonth()+1}/${d.getDate()} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`; }
          else if (dc && dc.year != null) { const d = new Date(dc.year, (dc.month ?? 1) - 1, dc.day ?? 1, dc.hour ?? 0, dc.minute ?? 0, dc.second ?? 0); t = d.getTime(); label = `${d.getMonth()+1}/${d.getDate()} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`; }
          else if (dc && dc.weekday != null) { label = `매주${dc.weekday} ${p2(dc.hour ?? 0)}:${p2(dc.minute ?? 0)}`; }
          return { id: n.identifier, t, label };
        }).sort((a, b) => a.t - b.t);
        Alert.alert(`대기 알림 ${all.length}개`, rows.slice(0, 28).map(r => `${r.label}  ${r.id}`).join('\n'));
      })();
      return;
    }
    // alarmapp://?clearTestAlarms=1 — 위 testAlarm으로 만든 '테스트 알람'을 전부 삭제(정리용).
    if (q.clearTestAlarms != null) {
      // testAlarm이 만든 '테스트 알람'과 testPattern=night가 만든 근무표(blockId 'tn1')만 지운다 — 사용자의 알람은 건드리지 않는다.
      const ids = new Set(alarms.filter(a => a.label === '테스트 알람' || a.pattern?.[0]?.blockId === 'tn1').map(a => a.id));
      // testOverride가 건 그날의 근무 변경도 지운다(사용자가 직접 건 다른 날 변경은 건드리지 않는다).
      // 순서 주의: 변경을 먼저 지운 뒤 알람을 지운다 — setOverride의 재예약은 이 렌더의 alarms(지울 알람 포함)로 돌아,
      // 알람을 먼저 지우면 그 재예약이 지운 알람을 다시 건다.
      AsyncStorage.getItem('dev_test_override_ds')
        .then(async ds => { if (ds) { await setOverride(ds, null); await AsyncStorage.removeItem('dev_test_override_ds'); } })
        .catch(() => {})
        .finally(() => { if (ids.size) deleteAlarms(ids); });
      // 테스트 알람의 "5분 후 다시"(9002)도 지운다 — 대기 중 스누즈가 테스트 알람 것이거나 기록이 없으면(남은 예약 정리)
      // iOS Expo 스누즈(1.6.4)는 테스트 알람을 지우면 그 재예약의 reconcileSnooze가 지운다 — 사용자 알람의 스누즈는 남긴다.
      if (Platform.OS === 'android') getPendingSnooze().then(s => { if (!s || ids.has(s.baseAlarmId)) cancelSnooze(); });
      setTab('alarms');
      return;
    }
    // alarmapp://?k=…&testOverride=<분> — 하루 근무 변경으로 시각이 바뀐 날의 알람(고친버그 47 남은 한계 기기 확인용, 진동만).
    // 매일 '출근' 테스트 알람을 원래 시각 = 지금+<분>+2시간으로 만들고, 오늘만 대근으로 출근 시각을 지금+<분>으로 바꾼다.
    // 그러면 오늘은 바뀐 시각에 울리고 알림 본문은 바뀐 시각(12-09), 보조 알림 묶음 키는 원래 시각(grp_{원래}_rep*)이다. 정리는 clearTestAlarms(알람과 이 날의 변경을 함께 지운다).
    if (q.testOverride != null) {
      const om = Math.max(1, parseInt(String(q.testOverride), 10) || 3);
      const ot = new Date(Date.now() + om * 60_000);
      const orig = new Date(ot.getTime() + 2 * 3600_000);
      const p2 = (n: number) => String(n).padStart(2, '0');
      const ds = `${ot.getFullYear()}-${p2(ot.getMonth() + 1)}-${p2(ot.getDate())}`;
      // 순서 주의: 변경을 먼저 저장한 뒤 알람을 더한다. setOverride의 재예약은 이 렌더의 alarms(새 알람 없음)로 돌아,
      // 알람을 먼저 더하면 그 재예약이 마지막 세대가 되어 새 알람이 예약되지 않는다. addAlarm은 변경 캐시를 바로 읽는다.
      AsyncStorage.setItem('dev_test_override_ds', ds).catch(() => {});
      setOverride(ds, { kind: 'substitute', work: { start: { hour: ot.getHours(), min: ot.getMinutes() } } })
        .finally(() => addAlarm({
          typeId: 'commute', label: '테스트 알람', hour: orig.getHours(), min: orig.getMinutes(),
          rm: 'wdcustom', days: [0, 1, 2, 3, 4, 5, 6], cd: 3, rd: 1,
          snd: 'none', vib: 'pulse', sd: '',
        }));
      setTab('alarms');
      return;
    }
    // alarmapp://?k=…&testWeekly=<분> — <분> 뒤 시각의 '요일' 반복 '테스트 알람'(오늘 요일 하나, 기타·진동만). 1.6.6 iOS AlarmKit
    // 요일 반복(.relative weekly)이 실제로 울리는지 기기 확인용. 근무 변경·공휴일과 무관한 '기타'라 weekly 한 건으로 걸린다. 지우기는 clearTestAlarms.
    if (q.testWeekly != null) {
      const wm = Math.max(1, parseInt(String(q.testWeekly), 10) || 3);
      const wt = new Date(Date.now() + wm * 60_000);
      addAlarm({
        typeId: 'custom', label: '테스트 알람', hour: wt.getHours(), min: wt.getMinutes(),
        rm: 'wdcustom', days: [(wt.getDay() + 6) % 7], cd: 3, rd: 1,
        snd: 'none', vib: 'pulse', sd: '',
      });
      setTab('alarms');
      return;
    }
    if (q.testAlarm == null) return;
    const mins = Math.max(1, parseInt(String(q.testAlarm), 10) || 3);
    const t = new Date(Date.now() + mins * 60_000);
    const p2 = (n: number) => String(n).padStart(2, '0');
    addAlarm({
      typeId: 'commute', label: '테스트 알람', hour: t.getHours(), min: t.getMinutes(),
      rm: 'once', days: [], cd: 3, rd: 1,
      snd: q.snd === 'default' ? 'default' : 'none', vib: 'pulse',
      sd: `${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}`,
    });
    setTab('alarms');
  }, [url, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // 앱을 처음 설치하고 켰을 때만 한 번 튜토리얼을 권유 (설정 배너만으로는 발견하기 어려움)
  const TUTORIAL_PROMPT_KEY = '@tutorial_prompt_shown';
  useEffect(() => {
    if (!loaded) return;
    (async () => {
      const seen = await AsyncStorage.getItem(TUTORIAL_PROMPT_KEY);
      if (seen) return;
      await AsyncStorage.setItem(TUTORIAL_PROMPT_KEY, '1');
      setFirstRunPrompt(true); // 첫 실행에는 새 버전 안내를 띄우지 않는다(방금 스토어에서 받은 판)
      Alert.alert(
        t('처음이시군요!'),
        t('근무표 만들기 따라하기를 해볼까요?\n(설정에서 언제든 보실 수 있습니다)'),
        [
          { text: t('나중에'), style: 'cancel' },
          { text: t('네'), onPress: () => setRotationTutorialStep(0) },
        ],
      );
    })();
  }, [loaded]);

  // 근무 시간대 로테이션 그룹(출근+퇴근)은 항상 함께 삭제되므로(useAlarms.deleteAlarms가 자동 확장),
  // 확인창 문구도 그룹째로 지워진다는 걸 미리 알려준다.
  const groupDeleteNotice = (ids: Set<number>): string => {
    const groups = new Set(
      alarms.filter(a => ids.has(a.id) && a.groupId != null).map(a => a.groupId!)
    );
    if (!groups.size) return '';
    return '\n' + t('(근무 시간대 알람은 출근·퇴근 세트로 함께 삭제됩니다)');
  };

  const handleDeleteSelected = () => {
    if (!selectedIds.size) return;
    Alert.alert(t('알람 삭제'), t('선택한 {k}개를 삭제할까요?', { k: selectedIds.size }) + groupDeleteNotice(selectedIds), [
      { text:t('취소'), style:'cancel' },
      { text:t('삭제'), style:'destructive', onPress: async () => {
        await deleteAlarms(selectedIds);
        exitSelectMode();
      }},
    ]);
  };

  const handleDeleteOne = (id: number) => {
    Alert.alert(t('알람 삭제'), t('이 알람을 삭제할까요?') + groupDeleteNotice(new Set([id])), [
      { text:t('취소'), style:'cancel' },
      { text:t('삭제'), style:'destructive', onPress: async () => {
        await deleteAlarms(new Set([id]));
        if (tutorialStep !== null) exitTutorial();
        else setEditAlarm(null);
      }},
    ]);
  };

  const handleEditClose = () => {
    if (!editFormRef.current?.isDirty()) {
      setEditAlarm(null);
      return;
    }
    Alert.alert(
      t('저장하지 않을까요?'),
      '',
      [
        { text: t('계속하기'), style: 'cancel' },
        { text: t('저장 안 함'), style: 'destructive', onPress: () => setEditAlarm(null) },
        { text: t('저장'), onPress: () => editFormRef.current?.submit() },
      ],
    );
  };

  // 하단 내비(달력/알람/설정) 탭 — 알람 추가·수정 중에 누르면 무조건 그냥 나가버려서
  // 입력 중이던 내용이 조용히 날아가는 문제가 있었다. 폼이 열려 있고 뭔가 입력돼 있으면
  // 저장 확인 후 눌렀던 탭으로 바로 이동시킨다.
  const finishNav = (target: HomeTab) => {
    setEditAlarm(null);
    setShowHelp(false);
    setTab(target);
  };
  const handleNavPress = (target: HomeTab) => {
    if (tutorialStep !== null || rotationTutorialStep !== null) { setShowHelp(false); setTab(target); return; }
    const activeFormRef = editAlarm ? editFormRef : (tab === 'add' ? addFormRef : null);
    if (!activeFormRef?.current?.isDirty()) { finishNav(target); return; }
    // 위저드가 아직 진행 중이면(블록카드 화면까지 안 넘어감) 저장할 완성된 데이터가 없으므로
    // "저장" 선택지를 주지 않는다 — 계속하거나 그냥 나가는(저장 안 함) 것만 가능
    if (activeFormRef.current?.isWizardActive()) {
      Alert.alert(
        t('설정을 그만둘까요?'),
        '',
        [
          { text: t('계속하기'), style: 'cancel' },
          { text: t('그만두기'), style: 'destructive', onPress: () => finishNav(target) },
        ],
      );
      return;
    }
    Alert.alert(
      t('저장하지 않을까요?'),
      '',
      [
        { text: t('계속하기'), style: 'cancel' },
        { text: t('저장 안 함'), style: 'destructive', onPress: () => finishNav(target) },
        { text: t('저장'), onPress: () => { setPendingNav(target); activeFormRef.current?.submit(); } },
      ],
    );
  };

  // 다음에 울릴 알람이 맨 위로 오도록 정렬 — 꺼진 알람이나 다음 예정이 없는 알람은
  // 뒤로 밀리고, 그 안에서는 기존처럼 설정 시각순으로 둔다. tick마다 재계산돼 한
  // 알람이 지나가면 다음 알람이 자동으로 맨 위로 올라온다.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sorted = useMemo(() => {
    const withNext = alarms.map(a => ({ a, next: a.active ? getNextFireDate(a) : null }));
    return withNext
      .sort((x, y) => {
        if (x.next && y.next) return x.next.getTime() - y.next.getTime();
        if (x.next) return -1;
        if (y.next) return 1;
        return x.a.hour*60+x.a.min-(y.a.hour*60+y.a.min);
      })
      .map(w => w.a);
  }, [alarms, tick]);
  const repLimitedIds = useMemo(() => getRepLimitedIds(alarms), [alarms]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const next = useMemo(() => nextAlarmParts(alarms, overrides), [alarms, overrides, tick, lang]); // lang: 문구와 공휴일 게이트가 언어를 따른다

  // 새 버전 안내(1.6.3, 본부/규칙/업데이트-안내.md) — 뒤에서 확인하고, 울리는 중이 아니고 시작 창들이 다 끝났을 때만 띄운다.
  // 시작 창 순서: 알림·AlarmKit 시스템 창(startupPermsDone) → 표시 권한 안내(overlayAsk*) → 알람 화면 권한(screenAskSettled)
  //   → (첫 실행이면 따라하기 권유 — 그 실행에는 안 띄움, firstRunPrompt). 따라하기 중에도 안 띄운다.
  const appUpdate = useAppUpdatePrompt({
    loaded, ringing: !!ringing,
    ready: startupPermsDone && !overlayAskOpen && (screenAskSettled || (overlayGranted === false && overlayAskAnswered))
      && !firstRunPrompt && tutorialStep === null && rotationTutorialStep === null,
  });

  askBlockedRef.current = () => !!ringing || tutorialStep !== null || rotationTutorialStep !== null || appUpdate.visible || overlayAskOpen;

  if (!loaded)
    return <View style={s.loading}><Text style={s.loadingT}>⏰</Text></View>;

  return (
    <>
    <SafeAreaView style={s.root} edges={['top']}>
      <StatusBar barStyle={theme === 'light' ? 'dark-content' : 'light-content'} backgroundColor={C.bg}/>

      {/* 헤더 — iPadOS 26은 창 왼쪽 위에 창 버튼(빨강·노랑·초록)을 겹쳐 그려서, 아이패드에선 위 여백을 늘려 날짜가 가려지지 않게 한다 */}
      {/* 공유 탭은 자기 제목 줄("공유 근무표" + 보내기)을 쓴다 — 시계 헤더는 내 화면들(달력·알람·설정)에만 */}
      {!(tab === 'share' && !showHelp && !editAlarm) && (
      <View style={[s.header, Platform.OS === 'ios' && Platform.isPad && s.headerPad]}>
        <View style={s.headerTop}>
          <View style={{flex:1}}>
            <ClockHeader />
            <TodayShiftRow alarms={alarms} tick={tick} overrides={overrides} />
          </View>
          <TouchableOpacity style={s.addBtn} onPress={() => setTab('add')}>
            <Text style={s.addBtnT}>＋</Text>
          </TouchableOpacity>
        </View>
        {/* "다음" 줄은 ＋ 버튼 옆 칸이 아니라 헤더 전체 폭을 쓴다 — 버튼 기둥 옆에 두면 버튼 아래가 비어
            보여도 그만큼 좁아서, "초번 출근 · 9/27 일 05:40"이 "초번 …"으로 잘렸다(32 실측). */}
        <NextAlarmLine next={next} textStyle={s.nextT} />
      </View>
      )}

      {/* 표시 권한(다른 앱 위에 표시)은 안드로이드 전용 — iOS는 overlayGranted가 항상 null이라 Platform 체크 필수 */}
      {(!notifGranted || (Platform.OS === 'android' && !overlayGranted)) && (
        <View style={s.permRow}>
          {!notifGranted && (
            <TouchableOpacity style={s.permChip} onPress={requestPermission}>
              <Text style={s.permChipT}>{t('🔔 알림 권한 허용')}</Text>
            </TouchableOpacity>
          )}
          {Platform.OS === 'android' && !overlayGranted && (
            <TouchableOpacity style={s.permChip} onPress={showOverlayPrompt}>
              <Text style={s.permChipT}>{t('📱 표시 권한 허용')}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* 사용법 안내 — 전체화면 */}
      {showHelp ? (
        <HelpScreen
          onClose={() => setShowHelp(false)}
          onStartRotationTutorial={() => { setShowHelp(false); setRotationTutorialStep(0); }}
        />
      ) : editAlarm ? (
        <AlarmForm
          key={editAlarm.id}
          ref={editFormRef}
          initial={editAlarm}
          onSubmit={async data=>{
            await updateAlarm(editAlarm.id, data);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            setEditAlarm(null);
            if (pendingNav) { setTab(pendingNav); setPendingNav(null); }
            askAfterSave(true);
          }}
          onSubmitPattern={async (groupId, pattern, sd, snd, vib, sound) => {
            // 비그룹 알람(일반/레거시)을 근무표로 전환 저장하는 경우 — 원본을 새 세트로
            // 대체하지 않으면 편집하던 알람이 목록에 그대로 남아 중복된다
            await submitWorkPattern(groupId, pattern, sd, snd, vib, groupId == null ? editAlarm.id : undefined, sound);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            setEditAlarm(null);
            if (pendingNav) { setTab(pendingNav); setPendingNav(null); }
            askAfterSave(true);
          }}
          onCancel={tutorialStep !== null ? exitTutorial : handleEditClose}
          onDelete={() => handleDeleteOne(editAlarm.id)}
          onTypeChange={setEditTypeId}
          editTypeId={editAlarm.typeId}
          deleteBtnRef={tutorialStep !== null ? tutorialDeleteBtnRef : undefined}
        />
      ) : (
        <>
          {tab==='alarms' && (
            <AlarmsTab
              alarms={alarms}
              sorted={sorted}
              selectMode={selectMode}
              selectedIds={selectedIds}
              repLimitedIds={repLimitedIds}
              highlightId={highlightId}
              onToggleSelect={toggleSelect}
              onSelectAll={() => selectAll(alarms.map(a=>a.id))}
              onDeleteSelected={handleDeleteSelected}
              onExitSelectMode={exitSelectMode}
              onEnterSelectMode={enterSelectMode}
              onToggleAlarm={toggleAlarm}
              onEditAlarm={al => { setEditAlarm(al); setEditTypeId(al.typeId ?? 'commute'); }}
            />
          )}

          {tab==='calendar' && <CalendarView alarms={alarms} overrides={overrides} onSetOverride={setOverride} onUpdateAlarm={updateAlarm} onEditAlarm={al => {
              setTab('alarms');
              setHighlightId(al.id);
              setTimeout(() => setHighlightId(null), 5000);
            }}/>}

          {/* 받은 근무표는 여기서만 — 내 알람·근무는 읽기만 넘긴다 */}
          {tab==='share' && <ShareTab alarms={alarms} overrides={overrides} />}

          {tab==='settings' && (
            <SettingsView
              onStartRotationTutorial={() => setRotationTutorialStep(0)}
              onOpenHelp={() => setShowHelp(true)}
              onSendShifts={() => shiftShare.sendShare(alarms, overrides)}
            />
          )}

          {tab==='add' && (
            <AlarmForm
              ref={addFormRef}
              initial={{typeId:'commute',hour:8,min:0,rm:'weekdays',days:[],cd:3,rd:1,snd:'default',vib:'pulse'}}
              onSubmit={async data=>{
                const created = await addAlarm(data);
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                setTab(pendingNav ?? 'alarms');
                setPendingNav(null);
                askAfterSave(true);
                if (tutorialStep !== null) {
                  setEditAlarm(created);
                  setEditTypeId(created.typeId ?? 'commute');
                  setTutorialStep(9);
                }
              }}
              onSubmitPattern={async (groupId, pattern, sd, snd, vib, sound) => {
                await submitWorkPattern(groupId, pattern, sd, snd, vib, undefined, sound);
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                setTab(pendingNav ?? 'alarms');
                setPendingNav(null);
                askAfterSave(true);
                if (rotationTutorialStep !== null) setRotationTutorialStep(ROTATION_TUTORIAL_LAST_STEP);
              }}
              onCancel={() => {
                if (tutorialStep !== null) { exitTutorial(); return; }
                if (rotationTutorialStep !== null) { exitRotationTutorial(); return; }
                setTab('alarms');
              }}
              onRmChange={tutorialStep !== null ? handleTutorialRmChange : undefined}
              onCalendarClose={tutorialStep !== null ? handleTutorialCalendarClose : undefined}
              onPresetPick={tutorialStep !== null ? handleTutorialPresetPick : undefined}
              onRepeatConfigClose={tutorialStep !== null ? handleTutorialRepeatConfigClose : undefined}
              typeRef={tutorialTypeRef}
              timeRef={tutorialTimeRef}
              labelRef={tutorialLabelRef}
              cycleRef={tutorialCycleRef}
              presetRef={tutorialPresetRef}
              dateChipRef={tutorialDateChipRef}
              closeBtnRef={tutorialCloseBtnRef}
              addBtnRef={tutorialAddBtnRef}
              shiftGridRef={rotationTutorialStep !== null ? rotationShiftGridRef : undefined}
              onShiftPick={rotationTutorialStep !== null ? handleRotationShiftPick : undefined}
              wizardNextBtnRef={rotationTutorialStep !== null ? rotationNextBtnRef : undefined}
              wizardOffworkYesBtnRef={rotationTutorialStep !== null ? rotationOffworkYesBtnRef : undefined}
              wizardAddChipRef={rotationTutorialStep !== null ? rotationAddChipRef : undefined}
              wizardFinishBtnRef={rotationTutorialStep !== null ? rotationFinishBtnRef : undefined}
              wizardAddModalLateBtnRef={rotationTutorialStep !== null ? rotationLateBtnRef : undefined}
              wizardAddModalRestBtnRef={rotationTutorialStep !== null ? rotationRestBtnRef : undefined}
              onWizardTutorialEvent={rotationTutorialStep !== null ? handleRotationWizardEvent : undefined}
            />
          )}
        </>
      )}

      {/* 알람 울림 모달 (포그라운드) — Android, 그리고 iOS AlarmKit이 울리는 중 앱을 열었을 때(1.6.6: 시스템 배너가 사라져 끌 곳이 없었다).
          1.6.6: 다른 모달이 열린 채 울리면 iOS가 이 카드를 무시했다 — useRingCardGate가 열린 모달을 닫고 띄우며, 안 뜨면 다시 띄운다(key). */}
      {(Platform.OS === 'android' || ringing?.source === 'alarmkit') && (
        <AlarmRinging
          key={ringCard.key}
          visible={ringCard.visible}
          onShow={ringCard.onShow}
          title={ringing?.title ?? ''}
          body={ringing?.body ?? ''}
          source={ringing?.source ?? 'expo'}
          tone={ringing?.tone}
          workDate={ringing?.workDate}
          onStop={stopRinging}
          onSnooze={snoozeRinging}
        />
      )}

      <BottomNav tab={tab} setTab={handleNavPress} bottomInset={insets.bottom} />

      {/* 새 버전 안내 — Modal이 아닌 덮개라 울림 화면(Modal)이 늘 위. 울리는 중엔 그리지도 않는다 */}
      {!ringing && appUpdate.visible && (
        <UpdatePrompt required={appUpdate.required} onUpdate={appUpdate.onUpdate} onLater={appUpdate.onLater} />
      )}
    </SafeAreaView>

    {tutorialStep !== null && (
      <CycleAlarmTutorial
        steps={cycleTutorialStepsKo}
        step={tutorialStep}
        rect={spotlightRect}
        onAdvance={handleTutorialAdvance}
        onSkip={exitTutorial}
      />
    )}
    {rotationTutorialStep !== null && (
      <CycleAlarmTutorial
        steps={rotationTutorialStepsKo}
        step={rotationTutorialStep}
        rect={rotationSpotlightRect}
        onAdvance={handleRotationAdvance}
        onSkip={exitRotationTutorial}
      />
    )}
    </>
  );
}

function makeStyles(C: Palette) {
  return StyleSheet.create({
    root:      { flex:1, backgroundColor:C.bg },
    loading:   { flex:1, alignItems:'center', justifyContent:'center', backgroundColor:C.bg },
    loadingT:  { fontSize:60 },
    header:    { paddingHorizontal:18, paddingTop:12, paddingBottom:14, backgroundColor:C.bg, borderBottomWidth:1, borderBottomColor:C.border },
    headerPad: { paddingTop:40 },
    headerTop: { flexDirection:'row', alignItems:'center', gap:14 },
    nextT:     { fontSize:15, fontWeight:'800', color:C.txt2, textAlign:'left' },
    addBtn:    { width:64, height:64, borderRadius:20, backgroundColor:C.accent2, alignItems:'center', justifyContent:'center', shadowColor:C.accent, shadowOffset:{width:0,height:4}, shadowOpacity:0.4, shadowRadius:10, elevation:6 },
    addBtnT:   { fontSize:32, color:'#fff', fontWeight:'900' },
    permRow:   { flexDirection:'row', gap:8, paddingHorizontal:18, paddingVertical:10, backgroundColor:C.bg, borderBottomWidth:1, borderBottomColor:C.border },
    permChip:  { flexDirection:'row', alignItems:'center', paddingHorizontal:12, paddingVertical:7, borderRadius:20, backgroundColor:C.bg3, borderWidth:1, borderColor:C.border2 },
    permChipT: { fontSize:12, fontWeight:'700', color:C.txt2 },
  });
}
