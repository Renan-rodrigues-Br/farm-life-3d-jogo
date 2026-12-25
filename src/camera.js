// CameraSystem: terceira pessoa (a pé e no trator) e câmera aérea de construção/gerenciamento.
import * as THREE from 'three';
import { G, clamp, damp, angDiff, HALF } from './core.js';
import { input } from './input.js';
import { height } from './terrain.js';
import { items } from './vegetation.js';
// copas de árvore entre o jogador e a câmera: aproxima a câmera em vez de entrar nas folhas
function canopy(o, x, y, z, L) { let d = L; for (const i of items) { if (!i.alive || i.fall || i.type !== 'tree') continue; const ax = i.x - o.x, az = i.z - o.z; if (ax * ax + az * az > 170) continue; const h = { mangueira: 3.3, ipe: 4.2, eucalipto: 5.2 }[i.kind] * i.s, r = { mangueira: 2.1, ipe: 1.8, eucalipto: 1.4 }[i.kind] * i.s, ay = height(i.x, i.z) + h - o.y, t = ax * x + ay * y + az * z, q = ax * ax + ay * ay + az * az - t * t; if (t <= 0 || q > r * r || ax * ax + ay * ay + az * az < r * r) continue; d = Math.min(d, Math.max(2.2, t - Math.sqrt(r * r - q) - .2)); } return d; }
export const cam = new THREE.PerspectiveCamera(55, 1, .15, 900); let yaw = 0, pitch = .3, dist = 6.2, shake = 0, near = 6, ins = 0, eat = 0; const tgt = new THREE.Vector3(), foc = { x: 0, z: 0, h: 30, yaw: 0 }, v = new THREE.Vector3(), ray = new THREE.Raycaster();
export const camYaw = () => yaw; export const setYaw = (y, p = .3) => { yaw = y; pitch = p; tgt.set(0, -99, 0); }; export const focus = foc;
G.shake = (a, x, z) => { shake = Math.max(shake, a * clamp(1 - Math.hypot(x - G.px, z - G.pz) / 25, 0, 1)); };
export function enterBuildCam() { foc.x = G.px; foc.z = G.pz - 3; foc.h = 24; }
export function groundAt(px, py) { ray.setFromCamera({ x: px / innerWidth * 2 - 1, y: -(py / innerHeight * 2 - 1) }, cam); const o = ray.ray.origin, d = ray.ray.direction; if (d.y > -.02) return null; let y = .3; for (let i = 0; i < 4; i++) { const t = (y - o.y) / d.y; v.copy(o).addScaledVector(d, t); y = height(v.x, v.z); } return [v.x, v.z]; }
export function updateCamera(dt) {
  if (G.mode === 'build') {
    const k = foc.h / 620; foc.x += input.x * dt * foc.h * .9 - input.panX * k * 1.5; foc.z += input.z * dt * foc.h * .9 - input.panY * k * 1.8; foc.h = clamp(foc.h + input.zoom * 2.2, 12, 58); foc.x = clamp(foc.x, -HALF, HALF); foc.z = clamp(foc.z, -HALF, HALF);
    v.set(foc.x, foc.h, foc.z + foc.h * .62); cam.position.lerp(v, 1 - Math.exp(-9 * dt)); const q = cam.quaternion.clone(); cam.lookAt(foc.x, 0, foc.z); const e = cam.quaternion.clone(); cam.quaternion.copy(q).slerp(e, 1 - Math.exp(-10 * dt)); return;
  }
  const S = .0032; yaw -= input.lookX * S; pitch = clamp(pitch + input.lookY * S * .8, -.12, 1.25); dist = clamp(dist + input.zoom * .6, 3, 13); input.lookAge += dt;
  const V = G.vehicle?.driving, moving = Math.hypot(input.x, input.z) > .2;
  if (V && input.lookAge > 1.3 && Math.abs(G.vehicle.speed) > .7) yaw += angDiff(yaw, G.vehicle.ry + Math.PI) * (1 - Math.exp(-2.2 * dt)); else if (!V && input.touch && moving && input.lookAge > 1) yaw += clamp(-input.x, -1, 1) * dt * .9;
  const IN = G.inside; ins = damp(ins, IN ? 1 : 0, 5, dt); const E = G.eating?.b; eat = damp(eat, E ? 1 : 0, 4, dt); if (E && input.lookAge > .8) yaw += angDiff(yaw, E.ry + .5) * (1 - Math.exp(-3 * dt)); const L = IN ? (IN.type === 'celeiro' ? 9.5 : IN.type === 'mansao' ? 8.6 : IN.type === 'sobrado' ? 7.2 : 6.4) : V ? dist + 3.6 : G.mount ? dist + 2 : dist, ty = V ? 2.1 : 1.55 - .5 * eat + (G.mount ? .75 : 0); const tx = G.px, tz = G.pz, yy = G.py + ty; if (tgt.y < -50) tgt.set(tx, yy, tz); const f = 1 - Math.exp(-14 * dt); tgt.x += (tx - tgt.x) * f; tgt.y += (yy - tgt.y) * f; tgt.z += (tz - tgt.z) * f;
  const pt = Math.max(pitch, .98 * ins) * (1 - eat) + .52 * eat; const c = Math.cos(pt); let d = L + (3.1 - L) * eat; const dx = Math.sin(yaw) * c, dy = Math.sin(pt), dz = Math.cos(yaw) * c;
  if (!IN && G.ground && G.camRay) d = Math.min(L, G.camRay(tgt, dx, dy, dz, L)); d = canopy(tgt, dx, dy, dz, d); if (d > near) d = near = damp(near, d, 5, dt); else near = d; cam.position.set(tgt.x + dx * d, tgt.y + dy * d, tgt.z + dz * d); const g = height(cam.position.x, cam.position.z) + .35; if (cam.position.y < g) cam.position.y = g; cam.lookAt(tgt.x, tgt.y + .1, tgt.z);
  if (shake > .002) { cam.position.x += (Math.random() - .5) * shake; cam.position.y += (Math.random() - .5) * shake; shake *= Math.exp(-5 * dt); }
}
