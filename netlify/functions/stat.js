/* 익명 플레이 통계 (v2.43) — "어디서 그만두는지" 보려고 만든 최소한의 집계.
   - 개인정보 없음: 기기마다 무작위로 만든 id(uid)와 진행 숫자(몇 일차·매장·별)만 받는다. IP는 저장하지 않는다.
   - 저장: Netlify Blobs 'tycoon-stats' 스토어, 사용자당 키 1개(u2/<uid>)를 덮어쓴다 → 동시 쓰기 충돌 없음.
     v2.72: 기존 QA·테스트 집계(u/)를 읽지 않도록 네임스페이스를 u2/로 올렸다 → 통계도 0건에서 새로 시작한다.
   - POST  (게임이 보냄): {uid, ev:'sess'|'day', d, stg, st}
   - GET   (사람이 봄):   /.netlify/functions/stat → 이탈 지점 요약 JSON
   설정에서 '익명 플레이 통계'를 끄면 게임이 아예 보내지 않는다. */
const { getStore, connectLambda } = require('@netlify/blobs');

const ALLOWED_ORIGINS = ['https://snrnwps5-ops.github.io', 'https://mega-tech-tycoon.netlify.app'];
const RATE = { windowMs: 60 * 1000, max: 20 };
const hits = new Map();
function limited(ip) {
  const now = Date.now(); const rec = hits.get(ip) || { t: now, n: 0 };
  if (now - rec.t > RATE.windowMs) { rec.t = now; rec.n = 0; }
  rec.n++; hits.set(ip, rec);
  if (hits.size > 5000) { for (const [k, v] of hits) { if (now - v.t > RATE.windowMs) hits.delete(k); } }
  return rec.n > RATE.max;
}
const int = (v, lo, hi) => { v = Math.round(+v); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo; };

exports.handler = async function (event) {
  const h = event.headers || {};
  const origin = h.origin || h.Origin || '';
  const okOrigin = ALLOWED_ORIGINS.indexOf(origin) >= 0;
  const headers = {
    'Access-Control-Allow-Origin': okOrigin ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Vary': 'Origin', 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'
  };
  const reply = (statusCode, obj) => ({ statusCode, headers, body: JSON.stringify(obj) });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };

  if (event.httpMethod === 'POST' && !okOrigin) return reply(403, { error: 'origin' });
  let store;
  try { connectLambda(event); store = getStore('tycoon-stats'); } catch (e) { return reply(503, { error: 'blobs', detail: String(e.message || e).slice(0, 120) }); }

  if (event.httpMethod === 'POST') {
    const ip = (h['x-nf-client-connection-ip'] || h['x-forwarded-for'] || '').split(',')[0].trim();
    if (limited(ip)) return reply(429, { error: 'rate' });
    if ((event.body || '').length > 600) return reply(413, { error: 'size' });
    let b; try { b = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : (event.body || '{}')); } catch (e) { return reply(400, { error: 'json' }); }
    const uid = String(b.uid || '');
    if (!/^[a-z0-9]{12,24}$/.test(uid)) return reply(400, { error: 'uid' });
    /* v3.40: 이동 막힘 진단 — 별도 네임스페이스 k1/<uid>에 최근 20건만(u2/ 집계와 분리) */
    if (b.ev === 'stuck') {
      const k = b.k || {}, num = (v, lo, hi) => { v = +v; return isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v * 100) / 100)) : 0; };
      const rec = { t: Date.now(), s: int(b.stg, 0, 20), d: int(b.d, 0, 999), f: int(k.f, 0, 9), x: num(k.x, -50, 50), z: num(k.z, -50, 50), dx: num(k.dx, -1, 1), dz: num(k.dz, -1, 1), e: k.edge ? 1 : 0,
        b: Array.isArray(k.b) && k.b.length === 4 ? k.b.map(v => num(v, -50, 50)) : null };
      const sk = 'k1/' + uid; let arr = []; try { arr = (await store.get(sk, { type: 'json' })) || []; } catch (e) { arr = []; }
      arr.push(rec); await store.setJSON(sk, arr.slice(-20));
      return reply(200, { ok: 1 });
    }
    const ev = b.ev === 'day' ? 'day' : 'sess';
    const now = Date.now(), key = 'u2/' + uid;
    let u = null; try { u = await store.get(key, { type: 'json' }); } catch (e) { u = null; }
    u = u || { f: now, n: 0, p: 0, d: 0, s: 0, st: 0 };
    if (u.d0 == null) u.d0 = int(b.d, 0, 999);   /* v3.39: 처음 본 일차 — 옛 저장으로 들어온 사람(d0>1)과 새로 시작한 사람을 구분 */
    u.l = now; u.d = Math.max(u.d || 0, int(b.d, 0, 999)); u.s = Math.max(u.s || 0, int(b.stg, 0, 20)); u.st = Math.max(u.st || 0, int(b.st, 0, 9999));
    if (ev === 'sess') u.n = (u.n || 0) + 1; else u.p = (u.p || 0) + 1;
    await store.setJSON(key, u);
    return reply(200, { ok: 1 });
  }

  if (event.httpMethod === 'GET') {
    if ((event.queryStringParameters || {}).stuck) {
      const { blobs } = await store.list({ prefix: 'k1/' }); const out = [];
      for (const bl of blobs.slice(0, 200)) { try { const a = await store.get(bl.key, { type: 'json' }); (a || []).forEach(r => out.push(r)); } catch (e) {} }
      out.sort((p, q) => q.t - p.t); return reply(200, { 이동막힘_최근: out.slice(0, 100), 건수: out.length });
    }
    const now = Date.now(), DAY = 864e5;
    const users = [];
    const { blobs } = await store.list({ prefix: 'u2/' });
    for (const b of blobs.slice(0, 3000)) { try { const u = await store.get(b.key, { type: 'json' }); if (u) users.push(u); } catch (e) {} }
    const quit = users.filter(u => now - u.l > 3 * DAY);           // 3일 넘게 안 들어온 사람 = 이탈로 본다
    const hist = {}; quit.forEach(u => { hist[u.d] = (hist[u.d] || 0) + 1; });
    const reach = {}; for (let d = 1; d <= 30; d++) reach[d] = users.filter(u => u.d >= d).length;
    const fresh = users.filter(u => u.d0 != null && u.d0 <= 1);   /* v3.39: 처음부터 시작한 사람만 */
    const reachNew = {}; for (let d = 1; d <= 30; d++) reachNew[d] = fresh.filter(u => u.d >= d).length;
    const playedNew = fresh.filter(u => (u.p || 0) > 0).length;
    const stage = {}; users.forEach(u => { stage[u.s] = (stage[u.s] || 0) + 1; });
    return reply(200, {
      설명: '게임 일차(d)는 0부터. 이탈 = 3일 넘게 안 들어온 사람. 이탈_일차별: 그 사람들이 마지막으로 도달한 일차.',
      전체: users.length,
      최근24시간: users.filter(u => now - u.l < DAY).length,
      이탈: quit.length,
      이탈_일차별: hist,
      일차_도달수: reach,
      최고매장별: stage,
      신규_시작자: fresh.length, 신규_하루이상완료: playedNew, 신규_일차_도달수: reachNew,
      평균_접속횟수: users.length ? +(users.reduce((a, u) => a + (u.n || 0), 0) / users.length).toFixed(1) : 0,
      평균_플레이일수: users.length ? +(users.reduce((a, u) => a + (u.p || 0), 0) / users.length).toFixed(1) : 0
    });
  }
  return reply(405, { error: 'method' });
};
