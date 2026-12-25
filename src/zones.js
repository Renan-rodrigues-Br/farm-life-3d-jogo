// Marcação no chão da vista de construção: divisa amarela dos seus terrenos e as áreas de trabalho que você define.
// Área de trabalho = retângulo com uma cultura e, se quiser, um funcionário responsável.
import * as THREE from 'three';
import { borders, N, G, emit, on, LOTS, clamp, cellX, cellZ, ownedAt } from './core.js';
import { height } from './terrain.js';
import { CROPS } from './farming.js';
import { staff } from './staff.js';
import { sfx } from './audio.js';
/* cleans: áreas para limpar uma vez; somem quando o serviço termina */
/* bans: lugares onde ninguém da equipe ara; lock: terra que você mesmo desfez */
export const zones = [], cleans = [], bans = [], lock = new Uint8Array(N * N); const listOf = z => z.kind === 'veto' ? bans : z.kind ? cleans : zones;
/* cor, etiqueta, título da barra, verbo da ordem, nome da cor */
export const KIND = { limpar: ['#59d0ff', 'Limpar', 'Área para limpar', 'limpar', 'azul'], arar: ['#e08a45', 'Só arar', 'Área para arar', 'arar', 'laranja'], veto: ['#ff5a4a', 'Não arar', 'Aqui ninguém ara', '', 'vermelha'], pomar: ['#5fd04a', 'Pomar', 'Área para plantar árvores', 'plantar', 'verde'], nivelar: ['#c9a26a', 'Nivelar', 'Área para nivelar', 'nivelar', 'marrom'], desfazer: ['#b58cff', 'Desfazer terra', 'Área para desfazer a terra arada', 'desfazer', 'roxa'] };
/** onde cada muda entra: uma a cada 3,4 metros */
export const treeSpots = o => { const W = o.x1 - o.x0, D = o.z1 - o.z0, nx = Math.max(1, Math.floor(W / 3.4)), nz = Math.max(1, Math.floor(D / 3.4)), L = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) L.push([o.x0 + (i + .5) * W / nx, o.z0 + (j + .5) * D / nz]); return L; }; export const Z = { sel: null }; let scene, uid = 1, grp, edge, dirty = true; const mats = {};
const mat = (c, o) => mats[c + o] ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(c).convertSRGBToLinear(), transparent: true, opacity: o, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide });
export const TINT = { aveia: '#e0c878', alfafa: '#5fc04a', couve: '#2fa35a', milho: '#ffd23f', trigo: '#f0b04a', feijao: '#b5563a', arroz: '#e9f0c0', cafe: '#8a5a3a', cana: '#9ed04a', girassol: '#ffb52e', rosa: '#ff7fae', cenoura: '#ff8a2a', tomate: '#f04a38', abobora: '#f08a24' };
export function initZones(s) { scene = s; edge = new THREE.Group(); grp = new THREE.Group(); edge.visible = grp.visible = false; scene.add(edge, grp); on('lot', () => { dirty = true; }); on('untilled', c => { if (lock[c]) return; lock[c] = 1; fresh.push(c); wait = 1.3; }); on('till', c => { lock[c] = 0; }); }
/** faixa que acompanha o relevo: um tapete no chão e uma parede baixa de luz */
function strip(pts, w, h, c, o) {
  const P = [], I = []; pts.forEach(([x, z, nx, nz], i) => { const y = height(x, z); P.push(x - nx * w, height(x - nx * w, z - nz * w) + .14, z - nz * w, x + nx * w, height(x + nx * w, z + nz * w) + .14, z + nz * w, x, y, z, x, y + h, z); if (i) { const a = i * 4, b = a - 4; I.push(b, a, b + 1, b + 1, a, a + 1); if (h) I.push(b + 2, a + 2, b + 3, b + 3, a + 2, a + 3); } });
  const g = new THREE.BufferGeometry(); g.setIndex(I); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const m = new THREE.Mesh(g, mat(c, o)); m.renderOrder = 4; m.frustumCulled = false; return m;
}
function loop(x0, z0, x1, z1, step = 1.5) { const L = [], run = (ax, az, bx, bz, nx, nz) => { const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step)); for (let i = 0; i <= n; i++) L.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n, nx, nz]); }; run(x0, z0, x1, z0, 0, 1); run(x1, z0, x1, z1, 1, 0); run(x1, z1, x0, z1, 0, 1); run(x0, z1, x0, z0, 1, 0); return L; }
const clear = g => { for (const o of [...g.children]) { g.remove(o); o.geometry?.dispose(); if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } } };
function label(t, sub, c) { const k = document.createElement('canvas'); k.width = 512; k.height = 160; const x = k.getContext('2d'); x.fillStyle = '#17392cee'; x.beginPath(); const r = 34; x.moveTo(r, 0); x.arcTo(512, 0, 512, 160, r); x.arcTo(512, 160, 0, 160, r); x.arcTo(0, 160, 0, 0, r); x.arcTo(0, 0, 512, 0, r); x.fill(); x.textAlign = 'center'; x.fillStyle = c; x.font = '800 62px "Baloo 2", sans-serif'; x.fillText(t, 256, 72, 480); x.fillStyle = '#fff6dc'; x.font = '700 44px "Baloo 2", sans-serif'; x.fillText(sub, 256, 130, 480); const m = new THREE.CanvasTexture(k); m.encoding = THREE.sRGBEncoding; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: m, depthTest: false, transparent: true, toneMapped: false })); s.scale.set(5.2, 1.62, 1); s.renderOrder = 12; return s; }
function redraw() {
  clear(edge); clear(grp); for (const l of LOTS) for (const [ax, az, bx, bz, nx, nz] of borders(l)) { const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 1.5)), P = []; for (let i = 0; i <= n; i++) P.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n, Math.abs(nx), Math.abs(nz)]); edge.add(strip(P, l.owned ? .6 : .16, l.owned ? 1.5 : 0, l.owned ? '#ffd21f' : '#ffffff', l.owned ? .85 : .45)); }
  for (const z of [...zones, ...cleans, ...bans]) { const cl = !!z.kind, c = cl ? KIND[z.kind][0] : TINT[z.crop], me = z === Z.sel; grp.add(strip(loop(z.x0, z.z0, z.x1, z.z1), me ? .28 : .16, me ? .5 : 0, me && !cl ? '#ffffff' : c, .95)); const W = z.x1 - z.x0, D = z.z1 - z.z0, g = new THREE.PlaneGeometry(W, D, Math.ceil(W / 2), Math.ceil(D / 2)).rotateX(-Math.PI / 2), p = g.attributes.position; g.translate((z.x0 + z.x1) / 2, 0, (z.z0 + z.z1) / 2); for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)) + .1); const m = new THREE.Mesh(g, mat(c, me ? (cl ? .5 : .42) : .26)); m.renderOrder = 3; grp.add(m); const w = staff.find(q => q.id === z.w), s = label(cl ? KIND[z.kind][1] : CROPS[z.crop].name, z.kind === 'veto' ? 'Ninguém da equipe' : w ? w.name : 'Qualquer um', c); s.position.set((z.x0 + z.x1) / 2, height((z.x0 + z.x1) / 2, (z.z0 + z.z1) / 2) + 1.6, (z.z0 + z.z1) / 2); grp.add(s); }
}
export function updateZones() { const v = G.mode === 'build'; if (v && (dirty || !edge.visible)) { redraw(); dirty = false; } edge.visible = grp.visible = v; if (!v && Z.sel) { if (Z.sel.kind && !Z.sel.go) { const L = listOf(Z.sel); L.splice(L.indexOf(Z.sel), 1); } Z.sel = null; } }
const touch = () => { dirty = true; emit('buildui'); emit('zones'); };
/** encaixa o retângulo dentro do terreno em que ele está */
function fit(z, cx, cz, w, d) { const l = ownedAt(cx, cz); if (!l) return false; w = clamp(w, 4, 40); d = clamp(d, 4, 40); { const x0 = Math.round(cx - w / 2), z0 = Math.round(cz - d / 2); let ok = true; for (let x = x0 - .5; x <= x0 + w + .6 && ok; x++) for (let y = z0 - .5; y <= z0 + d + .6; y++) if (!ownedAt(x, y)) { ok = false; break; } if (ok) { Object.assign(z, { x0, z0, x1: x0 + w, z1: z0 + d }); return true; } } w = clamp(w, 4, Math.min(40, l.x1 - l.x0 - 2)); d = clamp(d, 4, Math.min(40, l.z1 - l.z0 - 2)); const x0 = Math.round(clamp(cx - w / 2, l.x0 + 1, l.x1 - 1 - w)), z0 = Math.round(clamp(cz - d / 2, l.z0 + 1, l.z1 - 1 - d)); Object.assign(z, { x0, z0, x1: x0 + w, z1: z0 + d }); return true; }
export function newZone(x, z, w = 0, kind) { const o = kind ? { id: uid++, kind, w, tree: 'laranja', mato: 1, lenha: 1, pedra: 1, go: 0 } : { id: uid++, crop: G.seed, w, nw: 1 }; if (!fit(o, x, z, 10, 10)) { const l = LOTS.find(l => l.owned); fit(o, (l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2, 10, 10); } listOf(o).push(o); Z.sel = o; sfx('place'); touch(); emit('save'); return o; }
export function moveZone(x, z) { const o = Z.sel; if (!o) return; if (!fit(o, x, z, o.x1 - o.x0, o.z1 - o.z0)) { sfx('error'); return emit('toast', { t: 'A área precisa ficar dentro da faixa amarela', kind: 'warn' }); } sfx('tick'); touch(); emit('save'); }
export function sizeZone(dw, dd) { const o = Z.sel; fit(o, (o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2, o.x1 - o.x0 + dw, o.z1 - o.z0 + dd); sfx('tick'); touch(); emit('save'); }
export function setZone(k, v) { Z.sel[k] = v; sfx('tick'); touch(); emit('save'); }
export function delZone(z = Z.sel) { const L = listOf(z); L.splice(L.indexOf(z), 1); Z.sel = null; sfx('crumble'); touch(); emit('save'); }
export function pickZone(x, z) { Z.sel = [...cleans, ...bans, ...zones].find(o => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1) || null; touch(); return Z.sel; }
export const doneZone = () => { const o = Z.sel; if (o?.kind) o.go = 1; if (o?.nw) { delete o.nw; for (let c = 0; c < lock.length; c++) if (lock[c] && within(o, c)) lock[c] = 0; } Z.sel = null; touch(); emit('save'); };
/* ---- usado pelos funcionários ---- */
const at = (x, z) => { for (const o of zones) if (x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1) return o; return null; };
export const zoneOf = c => zones.length ? at(cellX(c), cellZ(c)) : null;
/** a pessoa pode mexer nesta célula? Quem tem área própria só trabalha nela; área de outro fica de fora */
export function allowed(w, c, k) { if (!zones.length) return true; const o = zoneOf(c); if (k && o?.no?.[k]) return false; if (zones.some(q => q.w === w.id)) return !!o && o.w === w.id; return !o || !o.w || !staff.some(s => s.id === o.w); }
export const within = (o, c) => { const x = cellX(c), z = cellZ(c); return x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1; };
/** aqui a equipe não ara: você desfez a terra ou marcou o lugar em vermelho */
export const banned = c => !!lock[c] || bans.some(o => o.go && within(o, c));
export const lockN = () => lock.reduce((a, b) => a + b, 0); export function freeLock(L) { if (L) for (const c of L) lock[c] = 0; else lock.fill(0); emit('save'); }
let fresh = [], wait = 0, quiet = 0;
/** depois que você para de desfazer a terra, pergunta uma vez se a equipe pode voltar a arar */
export function updateLock(dt) { if (!fresh.length || (wait -= dt) > 0) return; const L = fresh; fresh = []; const w = staff.find(q => q.can?.arar); if (!w || G.time < quiet) return emit('save');
  emit('asklock', { w, n: L.length, keep: () => { quiet = G.time + 240; emit('toast', { t: 'Combinado: ninguém ara mais aqui' }); emit('save'); }, free: () => { freeLock(L); emit('toast', { t: 'A equipe pode arar aqui de novo' }); } }); }
export const saveLock = () => { const L = []; for (let c = 0; c < lock.length; c++) if (lock[c]) L.push(c); return L; }; export const loadLock = L => { for (const c of L || []) lock[c] = 1; };
export const cropAt = (w, c) => zoneOf(c)?.crop || w.crop;
export const saveZones = () => [...zones, ...cleans, ...bans].map(z => ({ ...z })); export function loadZones(L) { for (const o of L || []) { listOf(o).push(o); uid = Math.max(uid, o.id + 1); } dirty = true; }
