// DogSystem: chamar e mandar ficar, treino em três comandos, fases do cachorro e a plaquinha em cima dele.
import * as THREE from 'three';
import { G, emit, clamp } from './core.js';
import { height } from './terrain.js';
import { pets } from './livestock.js';
import { fitPet } from './guard.js';
import { thumb } from './assets.js';
import { input } from './input.js';
import { player } from './player.js';
import { sfx } from './audio.js';
import * as FX from './effects.js';
export const STAGES = [['Filhote', 0, 'Late e avisa quando a raposa chega'], ['Aprendiz', 4, 'Corre atrás da raposa, mas às vezes ela escapa'], ['Cão de guarda', 10, 'Espanta a raposa e ronda as galinhas à noite'], ['Guardião', 18, 'Sente a raposa de longe e não se machuca']], PER_DAY = 3;
export const stageOf = p => { let n = 0; STAGES.forEach(([, at], i) => { if ((p.tr || 0) >= at) n = i; }); return n; }; G.dogStage = stageOf;
export const nextOf = p => STAGES[stageOf(p) + 1], left = p => { const n = nextOf(p); return n ? Math.ceil((n[1] - (p.tr || 0)) / 2) : 0; }, today = p => p.td === G.day ? p.tn || 0 : 0;
const dogs = () => pets.filter(p => p.k === 'cachorro');
export function learn(p, v) { const a = stageOf(p); p.tr = Math.min(24, (p.tr || 0) + v); const b = stageOf(p); if (b > a) { sfx('fanfare'); p._happy = 2; for (let i = 0; i < 3; i++) FX.confetti(p.x, height(p.x, p.z) + .8, p.z); emit('toast', { t: `${p.name} subiu de fase: ${STAGES[b][0]}! ${STAGES[b][2]}.` }); emit('dogup', b); } }
G.dogWin = p => { if (stageOf(p) < 3) learn(p, 1); };
/* ---- chamar, ficar e cuidar do sítio ---- */
export function setMode(p, m) { p.mode = m; p._pt = p._g = null; if (m === 'fica') { p.fx = p.x; p.fz = p.z; } if (m === 'segue') { sfx('whistle'); const d = Math.hypot(p.x - G.px, p.z - G.pz); if (d > 45) { const a = Math.atan2(p.x - G.px, p.z - G.pz); p.x = G.px + Math.sin(a) * 24; p.z = G.pz + Math.cos(a) * 24; } } else sfx('tick'); emit('toast', { t: { segue: `${p.name}, vem!`, fica: `${p.name} vai esperar aqui`, guarda: `${p.name} foi cuidar do sítio` }[m] }); emit('save'); }
/** botão do cachorro: chama o mais perto; se algum já está com você, manda de volta */
export function whistle() { const L = dogs(), f = L.filter(p => p.mode === 'segue'); if (f.length) return f.forEach(p => setMode(p, 'guarda')); const p = L.filter(fitPet).sort((a, b) => Math.hypot(a.x - G.px, a.z - G.pz) - Math.hypot(b.x - G.px, b.z - G.pz))[0]; if (!p) return emit('toast', { t: L.length ? 'O cachorro está fraco. Cuide dele primeiro.' : 'Compre um cachorro na Agropecuária', kind: 'warn' }); setMode(p, 'segue'); }
/* ---- treino: três comandos, acerte a faixa verde ---- */
const CMD = [['Senta!', 'senta', .34], ['Deita!', 'deita', .28], ['Pega!', 'pega', .22]]; let el, btn, T = null, bt = 0, shown = '';
export const canTrain = p => !fitPet(p) ? 'Está fraco ou doente' : stageOf(p) === 3 ? '' : today(p) >= PER_DAY ? 'Cansou. Treine de novo amanhã' : '';
export function startTrain(p) { if (canTrain(p) || G.vehicle.driving || G.mount) return; if (Math.hypot(p.x - G.px, p.z - G.pz) > 8) { emit('toast', { t: `Chegue perto de ${p.name} para treinar`, kind: 'warn' }); return; } T = G.training = { p, i: 0, hits: 0, x: 0, dir: 1, c: .5, w: .9, age: 0 }; aim(); }
const aim = () => { T.c = .2 + Math.random() * .6; T.w = .9; };
function finish() { const { p, hits } = T; T = G.training = null; el.hidden = true; p._trick = null; p.tn = today(p) + 1; p.td = G.day; const v = Math.max(1, hits), n = nextOf(p); G.prog.add(4 + hits * 3); emit('toast', { t: `Treino feito: ${hits} de 3 comandos` }); if (n) learn(p, v); emit('dogtrain', p); emit('save'); }
export function command() {
  if (!T) return false; if (T.w > 0 || T.age < .25) return true; const [, k, z] = CMD[T.i], ok = Math.abs(T.x - T.c) < z / 2 + .02; T.p._trick = ok ? k : 'nao'; T.p._tt = 0; if (ok) { T.hits++; sfx('stage', .6); if (k === 'pega') sfx('bark'); } else sfx('error'); T.i++; T.w = 1.25; if (T.i >= 3) T.end = 1; else T.c = .2 + Math.random() * .6; return true;
}
export function initDog() { el = document.querySelector('#train'); btn = document.querySelector('#bdog'); el.addEventListener('pointerdown', e => { e.preventDefault(); command(); }); btn.onclick = whistle; }
/* ---- lição dada por um funcionário: vale menos que a sua e deixa uma por dia para você ---- */
G.dogTodo = () => dogs().find(p => fitPet(p) && stageOf(p) < 3 && today(p) < PER_DAY - 1 && p.mode !== 'segue' && G.training?.p !== p);
G.dogLesson = p => { p.tn = today(p) + 1; p.td = G.day; p._happy = 1.4; learn(p, 1); emit('save'); };
/* ---- plaquinha: nome, fase e quanto falta ---- */
function plate(p) {
  const s = stageOf(p), n = nextOf(p), k = `${p.name}${p.tr}${p.mode}`; if (p._pl?.k === k) return p._pl.o; const c = p._pl?.c || Object.assign(document.createElement('canvas'), { width: 320, height: 112 }), x = c.getContext('2d'); x.clearRect(0, 0, 320, 112); x.fillStyle = '#17392cee'; x.beginPath(); x.moveTo(24, 4); x.arcTo(316, 4, 316, 108, 22); x.arcTo(316, 108, 4, 108, 22); x.arcTo(4, 108, 4, 4, 22); x.arcTo(4, 4, 316, 4, 22); x.fill();
  x.textAlign = 'center'; x.fillStyle = '#fff6dc'; x.font = '800 34px "Baloo 2", sans-serif'; x.fillText(p.name, 160, 40); x.font = '700 25px "Baloo 2", sans-serif'; x.fillStyle = '#ffd65a'; x.fillText(n ? `${STAGES[s][0]}: faltam ${left(p)} ${left(p) > 1 ? 'treinos' : 'treino'}` : STAGES[s][0], 160, 70); x.fillStyle = '#0007'; x.fillRect(30, 82, 260, 13); x.fillStyle = n ? '#ffc62e' : '#6cc06a'; x.fillRect(30, 82, 260 * (n ? clamp((p.tr - STAGES[s][1]) / (n[1] - STAGES[s][1]), .03, 1) : 1), 13);
  let o = p._pl?.o; if (!o) { const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; o = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, toneMapped: false })); o.renderOrder = 9; p._o.parent.add(o); } o.material.map.needsUpdate = true; p._pl = { k, c, o }; return o;
}
export function updateDog(dt) {
  if (T) { const p = T.p; T.age += dt; if (T.w > 0) { T.w -= dt; if (T.w <= 0 && T.end) finish(); } else { T.x += T.dir * (.85 + .18 * stageOf(p)) * dt; if (T.x > 1) { T.x = 1; T.dir = -1; } if (T.x < 0) { T.x = 0; T.dir = 1; } } if (T && ((T.age > .6 && Math.hypot(input.x, input.z) > .5) || G.mode !== 'play')) { p._trick = null; T = G.training = null; el.hidden = true; emit('toast', { t: 'Treino interrompido' }); } }
  if (T) { el.hidden = false; const c = CMD[Math.min(2, T.i)]; el.innerHTML = `<small>${T.p.name}, comando ${Math.min(3, T.i + 1)} de 3</small><b>${T.w > 0 && T.i ? T.p._trick === 'nao' ? 'Ele não entendeu' : 'Muito bem!' : c[0]}</b><div class="fb">${T.end ? '' : `<i style="left:${(T.c - c[2] / 2) * 100}%;width:${c[2] * 100}%"></i><u style="left:${T.x * 100}%"></u>`}</div><small>Toque quando o risco estiver no verde</small>`; }
  for (const p of dogs()) {
    if (!p._o) continue; const o = p._o, d = Math.hypot(p.x - G.px, p.z - G.pz), on = o.visible && d < 5.5 && !G.indoor && G.mode === 'play' && !G.vehicle.driving; if (on || p._pl) { const s = plate(p); s.visible = on; if (on) { const k = .95 * G.near(o.position); s.scale.set(2.1 * k, .735 * k, 1); s.position.set(o.position.x, o.position.y + 1.05 + .5 * k, o.position.z); } }
    p._tt = (p._tt || 0) + dt; const k = p._trick || (p._still > 1.2 ? 'senta' : null), a = { senta: -.42, deita: 0 }[k] || 0; p._rx = (p._rx || 0) + (a - (p._rx || 0)) * Math.min(1, dt * 8); p._dy = (p._dy || 0) + ((k === 'deita' ? -.2 : k === 'senta' ? -.03 : 0) - (p._dy || 0)) * Math.min(1, dt * 8); o.rotation.order = 'YXZ'; o.rotation.x = p._rx; o.position.y += p._dy + (k === 'pega' ? Math.abs(Math.sin(p._tt * 9)) * .28 : 0); if (k === 'nao') o.rotation.y += Math.sin(p._tt * 14) * .18 * Math.max(0, 1 - p._tt); if (k === 'deita') for (const i of [1, 2, 3, 4]) if (p._p['pata' + i]) p._p['pata' + i].rotation.x = i < 3 ? -1.2 : 1.2;
  }
  if ((bt -= dt) < 0) { bt = .4; const L = dogs(), f = L.some(p => p.mode === 'segue'), s = `${L.length}${f}`; if (s !== shown) { shown = s; btn.hidden = !L.length; btn.classList.toggle('on', f); btn.setAttribute('aria-label', f ? 'Mandar o cachorro de volta para o sítio' : 'Chamar o cachorro'); btn.innerHTML = `<img src="${thumb('cachorro')}" alt=""><small>${f ? 'Volta' : 'Chamar'}</small>`; } }
}
