// O que já foi plantado: montinho com broto em cada semente nova e, com a ferramenta de plantio na mão, marcas no chão.
// Verde = já plantado. Branco = terra livre para plantar. Gota azul = planta com sede (com o regador).
import * as THREE from 'three';
import { G, cellsIn, cellX, cellZ, emit } from './core.js';
import { height, graded, bump } from './terrain.js';
import { soil, crops, dry, blocked, soilState, ripe } from './farming.js';
import { curTool } from './player.js';
import { lock } from './zones.js';
const CAP = 1200, R = 11; let mound, sprout, mk = {}, t = 0; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const tex = f => { const c = document.createElement('canvas'); c.width = c.height = 96; f(c.getContext('2d')); const x = new THREE.CanvasTexture(c); x.encoding = THREE.sRGBEncoding; x.anisotropy = 4; return x; };
const DRAW = {
  livre: x => { x.strokeStyle = '#fff6dc'; x.lineWidth = 7; x.setLineDash([15, 11]); x.strokeRect(12, 12, 72, 72); },
  plantado: x => { x.fillStyle = '#5fd04a'; x.strokeStyle = '#1d5a2a'; x.lineWidth = 5; x.beginPath(); x.arc(48, 48, 34, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(48, 70); x.quadraticCurveTo(20, 56, 24, 28); x.quadraticCurveTo(48, 30, 48, 56); x.quadraticCurveTo(50, 36, 72, 34); x.quadraticCurveTo(74, 58, 48, 70); x.fill(); },
  feito: x => { x.fillStyle = '#3fbf4e99'; x.fillRect(2, 2, 92, 92); x.strokeStyle = '#eaffdf'; x.lineWidth = 11; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(28, 50); x.lineTo(43, 65); x.lineTo(69, 33); x.stroke(); },
  falta: x => { x.fillStyle = '#ffb62e66'; x.fillRect(2, 2, 92, 92); x.strokeStyle = '#ffb62e'; x.lineWidth = 7; x.setLineDash([14, 10]); x.strokeRect(9, 9, 78, 78); },
  veto: x => { x.fillStyle = '#ff4a3a55'; x.fillRect(3, 3, 90, 90); x.strokeStyle = '#ff4a3a'; x.lineWidth = 10; x.lineCap = 'round'; x.beginPath(); x.moveTo(30, 30); x.lineTo(66, 66); x.moveTo(66, 30); x.lineTo(30, 66); x.stroke(); },
  sede: x => { x.fillStyle = '#4fb4ec'; x.strokeStyle = '#fff'; x.lineWidth = 6; x.beginPath(); x.moveTo(48, 10); x.bezierCurveTo(66, 36, 76, 46, 76, 60); x.arc(48, 60, 28, 0, Math.PI); x.bezierCurveTo(20, 46, 30, 36, 48, 10); x.closePath(); x.fill(); x.stroke(); } };
const WORK = {
  niveladora: ['Já nivelado', 'Falta nivelar', (i, st, x, z) => graded[i] ? 'feito' : st === 'livre' && bump(x, z) > .16 ? 'falta' : null],
  arado: ['Já arado', 'Pode arar', (i, st) => st === 'arado' || st === 'plantado' ? 'feito' : null],
  semeadeira: ['Já plantado', 'Falta plantar', (i, st) => st === 'plantado' ? 'feito' : st === 'arado' ? 'falta' : null],
  pulverizador: ['Já molhado', 'Com sede', (i, st) => st !== 'plantado' || ripe(i) ? null : dry(i) ? 'falta' : 'feito'],
  colheitadeira: ['Já colhido', 'Pronto para colher', (i, st) => ripe(i) ? 'falta' : st === 'arado' ? 'feito' : null],
  triturador: ['Já limpo', 'Mato para cortar', (i, st) => st === 'livre' ? 'feito' : null],
};
export function initMarkers(scene) {
  const inst = (g, m) => { const o = new THREE.InstancedMesh(g, m, CAP); o.count = 0; o.frustumCulled = false; scene.add(o); return o; }, flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  for (const k in DRAW) { mk[k] = inst(flat, new THREE.MeshBasicMaterial({ map: tex(DRAW[k]), transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, opacity: k === 'livre' ? .75 : .95 })); mk[k].renderOrder = 3; }
  mound = inst(new THREE.SphereGeometry(.27, 12, 6, 0, 6.3, 0, Math.PI / 2).scale(1.15, .34, 1.15), new THREE.MeshStandardMaterial({ color: new THREE.Color('#8a4a22').convertSRGBToLinear(), roughness: 1 })); mound.receiveShadow = true;
  const leaf = new THREE.SphereGeometry(.1, 8, 6).scale(1.35, .28, .6), a = leaf.clone().rotateZ(.55).translate(.1, .25, 0), b = leaf.clone().rotateZ(-.55).translate(-.1, .25, 0), st = new THREE.CylinderGeometry(.016, .02, .16, 6).translate(0, .16, 0), G3 = new THREE.BufferGeometry(), L = [a, b, st].map(g => g.toNonIndexed());
  for (const n of ['position', 'normal']) { const A = L.map(g => g.attributes[n].array), F = new Float32Array(A.reduce((x, y) => x + y.length, 0)); let o = 0; for (const x of A) { F.set(x, o); o += x.length; } G3.setAttribute(n, new THREE.BufferAttribute(F, 3)); }
  sprout = inst(G3, new THREE.MeshStandardMaterial({ color: new THREE.Color('#7ed63c').convertSRGBToLinear(), roughness: .7, emissive: '#2f7a10', emissiveIntensity: .25 }));
}
export function updateMarkers(dt) {
  if ((t -= dt) > 0) return; t = .15; let n = 0;
  for (const [c, o] of crops) { if (o.g > .34 || n >= CAP) continue; const x = cellX(c), z = cellZ(c); if (Math.abs(x - G.fx) > 34 || Math.abs(z - G.fz) > 34) continue; p.set(x, height(x, z) + .01, z); q.setFromAxisAngle(UP, c * 2.4); s.setScalar(1); m4.compose(p, q, s); mound.setMatrixAt(n, m4); s.setScalar(1.45 + o.g); m4.compose(p, q, s); sprout.setMatrixAt(n++, m4); }
  mound.count = sprout.count = n; mound.instanceMatrix.needsUpdate = sprout.instanceMatrix.needsUpdate = true;
  const V = G.vehicle, k = V.driving ? null : G.hands || G.mount ? null : curTool(), on = G.mode === 'play' && !G.inside && ['sementes', 'enxada', 'regador', 'rastelo'].includes(k), c = { veto: 0, livre: 0, plantado: 0, sede: 0, feito: 0, falta: 0 };
  if (on) cellsIn(G.px, G.pz, R, i => { if (!soil[i] || blocked[i]) return; const o = crops.get(i), w = !o ? 'livre' : k === 'regador' ? (o.g < 1 && dry(i) ? 'sede' : null) : 'plantado'; if (!w || c[w] >= CAP || (k === 'regador' && !o)) return; const x = cellX(i), z = cellZ(i), y = height(x, z), e = w === 'livre' ? .92 : .5; q.identity(); p.set(w === 'livre' ? x : x + .28, y + (w === 'livre' ? .05 : .09), w === 'livre' ? z : z + .28); s.set(e, 1, e); m4.compose(p, q, s); mk[w].setMatrixAt(c[w]++, m4); });
  // X vermelho: aqui a equipe não ara
  if (G.mode === 'build' || (on && k !== 'regador' && k !== 'sementes') || (V.driving && G.mode === 'play' && ['niveladora', 'arado'].includes(V.attached))) for (let i = 0; i < lock.length; i++) { if (!lock[i] || blocked[i] || c.veto >= CAP) continue; const x = cellX(i), z = cellZ(i); if (G.mode !== 'build' && Math.hypot(x - G.px, z - G.pz) > 22) continue; q.identity(); p.set(x, height(x, z) + .09, z); s.set(.9, 1, .9); m4.compose(p, q, s); mk.veto.setMatrixAt(c.veto++, m4); }
  // no trator: verde com visto = já feito, amarelo tracejado = ainda falta
  const I = V.driving && G.mode === 'play' && !(G.wear?.[V.attached] >= 1) && WORK[V.attached]; if (I) cellsIn(G.px, G.pz, R + 2, i => { if (blocked[i]) return; const st = soilState(i); if (st === 'fora') return; const x = cellX(i), z = cellZ(i), w = I[2](i, st, x, z); if (!w || c[w] >= CAP) return; q.identity(); p.set(x, height(x, z) + .07, z); s.set(w === 'feito' ? 1 : .94, 1, w === 'feito' ? 1 : .94); m4.compose(p, q, s); mk[w].setMatrixAt(c[w]++, m4); });
  const L = document.querySelector('#legend'); L.hidden = !I; if (I) { const h = `<i class="g"></i>${I[0]}<i class="y"></i>${I[1]}`; if (L.dataset.h !== h) { L.dataset.h = h; L.innerHTML = h; } }
  for (const w in mk) { mk[w].count = c[w]; mk[w].instanceMatrix.needsUpdate = true; }
  if (c.livre && c.plantado && k === 'sementes' && !G.tipMk) { G.tipMk = 1; emit('toast', { t: 'Folha verde: já plantado. Quadrado branco: falta plantar.' }); }
}
