// Exercise animations drawn in code: a jointed side-view figure posed by keyframes.
// Each keyframe gives points (ankle A, hip H, shoulder S, hand W, optional second leg A2 / arm W2)
// and the engine works out knees and elbows, keeping limb lengths fixed.

const L = { shin: 44, thigh: 46, torso: 58, ua: 34, fa: 32 };
const C = {
  skin: '#e8bb94', skinB: '#cf9f78', shirt: '#8fd0aa', shirtD: '#5fae83', short: '#2f6b47', shortB: '#244f37',
  shoe: '#1d2b23', hair: '#3a2a1e', iron: '#33403a', bar: '#59645e', bench: '#a3ada8', floor: '#b9c9be', cable: '#7d8a83',
};
const HINT = { f: [1, 0], b: [-1, 0], u: [0, -1], d: [0, 1] };
const f1 = n => n.toFixed(1);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = v => Math.hypot(v[0], v[1]);
const unit = v => { const l = len(v) || 1; return [v[0] / l, v[1] / l]; };
const along = (p, l, a) => [p[0] + l * Math.cos(a * Math.PI / 180), p[1] + l * Math.sin(a * Math.PI / 180)];
const ease = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

// Two-bone IK from root towards target; returns [joint, end]. Hint picks the bend side.
function ik(root, target, l1, l2, hint, side, out, key) {
  const v = sub(target, root), d = Math.min(Math.max(len(v), Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.01);
  const base = Math.atan2(v[1], v[0]);
  const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const j1 = [root[0] + l1 * Math.cos(base + a), root[1] + l1 * Math.sin(base + a)];
  const j2 = [root[0] + l1 * Math.cos(base - a), root[1] + l1 * Math.sin(base - a)];
  const h = HINT[hint] || HINT.d;
  // side (+1/-1) fixes which way the joint bends; joints are hinges, so it stays the same for a whole exercise.
  const j = side ? (side > 0 ? j1 : j2) : ((j1[0] * h[0] + j1[1] * h[1]) >= (j2[0] * h[0] + j2[1] * h[1]) ? j1 : j2);
  if (out) out[key] = (out[key] || 0) + (j === j1 ? 1 : -1) * (l1 + l2 - d);
  const e = along(j, l2, Math.atan2(target[1] - j[1], target[0] - j[0]) * 180 / Math.PI);
  return [j, e];
}

const ln = (a, b, w, c) => `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
const ci = (p, r, c) => `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${r}" fill="${c}"/>`;
const rect = (x, y, w, h, c, rx = 3) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${c}"/>`;

// ---------- props ----------
const plate = (p, r = 16) => ci(p, r, C.iron) + ci(p, 4.5, C.bar);
const db = p => `<rect x="${f1(p[0] - 11)}" y="${f1(p[1] - 4)}" width="22" height="8" rx="2" fill="${C.bar}"/>` + rect(f1(p[0] - 13), f1(p[1] - 7), 6, 14, C.iron, 2) + rect(f1(p[0] + 7), f1(p[1] - 7), 6, 14, C.iron, 2);
const kb = (p, dir = 90) => { const b = along(p, 13, dir); return `<circle cx="${f1(along(p, 4, dir)[0])}" cy="${f1(along(p, 4, dir)[1])}" r="6" fill="none" stroke="${C.iron}" stroke-width="3"/>` + ci(b, 11, C.iron); };
const ball = (p, r = 12) => ci(p, r, '#c98b5a') + `<path d="M${f1(p[0] - r)} ${f1(p[1])} h${2 * r}" stroke="#a46d42" stroke-width="2"/>`;
const floor = (y = 200, x1 = 0, x2 = 260) => `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${C.floor}" stroke-width="2"/>`;
const bench = (x, y, w, h = 38) => rect(x, y, w, 9, C.bench) + rect(x + 10, y + 9, 7, h, C.bench, 1) + rect(x + w - 17, y + 9, 7, h, C.bench, 1);
const box = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="none" stroke="${C.bench}" stroke-width="4"/>`;
const bar = (x1, x2, y) => ln([x1, y], [x2, y], 5, C.bar);
const post = (x, y1, y2) => ln([x, y1], [x, y2], 6, C.bench);
const cable = (a, b) => ln(a, b, 2, C.cable);
const backBar = J => { const u = unit(sub(J.S, J.H)), back = [u[1], -u[0]]; return [J.S[0] - u[0] * 6 + back[0] * 13, J.S[1] - u[1] * 6 + back[1] * 13]; };
const frontRack = J => { const u = unit(sub(J.S, J.H)), back = [u[1], -u[0]]; return [J.S[0] - u[0] * 3 - back[0] * 10, J.S[1] - u[1] * 3 - back[1] * 10]; };

// ---------- the figure ----------
function figure(p, ex, out) {
  const A = p.A, hint = p.kh || 'f';
  const [K, H] = ik(A, p.H, L.shin, L.thigh, hint, p._k, out, '_k');
  const S = (() => { const u = unit(sub(p.S, H)); return [H[0] + u[0] * L.torso, H[1] + u[1] * L.torso]; })();
  const J = { A, K, H, S };
  if (ex.handsAt) { const t = ex.handsAt(J, p); p = { ...p, W: t[0], W2: t[1] || t[0] }; }
  // Hands passing right by the shoulder travel slightly in front of the face, like a real bar path.
  const fwd = (() => { const u = unit(sub(S, H)); return [-u[1], u[0]]; })();
  const clear = w => { if (!w) return w; const k = Math.max(0, 1 - len(sub(w, S)) / 26); return [w[0] + fwd[0] * 20 * k * k, w[1] + fwd[1] * 20 * k * k]; };
  p = { ...p, W: clear(p.W), W2: clear(p.W2) };
  let E, W;
  if (p.ua !== undefined) { E = along(S, L.ua, p.ua); W = along(E, L.fa, p.fa ?? p.ua); } else[E, W] = ik(S, p.W || along(S, 66, 90), L.ua, L.fa, p.eh || 'd', p._e, out, '_e');
  let E2 = E, W2 = W;
  if (p.ua2 !== undefined) { E2 = along(S, L.ua, p.ua2); W2 = along(E2, L.fa, p.fa2 ?? p.ua2); } else if (p.W2)[E2, W2] = ik(S, p.W2, L.ua, L.fa, p.eh2 || p.eh || 'd', p._e2, out, '_e2');
  let K2 = K, A2 = A;
  if (p.A2)[K2, A2] = ik(H, p.A2, L.thigh, L.shin, p.kh2 || hint, p._k2, out, '_k2');
  Object.assign(J, { E, W, E2, W2, K2, A2 });
  const foot = (a, fd) => ln(along(a, -5, fd), along(a, 17, fd), 8, C.shoe);
  const u = unit(sub(S, H)), ha = Math.atan2(u[1], u[0]) * 180 / Math.PI + (p.hd || 0);
  const hc = along(S, 21, ha);
  const head = ln(S, along(S, 9, ha), 9, C.skin) + ci(hc, 11.5, C.skin) +
    `<path d="M${f1(hc[0] - 11.5)} ${f1(hc[1])} a11.5 11.5 0 0 1 23 0 z" fill="${C.hair}" transform="rotate(${f1(ha + 90)} ${f1(hc[0])} ${f1(hc[1])})"/>`;
  const two = p.A2 !== undefined;
  const backLeg = two ? foot(A2, p.fd2 ?? 0) + ln(A2, K2, 12, C.skinB) + ln(K2, H, 16, C.shortB) : '';
  const backArm = (p.W2 || p.ua2 !== undefined) ? ln(S, E2, 9, C.shirtD) + ln(E2, W2, 8, C.skinB) : '';
  const frontLeg = foot(A, p.fd ?? 0) + ln(A, K, 13, C.skin) + ln(K, H, 17, C.short);
  const frontArm = ln(S, E, 10, C.shirtD) + ln(E, W, 9, C.skin);
  const behind = ex.behind ? ex.behind(J, p) : '';
  return (ex.scene ?? floor()) + behind + backLeg + backArm + ln(H, S, 22, C.shirt) + frontLeg + head + frontArm + (ex.prop ? ex.prop(J, p) : '');
}

// Front-view figure for the few movements that only read from the front.
function front(p) {
  const cx = 110, hy = p.hy ?? 104, sy = hy - 56, tilt = p.tilt || 0;
  const sl = [cx - 20, sy + tilt], sr = [cx + 20, sy - tilt];
  const arm = (s, a, side) => { const e = along(s, L.ua, 90 + side * a), w = along(e, L.fa, 90 + side * (p.fa ?? a)); return ln(s, e, 10, C.shirtD) + ln(e, w, 9, C.skin) + (p.dbs ? db(w) : ''); };
  let legs;
  if (p.seated) legs = ln([cx - 10, hy], [cx - 26, hy - 22], 15, C.short) + ln([cx + 10, hy], [cx + 26, hy - 22], 15, C.short) + ln([cx - 26, hy - 22], [cx - 22, hy + 16], 12, C.skin) + ln([cx + 26, hy - 22], [cx + 22, hy + 16], 12, C.skin);
  else legs = ln([cx - 11, hy], [cx - 13, 194], 15, C.short) + ln([cx + 11, hy], [cx + 13, 194], 15, C.short) + ln([cx - 13, 196], [cx - 22, 196], 8, C.shoe) + ln([cx + 13, 196], [cx + 22, 196], 8, C.shoe);
  const torso = `<path d="M${cx - 21} ${f1(sy + tilt)} L${cx + 21} ${f1(sy - tilt)} L${cx + 13} ${hy} L${cx - 13} ${hy} z" fill="${C.shirt}" stroke="${C.shirt}" stroke-width="6" stroke-linejoin="round"/>`;
  const hc = [cx + tilt * 0.4, sy - 22];
  const head = ln([cx, sy], [cx, sy - 10], 9, C.skin) + ci(hc, 11.5, C.skin) + `<path d="M${f1(hc[0] - 11.5)} ${f1(hc[1] - 1)} a11.5 11.5 0 0 1 23 0 z" fill="${C.hair}"/>`;
  let arms;
  if (p.hold) { const w = [cx + p.hold, sy + 34]; arms = ln(sl, [cx - 8 + p.hold * 0.6, sy + 24], 10, C.shirtD) + ln(sr, [cx + 8 + p.hold * 0.6, sy + 24], 10, C.shirtD) + plate(w, 13); }
  else arms = arm(sl, p.a, 1) + arm(sr, p.a, -1);
  return floor(200) + legs + torso + head + arms;
}

// ---------- keyframe helpers ----------
const ST = { A: [100, 194], H: [100, 104], S: [100, 46] };
const F = (pose, d = 1, hold) => ({ p: pose, d, hold });
function lerp(a, b, t) {
  const o = {};
  for (const k of Object.keys(a)) {
    const x = a[k], y = b[k];
    if (Array.isArray(x) && Array.isArray(y)) o[k] = [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t];
    else if (typeof x === 'number' && typeof y === 'number') o[k] = x + (y - x) * t;
    else o[k] = t < 0.5 ? x : (y ?? x);
  }
  for (const k of Object.keys(b)) if (!(k in o)) o[k] = b[k];
  return o;
}
// Smooth motion: a curve passes through every key pose (C1-continuous cubic Hermite).
// Speed eases to zero only where a value turns around or holds still, so movement
// flows through the middle of a rep instead of stopping at every key pose.
const HOLD_SCALE = 0.6;
const num = v => typeof v === 'number';
const pt = v => Array.isArray(v) && v.length === 2;
function prep(ex) {
  const frames = ex.fr;
  if (frames._k) return frames._k;
  const n = frames.length, P = [];
  // Each joint bends one way for the whole exercise: a vote across key poses, weighted by how bent it is,
  // so nearly straight poses (where either way looks the same) don't decide it.
  const vote = {};
  if (!ex.front) for (const f of frames) figure({ ...f.p }, ex, vote);
  const side = {};
  for (const k of Object.keys(vote)) side[k] = vote[k] >= 0 ? 1 : -1;
  for (const f of frames) P.push({ fd: 0, fd2: 0, ...f.p, ...side });
  const D = frames.map(f => Math.max(0.01, f.hold ? f.d * HOLD_SCALE : f.d));
  const T = D.reduce((a, b) => a + b, 0);
  const slope = (prev, cur, next, dp, dn) => {
    const a = cur - prev, b = next - cur;
    if (a * b <= 0) return 0;
    const m = (next - prev) / (dp + dn), lim = 3 * Math.min(Math.abs(a) / dp, Math.abs(b) / dn);
    return Math.sign(m) * Math.min(Math.abs(m), lim);
  };
  const M = P.map((cur, i) => {
    const pv = P[(i - 1 + n) % n], nx = P[(i + 1) % n], dp = D[(i - 1 + n) % n], dn = D[i], m = {};
    for (const k of Object.keys(cur)) {
      const c = cur[k], a = pv[k] ?? c, b = nx[k] ?? c;
      if (num(c) && num(a) && num(b)) m[k] = slope(a, c, b, dp, dn);
      else if (pt(c) && pt(a) && pt(b)) m[k] = [slope(a[0], c[0], b[0], dp, dn), slope(a[1], c[1], b[1], dp, dn)];
    }
    return m;
  });
  return (frames._k = { n, P, D, M, T });
}
function herm(a, b, ma, mb, s, d) {
  const s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * a + (s3 - 2 * s2 + s) * d * ma + (-2 * s3 + 3 * s2) * b + (s3 - s2) * d * mb;
}
function poseAt(ex, time) {
  const { n, P, D, M, T } = prep(ex);
  let t = ((time % T) + T) % T, i = 0;
  while (i < n - 1 && t > D[i]) { t -= D[i]; i++; }
  const j = (i + 1) % n, a = P[i], b = P[j], ma = M[i], mb = M[j], d = D[i], s = Math.min(1, t / d), o = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[k] ?? b[k], y = b[k] ?? a[k];
    if (num(x) && num(y)) o[k] = herm(x, y, ma[k] ?? 0, mb[k] ?? 0, s, d);
    else if (pt(x) && pt(y)) { const u = ma[k] || [0, 0], v = mb[k] || [0, 0]; o[k] = [herm(x[0], y[0], u[0], v[0], s, d), herm(x[1], y[1], u[1], v[1], s, d)]; }
    else o[k] = s < 0.5 ? x : y;
  }
  return o;
}

// ---------- exercises ----------
const P = (o) => ({ ...ST, ...o });
const hang = J => [J.S[0] + 1, J.S[1] + 66];
const X = {};

// Lower body
X.sq = { prop: J => plate(backBar(J), 14), handsAt: J => [backBar(J)], fr: [F(P({ eh: 'b' }), 0.4, 1), F(P({ eh: 'b' }), 1.3), F(P({ H: [78, 152], S: [110, 101], eh: 'b' }), 0.25, 1), F(P({ H: [78, 152], S: [110, 101], eh: 'b' }), 1)] };
X.fsq = { prop: J => plate(frontRack(J)), handsAt: J => [frontRack(J)], fr: [F(P({ eh: 'f' }), 0.4, 1), F(P({ eh: 'f' }), 1.3), F(P({ H: [80, 156], S: [97, 101], eh: 'f' }), 0.25, 1), F(P({ H: [80, 156], S: [97, 101], eh: 'f' }), 1)] };
const clean = (start, catchH, catchS) => ({
  prop: J => plate(J.W),
  handsAt: (J, p) => { const r = frontRack(J), k = Math.max(0, Math.min(1, p.rack || 0)); return [p.W ? [p.W[0] + (r[0] - p.W[0]) * k, p.W[1] + (r[1] - p.W[1]) * k] : r]; },
  fr: [F(P({ ...start, rack: 0 }), 0.5, 1), F(P({ ...start, rack: 0 }), 0.7), F(P({ H: [100, 102], S: [97, 44], W: [103, 112], A: [100, 190], fd: 25, rack: 0 }), 0.35),
    F(P({ H: catchH, S: catchS, rack: 1, eh: 'f' }), 0.3, 1), F(P({ H: catchH, S: catchS, rack: 1, eh: 'f' }), 0.8), F(P({ rack: 1, eh: 'f' }), 0.5, 1), F(P({ rack: 1, eh: 'f' }), 0.6), F(P({ W: [101, 112], rack: 0 }), 0.3, 1), F(P({ W: [101, 112], rack: 0 }), 0.8)],
});
const SETUP = { H: [64, 140], S: [114, 114], W: [112, 182] };
X.sqc = clean(SETUP, [80, 156], [97, 101]);
X.pc = clean(SETUP, [86, 130], [102, 74]);
X.hpc = clean({ H: [82, 112], S: [118, 62], W: [117, 128] }, [86, 130], [102, 74]);
const splitSq = (rear, bb) => ({
  scene: floor() + (rear[1] < 190 ? bench(20, rear[1] + 4, 56) : ''),
  prop: bb ? J => plate(backBar(J)) : J => db(J.W), handsAt: bb ? J => [backBar(J)] : J => [hang(J)],
  fr: [F({ A: [130, 194], A2: rear, fd2: rear[1] < 190 ? 160 : -35, H: [100, 110], S: [104, 52], kh2: 'd', eh: bb ? 'b' : 'd' }, 0.4, 1), F({ A: [130, 194], A2: rear, fd2: rear[1] < 190 ? 160 : -35, H: [100, 110], S: [104, 52], kh2: 'd', eh: bb ? 'b' : 'd' }, 1.2),
    F({ A: [130, 194], A2: rear, fd2: rear[1] < 190 ? 160 : -35, H: [92, 148], S: [100, 91], kh2: 'd', eh: bb ? 'b' : 'd' }, 0.2, 1), F({ A: [130, 194], A2: rear, fd2: rear[1] < 190 ? 160 : -35, H: [92, 148], S: [100, 91], kh2: 'd', eh: bb ? 'b' : 'd' }, 1)],
});
X.dbss = splitSq([46, 150], false);
X.bbss = splitSq([46, 150], true);
X.lun = splitSq([60, 192], false);
X.ohl = { vb: [0, -40, 220, 260], scene: floor(), prop: J => db(J.W),
  fr: [F({ A: [130, 194], A2: [60, 192], fd2: -35, H: [100, 110], S: [102, 52], W: [103, -14], eh: 'b' }, 0.4, 1), F({ A: [130, 194], A2: [60, 192], fd2: -35, H: [100, 110], S: [102, 52], W: [103, -14], eh: 'b' }, 1.2),
    F({ A: [130, 194], A2: [60, 192], fd2: -35, H: [92, 148], S: [96, 90], W: [99, 24], eh: 'b' }, 0.2, 1), F({ A: [130, 194], A2: [60, 192], fd2: -35, H: [92, 148], S: [96, 90], W: [99, 24], eh: 'b' }, 1)] };
X.kext = { scene: floor() + rect(70, 146, 46, 10, C.bench) + ln([74, 150], [64, 84], 10, C.bench) + post(84, 156, 200) + ln([116, 152], [128, 196], 6, C.bench), prop: J => ci(J.A, 7, C.iron),
  fr: [F({ A: [136, 186], H: [90, 140], S: [80, 84], W: [86, 152], kh: 'u', eh: 'b', fd: 0 }, 0.3, 1), F({ A: [136, 186], H: [90, 140], S: [80, 84], W: [86, 152], kh: 'u', eh: 'b', fd: 0 }, 1),
    F({ A: [180, 142], H: [90, 140], S: [80, 84], W: [86, 152], kh: 'u', eh: 'b', fd: -80 }, 0.3, 1), F({ A: [180, 142], H: [90, 140], S: [80, 84], W: [86, 152], kh: 'u', eh: 'b', fd: -80 }, 1.2)] };
X.kflx = { scene: floor() + bench(28, 154, 150, 37), prop: J => ci([J.A[0] - 2, J.A[1] - 8], 7, C.iron),
  fr: [F({ A: [198, 146], H: [110, 142], S: [52, 142], W: [44, 176], kh: 'd', eh: 'b', fd: 90, hd: -15 }, 0.3, 1), F({ A: [198, 146], H: [110, 142], S: [52, 142], W: [44, 176], kh: 'd', eh: 'b', fd: 90, hd: -15 }, 1),
    F({ A: [150, 99], H: [110, 142], S: [52, 142], W: [44, 176], kh: 'd', eh: 'b', fd: 0, hd: -15 }, 0.3, 1), F({ A: [150, 99], H: [110, 142], S: [52, 142], W: [44, 176], kh: 'd', eh: 'b', fd: 0, hd: -15 }, 1.2)] };
const pull = (setup, top, propFn) => ({ scene: floor(), prop: propFn || (J => plate(J.W)), fr: [F(P(setup), 0.4, 1), F(P(setup), 1.1), F(P(top), 0.4, 1), F(P(top), 1.1)] });
X.dl = pull(SETUP, { W: [101, 112] });
X.tbd = pull({ H: [72, 146], S: [108, 100], W: [106, 166] }, { W: [101, 112] }, J => ln([J.W[0] - 18, J.W[1]], [J.W[0] + 18, J.W[1]], 5, C.bar) + plate([J.W[0] - 4, J.W[1]], 15));
X.rdl = pull({ W: [101, 112] }, { A: [100, 194], H: [74, 112], S: [130, 98], W: [128, 162] });
X.slr = { scene: floor(), prop: J => db(J.W),
  fr: [F({ A: [110, 194], A2: [98, 192], H: [104, 104], S: [104, 46], W: [105, 112] }, 0.4, 1), F({ A: [110, 194], A2: [98, 192], H: [104, 104], S: [104, 46], W: [105, 112] }, 1.2),
    F({ A: [110, 194], A2: [14, 134], fd2: 90, H: [98, 108], S: [152, 90], W: [150, 156] }, 0.3, 1), F({ A: [110, 194], A2: [14, 134], fd2: 90, H: [98, 108], S: [152, 90], W: [150, 156] }, 1.2)] };
X.ht = { scene: floor() + bench(18, 146, 56, 45), prop: J => plate([J.H[0] + 2, J.H[1] - 14]), handsAt: J => [[J.H[0] + 2, J.H[1] - 14]],
  fr: [F({ A: [152, 194], H: [104, 176], S: [64, 136], kh: 'u', eh: 'u' }, 0.3, 1), F({ A: [152, 194], H: [104, 176], S: [64, 136], kh: 'u', eh: 'u' }, 1),
    F({ A: [152, 194], H: [122, 122], S: [66, 136], kh: 'u', eh: 'u' }, 0.4, 1), F({ A: [152, 194], H: [122, 122], S: [66, 136], kh: 'u', eh: 'u' }, 1.1)] };
X.gob = { prop: J => kb([J.S[0] + 14, J.S[1] + 10], -90), handsAt: J => [[J.S[0] + 14, J.S[1] + 12]], fr: [F(P({ eh: 'd' }), 0.4, 1), F(P({ eh: 'd' }), 1.3), F(P({ H: [80, 154], S: [99, 99] }), 0.25, 1), F(P({ H: [80, 154], S: [99, 99] }), 1)] };
X.stp = { vb: [0, -30, 220, 250], scene: floor() + box(124, 150, 64, 48), prop: J => db(J.W), handsAt: J => [hang(J)],
  fr: [F({ A: [146, 146], A2: [90, 194], H: [112, 106], S: [120, 49] }, 0.3, 1), F({ A: [146, 146], A2: [90, 194], H: [112, 106], S: [120, 49] }, 1.1),
    F({ A: [146, 146], A2: [130, 132], fd2: 20, H: [144, 58], S: [144, 0] }, 0.4, 1), F({ A: [146, 146], A2: [130, 132], fd2: 20, H: [144, 58], S: [144, 0] }, 1.1)] };
X.lp = { scene: floor() + ln([20, 106], [84, 170], 12, C.bench) + post(64, 170, 200) + rect(56, 156, 40, 10, C.bench), prop: J => ln(along(J.A, -22, -40), along(J.A, 30, -40), 7, C.iron),
  fr: [F({ A: [110, 104], H: [70, 152], S: [30, 110], W: [74, 166], kh: 'u', eh: 'd', fd: -50 }, 0.3, 1), F({ A: [110, 104], H: [70, 152], S: [30, 110], W: [74, 166], kh: 'u', eh: 'd', fd: -50 }, 1.1),
    F({ A: [138, 84], H: [70, 152], S: [30, 110], W: [74, 166], kh: 'u', eh: 'd', fd: -50 }, 0.3, 1), F({ A: [138, 84], H: [70, 152], S: [30, 110], W: [74, 166], kh: 'u', eh: 'd', fd: -50 }, 1.1)] };
X.nor = { scene: floor() + rect(70, 194, 52, 6, C.bench) + ci([52, 186], 7, C.iron),
  fr: [F({ A: [56, 190], H: [100, 140], S: [102, 82], W: [112, 140], kh: 'd', fd: 180 }, 0.4, 1), F({ A: [56, 190], H: [100, 140], S: [102, 82], W: [112, 140], kh: 'd', fd: 180 }, 2),
    F({ A: [56, 190], H: [140, 166], S: [192, 140], W: [206, 192], kh: 'd', fd: 180 }, 0.2, 1), F({ A: [56, 190], H: [140, 166], S: [192, 140], W: [206, 192], kh: 'd', fd: 180 }, 0.8)] };
X.calf = { scene: floor() + rect(84, 196, 50, 4, C.bench), prop: J => db(J.W), handsAt: J => [hang(J)],
  fr: [F(P({}), 0.4, 1), F(P({}), 0.8), F(P({ A: [101, 182], H: [101, 92], S: [101, 34], fd: 40 }), 0.5, 1), F(P({ A: [101, 182], H: [101, 92], S: [101, 34], fd: 40 }), 1)] };

// Upper body
X.bp = { scene: floor(208) + bench(40, 161, 104, 38), prop: (J, p) => plate(p.W),
  fr: [F({ A: [172, 204], H: [132, 150], S: [74, 150], W: [82, 86], kh: 'u', fd: 0 }, 0.4, 1), F({ A: [172, 204], H: [132, 150], S: [74, 150], W: [82, 86], kh: 'u' }, 1.3),
    F({ A: [172, 204], H: [132, 150], S: [74, 150], W: [84, 126], kh: 'u' }, 0.25, 1), F({ A: [172, 204], H: [132, 150], S: [74, 150], W: [84, 126], kh: 'u' }, 0.9)] };
X.inc = { scene: floor(208) + ln([60, 128], [132, 170], 10, C.bench) + post(110, 170, 206) + rect(110, 164, 46, 9, C.bench), prop: J => db(J.W),
  fr: [F({ A: [176, 204], H: [126, 160], S: [78, 128], W: [86, 62], kh: 'u' }, 0.4, 1), F({ A: [176, 204], H: [126, 160], S: [78, 128], W: [86, 62], kh: 'u' }, 1.2),
    F({ A: [176, 204], H: [126, 160], S: [78, 128], W: [92, 112], kh: 'u' }, 0.2, 1), F({ A: [176, 204], H: [126, 160], S: [78, 128], W: [92, 112], kh: 'u' }, 0.9)] };
const HINGE = { A: [100, 194], H: [74, 112], S: [130, 96] };
X.bor = { scene: floor(), prop: J => plate(J.W), fr: [F({ ...HINGE, W: [127, 160] }, 0.3, 1), F({ ...HINGE, W: [127, 160] }, 0.9), F({ ...HINGE, W: [106, 124], eh: 'u' }, 0.3, 1), F({ ...HINGE, W: [106, 124], eh: 'u' }, 1.1)] };
const SEAT = { A: [142, 194], H: [100, 150], S: [100, 92], kh: 'u' };
X.sp = { scene: floor() + rect(76, 154, 50, 9, C.bench) + post(100, 163, 200), prop: J => plate(J.W),
  fr: [F({ ...SEAT, W: [112, 92] }, 0.3, 1), F({ ...SEAT, W: [112, 92] }, 0.9), F({ ...SEAT, W: [103, 28] }, 0.3, 1), F({ ...SEAT, W: [103, 28] }, 1.2)] };
X.dbsp = { scene: floor() + rect(76, 154, 50, 9, C.bench) + post(100, 163, 200) + ln([80, 154], [72, 90], 8, C.bench), prop: J => db(J.W),
  fr: [F({ ...SEAT, W: [110, 88] }, 0.3, 1), F({ ...SEAT, W: [110, 88] }, 0.9), F({ ...SEAT, W: [103, 28] }, 0.3, 1), F({ ...SEAT, W: [103, 28] }, 1.2)] };
X.pp = { vb: [0, -40, 220, 260], scene: floor(), prop: J => plate(J.W),
  fr: [F(P({ W: [109, 46], eh: 'f' }), 0.4, 1), F(P({ W: [109, 46], eh: 'f' }), 0.35), F(P({ H: [97, 116], S: [100, 58], W: [109, 58], eh: 'f' }), 0.3),
    F(P({ W: [103, 0], A: [100, 190], fd: 20, eh: 'f' }), 0.35), F(P({ W: [102, -19] }), 0.5, 1), F(P({ W: [102, -19] }), 1)] };
const curl = propFn => ({ scene: floor(), prop: propFn, fr: [F(P({ ua: 94, fa: 92 }), 0.3, 1), F(P({ ua: 94, fa: 92 }), 1), F(P({ ua: 96, fa: -72 }), 0.3, 1), F(P({ ua: 96, fa: -72 }), 1.3)] });
X.bbc = curl(J => plate(J.W, 14));
X.dbc = curl(J => db(J.W));
X.ote = { vb: [0, -40, 220, 260], scene: floor(), prop: J => db(J.W), fr: [F(P({ ua: -98, fa: 112 }), 0.3, 1), F(P({ ua: -98, fa: 112 }), 1), F(P({ ua: -96, fa: -94 }), 0.3, 1), F(P({ ua: -96, fa: -94 }), 1.3)] };
X.frr = { scene: floor(), prop: J => db(J.W), fr: [F(P({ ua: 88, fa: 86 }), 0.3, 1), F(P({ ua: 88, fa: 86 }), 1), F(P({ ua: 2, fa: 0 }), 0.3, 1), F(P({ ua: 2, fa: 0 }), 1.3)] };
X.lat = { front: true, fr: [F({ a: 8, fa: 8, dbs: 1 }, 0.3, 1), F({ a: 8, fa: 8, dbs: 1 }, 1), F({ a: 86, fa: 80, dbs: 1 }, 0.3, 1), F({ a: 86, fa: 80, dbs: 1 }, 1.3)] };
X.wpu = { vb: [0, -10, 220, 250], scene: bar(40, 170, 16) + post(44, 16, 240) + post(166, 16, 240), prop: J => ln([J.H[0] + 4, J.H[1]], [J.H[0] + 6, J.H[1] + 24], 2, C.cable) + plate([J.H[0] + 6, J.H[1] + 36], 12),
  fr: [F({ A: [92, 228], H: [100, 142], S: [101, 84], W: [104, 17], fd: 60, kh: 'b', eh: 'f' }, 0.4, 1), F({ A: [92, 228], H: [100, 142], S: [101, 84], W: [104, 17], fd: 60, kh: 'b', eh: 'f' }, 1.1),
    F({ A: [92, 188], H: [100, 100], S: [100, 42], W: [104, 17], fd: 60, kh: 'b', eh: 'f' }, 0.3, 1), F({ A: [92, 188], H: [100, 100], S: [100, 42], W: [104, 17], fd: 60, kh: 'b', eh: 'f' }, 1.2)] };
const SEATLPD = { A: [146, 200], H: [100, 160], S: [97, 102], kh: 'u' };
X.lpd = { vb: [0, -10, 220, 230], scene: floor(214) + rect(76, 164, 50, 9, C.bench) + post(100, 173, 214) + ci([142, 146], 7, C.bench) + ci([108, -2], 6, C.bench), prop: J => cable([108, -2], [J.W[0] + 6, J.W[1]]) + ln([J.W[0] - 26, J.W[1] + 4], [J.W[0] + 26, J.W[1] - 2], 5, C.bar),
  fr: [F({ ...SEATLPD, W: [104, 38], eh: 'f' }, 0.3, 1), F({ ...SEATLPD, W: [104, 38], eh: 'f' }, 1), F({ ...SEATLPD, W: [110, 92], eh: 'd' }, 0.3, 1), F({ ...SEATLPD, W: [110, 92], eh: 'd' }, 1.2)] };
const SAR = { A: [74, 194], A2: [24, 146], fd2: 180, kh2: 'd', H: [74, 122], S: [131, 116], W2: [132, 150] };
X.sar = { scene: floor() + bench(18, 152, 132, 39), prop: J => db(J.W), fr: [F({ ...SAR, W: [130, 182] }, 0.3, 1), F({ ...SAR, W: [130, 182] }, 0.9), F({ ...SAR, W: [106, 128], eh: 'u' }, 0.3, 1), F({ ...SAR, W: [106, 128], eh: 'u' }, 1.1)] };
const SCR = { A: [166, 180], H: [84, 172], kh: 'u', fd: -70 };
X.scr = { scene: floor(186) + rect(60, 176, 60, 8, C.bench) + rect(170, 150, 14, 34, C.bench) + post(204, 20, 186) + ci([204, 140], 6, C.iron), prop: J => cable([204, 140], J.W) + ln([J.W[0], J.W[1] - 7], [J.W[0], J.W[1] + 7], 5, C.bar),
  fr: [F({ ...SCR, S: [118, 122], W: [176, 140] }, 0.3, 1), F({ ...SCR, S: [118, 122], W: [176, 140] }, 1), F({ ...SCR, S: [80, 114], W: [114, 140], eh: 'b' }, 0.3, 1), F({ ...SCR, S: [80, 114], W: [114, 140], eh: 'b' }, 1.1)] };
X.dip = { scene: floor() + ln([70, 118], [150, 118], 6, C.bench) + post(140, 118, 200), prop: J => ln(J.H, [J.H[0] + 4, J.H[1] + 22], 2, C.cable) + plate([J.H[0] + 4, J.H[1] + 32], 11),
  fr: [F({ A: [62, 170], H: [96, 108], S: [104, 51], W: [104, 117], kh: 'b', fd: 70, eh: 'b' }, 0.3, 1), F({ A: [62, 170], H: [96, 108], S: [104, 51], W: [104, 117], kh: 'b', fd: 70, eh: 'b' }, 1.2),
    F({ A: [62, 196], H: [94, 136], S: [112, 81], W: [104, 117], kh: 'b', fd: 70, eh: 'b' }, 0.2, 1), F({ A: [62, 196], H: [94, 136], S: [112, 81], W: [104, 117], kh: 'b', fd: 70, eh: 'b' }, 1)] };
const LMP = { A: [124, 194], A2: [70, 194], fd2: -20, H: [96, 106], S: [102, 49] };
X.lmp = { vb: [0, -20, 220, 240], scene: floor() + ci([14, 196], 5, C.iron), prop: J => ln([14, 196], [J.W[0] + 8, J.W[1] - 4], 5, C.bar) + plate([J.W[0] + 12, J.W[1] - 6], 13),
  fr: [F({ ...LMP, W: [114, 52], eh: 'd' }, 0.3, 1), F({ ...LMP, W: [114, 52], eh: 'd' }, 1), F({ ...LMP, W: [158, 4] }, 0.3, 1), F({ ...LMP, W: [158, 4] }, 1.2)] };
X.fp = { scene: floor() + post(196, 10, 200) + ci([196, 34], 6, C.iron), prop: J => cable([196, 34], J.W) + ci(J.W, 4, C.iron),
  fr: [F(P({ A: [90, 194], H: [92, 104], S: [92, 46], W: [158, 40] }), 0.3, 1), F(P({ A: [90, 194], H: [92, 104], S: [92, 46], W: [158, 40] }), 1), F(P({ A: [90, 194], H: [92, 104], S: [92, 46], W: [106, 26], eh: 'u' }), 0.3, 1), F(P({ A: [90, 194], H: [92, 104], S: [92, 46], W: [106, 26], eh: 'u' }), 1.2)] };

// Core
const WCH = { A: [118, 194], A2: [70, 194], fd2: -20 };
X.wch = { vb: [0, -20, 220, 240], scene: floor() + post(204, -10, 200) + ci([204, 0], 6, C.iron), prop: J => cable([204, 0], J.W) + ln([J.W[0], J.W[1] - 6], [J.W[0], J.W[1] + 6], 5, C.bar),
  fr: [F({ ...WCH, H: [96, 106], S: [104, 49], W: [162, 0] }, 0.3, 1), F({ ...WCH, H: [96, 106], S: [104, 49], W: [162, 0] }, 0.9), F({ ...WCH, H: [90, 114], S: [112, 60], W: [76, 134], eh: 'b' }, 0.3, 1), F({ ...WCH, H: [90, 114], S: [112, 60], W: [76, 134], eh: 'b' }, 1.1)] };
X.rt = { front: true, fr: [F({ seated: 1, hy: 150, hold: -26, tilt: 5 }, 0.25, 1), F({ seated: 1, hy: 150, hold: -26, tilt: 5 }, 0.8), F({ seated: 1, hy: 150, hold: 26, tilt: -5 }, 0.25, 1), F({ seated: 1, hy: 150, hold: 26, tilt: -5 }, 0.8)] };
const PLK = { A: [196, 194], fd: -60, kh: 'u', ua: 90, fa: 180 };
X.plk = { scene: floor(), fr: [F({ ...PLK, H: [114, 166], S: [56, 162] }, 1.6), F({ ...PLK, H: [114, 162], S: [56, 162] }, 1.6)] };
X.vup = { vb: [-20, 0, 240, 220], scene: floor(), fr: [F({ A: [202, 192], H: [112, 190], S: [54, 190], W: [-8, 188], kh: 'u', eh: 'u', fd: -90 }, 0.3, 1), F({ A: [202, 192], H: [112, 190], S: [54, 190], W: [-8, 188], kh: 'u', eh: 'u', fd: -90 }, 0.9),
  F({ A: [157, 114], H: [112, 192], S: [83, 142], W: [150, 118], kh: 'u', eh: 'u', fd: -60 }, 0.3, 1), F({ A: [157, 114], H: [112, 192], S: [83, 142], W: [150, 118], kh: 'u', eh: 'u', fd: -60 }, 0.9)] };
const WAB = { A: [172, 194], H: [122, 188], kh: 'u', fd: 0 };
X.wab = { scene: floor(), prop: J => plate([(J.S[0] + J.H[0]) / 2 - 8, Math.min(J.S[1], J.H[1]) - 6], 12), handsAt: J => [[(J.S[0] + J.H[0]) / 2 - 8, Math.min(J.S[1], J.H[1]) - 6]],
  fr: [F({ ...WAB, S: [64, 190], eh: 'u' }, 0.3, 1), F({ ...WAB, S: [64, 190], eh: 'u' }, 0.8), F({ ...WAB, S: [72, 158], eh: 'u' }, 0.3, 1), F({ ...WAB, S: [72, 158], eh: 'u' }, 1)] };
const HANG = { W: [100, 18], eh: 'f', fd: 60 };
X.ttb = { vb: [0, -10, 220, 250], scene: bar(40, 170, 16) + post(44, 16, 240) + post(166, 16, 240),
  fr: [F({ ...HANG, A: [98, 230], H: [100, 142], S: [101, 84], kh: 'f' }, 0.3, 1), F({ ...HANG, A: [98, 230], H: [100, 142], S: [101, 84], kh: 'f' }, 1),
    F({ ...HANG, A: [168, 160], H: [106, 136], S: [97, 79], kh: 'f', fd: 0 }, 0.45), F({ ...HANG, A: [118, 24], H: [110, 128], S: [96, 79], kh: 'f', fd: -90 }, 0.3, 1), F({ ...HANG, A: [118, 24], H: [110, 128], S: [96, 79], kh: 'f', fd: -90 }, 0.5), F({ ...HANG, A: [168, 160], H: [106, 136], S: [97, 79], kh: 'f', fd: 0 }, 0.6)] };
X.pal = { scene: floor() + post(18, 10, 200) + ci([18, 72], 6, C.iron), prop: J => cable([18, 72], J.W) + ln([J.W[0], J.W[1] - 6], [J.W[0], J.W[1] + 6], 5, C.bar),
  fr: [F(P({ A: [110, 194], A2: [86, 194], H: [98, 106], S: [100, 48], W: [114, 74] }), 0.3, 1), F(P({ A: [110, 194], A2: [86, 194], H: [98, 106], S: [100, 48], W: [114, 74] }), 0.9),
    F(P({ A: [110, 194], A2: [86, 194], H: [98, 106], S: [100, 48], W: [164, 70] }), 0.8, 1), F(P({ A: [110, 194], A2: [86, 194], H: [98, 106], S: [100, 48], W: [164, 70] }), 0.9)] };
const DBUG = { A: [170, 144], H: [120, 190], S: [62, 190], W: [64, 124], kh: 'u', kh2: 'u', eh: 'u', eh2: 'u', fd: -80, fd2: -80 };
X.dbug = { scene: floor(), fr: [F({ ...DBUG, A2: [168, 146], W2: [66, 126] }, 0.3, 1), F({ ...DBUG, A2: [168, 146], W2: [66, 126] }, 1.1), F({ ...DBUG, A2: [206, 184], W2: [0, 186], fd2: 0 }, 0.4, 1), F({ ...DBUG, A2: [206, 184], W2: [0, 186], fd2: 0 }, 1.1)] };
const SPL = { A: [200, 194], kh: 'u', fd: -70, ua: 90, fa: 180, ua2: -90, fa2: -90 };
X.splk = { scene: floor(), fr: [F({ ...SPL, H: [116, 176], S: [58, 162] }, 1.6), F({ ...SPL, H: [116, 168], S: [58, 162] }, 1.6)] };
X.hlr = { vb: [0, -10, 220, 250], scene: bar(40, 170, 16) + post(44, 16, 240) + post(166, 16, 240),
  fr: [F({ ...HANG, A: [98, 230], H: [100, 142], S: [101, 84], kh: 'f' }, 0.3, 1), F({ ...HANG, A: [98, 230], H: [100, 142], S: [101, 84], kh: 'f' }, 1),
    F({ ...HANG, A: [190, 136], H: [104, 140], S: [96, 83], kh: 'f', fd: -90 }, 0.3, 1), F({ ...HANG, A: [190, 136], H: [104, 140], S: [96, 83], kh: 'f', fd: -90 }, 1.1)] };
const ABW = { A: [38, 194], fd: 180, kh: 'd' };
X.abw = { vb: [0, 0, 250, 220], scene: floor(200, 0, 250), prop: J => ci([J.W[0] + 2, 188], 11, C.iron) + ci([J.W[0] + 2, 188], 3, C.bar), handsAt: (J, p) => [[p.wx, 182]],
  fr: [F({ ...ABW, H: [84, 148], S: [132, 116], wx: 136 }, 0.3, 1), F({ ...ABW, H: [84, 148], S: [132, 116], wx: 136 }, 1.4), F({ ...ABW, H: [112, 176], S: [168, 162], wx: 230 }, 0.3, 1), F({ ...ABW, H: [112, 176], S: [168, 162], wx: 230 }, 1.2)] };
X.suit = { scene: floor(), prop: J => db(J.W), handsAt: J => [hang(J), [J.S[0] - 14, J.S[1] + 60]],
  fr: [F({ A: [124, 194], A2: [80, 192], fd2: -20, H: [100, 106], S: [101, 48] }, 0.55), F({ A: [84, 194], A2: [120, 186], fd2: 10, kh2: 'f', H: [100, 104], S: [101, 46] }, 0.55)] };

// Power
X.dev = { vb: [0, -40, 220, 260], scene: floor(), prop: J => db(J.W),
  fr: [F(P({ W: [101, 112] }), 0.3, 1), F(P({ W: [101, 112] }), 0.7), F({ A: [8, 192], fd: -10, H: [82, 178], S: [138, 168], W: [138, 186], kh: 'u' }, 0.25, 1), F({ A: [8, 192], fd: -10, H: [82, 178], S: [138, 168], W: [138, 186], kh: 'u' }, 0.6),
    F({ A: [100, 194], H: [70, 122], S: [126, 104], W: [124, 182] }, 0.6), F(P({ W: [102, -18], eh: 'b' }), 0.4, 1), F(P({ W: [102, -18], eh: 'b' }), 0.7)] };
X.pj = { vb: [0, -40, 220, 260], scene: floor(), prop: J => plate(J.W),
  fr: [F(P({ W: [109, 46], eh: 'f' }), 0.4, 1), F(P({ W: [109, 46], eh: 'f' }), 0.3), F(P({ H: [97, 116], S: [100, 58], W: [109, 58], eh: 'f' }), 0.25), F(P({ A: [100, 190], fd: 20, W: [104, 2], eh: 'f' }), 0.25),
    F(P({ H: [92, 122], S: [100, 65], W: [100, -1] }), 0.3, 1), F(P({ H: [92, 122], S: [100, 65], W: [100, -1] }), 0.7), F(P({ W: [102, -19] }), 0.5, 1), F(P({ W: [102, -19] }), 0.6)] };
X.psn = { vb: [0, -40, 220, 260], scene: floor(), prop: J => plate(J.W),
  fr: [F(P(SETUP), 0.5, 1), F(P(SETUP), 0.7), F(P({ H: [100, 102], S: [97, 44], W: [104, 114], A: [100, 190], fd: 25 }), 0.35), F(P({ H: [90, 128], S: [98, 71], W: [96, 6], eh: 'b' }), 0.3, 1), F(P({ H: [90, 128], S: [98, 71], W: [96, 6], eh: 'b' }), 0.7), F(P({ W: [99, -19] }), 0.5, 1), F(P({ W: [99, -19] }), 0.8)] };
X.kbs = { scene: floor(), prop: (J, p) => kb(J.W, Math.atan2(J.W[1] - J.S[1], J.W[0] - J.S[0]) * 180 / Math.PI),
  fr: [F(P({ W: [166, 48] }), 0.55), F({ A: [100, 194], H: [70, 110], S: [124, 90], W: [86, 150] }, 0.55)] };
X.dbsn = { vb: [0, -40, 220, 260], scene: floor(), prop: J => db(J.W), handsAt: (J, p) => [p.W, [J.S[0] - 6, J.S[1] + 64]],
  fr: [F({ A: [100, 194], H: [70, 132], S: [122, 108], W: [114, 182] }, 0.5, 1), F({ A: [100, 194], H: [70, 132], S: [122, 108], W: [114, 182] }, 0.6), F(P({ W: [112, 70], A: [100, 190], fd: 25 }), 0.35), F(P({ H: [94, 118], S: [99, 61], W: [100, -4], eh: 'b' }), 0.3), F(P({ W: [102, -19] }), 0.5, 1), F(P({ W: [102, -19] }), 0.9)] };
X.bxj = { fade: 1, vb: [0, -50, 250, 270], scene: floor(200, 0, 250) + box(150, 140, 70, 58),
  fr: [F(P({ W: [101, 112] }), 0.4, 1), F(P({ W: [101, 112] }), 0.5), F({ A: [100, 194], H: [80, 142], S: [114, 96], W: [70, 150] }, 0.3), F({ A: [138, 126], fd: 30, H: [134, 70], S: [140, 13], W: [162, -36], eh: 'b' }, 0.3),
    F({ A: [176, 136], H: [160, 96], S: [184, 46], W: [214, 66] }, 0.3, 1), F({ A: [176, 136], H: [160, 96], S: [184, 46], W: [214, 66] }, 0.4), F({ A: [176, 136], H: [176, 46], S: [176, -12], W: [177, 54] }, 0.9, 1), F({ A: [176, 136], H: [176, 46], S: [176, -12], W: [177, 54] }, 0.01, 1)] };
X.brj = { fade: 1, vb: [0, -20, 260, 240], scene: floor(200, 0, 260),
  fr: [F({ A: [60, 194], H: [60, 104], S: [60, 46], W: [61, 112] }, 0.4, 1), F({ A: [60, 194], H: [60, 104], S: [60, 46], W: [61, 112] }, 0.5), F({ A: [60, 194], H: [40, 142], S: [74, 96], W: [28, 150] }, 0.3),
    F({ A: [120, 150], fd: -20, H: [110, 78], S: [138, 28], W: [190, 10], eh: 'b' }, 0.3), F({ A: [190, 194], H: [168, 150], S: [202, 104], W: [240, 104] }, 0.4, 1), F({ A: [190, 194], H: [168, 150], S: [202, 104], W: [240, 104] }, 0.6), F({ A: [190, 194], H: [190, 104], S: [190, 46], W: [191, 112] }, 0.9, 1), F({ A: [190, 194], H: [190, 104], S: [190, 46], W: [191, 112] }, 0.01, 1)] };
X.jsq = { vb: [0, -40, 220, 260], scene: floor(),
  fr: [F({ A: [100, 194], H: [80, 152], S: [110, 102], W: [148, 108] }, 0.25, 1), F({ A: [100, 194], H: [80, 152], S: [110, 102], W: [148, 108] }, 0.3), F({ A: [100, 166], fd: 40, H: [100, 76], S: [100, 18], W: [104, 86] }, 0.3), F({ A: [100, 194], H: [86, 136], S: [106, 82], W: [140, 98] }, 0.4)] };
const PLY = { A: [-2, 192], fd: -10, kh: 'u' };
X.plyo = { vb: [-10, 0, 230, 220], scene: floor(200, -10, 230),
  fr: [F({ ...PLY, H: [84, 162], S: [140, 132], W: [142, 196], eh: 'b' }, 0.3, 1), F({ ...PLY, H: [84, 162], S: [140, 132], W: [142, 196], eh: 'b' }, 0.7), F({ ...PLY, H: [84, 180], S: [142, 176], W: [142, 196], eh: 'b' }, 0.35),
    F({ ...PLY, H: [82, 150], S: [138, 112], W: [134, 154], eh: 'b' }, 0.2, 1), F({ ...PLY, H: [82, 150], S: [138, 112], W: [134, 154], eh: 'b' }, 0.35)] };
X.mbp = { scene: floor(), prop: J => ball([J.W[0] + 12, J.W[1]]),
  fr: [F({ A: [124, 194], A2: [70, 194], fd2: -20, H: [96, 106], S: [100, 48], W: [114, 70], eh: 'd' }, 0.4, 1), F({ A: [124, 194], A2: [70, 194], fd2: -20, H: [96, 106], S: [100, 48], W: [114, 70], eh: 'd' }, 0.35),
    F({ A: [124, 194], A2: [70, 194], fd2: -20, H: [104, 106], S: [114, 50], W: [176, 56] }, 0.4, 1), F({ A: [124, 194], A2: [70, 194], fd2: -20, H: [104, 106], S: [114, 50], W: [176, 56] }, 0.6)] };
X.mbs = { vb: [0, -40, 220, 260], scene: floor(), prop: J => ball([J.W[0] + 6, J.W[1] - 2], 13),
  fr: [F(P({ A: [100, 186], fd: 30, H: [100, 96], S: [100, 38], W: [104, -24], eh: 'b' }), 0.35, 1), F(P({ A: [100, 186], fd: 30, H: [100, 96], S: [100, 38], W: [104, -24], eh: 'b' }), 0.4),
    F({ A: [100, 194], H: [72, 124], S: [128, 104], W: [134, 172] }, 0.35, 1), F({ A: [100, 194], H: [72, 124], S: [128, 104], W: [134, 172] }, 0.7)] };
X.spr = { scene: floor(),
  fr: [F({ A: [138, 146], fd: 20, kh: 'f', A2: [58, 182], fd2: -10, kh2: 'b', H: [100, 102], S: [116, 48], ua: 150, fa: 230, W2: [150, 62], eh2: 'd' }, 0.32),
    F({ A: [58, 182], fd: -10, kh: 'b', A2: [138, 146], fd2: 20, kh2: 'f', H: [100, 102], S: [116, 48], ua: 40, fa: -30, W2: [72, 84], eh2: 'd' }, 0.32)] };
X.sled = { scene: floor() + rect(176, 170, 64, 22, C.iron) + post(184, 100, 170) + plate([210, 160], 12),
  fr: [F({ A: [64, 194], fd: -30, kh: 'f', A2: [120, 160], kh2: 'f', H: [100, 132], S: [146, 98], W: [184, 104] }, 0.45), F({ A: [120, 160], fd: 0, kh: 'f', A2: [64, 194], fd2: -30, kh2: 'f', H: [100, 132], S: [146, 98], W: [184, 104] }, 0.45)] };

// Travelling moves fade out at the end of the loop and back in, instead of jumping back.
function wrap(ex, t, body) {
  if (!ex.fade) return body;
  const T = prep(ex).T, u = ((t % T) + T) % T, w = 0.25;
  const o = Math.min(1, u / w, (T - u) / w);
  return `<g opacity="${o.toFixed(2)}">${body}</g>`;
}

// Bodyweight versions reuse the weighted ones without the added load.
X.pu = { ...X.wpu, prop: undefined };
X.bdip = { ...X.dip, prop: undefined };
X.pup = { ...X.plyo, fr: X.plyo.fr.slice(0, 3).map((f, i) => ({ ...f, d: [0.3, 0.9, 0.9][i] })) };

export const hasAnim = id => !!X[id];

// Mounts an animation into an <svg> element; returns a stop function.
export function mountAnim(svg, id) {
  const ex = X[id]; if (!ex) return () => {};
  const vb = ex.vb || [0, 0, 220, 220];
  svg.setAttribute('viewBox', vb.join(' '));
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw = t => { const p = poseAt(ex, t); svg.innerHTML = wrap(ex, t, ex.front ? front(p) : figure(p, ex)); };
  let raf = 0, alive = true; const t0 = performance.now();
  const tick = now => { if (!alive) return; draw((now - t0) / 1000); raf = requestAnimationFrame(tick); };
  if (reduce) { draw(0.35); } else raf = requestAnimationFrame(tick);
  return () => { alive = false; cancelAnimationFrame(raf); };
}

// For testing: draw one exercise at a given time.
export function frameAt(id, t) { const ex = X[id]; const p = poseAt(ex, t); return { vb: ex.vb || [0, 0, 220, 220], svg: wrap(ex, t, ex.front ? front(p) : figure(p, ex)), total: ex.fr.reduce((s, f) => s + f.d, 0) }; }
export const ANIM_IDS = Object.keys(X);
