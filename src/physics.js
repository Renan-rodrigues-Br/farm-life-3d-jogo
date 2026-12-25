// Rapier: mundo físico, terreno, corpos fixos e personagem.
import RAPIER from '../vendor/rapier.es.js';
import { N, HALF, G } from './core.js';
export { RAPIER };
export let world; let acc = 0, ground, pre = [];
export async function initPhysics() { await RAPIER.init(); world = new RAPIER.World({ x: 0, y: -14, z: 0 }); world.timestep = 1 / 60; }
export const onStep = f => pre.push(f);
export function stepPhysics(dt) { acc = Math.min(acc + dt, .06); while (acc >= 1 / 60) { acc -= 1 / 60; for (const f of pre) f(1 / 60); world.step(); } }
/** (re)cria o colisor do terreno; chamado ao nivelar o solo */
export function setGround(H) {
  const n = N + 1, h = new Float32Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) h[i + j * n] = H[j + i * n]; // Rapier: linhas = Z, por coluna
  if (ground) world.removeCollider(ground, false);
  ground = world.createCollider(RAPIER.ColliderDesc.heightfield(N, N, h, { x: N, y: 1, z: N }).setFriction(1)); G.ground = ground;
}
export function fixedBox(x, y, z, hx, hy, hz, ry = 0) { return world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) })); }
export function fixedRamp(x, y, z, hx, hy, hz, ry, rx) { const a = Math.sin(ry / 2), b = Math.cos(ry / 2), c = Math.sin(rx / 2), d = Math.cos(rx / 2); return world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation({ x: b * c, y: a * d, z: -a * c, w: b * d })); }
export function fixedCyl(x, y, z, r, hh) { return world.createCollider(RAPIER.ColliderDesc.cylinder(hh, r).setTranslation(x, y, z)); }
export const drop = c => { if (c) world.removeCollider(c, true); };
