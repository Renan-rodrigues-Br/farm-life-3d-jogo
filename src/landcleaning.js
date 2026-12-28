// LandCleaningSystem: o que cada ferramenta ou implemento faz no terreno.
import { G, emit, cellsIn, cellsRect, cellX, cellZ, ownedAt, lotAt } from './core.js';
import { veg, cutWeed, hit, touch, nearest, around, flatten } from './vegetation.js';
import { give } from './inventory.js';
import { height, level, paint, graded, bump } from './terrain.js';
import { harvest, till, plant, water, soilState, soil, blocked, restore, CROPS } from './farming.js';
import * as FX from './effects.js';
import { sfx } from './audio.js'; import { struck, chopped, yieldOf, logsOf } from './mining.js';

const hintAt = {}; export const hint = (k, t) => { if (G.time - (hintAt[k] ?? -99) > 4) { hintAt[k] = G.time; emit('toast', { t, kind: 'warn' }); } };
const own = (x, z) => { if (ownedAt(x, z)) return true; hint('own', lotAt(x, z) ? 'Este terreno está à venda. Compre-o na placa da entrada.' : 'Aqui é área pública. Trabalhe dentro do seu terreno.'); return false; };
let acc = 0; G.seed = 'milho';
export function mow(cells) {
  let n = 0; for (const [c, x, z] of cells) if (veg[c] && ownedAt(x, z) && cutWeed(c)) { n++; FX.clippings(x, height(x, z) + .4, z); }
  if (n) { acc += n * .34; const k = Math.floor(acc); if (k) { acc -= k; give('palha', k); } emit('cut', n); } return n;
}
export function breakItem(it, dmg, x, z) {
  if (it.lot < 0) { hint('own', 'Esta mata é preservada. Use as árvores do seu terreno.'); return false; }
  const y = height(it.x, it.z), rock = it.type === 'rock'; touch(it); const dead = hit(it, dmg, it.x - x, it.z - z);
  if (rock) struck(it, dmg, x, z, dead); else if (it.type === 'bush') { FX.debris(it.x, y + .5, it.z, '#5f9134', 7); sfx('leaf'); } else chopped(it, dmg, x, z, dead);
  if (dead) {
    if (rock) give('pedra', yieldOf(it), [it.x, it.z]);
    if (it.type === 'bush') give('madeira', 1, [it.x, it.z]); if (it.type === 'stump') give('madeira', 2, [it.x, it.z]);
    emit('clear', it.type);
  }
  return true;
}
G.onTreeLand = it => { const y = height(it.x, it.z); const B = Math.max(1, it.s); for (let i = 1; i < 6 * B; i++) FX.dust(it.x + it.fx * i, y + .3, it.z + it.fz * i, 5); FX.debris(it.x + it.fx * 4, y + .7, it.z + it.fz * 4, it.kind === 'ipe' ? '#ffd83a' : '#6fa53a', 26 * B | 0); sfx('thud', .8 + .25 * B); G.shake?.(.35 * B, it.x, it.z); };
G.onTreeDone = it => { give('madeira', it._logs || 11, [it.x + it.fx * 2, it.z + it.fz * 2]); };

const list = (x, z, r) => { const a = []; cellsIn(x, z, r, (c, u, v) => a.push([c, u, v])); return a; };
const mine = dmg => (x, z, P) => { const b = nearest(x, z, 1.35, ['rock']); if (b) breakItem(b, dmg, P.x, P.z); else sfx('swish'); };
const axe = dmg => (x, z, P) => { const b = nearest(x, z, 1.35, ['tree', 'stump', 'bush']); if (b) breakItem(b, dmg, P.x, P.z); else sfx('swish'); };
export const TOOLS = {
  foice: { name: 'Foice', slot: 0, anim: 'swing', time: .52, range: 1.35, r: 1.3, desc: 'Corta mato e colhe milho', use(x, z, P) { if (!own(x, z)) return; const a = list(x, z, 1.3); let n = mow(a); for (const [c] of a) if (harvest(c)) n++; const b = nearest(x, z, 1.1, ['bush']); if (b) breakItem(b, 1, P.x, P.z); sfx(n ? 'cut' : 'swish'); } },
  machado: { name: 'Machado', slot: 1, anim: 'chop', time: .62, range: 1.2, r: .5, desc: 'Derruba árvores, tocos e arbustos', use: axe(1) },
  machado_aco: { name: 'Machado de aço', slot: 1, price: 380, level: 2, keep: 1, anim: 'chop', time: .6, range: 1.2, r: .5, desc: 'O dobro da força em cada machadada', use: axe(2) },
  machado_ouro: { name: 'Machado de mestre', slot: 1, price: 1700, level: 4, keep: 1, anim: 'chop', time: .57, range: 1.2, r: .5, desc: 'Três vezes a força: derruba uma centenária em seis golpes', use: axe(3) },
  picareta: { name: 'Picareta', slot: 2, anim: 'chop', time: .66, range: 1.2, r: .5, at: .55, desc: 'Quebra pedras', use: mine(1) },
  picareta_aco: { name: 'Picareta de aço', slot: 2, price: 420, level: 2, keep: 1, anim: 'chop', time: .64, range: 1.2, r: .5, at: .55, desc: 'O dobro da força em cada golpe', use: mine(2) },
  picareta_ouro: { name: 'Picareta de mestre', slot: 2, price: 1900, level: 4, keep: 1, anim: 'chop', time: .6, range: 1.2, r: .5, at: .55, desc: 'Três vezes a força: racha rochedos em seis golpes', use: mine(3) },
  enxada: { name: 'Enxada', slot: 3, anim: 'chop', time: .5, range: 1.35, r: 1.15, desc: 'Prepara o solo para plantar', use(x, z) { if (!own(x, z)) return; let n = 0, w = 0; cellsIn(x, z, 1.15, c => { if (till(c)) n++; else if (soilState(c) === 'mato') w++; }); if (n) { FX.dust(x, height(x, z) + .1, z, 5); sfx('dig'); } else { sfx('swish'); if (w) hint('weed', 'Corte o mato antes de arar.'); } } },
  sementes: { name: 'Sementes', slot: 4, anim: 'sow', time: .34, range: 1.35, r: 1.15, desc: 'Planta no solo arado', use(x, z) { if (!own(x, z)) return; let n = 0, need = false; cellsIn(x, z, 1.15, c => { if (soilState(c) !== 'arado') return; if (!G.inv.take(CROPS[G.seed].item, 1)) { need = true; return; } plant(c, G.seed); n++; }); if (n) { sfx('sow'); FX.debris(x, height(x, z) + .4, z, '#ffd23f', 4); } else if (need) hint('seed', 'Acabaram as sementes desta planta. Compre no mercado ou escolha outra na roda de ferramentas.'); else hint('soil', 'Plante em solo arado.'); } },
  regador: { name: 'Regador', slot: 5, anim: 'pour', time: .3, range: 1.35, r: 1.3, desc: 'Molha a plantação', use(x, z) { if (G.water <= 0) { hint('dry', 'Regador vazio. Encha no poço ou no rio.'); return; } let n = 0; cellsIn(x, z, 1.3, c => { if (water(c)) n++; }); G.water = Math.max(0, G.water - 1); FX.splash(x, height(x, z) + .5, z); sfx('water'); emit('inv'); } },
  rastelo: { name: 'Rastelo', slot: 6, anim: 'chop', time: .5, range: 1.35, r: 1.15, desc: 'Desfaz o arado: a terra volta a ser gramado', use(x, z) { if (!own(x, z)) return; let n = 0; cellsIn(x, z, 1.15, c => { if (restore(c)) n++; }); if (n) { FX.dust(x, height(x, z) + .1, z, 5); sfx('dig'); emit('restore', n); } else { sfx('swish'); hint('rake', 'O rastelo desfaz terra arada.'); } } },
  rocadeira: { name: 'Roçadeira', slot: 0, price: 380, level: 1, anim: 'hold', time: .12, range: 1.7, r: 1.75, motor: 'trim', desc: 'Substitui a foice: corte contínuo e mais largo', use(x, z, P) { if (!own(x, z)) return; const a = list(x, z, 1.75); mow(a); for (const [c] of a) harvest(c); const b = nearest(x, z, 1.3, ['bush']); if (b) breakItem(b, .3, P.x, P.z); } },
  motosserra: { name: 'Motosserra', slot: 1, price: 650, level: 2, anim: 'hold', time: .16, range: 1.25, r: .5, motor: 'saw', desc: 'Substitui o machado: derruba em segundos', use(x, z, P) { const b = nearest(x, z, 1.35, ['tree', 'stump', 'bush']); if (b) breakItem(b, .45, P.x, P.z); } },
};
// implementos: área de trabalho em relação ao trator
export const IMPLEMENTS = {
  triturador: { name: 'Triturador', price: 0, z: -1.95, hw: 1.3, desc: 'Corta mato e tritura arbustos em faixa larga', drag: .8 },
  arado: { name: 'Arado', price: 520, level: 1, z: -2, hw: 1.15, desc: 'Ara o solo limpo em faixas', drag: .6 },
  niveladora: { name: 'Grade niveladora', price: 460, level: 1, z: -2, hw: 1.3, desc: 'Nivela o terreno para construir', drag: .65 },
  carregadeira: { name: 'Carregadeira frontal', price: 980, level: 2, z: 2.65, hw: 1, desc: 'Arranca pedras, tocos e arbustos', drag: .7 },
  semeadeira: { name: 'Semeadeira', price: 1400, level: 2, z: -2.05, hw: 1.25, desc: 'Planta em faixas a semente escolhida, em solo arado', drag: .75 },
  pulverizador: { name: 'Pulverizador', price: 1300, level: 2, z: -2.2, hw: 1.8, desc: 'Rega a plantação em faixas largas, sem encher regador', drag: .95 },
  reboque: { name: 'Reboque', price: 1600, level: 2, z: -2.8, hw: .9, desc: 'Leva carga: mais 250 itens de estoque', drag: .95 },
  colheitadeira: { name: 'Colheitadeira', price: 4800, level: 3, z: -1.6, hw: 1.25, desc: 'Colhe tudo o que está maduro em faixas', drag: .75 },
};
export function workImplement(k, x, z, ry, speed, dt) {
  if (G.wear?.[k] >= 1) return hint('brk', `${IMPLEMENTS[k].name} com defeito. Conserte em Minha gente, na Oficina.`);
  const I = IMPLEMENTS[k], wx = x + Math.sin(ry) * I.z, wz = z + Math.cos(ry) * I.z; if (Math.abs(speed) < .3 && k !== 'carregadeira') return; if (!ownedAt(wx, wz)) { if (lotAt(wx, wz)) own(wx, wz); return; }
  const y = height(wx, wz);
  if (k === 'triturador') { const a = []; cellsRect(wx, wz, ry, I.hw, .9, (c, u, v) => a.push([c, u, v])); if (mow(a)) sfx('cut', .4); for (const b of around(wx, wz, 1.5, ['bush'])) breakItem(b, 9, x, z); }
  if (k === 'arado') { let n = 0, w = 0; cellsRect(wx, wz, ry, I.hw, .7, c => { if (till(c)) n++; else if (soilState(c) === 'mato') w++; }); if (n) { FX.dust(wx, y + .2, wz, 3); emit('plough', n); } else if (w > 2) hint('weed', 'Corte o mato antes de arar.'); }
  if (k === 'semeadeira') { let n = 0, need = false; cellsRect(wx, wz, ry, I.hw, .7, c => { if (soilState(c) !== 'arado') return; if (!G.inv.take(CROPS[G.seed].item, 1)) { need = true; return; } plant(c, G.seed); n++; }); if (n) sfx('sow', .5); else if (need) hint('seed', `Acabou: ${CROPS[G.seed].name.toLowerCase()}. Compre sementes ou toque no implemento para trocar.`); }
  if (k === 'pulverizador') { let n = 0; cellsRect(wx, wz, ry, I.hw, .8, c => { if (water(c)) n++; }); if (n) { FX.splash(wx, y + .5, wz); sfx('water', .3); } }
  if (k === 'colheitadeira') { let n = 0; cellsRect(wx, wz, ry, I.hw, .8, c => { if (harvest(c)) n++; }); if (n) { sfx('cut', .6); FX.clippings(wx, y + .6, wz); } }
  if (k === 'niveladora') { let bad = false; cellsRect(wx, wz, ry, 1.5, 1.2, c => { if (blocked[c]) bad = true; }); if (bad) return; const d = level(wx, wz, 2.1, Math.min(1, dt * 5)); if (d > .002) { FX.dust(wx, y + .15, wz, 1); emit('graded', d); } cellsRect(wx, wz, ry, I.hw, .7, c => { if (soil[c] && soilState(c) === 'arado') restore(c); }); let w = 0; cellsRect(wx - Math.sin(ry) * .8, wz - Math.cos(ry) * .8, ry, I.hw, .7, (c, u, v) => { const st = soilState(c); if (st === 'mato') w++; else if (st === 'livre' && !graded[c] && bump(u, v) < .16) flatten(c); }); if (w > 3) hint('weed', 'Aqui tem mato: corte antes, com o triturador, para o chão ficar pronto.'); }
  if (k === 'carregadeira') for (const b of around(wx, wz, 1.55, ['rock', 'stump', 'bush'])) breakItem(b, dt * 13, x, z);
}
