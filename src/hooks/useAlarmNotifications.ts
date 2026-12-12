import { useState, useEffect, useRef } from 'react';
import { Platform, AppState, NativeModules, DeviceEventEmitter } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Haptics from 'expo-haptics';
import { Alarm, notifSoundFor, IOS_REP_INTERVAL_SEC } from '../constants';
import { requestNotificationPermission, registerNotificationCategories, rescheduleAll, refreshRepsOnly, cancelExpoGroupReps, cancelRepSeries, dismissPresentedAlarm } from '../utils/notifications';
import { notificationPermissionGranted, openNotificationSettings } from '../utils/alarmScreenNative';
import { responseAction } from '../utils/alarmResponse';
import { repGroupKeysForStop, repCancelDueBy, stopRingIds } from '../utils/repGuard';
import { getAlarmDefaults } from './useAlarmDefaults';
import { getDayOverridesCache } from '../utils/dayOverrideStore';
import { todayStr, workDateOfFire } from '../utils';
import { loadLanguageSetting } from '../i18n';
import { getHolidayVersion } from '../constants/holidays';
// 문구가 리스너 콜백 안에 있어 훅(useT)이 아니라 순수 번역 함수를 쓴다. 지역 변수 t와 겹치지 않게 tr로 가져온다
import { t as tr } from '../i18n/translate';
import { syncIosWidget } from '../utils/iosWidgetNative';
import { requestAlarmKitIfNeeded, alarmKitEnv, listAlarmKitOrNull, stopAlarmKitAlerting, snoozeAlarmKitAlerting, onAlarmKitUpdated, consumeAlarmKitDeferred } from '../utils/notifications/alarmkit';
import { cancelSnooze, scheduleIosSnooze } from '../utils/notifications/snooze';
import { iosSnoozeId, iosSnoozeOrigin, iosSnoozeTargets, snoozeStillDue, alarmKitAlerting, alarmKitRingState, alarmKitActionIncomplete, alarmKitSettled, type PendingSnooze } from '../utils/snoozeCheck';

const { AlarmModule } = NativeModules;

// alarmId: Expo 경로면 알람 원본 id, 네이티브 경로면 합성 requestCode. baseAlarmId: 네이티브 경로에서
// 함께 오는 알람 원본 id(구버전 예약분은 없음) — '한 번' 알람 자동 비활성화 등 알람 목록 조회에 쓴다.
// workDate — 울림 카드에 보일 근무일(YYYY-MM-DD, 1.6.3). 네이티브가 예약 때 받은 값, Expo 갈래는 알람에서 거꾸로 계산, 없으면 울린 날
// source 'alarmkit'(1.6.6 iOS): AlarmKit이 울리는 중 앱이 앞에 옴 — akIds는 끌 AlarmKit 예약 UUID, alarmIds는 그 알람 id들
export type RingingState = { title: string; body: string; alarmId?: number; baseAlarmId?: number; groupKey?: string; source?: 'native' | 'expo' | 'alarmkit'; tone?: string; workDate?: string; akIds?: string[]; alarmIds?: number[] };

// AlarmModule.getCurrentRinging() 결과 → 울림 화면 상태(포그라운드 복구·알림 본문 탭 공용)
const nativeRingingState = (info: any): RingingState => ({
  title: info.title ?? tr('⏰ 알람'), body: info.body ?? '',
  alarmId: info.alarmId >= 0 ? info.alarmId : undefined,
  baseAlarmId: (info.baseAlarmId ?? -1) >= 0 ? info.baseAlarmId : undefined,
  source: 'native',
  workDate: info.workDate || undefined,
});

// 알림 권한/리스너/포그라운드 재스케줄/네이티브 울림 이벤트를 한곳에서 관리
// loaded: useAlarms의 로드 완료 여부 — 로드 전엔 alarms가 []라 포그라운드 재스케줄을 돌리면 안 된다.
// 처리한 알림 응답(식별자|버튼|시각) — 리스너와 시작 때 마지막 응답이 겹쳐도 한 번만
const handledResponses = new Set<string>();

export function useAlarmNotifications(alarms: Alarm[], updateAlarm: (id: number, patch: Partial<Alarm>) => Promise<void>, loaded = true) {
  const [notifGranted, setNotifGranted] = useState(false);
  const [overlayGranted, setOverlayGranted] = useState<boolean | null>(null);
  // 시작 때 권한 창(알림·AlarmKit 시스템 창, 표시 권한 확인)이 다 끝났는지 — 뒤이은 안내 창(useAlarmScreenAsk)이 겹치지 않게
  const [startupPermsDone, setStartupPermsDone] = useState(false);
  const [tick, setTick] = useState(0);
  const [ringing, setRinging] = useState<RingingState | null>(null);
  const appStateRef    = useRef(AppState.currentState);
  const alarmsRef      = useRef(alarms);
  const updateAlarmRef = useRef(updateAlarm);
  const loadedRef      = useRef(loaded);
  alarmsRef.current     = alarms;
  updateAlarmRef.current = updateAlarm;
  loadedRef.current      = loaded;
  // 알람 목록 로드를 기다린다(최대 ms) — 종료 상태에서 알림 액션으로 앱이 열릴 때 응답이 로드보다 먼저 온다.
  const waitAlarmsLoaded = async (ms = 10_000) => {
    const t0 = Date.now();
    while (!loadedRef.current && Date.now() - t0 < ms) await new Promise(res => setTimeout(res, 100));
    return loadedRef.current;
  };
  // 포그라운드 재스케줄 변경 감지 키(아래 AppState 효과 참고). 알람이 울리면 null로 리셋한다 —
  // Expo +1/+2분 rep 슬롯(grp_{h}_{m}_rep1/2)은 "다음 1회분"만 걸려 있어 울리면 소모되는데,
  // 식별자가 날짜와 무관해 날짜 키만으로는 다음 날 rep 재생성이 보장되지 않기 때문이다
  // (Android는 AlarmReceiver가 네이티브 rep를 따로 걸지만 iOS는 Expo rep만 있다).
  const lastRescheduleKeyRef = useRef<string | null>(null);
  // iOS 26+ AlarmKit 권한 결과로 방식이 바뀐 횟수 — 바뀌면 (로드가 끝난 뒤) 한 번 전체 재예약한다.
  const [alarmKitChanged, setAlarmKitChanged] = useState(0);

  // 네이티브 경로로 끈 알람의 후속 처리 — Expo +1/+2분 재알림 취소 + '한 번' 알람 자동 비활성화.
  // 인앱 팝업(stopRinging)과 네이티브 알림 버튼/커버 화면(alarmStopped 이벤트·consumeLastStopped)
  // 어느 경로로 꺼도 같은 뒷정리를 거치게 한곳에 모은다.
  // 네이티브로 울린 알람들의 Expo 보조 알림 묶음 키 — 본문(HH:MM)이 아니라 알람 목록에서 찾는다(12-09).
  // 본문은 하루 근무 변경 날 바꾼 시각이라 원래 시각 키(grp_{원래 시}_{원래 분})와 다를 수 있다. 앱이 막 열린 때(consumeLast*)는 목록 로드를 기다린다.
  // ids: 지금 울림 + 그 울림 동안 덮어쓰인 울림들(네이티브 baseAlarmIds, verify-fix WARN-A) — 같은 분 일반+로테이션에서 로테이션이 덮어써도
  // 일반 알람의 grp 보조를 지운다(repGroupKeysForStop).
  const ringGroupKeys = async (ids: number[]) => {
    if (!ids.length) return [];
    await waitAlarmsLoaded();
    return repGroupKeysForStop(alarmsRef.current, ids);
  };
  // 이번 회차 보조만 지운다(verify-fix WARN-B) — stoppedAt은 네이티브가 끈 시각(기록이 없으면 지금).
  // 시작 재예약 뒤에 돌아도 방금 건 다음 회차 보조는 남는다(repCancelDueBy).
  const cancelStopReps = async (ids: number[], stoppedAt?: number) => {
    const keys = await ringGroupKeys(ids);
    const due = repCancelDueBy(typeof stoppedAt === 'number' && stoppedAt > 0 ? stoppedAt : Date.now());
    for (const k of keys) await cancelExpoGroupReps(k, due);
    return keys;
  };
  const afterNativeStop = async (ids: number[], stoppedAt?: number) => {
    const keys = await cancelStopReps(ids, stoppedAt);
    // 끈 알람의 지난 알림이 알림 줄에 쌓이지 않게(1.6.2) — 같은 시각 묶음·이 알람들의 표시된 알림만 지운다
    if (keys.length) for (const k of keys) await dismissPresentedAlarm({ groupKey: k, alarmIds: ids });
    else await dismissPresentedAlarm({ groupKey: null, alarmIds: ids });
    // '한 번' 알람 자동 비활성화 — 덮어쓰인 울림도 함께 꺼진 것이다(끄기 한 번으로 둘 다 멈췄다)
    for (const id of ids) {
      const a = alarmsRef.current.find(x => x.id === id);
      if (a?.rm === 'once' && a.active) await updateAlarmRef.current(a.id, { active: false });
    }
  };

  useEffect(() => {
    (async () => {
      const ok = await requestNotificationPermission();
      setNotifGranted(ok);
      await loadLanguageSetting(); // 알림 버튼('알람 끄기')은 등록 시점 언어로 굳는다 — 저장된 언어 설정을 먼저 읽는다
      await registerNotificationCategories();
      // iOS 26+: AlarmKit 권한을 한 번 묻는다(알림 권한 창이 닫힌 뒤 — 두 시스템 창이 겹치지 않게).
      // 허용하면 소리 알람이 AlarmKit으로 옮겨 가도록 재예약, 거부하면 지금 방식 그대로.
      if (await requestAlarmKitIfNeeded()) setAlarmKitChanged(n => n + 1);

      // 알림 권한 다이얼로그가 완전히 닫힌 뒤에 오버레이 권한 체크를 시작 —
      // 두 팝업(OS 다이얼로그 + 커스텀 Alert)이 동시에 뜨면 일부 기기(One UI 등)에서
      // 뒤에 뜬 팝업이 터치를 못 받거나 아예 안 보이는 문제가 있었음
      if (Platform.OS === 'android' && AlarmModule?.canDrawOverlays) {
        setOverlayGranted(await AlarmModule.canDrawOverlays());
      }
      setStartupPermsDone(true);
    })().catch(() => setStartupPermsDone(true));
  }, []);

  // AlarmKit 방식이 바뀌었으면 재예약 — 로드 전이면 loaded가 true가 될 때 돈다(useAlarms의 첫 재예약이
  // 권한 응답보다 먼저 끝나 예전 방식으로 걸렸을 수 있으므로).
  useEffect(() => {
    if (!alarmKitChanged || !loaded) return;
    lastRescheduleKeyRef.current = null;
    rescheduleAll(alarmsRef.current, getDayOverridesCache());
  }, [alarmKitChanged, loaded]);

  // "다른 앱 위에 표시" 권한 — 꺼져 있으면 OneUI 등에서 알람 끄기 팝업이 몇 초 후 강제로 닫힘
  useEffect(() => {
    if (Platform.OS !== 'android' || !AlarmModule?.canDrawOverlays) return;
    const check = async () => setOverlayGranted(await AlarmModule.canDrawOverlays());
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') { check(); notificationPermissionGranted().then(setNotifGranted).catch(() => {}); }
    });
    return () => sub.remove();
  }, []);

  // 1분마다 "다음 알람" 텍스트 갱신
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);

  // 앱이 포그라운드로 돌아오면 전체 재스케줄링 (지나간 슬롯 보충)
  //
  // 두 가지 가드:
  //  1) loaded 전엔 건너뛴다 — 스플래시~로드 사이에 다른 앱으로 갔다 오면 alarmsRef가 []라
  //     rescheduleAll([])이 전체 취소 + syncActiveNativeAlarms([])로 네이티브 원장을 통째로 비웠다.
  //  2) 알람·override·날짜가 마지막 재스케줄 때와 같으면 건너뛴다 — 재스케줄은 알람 N개 기준
  //     Expo 예약 최대 14N회(직렬 await, 수 초)라 복귀마다 무조건 돌릴 일이 아니다. 14일 창은
  //     날짜가 바뀔 때만 밀리므로 날짜를 키에 넣으면 "지나간 슬롯 보충"은 그대로 보장된다.
  //     (useAlarms의 변경 경로는 이 키를 갱신하지 않아 변경 뒤 첫 복귀엔 한 번 더 돈다 — 무해)
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (next) => {
      if (appStateRef.current.match(/inactive|background/) && next === 'active' && loadedRef.current) {
        // iOS 위젯은 넘겨 준 기간까지만 그린다 — 앱에 들어올 때마다 기간을 민다(내용이 같으면 네이티브가 아무것도 안 한다).
        if (Platform.OS === 'ios') syncIosWidget(alarmsRef.current, getDayOverridesCache());
        // 공휴일 버전도 키에 넣는다 — API로 임시공휴일이 새로 들어온 날 그 공휴일 스킵이 다음 복귀 때 예약에 반영되게.
        // AlarmKit 권한 상태도 키에 넣는다 — 설정 앱에서 켜고/끄고 돌아오면 방식이 바뀌어야 한다.
        const key = `${todayStr()}|${getHolidayVersion()}|${alarmKitEnv().auth}|${JSON.stringify(alarmsRef.current)}|${JSON.stringify(getDayOverridesCache())}`;
        if (key !== lastRescheduleKeyRef.current) {
          lastRescheduleKeyRef.current = key;
          await rescheduleAll(alarmsRef.current, getDayOverridesCache());
          // 1.6.6(12-09): 울리는 중·다시 울림 대기라 건너뛴 AlarmKit 예약이 있었다 — 울림이 끝난 뒤 다음 복귀 때 한 번 더 돌아 바뀐 설정을 반영
          if (consumeAlarmKitDeferred()) lastRescheduleKeyRef.current = null;
        }
        setTick(n => n + 1);
      }
      appStateRef.current = next;
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const s1 = Notifications.addNotificationReceivedListener(async n => {
      lastRescheduleKeyRef.current = null; // 울림 → 다음 포그라운드 복귀 때 rep 재생성 보장
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      if (Platform.OS === 'android') {
        const { title, body } = n.request.content;
        const d = n.request.content.data as any;
        // 네이티브 AlarmService가 이미 같은 알람을 처리 중이면 expo 쪽 중복 알림으로
        // ringing 상태를 덮어쓰지 않음 (alarmId/source가 깨져 끄기 팝업이 즉시 닫히는 문제 방지)
        setRinging(prev => {
          if (prev?.source === 'native') return prev;
          const a = d?.alarmId != null ? alarmsRef.current.find(x => x.id === d.alarmId) : undefined;
          return {
            title: title ?? tr('⏰ 알람'), body: body ?? '',
            alarmId: d?.alarmId, groupKey: d?.groupKey, tone: d?.tone,
            workDate: a ? workDateOfFire(a, new Date(), getDayOverridesCache()) : undefined,
          };
        });
      }
      const isRepeat = n.request.content.data?.isRepeat as boolean | undefined;
      const isLast   = n.request.content.data?.isLast as boolean | undefined;
      const rm       = n.request.content.data?.rm as string | undefined;
      const firedId  = n.request.content.data?.alarmId as number | undefined;

      // '한 번' 알람의 마지막 보조 알림까지 울렸으면 자동 비활성화 (묶음 길이가 플랫폼·알람마다 달라 isLast로 판정)
      if (isRepeat && isLast && rm === 'once' && firedId != null) {
        await updateAlarmRef.current(firedId, { active: false });
      }
      setTick(t => t + 1);
    });
    const onResponse = async (r: Notifications.NotificationResponse) => {
      const data     = r.notification.request.content.data as any;
      const alarmId  = data?.alarmId  as number | undefined;
      const alarmIds = data?.alarmIds as number[] | undefined;
      const groupKey = data?.groupKey as string | undefined;
      const rm       = data?.rm       as string | undefined;

      // 본문 탭인지 액션(알람 끄기·5분 후·닫기)인지 먼저 가른다(1.6.2) — 판정은 src/utils/alarmResponse.ts responseAction 한 곳.
      // Android: 네이티브가 울리는 중에 본문을 누르면 끄지 않고 울림 화면을 연다(알림을 누르면 앱이 열리고, 이 상태로 끄기 모달이 뜬다).
      //   예전엔 본문 탭도 아래 끄기 뒷정리를 그대로 타서, 울림 화면 대신 알람이 그냥 꺼졌다(11-25 32·노트에서 확인).
      // iOS: 앱 안 울림 화면이 없어 본문 탭이 곧 끄기다(안 끄면 30초 간격 보조 알림이 계속 울린다) — 예전 그대로.
      const nativeInfo = Platform.OS === 'android' && r.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER && AlarmModule?.getCurrentRinging
        ? await AlarmModule.getCurrentRinging().catch(() => null) : null;
      const action = responseAction(Platform.OS, r.actionIdentifier, !!nativeInfo, Notifications.DEFAULT_ACTION_IDENTIFIER);
      if (action === 'openRinging') {
        setRinging(nativeRingingState(nativeInfo));
        return;
      }

      // 그룹 또는 개별 보조 알림 전부 취소 (Expo 쪽) — 워치/잠금화면의 "알람 끄기"·닫기가 여기로 온다
      // iOS 스누즈 알림(1.6.4)이면 그 스누즈의 남은 알림·기록부터 지운다(취소 단일 진입점). 또 미루면 아래에서 새로 건다.
      if (data?.snoozeId) await cancelSnooze(data.snoozeId);
      else if (groupKey) await cancelRepSeries(`grp_${groupKey}`);
      else if (alarmId != null) await cancelRepSeries(`alarm_${alarmId}`);

      // 네이티브 쪽 rep도 같이 취소 — Expo 알림의 액션 버튼으로 껐을 때 네이티브
      // AlarmManager가 발화 시점에 독립적으로 걸어둔 +1/+2분 예약이 안 지워지면
      // 잠시 후 다시 울리는 문제가 있었음 (cancelReps는 PendingIntent.FLAG_NO_CREATE라
      // 해당 없는 id를 넘겨도 안전)
      if (AlarmModule) {
        for (const id of alarmIds ?? (alarmId != null ? [alarmId] : [])) {
          AlarmModule.stopAlarm(id);
        }
      }

      // 이 알람의 표시된 알림도 지운다(1.6.2) — 액션 버튼은 Android에서 알림을 자동으로 안 지운다
      await dismissPresentedAlarm({ groupKey, alarmIds: alarmIds ?? (alarmId != null ? [alarmId] : []) });

      if (action === 'snooze' && Platform.OS === 'ios') {
        // 앱이 완전히 종료된 채 [5분 후 다시]를 누르면 응답이 알람 목록 로드보다 먼저 온다(미니 실기기 2회 재현, 11-26).
        // 그대로 판정하면 목록이 비어 스누즈를 안 건다 → 로드를 기다리고, 끝내 못 읽으면 판정 없이 걸어 둔다(재예약 끝 reconcileSnooze가 판정).
        const ready = await waitAlarmsLoaded();
        // iOS [5분 후 다시](1.6.4) — 원래 알람의 {알람 id, 근무일, 울린 시각}을 기록하고 5분 뒤 Expo 알림 + 보조 알림 묶음을 건다.
        // 스누즈를 또 미루면 처음 기록(snoozeTargets)을 그대로 넘긴다. 바뀐 일정에서 더는 안 울릴 알람(알림 센터에 남은 지난 알림 등)은 뺀다.
        const ov = getDayOverridesCache();
        const sid = iosSnoozeId(data);
        const carried: PendingSnooze[] | null = Array.isArray(data?.snoozeTargets) && data.snoozeTargets.length ? data.snoozeTargets : null;
        const fireAt = iosSnoozeOrigin(r.notification.date || Date.now(), data?.repIndex, IOS_REP_INTERVAL_SEC);
        const ids = alarmIds ?? (alarmId != null ? [alarmId] : []);
        const targets = ready
          ? (carried ?? iosSnoozeTargets(alarmsRef.current, ids, fireAt, ov))
              .filter(tg => snoozeStillDue(alarmsRef.current.find(a => a.id === tg.baseAlarmId), tg, ov))
          : (carried ?? ids.map(id => ({ baseAlarmId: id, workDate: '', fireAt })));
        const owners = targets.map(tg => alarmsRef.current.find(a => a.id === tg.baseAlarmId)).filter(Boolean) as Alarm[];
        if (sid && targets.length) {
          await scheduleIosSnooze({
            id: sid,
            title: r.notification.request.content.title ?? tr('⏰ 알람'),
            body: r.notification.request.content.body ?? '',
            // 소리·진동은 원래 알람 값 그대로 — 진동만이면 false(notifSound가 무음 파일을 붙여 진동만 난다)
            soundOn: typeof data?.snd === 'boolean' ? data.snd : owners.some(a => a.snd === 'default'),
            tone: data?.tone, rm: rm ?? owners[0]?.rm, targets,
          });
        }
      } else if (action === 'snooze') {
        // Android — 알림·워치에 스누즈 버튼이 없어(SNOOZE_ENABLED=false) 평소엔 오지 않는다. 켜면 예전 Expo 스누즈.
        Notifications.scheduleNotificationAsync({
          content: { title: tr('⏰ 스누즈'), body: r.notification.request.content.body ?? undefined, sound: notifSoundFor(Platform.OS, true, data?.tone, __DEV__), categoryIdentifier: 'alarm', data: { tone: data?.tone } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(Date.now()+5*60*1000) },
        });
      } else {
        // 끄기 또는 탭 — '한 번' 알람이면 자동 비활성화
        // 앱이 종료된 채 누른 응답은 시작 때 알람 로드 전에 온다 — 로드 전 updateAlarm은 빈 목록([])을 저장하고
        // rescheduleAll([])로 예약을 전부 지운다(1.6.4 verify-fix). 로드를 기다리고, 끝내 못 읽으면 건너뛴다.
        if (rm === 'once' && alarmId != null) {
          if (await waitAlarmsLoaded()) await updateAlarmRef.current(alarmId, { active: false });
        }
      }
      // iOS: 응답 처리로 앱이 (백그라운드로라도) 깨어난 지금 보조 알림만 다시 걸어 다음 알람이 긴 묶음을
      // 받게 한다. 앱을 열지 않고 잠금화면/워치에서만 끄는 사용자는 이게 없으면 다음 알람이 짧은 묶음만
      // 받는다. 전체 재예약(rescheduleAll)은 쓰지 않는다 — 백그라운드 실행 시간이 수 초뿐이라 중간에
      // 멈추면 메인 예약이 빈 채 남을 수 있다(refreshRepsOnly 주석 참고). 다음 포그라운드 복귀 때
      // 키를 비워 전체 재예약이 한 번 돌게 한다. 로드 전(alarms가 [])이면 건너뛴다.
      if (Platform.OS === 'ios' && loadedRef.current) {
        lastRescheduleKeyRef.current = null;
        await refreshRepsOnly(alarmsRef.current, getDayOverridesCache());
      }
    };
    // 같은 응답을 두 번 처리하지 않는다 — 리스너와 아래 "마지막 응답"이 같은 것을 함께 줄 수 있다.
    const handleResponseOnce = (r: Notifications.NotificationResponse) => {
      const key = `${r.notification.request.identifier}|${r.actionIdentifier}|${r.notification.date}`;
      if (handledResponses.has(key)) return;
      handledResponses.add(key);
      void onResponse(r);
    };
    const s2 = Notifications.addNotificationResponseReceivedListener(handleResponseOnce);
    // 앱이 완전히 종료된 채 알림 버튼([알람 끄기]·[5분 후 다시])을 누르면 그 응답은 리스너 등록 전에 와서 놓친다
    // (미니 실기기 11-26: [5분 후 다시]가 아무것도 안 걸림, [알람 끄기]도 시작 재예약이 우연히 보조 알림을 지운 것뿐).
    // 시작 때 마지막 응답을 받아 같은 처리기로 한 번 처리하고 비운다(다음 시작 때 또 처리하지 않게).
    Notifications.getLastNotificationResponseAsync()
      .then(r => { if (r) { handleResponseOnce(r); Notifications.clearLastNotificationResponseAsync().catch(() => {}); } })
      .catch(() => {});
    return () => { s1.remove(); s2.remove(); };
  }, []);

  // 네이티브 AlarmService 알람 울림 이벤트 (포그라운드 인앱 끄기/스누즈 UI)
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = DeviceEventEmitter.addListener('alarmRinging', (e: { title: string; body: string; alarmId: number; baseAlarmId?: number; workDate?: string }) => {
      lastRescheduleKeyRef.current = null; // 울림 → 다음 포그라운드 복귀 때 rep 재생성 보장
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setRinging({
        title: e.title ?? tr('⏰ 알람'), body: e.body ?? '',
        alarmId: e.alarmId >= 0 ? e.alarmId : undefined,
        baseAlarmId: (e.baseAlarmId ?? -1) >= 0 ? e.baseAlarmId : undefined,
        source: 'native',
        workDate: e.workDate || undefined,
      });
    });
    // 네이티브 알림의 "끄기" 버튼(워치 포함)·커버 화면으로 끈 경우 — JS 팝업을 거치지 않아
    // Expo rep 취소가 빠졌던 경로. AlarmService.notifyStopped가 보내준다.
    const stopped = DeviceEventEmitter.addListener('alarmStopped', async (e: { body?: string; baseAlarmId?: number; baseAlarmIds?: number[] }) => {
      lastRescheduleKeyRef.current = null;
      setRinging(prev => (prev?.source === 'native' ? null : prev));
      await afterNativeStop(stopRingIds(e));
    });
    // "5분 후 다시"(1.6.3) — 커버 화면처럼 JS를 거치지 않은 스누즈도 Expo +1/+2분 보조 알림을 지우고 울림 모달을 닫는다.
    // 끄기 뒷정리(afterNativeStop)와 달리 '한 번' 알람을 끄지 않는다 — 끄면 스누즈 재알림이 비활성 게이트에 막힌다.
    const snoozed = DeviceEventEmitter.addListener('alarmSnoozed', async (e: { body?: string; baseAlarmId?: number; baseAlarmIds?: number[] }) => {
      lastRescheduleKeyRef.current = null;
      setRinging(prev => (prev?.source === 'native' ? null : prev));
      await cancelStopReps(stopRingIds(e));
    });
    return () => { sub.remove(); stopped.remove(); snoozed.remove(); };
  }, []);

  // 앱 시작/포그라운드 복귀 시 AlarmService가 여전히 울리는 중이면 끄기 팝업 복구
  // (전체화면 인텐트로 인한 화면 재구성 등으로 ringing state가 사라져도 소리/진동은 계속되는 문제 보완)
  useEffect(() => {
    if (Platform.OS !== 'android' || !AlarmModule?.getCurrentRinging) return;
    const restore = async () => {
      const info = await AlarmModule.getCurrentRinging();
      if (info) {
        setRinging(nativeRingingState(info));
      } else {
        // 폴더블 커버 화면 등 앱 UI 바깥에서 이미 알람이 꺼진 경우, JS 쪽 끄기 팝업도 같이 닫음
        setRinging(prev => (prev?.source === 'native' ? null : prev));
        // 앱이 죽어 있어 alarmStopped 이벤트를 못 받았을 수 있다 — 네이티브가 남긴 "마지막 끈 알람"
        // 기록을 읽어(한 번 읽으면 지워짐) 같은 뒷정리를 한다.
        if (AlarmModule?.consumeLastStopped) {
          const last = await AlarmModule.consumeLastStopped();
          // 끈 시각(last.at)으로 이번 회차만 — 이 처리는 시작 재예약 뒤에 돌 수 있다(WARN-B)
          if (last) await afterNativeStop(stopRingIds(last), last.at);
        }
        // 커버 화면 "5분 후 다시"도 앱이 죽어 있으면 alarmSnoozed를 못 받는다 — 마지막 스누즈 기록으로 Expo +1/+2분 보조 알림을 지운다(1.6.3)
        if (AlarmModule?.consumeLastSnoozed) {
          const lastSnz = await AlarmModule.consumeLastSnoozed();
          if (lastSnz) await cancelStopReps(stopRingIds(lastSnz), lastSnz.at);
        }
      }
    };
    restore();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') restore();
    });
    return () => sub.remove();
  }, []);

  // 1.6.6(12-09) iOS AlarmKit — 울리는 중 앱을 열면 시스템 알람 배너가 사라지고(홈으로 나가도 안 돌아옴) 앱 안에 끌 곳이 없었다(알람-맨앞.md).
  // 앱이 앞에 올 때(시작·복귀)와 앞에 있는 동안 AlarmKit 상태가 바뀔 때(울림 시작·끝) 목록을 읽어, 울리는 중(alerting)이면
  // 기존 울림 화면(AlarmRinging — Android와 같은 카드)을 띄운다. 밖(잠금 화면·워치·다이내믹 아일랜드)에서 끄면 화면도 닫는다.
  // 방금 끈·미룬 예약은 잠깐(AK_HANDLED_MS) 다시 띄우지 않는다 — 버튼을 누른 순간 이미 읽고 있던 목록이 화면을 되살리지 않게.
  const akHandledRef = useRef<{ ids: Set<string>; at: number }>({ ids: new Set(), at: 0 });
  // W-a(12-09 검사반): [끄기]·[5분 후 다시]가 실패했을 때 버튼 쪽에서 목록을 한 번 다시 읽는 통로(아래 effect의 check)
  const akRecheckRef = useRef<() => Promise<void>>(async () => {});
  // W-b: 이벤트에서 미룬 재예약을 돌리는 중인지 — 재예약이 다시 AlarmKit 이벤트를 내므로 겹쳐 들어오지 않게
  const akDeferredBusyRef = useRef(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const AK_HANDLED_MS = 3000;
    // W-b(12-09 검사반): 앱이 켜진 채 잠금 화면·워치에서 끄면 다음 포그라운드 복귀가 없어 미룬 재예약(울리는 동안 건너뛴 요일 예약의
    // 바뀐 설정)이 늦어졌다. AlarmKit 이벤트로 울림·다시 울림 대기가 모두 끝난 것을 보면 그때 한 번 돌린다.
    // 루프 막기: 미룬 표시(deferred)를 재예약보다 먼저 지우고(재예약이 낸 이벤트는 표시가 없어 그냥 지나간다), 도는 중엔 다시 들어오지 않는다.
    // 겹쳐 도는 다른 재예약과는 rescheduleAll 안의 세대 번호(isStaleGen)가 마지막 호출만 남긴다.
    const runDeferredReschedule = async (entries: Parameters<typeof alarmKitSettled>[0]) => {
      if (akDeferredBusyRef.current || !loadedRef.current) return;
      if (!alarmKitSettled(entries)) return; // 아직 울리는 중·다시 울림 대기 — 표시는 남겨 둔다
      if (!consumeAlarmKitDeferred()) return;
      akDeferredBusyRef.current = true;
      try {
        lastRescheduleKeyRef.current = null;
        await rescheduleAll(alarmsRef.current, getDayOverridesCache());
      } finally {
        akDeferredBusyRef.current = false;
      }
    };
    const check = async (fromEvent = false) => {
      if (AppState.currentState === 'background') return; // 뒤에 있으면 다음 복귀 때 본다(시작 직후 'unknown'은 본다)
      await waitAlarmsLoaded();
      const entries = await listAlarmKitOrNull();
      if (entries === null) return; // 못 읽었으면 지금 화면 그대로
      if (fromEvent) await runDeferredReschedule(entries);
      const h = akHandledRef.current;
      const recent = Date.now() - h.at < AK_HANDLED_MS;
      const alerting = alarmKitAlerting(entries).filter(e => !(recent && h.ids.has(e.id as string)));
      const st = alarmKitRingState(alarmsRef.current, alerting, getDayOverridesCache(), Date.now());
      if (st) {
        lastRescheduleKeyRef.current = null; // 울림 → 끝난 뒤 복귀 때 재예약 한 번 더
        setRinging(prev => (prev && prev.source !== 'alarmkit') ? prev
          : { title: st.title, body: '', source: 'alarmkit', akIds: st.ids, alarmIds: st.alarmIds, workDate: st.workDate });
      } else {
        setRinging(prev => (prev?.source === 'alarmkit' ? null : prev));
      }
    };
    akRecheckRef.current = () => check();
    check().catch(() => {}); // W-c: 첫 확인도 오류를 삼킨다(처리 안 된 Promise 거절 방지)
    const off = onAlarmKitUpdated(() => { check(true).catch(() => {}); });
    const sub = AppState.addEventListener('change', n => { if (n === 'active') check().catch(() => {}); });
    return () => { off(); sub.remove(); akRecheckRef.current = async () => {}; };
  }, []);

  // W-a: 버튼이 요청한 것보다 적게 처리됐으면(실패·일부 실패) 방금 누른 예약을 가리지 않고 목록을 바로 다시 읽어 아직 울리면 카드를 다시 띄운다.
  // 한 번만 읽는다(자동으로 다시 끄기를 시도하지 않는다) — 무한 반복 없음. 다시 뜬 카드는 사용자가 다시 누른다.
  const recheckIfIncomplete = async (requested: number, done: number) => {
    if (!alarmKitActionIncomplete(requested, done)) return;
    akHandledRef.current = { ids: new Set(), at: 0 };
    await akRecheckRef.current().catch(() => {});
  };

  // 12-10 사용자 결정 "이번 판에 고침": 끄기·미루기가 AlarmKit에서 일부라도 실패하면 바로 안전망('한 번' 꺼짐·재예약, 카드 다시 확인)으로
  // 떨어지지 말고 잠깐 뒤 한 번만 더 시도한다(무한 반복 없음). 두 번째 호출의 개수는 믿지 않는다(이미 멈춘 예약이 다시 성공으로 셀 수 있음 —
  // verify-fix WARN-3) — 다시 시도했으면 첫 결과(미완료)를 돌려줘 recheckIfIncomplete가 실제 목록을 읽어 아직 울리면 카드를 다시 띄우게 한다.
  const actWithRetry = async (fn: (ids: string[]) => Promise<number>, ids: string[]) => {
    const first = await fn(ids);
    if (!alarmKitActionIncomplete(ids.length, first)) return first;
    await new Promise(res => setTimeout(res, 400));
    await fn(ids).catch(() => 0);
    return first;
  };

  // AlarmKit 울림 화면 [끄기] — 울리는 것 전부 멈춘다(겹쳐 울린 한 번+요일도 한 번에). 요일 반복은 시스템이 다음 회차로 넘기고,
  // '한 번' 알람은 여기서 바로 끈다(398800d와 같은 결과 — 시작·복귀 때 firedOnceAlarmIds도 같은 판정). 보조 알림(Expo)은 AlarmKit 알람에 없다.
  // 끈 뒤 재예약 한 번 — 울리는 동안 건너뛴 요일 예약의 바뀐 설정을 반영(isAlarmKitBusy 주석).
  const stopAlarmKitRing = async (r: RingingState) => {
    const ids = r.akIds ?? [];
    akHandledRef.current = { ids: new Set(ids), at: Date.now() };
    setRinging(null);
    const done = await actWithRetry(stopAlarmKitAlerting, ids);
    await recheckIfIncomplete(ids.length, done);
    lastRescheduleKeyRef.current = null;
    consumeAlarmKitDeferred(); // 여기서 바로 재예약하므로 이벤트 쪽(W-b)이 한 번 더 돌지 않게
    const onces = alarmsRef.current.filter(a => (r.alarmIds ?? []).includes(a.id) && a.rm === 'once' && a.active);
    if (onces.length) for (const a of onces) await updateAlarmRef.current(a.id, { active: false }); // updateAlarm이 재예약한다
    else if (loadedRef.current) await rescheduleAll(alarmsRef.current, getDayOverridesCache());
  };
  // AlarmKit 울림 화면 [5분 후 다시] — 시스템 카운트다운(예약 때 준 SNOOZE_MIN분) 뒤 다시 울린다. '한 번' 알람은 끄지 않는다(다시 울려야 한다).
  const snoozeAlarmKitRing = async (r: RingingState) => {
    const ids = r.akIds ?? [];
    akHandledRef.current = { ids: new Set(ids), at: Date.now() };
    setRinging(null);
    const done = await actWithRetry(snoozeAlarmKitAlerting, ids);
    await recheckIfIncomplete(ids.length, done);
    lastRescheduleKeyRef.current = null;
  };

  const requestPermission = async () => {
    const ok = await requestNotificationPermission();
    setNotifGranted(ok);
    // 1.6.2: 이미 거부돼 시스템 창이 다시 안 뜨면 알림 설정 화면을 연다(돌아오면 아래 포그라운드 확인이 칩을 지운다)
    if (!ok) openNotificationSettings();
  };

  const requestOverlayPermission = () => {
    AlarmModule?.requestOverlayPermission?.();
  };

  const stopRinging = async () => {
    if (ringing?.source === 'alarmkit') return stopAlarmKitRing(ringing);
    if (AlarmModule) AlarmModule.stopAlarm(ringing?.alarmId ?? -1);
    // expo-notifications rep 슬롯 취소
    if (ringing?.source === 'native') {
      // stopAlarm → ACTION_STOP → notifyStopped가 alarmStopped도 보내지만, 여기서 바로 처리해도
      // 취소는 멱등이고 '한 번' 비활성화는 active 검사로 한 번만 적용된다.
      await afterNativeStop(stopRingIds({ baseAlarmId: ringing.baseAlarmId }));
    } else if (ringing?.groupKey) {
      await cancelRepSeries(`grp_${ringing.groupKey}`);
    } else if (ringing?.alarmId != null) {
      await cancelRepSeries(`alarm_${ringing.alarmId}`);
    }
    // 끈 알람의 표시된 알림 지우기(1.6.2) — 네이티브 갈래는 afterNativeStop이 이미 했다(멱등)
    if (ringing && ringing.source !== 'native') {
      await dismissPresentedAlarm({ groupKey: ringing.groupKey, alarmIds: ringing.alarmId != null ? [ringing.alarmId] : [] });
    }
    setRinging(null);
  };

  const snoozeRinging = async () => {
    if (ringing?.source === 'alarmkit') return snoozeAlarmKitRing(ringing);
    if (ringing?.source === 'native') {
      if (AlarmModule) AlarmModule.snoozeAlarm(ringing.alarmId ?? -1, ringing.title, ringing.body, getAlarmDefaults().volume);
      await cancelStopReps(stopRingIds({ baseAlarmId: ringing.baseAlarmId }));
      setRinging(null);
      return;
    }
    if (AlarmModule) AlarmModule.stopAlarm(ringing?.alarmId ?? -1);
    if (ringing?.groupKey) {
      await cancelRepSeries(`grp_${ringing.groupKey}`);
    } else if (ringing?.alarmId != null) {
      await cancelRepSeries(`alarm_${ringing.alarmId}`);
    }
    if (ringing)
      Notifications.scheduleNotificationAsync({
        content: { title: tr('⏰ 스누즈'), body: ringing.body, sound: notifSoundFor(Platform.OS, true, ringing.tone) as string, data: { tone: ringing.tone } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(Date.now() + 5 * 60 * 1000) },
      });
    setRinging(null);
  };

  return { notifGranted, requestPermission, overlayGranted, requestOverlayPermission, tick, ringing, stopRinging, snoozeRinging, startupPermsDone };
}
