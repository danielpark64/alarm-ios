// 순수 로직(utils/index.ts)의 시나리오 테스트 러너 — Jest 없이 typescript.transpileModule로 필요한 파일만
// CommonJS로 바꿔 임시 폴더에서 실행한다. 사용: node scripts/logic-tests/run.js
const ts = require('typescript'); const fs = require('fs'); const path = require('path'); const os = require('os');
const ROOT = path.resolve(__dirname, '../..');
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'alarm-logic-'));
function emit(rel, outRel = rel) {
  const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
  const out = path.join(OUT, outRel.replace(/\.tsx?$/, '.js'));
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, js);
}
for (const f of fs.readdirSync(path.join(ROOT, 'src/constants'))) if (/\.ts$/.test(f)) emit('src/constants/' + f);
emit('src/utils/index.ts');
if (fs.existsSync(path.join(ROOT, 'src/utils/sayramShare.ts'))) emit('src/utils/sayramShare.ts');
if (fs.existsSync(path.join(ROOT, 'src/utils/iosWidget.ts'))) emit('src/utils/iosWidget.ts');
// 홍보 슬라이드는 공용 묶음(@susu/common) 것을 교대알람 값으로 확인한다(2026-12-08 로컬 promoSlides.ts 삭제)
const SUSU_PROMO = 'node_modules/@susu/common/src/promo/promoSlides.ts';
if (fs.existsSync(path.join(ROOT, SUSU_PROMO))) emit(SUSU_PROMO, 'susu-common/promo/promoSlides.ts');
if (fs.existsSync(path.join(ROOT, 'src/utils/calendarZoom.ts'))) emit('src/utils/calendarZoom.ts');
if (fs.existsSync(path.join(ROOT, 'src/utils/alarmkitRoute.ts'))) emit('src/utils/alarmkitRoute.ts');
for (const f of ['monthScroll', 'shiftShareLink', 'alarmScreenAsk', 'alarmResponse', 'appUpdate', 'ringCard', 'snoozeCheck', 'repGuard', 'ringingModals']) if (fs.existsSync(path.join(ROOT, `src/utils/${f}.ts`))) emit(`src/utils/${f}.ts`);
// i18n은 순수 모듈(.ts)만 — index.tsx(React·AsyncStorage)는 제외한다. utils는 '../i18n/translate'만 가져온다.
for (const dir of ['src/i18n', 'src/i18n/locales']) {
  if (!fs.existsSync(path.join(ROOT, dir))) continue;
  for (const f of fs.readdirSync(path.join(ROOT, dir))) if (/\.ts$/.test(f)) emit(dir + '/' + f);
}
const I18N = fs.existsSync(path.join(OUT, 'src/i18n/lang.js')) ? require(path.join(OUT, 'src/i18n/lang.js')) : null;
global.setLang = (l) => I18N && I18N.setCurrentLang(l);
if (I18N) I18N.setCurrentLang('ko'); // 테스트 기본 언어는 한국어(기기 로캘과 무관하게 결정적)
fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(OUT, 'node_modules'), 'junction');
const U = require(path.join(OUT, 'src/utils/index.js'));
let pass = 0, fail = 0;
global.check = (name, cond, detail) => { if (cond) { pass++; } else { fail++; console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); } };
// 시각 고정: 테스트가 new Date()를 쓰는 코드를 결정적으로 돌릴 수 있게 한다.
const RealDate = Date;
global.withNow = (iso, fn) => {
  const fixed = new RealDate(iso).getTime();
  class FakeDate extends RealDate { constructor(...a) { if (a.length === 0) super(fixed); else super(...a); } static now() { return fixed; } }
  global.Date = FakeDate; try { return fn(); } finally { global.Date = RealDate; }
};
const opt = rel => { const p = path.join(OUT, rel); return fs.existsSync(p) ? require(p) : null; };
// 테스트가 직접 들여다볼 모듈들(없으면 null)
const M = { holidays: opt('src/constants/holidays.js'), solarTerms: opt('src/constants/solarTerms.js'), translate: opt('src/i18n/translate.js'), lang: I18N, constants: opt('src/constants/index.js'), presets: opt('src/constants/shiftPresets.js'), sayramShare: opt('src/utils/sayramShare.js'), iosWidget: opt('src/utils/iosWidget.js'), promoSlides: opt('susu-common/promo/promoSlides.js'), calendarZoom: opt('src/utils/calendarZoom.js'), alarmkitRoute: opt('src/utils/alarmkitRoute.js'), monthScroll: opt('src/utils/monthScroll.js'), shiftShareLink: opt('src/utils/shiftShareLink.js'), alarmScreenAsk: opt('src/utils/alarmScreenAsk.js'), alarmResponse: opt('src/utils/alarmResponse.js'), appUpdate: opt('src/utils/appUpdate.js'), ringCard: opt('src/utils/ringCard.js'), snoozeCheck: opt('src/utils/snoozeCheck.js'), repGuard: opt('src/utils/repGuard.js'), ringingModals: opt('src/utils/ringingModals.js'), appInfo: opt('src/constants/appInfo.js') };
for (const f of fs.readdirSync(__dirname).filter(f => /\.test\.js$/.test(f)).sort()) { setLang('ko'); require(path.join(__dirname, f))(U, M); }
try { fs.rmSync(OUT, { recursive: true, force: true }); } catch {}
console.log(`logic-tests: ${pass} 통과 / ${fail} 실패`);
process.exit(fail ? 1 : 0);
