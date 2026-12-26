// DrivingSystem: pedais, marchas, direção, aderência e suspensão. As colisões continuam em vehicle.js e trucks.js (Rapier).
import { G, clamp, damp, angDiff, CITY, emit, on } from './core.js';
import { input } from './input.js'; import { camYaw } from './camera.js'; import { groundKind } from './terrain.js'; import { sfx } from './audio.js';
/* top/topR m/s · acc, brk m/s² · wb entre-eixos · steer ângulo máximo · rate velocidade do volante · sv velocidade em que a direção fecha pela metade
   roll atrito · eb freio-motor · grip pneus · off jeito para andar fora da estrada · lt/la/lb peso da carga em velocidade, força e freio · k/c mola e amortecedor · sp/sr quanto a cabine mergulha e inclina */
export const PROFILE = {
  trator: { top: 9.5, topR: 4.2, acc: 2.5, brk: 6, wb: 1.76, steer: .74, rate: 1.05, sv: 7, roll: .3, eb: 1.1, grip: .95, off: .92, lt: 0, la: 0, lb: 0, k: 95, c: 9, sp: .012, sr: .016, th: 1.7, wheel: 'trator' },
  c: { top: 17, topR: 6, acc: 5, brk: 9.5, wb: 2.85, steer: .62, rate: 2.8, sv: 10, roll: .16, eb: .9, grip: 1, off: .62, lt: .1, la: .28, lb: .15, k: 80, c: 8, sp: .011, sr: .013, sh: .045, th: 3.2, wheel: 'carro' },
  k: { top: 18, topR: 6, acc: 5.4, brk: 10, wb: 2.3, steer: .62, rate: 3.2, sv: 10, roll: .14, eb: .8, grip: 1.02, off: .4, lt: .08, la: .2, lb: .1, k: 90, c: 8.5, sp: .012, sr: .014, sh: .03, th: 3.6, wheel: 'carro' },
  s: { top: 20, topR: 6, acc: 5.2, brk: 9.2, wb: 2.93, steer: .58, rate: 2.3, sv: 9, roll: .15, eb: .8, grip: .96, off: .35, lt: .08, la: .18, lb: .1, k: 58, c: 6, sp: .015, sr: .02, sh: .04, th: 2.8, wheel: 'carro' },
  h: { top: 16.5, topR: 6, acc: 5, brk: 9, wb: 3.6, steer: .6, rate: 2.2, sv: 9.5, roll: .18, eb: 1.1, grip: 1.05, off: .86, lt: .08, la: .2, lb: .14, k: 62, c: 6.4, sp: .013, sr: .017, sh: .05, th: 2.8, wheel: 'carro' },
  p: { top: 12, topR: 4.2, acc: 3.3, brk: 7.4, wb: 2.9, steer: .6, rate: 1.5, sv: 8, roll: .2, eb: 1.2, grip: .92, off: .64, lt: .2, la: .36, lb: .28, k: 52, c: 5.6, sp: .013, sr: .017, sh: .07, th: 2.1, wheel: 'caminhao' },
  m: { top: 11, topR: 3.6, acc: 2.7, brk: 6.8, wb: 3.5, steer: .62, rate: 1.25, sv: 7.5, roll: .22, eb: 1.3, grip: .9, off: .62, lt: .22, la: .4, lb: .32, k: 42, c: 4.8, sp: .014, sr: .018, sh: .08, th: 1.8, wheel: 'caminhao' },
  g: { top: 10, topR: 3, acc: 2.1, brk: 6.2, wb: 4.4, steer: .66, rate: 1.05, sv: 7, roll: .25, eb: 1.4, grip: .88, off: .6, lt: .25, la: .42, lb: .36, k: 34, c: 4.2, sp: .014, sr: .019, sh: .09, th: 1.5, wheel: 'caminhao' } };
/* g aderência · hard quanto o piso segura · bump sacolejo */
export const SURF = { asfalto: { n: 'Rua', g: 1, hard: 0, bump: .02 }, estrada: { n: 'Estrada de terra', g: .88, hard: .1, bump: .22 }, grama: { n: 'Grama', g: .78, hard: .34, bump: .4 }, terra: { n: 'Terra arada', g: .64, hard: .62, bump: .8 } };
export const surfaceAt = (x, z) => { const k = groundKind(x, z); return k === 'terra' ? 'terra' : k === 'rua' ? x > CITY.x0 - 1 ? 'asfalto' : 'estrada' : 'grama'; };
export const DEF = { m: 'volante', sens: 1, size: 1, op: .9, cam: 0, dist: 1 }; export const opt = () => G.opts.drv = Object.assign({}, DEF, G.opts.drv);
export const MODES = { volante: 'Volante', setas: 'Setas', inclinar: 'Inclinar', analogico: 'Analógico' };
/* R: o que os dedos estão fazendo. D: o que o veículo recebe, já suavizado */
export const R = { wheel: 0, held: false, acc: 0, brk: 0, l: 0, r: 0, tilt: 0 }, D = { thr: 0, brk: 0, st: 0, gear: 'D', hand: false, on: true, out: false, rpm: 0, surf: 'grama', slip: 0, pad: false };
const rel = () => { R.acc = R.brk = R.l = R.r = R.wheel = 0; R.held = false; D.thr = D.brk = D.st = 0; D.out = false; }; on('drive', d => { rel(); D.gear = 'D'; D.hand = false; D.on = true; D.slip = 0; });
export function setGear(g) { const v = G.vehicle; if (!v?.driving || D.gear === g) return; if ((g === 'R' && v.speed > 1.5) || (g === 'D' && v.speed < -1.5)) { sfx('error'); emit('toast', { t: 'Pare o veículo antes de trocar o sentido', kind: 'warn' }); return; } D.gear = g; sfx('tick'); navigator.vibrate?.(12); emit('gear'); }
export function setHand(v = !D.hand) { D.hand = v; sfx(v ? 'brakeair' : 'tick'); navigator.vibrate?.(15); emit('gear'); }
export function setEngine(v = !D.on) { D.on = v; sfx(v ? 'engine' : 'thud', v ? 1 : .3); emit('gear'); }
export const horn = () => sfx({ trator: 'hornT', carro: 'horn', caminhao: 'hornC' }[prof().wheel]); export const prof = () => PROFILE[G.vehicle?.t || 'trator'];
/** sair: se estiver andando, freia primeiro */
let leaveFn = null; export function askOut(f) { leaveFn = f; D.out = true; }
/* ---- inclinar o celular ---- */
let tiltOn = false, zero = 0, raw = 0; const ori = e => { if (e.beta === null) return; const a = screen.orientation?.angle ?? window.orientation ?? 0; raw = a === 90 ? e.beta : a === 270 || a === -90 ? -e.beta : e.gamma; R.tilt = clamp((raw - zero) / 28, -1, 1); tiltOn = true; };
export async function startTilt() { try { if (typeof DeviceOrientationEvent === 'undefined') throw 0; if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') throw 0; removeEventListener('deviceorientation', ori); addEventListener('deviceorientation', ori); await new Promise(r => setTimeout(r, 700)); if (!tiltOn) throw 0; zero = raw; return true; } catch { return false; } }
export const zeroTilt = () => { zero = raw; };
/* ---- controle Bluetooth ---- */
const was = {}; function pad(cmd) { const p = [...(navigator.getGamepads?.() || [])].find(p => p?.connected && p.buttons.length > 7); D.pad = !!p; if (!p) return null; const b = i => p.buttons[i]?.value || 0, hit = (i, f) => { const v = b(i) > .5; if (v && !was[i]) f(); was[i] = v; }; if (G.mode === 'play') { hit(0, () => setHand()); hit(1, horn); hit(3, () => cmd('cam')); hit(2, () => cmd('down')); hit(5, () => setGear('D')); hit(4, () => setGear('R')); hit(8, () => cmd('exit')); } const x = p.axes[0] || 0; return { st: Math.abs(x) < .1 ? 0 : (x - Math.sign(x) * .1) / .9, acc: b(7), brk: b(6) }; }
export let command = () => {}; export const onCommand = f => { command = f; };
const toward = (v, t, up, dn, dt) => v < t ? Math.min(t, v + up * dt) : Math.max(t, v - dn * dt);
/** junta toque, teclado, inclinação e controle. O teclado escolhe D ou R sozinho */
function read(dt, v, P) {
  const O = opt(), ok = G.mode === 'play', pd = pad(command); let acc = 0, brk = 0, st = 0; if (ok) {
    if (input.touch && O.m === 'analogico') { // jeito antigo: empurre para onde quer ir
      const m = Math.min(1, Math.hypot(input.x, input.z)); if (m > .12) { const y = camYaw(), want = Math.atan2(input.x * Math.cos(y) + input.z * Math.sin(y), -input.x * Math.sin(y) + input.z * Math.cos(y)), d = angDiff(v.ry, want), back = Math.abs(d) > 2.25; st = back ? clamp(angDiff(v.ry + Math.PI, want) * 1.6, -1, 1) : -clamp(d * 1.7, -1, 1); if (back ? v.speed > .5 : v.speed < -.5) brk = 1; else { D.gear = back ? 'R' : 'D'; acc = m * (Math.abs(d) > 1.1 && !back ? .5 : 1); } } else if (Math.abs(v.speed) > .3) brk = .35;
    } else {
      if (O.m === 'inclinar') st = R.tilt; else if (O.m === 'setas') st = R.r - R.l; else st = R.wheel; st = clamp(st * O.sens, -1, 1); st = Math.sign(st) * Math.abs(st) ** 1.25; acc = R.acc; brk = R.brk;
      if (Math.abs(input.x) > .1) st = clamp(input.x, -1, 1); if (input.z < -.1) { if (v.speed < -.4) brk = 1; else { if (D.gear !== 'D') { D.gear = 'D'; emit('gear'); } acc = -input.z; } } else if (input.z > .1) { if (v.speed > .4) brk = 1; else { if (D.gear !== 'R') { D.gear = 'R'; emit('gear'); } acc = input.z; } }
    }
    if (pd) { if (pd.st) st = clamp(pd.st * O.sens, -1, 1); acc = Math.max(acc, pd.acc); brk = Math.max(brk, pd.brk); }
  }
  if (D.out) { acc = 0; brk = 1; if (Math.abs(v.speed) < .35) { D.out = false; const f = leaveFn; leaveFn = null; setTimeout(() => G.vehicle === v && v.driving && f?.(), 0); } }
  if (!D.on) acc = 0; D.thr = toward(D.thr, acc, P.th, 5, dt); D.brk = toward(D.brk, brk, 4, 7, dt); D.st = st;
}
/** um passo da condução. o: { top, load 0..1, tow, pit, noise }. Devolve a velocidade e o giro para a colisão resolver */
export function drivePhysics(v, P, dt, o) {
  read(dt, v, P); const wetK = G.weather.rain, S = SURF[D.surf = o.floor ? 'asfalto' : surfaceAt(o.x, o.z)], g = S.g * P.grip * (1 - .18 * wetK), hard = clamp(S.hard + .1 * wetK, 0, 1) * (1 - P.off), L = o.load || 0, dir = D.gear === 'R' ? -1 : D.gear === 'N' ? 0 : 1;
  const top = Math.max(.6, (dir < 0 ? Math.min(P.topR, o.top) : o.top) * (1 - P.lt * L) * (1 - hard)), s0 = v.speed; let s = s0; const along = s * (dir || 1);
  let a = D.thr * dir * P.acc * (1 - P.la * L) * (1 - .5 * hard) * Math.min(1, .55 + g * .5) * (along > 0 ? Math.max(0, 1 - (along / top) ** 1.7) : 1); const still = Math.abs(s) < .3, hold = (still && D.thr < .03 && dir) || D.hand && still || !D.on && still && dir;
  if (!hold) a -= 5.4 * Math.sin(o.pit || 0) * (dir ? .4 : 1); s += a * dt;
  let f = P.roll * (1 + L * .5) + hard * 1.1 + (dir && D.thr < .05 ? P.eb : 0) + D.brk * P.brk * (.35 + .65 * g) * (1 - P.lb * L) + (D.hand || input.jump ? 9 * (.3 + .7 * g) : 0); if (along > top) f += (along - top) * 2.2; if (hold) f += 6; s = Math.abs(s) <= f * dt ? (D.thr > .03 && dir && !D.hand && D.brk < .1 ? s : 0) : s - Math.sign(s) * f * dt;
  const sp = Math.abs(s), want = -D.st * P.steer / (1 + (sp / P.sv) ** 2 * .9), rt = P.rate * (1 - .25 * L) * (sp < .5 ? .7 : 1) * (Math.abs(want) < Math.abs(v.steer) ? 1.5 : 1); v.steer = toward(v.steer || 0, want, rt, rt, dt);
  let yaw = s / P.wb * Math.tan(v.steer) * (o.tow ? .85 : 1); const lim = 7.2 * g * (1 - .2 * L); let slip = 0; if (Math.abs(yaw * s) > lim) { slip = Math.abs(yaw * s) / lim - 1; yaw = Math.sign(yaw) * lim / sp; s *= 1 - Math.min(.5, slip) * dt; } if (D.brk > .85 && sp > 5 && g < .8) slip = Math.max(slip, .3); if (D.thr > .8 && sp < 2 && g < .72) slip = Math.max(slip, .25); D.slip = damp(D.slip, Math.min(1, slip), 8, dt);
  // suspensão: a cabine mergulha ao frear, inclina na curva, balança no piso ruim e abaixa com a carga
  const U = v.sus ||= { p: 0, pv: 0, r: 0, rv: 0, h: 0, hv: 0, n: 0 }, ax = clamp((s - s0) / dt, -9, 9), sh = S.bump * Math.min(1, sp / 5) * (o.floor ? 0 : 1); U.n += sp * dt; const nz = f => Math.sin(U.n * 2.3 + f) * .6 + Math.sin(U.n * 5.1 + f * 2.7) * .4;
  U.pv += (P.k * (-ax * P.sp + nz(1) * sh * .014 - U.p) - P.c * U.pv) * dt; U.p += U.pv * dt; U.rv += (P.k * (clamp(yaw * s, -8, 8) * P.sr + nz(4) * sh * .016 - U.r) - P.c * U.rv) * dt; U.r += U.rv * dt; U.hv += (P.k * (-(P.sh || 0) * L + nz(7) * sh * .03 - U.h) - P.c * U.hv) * dt; U.h += U.hv * dt;
  D.rpm = damp(D.rpm, D.on ? .16 + clamp(sp / Math.max(3, o.top), 0, 1) * .5 + D.thr * (dir ? .3 : .6) + (o.work ? .12 : 0) : 0, 5, dt); v.speed = s; return { yaw, thr: D.thr * dir };
}
