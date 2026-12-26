// Porteira: cada terreno do jogador tem uma, com modelo, nome e jeito de abrir. As folhas giram de verdade e têm colisão.
import * as THREE from 'three'; import { G, LOTS, on, emit, clamp, money } from './core.js'; import { height } from './terrain.js'; import { model, thumb } from './assets.js'; import { fixedBox, drop } from './physics.js'; import { sfxAt, sfx } from './audio.js'; import { QP } from './questui.js'; import { pets } from './livestock.js'; import { eco } from './economy.js';
export const STYLES = {
  simples: { n: 'De tábuas', p: 0, d: 'Mourões e tábuas, do jeito da roça', s: 'porteira', c: [[2.62, 1, .15, 1]] },
  haras: { n: 'De haras', p: 900, d: 'Branca, com o nome da fazenda e ferradura', s: 'porteira', c: [[2.66, 1.9, .16, 1.9]], t: [3, .46, 3.1, .062, '#f6ecd4', '#5a2f14', 1] },
  colonial: { n: 'Colonial', p: 2400, d: 'Pilares caiados, telhado e lampiões que acendem', s: 'porteira', c: [[2.92, 1.55, .38, 1.55]], t: [2.8, .4, 2.78, .256, '#f6ecd4', '#23567c', 0] },
  ferro: { n: 'De ferro', p: 3800, d: 'Pilares de pedra, arco e lanternas que acendem', s: 'portao', c: [[2.95, 1.35, .4, 1.4]], t: [2.64, .42, 3.68, .032, '#2b2e31', '#e9c463', 1] },
};
export const MODES = { auto: ['Abre sozinha', 'Abre quando você ou alguém chega e fecha depois'], aberta: ['Sempre aberta', 'Fica aberta o tempo todo'], fechada: ['Só quando eu abrir', 'Para você só abre no botão. Funcionários, visitas e caminhões abrem sozinhos'] };
const L = 2.42, HX = 2.5, MAX = 1.5, gates = []; let scene, F = [], ck = 0; G.gates = {};
export const fresh = () => ({ k: 'simples', m: 'auto', own: ['simples'] }), saveGates = () => JSON.parse(JSON.stringify(G.gates)); G.saveGates = saveGates;
const zOf = l => l.far ? (l.south ? l.z0 - .9 : l.z1 + .7) : l.south ? 41.2 : 27.2;
function plate(o, S, name) {
  if (!S.t) return; const [w, h, y, z, bg, fg, two] = S.t, c = document.createElement('canvas'); c.width = 768; c.height = Math.round(768 * h / w); const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 768, c.height); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `800 ${c.height * .74 | 0}px "Baloo 2", sans-serif`; x.fillText(name, 384, c.height * .55, 730);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; const m = new THREE.MeshStandardMaterial({ map: t, roughness: .75 }), g = new THREE.PlaneGeometry(w, h); for (const s of two ? [1, -1] : [1]) { const q = new THREE.Mesh(g, m); q.position.set(0, y, z * s); if (s < 0) q.rotation.y = Math.PI; o.add(q); }
}
function clear(g) { if (!g.o) return; scene.remove(g.o); g.o.traverse(m => { if (m.isMesh && m.material.map?.isCanvasTexture) { m.material.map.dispose(); m.material.dispose(); m.geometry.dispose(); } }); g.cols.forEach(drop); g.lv.forEach(v => drop(v.col)); g.o = null; g.cols = []; g.lv = []; }
/** monta a porteira de um terreno e completa a cerca até ela */
function build(l) {
  let g = gates.find(q => q.l === l); if (!g) gates.push(g = { l, k: 0, dir: 1, t: 0, cols: [], lv: [], seen: new Map() }); clear(g); const D = G.gates[l.id] ||= fresh(), S = STYLES[D.k]; if (!l.owned || !S) return;
  const z = g.z = zOf(l), x = l.gateX, y = g.y = height(x, z) - .02, ry = g.ry = l.south ? Math.PI : 0, o = g.o = model('porteira_' + D.k), side = l.south ? -1 : 1; o.position.set(x, y, z); o.rotation.y = ry; plate(o, S, D.n || l.name); scene.add(o);
  for (const [cx, cy, r, hh] of S.c) for (const s of [-1, 1]) g.cols.push(fixedBox(x + s * cx, y + cy, z, r, hh, r));
  for (const s of [-1, 1]) { const f = o.getObjectByName('folha' + (s > 0 ? 'E' : 'D')); g.lv.push({ f, s, side, col: fixedBox(x, y + .75, z, L / 2, .75, .07) }); }
  const e = S.c[0][0] + S.c[0][2] - .04, near = s => F.filter(p => Math.abs(p[1] - z) < .1 && (p[0] - x) * s > 0).map(p => Math.abs(p[0] - x) - 1.5).sort((a, b) => a - b)[0];
  for (const s of [-1, 1]) { const d = near(s), w = d - e; if (!(w > .15 && w < 7)) continue; const n = Math.max(1, Math.round(w / 3)), q = w / n; for (let i = 0; i < n; i++) { const X = x + s * (e + q * (i + .5)), c = model('cerca'); c.scale.x = q / 3; c.position.set((X - x) * side, height(X, z) - .02 - y, 0); c.rotation.y = -ry; o.add(c); g.cols.push(fixedBox(X, height(X, z) + .7, z, q / 2, .7, .1)); } }
  g.k = D.m === 'aberta' ? 1 : 0; if (Math.abs(G.px - x) < 3 && Math.abs(G.pz - z) < 3) { g.k = 1; g.t = 2; } place(g);
}
/** gira as folhas e leva a colisão junto */
function place(g) {
  const u = g.k * g.k * (3 - 2 * g.k), a = u * MAX * g.dir * (g.l.south ? -1 : 1); for (const v of g.lv) { const th = v.s * a; v.f.rotation.y = th; const w = th + g.ry, hx = g.l.gateX + v.side * v.s * HX, cx = -v.s * L / 2; v.col.setTranslation({ x: hx + Math.cos(w) * cx, y: g.y + .75, z: g.z - Math.sin(w) * cx }); v.col.setRotation({ x: 0, y: Math.sin(w / 2), z: 0, w: Math.cos(w / 2) }); }
}
export function initGates(s, fences) { scene = s; F = fences; on('lot', l => { if (G.gatesOn) build(l); }); }
export function loadGates(d) { G.gatesOn = true; G.gates = {}; for (const k in d || {}) if (LOTS[k]) { const q = d[k]; G.gates[k] = { ...fresh(), ...q, own: Array.isArray(q.own) ? q.own : ['simples'] }; if (q.k && !STYLES[q.k]) G.gates[k].k = 'simples'; if (!MODES[q.m]) G.gates[k].m = 'auto'; } for (const l of LOTS) build(l); }
const mine = p => Math.hypot(p.x - G.px, p.z - G.pz) < .9;
/** quem está chegando: qualquer pessoa, bicho ou veículo que se mexeu perto da porteira. Devolve o lado de onde vem */
function coming(g, dt) {
  const x = g.l.gateX, D = G.gates[g.l.id], lock = D.m === 'fechada', now = new Map(); let r = 0;
  const see = (id, p, w = 2.7) => { const old = g.seen.get(id); now.set(id, [p.x, p.z]); const dx = Math.abs(p.x - x), dz = p.z - g.z; if (dx > w) return 0; if (Math.abs(dz) < 2.75) return Math.sign(dz) || 1; if (!old) return 0; const v = (p.z - old[1]) / dt; return v * dz < 0 && Math.abs(v) > .3 && Math.abs(dz) < 2.9 + Math.abs(v) * 1.15 ? Math.sign(dz) : 0; };
  if (!lock || g.k > .3 || g.hold) r = see('eu', { x: G.px, z: G.pz }, 3.2); const pet = lock && new Set(pets.map(p => p._o));
  for (const o of scene.children) { if (r) break; if (o.type === 'Mesh' || o.type === 'Sprite' || o.isLight || !o.visible || o === g.o || o.isInstancedMesh) continue; const p = o.position; if (Math.abs(p.x - x) > 4 || Math.abs(p.z - g.z) > 16 || Math.abs(p.y - g.y) > 2 || mine(p) || (pet && pet.has(o))) continue; const old = g.seen.get(o.uuid), q = see(o.uuid, p); if (q && old && (Math.hypot(old[0] - p.x, old[1] - p.z) > .01 || (g.k > .02 && Math.abs(p.z - g.z) < 2.75))) r = q; }
  g.seen = now; return r;
}
const swing = (g, side) => { if (g.k < .04) g.dir = side > 0 ? -1 : 1; }, S = g => STYLES[G.gates[g.l.id].k];
export function updateGates(dt) {
  const look = (ck -= dt) < 0; if (look) ck = .15;
  for (const g of gates) {
    if (!g.o) continue; const D = G.gates[g.l.id], far = Math.abs(G.px - g.l.gateX) > 85 || Math.abs(G.pz - g.z) > 85; if (far && D.m !== 'aberta') { g.t = 0; if (g.k) { g.k = 0; place(g); } continue; }
    if (look && D.m !== 'aberta') { const c = coming(g, .15 - ck > .3 ? .3 : .165); if (c) { swing(g, c); g.t = 1.4; if (g.hold) g.hold = 5; } }
    g.t = Math.max(0, g.t - dt); if (g.hold) g.hold = Math.max(0, g.hold - dt); const want = D.m === 'aberta' || g.t > 0 || g.hold > 0 ? 1 : 0; if (g.k === want) continue;
    if ((want && g.k === 0) || (!want && g.k === 1)) sfxAt(S(g).s, g.l.gateX, g.z, want ? .8 : .6, want ? 1 : .86, 30); const was = g.k; g.k = clamp(g.k + (want ? dt / .62 : -dt / 1.15), 0, 1); place(g); if (!g.k && was) sfxAt('batida', g.l.gateX, g.z, .6, 1, 26);
  }
}
/** botão perto da porteira: abrir e fechar no meio, opções perto do mourão */
export function gateAction(x, z, ride) {
  for (const g of gates) {
    if (!g.o) continue; const dx = Math.abs(x - g.l.gateX), dz = z - g.z, D = G.gates[g.l.id]; if (dx > 4.2 || Math.abs(dz) > (ride ? 8 : 3)) continue;
    if (D.m === 'fechada' && dx < (ride ? 4 : 1.9)) { if (g.k < .5 && !g.hold) return { d: .9, gate: 1, label: 'Abrir porteira', act: () => { swing(g, dz); g.hold = 5; } }; if (!ride && Math.abs(dz) > 1) return { d: 1.7, label: 'Fechar porteira', act: () => { g.hold = 0; g.t = 0; } }; }
    if (!ride && dx > 1.5) return { d: 1.5 + Math.abs(dz) * .2, label: 'Opções da porteira', act: () => open(g.l) };
  } return null;
}
const open = l => { G.gateLot = l.id; emit('open', 'porteira'); };
export const openGates = () => { const o = LOTS.filter(l => l.owned).sort((a, b) => Math.hypot(a.gateX - G.px, zOf(a) - G.pz) - Math.hypot(b.gateX - G.px, zOf(b) - G.pz))[0]; open(o); };
G.gateThumbs = shot => { for (const k in STYLES) { const o = model('porteira_' + k); plate(o, STYLES[k], 'Minha Fazenda'); o.getObjectByName('folhaE').rotation.y = -.9; shot('porteira_' + k, o); } };
export function choose(l, k) { const D = G.gates[l.id]; if (k && !D.own.includes(k)) { if (!eco.spend(STYLES[k].p)) return; D.own.push(k); sfx('coin'); emit('toast', { t: `Porteira nova: ${STYLES[k].n.toLowerCase()}` }); } D.k = k; build(l); sfx('place'); emit('save'); }
Object.assign(QP, {
  porteira(A, { head, close }) {
    const own = LOTS.filter(l => l.owned), l = own.find(q => q.id === G.gateLot) || own[0], D = G.gates[l.id] ||= fresh(), sel = G.gateSel !== undefined && G.gateSelLot === l.id ? G.gateSel : D.k, C = STYLES[sel], has = !sel || D.own.includes(sel); const pick = k => { G.gateSel = k; G.gateSelLot = l.id; if (!k || D.own.includes(k)) { if (k !== D.k) choose(l, k); } else sfx('tick'); };
    return head('Porteira', l.name) + `<div class="body">${own.length > 1 ? `<div class="chips cat">${own.map(q => `<button class="${q === l ? 'on' : ''}" ${A(() => { G.gateLot = q.id; G.gateSel = undefined; })}>${q.name}</button>`).join('')}</div>` : ''}<div class="hshow gt">${C ? `<img src="${thumb('porteira_' + sel)}" alt="">` : '<span></span>'}<div><h3>${C ? C.n : 'Sem porteira'}</h3><p>${C ? C.d : 'A entrada fica livre, só com a cerca'}</p></div></div><div class="crops hr">${Object.entries(STYLES).map(([k, q]) => `<button class="${k === sel ? 'on' : ''}" aria-pressed="${k === sel}" ${A(() => pick(k))}><img src="${thumb('porteira_' + k)}" alt=""><b>${q.n}</b><small>${k === D.k ? 'Em uso' : D.own.includes(k) ? 'Sua' : money(q.p)}</small></button>`).join('')}<button class="${sel ? '' : 'on'}" aria-pressed="${!sel}" ${A(() => pick(''))}><b>Sem porteira</b><small>Entrada livre</small></button></div>${D.k ? `<h4>Como ela abre</h4><div class="gm">${Object.entries(MODES).map(([k, [t, d]]) => `<button class="${D.m === k ? 'on' : ''}" aria-pressed="${D.m === k}" ${A(() => { D.m = k; const g = gates.find(q => q.l === l); g.hold = g.t = 0; sfx('tick'); emit('save'); })}><b>${t}</b><small>${d}</small></button>`).join('')}</div>${STYLES[D.k].t ? `<h4>Nome na placa</h4><input class="gnm" value="${(D.n || l.name).replace(/[&"<>]/g, '')}" maxlength="22" aria-label="Nome na placa da porteira">` : ''}` : ''}</div><footer><button ${A(close)}>Fechar</button>${has ? '' : `<button class="pri" ${eco.money < C.p ? 'disabled' : ''} ${A(() => { choose(l, sel); })}>${eco.money < C.p ? `Faltam ${money(C.p - eco.money)}` : `Instalar por ${money(C.p)}`}</button>`}</footer>`;
  },
});
addEventListener('change', e => { if (!e.target.classList?.contains('gnm')) return; const l = LOTS.find(q => q.owned && q.id === G.gateLot) || LOTS.find(q => q.owned), D = G.gates[l.id]; D.n = e.target.value.replace(/[&"<>]/g, '').trim().slice(0, 22); build(l); emit('save'); }, true);
