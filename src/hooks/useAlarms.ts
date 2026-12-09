import { useState, useEffect, useCallback, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alarm, WorkSegment, SoundMode, VibMode, ALARMS_STORAGE_KEY } from '../constants';
import { todayStr, pruneSkips } from '../utils';
import { rescheduleAll } from '../utils/notifications';
import { getPendingSnoozes, IOS_SNOOZE_RING_MS } from '../utils/notifications/snooze';
import { listAlarmKitOrNull, alarmKitEnv } from '../utils/notifications/alarmkit';
import { alarmKitEnabled } from '../utils/alarmkitRoute';
import { keepOnceForSnooze, firedOnceAlarmIds } from '../utils/snoozeCheck';
import { syncWidget } from '../utils/widgetSync';
import { reconcileWorkPattern } from '../utils/workPattern';
import { getDayOverridesCache, loadDayOverrides } from '../utils/dayOverrideStore';
import { loadLanguageSetting } from '../i18n';

const KEY = ALARMS_STORAGE_KEY;
// 처음 설치 시에는 알람 없이 시작 — 첫 알람은 "따라하기" 튜토리얼에서 직접 만들도록 유도
const DEFAULT: Alarm[] = [];

// daily/weekdays/weekends → wdcustom 마이그레이션 + 지난 "이날만 끄기" 날짜 정리
function migrateAlarm(a: Alarm): Alarm {
  if (a.skips?.length) {
    // 어제까지는 남긴다 — 자정 넘는 근무의 퇴근은 근무일 다음 날 울리기 때문(pruneSkips 주석).
    const kept = pruneSkips(a.skips, todayStr());
    if ((kept?.length ?? 0) !== a.skips.length) a = { ...a, skips: kept };
  }
  if (a.rm === 'daily')    return { ...a, rm: 'wdcustom', days: [0,1,2,3,4,5,6] };
  if (a.rm === 'weekdays') return { ...a, rm: 'wdcustom', days: [0,1,2,3,4] };
  if (a.rm === 'weekends') return { ...a, rm: 'wdcustom', days: [5,6] };
  return a;
}

export function useAlarms() {
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [nextId, setNextId] = useState(100);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      let loaded: Alarm[] = DEFAULT;
      let loadedNextId = 100;
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) { const d = JSON.parse(raw); loaded = (d.alarms ?? DEFAULT).map(migrateAlarm); loadedNextId = d.nextId ?? 100; }
      } catch {}
      setNextId(loadedNextId);
      // 만료된 '한 번' 알람 자동 비활성화 — 단, 자정 직전에 "5분 후 다시"를 눌러 스누즈 대기 중인 알람은 남긴다
      // (끄면 스누즈가 비활성 게이트·rescheduleAll 스누즈 판정에 막혀 사라진다). 스누즈가 울리고 끄면 afterNativeStop이 끈다.
      const today = todayStr();
      // Android 네이티브 기록 하나, iOS는 Expo 스누즈 기록 + AlarmKit 다시 울림 대기(1.6.4)
      const snooze = await getPendingSnoozes();
      // iOS(1.6.6): 오늘 울리고 끝난 '한 번' 알람도 끈다 — AlarmKit은 시스템이 끄므로 앱이 모른다(firedOnceAlarmIds 주석).
      const firedToday = Platform.OS === 'ios'
        ? firedOnceAlarmIds(loaded, { now: Date.now(), viaAlarmKit: alarmKitEnabled(alarmKitEnv()), entries: await listAlarmKitOrNull(), snoozes: snooze, expoRingMs: IOS_SNOOZE_RING_MS })
        : [];
      const migrated = loaded.map(a => (a.rm === 'once' && a.active && ((a.sd < today && !keepOnceForSnooze(a, snooze)) || firedToday.includes(a.id))) ? { ...a, active: false } : a);
      if (migrated.some((a, i) => a.active !== loaded[i].active)) {
        loaded = migrated;
        // ⚠️ nextId는 반드시 디스크에서 읽은 값을 그대로 다시 쓴다 — 예전엔 여기서 상수 100을 저장해,
        // 이 세션에서 알람을 추가하지 않으면 다음 콜드 스타트에 새 알람이 기존 알람과 같은 id를 받았다.
        await AsyncStorage.setItem(KEY, JSON.stringify({ alarms: loaded, nextId: loadedNextId }));
      }
      setAlarms(loaded);
      // 하루 근무 변경(dayOverride) 캐시를 먼저 채워야 아래 syncWidget/rescheduleAll이
      // 연차·대근 같은 override를 앱 시작 시점부터 반영한다. useDayOverrides 훅도 자기 마운트
      // 시 같은 키를 다시 로드하지만, AsyncStorage 읽기는 멱등이라 순서와 무관하게 안전하다.
      await loadDayOverrides();
      // 저장된 언어 설정도 먼저 — 알림 제목·본문과 위젯 문구는 예약 시점의 언어로 굳는다.
      await loadLanguageSetting();
      // syncWidget이 먼저 — 여기서 저장하는 activeAlarmIds가 네이티브 차단 게이트의 기준이라,
      // 예약보다 나중에 쓰면 그 사이에 발화한 알람이 게이트 판정을 못 받는다
      // (다른 경로도 save() → rescheduleAll 순서라 여기만 반대였다).
      syncWidget(loaded, getDayOverridesCache());
      // 앱 시작 시 전체 재스케줄링 — 사운드 설정 변경 등 즉시 반영
      await rescheduleAll(loaded, getDayOverridesCache());
      setLoaded(true);
    })();
  }, []);

  const save = useCallback(async (a: Alarm[], nid: number) => {
    await AsyncStorage.setItem(KEY, JSON.stringify({ alarms: a, nextId: nid }));
    syncWidget(a, getDayOverridesCache());
  }, []);

  // ── 1.6.6 iOS: 포그라운드로 돌아올 때 울리고 끝난 '한 번' 알람을 끈다 ─────────────────────
  // 앱이 백그라운드에 살아 있으면 위 시작 판정이 다시 돌지 않는다. 판정은 firedOnceAlarmIds 하나(울리는 중·다시 울림 대기·스누즈면 그대로),
  // 끄기는 한 번의 save + rescheduleAll(예약 취소는 그 안의 단일 진입점). Android는 afterNativeStop이 이미 끈다 — 손대지 않는다.
  const alarmsRef = useRef(alarms); alarmsRef.current = alarms;
  const nextIdRef = useRef(nextId); nextIdRef.current = nextId;
  const loadedRef = useRef(loaded); loadedRef.current = loaded;
  const retireFiredOnceIos = useCallback(async () => {
    if (Platform.OS !== 'ios' || !loadedRef.current) return;
    if (!alarmsRef.current.some(a => a.rm === 'once' && a.active)) return;
    const [entries, snoozes] = await Promise.all([listAlarmKitOrNull(), getPendingSnoozes()]);
    const ids = firedOnceAlarmIds(alarmsRef.current, { now: Date.now(), viaAlarmKit: alarmKitEnabled(alarmKitEnv()), entries, snoozes, overrides: getDayOverridesCache(), expoRingMs: IOS_SNOOZE_RING_MS });
    if (!ids.length) return;
    const next = alarmsRef.current.map(a => ids.includes(a.id) && a.active ? { ...a, active: false } : a);
    alarmsRef.current = next;
    setAlarms(next); await save(next, nextIdRef.current); await rescheduleAll(next, getDayOverridesCache());
  }, [save]);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const sub = AppState.addEventListener('change', st => { if (st === 'active') retireFiredOnceIos().catch(() => {}); });
    return () => sub.remove();
  }, [retireFiredOnceIos]);

  const addAlarm = useCallback(async (data: Omit<Alarm,'id'|'active'>) => {
    const a: Alarm = { ...data, id: nextId, active: true };
    const next = [...alarms, a]; const nid = nextId + 1;
    setAlarms(next); setNextId(nid); await save(next, nid); await rescheduleAll(next, getDayOverridesCache());
    return a;
  }, [alarms, nextId, save]);

  const updateAlarm = useCallback(async (id: number, data: Partial<Alarm>) => {
    const next = alarms.map(a => a.id === id ? { ...a, ...data } : a);
    setAlarms(next); await save(next, nextId); await rescheduleAll(next, getDayOverridesCache());
  }, [alarms, nextId, save]);

  // 근무 시간대 로테이션 그룹(출근+퇴근)은 항상 함께 삭제된다 — 멤버 하나만 지우면
  // 나머지가 짝을 잃은 반쪽짜리 알람으로 남는 걸 막기 위해, 대상 id에 groupId가
  // 있으면 그 그룹 전체로 삭제 범위를 자동 확장한다.
  const expandGroups = useCallback((ids: Set<number>): Set<number> => {
    const groupIds = new Set(
      alarms.filter(a => ids.has(a.id) && a.groupId != null).map(a => a.groupId!)
    );
    if (!groupIds.size) return ids;
    const expanded = new Set(ids);
    alarms.forEach(a => { if (a.groupId != null && groupIds.has(a.groupId)) expanded.add(a.id); });
    return expanded;
  }, [alarms]);

  const deleteAlarm = useCallback(async (id: number) => {
    const idsToRemove = expandGroups(new Set([id]));
    const next = alarms.filter(a => !idsToRemove.has(a.id));
    setAlarms(next); await save(next, nextId); await rescheduleAll(next, getDayOverridesCache());
  }, [alarms, nextId, save, expandGroups]);

  const deleteAlarms = useCallback(async (ids: Set<number>) => {
    const idsToRemove = expandGroups(ids);
    const next = alarms.filter(a => !idsToRemove.has(a.id));
    setAlarms(next); await save(next, nextId); await rescheduleAll(next, getDayOverridesCache());
  }, [alarms, nextId, save, expandGroups]);

  // 근무 시간대 로테이션 그룹(출근+퇴근 최대 2개)을 블록 패턴 기준으로 정밀 재조합해서
  // 반영한다 — 블록을 편집해도 같은 출근/퇴근 알람의 pattern만 갱신되므로 id·켜짐 상태가
  // 그대로 유지된다(퇴근 알람만 새로 생기거나 없어질 수 있음). 개별 addAlarm/updateAlarm을
  // 여러 번 부르면 rescheduleAll이 그만큼 반복 실행돼 원자성이 깨지므로, 최종 리스트를
  // 한 번에 확정한 뒤 rescheduleAll을 딱 한 번만 호출한다.
  const submitWorkPattern = useCallback(async (
    groupId: number | undefined, pattern: WorkSegment[], sd: string, snd: SoundMode, vib: VibMode,
    // 일반(비그룹) 알람을 편집해서 근무표로 전환하는 경우, 새 세트만 추가하면 편집 중이던
    // 원본 알람이 목록에 그대로 남아 중복된다 — 원본 id를 받아 같은 원자적 계산에서 제거한다.
    replaceAlarmId?: number,
    sound?: { tone?: Alarm['tone']; crescendo?: boolean }, // 알람 소리 — 출근·퇴근 알람이 같은 값
  ) => {
    const existing = groupId != null ? alarms.filter(a => a.groupId === groupId) : [];
    const { toAdd, toUpdate, toRemove } = reconcileWorkPattern(existing, pattern, sd, snd, vib, sound);

    let nid = nextId;
    let gid = groupId;
    const removeSet = new Set(toRemove);
    if (replaceAlarmId != null && groupId == null) removeSet.add(replaceAlarmId);
    const added: Alarm[] = toAdd.map(data => {
      const id = nid++;
      if (gid == null) gid = id; // 그룹의 첫 알람 자신의 id를 그룹 id로 재사용 — 별도 카운터 불필요
      return { ...data, id, active: true, groupId: gid };
    });
    const next = alarms
      .filter(a => !removeSet.has(a.id))
      .map(a => {
        const u = toUpdate.find(x => x.id === a.id);
        return u ? { ...a, ...u.data, groupId: gid } : a;
      })
      .concat(added);

    setAlarms(next); setNextId(nid); await save(next, nid); await rescheduleAll(next, getDayOverridesCache());
    return gid!;
  }, [alarms, nextId, save]);

  const toggleAlarm = useCallback(async (id: number) => {
    const a = alarms.find(a => a.id===id); if (!a) return;
    await updateAlarm(id, { active: !a.active });
  }, [alarms, updateAlarm]);

  const toggleAll = useCallback(async (active: boolean) => {
    const next = alarms.map(a => ({...a, active}));
    setAlarms(next); await save(next, nextId); await rescheduleAll(next, getDayOverridesCache());
  }, [alarms, nextId, save]);

  return { alarms, loaded, addAlarm, updateAlarm, deleteAlarm, deleteAlarms, toggleAlarm, toggleAll, submitWorkPattern };
}
