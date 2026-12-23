// Offline-first store.
// Every change is saved on the phone first (localStorage), queued in an outbox,
// and pushed to Supabase when the player is signed in and online.
// Conflicts are resolved "last write wins" using each row's updated_at.
import { DEF_PROG, EQ } from './data.js';

const CFG = window.APP_CONFIG || {};
const ANON_KEY = 'uwr-wc27-v1';
const keyFor = uid => (uid ? `${ANON_KEY}:${uid}` : ANON_KEY);
const now = () => new Date().toISOString();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));

export const fresh = () => ({
  v: 2, owner: null, settingsUpdatedAt: null,
  equip: EQ.map(e => e[0]), prog: JSON.parse(JSON.stringify(DEF_PROG)), ratios: {}, maxes: {}, custom: [],
  tpl: { acc: { n: 4, s: [] }, trf: { n: 4, s: [] }, rea: { n: 4, s: [] }, tap: { n: 2, s: [] } },
  weeks: {}, // week number -> its own sessions; weeks not listed use their phase plan
  tests: [], logs: [], outbox: [], cursor: {}, lastSync: null,
});

const SETTINGS_FIELDS = ['equip', 'prog', 'ratios', 'maxes', 'custom', 'tpl', 'weeks', 'coachFrom', 'coachVer'];

// Upgrade data from the first version (artifact) to this one.
function upgrade(s) {
  if (!s || typeof s !== 'object') return fresh();
  const out = { ...fresh(), ...s };
  if (s.v === 1) {
    out.v = 2;
    out.settingsUpdatedAt = now();
    const t = now();
    out.logs = (s.logs || []).map(l => ({ ...l, id: UUID_RE.test(l.id) ? l.id : uuid(), updated_at: t }));
    out.tests = (s.tests || []).map(x => ({ ...x, id: UUID_RE.test(x.id) ? x.id : uuid(), updated_at: t }));
    out.outbox = [];
  }
  return out;
}

function readLocal(uid) {
  try { const raw = localStorage.getItem(keyFor(uid)); return raw ? upgrade(JSON.parse(raw)) : null; } catch { return null; }
}

export const store = {
  S: readLocal(null) || fresh(),
  user: null,
  client: null,
  status: 'local', // local | syncing | synced | offline | error | unconfigured
  error: '',
  demo: false,
  listeners: new Set(),
  cloudEnabled: !!(CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase),
};

const emit = () => store.listeners.forEach(f => f());
export const onStoreChange = f => store.listeners.add(f);

function persist() {
  if (store.demo) return;
  try { localStorage.setItem(keyFor(store.S.owner), JSON.stringify(store.S)); } catch { /* storage full or blocked */ }
}

function enqueue(t, id) {
  const ob = store.S.outbox;
  if (!ob.some(o => o.t === t && o.id === id)) ob.push({ t, id });
}

// ---------- Public mutations ----------
export const L = () => store.S.logs.filter(x => !x.deleted);
export const T = () => store.S.tests.filter(x => !x.deleted);

export function saveSettings() {
  if (store.demo) return;
  store.S.settingsUpdatedAt = now();
  enqueue('settings', 'me');
  persist(); scheduleSync();
}
export function putLog(log) {
  if (store.demo) return;
  const row = { ...log, id: log.id && UUID_RE.test(log.id) ? log.id : uuid(), deleted: false, updated_at: now() };
  const i = store.S.logs.findIndex(l => l.id === row.id);
  if (i >= 0) store.S.logs[i] = row; else store.S.logs.push(row);
  enqueue('logs', row.id); persist(); scheduleSync();
  return row;
}
export function delLog(id) {
  const l = store.S.logs.find(x => x.id === id); if (!l) return;
  l.deleted = true; l.updated_at = now(); enqueue('logs', id); persist(); scheduleSync();
}
export function putTest(t) {
  if (store.demo) return;
  const row = { ...t, id: t.id && UUID_RE.test(t.id) ? t.id : uuid(), deleted: false, updated_at: now() };
  const i = store.S.tests.findIndex(x => x.id === row.id);
  if (i >= 0) store.S.tests[i] = row; else store.S.tests.push(row);
  enqueue('tests', row.id); persist(); scheduleSync();
}
export function delTest(id) {
  const t = store.S.tests.find(x => x.id === id); if (!t) return;
  t.deleted = true; t.updated_at = now(); enqueue('tests', id); persist(); scheduleSync();
}
export function eraseAll() {
  const S = store.S;
  S.logs.forEach(l => { if (!l.deleted) { l.deleted = true; l.updated_at = now(); enqueue('logs', l.id); } });
  S.tests.forEach(t => { if (!t.deleted) { t.deleted = true; t.updated_at = now(); enqueue('tests', t.id); } });
  const f = fresh(); SETTINGS_FIELDS.forEach(k => { S[k] = f[k]; });
  saveSettings();
}
// Merge a backup file (from the artifact version or this one) into the current data.
export function importBackup(d) {
  const src = upgrade(d);
  SETTINGS_FIELDS.forEach(k => { if (src[k]) store.S[k] = src[k]; });
  saveSettings();
  src.logs.filter(l => !l.deleted).forEach(l => putLog(l));
  src.tests.filter(t => !t.deleted).forEach(t => putTest(t));
  emit();
}
export const exportBackup = () => JSON.stringify({ ...store.S, outbox: [], cursor: {}, owner: null });

// ---------- Supabase sync ----------
const toDb = {
  logs: l => ({ id: l.id, user_id: store.user.id, wk: l.wk, sid: l.sid, ph: l.ph, date: l.date, wod: l.wod || null, wkg: l.wkg ?? null, items: l.items || [], deleted: !!l.deleted, updated_at: l.updated_at }),
  tests: t => ({ id: t.id, user_id: store.user.id, lift: t.lift, kg: t.kg, wk: t.wk, date: t.date, deleted: !!t.deleted, updated_at: t.updated_at }),
};
const fromDb = {
  logs: r => ({ id: r.id, wk: r.wk, sid: r.sid, ph: r.ph, date: r.date, wod: r.wod, wkg: r.wkg === null ? null : Number(r.wkg), items: r.items || [], deleted: r.deleted, updated_at: r.updated_at }),
  tests: r => ({ id: r.id, lift: r.lift, kg: Number(r.kg), wk: r.wk, date: r.date, deleted: r.deleted, updated_at: r.updated_at }),
};

let timer = null, running = false, again = false;
function scheduleSync(delay = 1200) {
  if (!store.user) return;
  clearTimeout(timer); timer = setTimeout(sync, delay);
}
const setStatus = (s, e = '') => { store.status = s; store.error = e; emit(); };

export async function sync() {
  if (!store.client || !store.user || store.demo) return;
  if (!navigator.onLine) { setStatus('offline'); return; }
  if (running) { again = true; return; }
  running = true; setStatus('syncing');
  try {
    await push();
    await pull();
    store.S.lastSync = now(); persist();
    setStatus('synced');
  } catch (e) {
    setStatus(navigator.onLine ? 'error' : 'offline', e?.message || String(e));
  } finally {
    running = false;
    if (again) { again = false; scheduleSync(200); }
  }
}

async function push() {
  const S = store.S, db = store.client;
  const batch = S.outbox.slice();
  if (!batch.length) return;
  const sent = [];
  // settings
  if (batch.some(o => o.t === 'settings')) {
    const data = {}; SETTINGS_FIELDS.forEach(k => { data[k] = S[k]; });
    const stamp = S.settingsUpdatedAt;
    const { error } = await db.from('settings').upsert({ user_id: store.user.id, data, updated_at: stamp });
    if (error) throw error;
    sent.push({ t: 'settings', id: 'me', stamp });
  }
  for (const t of ['logs', 'tests']) {
    const rows = batch.filter(o => o.t === t).map(o => S[t].find(x => x.id === o.id)).filter(Boolean);
    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200);
      const { error } = await db.from(t).upsert(chunk.map(toDb[t]));
      if (error) throw error;
      chunk.forEach(r => sent.push({ t, id: r.id, stamp: r.updated_at }));
    }
  }
  // Only clear items that did not change again while we were sending.
  S.outbox = S.outbox.filter(o => {
    const s = sent.find(x => x.t === o.t && x.id === o.id); if (!s) return true;
    const cur = o.t === 'settings' ? S.settingsUpdatedAt : (S[o.t].find(x => x.id === o.id) || {}).updated_at;
    return cur !== s.stamp;
  });
}

async function pull() {
  const S = store.S, db = store.client;
  for (const t of ['logs', 'tests']) {
    let more = true;
    while (more) {
      let q = db.from(t).select('*').order('synced_at', { ascending: true }).limit(500);
      if (S.cursor[t]) q = q.gt('synced_at', S.cursor[t]);
      const { data, error } = await q; if (error) throw error;
      for (const r of data) {
        const row = fromDb[t](r), i = S[t].findIndex(x => x.id === row.id);
        if (i < 0) S[t].push(row);
        else if (row.updated_at > S[t][i].updated_at) S[t][i] = row;
        else if (row.updated_at < S[t][i].updated_at) enqueue(t, row.id);
        S.cursor[t] = r.synced_at;
      }
      more = data.length === 500;
    }
  }
  const { data: st, error } = await db.from('settings').select('*').maybeSingle();
  if (error) throw error;
  if (st && (!S.settingsUpdatedAt || st.updated_at > S.settingsUpdatedAt)) {
    SETTINGS_FIELDS.forEach(k => { if (st.data && st.data[k] !== undefined) S[k] = st.data[k]; });
    S.settingsUpdatedAt = st.updated_at;
  } else if (S.settingsUpdatedAt && (!st || st.updated_at < S.settingsUpdatedAt)) {
    enqueue('settings', 'me');
  }
  if (S.outbox.length) await push();
}

// Switch the local data to the signed-in player (or back to "not signed in").
function adoptUser(user) {
  store.user = user;
  if (!user) {
    store.S = readLocal(null) || fresh();
    setStatus(store.cloudEnabled ? 'local' : 'unconfigured');
    return;
  }
  const mine = readLocal(user.id);
  if (mine) { store.S = mine; }
  else {
    // First sign-in on this phone: move what was saved before signing in into the account.
    const anon = readLocal(null) || fresh();
    anon.owner = user.id; anon.cursor = {}; anon.outbox = [];
    anon.logs.forEach(l => anon.outbox.push({ t: 'logs', id: l.id }));
    anon.tests.forEach(x => anon.outbox.push({ t: 'tests', id: x.id }));
    if (anon.settingsUpdatedAt) anon.outbox.push({ t: 'settings', id: 'me' });
    store.S = anon;
    try { localStorage.removeItem(ANON_KEY); } catch { /* ignore */ }
  }
  store.S.owner = user.id;
  persist(); emit(); sync();
}

export async function initCloud() {
  if (!store.cloudEnabled) { setStatus('unconfigured'); return; }
  store.client = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  const { data } = await store.client.auth.getSession();
  adoptUser(data.session ? data.session.user : null);
  store.client.auth.onAuthStateChange((_ev, session) => {
    const u = session ? session.user : null;
    if ((u && u.id) !== (store.user && store.user.id)) adoptUser(u);
  });
  window.addEventListener('online', () => sync());
  window.addEventListener('offline', () => setStatus('offline'));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
}
// ---------- Auth: Sign in with Google (redirects to Google and back) ----------
export async function signInWithGoogle() {
  const { error } = await store.client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw error;
}
export async function signOut() {
  await sync();
  await store.client.auth.signOut();
}
