// VisitorSystem: de vez em quando alguém aparece no sítio para comprar, vender barato, pedir um favor ou só prosear.
import * as THREE from 'three';
import { stepTo } from './route.js';
import { gente } from './povo.js';
import { G, emit, LOTS, clamp, angDiff, cell, money } from './core.js';
import { height } from './terrain.js';
import { inv, take, give, ITEMS, qtd } from './inventory.js';
import { blocked } from './farming.js';
import { eco, price, sellable } from './economy.js';
import { addRep } from './reputation.js';
import { sfx } from './audio.js';
import * as FX from './effects.js';

const FOLK = [['Seu Antenor', gente(41, { povo: 'h', velho: 1, cab: 'farmer', corpo: 'farmer', pernas: 'farmer', pes: 'farmer', cor: { cabelo: '#bdb7b0', c1: '#4a5a70', p1: '#4a5a70' }, extra: ['bigode'] })], ['Mestre Lima', gente(42, { povo: 'h', cab: 'worker', corpo: 'worker', pernas: 'worker', pes: 'worker', cor: { pele: '#8f5b3a', c1: '#d9672e', c2: '#f2efe6' }, extra: [] })], ['Zé da Padaria', gente(11, { povo: 'h', cab: 'suit', corpo: 'casual2', pernas: 'casual2', avental: '#ffffff', cor: { pele: '#d49a6a', c1: '#f2efe6', p1: '#4a5a70', cabelo: '#2b1a12' }, extra: ['chef', 'bigode'] })], ['Compadre Tonho', gente(43, { povo: 'h', cab: 'casual2', corpo: 'casual2', pernas: 'worker', cor: { pele: '#b87c50', c1: '#d9672e', p1: '#6b4a32', cabelo: '#3a2016' }, extra: ['palha', 'barba'] })], ['Dona Lurdes', gente(44, { povo: 'm', velho: 1, cab: 'adventurer', corpo: 'formal', pernas: 'formal', cor: { pele: '#e6b088', c1: '#2f77b5', p1: '#2f77b5', cabelo: '#d5d0c8' }, extra: ['coque', 'oculos'] })], ['Cida', gente(45, { povo: 'm', cab: 'casual', corpo: 'casual', pernas: 'casual', avental: '#c8372d', cor: { pele: '#8f5b3a', c1: '#f2efe6', p1: '#33475c', cabelo: '#1d1512' }, extra: [] })], ['Jurema', gente(46, { povo: 'm', cab: 'formal', corpo: 'casual', pernas: 'worker', cor: { pele: '#d49a6a', c1: '#2f9e6a', p1: '#8a7a5c', p2: '#6b5a40', cabelo: '#4a2a18' }, extra: ['laco'] })], ['Professora Inês', gente(47, { povo: 'm', cab: 'casual', corpo: 'suit', pernas: 'suit', cor: { pele: '#f3c9a4', c1: '#e07a9a', p1: '#33475c', cabelo: '#1d1512' }, extra: ['oculos'] })]];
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
  const own = sellable.filter(k => inv[k] >= 3 && !['palha', 'madeira', 'pedra'].includes(k) && G.folkBuys(k)), r = Math.random();
  if (own.length && r < .45) { const mt = G.folkMeat().filter(k => inv[k] >= 3), k = mt.length && Math.random() < .4 ? pick(mt) : pick(own), n = Math.min(inv[k], 3 + Math.random() * 14 | 0), pay = Math.round(n * price(k) * (1.4 + Math.random() * .5)); return { kind: 'compra', k, n, pay, text: `Fiquei sabendo que você tem ${ITEMS[k].name.toLowerCase()}. Me vende ${n}? Pago ${money(pay)}, mais do que no mercado.` }; }
  if (r < .62) { const [k, n, c] = pick([['semente', 40, 60], ['palha', 30, 40], ['madeira', 25, 80], ['pedra', 20, 75], ['sem_rosa', 12, 60], ['sem_tomate', 15, 50], ['carne', 3, 55], ['frango', 3, 40]]); return { kind: 'venda', k, n, pay: c, text: `Estou com ${qtd(k, n)} sobrando no carro. Faço por ${money(c)}, bem abaixo do mercado.` }; }
  if (r < .78) { const [k, n] = pick([['madeira', 8], ['pedra', 6], ['ovo', 4], ['milho', 8], ['laranja', 5]]); return { kind: 'favor', k, n, text: `Estou num aperto lá em casa. Você me arruma ${qtd(k, n)}? Fico te devendo essa.` }; }
  const c = pick(CHATS); return { kind: 'prosa', text: c[0], ans: c[1] };
}
export function spawnVisitor(force) {
  const l = LOTS[0], [n, look] = FOLK.find(f => f[0] === force?.name) || pick(FOLK), p = G.makePerson(look); scene.add(p.obj); const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: mark, depthTest: false })); m.scale.setScalar(.6); m.position.y = 2.25; p.obj.add(m);
  v = { name: n, p, m, x: l.gateX + (Math.random() - .5) * 2, z: 33, ry: Math.PI, st: 'vem', t: 0, call: 0, ...offer(), ...force }; v.gate ??= friend(v.name) < HOME; if (!v.gate) { sfx('whistle', .5); emit('toast', { t: `${v.name}, que é de casa, entrou no sítio e quer falar com você` }); }
}
/* consideração: cresce a cada ajuda ou negócio e melhora o que a pessoa paga (até 25% a mais) */
G.friends = {}; export const friend = n => G.friends[n] || 0; /* com 40 de consideração a pessoa é de casa e entra no sítio; as outras chamam no portão */
export const HOME = 40; const like = (n, q) => { const a = friend(n); G.friends[n] = clamp(a + q, 0, 100); if (a < HOME && G.friends[n] >= HOME) emit('toast', { t: `${n} agora é de casa e já pode entrar no sítio` }); }; export const FOLKS = FOLK.map(f => f[0]); export const caller = () => v && v.st === 'vem' && v.gate ? { name: v.name, left: Math.max(0, Math.ceil(WAIT - v.t)), x: v.x, z: v.z } : null; const WAIT = 130;
const leave = again => { if (v) { v.st = 'vai'; v.t = 0; v.m.visible = false; v.again = !!again; } };
/** quanto a pessoa paga por q unidades: levar menos do que pediu rende um pouco menos */
export const payFor = (o, q) => { const f = o.kind === 'venda' ? 1 : (1 + friend(o.name) / 400) * (q < o.n ? .85 : 1); return Math.max(1, Math.round((o.kind === 'favor' ? (o.n * ITEMS[o.k].price * 2.2 + 25) : o.pay) * q / o.n * f)); };
export function answer(i, q) {
  const o = G.visit; if (!o || o.reply) return ''; let t = 'Tudo bem. Se mudar de ideia, é só me chamar!', again = 1; q = q || o.n;
  if (o.kind === 'prosa') { const a = o.ans[i]; t = a[1]; again = 1; if (a[2]) { a[2](); if (!t) return ''; } if (!o.talked) { o.talked = 1; G.prog.add(o.free ? 2 : 8); like(o.name, 4); if (!o.free && Math.random() < .4) { const [k, n] = pick(GIFT); if (give(k, n)) t += ` Trouxe ${qtd(k, n)} para você.`; } } }
  else if (i === 0) {
    const pay = payFor(o, q), all = q >= o.n;
    if (o.kind === 'venda') { if (!eco.spend(pay)) return ''; give(o.k, q, [o.x, o.z]); like(o.name, all ? 6 : 3); t = 'Bom negócio! Até a próxima.'; }
    else { if (!take(o.k, q)) return sfx('error'), ''; eco.earn(pay); emit('sold', { k: o.k, n: q, v: pay }); G.prog.add(Math.ceil((o.kind === 'favor' ? 25 : 12) * q / o.n)); like(o.name, Math.max(2, Math.round((o.kind === 'favor' ? 15 : 10) * q / o.n * (all ? 1 : .7)))); t = o.kind === 'favor' ? (all ? `Você salvou meu dia! Fique com ${money(pay)}, eu insisto.` : `Já ajuda bastante! Fique com ${money(pay)}.`) : all ? 'Negócio fechado! Produto de primeira.' : `Levo ${q} então, obrigado!`; }
    if (all) again = 0; else { o.pay = Math.round(o.pay ? o.pay * (o.n - q) / o.n : 0); o.n -= q; t += ` Se arrumar mais ${qtd(o.k, o.n)}, me chame antes de eu ir.`; if (o.kind !== 'venda') o.text = `Ainda preciso de ${qtd(o.k, o.n)}. Conseguiu?`; else o.text = `Ainda tenho ${qtd(o.k, o.n)}. Quer levar?`; }
    FX.confetti(o.x, height(o.x, o.z) + 2, o.z);
  }
  if (o === v) { v.met = 1; if (o.kind === 'prosa') { if (!o.rp) { o.rp = 1; addRep(3); } } else addRep(i === 0 ? (o.kind === 'favor' ? 6 : 4) : o.rp ? 0 : 1); o.rp = 1; }
  o.reply = t; if (o === v) { emit('visited', o.kind); leave(again); if (!again) { v.kind = 'prosa'; v.ans = null; v.again = true; } } return t;
}
/** fala com quem está por perto, mesmo quem já está indo embora: dá para mudar de ideia */
export function visitAction(x, z) {
  if (!v || (v.st === 'vai' && !v.again)) return null; const d = Math.hypot(v.x - x, v.z - z); if (d > (v.gate ? 4 : 3)) return null; const back = v.st === 'vai';
  return { d: .15, label: back && v.kind !== 'prosa' ? `Mudar de ideia: ${v.name}` : `${v.gate ? 'Atender no portão: ' : 'Falar com '}${v.name}`, act: () => { if (back) { v.st = 'vem'; v.t = 55; v.m.visible = v.kind !== 'prosa'; } v.reply = null; if (!v.ans && v.kind === 'prosa') { const c = pick(CHATS); v.text = c[0]; v.ans = c[1]; } G.visit = v; emit('open', 'visita'); } };
}
/** conversa com qualquer pessoa: funcionários e gente da vila */
export function chatWith(name, text, ans) { if (!text) { const c = pick(CHATS); text = c[0]; ans = c[1]; } G.visit = { free: 1, name, kind: 'prosa', text, ans }; emit('open', 'visita'); }
export function updateVisitors(dt) {
  if (!v) { const ok = G.mode === 'play' && G.hour > 7 && G.hour < 17.5 && !G.inside && !G.vehicle.driving && LOTS[0].owned && Math.abs(G.px - LOTS[0].gateX) < 60 && G.pz < 40; if (ok && (wait -= dt) < 0) { wait = (110 + Math.random() * 130) * (G.repFlow?.() ?? 1); spawnVisitor(); } return; }
  const o = v.p.obj; v.t += dt; let sp = 0; const d = Math.hypot(G.px - v.x, G.pz - v.z), l = LOTS[0]; let g = null;
  if (v.st === 'vem' && v.gate) { const x = l.gateX - 1.3, z = 28.9; g = Math.hypot(x - v.x, z - v.z) > (v.at ? .6 : .3) ? [x, z] : null; if (!g && !v.at) { v.at = 1; v.t = 0; } if (v.at && v.t > v.call && G.mode === 'play') { v.call += 32; sfx('bell', clamp(1.1 - d / 90, .25, .9)); if (v.call < 40) emit('toast', { t: `${v.name} está chamando no portão: "Ô de casa!"` }); else if (v.call > 90) emit('toast', { t: `${v.name} continua no portão e já vai embora`, kind: 'warn' }); } } else if (v.st === 'vem') g = v.z > 29.2 ? [l.gateX, 28.9] : v.z > 25 ? [l.gateX, 24] : d > 2.4 && !G.inside ? [G.px, G.pz] : null; else g = v.again && d < 3.6 ? null : v.z < 28.6 && !v.gate ? [l.gateX, v.z < 24 ? 25 : 29.2] : [l.gateX - 14, 35];
  if (g) { sp = v.st === 'vem' ? clamp(1 + d * .35, 2, 4.2) : v.again ? 1.5 : 2.4; v._ry = v.ry; stepTo(v, g[0], g[1], dt, sp, .12); v.ry = v._ry; } else v.ry += angDiff(v.ry, Math.atan2(G.px - v.x, G.pz - v.z)) * Math.min(1, dt * 6);
  o.visible = d < 90; o.position.set(v.x, height(v.x, v.z), v.z); o.rotation.y = v.ry; { const q = G.near(o.position); v.m.scale.setScalar(.55 * q); v.m.position.y = 1.98 + .27 * q + Math.sin(v.t * 4) * .05; v.m.material.opacity = G.indoor ? 0 : 1; } v.p.pose(sp ? 'walk' : 'idle', dt, sp);
  if (v.st === 'vem' && v.t > (v.gate ? WAIT : 100) && (v.at || !v.gate) && G.mode === 'play') { if (v.met) leave(1); else { addRep(v.gate ? -4 : -2, `${v.name} cansou de esperar e foi embora.`); if (!v.gate) like(v.name, -3); leave(1); } } if (v.st === 'vai' && (v.t > 70 || v.z > 34) && !(G.mode === 'panel' && G.visit === v)) { scene.remove(o); v = null; }
}
