// VisitorSystem: de vez em quando alguém aparece no sítio para comprar, vender barato, pedir um favor ou só prosear.
import * as THREE from 'three';
import { G, emit, LOTS, clamp, angDiff, cell, money } from './core.js';
import { height } from './terrain.js';
import { inv, take, give, ITEMS, qtd } from './inventory.js';
import { blocked } from './farming.js';
import { eco, price, sellable } from './economy.js';
import { sfx } from './audio.js';
import * as FX from './effects.js';

const FOLK = [['Seu Antenor', { man: 1, hue: 210 }], ['Mestre Lima', { man: 1, hue: 28 }], ['Zé da Padaria', { man: 1, hue: 120 }], ['Compadre Tonho', { man: 1, hue: 300 }], ['Dona Lurdes', { hair: 'cabelo_rabo', tint: '#8d8580', hue: 210 }], ['Cida', { hair: 'cabelo_cachos', tint: '#3a2016', hue: 20, skin: '#c98f6a' }], ['Jurema', { hair: 'cabelo_longo', tint: '#4a2a18', hue: 120 }], ['Professora Inês', { hair: 'cabelo_rabo', tint: '#1d1512', hue: 330 }]];
const CHATS = [
  ['Ô de casa! Passei só para dar um bom dia. Como anda a plantação?', [['Está crescendo bonita!', 'Dá gosto de ver. Continue regando que ela cresce mais rápido.'], ['Está dando trabalho.', 'No começo é assim. Um funcionário ajuda muito, viu?']]],
  ['Dizem que vai chover esta semana. Já guardou o trator no celeiro?', [['Já está guardado.', 'Capricho! É assim que a máquina dura.'], ['Ainda não...', 'Pare em frente ao celeiro que dá para guardar tudo de uma vez.']]],
  ['Vi umas galinhas gordas por aí. Qual é o segredo?', [['Milho todo dia.', 'Eu sabia! Bicho de barriga cheia bota mais.'], ['Segredo de família.', 'Rapaz, está certo. Segredo é segredo!']]],
  ['Estou pensando em mudar para uma casa maior. Você também?', [['Sonho com uma mansão.', 'Trabalhando assim, você chega lá!'], ['Estou bem na minha.', 'Casa boa é a que tem café passado.']]],
  ['A turma da vila anda falando do seu sítio.', [['Falando bem, espero!', 'Muito bem! Todo mundo quer provar o que sai da sua terra.'], ['Deixa falarem.', 'É isso aí, quem trabalha não tem tempo de ouvir.']]],
];
const GIFT = [['pao', 2], ['semente', 12], ['cafe', 1], ['suco', 1], ['farinha', 2], ['feijao', 2]]; const pick = a => a[Math.random() * a.length | 0];
let scene, v = null, wait = 70; G.visit = null; const mark = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#ffc62e'; x.strokeStyle = '#5b3b00'; x.lineWidth = 7; x.beginPath(); x.arc(64, 54, 44, 0, 7); x.fill(); x.stroke(); x.beginPath(); x.moveTo(50, 94); x.lineTo(64, 122); x.lineTo(78, 94); x.fill(); x.fillStyle = '#5b3b00'; x.font = '800 74px sans-serif'; x.textAlign = 'center'; x.fillText('!', 64, 80); return new THREE.CanvasTexture(c); })();
export const initVisitors = s => { scene = s; };
function offer() {
  const own = sellable.filter(k => inv[k] >= 3 && !['palha', 'madeira', 'pedra'].includes(k)), r = Math.random();
  if (own.length && r < .45) { const k = pick(own), n = Math.min(inv[k], 3 + Math.random() * 14 | 0), pay = Math.round(n * price(k) * (1.4 + Math.random() * .5)); return { kind: 'compra', k, n, pay, text: `Fiquei sabendo que você tem ${ITEMS[k].name.toLowerCase()}. Me vende ${n}? Pago ${money(pay)}, mais do que no mercado.` }; }
  if (r < .62) { const [k, n, c] = pick([['semente', 40, 60], ['palha', 30, 40], ['madeira', 25, 80], ['pedra', 20, 75], ['sem_rosa', 12, 60], ['sem_tomate', 15, 50], ['carne', 3, 55], ['frango', 3, 40]]); return { kind: 'venda', k, n, pay: c, text: `Estou com ${qtd(k, n)} sobrando no carro. Faço por ${money(c)}, bem abaixo do mercado.` }; }
  if (r < .78) { const [k, n] = pick([['madeira', 8], ['pedra', 6], ['ovo', 4], ['milho', 8], ['laranja', 5]]); return { kind: 'favor', k, n, text: `Estou num aperto lá em casa. Você me arruma ${qtd(k, n)}? Fico te devendo essa.` }; }
  const c = pick(CHATS); return { kind: 'prosa', text: c[0], ans: c[1] };
}
export function spawnVisitor(force) {
  const l = LOTS[0], [n, look] = pick(FOLK), p = G.makePerson(look); scene.add(p.obj); const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: mark, depthTest: false })); m.scale.setScalar(.6); m.position.y = 2.25; p.obj.add(m);
  v = { name: n, p, m, x: l.gateX + (Math.random() - .5) * 2, z: 33, ry: Math.PI, st: 'vem', t: 0, ...offer(), ...force }; sfx('whistle', .5); emit('toast', { t: `${n} chegou ao sítio e quer falar com você` });
}
const leave = () => { if (v) { v.st = 'vai'; v.t = 0; v.m.visible = false; } };
export function answer(i) {
  const o = v; if (!o || o.st === 'vai') return ''; let t = 'Tudo bem, fica para a próxima!';
  if (o.kind === 'prosa') { t = o.ans[i][1]; G.prog.add(8); if (Math.random() < .4) { const [k, n] = pick(GIFT); if (give(k, n)) t += ` Trouxe ${qtd(k, n)} para você.`; } }
  else if (i === 0) {
    if (o.kind === 'compra') { if (!take(o.k, o.n)) return sfx('error'), ''; eco.earn(o.pay); G.prog.add(12); t = 'Negócio fechado! Produto de primeira.'; }
    if (o.kind === 'venda') { if (!eco.spend(o.pay)) return ''; give(o.k, o.n, [o.x, o.z]); t = 'Bom negócio! Até a próxima.'; }
    if (o.kind === 'favor') { if (!take(o.k, o.n)) return sfx('error'), ''; const r = Math.round(o.n * ITEMS[o.k].price * 2.2 + 25); eco.earn(r); G.prog.add(25); t = `Você salvou meu dia! Fique com ${money(r)}, eu insisto.`; }
    FX.confetti(o.x, height(o.x, o.z) + 2, o.z);
  }
  o.reply = t; emit('visited', o.kind); leave(); return t;
}
export const canAnswer = () => !v || !['compra', 'favor'].includes(v.kind) || inv[v.k] >= v.n;
export function visitAction(x, z) { if (!v || v.st === 'vai') return null; const d = Math.hypot(v.x - x, v.z - z); return d < 2.8 ? { d: .15, label: `Falar com ${v.name}`, act: () => { G.visit = v; emit('open', 'visita'); } } : null; }
export function updateVisitors(dt) {
  if (!v) { const ok = G.mode === 'play' && G.hour > 7 && G.hour < 17.5 && !G.inside && !G.vehicle.driving && LOTS[0].owned && Math.abs(G.px - LOTS[0].gateX) < 60 && G.pz < 40; if (ok && (wait -= dt) < 0) { wait = 110 + Math.random() * 130; spawnVisitor(); } return; }
  const o = v.p.obj; v.t += dt; let sp = 0; const d = Math.hypot(G.px - v.x, G.pz - v.z), l = LOTS[0]; let g = null;
  if (v.st === 'vem') g = v.z > 25 ? [l.gateX, 24] : d > 2.4 && !G.inside ? [G.px, G.pz] : null; else g = v.z < 24 ? [l.gateX, 25] : [l.gateX - 14, 35];
  if (g) { const a = Math.atan2(g[0] - v.x, g[1] - v.z); let go = a; for (const q of [0, .6, -.6, 1.2, -1.2, 1.9, -1.9]) { const c = cell(v.x + Math.sin(a + q) * 1.1, v.z + Math.cos(a + q) * 1.1); if (c < 0 || !blocked[c]) { go = a + q; break; } } sp = v.st === 'vem' ? clamp(1 + d * .35, 2, 4.2) : 2.4; v.x += Math.sin(go) * sp * dt; v.z += Math.cos(go) * sp * dt; v.ry += angDiff(v.ry, go) * Math.min(1, dt * 7); } else v.ry += angDiff(v.ry, Math.atan2(G.px - v.x, G.pz - v.z)) * Math.min(1, dt * 6);
  o.visible = d < 90; o.position.set(v.x, height(v.x, v.z), v.z); o.rotation.y = v.ry; { const q = G.near(o.position); v.m.scale.setScalar(.55 * q); v.m.position.y = 1.98 + .27 * q + Math.sin(v.t * 4) * .05; v.m.material.opacity = G.indoor ? 0 : 1; } v.p.pose(sp ? 'walk' : 'idle', dt, sp);
  if (v.st === 'vem' && v.t > 100 && G.mode === 'play') { emit('toast', { t: `${v.name} cansou de esperar e foi embora` }); leave(); } if (v.st === 'vai' && (v.t > 40 || v.z > 34)) { scene.remove(o); v = null; }
}
