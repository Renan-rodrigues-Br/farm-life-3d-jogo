// CameraSystem: terceira pessoa (a pé e no trator) e câmera aérea de construção/gerenciamento.
import * as THREE from 'three';
import { G, clamp, damp, angDiff, HALF } from './core.js';
import { input } from './input.js';
import { height } from './terrain.js';
import { items } from './vegetation.js';
// copas de árvore entre o jogador e a câmera: aproxima a câmera em vez de entrar nas folhas
function canopy(o, x, y, z, L) { let d = L; for (const i of items) { if (!i.alive || i.fall || i.type !== 'tree') continue; const ax = i.x - o.x, az = i.z - o.z; if (ax * ax + az * az > 170) continue; const h = { mangueira: 3.3, ipe: 4.2, eucalipto: 5.2 }[i.kind] * i.s, r = { mangueira: 2.1, ipe: 1.8, eucalipto: 1.4 }[i.kind] * i.s, ay = height(i.x, i.z) + h - o.y, t = ax * x + ay * y + az * z, q = ax * ax + ay * ay + az * az - t * t; if (t <= 0 || q > r * r || ax * ax + ay * ay + az * az < r * r) continue; d = Math.min(d, Math.max(2.2, t - Math.sqrt(r * r - q) - .2)); } return d; }
export const cam = new THREE.PerspectiveCamera(55, 1, .15, 900); let yaw = 0, pitch = .3, dist = 6.2, shake = 0, near = 6, ins = 0, eat = 0, top = 0, fd = 7, free = 0; const tgt = new THREE.Vector3(), foc = { x: 0, z: 0, h: 30, yaw: 0, ty: 0, tilt: .62, low: false }, v = new THREE.Vector3(), ray = new THREE.Raycaster();
export const camYaw = () => yaw; export const setYaw = (y, p = .3) => { yaw = y; pitch = p; tgt.set(0, -99, 0); }; export const focus = foc;
G.shake = (a, x, z) => { shake = Math.max(shake, a * clamp(1 - Math.hypot(x - G.px, z - G.pz) / 25, 0, 1)); };
/** tamanho dos balões: encolhem quando a câmera está perto, para não tapar a cena */
G.near = p => clamp(cam.position.distanceTo(p) / 9, .5, 1);
export function enterBuildCam() { foc.x = G.px; foc.z = G.pz - 3; foc.h = 22; foc.yaw = foc.ty = 0; foc.low = false; }
/** vistas do jogo: normal, de cima e de perto */
export const VIEWS = ['Normal', 'De cima', 'De perto', 'Livre']; export function cycleView() { G.opts.cam = ((G.opts.cam | 0) + 1) % 4; if (G.opts.cam === 3) { fd = 7; pitch = .45; } return VIEWS[G.opts.cam]; }
export function groundAt(px, py) { ray.setFromCamera({ x: px / innerWidth * 2 - 1, y: -(py / innerHeight * 2 - 1) }, cam); const o = ray.ray.origin, d = ray.ray.direction; if (d.y > -.02) return null; let y = .3; for (let i = 0; i < 4; i++) { const t = (y - o.y) / d.y; v.copy(o).addScaledVector(d, t); y = height(v.x, v.z); } return [v.x, v.z]; }
export function updateCamera(dt) {
  if (G.mode === 'build') {
    const k = foc.h / 620; foc.ty += input.twist * -1 + input.orbit * dt * 1.8; foc.yaw = damp(foc.yaw, foc.ty, 9, dt); foc.tilt = damp(foc.tilt, foc.low ? 1.5 : .62, 6, dt); const c = Math.cos(foc.yaw), s = Math.sin(foc.yaw), mx = input.x * dt * foc.h * .9 - input.panX * k * 1.5, mz = input.z * dt * foc.h * .9 - input.panY * k * 1.8;
    foc.x = clamp(foc.x + mx * c + mz * s, -HALF, HALF); foc.z = clamp(foc.z - mx * s + mz * c, -HALF, HALF); foc.h = clamp(foc.h + input.zoom * 2.2, 9, 58); const hh = foc.h * (foc.low ? .72 : 1);
    v.set(foc.x + s * hh * foc.tilt, hh, foc.z + c * hh * foc.tilt); cam.position.lerp(v, 1 - Math.exp(-9 * dt)); const q = cam.quaternion.clone(); cam.lookAt(foc.x, 0, foc.z); const e = cam.quaternion.clone(); cam.quaternion.copy(q).slerp(e, 1 - Math.exp(-14 * dt)); return;
  }
  const S = .0032; const FR = G.opts.cam === 3; yaw -= (input.lookX + (FR ? input.twist * 310 : 0)) * S; pitch = clamp(pitch + input.lookY * S * .8, FR && G.inside ? .3 : -.12, FR ? 1.5 : 1.25); if (FR) fd = clamp(fd * Math.exp(input.zoom * .2), 2, 26); else dist = clamp(dist + input.zoom * .6, 3, 13); free = damp(free, FR ? 1 : 0, 6, dt); input.lookAge += dt;
  const V = G.vehicle?.driving, moving = Math.hypot(input.x, input.z) > .2;
  if (FR) ; else if (V && input.lookAge > 1.3 && Math.abs(G.vehicle.speed) > .7) yaw += angDiff(yaw, G.vehicle.ry + Math.PI) * (1 - Math.exp(-2.2 * dt)); else if (!V && input.touch && moving && input.lookAge > 1) yaw += clamp(-input.x, -1, 1) * dt * .9;
  const IN = G.inside || G.porch, CM = G.opts.cam | 0; top = damp(top, CM === 1 ? 1 : 0, 5, dt); ins = damp(ins, IN ? 1 : 0, 5, dt); const E = G.eating?.b; eat = damp(eat, E ? 1 : 0, 4, dt); if (E && input.lookAge > .8) yaw += angDiff(yaw, E.ry + .5) * (1 - Math.exp(-3 * dt)); const L0 = IN ? (IN.type === 'celeiro' ? 9.5 : IN.type === 'mansao' ? 8.6 : IN.type === 'sobrado' ? 7.2 : 6.4) * (cam.aspect < .8 ? 1.22 : 1) : V ? dist + 3.6 : G.mount ? dist + 2 : CM === 1 ? 10.5 : CM === 2 ? 3.3 : dist, L = L0 + (fd + (V ? 2 : 0) - L0) * free, ty = V ? 2.1 : 1.55 - .5 * eat + (G.mount ? .75 : 0) - (cam.aspect < .8 ? .42 : 0) * (1 - eat) - .12 * eat; let tx = G.px, tz = G.pz; if (IN && cam.aspect < .8 && IN.type !== 'celeiro') { const f = .4 * (1 - eat) * (1 - free), c = Math.cos(IN.ry), s = Math.sin(IN.ry), u = (G.px - IN.x) * c - (G.pz - IN.z) * s, w = (G.px - IN.x) * s + (G.pz - IN.z) * c, gx = clamp(0, u - 2.5, u + 2.5) - u, gz = clamp(-1.6, w - 3.4, w + 3.4) - w; tx += (gx * c + gz * s) * f; tz += (gz * c - gx * s) * f; } const yy = G.py + ty; if (tgt.y < -50) tgt.set(tx, yy, tz); const f = 1 - Math.exp(-14 * dt); tgt.x += (tx - tgt.x) * f; tgt.y += (yy - tgt.y) * f; tgt.z += (tz - tgt.z) * f;
  const pt = Math.max(pitch, .98 * ins * (1 - free), 1.13 * top) * (1 - eat) + .52 * eat; const c = Math.cos(pt); let d = L + (3.1 - L) * eat; const dx = Math.sin(yaw) * c, dy = Math.sin(pt), dz = Math.cos(yaw) * c;
  if (!IN && CM !== 1 && !(FR && pitch > .75) && G.ground && G.camRay) d = Math.min(L, G.camRay(tgt, dx, dy, dz, L)); d = canopy(tgt, dx, dy, dz, d); if (d > near) d = near = damp(near, d, 5, dt); else near = d; cam.position.set(tgt.x + dx * d, tgt.y + dy * d, tgt.z + dz * d); const g = height(cam.position.x, cam.position.z) + .35; if (cam.position.y < g) cam.position.y = g; cam.lookAt(tgt.x, tgt.y + .1, tgt.z);
  if (shake > .002) { cam.position.x += (Math.random() - .5) * shake; cam.position.y += (Math.random() - .5) * shake; shake *= Math.exp(-5 * dt); }
}
