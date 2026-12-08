// 홍보 배너 슬라이드 — 공용 묶음(@susu/common getPromoSlides)을 교대알람(appId 'alarmapp') 값으로 확인한다(2026-12-08).
// 규칙(본부/규칙/홍보-배너.md): 9개 언어 전부, 자기 앱(교대알람) 소개 없음, 깔린 앱도 숨기지 않음(12-06),
// 후원은 한국어+Android만 — iOS엔 후원 절대 없음(App Store 3.1.1).
module.exports = (U, M) => {
  const P = M.promoSlides;
  check('공용 promoSlides 모듈이 있다(@susu/common)', !!P);
  if (!P) return;
  const k = (platform, lang) => P.getPromoSlides({ appId: 'alarmapp', platform, lang }).map(s => s.key).join(',');
  const LANGS = ['ko', 'en', 'ja', 'zh-Hans', 'zh-Hant', 'es', 'fr', 'de', 'pt'];
  check('Android·한국어 → 수수뮤직·세이람·사진첩·수수여행·후원', k('android', 'ko') === 'susu,sayram,albummory,travel,coffee', k('android', 'ko'));
  for (const l of LANGS.filter(l => l !== 'ko')) {
    check(`Android·${l} → 후원 없이 수수뮤직·세이람·사진첩·수수여행`, k('android', l) === 'susu,sayram,albummory,travel', k('android', l));
  }
  for (const l of LANGS) {
    check(`iOS·${l} → 수수뮤직·세이람·사진첩·수수여행(후원 없음)`, k('ios', l) === 'susu,sayram,albummory,travel', k('ios', l));
  }
  for (const l of LANGS) for (const pf of ['ios', 'android']) {
    const slides = P.getPromoSlides({ appId: 'alarmapp', platform: pf, lang: l });
    check(`${pf}·${l} 슬라이드 제목·부제가 비지 않음`, slides.every(s => s.title && s.sub));
    check(`${pf}·${l} 교대알람 자기 소개 없음`, !slides.some(s => s.key === 'alarmapp'));
  }
  check('수수여행 주소', P.SUSU_TRAVEL_URL === 'https://www.youtube.com/@susu_travel');
};
