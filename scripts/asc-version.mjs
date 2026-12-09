// 교대알람 새 버전(말하는 사진첩 것을 가져옴) — 9개 언어 문구·빌드·심사 메모·스크린샷·제출(App Store Connect 관리자 API 키, 키는 ~/.appstoreconnect).
// 1.3.2에서 처음 씀(2026-12-01). ios-release.mjs는 이미 있는 로캘만 고쳐서, 로캘을 새로 만드는 일까지 여기서 한다.
//
// 사용(프로젝트 폴더에서):
//   node scripts/asc-version.mjs status IOS 1.3.2               상태만 보기
//   node scripts/asc-version.mjs prep IOS 1.3.2 95 store-assets/asc/1.6.6        버전 만들기·빌드 붙이기·9개 언어 문구·심사 메모·출시 방식
//   node scripts/asc-version.mjs prep TV_OS 1.3.2 8 store-assets/asc/1.6.6-tv
//   node scripts/asc-version.mjs shots IOS 1.3.2 <로캘> <화면 종류> <폴더>  그 로캘·종류 세트를 폴더 PNG(이름순)로 바꾼다
//        화면 종류: APP_IPHONE_61(1206×2622) · APP_IPHONE_DUO(1398×2034) · APP_IPAD_PRO_3GEN_129(2064×2752)
//   node scripts/asc-version.mjs submit IOS 1.3.2               심사 제출(사용자가 이 창에서 "올려"라고 했을 때만). 심사 중이면 거부
// 이름·부제는 앱 정보(appInfoLocalizations) 칸이라 prep이 같이 맞춘다(그 언어 파일의 name·subtitle).
import crypto from 'crypto'; import fs from 'fs'; import os from 'os'; import path from 'path';

const APP = '6825757463'; // 교대알람(com.danielpark.alarmapp) — 사진첩 scripts/asc-version.mjs를 가져와 앱 id·지원 주소·설명만 바꿈(2026-12-09)
const [mode, PLAT, VERSION, a4, a5, a6] = process.argv.slice(2);
if (!mode || !PLAT || !VERSION) { console.log('사용: node scripts/asc-version.mjs <status|prep|shots|submit> <IOS|TV_OS> <버전> …'); process.exit(1); }
const LOCALES = ['ko', 'en-US', 'ja', 'zh-Hans', 'zh-Hant', 'es-ES', 'fr-FR', 'de-DE', 'pt-BR'];
// 1.3.4부터 지역 로캘 6개(교대알람과 같은 15개 배치) — prep은 문구 폴더에 그 파일이 있을 때만 더한다
const REGION_LOCALES = ['en-GB', 'en-AU', 'en-CA', 'es-MX', 'fr-CA', 'pt-PT'];
const SUPPORT = {};
const supportOf = (l) => SUPPORT[l] ?? 'https://danielpark64.github.io/alarm-ios/support.html';
const BUSY = ['WAITING_FOR_REVIEW', 'IN_REVIEW', 'PENDING_DEVELOPER_RELEASE', 'PROCESSING_FOR_APP_STORE', 'PENDING_APPLE_RELEASE'];

const h = os.homedir();
const cfg = Object.fromEntries(fs.readFileSync(h + '/.appstoreconnect/upload-key', 'utf8').trim().split('\n').map((l) => l.split('=')));
const key = fs.readFileSync(`${h}/.appstoreconnect/private_keys/AuthKey_${cfg.KEY_ID}.p8`);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
let token = '', tokenAt = 0;
function tok() {
  if (Date.now() - tokenAt < 10 * 60 * 1000) return token;
  const now = Math.floor(Date.now() / 1000);
  const msg = b64({ alg: 'ES256', kid: cfg.KEY_ID, typ: 'JWT' }) + '.' + b64({ iss: cfg.ISSUER, iat: now, exp: now + 1100, aud: 'appstoreconnect-v1' });
  token = msg + '.' + crypto.sign('sha256', Buffer.from(msg), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  tokenAt = Date.now();
  return token;
}
async function api(method, p, body) {
  const r = await fetch('https://api.appstoreconnect.apple.com' + p, {
    method, headers: { Authorization: 'Bearer ' + tok(), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${p} → ${r.status} ${t.slice(0, 500)}`);
  return t ? JSON.parse(t) : {};
}

const versions = (await api('GET', `/v1/apps/${APP}/appStoreVersions?filter[platform]=${PLAT}&limit=10`)).data;
let ver = versions.find((v) => v.attributes.versionString === VERSION);
const prev = versions.find((v) => v.attributes.versionString !== VERSION && v.attributes.appStoreState === 'READY_FOR_SALE');
const busy = versions.filter((v) => BUSY.includes(v.attributes.appStoreState));

if (mode === 'status') {
  for (const v of versions.slice(0, 3)) console.log(`${PLAT} ${v.attributes.versionString} ${v.attributes.appStoreState} ${v.attributes.releaseType}`);
  if (ver) {
    const b = await api('GET', `/v1/appStoreVersions/${ver.id}/build`).catch(() => null);
    console.log('붙은 빌드:', b?.data?.attributes?.version ?? '(없음)');
    for (const l of (await api('GET', `/v1/appStoreVersions/${ver.id}/appStoreVersionLocalizations?limit=50`)).data) {
      const sets = (await api('GET', `/v1/appStoreVersionLocalizations/${l.id}/appScreenshotSets?include=appScreenshots&limit=50`));
      const shots = Object.fromEntries((sets.included ?? []).map((x) => [x.id, x.attributes.assetDeliveryState?.state]));
      console.log(`  ${l.attributes.locale}: 설명 ${l.attributes.description?.length ?? 0}자, 새 기능 ${l.attributes.whatsNew?.length ?? 0}자, ` +
        sets.data.map((s) => `${s.attributes.screenshotDisplayType} ${s.relationships.appScreenshots.data.length}장(${[...new Set(s.relationships.appScreenshots.data.map((x) => shots[x.id]))].join('/')})`).join(', '));
    }
  }
  process.exit(0);
}

if (mode === 'prep') {
  const [BUILD, DIR] = [a4, a5];
  if (busy.length) { console.log('심사 중인 판이 있어 멈춤:', busy.map((v) => `${v.attributes.versionString} ${v.attributes.appStoreState}`).join(', ')); process.exit(3); }
  const ALL = [...LOCALES, ...REGION_LOCALES.filter((l) => fs.existsSync(path.join(DIR, l + '.json')))];
  const text = Object.fromEntries(ALL.map((l) => [l, JSON.parse(fs.readFileSync(path.join(DIR, l + '.json'), 'utf8'))]));
  // 1) 빌드(처리 끝난 것)
  const bl = (await api('GET', `/v1/builds?filter[app]=${APP}&filter[version]=${BUILD}&filter[preReleaseVersion.version]=${VERSION}&filter[preReleaseVersion.platform]=${PLAT}&limit=1`)).data[0];
  if (!bl || bl.attributes.processingState !== 'VALID') { console.log('빌드가 아직 VALID가 아님:', bl?.attributes?.processingState ?? '없음'); process.exit(2); }
  // 2) 버전(없으면 만듦). 출시 방식은 바로 전 판매 중 판과 같게
  const relType = prev?.attributes?.releaseType ?? 'AFTER_APPROVAL';
  if (!ver) {
    ver = (await api('POST', '/v1/appStoreVersions', { data: { type: 'appStoreVersions', attributes: { platform: PLAT, versionString: VERSION, releaseType: relType },
      relationships: { app: { data: { type: 'apps', id: APP } } } } })).data;
    console.log('버전 만듦', VERSION);
  }
  await api('PATCH', `/v1/appStoreVersions/${ver.id}`, { data: { type: 'appStoreVersions', id: ver.id, attributes: { releaseType: relType, copyright: prev?.attributes?.copyright } } });
  await api('PATCH', `/v1/appStoreVersions/${ver.id}/relationships/build`, { data: { type: 'builds', id: bl.id } });
  console.log(`빌드 ${BUILD} 붙임, 출시 방식 ${relType}, 저작권 ${prev?.attributes?.copyright}`);
  // 3) 버전 로캘 9개(+지역 6개)(없으면 만들고, 있으면 고침)
  const have = (await api('GET', `/v1/appStoreVersions/${ver.id}/appStoreVersionLocalizations?limit=50`)).data;
  for (const l of ALL) {
    const t = text[l];
    const attrs = { description: t.description, keywords: t.keywords, promotionalText: t.promotionalText, whatsNew: t.whatsNew, supportUrl: supportOf(l) };
    const cur = have.find((x) => x.attributes.locale === l);
    if (cur) await api('PATCH', `/v1/appStoreVersionLocalizations/${cur.id}`, { data: { type: 'appStoreVersionLocalizations', id: cur.id, attributes: attrs } });
    else await api('POST', '/v1/appStoreVersionLocalizations', { data: { type: 'appStoreVersionLocalizations', attributes: { locale: l, ...attrs },
      relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: ver.id } } } } });
    console.log(`  ${cur ? '고침' : '만듦'} ${l}: 설명 ${t.description.length}자, 새 기능 ${t.whatsNew.length}자`);
  }
  // 4) 앱 정보 이름·부제(편집 가능한 appInfo)
  const infos = (await api('GET', `/v1/apps/${APP}/appInfos`)).data;
  const info = infos.find((i) => !['READY_FOR_SALE', 'REPLACED_WITH_NEW_VERSION'].includes(i.attributes.appStoreState ?? i.attributes.state)) ?? null;
  if (!info) console.log('  앱 정보: 편집 가능한 것이 없음(이름·부제 건너뜀)');
  else {
    const il = (await api('GET', `/v1/appInfos/${info.id}/appInfoLocalizations?limit=50`)).data;
    for (const l of ALL) {
      const cur = il.find((x) => x.attributes.locale === l);
      const want = { name: text[l].name, subtitle: text[l].subtitle };
      if (cur && cur.attributes.name === want.name && cur.attributes.subtitle === want.subtitle) continue;
      try {
        if (cur) await api('PATCH', `/v1/appInfoLocalizations/${cur.id}`, { data: { type: 'appInfoLocalizations', id: cur.id, attributes: want } });
        else await api('POST', '/v1/appInfoLocalizations', { data: { type: 'appInfoLocalizations', attributes: { locale: l, ...want }, relationships: { appInfo: { data: { type: 'appInfos', id: info.id } } } } });
        console.log(`  앱 정보 ${l}: ${want.name} / ${want.subtitle}`);
      } catch (e) { console.log(`  앱 정보 ${l} 실패 — ${e.message}`); }
    }
  }
  // 5) 심사 메모·연락처(바로 전 판 것을 그대로)
  let rd = null;
  try { rd = (await api('GET', `/v1/appStoreVersions/${ver.id}/appStoreReviewDetail`)).data; } catch {}
  if (!rd && prev) {
    const a = (await api('GET', `/v1/appStoreVersions/${prev.id}/appStoreReviewDetail`)).data.attributes;
    const attrs = Object.fromEntries(['contactFirstName', 'contactLastName', 'contactPhone', 'contactEmail', 'demoAccountRequired', 'notes'].map((k) => [k, a[k]]));
    await api('POST', '/v1/appStoreReviewDetails', { data: { type: 'appStoreReviewDetails', attributes: attrs, relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: ver.id } } } } });
    console.log(`  심사 메모 옮김(${prev.attributes.versionString}에서, ${(a.notes ?? '').length}자)`);
  } else console.log('  심사 메모: 이미 있음');
  console.log('준비 끝(제출 안 함)');
}

if (mode === 'shots') {
  const [LOC, TYPE, DIR] = [a4, a5, a6];
  if (!ver) throw new Error('버전이 없음 — 먼저 prep');
  if (BUSY.includes(ver.attributes.appStoreState)) { console.log('이 판이 심사 중이라 멈춤'); process.exit(3); }
  const loc = (await api('GET', `/v1/appStoreVersions/${ver.id}/appStoreVersionLocalizations?limit=50`)).data.find((l) => l.attributes.locale === LOC);
  if (!loc) throw new Error(LOC + ' 로캘이 없음 — 먼저 prep');
  const sets = (await api('GET', `/v1/appStoreVersionLocalizations/${loc.id}/appScreenshotSets?include=appScreenshots&limit=50`)).data;
  let set = sets.find((s) => s.attributes.screenshotDisplayType === TYPE);
  for (const old of set?.relationships?.appScreenshots?.data ?? []) await api('DELETE', `/v1/appScreenshots/${old.id}`);
  if (!set) set = (await api('POST', '/v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: TYPE },
    relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: loc.id } } } } })).data;
  const files = fs.readdirSync(DIR).filter((x) => x.endsWith('.png')).sort();
  for (const f of files) {
    const buf = fs.readFileSync(path.join(DIR, f));
    const shot = (await api('POST', '/v1/appScreenshots', { data: { type: 'appScreenshots', attributes: { fileName: f, fileSize: buf.length },
      relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: set.id } } } } })).data;
    for (const op of shot.attributes.uploadOperations) {
      const r = await fetch(op.url, { method: op.method, headers: Object.fromEntries(op.requestHeaders.map((x) => [x.name, x.value])), body: buf.subarray(op.offset, op.offset + op.length) });
      if (!r.ok) throw new Error(`올리기 실패 ${f} ${r.status}`);
    }
    await api('PATCH', `/v1/appScreenshots/${shot.id}`, { data: { type: 'appScreenshots', id: shot.id, attributes: { uploaded: true, sourceFileChecksum: crypto.createHash('md5').update(buf).digest('hex') } } });
  }
  console.log(`${LOC} ${TYPE}: ${files.length}장 올림`);
}

if (mode === 'submit') {
  if (!ver) throw new Error('버전이 없음');
  if (busy.length) { console.log('심사 중인 판이 있어 제출하지 않음:', busy.map((v) => `${v.attributes.versionString} ${v.attributes.appStoreState}`).join(', ')); process.exit(3); }
  const sub = (await api('POST', '/v1/reviewSubmissions', { data: { type: 'reviewSubmissions', attributes: { platform: PLAT },
    relationships: { app: { data: { type: 'apps', id: APP } } } } })).data;
  await api('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems',
    relationships: { reviewSubmission: { data: { type: 'reviewSubmissions', id: sub.id } }, appStoreVersion: { data: { type: 'appStoreVersions', id: ver.id } } } } });
  await api('PATCH', `/v1/reviewSubmissions/${sub.id}`, { data: { type: 'reviewSubmissions', id: sub.id, attributes: { submitted: true } } });
  const v2 = await api('GET', `/v1/appStoreVersions/${ver.id}`);
  const s2 = await api('GET', `/v1/reviewSubmissions/${sub.id}`);
  console.log(`제출 ${sub.id} — 제출 상태 ${s2.data.attributes.state}, 버전 상태 ${v2.data.attributes.appStoreState}`);
}
