// Marcação no chão da vista de construção: divisa amarela dos seus terrenos e as áreas de trabalho que você define.
// Área de trabalho = retângulo com uma cultura e, se quiser, um funcionário responsável.
import * as THREE from 'three';
import { G, emit, on, LOTS, clamp, cellX, cellZ, ownedAt } from './core.js';
import { height } from './terrain.js';
import { CROPS } from './farming.js';
import { staff } from './staff.js';
import { sfx } from './audio.js';
/* cleans: áreas para limpar uma vez; somem quando o serviço termina */
export const zones = [], cleans = []; export const Z = { sel: null }; let scene, uid = 1, grp, edge, dirty = true; const mats = {};
const mat = (c, o) => mats[c + o] ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), transparent: true, opacity: o, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide });
export const TINT = { milho: '#ffd23f', trigo: '#f0b04a', feijao: '#b5563a', arroz: '#e9f0c0', cafe: '#8a5a3a', cana: '#9ed04a', girassol: '#ffb52e', rosa: '#ff7fae', cenoura: '#ff8a2a', tomate: '#f04a38', abobora: '#f08a24' };
export function initZones(s) { scene = s; edge = new THREE.Group(); grp = new THREE.Group(); edge.visible = grp.visible = false; scene.add(edge, grp); on('lot', () => { dirty = true; }); }
/** faixa que acompanha o relevo: um tapete no chão e uma parede baixa de luz */
function strip(pts, w, h, c, o) {
  const P = [], I = []; pts.forEach(([x, z, nx, nz], i) => { const y = height(x, z); P.push(x - nx * w, height(x - nx * w, z - nz * w) + .14, z - nz * w, x + nx * w, height(x + nx * w, z + nz * w) + .14, z + nz * w, x, y, z, x, y + h, z); if (i) { const a = i * 4, b = a - 4; I.push(b, a, b + 1, b + 1, a, a + 1); if (h) I.push(b + 2, a + 2, b + 3, b + 3, a + 2, a + 3); } });
  const g = new THREE.BufferGeometry(); g.setIndex(I); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const m = new THREE.Mesh(g, mat(c, o)); m.renderOrder = 4; m.frustumCulled = false; return m;
}
function loop(x0, z0, x1, z1, step = 1.5) { const L = [], run = (ax, az, bx, bz, nx, nz) => { const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step)); for (let i = 0; i <= n; i++) L.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n, nx, nz]); }; run(x0, z0, x1, z0, 0, 1); run(x1, z0, x1, z1, 1, 0); run(x1, z1, x0, z1, 0, 1); run(x0, z1, x0, z0, 1, 0); return L; }
const clear = g => { for (const o of [...g.children]) { g.remove(o); o.geometry?.dispose(); if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } } };
function label(t, sub, c) { const k = document.createElement('canvas'); k.width = 512; k.height = 160; const x = k.getContext('2d'); x.fillStyle = '#17392cee'; x.beginPath(); const r = 34; x.moveTo(r, 0); x.arcTo(512, 0, 512, 160, r); x.arcTo(512, 160, 0, 160, r); x.arcTo(0, 160, 0, 0, r); x.arcTo(0, 0, 512, 0, r); x.fill(); x.textAlign = 'center'; x.fillStyle = c; x.font = '800 62px "Baloo 2", sans-serif'; x.fillText(t, 256, 72, 480); x.fillStyle = '#fff6dc'; x.font = '700 44px "Baloo 2", sans-serif'; x.fillText(sub, 256, 130, 480); const m = new THREE.CanvasTexture(k); m.encoding = THREE.sRGBEncoding; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: m, depthTest: false, transparent: true, toneMapped: false })); s.scale.set(5.2, 1.62, 1); s.renderOrder = 12; return s; }
function redraw() {
  clear(edge); clear(grp); for (const l of LOTS) edge.add(strip(loop(l.x0, l.z0, l.x1, l.z1), l.owned ? .6 : .16, l.owned ? 1.5 : 0, l.owned ? '#ffd21f' : '#ffffff', l.owned ? .85 : .45));
  for (const z of [...zones, ...cleans]) { const cl = z.kind === 'limpar', c = cl ? '#59d0ff' : TINT[z.crop], me = z === Z.sel; grp.add(strip(loop(z.x0, z.z0, z.x1, z.z1), me ? .28 : .16, me ? .5 : 0, me && !cl ? '#ffffff' : c, .95)); const W = z.x1 - z.x0, D = z.z1 - z.z0, g = new THREE.PlaneGeometry(W, D, Math.ceil(W / 2), Math.ceil(D / 2)).rotateX(-Math.PI / 2), p = g.attributes.position; g.translate((z.x0 + z.x1) / 2, 0, (z.z0 + z.z1) / 2); for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)) + .1); const m = new THREE.Mesh(g, mat(c, me ? (cl ? .5 : .42) : .26)); m.renderOrder = 3; grp.add(m); const w = staff.find(q => q.id === z.w), s = label(cl ? 'Limpar' : CROPS[z.crop].name, w ? w.name : 'Qualquer um', c); s.position.set((z.x0 + z.x1) / 2, height((z.x0 + z.x1) / 2, (z.z0 + z.z1) / 2) + 1.6, (z.z0 + z.z1) / 2); grp.add(s); }
}
export function updateZones() { const v = G.mode === 'build'; if (v && (dirty || !edge.visible)) { redraw(); dirty = false; } edge.visible = grp.visible = v; if (!v && Z.sel) { if (Z.sel.kind && !Z.sel.go) cleans.splice(cleans.indexOf(Z.sel), 1); Z.sel = null; } }
const touch = () => { dirty = true; emit('buildui'); emit('zones'); };
/** encaixa o retângulo dentro do terreno em que ele está */
function fit(z, cx, cz, w, d) { const l = ownedAt(cx, cz); if (!l) return false; w = clamp(w, 4, Math.min(40, l.x1 - l.x0 - 2)); d = clamp(d, 4, Math.min(40, l.z1 - l.z0 - 2)); const x0 = Math.round(clamp(cx - w / 2, l.x0 + 1, l.x1 - 1 - w)), z0 = Math.round(clamp(cz - d / 2, l.z0 + 1, l.z1 - 1 - d)); Object.assign(z, { x0, z0, x1: x0 + w, z1: z0 + d }); return true; }
export function newZone(x, z, w = 0, kind) { const o = kind ? { id: uid++, kind, w, mato: 1, lenha: 1, pedra: 1, go: 0 } : { id: uid++, crop: G.seed, w }; if (!fit(o, x, z, 10, 10)) { const l = LOTS.find(l => l.owned); fit(o, (l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2, 10, 10); } (kind ? cleans : zones).push(o); Z.sel = o; sfx('place'); touch(); emit('save'); return o; }
export function moveZone(x, z) { const o = Z.sel; if (!o) return; if (!fit(o, x, z, o.x1 - o.x0, o.z1 - o.z0)) { sfx('error'); return emit('toast', { t: 'A área precisa ficar dentro da faixa amarela', kind: 'warn' }); } sfx('tick'); touch(); emit('save'); }
export function sizeZone(dw, dd) { const o = Z.sel; fit(o, (o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2, o.x1 - o.x0 + dw, o.z1 - o.z0 + dd); sfx('tick'); touch(); emit('save'); }
export function setZone(k, v) { Z.sel[k] = v; sfx('tick'); touch(); emit('save'); }
export function delZone(z = Z.sel) { const L = z.kind ? cleans : zones; L.splice(L.indexOf(z), 1); Z.sel = null; sfx('crumble'); touch(); emit('save'); }
export function pickZone(x, z) { Z.sel = [...cleans, ...zones].find(o => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1) || null; touch(); return Z.sel; }
export const doneZone = () => { if (Z.sel?.kind) Z.sel.go = 1; Z.sel = null; touch(); emit('save'); };
/* ---- usado pelos funcionários ---- */
const at = (x, z) => { for (const o of zones) if (x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1) return o; return null; };
export const zoneOf = c => zones.length ? at(cellX(c), cellZ(c)) : null;
/** a pessoa pode mexer nesta célula? Quem tem área própria só trabalha nela; área de outro fica de fora */
export function allowed(w, c) { if (!zones.length) return true; const o = zoneOf(c); if (zones.some(q => q.w === w.id)) return !!o && o.w === w.id; return !o || !o.w || !staff.some(s => s.id === o.w); }
export const cropAt = (w, c) => zoneOf(c)?.crop || w.crop;
export const saveZones = () => [...zones, ...cleans].map(z => ({ ...z })); export function loadZones(L) { for (const o of L || []) { (o.kind ? cleans : zones).push(o); uid = Math.max(uid, o.id + 1); } dirty = true; }
