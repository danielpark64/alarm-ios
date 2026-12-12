// 교대알람 Play 스토어 등록정보(제목·짧은 설명·긴 설명) 바꾸기 — 2026-12-09 1.6.6용으로 만듦(인증 부분은 ~/.playconsole/play-upload.mjs 그대로).
// 사용: node scripts/play-listing.mjs store-assets/aso/play-listing-1.6.6.json        → 지금 글과 비교만(아무것도 안 바꿈)
//       node scripts/play-listing.mjs store-assets/aso/play-listing-1.6.6.json --go   → 9개 언어 등록정보를 바꿔 커밋(사용자가 채팅에서 "올려"라고 한 뒤에만)
// 길이 제한: 제목 30 · 짧은 설명 80 · 긴 설명 4000 — 넘으면 멈춘다.
import crypto from 'crypto'; import fs from 'fs'; import os from 'os';
const args = process.argv.slice(2);
const go = args.includes('--go');
const file = args.find((a) => !a.startsWith('--'));
if (!file) { console.log('사용: node scripts/play-listing.mjs <play-listing.json> [--go]'); process.exit(1); }
const pkg = 'com.danielpark.alarmapp';
const want = JSON.parse(fs.readFileSync(file, 'utf8')).listings;
const LIM = { title: 30, shortDescription: 80, fullDescription: 4000 };
let over = 0;
for (const [l, v] of Object.entries(want)) for (const k of Object.keys(LIM)) if ((v[k] ?? '').length > LIM[k]) { console.log(`✗ ${l} ${k} ${v[k].length}자 > ${LIM[k]}`); over++; }
if (over) process.exit(2);
const sa = JSON.parse(fs.readFileSync(os.homedir() + '/.playconsole/play-upload.json', 'utf8'));
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const msg = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({
  iss: sa.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher',
  aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
});
const jwt = msg + '.' + crypto.sign('sha256', Buffer.from(msg), sa.private_key).toString('base64url');
const tr = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
});
const tj = await tr.json();
if (!tj.access_token) throw new Error('토큰 실패: ' + JSON.stringify(tj).slice(0, 300));
const auth = { Authorization: 'Bearer ' + tj.access_token };
const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}`;
const api = async (method, path, body) => {
  const r = await fetch(base + path, { method, headers: { ...auth, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); const j = t ? JSON.parse(t) : {};
  if (r.status >= 400) throw new Error(`${method} ${path} → ${r.status} ${JSON.stringify(j.error || j).slice(0, 600)}`);
  return j;
};
const edit = await api('POST', '/edits', {});
const E = `/edits/${edit.id}`;
try {
  const cur = Object.fromEntries(((await api('GET', `${E}/listings`)).listings || []).map((l) => [l.language, l]));
  for (const [l, v] of Object.entries(want)) {
    const c = cur[l] || {};
    const diff = Object.keys(LIM).filter((k) => (c[k] ?? '') !== v[k]);
    console.log(`${l}: ${diff.length ? '바뀜 ' + diff.map((k) => `${k} ${(c[k] ?? '').length}→${v[k].length}자`).join(', ') : '같음'}${c.language ? '' : ' (새 언어)'}`);
    if (go && diff.length) await api('PATCH', `${E}/listings/${l}`, { language: l, title: v.title, shortDescription: v.shortDescription, fullDescription: v.fullDescription });
  }
  if (!go) { console.log('(비교만 — 바꾸려면 --go)'); await api('DELETE', E); process.exit(0); }
  await api('POST', `${E}:commit`);
  console.log('✓ 등록정보 커밋 — Play 검토 뒤 반영');
} catch (e) { await api('DELETE', E).catch(() => {}); throw e; }
