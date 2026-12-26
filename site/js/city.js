import * as THREE from 'three';
import { Builder, ribbon, SegGrid, Path, pip, rng, clamp, BOX } from './util.js';
import * as T from './tex.js';

const LANE = 3.5, MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']), WALKS = new Set(['footway', 'path', 'track', 'pedestrian']);
const WIDTH = { residential: 10.4, unclassified: 9, service: 6.4, pedestrian: 5, footway: 2.4, path: 1.8, track: 3.2 }, LANES = { motorway: 4, trunk: 3, primary: 3, secondary: 2, tertiary: 1 };
const CH = 800, FH = [2.9, 3, 3.2, 4.6, 4.2, 4.2, 2.5];
export const RAIL = .32; // rail height above whatever carries the track

export function sliceP(P, s0, s1) {
  s0 = Math.max(0, s0); s1 = Math.min(P.len, s1); if (s1 - s0 < .05) return [];
  const o = [], a = P.at(s0, {}), b = P.at(s1, {}); o.push(a.x, a.z); for (let i = 0; i < P.s.length; i++) if (P.s[i] > s0 + .05 && P.s[i] < s1 - .05) o.push(P.p[i * 2], P.p[i * 2 + 1]); o.push(b.x, b.z); return o;
}
// rectangles that together cover a right-angled footprint, biggest first; each one gets its own roof
function rects(p) {
  const n = p.length / 2; let bl = 0, a = 0; for (let i = 0; i < n; i++) { const dx = p[(i + 1) % n * 2] - p[i * 2], dz = p[(i + 1) % n * 2 + 1] - p[i * 2 + 1], l = Math.hypot(dx, dz); if (l > bl) { bl = l; a = Math.atan2(dz, dx); } }
  const c = Math.cos(a), s = Math.sin(a), q = []; for (let i = 0; i < n; i++) q.push(p[i * 2] * c + p[i * 2 + 1] * s, -p[i * 2] * s + p[i * 2 + 1] * c);
  const uniq = k => { const v = []; for (let i = k; i < q.length; i += 2) v.push(q[i]); v.sort((x, y) => x - y); return v.filter((x, i) => !i || x - v[i - 1] > .7); }, U = uniq(0), W = uniq(1), nu = U.length - 1, nw = W.length - 1;
  if (nu < 1 || nw < 1) return []; if (nu > 9 || nw > 9) return [{ a, c, s, u0: U[0], u1: U.at(-1), w0: W[0], w1: W.at(-1) }];
  const inn = [], done = []; for (let i = 0; i < nu; i++) { inn.push([]); done.push([]); for (let j = 0; j < nw; j++) { inn[i].push(pip((U[i] + U[i + 1]) / 2, (W[j] + W[j + 1]) / 2, q)); done[i].push(false); } }
  const out = []; for (let t = 0; t < 4; t++) {
    let best = null; for (let i = 0; i < nu; i++) for (let j = 0; j < nw; j++) { if (!inn[i][j]) continue; let jm = nw; for (let i2 = i; i2 < nu && inn[i2][j]; i2++) { let j2 = j; while (j2 < jm && inn[i2][j2]) j2++; jm = j2; let fresh = 0; for (let x = i; x <= i2; x++) for (let y = j; y < jm; y++) if (!done[x][y]) fresh += (U[x + 1] - U[x]) * (W[y + 1] - W[y]); const v = fresh + .2 * (U[i2 + 1] - U[i]) * (W[jm] - W[j]); if (fresh > 5 && (!best || v > best[0])) best = [v, i, i2, j, jm]; } }
    if (!best) break; const [, i, i2, j, jm] = best; for (let x = i; x <= i2; x++) for (let y = j; y < jm; y++) done[x][y] = true; out.push({ a, c, s, u0: U[i], u1: U[i2 + 1], w0: W[j], w1: W[jm] });
  }
  return out;
}

// footprints replaced by hand-made landmarks: x, z, radius
const SKIP = [[4621, 1623, 16], [4616, 1679, 16], [-717, -3166, 6], [-564, -3219, 8], [-6771, -1051, 8], [2936, 5145, 12], [2948, 5154, 8], [-319, -981, 14], [-304, -981, 14]];

export async function buildCity(scene, data, step) {
  const M = a => a.map(v => v / 10);
  const city = { night: [], places: data.places.map(p => [p[0], p[1] / 10, p[2] / 10]) };

  // ---------- terrain: the valley floor is flat; hills start where the buildings stop
  const G = data.terrain, NX = G.nx, NZ = G.nz, TH = new Float32Array(NX * NZ); {
    const n = new Uint16Array(NX * NZ), D = new Float32Array(NX * NZ).fill(99), at = (x, z) => { const i = Math.round((x - G.x) / G.step), j = Math.round((z - G.z) / G.step); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; };
    for (const d of data.blds) { const k = at(d[3] / 10, d[4] / 10); if (k >= 0) n[k]++; } for (const r of data.roads) if (MAJOR.has(r.c)) for (let i = 0; i < r.p.length; i += 2) { const k = at(r.p[i] / 10, r.p[i + 1] / 10); if (k >= 0) n[k] += 2; }
    for (let k = 0; k < n.length; k++) if (n[k] > 1) D[k] = 0;
    for (const f of [1, -1]) for (let a = 0; a < n.length; a++) { const k = f > 0 ? a : n.length - 1 - a, i = k % NX, j = k / NX | 0; for (const [x, y, c] of [[-f, 0, 1], [0, -f, 1], [-f, -f, 1.41], [f, -f, 1.41]]) { const u = i + x, v = j + y; if (u >= 0 && v >= 0 && u < NX && v < NZ) D[k] = Math.min(D[k], D[v * NX + u] + c); } }
    for (let k = 0; k < n.length; k++) { const x = G.x + k % NX * G.step, t = clamp((D[k] - .9) / 6, 0, 1), base = x < -4500 ? 4 : 32, h = Math.max(0, G.h[k] - base) * t * t * (3 - 2 * t); TH[k] = h < 1.5 ? 0 : h; }
  }
  const ground = city.ground = (x, z) => { const u = (x - G.x) / G.step, v = (z - G.z) / G.step, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1) return 0; const k = j * NX + i, a = u - i, b = v - j; return a + b < 1 ? TH[k] + (TH[k + 1] - TH[k]) * a + (TH[k + NX] - TH[k]) * b : TH[k + NX + 1] + (TH[k + NX] - TH[k + NX + 1]) * (1 - a) + (TH[k + 1] - TH[k + NX + 1]) * (1 - b); };

  // ---------- flat layers: painter's order, so coplanar polygons never z-fight
  let order = -100;
  const layer = (b, mat) => { if (!b.count) return null; mat.vertexColors = true; mat.depthTest = false; mat.depthWrite = false; const m = new THREE.Mesh(b.build(), mat); m.renderOrder = order++; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
  const std = (map, rough = .95, extra = {}) => new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: 0, ...extra });
  const tEarth = T.field('earth'), tGrass = T.field('grass'), tFarm = T.field('farm'), tAsph = T.asphalt(), tPave = T.paving(), tConc = T.concrete();
  { const b = new Builder(), R = 9000; b.poly([BOX.x0 - R, BOX.z0 - R, BOX.x1 + R, BOX.z0 - R, BOX.x1 + R, BOX.z1 + R, BOX.x0 - R, BOX.z1 + R], 0, 14, 0xe6d9a0); const m = layer(b, std(T.field('dry'))); m.material.depthWrite = m.material.depthTest = true; }
  { // lawns where the houses are, concrete where shops and warehouses are
    const C = 40, W = 460, H = 390, ox = BOX.x0 - 600, oz = BOX.z0 - 600, n = [new Uint8Array(W * H), new Uint8Array(W * H)], bs = [new Builder(), new Builder()];
    for (const d of data.blds) { const i = Math.floor((d[3] / 10 - ox) / C), j = Math.floor((d[4] / 10 - oz) / C), k = d[0] === 3 || d[0] === 4 || d[0] === 5 ? 1 : 0; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) n[k][(j + c) * W + i + a] = 1; }
    for (const k of [0, 1]) { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { if (!n[k][j * W + i]) continue; let e = i; while (n[k][j * W + e] && e < W - 1) e++; const x = ox + i * C, x2 = ox + e * C, z = oz + j * C; bs[k].poly([x, z, x2, z, x2, z + C, x, z + C], 0, k ? 7 : 9, k ? 0xb9b6ae : 0xe3efc4); i = e; } layer(bs[k], std(k ? tConc : tGrass)); }
  }
  const Z = Object.groupBy(data.zones.map(z => ({ ...z, p: M(z.p) })), z => z.k); city.zones = Z;
  const r0 = rng(4), zl = (ks, map, s, cols) => { const b = new Builder(); for (const k of ks) for (const z of Z[k] || []) b.poly(z.p, 0, s, cols[r0() * cols.length | 0]); return layer(b, std(map)); };
  zl(['farm'], tFarm, 12, [0xffffff, 0xe8f0c8]); zl(['cons'], tEarth, 10, [0xf4efe6]); zl(['ind', 'com', 'civic'], tConc, 7, [0xb9b6ae, 0xc3c0b8]);
  zl(['wood', 'orchard', 'grass', 'park', 'school'], tGrass, 9, [0xe9f4cc, 0xdcebb8]); zl(['marsh'], tGrass, 11, [0xb9a878, 0xa99c6a]); zl(['parking'], tAsph, 9, [0xffffff]); zl(['pitch'], tGrass, 9, [0xd4f0b4, 0xc4e6a6]);
  { // painted stalls: one 2.7 m x 18.1 m tile (two rows nose to nose and an aisle), turned to each lot's longest side
    const b = new Builder(), col = [1, 1, 1]; city.lots = [];
    for (const z of Z.parking || []) { const p = z.p, n = p.length / 2; let L = 0, a = 0; for (let i = 0; i < n; i++) { const dx = p[(i + 1) % n * 2] - p[i * 2], dz = p[(i + 1) % n * 2 + 1] - p[i * 2 + 1], l = Math.hypot(dx, dz); if (l > L) { L = l; a = Math.atan2(dz, dx); } } const c = Math.cos(a), s = Math.sin(a), k = b.count; b.poly(p, 0); for (let i = k; i < b.count; i++) { const x = b.p[i * 3], y = b.p[i * 3 + 2]; b.u[i * 2] = (x * c + y * s) / 2.7; b.u[i * 2 + 1] = (-x * s + y * c) / 18.1; } city.lots.push({ p, c, s, a }); }
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 512; const g = cv.getContext('2d'); g.fillStyle = '#eeeeea'; g.fillRect(0, 512 * (1 - 10.8 / 18.1), 4, 512 * 10.8 / 18.1); g.fillRect(0, 512 * (1 - 5.4 / 18.1) - 2, 64, 4); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; city.stalls = [b, () => std(t, .8, { alphaTest: .4 })];
  }
  // water
  const wmat = new THREE.MeshStandardMaterial({ color: 0x40606a, roughness: .12, metalness: .25, normalMap: T.rippleNormal(), normalScale: new THREE.Vector2(.35, .35) });
  city.water = data.water.map(M); city.isles = data.isles.map(M);
  { const e = new Builder(), b = new Builder(), g = new Builder(); for (const w of city.water) b.poly(w, 0, 9); for (const q of city.isles) g.poly(q, 0, 9); const st = data.streams.map(s => Object.assign(M(s.p), { n: s.n, w: s.c === 'river' || s.n === 'Alameda Creek' ? 26 : s.c === 'canal' ? 9 : 4 })); for (const s of st) { ribbon(e, s, s.w + (s.w > 10 ? 14 : 5), 0, { vScale: 9 }); ribbon(b, s, s.w, 0, { vScale: 9 }); } city.streams = st; layer(e, std(tGrass)); const m = layer(b, wmat); city.waterMat = wmat; m.receiveShadow = true; layer(g, std(tGrass)); }
  await step(.12, 'Laying out the valley floor');

  // ---------- roads. path.hs holds the height of overpasses, ramps and hillside trails
  const drape = (p, h) => { let hill = false; for (let i = 0; i < p.length; i += 2) if (ground(p[i], p[i + 1]) > .2) { hill = true; break; } if (!hill) return [p, h && h.map(v => v / 10)]; const q = [], hs = []; for (let i = 0; i < p.length; i += 2) { const x = p[i], z = p[i + 1], a = h ? h[i / 2] / 10 : 0, put = (x, z, a) => { const g = ground(x, z); q.push(x, z); hs.push(Math.max(a, g > .05 ? g + .3 : 0)); }; put(x, z, a); if (i + 2 >= p.length) break; const X = p[i + 2], Y = p[i + 3], b = h ? h[i / 2 + 1] / 10 : 0, k = Math.ceil(Math.hypot(X - x, Y - z) / 12); for (let c = 1; c < k; c++) put(x + (X - x) * c / k, z + (Y - z) * c / k, a + (b - a) * c / k); } return [q, hs]; };
  const roads = data.roads.map(d => { const major = MAJOR.has(d.c), link = d.c.endsWith('_link'), p0 = M(d.p), flat = new Path(p0), [p, hs] = drape(p0, d.h); let ln = d.l || (major ? LANES[d.c] * (d.o ? 1 : 2) : 0); ln = Math.min(ln, 7);
    const w = major ? ln * LANE + (d.c === 'motorway' ? 5.5 : d.o ? 3 : 5) : link ? Math.max(1, d.l || 1) * LANE + 2.6 : WIDTH[d.c] || 6, r = { ...d, p, w, ln, major, path: new Path(p, hs), nodes: [] }; for (let i = 0; i < d.j.length; i += 3) r.nodes.push({ s: flat.s[d.j[i]], id: d.j[i + 1], use: d.j[i + 2] }); return r; });
  city.roads = roads; const grid = new SegGrid(60), decks = new SegGrid(60); city.grid = grid;
  for (const r of roads) for (let i = 0; i < r.p.length - 2; i += 2) { grid.add(r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], r); const H = r.path.hs; if (H && (H[i / 2] > .02 || H[i / 2 + 1] > .02)) decks.add(r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], [H[i / 2], H[i / 2 + 1], r.w / 2 + (r.major ? 3.4 : 1.2)]); }
  // the surface under someone standing at height y: a deck above their head does not count
  city.floor = (x, z, y = 0) => { let f = ground(x, z); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const s of decks.m.get(decks.key(Math.floor(x / 60) + a, Math.floor(z / 60) + b)) || []) { const dx = s.bx - s.ax, dz = s.bz - s.az, t = clamp(((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) > s.data[2]) continue; const h = s.data[0] + (s.data[1] - s.data[0]) * t; if (h > f && h < y + 1.3) f = h; } return f; };
  const arms = new Map(), nodeRoads = new Map();
  for (const r of roads) r.nodes.forEach((n, i) => { const e = i && i < r.nodes.length - 1 ? 2 : 1; if (r.major) arms.set(n.id, (arms.get(n.id) || 0) + e); if (!nodeRoads.has(n.id)) nodeRoads.set(n.id, []); nodeRoads.get(n.id).push({ r, s: n.s }); });
  city.nodeRoads = nodeRoads;
  // each surface has a flat builder and a raised one
  const KEYS = ['dirt', 'walk', 'foot', 'kerb', 'minor', 'maj', 'yellow', 'white', 'dash', 'zebra'], flat = {}, up = {}; KEYS.forEach(k => { flat[k] = new Builder(); up[k] = new Builder(); });
  const rib = (k, r, s0, s1, w, o = {}) => {
    const P = r.path, p = sliceP(P, s0, s1); if (p.length < 4) return; if (!P.hs) return ribbon(flat[k], p, w, 0, o);
    let s = Math.max(0, s0); const e = .012 * (KEYS.indexOf(k) + 1), ys = [], n = p.length / 2; for (let i = 0; i < n; i++) { if (i) s += Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]); ys.push(P.y(s)); }
    for (let i = 0; i < n - 1;) { const hi = ys[i] > .02 || ys[i + 1] > .02; let j = i + 1; while (j < n - 1 && (ys[j] > .02 || ys[j + 1] > .02) === hi) j++; const q = p.slice(i * 2, j * 2 + 2); hi ? ribbon(up[k], q, w, ys.slice(i, j + 1).map(y => y + e), o) : ribbon(flat[k], q, w, 0, o); i = j; }
  };
  const disc = (b, x, z, rad, s, c) => { const p = []; for (let i = 0; i < 14; i++) p.push(x + Math.cos(i / 14 * 6.283) * rad, z + Math.sin(i / 14 * 6.283) * rad); b.poly(p, 0, s, c); };
  // ---------- signals: mapped signal nodes grouped by junction, then the arms of that junction
  city.lights = []; city.fence = new SegGrid(60); const S = data.signals, sig = new SegGrid(60); for (let i = 0; i < S.length; i += 2) sig.add(S[i] / 10, S[i + 1] / 10, S[i] / 10, S[i + 1] / 10, 1);
  { const seen = new Set(), at = new Map(); for (const r of roads) if (r.major) for (const n of r.nodes) if (arms.get(n.id) >= 3 && !at.has(n.id)) { const q = r.path.at(n.s, {}); if (sig.near(q.x, q.z, 32)) at.set(n.id, [q.x, q.z, r.path.y(n.s)]); }
    const cell = new Map(); for (const [k, p] of at) { const c = Math.floor(p[0] / 60) + ',' + Math.floor(p[1] / 60); cell.has(c) ? cell.get(c).push([k, p]) : cell.set(c, [[k, p]]); } const nearIds = (x, z) => { const o = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const [k, p] of cell.get((Math.floor(x / 60) + a) + ',' + (Math.floor(z / 60) + b)) || []) if (!seen.has(k) && Math.hypot(p[0] - x, p[1] - z) < 42) o.push(k); return o; };
    for (const [id, [x0, z0, y]] of [...at].sort((p, q) => arms.get(q[0]) - arms.get(p[0]))) {
      if (seen.has(id)) continue; const ids = nearIds(x0, z0); ids.forEach(k => seen.add(k)); const x = ids.reduce((s, k) => s + at.get(k)[0], 0) / ids.length, z = ids.reduce((s, k) => s + at.get(k)[1], 0) / ids.length; let R = 0; const out = [];
      for (const k of ids) for (const { r, s } of nodeRoads.get(k)) { if (WALKS.has(r.c) || r.c === 'motorway') continue; const [px, pz] = at.get(k), d0 = Math.hypot(px - x, pz - z); if (r.major) R = Math.max(R, d0 + r.w / 2);
        for (const e of [-1, 1]) { const s1 = s + e * 34; if (s1 < -20 || s1 > r.path.len + 20) continue; const q = r.path.at(s1, {}), d = Math.hypot(q.x - x, q.z - z); if (d < d0 + 10) continue; const a = Math.atan2(q.x - x, q.z - z), old = out.find(o => Math.cos(o.a - a) > .82); if (old) old.w = Math.max(old.w, r.w * (r.o ? 2 : 1)); else out.push({ a, w: r.w * (r.o ? 2 : 1) }); } }
      if (out.length < 3) continue; const main = out.reduce((m, o) => o.w > m.w ? o : m); city.lights.push({ id, ids, x, z, y, R: Math.min(R, 34) + 7.5, a: main.a, arms: out });
    } }
  const signalled = new Set(city.lights.flatMap(l => l.ids));
  for (const r of roads) {
    const L = r.path.len, H = r.path.hs, caps = (k, w, s, c) => { for (const [x, z, d] of [[r.p[0], r.p[1], 0], [r.p.at(-2), r.p.at(-1), L]]) if (r.path.y(d) < .02) disc(flat[k], x, z, w / 2, s, c); };
    if (r.b < 0) continue;
    if (r.c === 'track') { rib('dirt', r, 0, L, r.w, { vScale: 6 }); continue; }
    if (WALKS.has(r.c)) { rib(r.c === 'path' ? 'dirt' : 'foot', r, 0, L, r.w, { vScale: 2.4 }); continue; }
    if (r.major) { if (r.c !== 'motorway') rib('walk', r, 0, L, r.w + 6.4, { vScale: 2.4 }); rib('kerb', r, 0, L, r.w + .5, { vScale: 3, color: 0xd8d5ce }); rib('maj', r, 0, L, r.w, { vScale: 9 }); caps('maj', r.w, 9); }
    else { const c = r.c === 'service' ? 0xe4e1da : 0xffffff; if (r.c === 'residential') { rib('walk', r, 0, L, r.w + 3, { vScale: 2.4, color: 0xe4e0d8 }); rib('kerb', r, 0, L, r.w + .4, { vScale: 3, color: 0xd8d5ce }); } rib('minor', r, 0, L, r.w, { vScale: 7, color: c }); caps('minor', r.w, 7, c); if (!r.c.endsWith('_link')) continue; }
    // markings, cut back at junctions
    const cuts = [[-1, 0], [L, L + 1]], h = r.w / 2;
    for (const n of r.nodes) if ((arms.get(n.id) || 0) >= 3) { let ow = 8; for (const o of nodeRoads.get(n.id)) if (o.r !== r && o.r.major) ow = Math.max(ow, o.r.w / 2); const go = r.c === 'motorway' ? 0 : ow + 5; if (go) cuts.push([n.s - go, n.s + go]);
      if (signalled.has(n.id) && r.c !== 'motorway') for (const sg of [-1, 1]) { const s = n.s + sg * (ow + 2.6); if (s > 3 && s < L - 3) { rib('zebra', r, s - 1.5, s + 1.5, r.w - .8, { uScale: (r.w - .8) / 1.2, vScale: 4 }); const t = s + sg * 3.2; rib('white', r, t - .25, t + .25, r.w - 1, {}); } } }
    cuts.sort((a, b) => a[0] - b[0]); let e = 0;
    for (const [a, b2] of cuts) {
      if (a - e > 6) { const m = r.c === 'motorway', edge = h - (m ? 2.4 : r.o ? 1.7 : 1.9), n = r.ln || 1;
        if (r.o) { const lx = -h + (m ? 1.6 : .5); rib('yellow', r, e, a, .15, { off: lx }); if (m || r.major) rib('white', r, e, a, .15, { off: edge }); const run = edge - lx; for (let k = 1; k < n; k++) rib('dash', r, e, a, .15, { off: lx + run * k / n, uScale: 1, vScale: 12 }); }
        else { rib('yellow', r, e, a, .14, { off: -.16 }); rib('yellow', r, e, a, .14, { off: .16 }); const half = Math.max(1, Math.round(n / 2)); for (const s of [-1, 1]) { rib('white', r, e, a, .14, { off: s * edge }); for (let k = 1; k < half; k++) rib('dash', r, e, a, .14, { off: s * edge * k / half, uScale: 1, vScale: 12 }); } }
      }
      e = Math.max(e, b2);
    }
  }
  const stripe = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const tDash = stripe(4, 64, g => { g.fillStyle = '#eee'; g.fillRect(0, 0, 4, 18); }), tZeb = stripe(32, 4, g => { g.fillStyle = '#eee'; g.fillRect(0, 0, 16, 4); });
  const look = { dirt: () => std(tEarth), walk: () => std(tPave), foot: () => std(tPave), kerb: () => std(tConc), minor: () => std(tAsph), maj: () => std(tAsph, .92), yellow: () => std(null, .8, { color: 0xe0b23a }), white: () => std(null, .8, { color: 0xe8e8e4 }), dash: () => std(tDash, .8, { alphaTest: .5 }), zebra: () => std(tZeb, .8, { alphaTest: .5 }) };
  layer(city.stalls[0], city.stalls[1]());
  city.wet = []; for (const k of KEYS) { const m = look[k](); if (k === 'maj' || k === 'minor') city.wet.push(m); layer(flat[k], m); }
  KEYS.forEach((k, i) => { if (!up[k].count) return; const m = look[k](); m.vertexColors = true; m.polygonOffset = true; m.polygonOffsetFactor = -i * .6; m.polygonOffsetUnits = -i * 3; if (k === 'maj' || k === 'minor') city.wet.push(m); const q = new THREE.Mesh(up[k].build(), m); q.receiveShadow = true; scene.add(q); });
  city.flatOrder = () => order++;
  await step(.24, 'Paving streets, painting lane lines');

  // ---------- overpasses: retaining walls under ramps, slab, piers and barriers on bridges
  const conc = new Builder(), wall = (P, w, bridge, barrier, col = 0xc9c3b6) => { const p = P.p, H = P.hs, n = p.length / 2; if (!H) return;
    for (let i = 0; i < n - 1; i++) { const a = H[i], b = H[i + 1]; if (a < .15 && b < .15) continue; const ax = p[i * 2], az = p[i * 2 + 1], bx = p[i * 2 + 2], bz = p[i * 2 + 3], L = Math.hypot(bx - ax, bz - az); if (L < .05) continue; const nx = -(bz - az) / L * w / 2, nz = (bx - ax) / L * w / 2;
      for (const s of [1, -1]) { const A = [ax + nx * s, az + nz * s], B = [bx + nx * s, bz + nz * s], lo = bridge ? 1.25 : 99, q = [[A[0], Math.max(0, a - lo), A[1]], [B[0], Math.max(0, b - lo), B[1]], [B[0], b, B[1]], [A[0], a, A[1]]]; s > 0 ? conc.quad(q[1], q[0], q[3], q[2], [0, 0, L / 6, 1], col) : conc.quad(...q, [0, 0, L / 6, 1], col); if (barrier && Math.max(a, b) > .9) { const A2 = [A[0], a, A[1]], B2 = [B[0], b, B[1]], t = v => [v[0], v[1] + .85, v[2]]; conc.quad(A2, B2, t(B2), t(A2), [0, 0, L / 6, .2], 0xd6d1c6); conc.quad(B2, A2, t(A2), t(B2), [0, 0, L / 6, .2], 0xd6d1c6); } }
      if (bridge) conc.quad([ax + nx, a - 1.2, az + nz], [bx + nx, b - 1.2, bz + nz], [bx - nx, b - 1.2, bz - nz], [ax - nx, a - 1.2, az - nz], [0, 0, 1, 1], 0x8f8a80); } };
  const piers = (P, w, gap) => { for (let s = gap / 2; s < P.len; s += gap) { const q = P.at(s, {}), y = P.y(s); if (y < 4) continue; if (grid.near(q.x, q.z, 30, g => !WALKS.has(g.data.c) && !(g.data.path.y(0) > 3) && Math.hypot(q.x - g.ax, q.z - g.az) < 400 && Math.hypot(q.x - (g.ax + clamp(((q.x - g.ax) * (g.bx - g.ax) + (q.z - g.az) * (g.bz - g.az)) / ((g.bx - g.ax) ** 2 + (g.bz - g.az) ** 2 || 1), 0, 1) * (g.bx - g.ax)), q.z - (g.az + clamp(((q.x - g.ax) * (g.bx - g.ax) + (q.z - g.az) * (g.bz - g.az)) / ((g.bx - g.ax) ** 2 + (g.bz - g.az) ** 2 || 1), 0, 1) * (g.bz - g.az))) < g.data.w / 2 + 1.5)) continue; for (let u = -w / 2 + 2; u <= w / 2 - 1.5; u += Math.max(5, w - 4)) conc.box(q.x - q.dz * u, (y - 1.2) / 2, q.z + q.dx * u, 1.5, y - 1.2, 1.5, 0xbdb7aa, Math.atan2(q.dx, q.dz)); } };
  const hilly = r => r.path.hs && ground(r.path.at(r.path.len / 2, {}).x, r.path.at(r.path.len / 2, {}).z) > .5;
  for (const r of roads) if (r.path.hs && !hilly(r)) { const w = r.w + (r.major && r.c !== 'motorway' ? 6.4 : 1); wall(r.path, w, r.up, true); if (r.up) piers(r.path, w, 26); }

  // ---------- railways: BART and the Union Pacific lines, at grade unless the map says bridge
  const trackGrid = new SegGrid(60); city.trackGrid = trackGrid; const bed = new Builder(), slab = new Builder(), third = new Builder();
  const rails = data.rails.map(d => { const [p, hs] = drape(M(d.p), d.h); return { ...d, p, path: new Path(p, hs) }; }); city.rails = rails;
  for (const r of rails) { if (r.b < 0) continue; const P = r.path, ys = P.s.map((_, i) => (P.hs ? P.hs[i] : 0) + RAIL), b = r.t ? slab : bed; ribbon(b, r.p, r.t ? 4.4 : 5.2, ys, { uScale: 1, vScale: 4.8 }); for (let i = 0; i < r.p.length - 2; i += 2) trackGrid.add(r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], r);
    const Q = new Path(r.p, ys); wall(Q, r.t ? 4.6 : 6, r.up, false, r.t ? 0xcfccc4 : 0x9c958a); if (r.up) piers(Q, 5, 24); if (r.t) ribbon(third, r.p, .16, ys.map(y => y + .28), { off: 1.75, color: 0x8d9296 }); }
  const mesh = (b, mat, cast = true) => { if (!b.count) return; mat.vertexColors = true; const m = new THREE.Mesh(b.build(), mat); m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m; };
  mesh(bed, std(T.ballast())); mesh(slab, std(T.ballast(true))); mesh(third, std(null, .5)); mesh(conc, std(tConc, .95, { side: THREE.DoubleSide }));
  // join ways end to end for trains; stretches in tunnel break the chain
  city.line = re => { const segs = rails.filter(r => re.test(r.n) && r.b >= 0).map(r => ({ p: r.p.slice(), h: r.path.hs ? r.path.hs.slice() : r.path.s.map(() => 0) })), out = [], K = (x, z) => Math.round(x) + ',' + Math.round(z), E = c => K(c.p.at(-2), c.p.at(-1)), A = c => K(c.p[0], c.p[1]), join = (a, b) => ({ p: a.p.concat(b.p.slice(2)), h: a.h.concat(b.h.slice(1)) });
    while (segs.length) { let c = segs.shift(), again = true; while (again) { again = false; for (let i = 0; i < segs.length; i++) { const s = segs[i]; if (A(s) === E(c)) c = join(c, s); else if (E(s) === A(c)) c = join(s, c); else continue; segs.splice(i, 1); again = true; break; } } out.push(new Path(c.p, c.h)); } return out.sort((a, b) => b.len - a.len); };
  await step(.34, 'Raising the freeways and BART');

  // ---------- hills
  { const p = [], c = [], u = [], ix = [], id = new Int32Array(NX * NZ).fill(-1), col = new THREE.Color(), r = rng(8), put = (i, j) => { const k = j * NX + i; if (id[k] >= 0) return id[k]; const h = TH[k]; p.push(G.x + i * G.step, h ? h : -.4, G.z + j * G.step); u.push(i * 6, j * 6); const s = Math.abs((TH[k + 1] ?? h) - h) + Math.abs((TH[k + NX] ?? h) - h); col.set(0xffeebc).lerp(new THREE.Color(0xa3b56e), clamp(.2 + r() * .3 + (s > 55 ? .25 : 0) - h / 2600, 0, 1)); c.push(col.r, col.g, col.b); return id[k] = p.length / 3 - 1; };
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { const k = j * NX + i; if (!(TH[k] || TH[k + 1] || TH[k + NX] || TH[k + NX + 1])) continue; const a = put(i, j), b = put(i + 1, j), d = put(i, j + 1), e = put(i + 1, j + 1); ix.push(a, d, b, b, d, e); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); const hm = std(T.field('dry'), 1, { vertexColors: true }); hm.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <fog_fragment>', 'float hf=smoothstep(fogNear*2.,max(fogFar*5.,9000.*step(1800.,fogFar)),vFogDepth);gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,hf*.62);'); }; const m = new THREE.Mesh(g, hm); m.receiveShadow = true; scene.add(m); city.hills = m; }

  // ---------- buildings: plain walls and roofs for the whole city, fine detail only near the camera (see city.stream)
  const F = { 0: T.house(), 1: T.apartment(), 2: T.tower(), 3: T.upper(), 4: T.shed(), 5: T.civic(), doors: T.doors(), shop: T.shopfront() }; await step(.42, 'Painting stucco');
  const mats = {}; for (const k in F) { mats[k] = new THREE.MeshStandardMaterial({ map: F[k].map, emissiveMap: F[k].emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, roughness: k == 2 || k == 5 ? .6 : .88, vertexColors: true, side: THREE.DoubleSide }); city.night.push([mats[k], k === 'shop' ? 1.25 : .95]); }
  mats[6] = mats[4]; const tSign = T.signs(), sm = mats.sign = new THREE.MeshStandardMaterial({ map: tSign, emissiveMap: tSign, emissive: 0xffffff, emissiveIntensity: 0, roughness: .5, vertexColors: true }); city.night.push([sm, .8]);
  mats.roof = std(tConc); mats.steel = mats.shingle = std(T.shingle(), .95, { side: THREE.DoubleSide }); mats.plain = std(null, .8, { side: THREE.DoubleSide }); mats.drive = std(tConc, .95, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }); for (const k of ['roof', 'shingle', 'plain', 'drive']) mats[k].vertexColors = true; city.mats = mats; city.tConc = tConc; city.tPave = tPave;
  const bgrid = new Map(); city.bgrid = bgrid; const major = s => s.data.major && s.data.c !== 'motorway';
  const WALL = [0xffffff, 0xfaf0dc, 0xeae6de, 0xf3e4cc, 0xe2e8ea, 0xe9dccb, 0xdfe6da], SHING = [0x8b8580, 0x6f6a66, 0x9a8672, 0x7d6656, 0xa9a49c, 0xb9684a, 0x5f5d60], ROOF = [0xdedbd4, 0xc9c5bc, 0xe8e6e0, 0xb7b3ab], all = [], cells = new Map(), DC = 200;
  const lookOf = o => { const r = rng(o.seed); return { r, tint: WALL[r() * WALL.length | 0], row: r() * 4 | 0, uo: (r() * 4 | 0) / 4, vo: (r() * 4 | 0) / 4, shing: SHING[r() * SHING.length | 0], roofC: ROOF[r() * 4 | 0], hip: r() < .6 }; };
  for (const d of data.blds) {
    const [k, fl, seed] = d, p = []; let x = 0, z = 0; for (let i = 3; i < d.length; i += 2) { x += d[i]; z += d[i + 1]; p.push(x / 10, z / 10); }
    const n = p.length / 2; let cx = 0, cz = 0, R = 0; for (let i = 0; i < n; i++) { cx += p[i * 2] / n; cz += p[i * 2 + 1] / n; } for (let i = 0; i < n; i++) R = Math.max(R, Math.hypot(p[i * 2] - cx, p[i * 2 + 1] - cz));
    const o = { p, k, fl, h: fl * FH[k], x: cx, z: cz, r: R, y: ground(cx, cz), seed: seed * 7919 + (Math.abs(p[0] * 31) | 0) }; if (SKIP.some(q => Math.hypot(cx - q[0], cz - q[1]) < q[2])) continue; all.push(o);
    for (let i = Math.floor((cx - R) / 40); i <= Math.floor((cx + R) / 40); i++) for (let j = Math.floor((cz - R) / 40); j <= Math.floor((cz + R) / 40); j++) { const q = i + ',' + j; let a = bgrid.get(q); if (!a) bgrid.set(q, a = []); a.push(o); }
    const c = Math.floor(cx / DC) + ',' + Math.floor(cz / DC); if (!cells.has(c)) cells.set(c, []); cells.get(c).push(o);
  }
  city.all = all;
  const pitched = (o, get, L0) => { const b = get('shingle'), w = get('plain'), H = o.y + o.h, ov = .5; for (const q of rects(o.p)) { const { c, s, u0, u1, w0, w1 } = q, P = (u, v, y) => [u * c - v * s, y, u * s + v * c], U = u1 - u0, W = w1 - w0, along = U >= W, wd = Math.min(U, W), rise = Math.min(3.4, (wd / 2 + ov) * (o.k === 1 ? .3 : .4)), e = H - ov * .4, top = e + rise, a0 = u0 - ov, a1 = u1 + ov, b0 = w0 - ov, b1 = w1 + ov, hip = L0.hip ? wd / 2 + ov : 0, col = L0.shing, t = 3;
      const slope = (A, B, C, D, len) => b.quad(A, B, C, D, [0, 0, len / t, (wd / 2 + ov) / t], col), end = (A, B, C, len) => hip ? b.tri(A, B, C, col, [0, 0], [len / t, 0], [len / t / 2, 1]) : w.tri(A, B, C, L0.tint);
      if (along) { const m = (w0 + w1) / 2, r0 = P(a0 + hip, m, top), r1 = P(a1 - hip, m, top); slope(P(a0, b1, e), P(a1, b1, e), r1, r0, U); slope(P(a1, b0, e), P(a0, b0, e), r0, r1, U); if (hip) { end(P(a1, b1, e), P(a1, b0, e), r1, W); end(P(a0, b0, e), P(a0, b1, e), r0, W); } else { end(P(u1, b1, e), P(u1, b0, e), P(u1, m, top), W); end(P(u0, b0, e), P(u0, b1, e), P(u0, m, top), W); } }
      else { const m = (u0 + u1) / 2, r0 = P(m, b0 + hip, top), r1 = P(m, b1 - hip, top); slope(P(a1, b1, e), P(a1, b0, e), r0, r1, W); slope(P(a0, b0, e), P(a0, b1, e), r1, r0, W); if (hip) { end(P(a0, b1, e), P(a1, b1, e), r1, U); end(P(a1, b0, e), P(a0, b0, e), r0, U); } else { end(P(a0, w1, e), P(a1, w1, e), P(m, w1, top), U); end(P(a1, w0, e), P(a0, w0, e), P(m, w0, top), U); } } } };
  const base = (o, get) => {
    const { p, k, fl, h: H, y } = o, L0 = lookOf(o), { tint, row, uo, vo } = L0, n = p.length / 2, fh = FH[k], roofed = k < 2 && o.r < 40, par = k === 6 ? .1 : roofed ? 0 : k === 3 ? 1.1 : .8, w = get(k === 6 ? 4 : k), bay = k === 4 ? 7 : k === 0 ? 3.4 : 3.6;
    for (let i = 0; i < n; i++) { const ax = p[i * 2], az = p[i * 2 + 1], bx = p[(i + 1) % n * 2], bz = p[(i + 1) % n * 2 + 1], L = Math.hypot(bx - ax, bz - az); if (L < .3) continue; const u1 = uo + (L < 2 ? .02 : Math.max(1, Math.round(L / bay)) / 4), top = H + par;
      if (k === 0) for (let f = 0; f < fl; f++) w.quad([bx, y + f * fh, bz], [ax, y + f * fh, az], [ax, y + (f + 1) * fh, az], [bx, y + (f + 1) * fh, bz], L < 2 ? [.8, 1 - (row + 1) / 4 + .004, .82, 1 - row / 4 - .004] : [uo, 1 - (row + 1) / 4 + .004, u1, 1 - row / 4 - .004], tint);
      else w.quad([bx, y - .5, bz], [ax, y - .5, az], [ax, y + top, az], [bx, y + top, bz], k === 6 ? [.02, .02, .1, .1] : [uo, vo, u1, vo + (k === 4 ? Math.ceil(H / 13) : top / fh) / 4], tint); }
    if (roofed) pitched(o, get, L0); else get('roof').poly(p, y + H, 6, L0.roofC);
  };
  const detail = (o, get) => {
    const { p, k, h: H, x: cx, z: cz, y } = o; if (k > 5) return; const { tint } = lookOf(o), n = p.length / 2, r = rng(o.seed + 5), pl = get('plain');
    const edges = []; for (let i = 0; i < n; i++) { const ax = p[i * 2], az = p[i * 2 + 1], bx = p[(i + 1) % n * 2], bz = p[(i + 1) % n * 2 + 1], L = Math.hypot(bx - ax, bz - az); if (L > 1.4) edges.push({ ax, az, bx, bz, L, nx: (bz - az) / L, nz: -(bx - ax) / L, mx: (ax + bx) / 2, mz: (az + bz) / 2 }); }
    const at = (e, t, off, v) => [e.ax + (e.bx - e.ax) * t + e.nx * off, y + v, e.az + (e.bz - e.az) * t + e.nz * off];
    if (k === 0 && o.r > 4) { // garage and front door on the street side, with a driveway down to the kerb
      const q = grid.near(cx, cz, 48, s => /residential|unclassified|service|tertiary/.test(s.data.c)); if (!q || y > 1) return; let best = null; for (const e of edges) { if (e.L < 3) continue; const f = ((q.x - cx) * e.nx + (q.z - cz) * e.nz) / (q.d || 1); if (f < .7) continue; const d = (q.x - e.mx) * e.nx + (q.z - e.mz) * e.nz, v = (e.L > 5.4 ? 6 : 0) - d; if (!best || v > best[0]) best = [v, e, d]; }
      if (!best) return; const [, e, dist] = best, two = e.L > 5.4, w = two ? 4.9 : 2.6, side = r() < .5, c = side ? (w / 2 + .5) / e.L : 1 - (w / 2 + .5) / e.L, g = w / 2 / e.L, D = get('doors'); D.quad(at(e, c + g, .06, 0), at(e, c - g, .06, 0), at(e, c - g, .06, 2.2), at(e, c + g, .06, 2.2), two ? [0, 0, .469, 1] : [.704, 0, .937, 1], 0xffffff);
      const run = dist - q.data.w / 2 - 1.2; if (run > 1.5 && run < 30) get('drive').quad(at(e, c + g, .1, .03), at(e, c - g, .1, .03), at(e, c - g, run, .03), at(e, c + g, run, .03), [0, 0, 1, run / 5], 0xdcd8cf);
      const e2 = e.L > w + 2.6 ? e : edges.find(k => k !== e && k.L > 2 && k.nx * e.nx + k.nz * e.nz > .9); if (e2) { const c2 = e2 === e ? (side ? (w + 1.7) / e.L : 1 - (w + 1.7) / e.L) : .5, g2 = .5 / e2.L; D.quad(at(e2, c2 + g2, .07, 0), at(e2, c2 - g2, .07, 0), at(e2, c2 - g2, .07, 2.15), at(e2, c2 + g2, .07, 2.15), [.488, 0, .684, 1], [0xffffff, 0x88a0c0, 0x90b090, 0xc8c8c8][r() * 4 | 0]); }
      if (r() < .4) pl.box(cx + e.nz * 2, y + H + 1.4, cz - e.nx * 2, .9, 2.8, .7, 0x9c6a54, Math.atan2(e.nx, e.nz)); if (r() < .32) { const s = [cx - e.nx * 2.5, cz - e.nz * 2.5]; for (let i = -1; i < 2; i++) pl.box(s[0] + e.nz * i * 1.8, y + H + 1.15, s[1] - e.nx * i * 1.8, 1.7, .06, 1.05, 0x1b2a44, Math.atan2(e.nx, e.nz)); }
      return;
    }
    if (k === 3) for (const e of edges) { if (e.L < 9) continue; const q = grid.near(e.mx + e.nx * 3, e.mz + e.nz * 3, 170, major); if (!q || ((q.x - e.mx) * e.nx + (q.z - e.mz) * e.nz) / (q.d || 1) < .6) continue; const cnt = Math.max(1, Math.round(e.L / 8)), sb = get('shop'), sg = get('sign');
      for (let j = 0; j < cnt; j++) { const t0 = j / cnt, t1 = (j + 1) / cnt, g = .25 / e.L, v = r() * 4 | 0, id = r() * 64 | 0, su = id % 4 / 4, sv = 1 - ((id >> 2) + 1) / 16, w = Math.min(5.2, e.L / cnt - 1) / 2 / e.L, m = (t0 + t1) / 2; sb.quad(at(e, t1 - g, .08, 0), at(e, t0 + g, .08, 0), at(e, t0 + g, .08, 3), at(e, t1 - g, .08, 3), [v / 4, 0, v / 4 + .25, 1], tint); sg.quad(at(e, m + w, .2, 3.75), at(e, m - w, .2, 3.75), at(e, m - w, .2, 4.95), at(e, m + w, .2, 4.95), [su + .004, sv + .001, su + .246, sv + .0615]); }
      const a = at(e, 0, 2.2, 3.25), b = at(e, 1, 2.2, 3.25), A = at(e, 0, 0, 3.25), B = at(e, 1, 0, 3.25), up = v => [v[0], v[1] + .4, v[2]]; pl.quad(b, a, up(a), up(b), undefined, 0xb9a88e); pl.quad(A, B, b, a, undefined, 0x8c8272); pl.quad(up(b), up(a), up(A), up(B), undefined, 0xa39782); for (let j = 0; j <= cnt; j++) { const c = at(e, clamp(j / cnt, .02, .98), 2, 1.6); pl.box(c[0], c[1], c[2], .4, 3.3, .4, 0xd8cbb4, Math.atan2(e.nx, e.nz)); } }
    if (k > 2) { const cnt = Math.min(9, o.r / 9 | 0); for (let i = 0; i < cnt; i++) { const a = r() * 6.28, d = r() * o.r * .6, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (pip(x, z, p)) pl.box(x, y + H + .8, z, 2.4, 1.6, 1.8, 0xc9ccce, edges[0] ? Math.atan2(edges[0].nx, edges[0].nz) : 0); } }
  };
  { const by = new Map(); for (const o of all) { const c = Math.floor(o.x / CH) + ',' + Math.floor(o.z / CH); if (!by.has(c)) by.set(c, []); by.get(c).push(o); }
    city.far = []; let i = 0; for (const [c, list] of by) { if (++i % 12 === 0) await step(.45 + .35 * i / by.size, 'Building 82,000 houses, shops and factories'); const bs = new Map(), get = k => { let b = bs.get(k); if (!b) bs.set(k, b = new Builder()); return b; }; for (const o of list) base(o, get);
      const [a, b] = c.split(',').map(Number), ms = []; for (const [k, q] of bs) { if (!q.count) continue; const m = new THREE.Mesh(q.build(true), mats[k]); m.castShadow = m.receiveShadow = true; scene.add(m); ms.push(m); } city.far.push({ x: (a + .5) * CH, z: (b + .5) * CH, ms }); } city.chunks = by.size; }
  const live = new Map(); city.live = live;
  city.stream = (x, z, sight, budget = 1) => { // sight: how far the fog lets you see
    for (const c of city.far) { const v = Math.hypot(c.x - x, c.z - z) < sight + CH * .75; for (const m of c.ms) m.visible = v; }
    const R = 640, i0 = Math.floor(x / DC), j0 = Math.floor(z / DC), want = [], q = Math.ceil(R / DC); for (let i = -q; i <= q; i++) for (let j = -q; j <= q; j++) { const k = (i0 + i) + ',' + (j0 + j); if (live.has(k) || !cells.has(k)) continue; const d = Math.hypot((i0 + i + .5) * DC - x, (j0 + j + .5) * DC - z); if (d < R) want.push([d, k]); } want.sort((a, b) => a[0] - b[0]);
    for (const [, k] of want.slice(0, budget)) { const bs = new Map(), get = m => { let b = bs.get(m); if (!b) bs.set(m, b = new Builder()); return b; }; for (const o of cells.get(k)) detail(o, get); const ms = []; for (const [m, b] of bs) if (b.count) { const e = new THREE.Mesh(b.build(true), mats[m]); e.castShadow = m !== 'shop' && m !== 'drive' && m !== 'doors'; e.receiveShadow = true; scene.add(e); ms.push(e); } live.set(k, ms); }
    for (const [k, ms] of live) { const [a, b] = k.split(','); if (Math.hypot((+a + .5) * DC - x, (+b + .5) * DC - z) > R + 260) { for (const m of ms) { scene.remove(m); m.geometry.dispose(); } live.delete(k); } }
  };

  city.blocked = (x, z) => {
    const a = bgrid.get(Math.floor(x / 40) + ',' + Math.floor(z / 40)); if (a) for (const o of a) if (pip(x, z, o.p)) return 'b'; if (city.solid) for (const s of city.solid) if (Math.hypot(x - s[0], z - s[1]) < s[2]) return 'l';
    const on = grid.near(x, z, 24); if (!(on && on.d < on.data.w / 2 + 2)) for (const w of city.water) if (pip(x, z, w) && !city.isles.some(q => pip(x, z, q))) return 'w'; return null;
  };
  const sg = new SegGrid(60); for (const s of city.streams) for (let i = 0; i < s.length - 2; i += 2) sg.add(s[i], s[i + 1], s[i + 2], s[i + 3], s.w);
  city.wetAt = (x, z) => { const q = sg.near(x, z, 16); return !!q && q.d < q.data / 2 + 2 || city.water.some(w => pip(x, z, w)) && !city.isles.some(w => pip(x, z, w)); };
  city.heightAt = (x, z) => { const a = bgrid.get(Math.floor(x / 40) + ',' + Math.floor(z / 40)); let h = ground(x, z); if (a) for (const o of a) if (pip(x, z, o.p)) h = Math.max(h, o.y + o.h + 4); return h; };
  return city;
}
