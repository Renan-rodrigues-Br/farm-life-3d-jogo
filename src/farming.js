// FarmingSystem: solo arado, plantio, irrigação, crescimento em 4 estágios e colheita (milho e flores).
import * as THREE from 'three';
import { G, N, cell, cellX, cellZ, emit, LOTS, ownedAt } from './core.js';
import { parts, instanced } from './assets.js';
import { height, paintCell, setGraded } from './terrain.js';
import { veg, setBare, inLotCell } from './vegetation.js';
import { give } from './inventory.js';

// cada cultura é uma linha: tempo (s de jogo com solo molhado), rendimento, preço da semente
export const CROPS = {
  milho: { name: 'Milho', time: 290, yield: 3, seed: 3, item: 'semente', models: ['milho0', 'milho1', 'milho2', 'milho3'] },
  girassol: { name: 'Girassol', time: 360, yield: 2, seed: 5, item: 'sem_girassol', models: ['milho0', 'milho1', 'girassol2', 'girassol3'] },
  rosa: { name: 'Rosa', time: 460, yield: 2, seed: 9, item: 'sem_rosa', models: ['milho0', 'rosa1', 'rosa2', 'rosa3'] },
  trigo: { name: 'Trigo', time: 260, yield: 4, seed: 3, level: 2, item: 'sem_trigo', models: ['milho0', 'trigo2', 'trigo2', 'trigo3'] },
  feijao: { name: 'Feijão', time: 275, yield: 3, seed: 3, level: 2, item: 'sem_feijao', models: ['milho0', 'feijao2', 'feijao2', 'feijao3'] },
  arroz: { name: 'Arroz', time: 300, yield: 4, seed: 3, level: 3, item: 'sem_arroz', models: ['milho0', 'arroz2', 'arroz2', 'arroz3'] },
  cafe: { name: 'Café', time: 475, yield: 4, seed: 8, level: 3, give: 'cafe_grao', item: 'sem_cafe', models: ['milho0', 'cafe2', 'cafe2', 'cafe3'] },
  cana: { name: 'Cana', time: 375, yield: 4, seed: 4, level: 4, item: 'sem_cana', models: ['milho0', 'cana2', 'cana2', 'cana3'] },
  couve: { name: 'Couve', time: 220, yield: 4, seed: 3, item: 'sem_couve', models: ['milho0', 'couve2', 'couve2', 'couve3'] },
  alfafa: { name: 'Alfafa', time: 210, yield: 5, seed: 2, item: 'sem_alfafa', models: ['milho0', 'alfafa2', 'alfafa2', 'alfafa3'] },
  aveia: { name: 'Aveia', time: 265, yield: 5, seed: 3, level: 2, item: 'sem_aveia', models: ['milho0', 'aveia2', 'aveia2', 'aveia3'] },
  cenoura: { name: 'Cenoura', time: 250, yield: 3, seed: 3, item: 'sem_cenoura', models: ['milho0', 'cenoura2', 'cenoura2', 'cenoura3'] },
  tomate: { name: 'Tomate', time: 325, yield: 3, seed: 4, item: 'sem_tomate', models: ['milho0', 'tomate2', 'tomate2', 'tomate3'] },
  abobora: { name: 'Abóbora', time: 525, yield: 2, seed: 8, item: 'sem_abobora', models: ['milho0', 'abobora2', 'abobora2', 'abobora3'] },
};
export const soil = new Uint8Array(N * N), blocked = new Uint8Array(N * N); // blocked = há construção
export const crops = new Map();                 // célula -> { g: 0..1, w: segundos de água, wetPaint }
const wet = new Map(); let ms = {}, dirty = true, wait = 0, tick = 0; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
const CAP = 2600;
export function initFarming(scene) { for (const k of new Set(Object.values(CROPS).flatMap(c => c.models))) { ms[k] = parts(k).map(o => { const m = instanced(o.geo, o.mat, k.startsWith('milho') ? CAP : 1100); m.count = 0; m.visible = false; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = /[23]$/.test(k); scene.add(m); return m; }); ms[k].cap = k.startsWith('milho') ? CAP : 1100; } }
const okLand = c => { const l = ownedAt(cellX(c), cellZ(c)); return l && inLotCell(c); };
export const soilState = c => !okLand(c) ? 'fora' : blocked[c] ? 'obra' : veg[c] ? 'mato' : crops.has(c) ? 'plantado' : soil[c] ? 'arado' : 'livre';
export function till(c) { if (soilState(c) !== 'livre') return false; setGraded(c, 0); soil[c] = 1; setBare(c, true); paintCell(c, 0, 255); emit('till', c); return true; }
export function plant(c, k = 'milho') { if (soilState(c) !== 'arado') return false; crops.set(c, { g: 0, k }); dirty = true; emit('plant', c); return true; }
export function water(c, quiet) { if (!soil[c]) return false; const v = wet.get(c) || 0; if (v > 90) return false; wet.set(c, 150); paintCell(c, 1, 255); if (!quiet) emit('water', c); return true; }
export const ripe = c => crops.get(c)?.g >= 1;
export function harvest(c) {
  if (!ripe(c)) return false; const k = crops.get(c).k, l = ownedAt(cellX(c), cellZ(c)), y = CROPS[k].yield * (l?.fert || 1), n = Math.floor(y) + (Math.random() < y % 1 ? 1 : 0);
  if (!give(CROPS[k].give || k, n, [cellX(c), cellZ(c)])) return false; crops.delete(c); dirty = true; emit('harvest', n); return true;
}
export function untill(c) { if (soil[c]) { soil[c] = 0; crops.delete(c); wet.delete(c); paintCell(c, 0, 0); paintCell(c, 1, 0); dirty = true; } }
/** desfaz o arado: a terra volta a ser gramado; muda recém-plantada devolve a semente */
export function restore(c) { if (!soil[c] || blocked[c]) return false; const o = crops.get(c); if (o && o.g < .35) give(CROPS[o.k].item, 1); untill(c); setBare(c, false); emit('untilled', c); return true; }
export const dry = c => soil[c] && !(wet.get(c) > 20);
export function updateFarming(dt) {
  if ((tick += dt) > .5) {
    const d = tick; tick = 0; const rain = G.weather?.rain > .3;
    if (rain) for (let c = 0; c < soil.length; c++) if (soil[c] && !(wet.get(c) > 60)) water(c, true);
    for (const [c, w] of wet) { if (w - d <= 0) { wet.delete(c); paintCell(c, 1, 0); } else wet.set(c, w - d); }
    for (const [c, o] of crops) if (o.g < 1) { const a = Math.floor(o.g * 3.999), f = o.g; o.g = Math.min(1, o.g + d / CROPS[o.k].time * (wet.has(c) ? 1 : .3) * G.growK()); if (Math.floor(o.g * 3.999) !== a || Math.floor(o.g * 24) !== Math.floor(f * 24)) dirty = true; if (f < 1 && o.g >= 1) emit('ripe'); }
  }
  if (dirty && (wait -= dt) <= 0) {
    dirty = false; wait = .15; const n = {};
    for (const [c, o] of crops) {
      const t = Math.min(3, o.g >= 1 ? 3 : Math.floor(o.g * 3)), f = o.g >= 1 ? 1 : .75 + .35 * (o.g * 3 % 1), h = Math.sin(c * 91.7) * .5 + .5; const mk = CROPS[o.k].models[t]; n[mk] ||= 0; if (n[mk] >= ms[mk].cap) continue; const x = cellX(c), z = cellZ(c);
      p.set(x, height(x, z) - .03, z); e.set(0, h * 6.28, 0); q.setFromEuler(e); s.setScalar(f * (.9 + h * .2)); m4.compose(p, q, s); for (const m of ms[mk]) m.setMatrixAt(n[mk], m4); n[mk]++;
    }
    for (const k in ms) for (const m of ms[k]) { m.count = n[k] || 0; m.visible = m.count > 0; if (m.visible) m.instanceMatrix.needsUpdate = true; }
  }
}
export const saveFarming = () => ({ soil: soil.slice(), crops: [...crops].map(([c, o]) => [c, +o.g.toFixed(4), o.k]), wet: [...wet].map(([c, w]) => [c, Math.round(w)]) });
export function loadFarming(o) { soil.set(o.soil); for (let c = 0; c < soil.length; c++) if (soil[c]) paintCell(c, 0, 255); for (const [c, g, k] of o.crops) crops.set(c, { g, k: k || 'milho' }); for (const [c, w] of o.wet) { wet.set(c, w); paintCell(c, 1, 255); } dirty = true; }
