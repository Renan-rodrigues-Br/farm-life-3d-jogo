// Entrada unificada: teclado, mouse e toque.
import { G, emit } from './core.js';
export const input = { x: 0, z: 0, run: false, use: false, act: false, jump: false, touch: false, lookX: 0, lookY: 0, zoom: 0, tap: null, hover: null, panX: 0, panY: 0, twist: 0, wheel: false, orbit: 0, lookAge: 9 };
const K = {}; let joy = { x: 0, z: 0 }, cv, use = false, act = false; const ptr = new Map(); let pinch = 0, tw = 0, hu = false;
export const setJoy = (x, z) => { joy.x = x; joy.z = z; }; export const holdUse = v => { use = v; }; export const holdAct = v => { act = v; if (v) emit('act'); }; export const pressJump = v => { K.Space = v; };
export function initInput(c) {
  cv = c; if (matchMedia('(pointer:coarse)').matches) { input.touch = true; document.body.classList.add('touch'); } const typing = () => /INPUT|TEXTAREA/.test(document.activeElement?.tagName);
  addEventListener('keydown', e => { if (typing()) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); if (e.repeat) return; K[e.code] = true; emit('key', e.code); if (e.code === 'KeyE') emit('act'); });
  addEventListener('keyup', e => { K[e.code] = false; }); addEventListener('blur', () => { for (const k in K) K[k] = false; use = act = false; });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && !input.touch) { input.touch = true; document.body.classList.add('touch'); } ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), b: e.button }); try { cv.setPointerCapture(e.pointerId); } catch {}
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); tw = Math.atan2(b.y - a.y, b.x - a.x); }
    if (e.pointerType !== 'touch' && G.mode === 'play') { if (document.pointerLockElement !== cv && !G.vehicle?.driving) { try { const q = cv.requestPointerLock(); q?.catch?.(() => {}); } catch {} } if (e.button === 0) use = true; }
  });
  cv.addEventListener('pointermove', e => {
    input.hover = [e.clientX, e.clientY]; const p = ptr.get(e.pointerId); if (document.pointerLockElement === cv) { input.lookX += e.movementX; input.lookY += e.movementY; input.lookAge = 0; return; } if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y); input.zoom += (pinch - d) * .02; pinch = d; const t = Math.atan2(b.y - a.y, b.x - a.x); input.twist += Math.atan2(Math.sin(t - tw), Math.cos(t - tw)); tw = t; input.panX += dx / 2; input.panY += dy / 2; return; }
    if (G.mode === 'build') { input.panX += dx; input.panY += dy; } else { const k = e.pointerType === 'touch' ? 1.9 : 1; input.lookX += dx * k; input.lookY += dy * k; input.lookAge = 0; }
  });
  const up = e => { const p = ptr.get(e.pointerId); ptr.delete(e.pointerId); if (e.pointerType !== 'touch') use = false; if (p && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 9 && performance.now() - p.t < 450) input.tap = [e.clientX, e.clientY, p.b, e.pointerType]; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); input.zoom += Math.sign(e.deltaY); }, { passive: false });
}
export function pollInput() {
  input.x = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0) + joy.x; input.z = (K.KeyS || K.ArrowDown ? 1 : 0) - (K.KeyW || K.ArrowUp ? 1 : 0) + joy.z; const l = Math.hypot(input.x, input.z); if (l > 1) { input.x /= l; input.z /= l; }
  input.run = !!(K.ShiftLeft || K.ShiftRight) || Math.hypot(joy.x, joy.z) > .92; input.use = use || !!K.KeyF; input.act = act || !!K.KeyE; if ((G.hands || G.load) && G.mode === 'play') { if (input.use && !hu) emit('act'); hu = input.use; input.act = input.act || input.use; input.use = false; } else hu = input.use; input.jump = !!K.Space; input.wheel = !!K.Tab; input.orbit = (K.KeyQ ? 1 : 0) - (K.KeyE ? 1 : 0);
}
export const endFrame = () => { input.lookX = input.lookY = input.zoom = input.panX = input.panY = input.twist = 0; input.tap = null; };
