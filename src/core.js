// Contexto compartilhado, eventos e utilidades. Cada sistema se registra em G.
export const HALF = 120, N = 240;              // mundo de 240 x 240 m, células de 1 m
export const G = { time: 0, paused: true, mode: 'menu', opts: { quality: 'auto', regrow: false, volume: .7, snap: true } };

const subs = {};
export const on = (e, f) => { (subs[e] ||= []).push(f); };
export const emit = (e, d) => { for (const f of subs[e] || []) f(d); };

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const cell = (x, z) => { const i = Math.floor(x + HALF), j = Math.floor(z + HALF); return i < 0 || j < 0 || i >= N || j >= N ? -1 : i + j * N; };
export const cellX = c => c % N - HALF + .5;
export const cellZ = c => Math.floor(c / N) - HALF + .5;
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
export const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 9, y * 2.1) * .3 + noise(x * 4.3, y * 4.3 + 7) * .15;
export const money = v => 'R$ ' + Math.round(v).toLocaleString('pt-BR');

// Células de uma área circular ou de uma faixa orientada
export function cellsIn(x, z, r, f) {
  for (let j = Math.floor(z - r); j <= z + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) {
    const dx = i + .5 - x, dz = j + .5 - z; if (dx * dx + dz * dz <= r * r) { const c = cell(i + .5, j + .5); if (c >= 0) f(c, i + .5, j + .5); }
  }
}
export function cellsRect(x, z, ry, hw, hd, f) {
  const s = Math.sin(ry), c = Math.cos(ry), R = Math.hypot(hw, hd) + 1;
  for (let j = Math.floor(z - R); j <= z + R; j++) for (let i = Math.floor(x - R); i <= x + R; i++) {
    const dx = i + .5 - x, dz = j + .5 - z, u = dx * c - dz * s, v = dx * s + dz * c;
    if (Math.abs(u) <= hw && Math.abs(v) <= hd) { const q = cell(i + .5, j + .5); if (q >= 0) f(q, i + .5, j + .5); }
  }
}

// Propriedades do mapa: tudo que varia entre terrenos fica nesta tabela
export const LOTS = [
  { id: 0, name: 'Sítio do Começo', x0: -26, x1: 26, z0: -26, z1: 26, price: 0, level: 1, trees: 16, bushes: 22, rocks: 13, weeds: .93, fert: 1, soil: 'Solo comum', gateX: 0 },
  { id: 1, name: 'Várzea do Riacho', x0: 32, x1: 80, z0: -26, z1: 26, price: 1500, level: 1, trees: 9, bushes: 14, rocks: 5, weeds: .96, fert: 1.35, soil: 'Solo fértil, colheita 35% maior', gateX: 56 },
  { id: 2, name: 'Morro das Pedras', x0: -82, x1: -32, z0: -26, z1: 26, price: 3200, level: 2, trees: 20, bushes: 18, rocks: 42, weeds: .8, fert: .85, soil: 'Muita pedra e madeira, solo fraco', gateX: -57 },
  { id: 3, name: 'Fazenda Boa Vista', x0: -74, x1: -22, z0: 45, z1: 91, price: 6500, level: 3, trees: 12, bushes: 0, rocks: 12, weeds: .9, fert: 1.15, soil: 'Campo aberto, bom para gado e celeiros', gateX: -48, south: 1 },
  { id: 4, name: 'Campo Grande', x0: 50, x1: 98, z0: 45, z1: 91, price: 12000, level: 4, trees: 8, bushes: 0, rocks: 8, weeds: .9, fert: 1.5, soil: 'Terra roxa, colheita 50% maior', gateX: 74, south: 1 },
];
export const lotAt = (x, z, m = 0) => LOTS.find(l => x >= l.x0 + m && x <= l.x1 - m && z >= l.z0 + m && z <= l.z1 - m) || null;
/** faixa livre em frente à porteira; os terrenos do sul têm a entrada do outro lado */
export const gateway = (l, x, z, w = 2.2, d = 5) => Math.abs(x - l.gateX) < w && (l.south ? z < l.z0 + d : z > l.z1 - d);
export const ownedAt = (x, z, m = 0) => { const l = lotAt(x, z, m); return l && l.owned ? l : null; };
export const MARKET = { x: 16, z: 50 };
/** mercado da cidade, no fim da estrada: pátio, doca de descarga e bairro ao fundo */
export const CITY = { x: 101, z: 8, x0: 84, x1: 114, z0: -11, z1: 34, gate: 101, dock: [[94.5, 21], [101, 21], [107.5, 21]], doors: [[93.5, 14.4], [101, 14.4], [108.5, 14.4]] };
