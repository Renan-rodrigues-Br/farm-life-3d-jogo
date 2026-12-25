// Plaquinhas em cima das pessoas: nome e o que está fazendo agora, só para quem está perto.
import * as THREE from 'three';
import { G } from './core.js';
const P = {}; let scene, frame = 0; export const initPlates = s => { scene = s; };
function draw(c, a, b, col) {
  const x = c.getContext('2d'); x.clearRect(0, 0, 512, 128); let f = 34; x.font = `700 ${f}px "Baloo 2", sans-serif`; while (x.measureText(b).width > 460 && f > 22) x.font = `700 ${f -= 2}px "Baloo 2", sans-serif`; const f2 = f; x.font = '800 42px "Baloo 2", sans-serif'; const wa = x.measureText(a).width; x.font = `700 ${f2}px "Baloo 2", sans-serif`; const w = Math.min(506, Math.max(wa, x.measureText(b).width) + 46), l = 256 - w / 2, r = 256 + w / 2;
  x.fillStyle = '#17392cee'; x.beginPath(); x.moveTo(l + 24, 6); x.arcTo(r, 6, r, 122, 24); x.arcTo(r, 122, l, 122, 24); x.arcTo(l, 122, l, 6, 24); x.arcTo(l, 6, r, 6, 24); x.closePath(); x.fill(); x.textAlign = 'center'; x.fillStyle = '#fff6dc'; x.font = '800 42px "Baloo 2", sans-serif'; x.fillText(a, 256, 53); x.font = `700 ${f2}px "Baloo 2", sans-serif`; x.fillStyle = col; x.fillText(b, 256, 100);
}
/** chame a cada quadro para quem deve ter plaquinha; quem não for chamado some */
export function plate(id, o, title, line, col = '#ffd65a', max = 9, dy = 2.05) {
  const d = Math.hypot(o.position.x - G.px, o.position.z - G.pz); if (!o.visible || d > max || G.mode !== 'play' || G.vehicle.driving) return; let p = P[id]; if (!p) { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, toneMapped: false, transparent: true })); s.renderOrder = 7; scene.add(s); p = P[id] = { c, s, k: '' }; }
  const k = title + line + col; if (p.k !== k) { p.k = k; draw(p.c, title, line, col); p.s.material.map.needsUpdate = true; } p.f = frame; p.s.visible = true; const z = G.near(o.position); p.s.scale.set(2.3 * z, .575 * z, 1); p.s.material.opacity = Math.min(1, (max - d) * .8); p.s.position.set(o.position.x, o.position.y + dy + .25 * z, o.position.z);
}
export function endPlates() { for (const k in P) if (P[k].f !== frame) P[k].s.visible = false; frame++; }
