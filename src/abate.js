// Abate: quem é abatido, quantos ficam no plantel e para onde vai a carne (casa, mercado ou quem aparece no sítio).
import { G, emit, clamp } from './core.js'; import { inv, fri, give, keep, room, fridgeCap, fridgeTotal, ITEMS } from './inventory.js'; import { list, def } from './construction.js'; import { MEAT, pens, herd, slaughterAnimal, SPECIES } from './livestock.js'; import { slaughter } from './animals.js'; import { stand, stock } from './traffic.js'; import { sfx } from './audio.js';
export const A = G.abate = { on: {}, min: {}, home: 20, folk: true, day: 0, n: 0, h: 0, s: 0, acc: {} }, HOMES = [0, 10, 20, 30, 50, 100], MEATS = ['frango', 'carne', 'linguica'], KINDS = ['galinha', 'pato', 'coelho', 'porco', 'cabra', 'ovelha', 'vaca'];
export const yieldBy = k => k === 'galinha' ? ['frango', 2] : MEAT[k], minOf = k => A.min[k] ?? (k === 'galinha' ? 4 : 2), nameOf = (k, n = 2) => k === 'galinha' ? (n > 1 ? 'galinhas' : 'galinha') : (SPECIES[k].name + (n > 1 ? 's' : '')).toLowerCase();
G.saveAbate = () => JSON.parse(JSON.stringify(A)); export const loadAbate = o => { if (o) Object.assign(A, o); if (!HOMES.includes(A.home)) A.home = 20; };
/** adultos da espécie com o lugar onde moram; o galo não entra */
export const adults = k => k === 'galinha' ? list.filter(b => b.type === 'galinheiro' && b.done).flatMap(b => (b.data.birds || []).filter(h => h.age >= 1 && h.sex !== 'm').map(h => [b, h])) : pens().filter(b => b.done).flatMap(b => herd(b).filter(h => h.k === k && h.age >= 1).map(h => [b, h]));
/** o próximo a abater: só quando passa do número que o jogador quer manter, nunca um protegido */
export function nextOne(k) { if (!A.on[k]) return null; const L = adults(k); if (L.length <= minOf(k)) return null; return L.filter(([, h]) => !h.pro && !h.out && h !== G.mount).sort((a, b) => a[1].id - b[1].id)[0] || null; }
export function abateJob(w, staff) {
  if (G.mode === 'panel') return null; /* espera o jogador terminar de ajustar */
  for (const k of KINDS) { const r = nextOne(k); if (!r) continue; const [b, h] = r, [m, n] = yieldBy(k); if (room(m) < n) { w._lack = 'Sem espaço para guardar a carne'; continue; } if (staff.some(o => o !== w && o._job?.k === 'abate' && o._job.b === b)) continue; const f = def(b).fence, c = Math.cos(b.ry), s = Math.sin(b.ry); return { k: 'abate', q: k, b, h, x: b.x + (f + .9) * s, z: b.z + (f + .9) * c }; } return null;
}
/** o funcionário terminou: confere de novo se ainda pode, porque o jogador pode ter mudado de ideia */
export function doAbate(j) { if (G.mode === 'panel') return 0; const r = nextOne(j.q); if (!r || r[0] !== j.b) return 0; j.q === 'galinha' ? slaughter(...r) : slaughterAnimal(...r); return 1; }
/** divide a carne: a parte de casa vai para a geladeira e o resto fica no estoque para vender */
G.giveMeat = (k, n, at) => {
  if (A.day !== G.day) { A.day = G.day; A.n = A.h = A.s = 0; } A.acc[k] = (A.acc[k] || 0) + n * A.home / 100; const q = clamp(Math.floor(A.acc[k] + 1e-6), 0, Math.min(n, Math.max(0, fridgeCap() - fridgeTotal()))); A.acc[k] = Math.min(n, A.acc[k] - q); if (q) { fri[k] += q; keep(k, q); emit('kept', { k, n: q, at }); }
  const sh = G.share; G.share = 0; const g = n > q ? give(k, n - q, at) : 0; G.share = sh; A.n++; A.h += q; A.s += g; emit('inv'); const b = A.folk && stand(); if (b && g) stock(b, k, Math.ceil(g / 2));
};
/** quem aparece no portão ou na vendinha pode levar carne? */
G.folkBuys = k => A.folk || !MEATS.includes(k);
G.folkMeat = () => A.folk ? MEATS.filter(k => inv[k] > 0) : [];
export const owned = () => KINDS.filter(k => adults(k).length || A.on[k]); export const what = k => ITEMS[yieldBy(k)[0]].name.toLowerCase();
