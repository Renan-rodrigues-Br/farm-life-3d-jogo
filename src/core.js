// Contexto compartilhado, eventos e utilidades. Cada sistema se registra em G.
export const HALF = 180, N = 360;              // mundo de 360 x 360 m, células de 1 m (antes eram 240: save.js converte)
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
  // terrenos distantes: vizinhos que podem ou não vender, um lago e uma terra barata de um desconhecido
  { id: 5, name: 'Lagoa Azul', x0: -18, x1: 46, z0: 66, z1: 111, price: 48000, level: 5, trees: 12, bushes: 18, rocks: 8, weeds: .7, fert: 1.1, soil: 'Lago com peixes para pescar', gateX: 43, south: 1, far: 1, signZ: 63.5, mix: ['mangueira', 'eucalipto', 'mangueira'], lake: [12, 91, 17, 11.5], owner: { name: 'Seu Januário', look: { man: 1, hue: 210, pants: 28 }, want: 'apego', likes: ['bolo', 'laranja', 'queijo'], say: ['Nasci nesta beira de lago. Só passo para quem eu gosto de verdade.', 'Dinheiro eu tenho pouco e basta. Amizade é que falta.', 'Meu avô pescava aqui. O dourado mais velho ainda mora lá no fundo.'] } },
  { id: 6, name: 'Serra dos Ipês', x0: -78, x1: -14, z0: -112, z1: -86, price: 21000, level: 4, trees: 26, bushes: 10, rocks: 10, weeds: .85, fert: 1.2, soil: 'Mata de ipês, boa de madeira', gateX: -20, far: 1, signZ: -84.6, mix: ['ipe', 'ipe', 'eucalipto'], owner: { name: 'Dona Cema', look: { hair: 'cabelo_rabo', tint: '#8d8580', hue: 285 }, want: 'dinheiro', likes: ['rosa', 'girassol', 'goiaba'], say: ['Negócio é negócio, meu filho. Faça uma oferta que valha a pena.', 'Quero me mudar para perto dos netos. Por um bom preço, eu vou.', 'Já recusei três propostas. Eram uma vergonha.'] } },
  { id: 7, name: 'Chapada Seca', x0: 14, x1: 62, z0: -112, z1: -86, price: 3900, level: 2, trees: 4, bushes: 22, rocks: 30, weeds: .5, fert: .7, soil: 'Terra seca e pedregosa, barata. Dono desconhecido', gateX: 20, far: 1, signZ: -84.6, mix: ['eucalipto'] },
  { id: 8, name: 'Sítio das Mangueiras', x0: 68, x1: 112, z0: -112, z1: -86, price: 26000, level: 4, trees: 22, bushes: 8, rocks: 6, weeds: .8, fert: 1.4, soil: 'Terra boa e sombra de mangueiras', gateX: 74, far: 1, signZ: -84.6, mix: ['mangueira'], owner: { name: 'Compadre Bastião', look: { man: 1, hue: 28 }, want: 'troca', give: ['milho', 300], likes: ['queijo', 'pamonha', 'manga'], say: ['Tenho muito bicho e pouca comida. Milho para mim vale mais que dinheiro.', 'Quem planta bem tem conversa comigo.', 'Aqui é tudo na troca, como no tempo do meu pai.'] } },
  // terras abertas quando a cidade mudou para mais longe: vizinhas de cerca, para crescer sem esbarrar em nada
  { id: 9, name: 'Baixada das Garças', x0: 86, x1: 136, z0: -26, z1: 26, price: 8500, level: 3, trees: 10, bushes: 12, rocks: 9, weeds: .85, fert: 1.25, soil: 'Terra plana e úmida, colheita 25% maior', gateX: 111 },
  { id: 10, name: 'Chapadão do Sol', x0: 104, x1: 164, z0: 45, z1: 115, price: 24000, level: 4, trees: 14, bushes: 10, rocks: 12, weeds: .8, fert: 1.3, soil: 'O maior terreno da região, bom para trator', gateX: 134, south: 1 },
  { id: 11, name: 'Mata do Sabiá', x0: -138, x1: -88, z0: -26, z1: 26, price: 5200, level: 2, trees: 26, bushes: 16, rocks: 14, weeds: .85, fert: 1, soil: 'Muita madeira, solo comum', gateX: -113 },
  { id: 12, name: 'Pasto do Meio', x0: -140, x1: -80, z0: 45, z1: 115, price: 17000, level: 4, trees: 12, bushes: 10, rocks: 10, weeds: .8, fert: 1.1, soil: 'Pasto largo, bom para gado', gateX: -110, south: 1 },
];
/** ponte sobre o rio e estrada que levam aos terrenos do norte */
export const BRIDGE = { x: 0, z0: -78, z1: -50 }, NORTH = -82.5;
export const inLake = (x, z, m = 1) => { for (const l of LOTS) if (l.lake) { const [a, b, r, s] = l.lake; if (((x - a) / (r * m)) ** 2 + ((z - b) / (s * m)) ** 2 < 1) return l; } return null; };
export const lotAt = (x, z, m = 0) => LOTS.find(l => x >= l.x0 + m && x <= l.x1 - m && z >= l.z0 + m && z <= l.z1 - m) || null;
/** faixa livre em frente à porteira; os terrenos do sul têm a entrada do outro lado */
export const gateway = (l, x, z, w = 2.2, d = 5) => Math.abs(x - l.gateX) < w && (l.south ? z < l.z0 + d : z > l.z1 - d);
export const ownedAt = (x, z, m = 0) => { const l = lotAt(x, z); if (!l || !l.owned) return null; if (m) for (const [a, b] of [[-m, 0], [m, 0], [0, -m], [0, m]]) if (!lotAt(x + a, z + b)?.owned) return null; return l; };
/** vizinhos de cerca [oeste, leste, emenda]: com os dois comprados, a faixa do meio some e vira um terreno só */
export const JOINS = [[2, 0, -29], [0, 1, 29], [3, 5, -20], [5, 4, 48], [6, 7, 0], [7, 8, 65], [1, 9, 83], [4, 10, 101], [11, 2, -85], [12, 3, -77]];
/** faixas entre os terrenos, medidas antes de juntar */
export const SEAMS = JOINS.flatMap(([a, b, x]) => { const A = LOTS[a], B = LOTS[b]; return [{ l: A, x0: A.x1, x1: x, z0: A.z0, z1: A.z1 }, { l: B, x0: x, x1: B.x0, z0: B.z0, z1: B.z1 }]; });
export function joinLots() { let n = 0; for (const [a, b, x] of JOINS) { const A = LOTS[a], B = LOTS[b]; if (!A.owned || !B.owned || A.x1 === x) continue; A.x1 = B.x0 = x; n++; } if (n) { emit('joined', n); if (G.mode !== 'menu' && G.time > 1) emit('toast', { t: 'Os terrenos vizinhos se juntaram num só' }); } }
/** pedaços de divisa que ainda separam a sua terra do resto, em segmentos [x0, z0, x1, z1, nx, nz] */
export function borders(l) { const R = [], side = (ax, az, bx, bz, nx, nz) => { const n = Math.round(Math.hypot(bx - ax, bz - az)); let s = -1; for (let i = 0; i <= n; i++) { const t = (i + .5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, open = i < n && !(l.owned && ownedAt(x + nx, z + nz)); if (open && s < 0) s = i; if (!open && s >= 0) { R.push([ax + (bx - ax) * s / n, az + (bz - az) * s / n, ax + (bx - ax) * i / n, az + (bz - az) * i / n, nx, nz]); s = -1; } } }; side(l.x0, l.z0, l.x1, l.z0, 0, -1); side(l.x1, l.z0, l.x1, l.z1, 1, 0); side(l.x1, l.z1, l.x0, l.z1, 0, 1); side(l.x0, l.z1, l.x0, l.z0, -1, 0); return R; }
export const MARKET = { x: 16, z: 50 };
/** mercado da cidade, no fim da estrada: pátio, doca de descarga e bairro ao fundo */
export const CITY = { x: 161, z: 8, x0: 144, x1: 177, z0: -46, z1: 34, gate: 161, dock: [[154.5, 21], [161, 21], [167.5, 21]], doors: [[153.5, 14.4], [161, 14.4], [168.5, 14.4]] };
/** até onde dá para andar */
export const EDGE = HALF - 7;
on('lot', joinLots);
