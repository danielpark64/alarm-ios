import React, { useEffect, useRef, useState } from 'react';
import { View, Animated, PanResponder, StyleSheet, LayoutChangeEvent, AccessibilityInfo } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Text } from './common/AppText';
import { slideStopDone, slideStopProgress, slideStopLabel } from '../utils/ringCard';
import { useT } from '../i18n';

// 1.6.6(12-10) 울림 카드의 [끄기] — 밀어서만 끈다(사용자 "잠긴 상태에서 화면 아무 데나 건드리니 꺼져, 밀어야 끄게").
// 잠금 화면 알람을 누르면 Face ID로 바로 풀리며 앱이 열리고, 이어진 손가락이 누르기 한 번짜리 [끄기]를 쳐서 알람을 놓쳤다.
// ⚠️ 누르기 한 번으로 끄는 길을 다시 만들지 말 것(정적 체크 ⑤). 끄는 판정은 ringCard.slideStopDone 한 곳.
// 가벼움 우선 — 라이브러리·블러 없이 PanResponder + Animated(네이티브 드라이버는 위치만).

const H = 64;      // 길(트랙) 높이
const PAD = 4;     // 길 안쪽 여백
const KNOB = H - PAD * 2;

interface Props { onStop: () => void }

export function SlideToStop({ onStop }: Props) {
  useT(); // 언어가 바뀌면 문구를 다시 그린다
  const x = useRef(new Animated.Value(0)).current;
  const travelRef = useRef(0);
  const doneRef = useRef(false);
  const [travel, setTravel] = useState(0);
  // 12-10 사용자 "두 번 탭해도 안 꺼져" — 화면 읽기(VoiceOver·TalkBack)는 밀기를 못 하고, 두 번 탭이 activate 대신
  // 가운데 터치로 오기도 한다. 화면 읽기가 켜졌을 땐 닿기만으로 끈다(이때 한 번 닿기는 초점만 옮겨 잘못 꺼질 일이 없다).
  const srRef = useRef(false);
  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(v => { srRef.current = v; }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', v => { srRef.current = v; });
    return () => sub.remove();
  }, []);

  const back = () => Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();

  // 끄기 한 곳 — 밀기·화면 읽기 터치·activate 동작이 겹쳐 와도 한 번만(doneRef)
  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    Animated.timing(x, { toValue: travelRef.current, duration: 90, useNativeDriver: true }).start(() => {
      onStop();
      // 끄기가 실패해 카드가 다시 뜨면(W-a) 처음 자리에서 다시 밀 수 있게
      doneRef.current = false;
      x.setValue(0);
    });
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    // 카드를 감싼 ScrollView가 밀기를 가져가지 못하게
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_e, g) => {
      if (doneRef.current) return;
      x.setValue(slideStopProgress(g.dx, travelRef.current) * travelRef.current);
    },
    onPanResponderRelease: (_e, g) => {
      if (doneRef.current) return;
      if (srRef.current || slideStopDone(g.dx, g.dy, travelRef.current)) {
        finishRef.current();
      } else {
        back();
      }
    },
    onPanResponderTerminate: () => { if (!doneRef.current) back(); },
  })).current;

  const onLayout = (e: LayoutChangeEvent) => {
    const t = Math.max(0, e.nativeEvent.layout.width - PAD * 2 - KNOB);
    travelRef.current = t;
    setTravel(t);
  };

  const labelOpacity = travel > 0
    ? x.interpolate({ inputRange: [0, travel * 0.6], outputRange: [1, 0], extrapolate: 'clamp' })
    : 1;
  const label = slideStopLabel();

  return (
    <View
      style={s.track}
      onLayout={onLayout}
      accessible
      accessibilityRole="button" /* adjustable은 "위아래로 쓸어 조절"로 안내해 헷갈림 — 화면 읽기는 두 번 탭(activate)으로 끈다 */
      accessibilityLabel={label}
      accessibilityActions={[{ name: 'activate', label }]}
      onAccessibilityAction={e => { if (e.nativeEvent.actionName === 'activate') finish(); }}
      {...pan.panHandlers}
    >
      <Animated.View pointerEvents="none" style={[s.labelWrap, { opacity: labelOpacity }]}>
        <Text style={s.label} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{label}</Text>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[s.knob, { transform: [{ translateX: x }] }]}>
        <Feather name="chevron-right" size={28} color="#fff" style={s.chev} />
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  track:     { alignSelf: 'stretch', height: H, borderRadius: H / 2, backgroundColor: 'rgba(124,108,246,0.2)', justifyContent: 'center', padding: PAD },
  labelWrap: { position: 'absolute', left: KNOB + PAD * 2, right: PAD * 3, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  label:     { fontSize: 15, fontWeight: '700', color: '#cfcaff', textAlign: 'center' },
  knob:      { width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: '#7c6cf6', alignItems: 'center', justifyContent: 'center', elevation: 8, shadowColor: '#7c6cf6' },
  chev:      { marginLeft: 2 },
});
