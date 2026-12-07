// Exercise GIFs from the ExerciseDB free API (no key).
// The GIFs are never stored: the app only keeps which ExerciseDB exercise matches each of ours
// (gif-map.json in the repo) and loads the GIF live from ExerciseDB.
const CFG = window.APP_CONFIG || {};
const BASE = (CFG.exerciseDbBase || 'https://oss.exercisedb.dev/api/v1').replace(/\/$/, '');
const DRAFT_KEY = 'uwr-wc27-gifmap-draft';

let MAP = {};
export async function loadGifMap() {
  try {
    const r = await fetch('gif-map.json', { cache: 'no-cache' });
    if (r.ok) MAP = await r.json();
  } catch { /* offline: guides fall back to photos */ }
  // While reviewing, the reviewer's own draft wins so they can preview it.
  try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); if (d) MAP = { ...MAP, ...d }; } catch { /* ignore */ }
}
export const gifFor = id => (MAP[id] && MAP[id].gif) || null;

const cache = new Map();
const norm = x => ({
  id: x.exerciseId || x.id,
  name: x.name || '',
  gif: x.gifUrl || x.gif_url || '',
  target: [].concat(x.targetMuscles || x.target || []).join(', '),
  equip: [].concat(x.equipments || x.equipment || []).join(', '),
});
// Tries the documented search endpoint first, then the list endpoint with a search filter.
export async function searchExercises(q) {
  const key = q.trim().toLowerCase();
  if (cache.has(key)) return cache.get(key);
  const enc = encodeURIComponent(key);
  const urls = [`${BASE}/exercises/search?q=${enc}&limit=10&threshold=0.4`, `${BASE}/exercises?search=${enc}&limit=10`];
  let lastErr = null;
  for (const u of urls) {
    try {
      const r = await fetch(u);
      if (!r.ok) { lastErr = new Error(`HTTP ${r.status}`); continue; }
      const j = await r.json();
      const arr = Array.isArray(j) ? j : (j.data || j.exercises || []);
      const out = arr.map(norm).filter(x => x.id && x.gif);
      if (out.length) { cache.set(key, out); return out; }
    } catch (e) { lastErr = e; }
  }
  if (lastErr) throw lastErr;
  cache.set(key, []); return [];
}

const EQUIP_WORD = { bb: 'barbell', db: 'dumbbell', kb: 'kettlebell' };
// "Bulgarian split squat (dumbbell)" -> "dumbbell bulgarian split squat"
export function suggestQuery(e) {
  let n = e.n.toLowerCase().replace(/,/g, ' ');
  const paren = (n.match(/\(([^)]+)\)/) || [])[1];
  n = n.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (paren) n = `${paren} ${n}`;
  const w = EQUIP_WORD[e.ld];
  if (w && !n.includes(w) && !n.includes('trap')) n = `${w} ${n}`;
  return n;
}

// ---------- Review screen (open with #gifs) ----------
export function createReview({ exercises, esc, mount, toast }) {
  let draft = {};
  try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null') || { ...MAP }; } catch { draft = { ...MAP }; }
  const st = { filter: 'todo', cur: null, q: '', list: [], i: 0, loading: false, err: '' };
  const saveDraft = () => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* ignore */ } MAP = { ...MAP, ...draft }; };
  const decided = id => Object.prototype.hasOwnProperty.call(draft, id);
  const pool = () => exercises().filter(e => !e.cust);

  async function open(id) {
    const e = pool().find(x => x.id === id); if (!e) return;
    st.cur = id; st.q = suggestQuery(e); st.i = 0;
    await run();
  }
  async function run() {
    st.loading = true; st.err = ''; st.list = []; draw();
    try { st.list = await searchExercises(st.q); } catch (e) { st.err = e.message || String(e); }
    // If this exercise already has a choice, start on it.
    const prev = draft[st.cur]; if (prev) { const k = st.list.findIndex(x => x.id === prev.id); if (k >= 0) st.i = k; }
    st.loading = false; draw();
  }
  function nextTodo() {
    const p = pool(), k = p.findIndex(e => e.id === st.cur);
    const nx = p.slice(k + 1).concat(p.slice(0, k)).find(e => !decided(e.id));
    if (nx) open(nx.id); else { st.cur = null; draw(); toast('All exercises decided. Download the file.'); }
  }
  function decide(val) { draft[st.cur] = val; saveDraft(); toast(val ? 'Saved' : 'Marked as no GIF'); nextTodo(); }

  function draw() {
    const p = pool(), done = p.filter(e => decided(e.id)).length;
    const shown = p.filter(e => st.filter === 'all' || (st.filter === 'todo' ? !decided(e.id) : decided(e.id)));
    const e = p.find(x => x.id === st.cur), c = st.list[st.i];
    let h = `<div class="wrap"><section class="sec"><h2 style="font-size:36px">Match exercise GIFs</h2>
<p class="mute">For each exercise the app suggests an ExerciseDB GIF found by name. You decide if it's right; if not, look at the next suggestion or change the search words. When you finish, download <b>gif-map.json</b> and commit it to the repo. Teammates never see this screen.</p>
<p><b>${done} of ${p.length}</b> decided</p>
<div class="row"><button class="btn pri" data-g="export">Download gif-map.json</button><button class="btn ghost" data-g="copy">Copy JSON</button><a class="btn ghost" href="#" data-g="leave" style="display:inline-flex;align-items:center;text-decoration:none;color:var(--ink)">Back to app</a></div></section>`;
    if (e) {
      h += `<section class="card" style="margin-top:8px"><div class="row" style="justify-content:space-between"><h3>${esc(e.n)}</h3>${decided(e.id) ? `<span class="pill ok">${draft[e.id] ? 'Matched' : 'No GIF'}</span>` : ''}</div>
<form data-g="search" class="row" style="margin:10px 0"><input id="gq" type="text" value="${esc(st.q)}" style="flex:1" aria-label="Search words"><button class="btn">Search</button></form>`;
      if (st.loading) h += `<p class="mute">Searching ExerciseDB…</p>`;
      else if (st.err) h += `<p style="color:var(--warn)">Couldn't reach ExerciseDB from this browser (${esc(st.err)}). Check your connection and try again.</p>`;
      else if (!c) h += `<p class="mute">No results for these words. Try fewer or different words, for example only the movement name.</p><button class="btn" data-g="none">No good GIF for this one</button>`;
      else h += `<div style="background:#fff;border-radius:12px;display:grid;place-items:center;min-height:260px;margin-bottom:10px"><img src="${esc(c.gif)}" alt="${esc(c.name)}" style="max-width:100%;max-height:320px"></div>
<p style="margin:0"><b style="text-transform:capitalize">${esc(c.name)}</b></p><p class="small mute" style="margin:2px 0 10px">${esc(c.target)}${c.equip ? ' · ' + esc(c.equip) : ''} · suggestion ${st.i + 1} of ${st.list.length}</p>
<div class="row"><button class="btn pri" data-g="ok">✓ Correct</button><button class="btn" data-g="next" ${st.i >= st.list.length - 1 ? 'disabled' : ''}>Next suggestion</button><button class="btn ghost" data-g="prev" ${st.i === 0 ? 'disabled' : ''}>Previous</button><button class="btn danger" data-g="none">No good GIF</button></div>`;
      h += `<p class="small mute" style="margin:12px 0 0"><a href="#" data-g="skip">Skip for now</a></p></section>`;
    }
    h += `<section class="sec"><div class="tabs">${[['todo', 'To do'], ['done', 'Decided'], ['all', 'All']].map(f => `<button data-g="f" data-v="${f[0]}" aria-pressed="${st.filter === f[0]}">${f[1]}</button>`).join('')}</div><div style="margin-top:8px">`;
    h += shown.map(x => `<div class="item"><span><b>${esc(x.n)}</b><br><span class="small mute">${decided(x.id) ? (draft[x.id] ? 'Matched: ' + esc(draft[x.id].name) : 'No GIF') : 'Not decided'}</span></span><button class="btn ghost" data-g="open" data-v="${x.id}">${decided(x.id) ? 'Change' : 'Review'}</button></div>`).join('') || '<p class="mute">Nothing here.</p>';
    h += `</div></section></div>`;
    mount.innerHTML = h;
  }

  mount.addEventListener('click', ev => {
    const b = ev.target.closest('[data-g]'); if (!b || b.tagName === 'FORM') return;
    const g = b.dataset.g; if (b.tagName === 'A') ev.preventDefault();
    const c = st.list[st.i];
    if (g === 'open') open(b.dataset.v);
    else if (g === 'f') { st.filter = b.dataset.v; draw(); }
    else if (g === 'next') { st.i++; draw(); }
    else if (g === 'prev') { st.i--; draw(); }
    else if (g === 'ok' && c) decide({ id: c.id, name: c.name, gif: c.gif });
    else if (g === 'none') decide(null);
    else if (g === 'skip') nextTodo();
    else if (g === 'leave') { location.hash = ''; }
    else if (g === 'export') {
      const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'gif-map.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } else if (g === 'copy') navigator.clipboard?.writeText(JSON.stringify(draft, null, 2)).then(() => toast('Copied'), () => toast('Copy failed'));
  });
  mount.addEventListener('submit', ev => {
    if (!ev.target.matches('[data-g=search]')) return;
    ev.preventDefault(); st.q = mount.querySelector('#gq').value; st.i = 0; run();
  });

  return {
    show() {
      const first = pool().find(e => !decided(e.id));
      if (first && !st.cur) open(first.id); else draw();
    },
  };
}
