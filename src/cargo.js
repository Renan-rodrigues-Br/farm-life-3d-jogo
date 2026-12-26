// CargoSystem: volumes, embalagens e peças visuais de carga. Tudo sai do estoque do sítio e volta para ele:
// uma carga é só { produto: quantidade } que passa de um lugar para outro, nunca é copiada.
import * as THREE from 'three';
import { G, emit } from './core.js';
import { inv, ITEMS } from './inventory.js';
import { piece, instanced } from './assets.js';
export const VOL = 25;   // cada caixa ou saco leva 25 unidades do estoque, contadas como 25 kg
export const BAGS_OF = new Set(['milho', 'trigo', 'arroz', 'feijao', 'cafe_grao', 'adubo', 'palha', 'racao_aves', 'racao_gado', 'racao_cavalo', 'racao_suina', 'racao_coelho', 'racao_cao', 'racao_gato']);
export const CARGO = ['milho', 'tilapia', 'traira', 'dourado', 'trigo', 'arroz', 'feijao', 'cafe_grao', 'cana', 'tomate', 'cenoura', 'abobora', 'couve', 'aveia', 'alfafa', 'laranja', 'manga', 'goiaba', 'ovo', 'ovo_pato', 'leite', 'leite_cabra', 'la', 'girassol', 'rosa', 'carne', 'frango', 'linguica', 'adubo', 'palha', 'madeira', 'pedra'];
const TINT = { tilapia: '#a9b8be', traira: '#8a7a55', dourado: '#e8a92c', racao_aves: '#ffd23f', racao_gado: '#4f9a3a', racao_cavalo: '#a8743f', racao_suina: '#e58aa0', racao_coelho: '#d9d2c4', racao_ovinos: '#4fb0a0', aveia: '#e0c878', alfafa: '#5fa83c', couve: '#2f8a45', racao_cao: '#e2382a', racao_gato: '#7d4cc0', suplemento: '#59b9e6', remedio: '#ffffff', milho: '#e8c777', trigo: '#dcc08a', arroz: '#ece6d2', feijao: '#b98a5e', cafe_grao: '#9a6b45', adubo: '#8d7a5c', palha: '#e0c56a', cana: '#a9b44a', tomate: '#e2382a', cenoura: '#ff8f1f', abobora: '#e8761a', laranja: '#ff9a2e', manga: '#f2b52c', goiaba: '#9cc04a', banana: '#ffd83a', ovo: '#f3dcc0', ovo_pato: '#dfe8e2', leite: '#ffffff', leite_cabra: '#f7f3e6', la: '#f4efe4', girassol: '#ffd23f', rosa: '#e0567f', carne: '#c0443c', frango: '#efc9a2', linguica: '#a8402f', madeira: '#a8743f', pedra: '#a39a8c' };
export const vols = n => Math.ceil((n || 0) / VOL), volsOf = l => { let n = 0; for (const k in l) n += vols(l[k]); return n; }, kg = l => { let n = 0; for (const k in l) n += l[k]; return n; };
/** quanto ainda cabe do produto: completa o volume aberto e usa os lugares livres */
export const fit = (l, k, slots) => (VOL - (l[k] || 0) % VOL) % VOL + Math.max(0, slots - volsOf(l)) * VOL;
/* embalagens: caixas voltam vazias do mercado; saco é usado uma vez */
export const box = { mad: 0, pla: 0, sac: 0, pal: 0 }; const loads = []; export const onLoads = f => loads.push(f);
const inUse = bag => { let n = 0; for (const f of loads) for (const l of f()) for (const k in l) if (BAGS_OF.has(k) === bag) n += vols(l[k]); return n; };
export const packs = k => BAGS_OF.has(k) ? box.sac : box.mad + box.pla, packFree = k => Math.max(0, packs(k) - inUse(BAGS_OF.has(k))), packName = k => BAGS_OF.has(k) ? 'sacos' : 'caixas';
const open = (l, k) => (VOL - (l[k] || 0) % VOL) % VOL;
/** tira do estoque e põe na carga; devolve quanto coube */
export function pick(l, k, n, slots, spare = packFree(k)) { n = Math.floor(Math.min(n, inv[k], fit(l, k, slots), open(l, k) + spare * VOL)); if (n <= 0) return 0; inv[k] -= n; l[k] = (l[k] || 0) + n; emit('inv'); return n; }
/** devolve ao estoque; mesmo com o sítio cheio, nada se perde */
export function back(l, k, n = l[k] || 0) { n = Math.min(n, l[k] || 0); if (n <= 0) return 0; l[k] -= n; if (!l[k]) delete l[k]; inv[k] += n; emit('inv'); return n; }
export const backAll = l => { let n = 0; for (const k of Object.keys(l)) n += back(l, k); return n; };
/** passa de uma carga para outra */
export function move(a, b, k, n, slots) { n = Math.min(n, a[k] || 0, fit(b, k, slots)); if (n <= 0) return 0; a[k] -= n; if (!a[k]) delete a[k]; b[k] = (b[k] || 0) + n; return n; }
export const first = l => Object.keys(l).find(k => l[k] > 0);
/* ---- peças visuais: uma malha instanciada por tipo de volume ---- */
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
export function cargoView(parent, slots, sc = 1) {
  const M = {}; const mk = n => M[n] ||= piece('volumes', n).map(o => { const m = instanced(o.geo, o.mat, slots.length); m.count = 0; m.castShadow = !G.low; m.receiveShadow = true; m.frustumCulled = false; parent.add(m); return m; });
  return { set(l, lift = 0) {
    const L = []; for (const k of Object.keys(l).sort((a, b) => BAGS_OF.has(b) - BAGS_OF.has(a))) for (let i = 0, n = vols(l[k]); i < n; i++) L.push(k); const N = { caixa_mad: 0, caixa_pla: 0, monte: 0, saco: 0 }, pf = box.pla / Math.max(1, box.pla + box.mad); let ci = 0;
    const put = (n, i, c, y) => { const [x, y0, z] = slots[i], a = (i * 7919 % 13 - 6) * .012; m4.compose(p.set(x, y0 + lift + y, z), q.setFromEuler(e.set(0, a + (n === 'saco' && i % 2 ? Math.PI : 0), 0)), s.setScalar(sc)); for (const m of mk(n)) { m.setMatrixAt(N[n], m4); m.setColorAt(N[n], col.set(c).convertSRGBToLinear()); } N[n]++; };
    L.slice(0, slots.length).forEach((k, i) => { if (BAGS_OF.has(k)) return put('saco', i, TINT[k], 0); put((ci++ + .5) * pf % 1 + pf >= 1 || pf === 1 ? 'caixa_pla' : 'caixa_mad', i, '#fff', 0); put('monte', i, TINT[k], 0); });
    for (const n in M) for (const m of M[n]) { m.count = N[n]; m.visible = N[n] > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }, clear() { for (const n in M) for (const m of M[n]) { parent.remove(m); m.dispose?.(); } } };
}
/** um volume na mão */
export function handBox(k) { const o = new THREE.Group(); cargoView(o, [[0, 0, 0]]).set({ [k]: 1 }); return o; }
export const tintOf = k => TINT[k];
export const label = l => Object.keys(l).filter(k => l[k]).map(k => `${l[k]} kg de ${ITEMS[k].name.toLowerCase()}`).join(', ');
