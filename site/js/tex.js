// All textures are painted on canvases at load; no image files.
import * as THREE from 'three';
import { rng } from './util.js';

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
let maxAniso = 8; export const setAniso = v => { maxAniso = Math.min(8, v); };
function tex(c, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAniso; return t;
}
function noise(g, w, h, r, n, a, dark = '0,0,0', light = '255,255,255', s = 3) {
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${r() < .5 ? dark : light},${r() * a})`; const q = 1 + r() * s; g.fillRect(r() * w, r() * h, q, q); }
}
function stains(g, w, h, r, n, a) {
  for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, l = 20 + r() * 90, gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, `rgba(50,42,34,${a * r()})`); gr.addColorStop(1, 'rgba(50,42,34,0)'); g.fillStyle = gr; g.fillRect(x, y, 2 + r() * 9, l); }
}

export function asphalt() {
  const [c, g] = cv(512, 512), r = rng(1);
  g.fillStyle = '#5a5b5d'; g.fillRect(0, 0, 512, 512); noise(g, 512, 512, r, 26000, .16, '20,20,22', '190,186,178', 2);
  for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(38,38,42,${.1 + r() * .16})`; g.fillRect(r() * 420, r() * 420, 40 + r() * 90, 30 + r() * 70); }
  g.strokeStyle = 'rgba(28,28,30,.55)'; g.lineWidth = 1.4;
  for (let i = 0; i < 9; i++) { let x = r() * 512, y = r() * 512; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 14; k++) g.lineTo(x += (r() - .5) * 34, y += (r() - .4) * 26); g.stroke(); }
  return tex(c);
}
export function paving() { // poured sidewalk with joints every 1.2 m
  const [c, g] = cv(256, 256), r = rng(5); g.fillStyle = '#c9c5bb'; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, r, 5000, .12); g.fillStyle = 'rgba(70,66,60,.5)'; for (const k of [0, 128]) { g.fillRect(k, 0, 2.5, 256); g.fillRect(0, k, 256, 2.5); }
  return tex(c);
}
export function concrete() {
  const [c, g] = cv(256, 256), r = rng(3);
  g.fillStyle = '#c9c6bf'; g.fillRect(0, 0, 256, 256); noise(g, 256, 256, r, 9000, .14);
  for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(80,76,70,${r() * .14})`; g.beginPath(); g.ellipse(r() * 256, r() * 256, 10 + r() * 34, 6 + r() * 22, r() * 3, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(70,66,60,.3)'; g.strokeRect(0, 0, 256, 256); return tex(c);
}
export function ribbed() {
  const [c, g] = cv(128, 128);
  for (let x = 0; x < 128; x++) { const k = x % 32, v = k < 5 ? 255 : k < 8 ? 150 : 214; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, 128); }
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 126, 128, 2); return tex(c);
}
export function greyTile() {
  const [c, g] = cv(128, 128), r = rng(5);
  g.fillStyle = '#6a6e70'; g.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, '#34383b'); gr.addColorStop(.3, '#8f9597'); gr.addColorStop(.55, '#6b7073'); gr.addColorStop(.7, '#2c3033'); gr.addColorStop(1, '#3d4144'); g.fillStyle = gr; g.fillRect(x, 0, 16, 128); }
  g.fillStyle = 'rgba(15,18,20,.4)'; for (let y = 0; y < 128; y += 16) g.fillRect(0, y, 128, 2);
  noise(g, 128, 128, r, 900, .2); return tex(c);
}
// white road railing, 3 m wide: posts, two rails, bars, a yellow reflector
export function field(kind) {
  const [c, g] = cv(256, 256), r = rng(9 + kind.length);
  const base = { farm: '#5d7434', pepper: '#4c6a2f', grass: '#6b8244', dry: '#a8995c', earth: '#94826a', yard: '#a09684' }[kind];
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  if (kind === 'farm' || kind === 'pepper') for (let y = 0; y < 256; y += 16) {
    g.fillStyle = 'rgba(112,88,56,.75)'; g.fillRect(0, y + 11, 256, 5);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${40 + r() * 60},${90 + r() * 70},${28 + r() * 26},.7)`; g.fillRect(r() * 256, y + r() * 10, 3 + r() * 4, 3); }
    if (kind === 'pepper') for (let i = 0; i < 40; i++) { g.fillStyle = `rgb(${190 + r() * 50},${18 + r() * 26},14)`; g.fillRect(r() * 256, y + r() * 10, 2.4, 4); }
  } else noise(g, 256, 256, r, 9000, .2, '40,46,18', kind === 'grass' ? '160,178,96' : kind === 'dry' ? '222,204,140' : '206,190,160', 3);
  return tex(c);
}
export function ballast(slab) { // slab: the concrete track of the high-speed line
  const [c, g] = cv(256, 256), r = rng(13);
  g.fillStyle = slab ? '#a9a8a3' : '#7c756c'; g.fillRect(0, 0, 256, 256); slab ? noise(g, 256, 256, r, 2600, .1, '70,70,68', '215,214,208', 3) : noise(g, 256, 256, r, 9000, .4, '40,36,32', '190,180,168', 4);
  if (slab) { g.fillStyle = '#bdbcb7'; g.fillRect(58, 0, 140, 256); g.fillStyle = '#7d7c78'; g.fillRect(56, 0, 2, 256); g.fillRect(198, 0, 2, 256); for (let y = 0; y < 256; y += 32) { g.fillStyle = '#a3a29d'; g.fillRect(58, y, 140, 2); for (const x of [89, 163]) { g.fillStyle = '#5d5b57'; g.fillRect(x - 7, y + 9, 17, 8); } } }
  // u across a 5 m bed, sleepers every 0.6 m
  if (!slab) for (let y = 0; y < 256; y += 32) { g.fillStyle = '#b1aba0'; g.fillRect(62, y + 6, 132, 14); }
  for (const x of [89, 163]) { g.fillStyle = '#4a3529'; g.fillRect(x - 1, 0, 6, 256); g.fillStyle = '#d3d3d2'; g.fillRect(x, 0, 3, 256); }
  return tex(c);
}

// facade pair: colour + night-emissive. 4 bays x 4 floors, 1024 square.
function facade(paint) {
  const [c, g] = cv(1024, 1024), [e, m] = cv(1024, 1024), r = rng(77);
  m.fillStyle = '#000'; m.fillRect(0, 0, 1024, 1024);
  paint(g, m, r); return { map: tex(c), emissiveMap: tex(e) };
}
const warm = r => ['#ffd48a', '#ffe3b0', '#ffc46b', '#f4ecd8', '#cfe0f5'][r() * 5 | 0];
function glass(g, x, y, w, h, r, base = [70, 92, 108]) {
  const gr = g.createLinearGradient(x, y, x + w * .6, y + h), k = r() * 26;
  gr.addColorStop(0, `rgb(${base[0] + 70 + k},${base[1] + 78 + k},${base[2] + 84 + k})`); gr.addColorStop(.5, `rgb(${base[0] + k},${base[1] + k},${base[2] + k})`); gr.addColorStop(1, `rgb(${base[0] - 24},${base[1] - 22},${base[2] - 18})`);
  g.fillStyle = gr; g.fillRect(x, y, w, h);
}
const lit = (m, x, y, w, h, r, p) => { if (r() < p) { m.globalAlpha = .55 + r() * .45; m.fillStyle = warm(r); m.fillRect(x, y, w, h); m.globalAlpha = 1; } };

// apartments: stucco, sliding doors on balconies, white trim
export const apartment = () => facade((g, m, r) => {
  const cs = ['#dcc9a8', '#c9b79c', '#e4ddcf', '#b9a58c'];
  for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) {
    const x = b * 256, y = f * 256; g.fillStyle = b % 2 ? '#e8dfce' : cs[1]; g.fillRect(x, y, 256, 256);
    if (b % 2 === 0) { g.fillStyle = '#5d5448'; g.fillRect(x + 20, y + 30, 216, 200); glass(g, x + 40, y + 48, 120, 172, r); lit(m, x + 40, y + 48, 120, 172, r, .5); g.fillStyle = '#f2eee6'; g.fillRect(x + 98, y + 48, 5, 172); g.fillStyle = '#efe9dd'; g.fillRect(x + 14, y + 158, 228, 7); for (let k = 0; k < 15; k++) g.fillRect(x + 18 + k * 15, y + 160, 4, 74); g.fillRect(x + 14, y + 230, 228, 10); }
    else { g.fillStyle = '#fbf9f4'; g.fillRect(x + 56, y + 58, 144, 120); glass(g, x + 64, y + 66, 61, 104, r); glass(g, x + 131, y + 66, 61, 104, r); lit(m, x + 64, y + 66, 128, 104, r, .45); }
  }
  noise(g, 1024, 1024, r, 14000, .05);
});
export const tower = () => facade((g, m, r) => {
  g.fillStyle = '#d9c6a6'; g.fillRect(0, 0, 1024, 1024);
  g.fillStyle = '#a4745a'; g.fillRect(0, 0, 60, 1024); g.fillRect(512, 0, 60, 1024); noise(g, 1024, 1024, r, 14000, .06);
  for (let f = 0; f < 4; f++) {
    const y = f * 256; g.fillStyle = '#efe6d4'; g.fillRect(0, y + 236, 1024, 16);
    for (let b = 0; b < 2; b++) {
      const x = b * 512; g.fillStyle = '#33383d'; g.fillRect(x + 92, y + 40, 196, 192); for (let k = 0; k < 3; k++) glass(g, x + 97 + k * 64, y + 45, 58, 124, r, [58, 86, 104]);
      g.fillStyle = '#e8dcc4'; g.fillRect(x + 92, y + 176, 196, 56); lit(m, x + 97, y + 45, 186, 124, r, .5);
      g.fillStyle = '#2e3338'; g.fillRect(x + 344, y + 60, 112, 138); glass(g, x + 349, y + 65, 49, 128, r, [58, 86, 104]); glass(g, x + 402, y + 65, 49, 128, r, [58, 86, 104]); lit(m, x + 349, y + 65, 102, 128, r, .42);
      g.fillStyle = '#7f776a'; g.fillRect(x + 466, y + 120, 36, 70); g.fillStyle = '#5b554b'; for (let q = 0; q < 8; q++) g.fillRect(x + 468, y + 124 + q * 8, 32, 3);
    }
  }
  stains(g, 1024, 1024, r, 22, .15);
});
// houses, one storey per row: beige stucco, white lap siding, blue-grey siding, tan stucco with stone
export const house = () => facade((g, m, r) => {
  for (let f = 0; f < 4; f++) {
    const y = f * 256; g.fillStyle = ['#e6d8bd', '#f1efe9', '#aab6bd', '#cfb893'][f]; g.fillRect(0, y, 1024, 256);
    if (f === 1 || f === 2) { g.fillStyle = 'rgba(60,60,60,.16)'; for (let k = 0; k < 256; k += 15) g.fillRect(0, y + k, 1024, 2.5); }
    if (f === 3) for (let k = 0; k < 150; k++) { const v = r() * 40; g.fillStyle = `rgb(${120 + v},${108 + v},${94 + v})`; g.fillRect(r() * 1010, y + 196 + (r() * 4 | 0) * 15, 14 + r() * 24, 13); }
    for (let b = 0; b < 4; b++) {
      const x = b * 256, w = b === 1 ? 74 : b === 3 ? 0 : 150, h = b === 1 ? 80 : 116; if (!w) continue; const a = x + 128 - w / 2, t = y + 62;
      if (b === 2) { g.fillStyle = f === 1 ? '#33475c' : f === 2 ? '#f4f4f1' : '#6b4a36'; g.fillRect(a - 38, t - 4, 28, h + 8); g.fillRect(a + w + 10, t - 4, 28, h + 8); }
      g.fillStyle = '#fdfcf8'; g.fillRect(a - 9, t - 9, w + 18, h + 18); const n = w > 100 ? 2 : 1; for (let k = 0; k < n; k++) glass(g, a + k * w / n + 2, t, w / n - 4, h, r); lit(m, a, t, w, h, r, .5); g.fillStyle = '#fdfcf8'; g.fillRect(a, t + h * .5, w, 4);
    }
  }
  noise(g, 1024, 1024, r, 16000, .05); stains(g, 1024, 1024, r, 20, .12);
});
// left to right: two-car garage door, front door, one-car garage door, side gate
export const doors = () => facade((g, m, r) => {
  g.fillStyle = '#e9e4d8'; g.fillRect(0, 0, 1024, 1024);
  const gar = (x, w) => { g.fillStyle = '#f7f5ef'; g.fillRect(x, 0, w, 1024); g.fillStyle = 'rgba(90,86,78,.55)'; for (let k = 1; k < 4; k++) g.fillRect(x, k * 256 - 4, w, 8); const n = Math.round(w / 100); for (let a = 0; a < n; a++) for (let k = 0; k < 4; k++) { const X = x + (a + .12) * w / n, Y = k * 256 + 40; if (!k) { glass(g, X, Y, w / n * .76, 170, r); } else { g.strokeStyle = 'rgba(120,114,104,.8)'; g.lineWidth = 6; g.strokeRect(X, Y, w / n * .76, 170); } } };
  gar(0, 480); g.fillStyle = '#7b2f22'; g.fillRect(500, 0, 200, 1024); g.fillStyle = '#5f2118'; g.fillRect(530, 330, 58, 300); g.fillRect(612, 330, 58, 300); g.fillRect(530, 690, 58, 270); g.fillRect(612, 690, 58, 270); glass(g, 530, 70, 140, 200, r); m.fillStyle = '#ffdf9e'; m.fillRect(530, 70, 140, 200); g.fillStyle = '#d9b14a'; g.beginPath(); g.arc(680, 600, 12, 0, 7); g.fill();
  gar(720, 240); g.fillStyle = '#8a6d4c'; g.fillRect(964, 0, 60, 1024);
});
export function shingle() {
  const [c, g] = cv(256, 256), r = rng(77); g.fillStyle = '#c9c4bc'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) for (let x = -16; x < 256; x += 21) { const v = 176 + r() * 62; g.fillStyle = `rgb(${v},${v - 3},${v - 8})`; g.fillRect(x + (y / 16 % 2) * 10, y, 20, 13); } noise(g, 256, 256, r, 5000, .16);
  return tex(c);
}
export const upper = () => facade((g, m, r) => {
  const cs = ['#e8e4da', '#cfd6d8', '#e5d2b4', '#d8b9a0'];
  for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) {
    const x = b * 256, y = f * 256; g.fillStyle = cs[f]; g.fillRect(x, y, 256, 256); g.fillStyle = 'rgba(90,82,70,.3)'; g.fillRect(x, y + 248, 256, 6);
    g.fillStyle = '#f5f4f0'; g.fillRect(x + 30, y + 54, 196, 136); for (let k = 0; k < 3; k++) glass(g, x + 38 + k * 62, y + 62, 56, 120, r, [66, 96, 120]); if (r() < .4) lit(m, x + 38, y + 62, 180, 120, r, 1);
  }
  noise(g, 1024, 1024, r, 12000, .07); stains(g, 1024, 1024, r, 46, .3);
});
// tilt-up concrete: joints, a colour band, high windows on some panels
export const shed = () => facade((g, m, r) => {
  g.fillStyle = '#e4e2dc'; g.fillRect(0, 0, 1024, 1024); noise(g, 1024, 1024, r, 12000, .05);
  for (let x = 0; x < 1024; x += 256) { g.fillStyle = 'rgba(90,90,90,.4)'; g.fillRect(x, 0, 4, 1024); }
  for (let f = 0; f < 4; f++) { const y = f * 256; g.fillStyle = 'rgba(96,120,150,.5)'; g.fillRect(0, y + 28, 1024, 26); for (let k = 0; k < 4; k++) if ((k + f) % 2) { glass(g, k * 256 + 40, y + 92, 176, 74, r); lit(m, k * 256 + 40, y + 92, 176, 74, r, .35); } }
  stains(g, 1024, 1024, r, 24, .14);
});
export const civic = () => facade((g, m, r) => {
  g.fillStyle = '#dcd4c6'; g.fillRect(0, 0, 1024, 1024); noise(g, 1024, 1024, r, 12000, .06);
  for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) { const x = b * 256, y = f * 256; g.fillStyle = '#b9ae9c'; g.fillRect(x, y, 26, 256); g.fillStyle = '#f0ede6'; g.fillRect(x + 44, y + 46, 192, 160); for (let k = 0; k < 3; k++) glass(g, x + 50 + k * 62, y + 52, 57, 148, r, [48, 88, 128]); lit(m, x + 50, y + 52, 181, 148, r, .28); g.fillStyle = '#a8432f'; g.fillRect(x, y + 226, 256, 22); }
});
// ground-floor shopfronts, 4 variants x 1 row, u repeats
export const shopfront = () => {
  const [c, g] = cv(1024, 256), [e, m] = cv(1024, 256), r = rng(31); m.fillStyle = '#000'; m.fillRect(0, 0, 1024, 256);
  for (let k = 0; k < 4; k++) { const x = k * 256; g.fillStyle = ['#cbb594', '#b9b2a6', '#d8cdb8', '#a5907a'][k]; g.fillRect(x, 0, 256, 256); g.fillStyle = '#2c3034'; g.fillRect(x + 16, 26, 224, 230); for (let q = 0; q < 4; q++) { const X = x + 22 + q * 54; glass(g, X, 32, 50, q === 1 + k % 2 ? 220 : 186, r); } g.fillStyle = '#6e675c'; for (const q of [0, 1, 2, 3]) if (q !== 1 + k % 2) g.fillRect(x + 22 + q * 54, 222, 50, 34); m.globalAlpha = .8; m.fillStyle = warm(r); m.fillRect(x + 22, 32, 212, 186); m.globalAlpha = 1; }
  return { map: tex(c), emissiveMap: tex(e) };
};

// made-up shop names, none of them a real business
export const SIGNS = ['BOBA TEA', 'INDIAN GROCERY', 'TAQUERIA', 'NAIL SALON', 'DENTAL CARE', 'SUSHI', 'HALAL GRILL', 'DONUTS', 'PHO NOODLE', 'DOSA HOUSE', 'DUMPLINGS', 'LAUNDROMAT', 'TAX & NOTARY', 'YOGA', 'OPTOMETRY', 'PET SUPPLY', 'KABOB HOUSE', 'BAKERY', 'HARDWARE', 'PHARMACY', 'COFFEE', 'PIZZA', 'HAIR SALON', 'AUTO PARTS', 'MATH TUTORING', 'KARATE', 'MUSIC LESSONS', 'REAL ESTATE', 'DRY CLEANERS', 'FLORIST', 'BURGERS', 'THAI KITCHEN', 'HOT POT', 'SPICES & SWEETS', 'BIKE SHOP', 'GAMES & COMICS', 'FROZEN YOGURT', 'MARKET', 'MASSAGE', 'SMOG CHECK', 'SHIP & MAIL', 'CHAAT CAFE', 'BARBER', 'JEWELRY', 'FABRICS', 'TIRES', 'WINGS', 'ICE CREAM', 'PRESCHOOL', 'FITNESS', 'INSURANCE', 'PRINTING', 'BREAKFAST', 'TEA HOUSE', 'KOREAN BBQ', 'ROTI & CURRY', 'BOOKS', 'ANTIQUES', 'THRIFT SHOP', 'CAMERA', 'GARDEN CENTER', 'SHOE REPAIR', 'DELI', 'TOYS'];
export function signs() {
  const [c, g] = cv(2048, 2048), r = rng(9), C = [['#f4f1ea', '#b3241c'], ['#f4f1ea', '#1d4f8f'], ['#f4f1ea', '#1f6b3f'], ['#23272b', '#ffffff'], ['#7d2320', '#fff3d6'], ['#f4f1ea', '#c4691a'], ['#1f3d5c', '#ffffff']];
  g.textAlign = 'center'; g.textBaseline = 'middle';
  SIGNS.forEach((t, i) => { const x = i % 4 * 512, y = (i >> 2) * 128, [bg, fg] = C[r() * 7 | 0]; g.fillStyle = bg; g.fillRect(x, y, 512, 128); g.fillStyle = fg; let z = 78; do { g.font = `800 ${z}px "Noto Sans SC",Arial,sans-serif`; z -= 4; } while (g.measureText(t).width > 460); g.fillText(t, x + 256, y + 66); });
  return tex(c);
}
export function label(text, { bg = '#b3201a', fg = '#ffe9a8', w = 1024, h = 192, font = '900', vertical = false, border = true } = {}) {
  const [c, g] = cv(vertical ? h : w, vertical ? w : h), W = c.width, H = c.height;
  g.fillStyle = bg; g.fillRect(0, 0, W, H); if (border) { g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(10, 10, W - 20, H - 20); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const f = s => `${font} ${s}px "Noto Serif SC","Noto Serif CJK SC","Songti SC","SimSun",serif`;
  if (vertical) { const s = Math.min(W * .7, H / text.length * .86); g.font = f(s); [...text].forEach((t, i) => g.fillText(t, W / 2, H * (i + .5) / text.length)); }
  else { g.font = f(H * .62); g.fillText(text, W / 2, H * .54, W * .92); }
  const t = tex(c, true, false); return t;
}
export function leaf() {
  const [c, g] = cv(256, 256), r = rng(41);
  for (let i = 0; i < 260; i++) { const a = r() * 7, d = Math.sqrt(r()) * 112, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, v = r(); g.save(); g.translate(x, y); g.rotate(r() * 7); g.fillStyle = `rgb(${96 + v * 92},${126 + v * 88},${54 + v * 50})`; g.beginPath(); g.ellipse(0, 0, 11, 5.6, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(40,60,20,.45)'; g.beginPath(); g.moveTo(-10, 0); g.lineTo(10, 0); g.stroke(); g.restore(); }
  const t = tex(c, true, false); return t;
}
export function glow() {
  const [c, g] = cv(128, 128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return tex(c, true, false);
}
export function rippleNormal() {
  const N = 128, [c, g] = cv(N, N), id = g.createImageData(N, N), T = Math.PI * 2 / N;
  const h = (x, y) => Math.sin((x * 3 + y) * T) + .7 * Math.sin((x - 4 * y) * T + 1) + .5 * Math.sin((5 * x + 6 * y) * T + 2) + .3 * Math.sin((9 * x - 7 * y) * T);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; id.data[i] = 128 + (h(x - 1, y) - h(x + 1, y)) * 60; id.data[i + 1] = 128 + (h(x, y - 1) - h(x, y + 1)) * 60; id.data[i + 2] = 255; id.data[i + 3] = 255; }
  g.putImageData(id, 0, 0); return tex(c, false);
}
