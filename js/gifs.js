// Exercise GIFs from the ExerciseDB free API (no key).
// The GIFs are never stored: we only keep which ExerciseDB exercise matches each of ours
// (Supabase table gif_map, with gif-map.json in the repo as a fallback) and load the GIF live.
const CFG = window.APP_CONFIG || {};
const BASE = (CFG.exerciseDbBase || 'https://oss.exercisedb.dev/api/v1').replace(/\/$/, '');
const DRAFT_KEY = 'uwr-wc27-gifmap-draft';

// Search words written the way ExerciseDB names its exercises. The reviewer approves or rejects.
const QUERY = {
  sq: 'barbell full squat', fsq: 'barbell front squat', sqc: 'barbell clean', pc: 'power clean', hpc: 'hang clean',
  dbss: 'dumbbell single leg split squat', bbss: 'barbell single leg split squat', lun: 'dumbbell lunge', ohl: 'dumbbell overhead lunge',
  kext: 'leg extension', kflx: 'lying leg curl', dl: 'barbell deadlift', bp: 'barbell bench press', inc: 'dumbbell incline bench press',
  bor: 'barbell bent over row', sp: 'barbell seated overhead press', dbsp: 'dumbbell seated shoulder press', pp: 'barbell push press',
  bbc: 'barbell curl', dbc: 'dumbbell biceps curl', ote: 'dumbbell seated triceps extension', dev: 'devil press', frr: 'dumbbell front raise',
  lat: 'dumbbell lateral raise', wpu: 'weighted pull-up', rt: 'russian twist', plk: 'front plank', vup: 'v-up', wab: 'weighted crunch',
  ttb: 'toes to bar', tbd: 'trap bar deadlift', rdl: 'barbell romanian deadlift', slr: 'dumbbell single leg deadlift', ht: 'barbell hip thrust',
  gob: 'dumbbell goblet squat', stp: 'dumbbell step-up', lp: 'leg press', nor: 'nordic hamstring curl', calf: 'dumbbell standing calf raise',
  pj: 'barbell jerk', psn: 'barbell snatch', kbs: 'kettlebell swing', dbsn: 'dumbbell snatch', bxj: 'box jump', brj: 'standing long jump',
  jsq: 'jump squat', plyo: 'clap push up', mbp: 'medicine ball chest pass', mbs: 'medicine ball slam', spr: 'sprint', sled: 'sled push',
  lpd: 'cable lat pulldown', sar: 'dumbbell one arm bent over row', scr: 'cable seated row', dip: 'chest dip', lmp: 'landmine press',
  fp: 'face pull', pal: 'pallof press', wch: 'cable woodchop', dbug: 'dead bug', splk: 'side plank', hlr: 'hanging leg raise', abw: 'wheel rollout',
  suit: 'suitcase carry',
};

let MAP = {};
export async function loadGifMap(client) {
  // Build the new map aside and swap it in once, so a slow request never wipes approved GIFs.
  let m = { ...MAP };
  try { const r = await fetch('gif-map.json', { cache: 'no-cache' }); if (r.ok) m = { ...m, ...(await r.json()) }; } catch { /* offline */ }
  if (client) {
    try {
      const q = client.from('gif_map').select('ex_id, edb_id, name, gif');
      const { data } = await Promise.race([q, new Promise(res => setTimeout(() => res({ data: null }), 8000))]);
      (data || []).forEach(r => { m[r.ex_id] = r.gif ? { id: r.edb_id, name: r.name, gif: r.gif } : null; });
    } catch { /* offline: keep what we have */ }
  }
  try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); if (d) m = { ...m, ...d }; } catch { /* ignore */ }
  MAP = m;
}
export const gifFor = id => (MAP[id] && MAP[id].gif) || null;

export async function isAdmin(client, user) {
  if (!client || !user) return false;
  try { const { data } = await client.from('app_admins').select('user_id').eq('user_id', user.id).maybeSingle(); return !!data; } catch { return false; }
}

const cache = new Map();
// The free API refuses bursts, so requests go one at a time with a gap, and retry with a growing wait.
let chain = Promise.resolve(), last = 0;
const GAP = 900;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function throttledFetch(url) {
  const run = async () => {
    let wait = 3000;
    for (let attempt = 0; attempt < 4; attempt++) {
      const gap = last + GAP - Date.now(); if (gap > 0) await sleep(gap);
      last = Date.now();
      try {
        const r = await fetch(url);
        if (r.status === 429 || r.status >= 500) throw new Error('HTTP ' + r.status);
        return r;
      } catch (e) {
        if (attempt === 3) throw e;
        await sleep(wait); wait *= 2;
      }
    }
  };
  const p = chain.then(run, run); chain = p.catch(() => {}); return p;
}
const norm = x => ({
  id: x.exerciseId || x.id, name: x.name || '', gif: x.gifUrl || x.gif_url || '',
  target: [].concat(x.targetMuscles || x.target || []).join(', '),
  equip: [].concat(x.equipments || x.equipment || []).join(', '),
});
const EQUIP_WORD = { bb: 'barbell', db: 'dumbbell', kb: 'kettlebell' };
function plainQuery(e) {
  let n = e.n.toLowerCase().replace(/,/g, ' ');
  const paren = (n.match(/\(([^)]+)\)/) || [])[1];
  n = n.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (paren) n = `${paren} ${n}`;
  const w = EQUIP_WORD[e.ld]; if (w && !n.includes(w)) n = `${w} ${n}`;
  return n;
}
async function candidates(e) { await loadCatalog(); return rank([QUERY[e.id], plainQuery(e)]); }
// ---- Catalogue: download ExerciseDB's exercise list once (kept in memory only) and match names here. ----
let catalog = null, catalogPromise = null;
export const catalogProgress = { loaded: 0, total: 0, err: '' };
async function getJson(url) {
  const r = await throttledFetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
function loadCatalog(onProgress) {
  if (catalog) return Promise.resolve(catalog);
  if (catalogPromise) return catalogPromise;
  catalogPromise = (async () => {
    const out = [], seen = new Set(), LIMIT = 100;
    let url = `${BASE}/exercises?offset=0&limit=${LIMIT}`, offset = 0;
    for (let page = 0; page < 40 && url; page++) {
      const j = await getJson(url);
      const arr = (Array.isArray(j) ? j : (j.data || j.exercises || [])).map(norm).filter(x => x.id && /^https:\/\//.test(x.gif));
      let fresh = 0;
      arr.forEach(x => { if (!seen.has(x.id)) { seen.add(x.id); out.push(x); fresh++; } });
      const meta = j.metadata || j.meta || {};
      catalogProgress.loaded = out.length; catalogProgress.total = meta.totalExercises || meta.total || 0;
      onProgress && onProgress();
      if (!fresh || arr.length < LIMIT) break;
      if (meta.nextPage && /^https:\/\//.test(meta.nextPage)) url = meta.nextPage;
      else { offset += LIMIT; url = `${BASE}/exercises?offset=${offset}&limit=${LIMIT}`; }
    }
    if (!out.length) throw new Error('ExerciseDB returned no exercises');
    catalog = out; return out;
  })();
  catalogPromise.catch(e => { catalogPromise = null; catalogProgress.err = e.message || String(e); });
  return catalogPromise;
}
const SYN = { lunges: 'lunge', pullup: 'pull up', pushup: 'push up', 'pull-up': 'pull up', 'push-up': 'push up', triceps: 'tricep', biceps: 'bicep', 'step-up': 'step up', situp: 'sit up' };
function toks(t) {
  return t.toLowerCase().replace(/[^a-z0-9\- ]/g, ' ').split(/\s+/).filter(Boolean)
    .flatMap(w => (SYN[w] || w).split(/[ -]/)).map(w => (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w))
    .filter(w => !['the', 'with', 'and', 'on', 'of', 'a'].includes(w));
}
function score(qt, name) {
  const nt = toks(name); if (!nt.length) return 0;
  let s = 0, hit = 0;
  for (const q of qt) {
    if (nt.includes(q)) { s += 3; hit++; }
    else if (nt.some(n => n.startsWith(q) || q.startsWith(n) && n.length > 3)) { s += 1.5; hit++; }
  }
  if (!hit) return 0;
  if (hit === qt.length) s += 3;           // every search word found
  s -= 0.4 * Math.max(0, nt.length - hit); // prefer names without extra words
  return s;
}
function rank(queries, n = 8) {
  const qts = queries.filter(Boolean).map(toks).filter(t => t.length);
  // First query counts fully, later ones (plain exercise name) half, to break ties.
  return catalog.map(c => ({ c, s: qts.reduce((acc, qt, k) => acc + (k ? 0.5 : 1) * score(qt, c.name), 0) }))
    .filter(x => x.s > 2).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.c);
}
// ---------- Quick review screen (#gifs) ----------
export function createReview({ exercises, esc, mount, toast, getClient, getUser }) {
  const st = { filter: 'todo', items: {}, admin: false, started: false, err: '' };
  let draft = {};
  try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null') || {}; } catch { draft = {}; }
  const pool = () => exercises().filter(e => !e.cust);
  const decided = id => Object.prototype.hasOwnProperty.call(MAP, id);

  async function save(id, val) {
    MAP[id] = val;
    if (st.admin) {
      const row = { ex_id: id, edb_id: val ? val.id : null, name: val ? val.name : null, gif: val ? val.gif : null, updated_at: new Date().toISOString() };
      const { error } = await getClient().from('gif_map').upsert(row);
      if (error) { toast('Not saved: ' + error.message); return; }
    } else {
      draft[id] = val; try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* ignore */ }
    }
  }

  async function undo(id) {
    delete MAP[id]; delete draft[id];
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* ignore */ }
    if (st.admin) { const { error } = await getClient().from('gif_map').delete().eq('ex_id', id); if (error) toast('Not undone: ' + error.message); }
  }
  async function loadAll() {
    st.cat = 'loading'; st.err = ''; draw();
    try { await loadCatalog(() => { const el = mount.querySelector('#gq-cat'); if (el) el.textContent = `Loading ExerciseDB's exercise list… ${catalogProgress.loaded}${catalogProgress.total ? ' of ' + catalogProgress.total : ''}`; }); }
    catch (err) { st.cat = 'error'; st.err = err.message || String(err); draw(); return; }
    st.cat = 'ready';
    pool().forEach(e => {
      const it = st.items[e.id] = { list: rank([QUERY[e.id], plainQuery(e)]), i: 0 };
      const cur = MAP[e.id]; if (cur) { const k = it.list.findIndex(c => c.id === cur.id); if (k >= 0) it.i = k; else it.list.unshift(cur); }
    });
    draw();
  }

  function cardHtml(e) {
    const it = st.items[e.id] || { list: [], i: 0, waiting: true };
    const search = st.cat === 'ready' ? `<form class="row gq-s" data-gs="${e.id}" style="margin-top:8px;gap:6px"><input type="text" placeholder="Search, e.g. split squat" aria-label="Search ExerciseDB for ${esc(e.n)}" style="flex:1;min-width:0;min-height:40px"><button class="btn" style="min-height:40px">Find</button></form>` : '';
    const c = it.list[it.i], d = decided(e.id), cur = MAP[e.id];
    const status = d ? `${cur ? '<span class="pill ok">Approved</span>' : '<span class="pill">No GIF</span>'} <button class="btn ghost" data-g="undo" data-v="${e.id}" style="min-height:36px;padding:4px 12px">Undo</button>` : '';
    let body;
    if (it.waiting) body = '<div class="gq-img"><span class="mute small">Waiting for the exercise list…</span></div>';
    else if (it.loading) body = '<div class="gq-img"><span class="mute small">Looking for a match…</span></div>';
    else if (it.err) body = `<div class="gq-img"><span class="small" style="color:var(--warn);text-align:center">ExerciseDB didn't answer.<br><button class="btn" data-g="retry" data-v="${e.id}" style="margin-top:8px">Try again</button></span></div>`;
    else if (!c) body = '<div class="gq-img"><span class="mute small">No match. Try the search box.</span></div>';
    else body = `<div class="gq-img"><img src="${esc(c.gif)}" alt="${esc(c.name)}" loading="lazy"></div><p class="small" style="margin:6px 0 0"><b style="text-transform:capitalize">${esc(c.name)}</b><br><span class="mute">${esc(c.equip)}${c.target ? ' · ' + esc(c.target) : ''} · ${it.i + 1}/${it.list.length}</span></p>`;
    const btns = it.waiting || it.loading || it.err ? '' : c
      ? `<div class="gq-btns"><button class="btn pri" data-g="ok" data-v="${e.id}" aria-label="Correct">✓</button><button class="btn" data-g="no" data-v="${e.id}">✗ Next</button><button class="btn ghost" data-g="none" data-v="${e.id}">None fit</button></div>`
      : `<div class="gq-btns"><button class="btn ghost" data-g="none" data-v="${e.id}">Keep photos</button></div>`;
    return `<div class="card gq" id="gq-${e.id}"><div class="row" style="justify-content:space-between;gap:6px"><h3 style="font-size:19px">${esc(e.n)}</h3>${status}</div>${body}${btns}${search}</div>`;
  }
  function drawCard(id) { const el = mount.querySelector('#gq-' + id); const e = pool().find(x => x.id === id); if (el && e) el.outerHTML = cardHtml(e); drawHead(); }
  function drawHead() {
    const p = pool(), done = p.filter(e => decided(e.id)).length, h = mount.querySelector('#gq-head');
    if (h) h.textContent = `${done} of ${p.length} decided`;
  }
  function draw() {
    const p = pool();
    const shown = p.filter(e => st.filter === 'all' || (st.filter === 'todo' ? !decided(e.id) : decided(e.id)));
    mount.innerHTML = `<div class="wrap"><section class="sec"><h2 style="font-size:36px">Exercise GIFs</h2>
<p class="mute">Tap <b>✓</b> if the GIF shows the exercise, <b>✗ Next</b> to see another option, or <b>None fit</b> to keep the photos.${st.admin ? ' Each answer goes live for the whole team straight away.' : ' You are not signed in, so your answers are saved in this browser. When you finish, tap <b>Copy my answers</b> and paste them to Claude.'}</p>
<div class="row"><b id="gq-head"></b>${st.admin ? '' : '<button class="btn pri" data-g="copy">Copy my answers</button><button class="btn danger" data-g="clear">Clear all my answers</button>'}<a class="btn ghost" href="#" data-g="leave" style="display:inline-flex;align-items:center;text-decoration:none;color:var(--ink)">Back to app</a></div>
${st.cat === 'loading' ? '<p class="small mute" id="gq-cat" style="margin:10px 0 0">Loading ExerciseDB\'s exercise list…</p>' : st.cat === 'error' ? `<p class="small" style="color:var(--warn);margin:10px 0 0">Couldn\'t load ExerciseDB\'s exercise list (${esc(st.err)}). <button class="btn" data-g="reload">Try again</button></p>` : ''}
<div class="tabs" style="margin-top:12px">${[['todo', 'To review'], ['done', 'Decided'], ['all', 'All']].map(f => `<button data-g="f" data-v="${f[0]}" aria-pressed="${st.filter === f[0]}">${f[1]}</button>`).join('')}</div></section>
<div class="gq-grid">${shown.map(cardHtml).join('') || '<p class="mute">All done here. The guides now show the approved GIFs.</p>'}</div></div>`;
    drawHead();
  }

  mount.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-g]'); if (!b) return;
    const g = b.dataset.g, id = b.dataset.v; if (b.tagName === 'A') ev.preventDefault();
    if (g === 'leave') { location.hash = ''; return; }
    if (g === 'reload') { loadAll(); return; }
    if (g === 'f') { st.filter = id; draw(); return; }
    if (g === 'undo') { await undo(id); toast('Undone'); if (st.filter === 'done') { const el = mount.querySelector('#gq-' + id); if (el) el.remove(); drawHead(); } else drawCard(id); return; }
    if (g === 'clear') {
      if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Tap again to clear'; setTimeout(() => { b.dataset.sure = ''; b.textContent = 'Clear all my answers'; }, 4000); return; }
      Object.keys(draft).forEach(k => delete MAP[k]); draft = {};
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      toast('All your answers cleared'); st.filter = 'todo'; draw(); return;
    }
    if (g === 'copy') {
      const ans = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v ? v.id : null]));
      const txt = 'GIF answers: ' + JSON.stringify(ans);
      try { await navigator.clipboard.writeText(txt); toast(`Copied ${Object.keys(ans).length} answers`); }
      catch { prompt('Copy this text:', txt); }
      return;
    }
    const it = st.items[id];
    if (g === 'ok' && it && it.list[it.i]) { const c = it.list[it.i]; await save(id, { id: c.id, name: c.name, gif: c.gif }); toast('Approved'); hideOrRedraw(id); }
    else if (g === 'none') { await save(id, null); toast('Keeping photos and cues'); hideOrRedraw(id); }
    else if (g === 'retry') { const e = pool().find(x => x.id === id); const it2 = st.items[id] = { list: [], i: 0, loading: true, err: '' }; drawCard(id); try { it2.list = await candidates(e); } catch (err) { it2.err = err.message || String(err); } it2.loading = false; drawCard(id); return; }
    else if (g === 'no' && it) { if (it.i < it.list.length - 1) { it.i++; drawCard(id); } else { toast('No more suggestions. Try the search box.'); it.i = 0; drawCard(id); } }
  });
  mount.addEventListener('submit', ev => {
    const f = ev.target.closest('[data-gs]'); if (!f) return; ev.preventDefault();
    const id = f.dataset.gs, q = f.querySelector('input').value.trim(); if (!q || !catalog) return;
    const list = rank([q], 12); st.items[id] = { list, i: 0 }; drawCard(id);
    if (!list.length) toast('Nothing found. Try one word, e.g. "lunge".');
  });
  function hideOrRedraw(id) { if (st.filter === 'todo') { const el = mount.querySelector('#gq-' + id); if (el) el.remove(); drawHead(); } else drawCard(id); }

  return {
    async show() {
      try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null') || {}; } catch { draft = {}; }
      MAP = { ...MAP, ...draft };
      st.admin = await isAdmin(getClient(), getUser());
      draw();
      if (!st.started) { st.started = true; loadAll(); }
    },
  };
}
