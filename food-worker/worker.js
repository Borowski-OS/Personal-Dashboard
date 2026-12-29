// food-tracker: calorie/macro log for Brad's Life OS (Health tab) + Atlas chat. Secrets (wrangler secret): AUTH (sha256 of the dashboard
// password hash, same as the feed relay), SYNC_SECRET (Atlas), ANTHROPIC_API_KEY. KV: e:<date> entries, profile. Never stores passwords.
const TZ = 'America/Los_Angeles', MODEL = 'claude-haiku-5-5';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type,x-sync-secret', 'access-control-allow-methods': 'POST, OPTIONS' };
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });
const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const pt = (d = new Date()) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d).map((x) => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, hh: +p.hour, mm: +p.minute }; };
const ptOffsetMs = () => { const n = new Date(), p = pt(n); return Date.UTC(+p.date.slice(0, 4), +p.date.slice(5, 7) - 1, +p.date.slice(8, 10), p.hh, p.mm) - Math.floor(n / 60000) * 60000; };   // PT wall clock minus UTC
const isoFor = (date, hhmm) => { const [y, m, d] = date.split('-').map(Number), [h, mi] = hhmm.split(':').map(Number); const guess = Date.UTC(y, m - 1, d, h, mi); return new Date(guess - ptOffsetMs()).toISOString(); };
const r0 = (n) => Math.round(Number(n) || 0);

async function profile(env) {
  const p = JSON.parse((await env.KV.get('profile')) || '{}');
  const w = Number(p.weight) || 206, gw = Number(p.goalWeight) || 185;
  const missing = [], hIn = Number(p.height) || (missing.push('height'), 72), age = Number(p.age) || 37, sex = p.sex === 'f' ? 'f' : 'm';
  const bf = Number(p.bf) > 3 && Number(p.bf) < 60 ? Number(p.bf) : null; if (!bf) missing.push('body fat %');
  const act = Number(p.act) || 1.55;                       // 4 hard sessions a week (long run, 2 lifts, long bike) = moderately active
  const kg = w / 2.2046, cm = hIn * 2.54;
  const bmr = bf ? 370 + 21.6 * kg * (1 - bf / 100) : 10 * kg + 6.25 * cm - 5 * age + (sex === 'f' ? -161 : 5);
  const formula = bf ? 'Katch-McArdle' : 'Mifflin-St Jeor', tdee = r0(bmr * act);
  const maint = r0(p.maint) || tdee;
  const rate = p.rate != null && Number(p.rate) >= 0 && Number(p.rate) <= 4 ? Number(p.rate) : 3.5;
  const cal = r0(p.calGoal) || Math.max(0, Math.round(maint - rate * 3500 / 7));   // exact: maintenance minus (lb/week x 3,500 / 7)
  const prot = r0(p.pGoal) || Math.round(gw), fat = r0(p.fGoal) || Math.min(90, Math.max(30, Math.round((cal - prot * 4) * 0.3 / 9)));
  const carb = r0(p.cGoal) || Math.max(0, Math.round((cal - prot * 4 - fat * 9) / 4));
  const deficit = maint - cal, weekLb = p.calGoal ? Math.round((deficit * 7 / 3500) * 100) / 100 : rate;
  const fmt = (n) => Number(n).toLocaleString('en-US');
  const math = { formula, bmr: r0(bmr), act, tdee, maint, rate, deficit, weekLb, monthLb: Math.round(deficit * 30 / 3500 * 10) / 10, summary: `Maintenance ${fmt(maint)} cal/day · Deficit ${fmt(deficit)} cal/day · Loss ${weekLb} lb/week · Goal ${fmt(cal)} cal/day`, height: hIn, age, sex, bf, missing, weight: w, goalWeight: gw,
    text: `Maintenance (actual daily burn) ${fmt(maint)} cal − daily deficit ${fmt(deficit)} cal (${weekLb} lb/week × 3,500 ÷ 7) = daily goal ${fmt(cal)} cal. Maintenance from ${formula}: BMR ${fmt(r0(bmr))} (${w} lb, ${hIn} in, ${age} y, ${sex === 'f' ? 'female' : 'male'}${bf ? ', ' + bf + '% body fat' : ''}) × ${act} activity = ${fmt(tdee)}${r0(p.maint) ? ` (set by you: ${fmt(maint)})` : ''}.` };
  return { weight: w, goalWeight: gw, maint, cal, p: prot, c: carb, f: fat, ntfy: p.ntfy || '', custom: !!p.calGoal, math, raw: p };
}
const dayKey = (d) => 'e:' + d;
async function entries(env, d) { return JSON.parse((await env.KV.get(dayKey(d))) || '[]'); }
const totals = (es) => es.reduce((t, e) => ({ cal: t.cal + e.cal, p: t.p + e.p, c: t.c + e.c, f: t.f + e.f }), { cal: 0, p: 0, c: 0, f: 0 });
const goalsOf = (g) => ({ cal: g.cal, p: g.p, c: g.c, f: g.f, maint: g.maint, custom: g.custom, weight: g.weight, goalWeight: g.goalWeight, math: g.math });

async function claude(env, system, user, max = 700, tries = 2) {
  let r;
  for (let i = 0; i < tries; i++) { r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': env.ANTHROPIC_API_KEY, ...(env.ANTHROPIC_WORKSPACE_ID ? { 'anthropic-workspace-id': env.ANTHROPIC_WORKSPACE_ID } : {}), 'anthropic-version': '2023-06-01', 'anthropic-workspace-id': env.ANTHROPIC_WORKSPACE_ID, 'content-type': 'application/json' }, body: JSON.stringify({ model: MODEL, max_tokens: max, thinking: { type: 'disabled' }, system, messages: [{ role: 'user', content: user }] }), signal: AbortSignal.timeout(25000) }); if (r.ok) { const j = await r.clone().json(); if ((j.content || []).some((b) => b.type === 'text' && b.text)) break; } }
  if (!r.ok) throw new Error('claude ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return ((await r.json()).content || []).map((b) => b.text || '').join('');
}
const SYS = 'You log food for a calorie tracker. FIRST look up the real published nutrition with web search: the company or restaurant official nutrition page, USDA FoodData Central, or the package label, for the exact brand, item and portion the user named; scale to the portion. Use those exact numbers. Return ONLY JSON: {"items":[{"name":"short food name with portion","cal":int,"p":grams protein,"c":grams carbs,"f":grams fat,"source":"the page URL or short source name (e.g. USDA FoodData Central: Egg, whole, raw)","verified":true or false}],"time":"HH:MM 24h local if the user stated when they ate it else null","clarify":null}. One item per food; never list the same food twice. verified=true ONLY when the numbers came from a published source for that item. If no published numbers can be found, give your best estimate with verified=false and source "". Use typical portions when none is given (a "bowl of cereal" = 1.5 cups). Only if a portion is truly unknowable AND swings calories by more than ~250 (e.g. "I had some steak"), return items:[] and clarify:"one short question". Never ask about anything else. Output the JSON as the very last thing, nothing after it.';
async function lookup(env, text) {
  const messages = [{ role: 'user', content: text }]; let out = '';
  for (let i = 0; i < 4; i++) {
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': env.ANTHROPIC_API_KEY, ...(env.ANTHROPIC_WORKSPACE_ID ? { 'anthropic-workspace-id': env.ANTHROPIC_WORKSPACE_ID } : {}), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, max_tokens: 2500, thinking: { type: 'disabled' }, system: SYS, tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3 }], messages }), signal: AbortSignal.timeout(50000) });
    if (!r.ok) throw new Error('claude ' + r.status + ' ' + (await r.text()).slice(0, 200));
    const j = await r.json(); out = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    if (j.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: j.content }); continue; }
    break;
  }
  return out;
}
async function estimate(env, text) {
  const ck = 'k:' + text.toLowerCase().replace(/[^a-z0-9. ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150);   // repeat of an exact earlier phrase with fully sourced numbers: skip the web lookup
  try { const hit = await env.KV.get(ck, 'json'); if (hit && hit.items && hit.items.length) return hit; } catch (e) { /* fall through to lookup */ }
  const res = await estimateFresh(env, text);
  try { if (res.items.length && !res.clarify && !res.time && res.items.every((i) => i.source && !i.est)) await env.KV.put(ck, JSON.stringify(res), { expirationTtl: 30 * 86400 }); } catch (e) { /* cache is optional */ }
  return res;
}
async function estimateFresh(env, text) {
  let out = ''; try { out = await lookup(env, text); } catch (e) { out = ''; }
  let j = null; const ix = [...out.matchAll(/\{\s*"items"/g)].pop();
  if (ix) { try { j = JSON.parse(out.slice(ix.index, out.lastIndexOf('}') + 1)); } catch (e) { j = null; } }
  if (!j) {   // lookup failed: plain estimate, every item tagged estimate
    const o2 = await claude(env, 'You are a precise nutrition estimator. The user says what they ate. Return ONLY JSON: {"items":[{"name":"short food name with portion","cal":int,"p":grams,"c":grams,"f":grams}],"time":"HH:MM or null","clarify":null}. One item per food. Typical portions when none given. Only if a portion is truly unknowable and swings calories by >250 return items:[] and clarify:"one short question".', text);
    const m = o2.match(/\{[\s\S]*\}/); if (!m) throw new Error('bad estimate'); j = JSON.parse(m[0]); (j.items || []).forEach((i) => { i.verified = false; });
  }
  return { items: (j.items || []).map((i) => { const ok = i.verified === true && /\S{4,}/.test(String(i.source || '')); return { name: String(i.name || '').slice(0, 120), cal: r0(i.cal), p: r0(i.p), c: r0(i.c), f: r0(i.f), ...(ok ? { source: String(i.source).slice(0, 200) } : { est: true }) }; }), time: /^\d{1,2}:\d{2}$/.test(j.time || '') ? j.time : null, clarify: j.clarify || null };
}
const ymd = (n = 0) => { const d = new Date(Date.now() + n * 864e5); return pt(d).date; };
const rid = () => crypto.randomUUID().slice(0, 8);

async function act(env, b) {
  const g = await profile(env), today = pt().date, date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : today;
  const reply = async (extra = {}) => { const es = await entries(env, date); return { ok: true, date, entries: es, totals: totals(es), goals: goalsOf(g), now: new Date().toISOString(), ...extra }; };
  switch (b.action) {
    case 'day': {
      const h = b.hint || {}, p = JSON.parse((await env.KV.get('profile')) || '{}'); let ch = false;   // the page passes along weight / goal weight / phone topic so pings track Life OS
      if (+h.weight > 80 && +h.weight < 500 && +h.weight !== p.weight) { p.weight = +h.weight; ch = true; }
      if (+h.goalWeight > 80 && +h.goalWeight < 500 && +h.goalWeight !== p.goalWeight) { p.goalWeight = +h.goalWeight; ch = true; }
      for (const [k, hk, lo, hi] of [['height', 'height', 40, 96], ['age', 'age', 10, 100], ['bf', 'bf', 3, 60]]) if (+h[hk] >= lo && +h[hk] <= hi && +h[hk] !== p[k]) { p[k] = +h[hk]; ch = true; }
      if (/^[\w-]{4,64}$/.test(h.ntfy || '') && h.ntfy !== p.ntfy) { p.ntfy = h.ntfy; ch = true; }
      if (ch) { await env.KV.put('profile', JSON.stringify(p)); Object.assign(g, await profile(env)); }
      return reply();
    }
    case 'log': {
      const text = String(b.text || '').trim().slice(0, 800); if (!text) return { ok: false, error: 'empty' };
      const est = await estimate(env, text);
      if (est.clarify || !est.items.length) return reply({ clarify: est.clarify || 'How much was it?', added: [] });
      const es = await entries(env, date), t = isoFor(date, (/^\d{1,2}:\d{2}$/.test(b.time || '') ? b.time : est.time) || (date === today ? `${String(pt().hh).padStart(2, '0')}:${String(pt().mm).padStart(2, '0')}` : '12:00'));
      const added = est.items.map((i) => ({ id: rid(), t, ...i, src: b.src || 'chat' })); es.push(...added); es.sort((a, c) => a.t.localeCompare(c.t));
      await env.KV.put(dayKey(date), JSON.stringify(es)); return reply({ added });
    }
    case 'add': {   // manual entry from the dashboard form (numbers already known)
      const es = await entries(env, date), n = pt(), t = isoFor(date, /^\d{1,2}:\d{2}$/.test(b.time || '') ? b.time : (date === today ? `${String(n.hh).padStart(2, '0')}:${String(n.mm).padStart(2, '0')}` : '12:00'));
      const e = { id: rid(), t, name: String(b.name || 'Food').slice(0, 120), cal: r0(b.cal), p: r0(b.p), c: r0(b.c), f: r0(b.f), src: 'manual', source: 'entered by you' }; es.push(e); es.sort((a, c) => a.t.localeCompare(c.t));
      await env.KV.put(dayKey(date), JSON.stringify(es)); return reply({ added: [e] });
    }
    case 'update': case 'delete': {
      const es = await entries(env, date), i = es.findIndex((e) => e.id === b.id); if (i < 0) return { ok: false, error: 'notfound' };
      if (b.action === 'delete') es.splice(i, 1); else { const e = es[i]; for (const k of ['cal', 'p', 'c', 'f']) if (b[k] != null) e[k] = r0(b[k]); if (b.name) e.name = String(b.name).slice(0, 120); if (['cal', 'p', 'c', 'f'].some((k) => b[k] != null)) { delete e.est; e.source = 'edited by you'; } if (/^\d{1,2}:\d{2}$/.test(b.time || '')) e.t = isoFor(date, b.time); es.sort((a, c) => a.t.localeCompare(c.t)); }
      await env.KV.put(dayKey(date), JSON.stringify(es)); return reply();
    }
    case 'recheck': {   // re-look-up every entry of a day with real published numbers; unverifiable ones get the estimate tag
      const es = await entries(env, date), out = [];
      for (const e of es) { const r = await estimate(env, e.name).catch(() => null), i = r && r.items[0]; if (i && r.items.length === 1) { e.cal = i.cal; e.p = i.p; e.c = i.c; e.f = i.f; delete e.est; delete e.source; if (i.source) e.source = i.source; else e.est = true; } else { delete e.source; e.est = true; } out.push(e.name); }
      await env.KV.put(dayKey(date), JSON.stringify(es)); return reply({ rechecked: out });
    }
    case 'goals': {
      const p = JSON.parse((await env.KV.get('profile')) || '{}');
      for (const [k, f] of [['calGoal', 'cal'], ['pGoal', 'p'], ['cGoal', 'c'], ['fGoal', 'f'], ['maint', 'maint']]) if (b[f] != null) { const v = r0(b[f]); if (b[f] === '' || v <= 0) delete p[k]; else p[k] = v; }
      if (b.rate != null && b.rate !== '' && Number(b.rate) >= 0 && Number(b.rate) <= 4) { p.rate = Number(b.rate); if (b.cal == null) for (const k of ['calGoal', 'cGoal', 'fGoal']) delete p[k]; if (b.maint == null) delete p.maint; }   // new rate = recompute the day's goals from the math
      for (const [k, lo, hi] of [['height', 40, 96], ['age', 10, 100], ['bf', 3, 60], ['act', 1.1, 2.2]]) if (b[k] != null) { const v = Number(b[k]); if (b[k] === '' || !(v >= lo && v <= hi)) delete p[k]; else p[k] = v; }
      if (b.sex === 'm' || b.sex === 'f') p.sex = b.sex;
      await env.KV.put('profile', JSON.stringify(p)); Object.assign(g, await profile(env)); return reply();
    }
    case 'history': {
      const n = Math.min(60, Math.max(1, +b.days || 14)), days = [];
      for (let i = 0; i < n; i++) { const d = ymd(-i), es = await entries(env, d); if (es.length) days.push({ date: d, ...totals(es), n: es.length }); }
      return { ok: true, days, goals: goalsOf(g) };
    }
    // Strength log for the Health tab workout card (Whoop Strength Trainer style): {date: {sets:{exId:[{w,r}]}, rec, load, strain, muscles}}
    case 'lifts': { const L = JSON.parse((await env.KV.get('lifts')) || '{}'); return { ok: true, lifts: L }; }
    case 'liftsave': {
      const L = JSON.parse((await env.KV.get('lifts')) || '{}'), s = b.session || {}, sets = {};
      for (const [id, arr] of Object.entries(s.sets || {})) if (/^[\w-]{1,24}$/.test(id) && Array.isArray(arr)) sets[id] = arr.slice(0, 20).map((x) => ({ w: Math.max(0, Math.min(2000, +x.w || 0)), r: Math.max(0, Math.min(500, Math.round(+x.r || 0))) })).filter((x) => x.r > 0);
      for (const k of Object.keys(sets)) if (!sets[k].length) delete sets[k];
      // Dec 29 2026, Brad: plain bodyweight dips (no assist weight), dumbbell rows 12 reps at 60 lb total, lunges 60 lb, every round. A phone still on the old page keeps sending the old values, so fix them here too
      if (date === '2026-12-29') { if (sets.b3) { sets.b3 = sets.b3.map((x) => ({ w: 0, r: x.r })); if (s.names) s.names.b3 = 'Dips'; } if (sets.b4) { sets.b4 = sets.b4.map(() => ({ w: 60, r: 12 })); if (s.names) s.names.b4 = 'Dumbbell bent over rows'; } if (sets.b5) sets.b5 = sets.b5.map((x) => ({ w: 60, r: x.r })); }
      // merge by exercise so two devices never wipe each other; only ids in b.clear (logged earlier by this device) are removed
      const prev = L[date] || { sets: {}, names: {} }, ms = { ...(prev.sets || {}), ...sets }, mn = { ...(prev.names || {}) };
      for (const id of Array.isArray(b.clear) ? b.clear : []) { delete ms[id]; delete mn[id]; }
      for (const k of Object.keys(sets)) mn[k] = String((s.names || {})[k] || '').slice(0, 120);
      if (Object.keys(ms).length || +s.kcal > 0) L[date] = { sets: ms, names: mn, rec: String(s.rec || '').slice(0, 12), load: Math.round(+s.load || 0), strain: Math.round((+s.strain || 0) * 10) / 10, muscles: (s.muscles && typeof s.muscles === 'object') ? s.muscles : {}, kcal: Math.max(0, Math.min(5000, Math.round(+s.kcal || 0))), kproj: Math.max(0, Math.min(6000, Math.round(+s.kproj || 0))) }; else delete L[date];
      const keep = Object.keys(L).sort().slice(-180), out = {}; keep.forEach((k) => { out[k] = L[k]; });
      await env.KV.put('lifts', JSON.stringify(out)); return { ok: true, lifts: out };
    }
    // Hand-set 1RMs for the strength profile (estimates are worked out on the page from 'lifts'): {liftKey: {rm, at, name, pair, assist}}
    case 'rm': return { ok: true, manual: JSON.parse((await env.KV.get('onerm')) || '{}') };
    case 'rmsave': {
      const m = b.manual && typeof b.manual === 'object' ? b.manual : {}, out = {};
      for (const [k, v] of Object.entries(m).slice(0, 80)) if (k.length <= 120 && v && +v.rm > 0) out[k] = { rm: Math.min(2000, +v.rm), at: +v.at || Date.now(), name: String(v.name || '').slice(0, 80), pair: !!v.pair, assist: !!v.assist };
      await env.KV.put('onerm', JSON.stringify(out)); return { ok: true, manual: out };
    }
    // Brad's editable workout plan (days, weekdays, rest day, exercises) + named saved workouts. Newest edit wins.
    case 'wkplan': return { ok: true, plan: JSON.parse((await env.KV.get('wkplan')) || 'null') };
    case 'wkplansave': {
      const p = b.plan, j = JSON.stringify(p || null);
      if (!p || typeof p !== 'object' || !Array.isArray(p.days) || !p.days.length || j.length > 200000) return { ok: false, error: 'bad plan' };
      const cur = JSON.parse((await env.KV.get('wkplan')) || 'null');
      if (cur && +cur.at > +p.at) return { ok: true, plan: cur };
      await env.KV.put('wkplan', j); return { ok: true, plan: p };
    }
    case 'testping': { const out = await ping(env, b.kind, !!b.dry); return { ok: true, ...out }; }
    default: return { ok: false, error: 'unknown' };
  }
}

// ---- pings -------------------------------------------------------------------------------------------------------------------------
const lbPerMonth = (deficit) => (deficit * 30) / 3500;
const fmtLb = (x) => (Math.abs(x) < 0.05 ? '0' : Math.abs(x).toFixed(1));
function scenarios(g, eaten) {
  const left = g.cal - eaten.cal, toMaint = g.maint - eaten.cal, rows = [];
  const line = (more, label) => { const d = g.maint - (eaten.cal + more), lb = lbPerMonth(d); return `${label}: ${more > 0 ? `eat ${more} more` : 'eat nothing more'} → ${lb >= 0.05 ? `lose ~${fmtLb(lb)} lb/month` : lb <= -0.05 ? `gain ~${fmtLb(lb)} lb/month` : 'hold your weight'}`; };
  if (toMaint > 0) { rows.push(line(0, 'Nothing')); if (left > 150) rows.push(line(Math.round(left / 2 / 10) * 10, 'Light')); if (left > 0) rows.push(line(Math.max(0, left), 'On plan')); rows.push(`Maintain weight: eat ${toMaint} more`); }
  else rows.push(`Already ${-toMaint} over maintenance today: at this pace you gain ~${fmtLb(lbPerMonth(toMaint))} lb/month.`);
  return rows;
}
async function ping(env, kind, dry) {
  const g = await profile(env), date = pt().date, es = await entries(env, date), t = totals(es), left = { cal: g.cal - t.cal, p: g.p - t.p, c: g.c - t.c, f: g.f - t.f };
  let title, body, tags = 'fork_and_knife';
  const ask = async (s, u) => (await claude(env, s + ' Reply with at most 3 short lines and under 280 characters total, plain text, no markdown, no emoji. No health commentary, warnings or advice about the calorie goal. Real food Brad can eat (home, Costco/Walmart or a normal restaurant). He is a 37-year-old man cutting from 206 to 185 lb, trains hard, likes meat, potatoes, eggs, Greek yogurt.', u, 800)).trim() || Promise.reject(new Error('empty'));
  const nums = `${Math.max(0, left.cal)} cal, ${Math.max(0, left.p)}g protein, ${Math.max(0, left.c)}g carbs, ${Math.max(0, left.f)}g fat`;
  if (kind === 'lunch') { title = 'Lunch idea'; const s = await ask('Suggest ONE lunch (with rough portions and its calories/protein) that fits the remaining macros after leaving room for dinner (about 40% of what is left goes to lunch).', `Eaten so far today: ${t.cal} cal, ${t.p}g P. Goal ${g.cal} cal / ${g.p}g P / ${g.c}g C / ${g.f}g F. Remaining today: ${nums}.`).catch((e) => `[${e.message}] Aim for about ${Math.round(Math.max(0, left.cal) * 0.4)} cal with 40g+ protein.`); body = `Left today: ${nums}.\n${s}`; }
  else if (kind === 'dinner') { title = 'Dinner plan'; const s = await ask('Suggest ONE dinner (rough portions, calories and protein) that uses the allotment below.', `Dinner allotment (everything left today): ${nums}. Eaten so far: ${t.cal} cal, ${t.p}g P.`).catch(() => ''); body = `Dinner allotment: ${nums}.${s ? '\n' + s : ''}`; }
  else if (kind === 'evening') {
    title = 'Anything else today?'; tags = 'bar_chart';
    body = `Today: ${t.cal} cal (goal ${g.cal}), ${t.p}g P, ${t.c}g C, ${t.f}g F. ${left.cal >= 0 ? `${left.cal} cal left.` : `${-left.cal} over.`}\n${scenarios(g, t).join('\n')}\nTell Atlas anything you forgot to log.`;
  } else return { error: 'kind' };
  if (dry) return { title, body };
  if (!g.ntfy) return { title, body, sent: false, error: 'no ntfy topic' };
  let r;   // ntfy.sh rate-limits shared Cloudflare addresses now and then (429): retry a few times
  for (let i = 0; i < 5; i++) { r = await fetch('https://ntfy.sh/' + g.ntfy, { method: 'POST', headers: { Title: title, Tags: tags, Priority: '3' }, body, signal: AbortSignal.timeout(10000) }).catch(() => null); if (r && r.ok) break; await new Promise((x) => setTimeout(x, 1500 * (i + 1))); }
  return { title, body, sent: !!(r && r.ok), status: r ? r.status : 0 };
}
const SLOTS = [['lunch', 11, 30], ['dinner', 16, 30], ['evening', 19, 30]];
async function scheduled(env) {
  const n = pt();
  for (const [kind, h, m] of SLOTS) {
    if (n.hh !== h || n.mm < m || n.mm > m + 28) continue;
    const key = `pinged:${n.date}:${kind}`; if (await env.KV.get(key)) continue;   // crons run every 5 min from :30 to :55; a ping that failed is retried at the next one
    const r = await ping(env, kind, false).catch((e) => ({ error: String(e) })); if (r.sent) await env.KV.put(key, '1', { expirationTtl: 172800 }); await env.KV.put('lastping', JSON.stringify({ at: new Date().toISOString(), kind, sent: r.sent, status: r.status, error: r.error }));
  }
}
export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const u = new URL(req.url); if (req.method === 'GET' && u.pathname === '/health') return J({ ok: true, lastping: JSON.parse((await env.KV.get('lastping')) || 'null') });
    if (req.method !== 'POST' || u.pathname !== '/food') return J({ ok: false }, 404);
    const b = await req.json().catch(() => null); if (!b) return J({ ok: false, error: 'bad' }, 400);
    const viaAtlas = env.SYNC_SECRET && req.headers.get('x-sync-secret') === env.SYNC_SECRET;
    if (!viaAtlas && (!env.AUTH || (await sha(String(b.pw ?? ''))) !== env.AUTH)) return J({ ok: false, error: 'unauthorized' }, 401);
    if (b.action === 'testping' && !viaAtlas) return J({ ok: false, error: 'unauthorized' }, 401);
    try { return J(await act(env, b)); } catch (e) { return J({ ok: false, error: String(e && e.message || e) }, 502); }
  },
  async scheduled(_e, env, ctx) { ctx.waitUntil(scheduled(env)); },
};
