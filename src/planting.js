// Ordem "Plantar" em um toque: escolhe a planta e o jogo cuida do lugar, das sementes e da ferramenta.
import { G, LOTS, HALF, N, cell, cellX, cellZ, lotAt, inLake, gateway, emit } from './core.js';
import { CROPS, soil, crops, soilState } from './farming.js'; import { inv, room, give } from './inventory.js'; import { zones, cleans, bans, allowed, banned, newZone, doneZone, Z } from './zones.js'; import { items } from './vegetation.js'; import { rushK, rushUp } from './supply.js'; import { toolsOf, broken, KIT } from './toolshed.js'; import { setRoutine, onlyRoutine, ROUTINES } from './staff.js'; import { eco } from './economy.js'; import { sfx } from './audio.js';
export const SIZES = [['Pequena', 6], ['Média', 10], ['Grande', 14]]; const ROCA = ROUTINES[0][3];
/** terra já arada e vazia que esta pessoa pode plantar */
export const openSoil = w => { let n = 0; for (let c = 0; c < soil.length; c++) if (soil[c] && !crops.has(c) && !banned(c) && allowed(w, c, 'plantar')) n++; return n; };
/** melhor lugar para uma roça nova: perto de você, sem obra, sem outra área, com pouca árvore e pedra */
export function spot(s) {
  let b = null, m = 1e9; for (const l of LOTS) if (l.owned) for (let z = Math.ceil(l.z0) + 1; z + s < l.z1 - 1; z += 2) for (let x = Math.ceil(l.x0) + 1; x + s < l.x1 - 1; x += 2) {
    const cx = x + s / 2, cz = z + s / 2; let v = Math.hypot(cx - G.px, cz - G.pz) * .6; if (v >= m || [...zones, ...cleans, ...bans].some(o => x < o.x1 && x + s > o.x0 && z < o.z1 && z + s > o.z0)) continue;
    for (const i of items) if (i.alive && i.type !== 'bush' && i.x > x - 1 && i.x < x + s + 1 && i.z > z - 1 && i.z < z + s + 1) v += i.type === 'rock' ? 5 : 7; if (v >= m) continue;
    for (let j = 0; j < s && v < m; j++) for (let i = 0; i < s; i++) { const px = x + i + .5, pz = z + j + .5, c = cell(px, pz), st = soilState(c); if (st === 'obra' || st === 'fora' || banned(c) || gateway(l, px, pz, 3, 7) || (l.lake && inLake(px, pz, 1.1))) { v = 1e9; break; } if (st === 'mato') v += .03; else if (st === 'plantado') v += 1; else if (st === 'arado') v -= .08; } if (v < m) { m = v; b = [x, z]; }
  } return b;
}
/** o que falta comprar para a ordem dar certo */
export function plan(w, o) { const C = CROPS[o.k], area = o.at === 'arada' ? openSoil(w) : o.s * o.s, need = Math.max(0, Math.min(area - inv[C.item], room(C.item))), seeds = need ? Math.ceil(need * C.seed * rushK()) : 0, kit = G.gear.kit || o.at === 'arada' ? 0 : KIT; return { area, need, seeds, kit, cost: seeds + kit, broke: G.gear.kit && broken('kit') }; }
/** manda plantar. Devolve o motivo quando não dá */
export function plantOrder(w, o) {
  const p = plan(w, o), C = CROPS[o.k]; let r = null; if (o.at === 'perto' && !(r = spot(o.s))) return 'Não achei lugar livre desse tamanho. Tente uma roça menor ou marque no mapa.'; if (p.cost && !eco.spend(p.cost)) return 'Falta dinheiro para as sementes.';
  if (p.kit) G.gear.kit = 1; if (G.gear.kit) toolsOf(w).kit = true; if (p.need) { give(C.item, p.need, [G.px, G.pz]); rushUp(); } { const R = G.gear.kit ? ROCA : ROCA.filter(k => k !== 'arar'); if (o.only) onlyRoutine(w, R); else setRoutine(w, R, true); } w.crop = o.k;
  if (o.at === 'arada') { for (const z of zones) if (z.w === w.id) z.crop = o.k; } else if (r) { const z = newZone(r[0] + o.s / 2, r[1] + o.s / 2, w.id); Object.assign(z, { x0: r[0], z0: r[1], x1: r[0] + o.s, z1: r[1] + o.s, crop: o.k }); doneZone(); G.lastPlot = z; }
  if (w._job && !w.bag && !w.cash) w._job = null; w._wait = 0; sfx('place'); emit('save'); return '';
}
