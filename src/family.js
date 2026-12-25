// FamilySystem: conhecer alguém na vila, namorar com conversa e presentes, casar, montar o quarto e ver os filhos crescerem.
import { G, emit, on, MARKET, clamp, angDiff, cell, money } from './core.js';
import { height } from './terrain.js';
import { model } from './assets.js';
import { inv, take, give, ITEMS } from './inventory.js';
import { list, bestHome, homeTier, def } from './construction.js';
import { blocked } from './farming.js';
import { prop } from './eating.js';
import { at } from './survival.js';
import { chatWith } from './visitors.js';
import { setFam, wifeStep, porchY } from './wife.js'; import { plate } from './plates.js';
import { sfx } from './audio.js'; import { stepTo } from './route.js';
import * as FX from './effects.js';

export const PEOPLE = {
  jessica: { name: 'Jéssica', look: { model: 'esposa' }, bio: 'Cresceu na roça e quer ter o próprio sítio', likes: ['rosa', 'girassol', 'bolo'], spot: [8.6, -5.8], talk: ['Adoro ver o sol nascer na plantação.', 'Seu sítio está ficando bonito, viu?', 'Um dia quero ter a minha horta e uma casa cheia.', 'Gosto de quem acorda cedo para cuidar dos bichos.'] },
  helena: { name: 'Helena', look: { model: 'esposa', hair2: '#b3401c', hue: 285 }, bio: 'Cuida da horta e das flores da vila', likes: ['girassol', 'queijo', 'pamonha'], spot: [-10.5, -6.4], talk: ['Os girassóis do meu canteiro abriram hoje.', 'Gosto de quem acorda cedo para regar a roça.', 'Queijo fresco com café, tem coisa melhor?', 'Seu sítio está dando o que falar na vila, viu?'] },
  marina: { name: 'Marina', look: { model: 'esposa', hair2: '#2a1d1a', hue: 175 }, bio: 'Professora da escola rural', likes: ['laranja', 'manga', 'goiaba'], spot: [12.4, -8.2], talk: ['As crianças adoraram a visita às galinhas.', 'Fruta colhida no pé tem outro gosto.', 'Você já viu o rio no fim da tarde?', 'Um dia trago a turma para conhecer a sua fazenda.'] },
};
// vizinha da vila: dá para prosear, mas não para namorar
const NEIGH = {
  dandara: { name: 'Dandara', look: { hair: 'cabelo_cachos', tint: '#2b1a12', hue: 45, skin: '#c98f6a' }, bio: 'Faz os bolos da festa da vila', likes: ['bolo', 'pamonha', 'queijo'], spot: [-14.5, -10.5], talk: ['Bolo de fubá bom leva milho fresco.', 'Sábado tem festa, vai aparecer?', 'Sinto o cheiro do seu fogão daqui!'] },
};
const ALL = { ...PEOPLE, ...NEIGH }; export const fam = { met: {}, spouse: null, since: 0, crib: false, gest: 0, kids: [] }; export const RING = 1200, ROOM = 800, LEVEL = 3;
const NM = { f: ['Ana', 'Luiza', 'Clara', 'Bia'], m: ['Pedro', 'Davi', 'Miguel', 'João'] }; let scene, W = {}, crib = null;
const person = (id, look, x, z, s = 1) => { const p = G.makePerson({ ...look, kid: s < 1 }), w = { id, p, x, z, ry: 0, w: Math.random() * 3 }; p.obj.scale.setScalar(s); scene.add(p.obj); return w; };
/** onde está cada pessoa agora; com vis, só se estiver à vista */
export const whereIs = (k, vis) => { const w = W[k]; if (vis) return w && w.p.obj.visible; if (w) return [w.x, w.z]; const s = ALL[k]?.spot; return s ? [MARKET.x + s[0], MARKET.z + s[1]] : null; };
/** elas aparecem na fase 3 ou assim que a missão do presente chegar */
export const openHeart = () => G.prog.level >= LEVEL || G.prog.mission >= 25;
export const newHouse = () => homeTier() > 0 && bestHome(); const house = bestHome;
export function initFamily(s) { scene = s; setFam(fam, () => PEOPLE[fam.spouse]?.name || ''); on('midnight', morning); }
export const heart = k => fam.met[k]?.pts || 0; const today = k => { const m = fam.met[k] ||= { pts: 0, day: 0, talk: 0, gifts: 0 }; if (m.day !== G.day) { m.day = G.day; m.talk = 0; m.gifts = 0; } return m; }; export const state = today;
const love = (k, v) => { const m = today(k); m.pts = clamp(m.pts + v, 0, 100); const w = W[k]; if (w) { w.joy = 1.6; FX.confetti(w.x, height(w.x, w.z) + 1.9, w.z); } sfx('stage'); emit('save'); };
export function chat(k) { const m = today(k); if (m.talk) return; m.talk = 1; love(k, 6); const t = PEOPLE[k].talk; emit('toast', { t: `${PEOPLE[k].name}: "${t[Math.random() * t.length | 0]}"` }); }
export const GIFTS = ['girassol', 'rosa', 'laranja', 'manga', 'goiaba', 'bolo', 'pamonha', 'queijo', 'la'];
export const giftVal = (k, i) => PEOPLE[k].likes.includes(i) ? 20 : 9;
export function gift(k, i) { const m = today(k); if (m.gifts >= 2 || !take(i, 1)) return sfx('error'); m.gifts++; love(k, giftVal(k, i)); emit('gift', k); emit('toast', { t: PEOPLE[k].likes.includes(i) ? `${PEOPLE[k].name} amou o presente!` : `${PEOPLE[k].name} gostou do presente` }); }
/** o que ainda falta para casar, em texto curto */
export const lacks = k => [heart(k) < 100 && `${100 - heart(k)}% de afeto`, !newHouse() && 'uma casa nova pronta', G.eco.money < RING && `${money(RING - G.eco.money)} para a aliança`].filter(Boolean);
export function marry(k) { if (fam.spouse || lacks(k).length || !G.eco.spend(RING)) return; G.wed(() => { fam.spouse = k; fam.since = G.day; const [x, z] = G.homeXZ(); if (W[k]) scene.remove(W[k].p.obj); W[k] = person(k, PEOPLE[k].look, x + 1, z); G.warp(x, z, height(x, z)); G.player.ry = 0; sfx('fanfare'); for (let i = 0; i < 5; i++) FX.confetti(x + (Math.random() - .5) * 4, height(x, z) + 2.5, z + (Math.random() - .5) * 3); G.prog.add(300); emit('married', k); emit('toast', { t: `Você e ${PEOPLE[k].name} se casaram!` }); }); }
export const roomLacks = () => [!fam.spouse && 'casar', fam.spouse && G.day - fam.since < 2 && 'dois dias de casados', G.eco.money < ROOM && `${money(ROOM - G.eco.money)}`].filter(Boolean);
export function buildRoom() { if (fam.crib || fam.kids.length >= 3 || roomLacks().length || !G.eco.spend(ROOM)) return; fam.crib = true; fam.gest = G.day + 2; sfx('fanfare'); emit('toast', { t: 'Quarto montado! O berço está em casa. O bebê chega em 2 dias.' }); emit('save'); }
export const ageOf = k => G.day - k.born, stageOf = k => ageOf(k) < 3 ? 'bebê' : ageOf(k) < 12 ? 'criança' : 'jovem';
const sizeOf = k => clamp(.56 + (ageOf(k) - 3) * .024, .56, .88);
export const heir = k => k === fam.kids.find(c => c.sex === 'm'); const lookOf = k => heir(k) ? { model: 'filho' } : k.sex === 'f' ? { hair: 'cabelo_marias', tint: '#4a2a18', hue: k.hue } : { hair: 'chapeu', hue: k.hue, boy: 1 };
function morning() {
  if (fam.gest && G.day >= fam.gest) { fam.gest = 0; const sex = fam.kids.some(k => k.sex === 'm') && Math.random() < .5 ? 'f' : 'm', used = fam.kids.map(k => k.name), k = { name: NM[sex].find(n => !used.includes(n)), sex, born: G.day, hue: [120, 45, 205][fam.kids.length % 3] }; fam.kids.push(k); G.prog.add(250); sfx('fanfare'); emit('baby', k); emit('toast', { t: `Nasceu ${sex === 'f' ? 'sua filha' : 'seu filho'}: ${k.name}!` }); }
  for (const k of fam.kids) if (ageOf(k) === 3) { fam.crib = false; emit('toast', { t: `${k.name} cresceu e já brinca no quintal` }); }
  if (fam.spouse) { const n = PEOPLE[fam.spouse].name; let t = 'deixou um café passado para você'; give('cafe', 1); let e = 0; for (const b of list) if (b.type === 'galinheiro' && b.data.eggs?.length) { const g = give('ovo', b.data.eggs.length); b.data.eggs.splice(0, g); e += g; } if (e) { emit('egg', e); t += ` e recolheu ${e} ovos`; } emit('toast', { t: `${n} ${t}` }); }
  const help = fam.kids.filter(k => ageOf(k) >= 4); if (help.length) { let f = 0; for (const b of list) if (b.type === 'galinheiro' && b.data.birds?.length && f < help.length) { f++; b.data.feed = Math.max(b.data.feed || 0, 70); b.data.drink = 100; } if (f) emit('toast', { t: `${help[0].name} cuidou das galinhas hoje cedo` }); } emit('save');
}
export function famAction(x, z) { let r = null; for (const k in W) { const w = W[k]; if (!w.p.obj.visible) continue; const d = Math.hypot(w.x - x, w.z - z); if (d < 2.6 && (!r || d - 2.6 < r.d)) { const kid = w.kid; r = { d: d - 2.6, label: kid ? `Brincar com ${kid.name}` : k === fam.spouse ? `${ALL[k].name}: conversar e fazer junto` : `Conversar com ${ALL[k].name}`, act: () => { if (kid) { if (kid.day !== G.day) { kid.day = G.day; G.vit.rest = Math.min(100, G.vit.rest + 12); emit('vit'); G.prog.add(5); } w.joy = 2; sfx('stage'); FX.confetti(w.x, height(w.x, w.z) + 1.2, w.z); } else if (NEIGH[k] || (fam.spouse && k !== fam.spouse)) { const t = ALL[k].talk; w.ry = Math.atan2(x - w.x, z - w.z); chatWith(ALL[k].name, t[Math.random() * t.length | 0], [['Que bom saber!', 'Volte sempre para prosear.'], ['Depois a gente se fala.', 'Vai com Deus, bom trabalho!']]); } else { G.famSel = k; emit('open', k === fam.spouse ? 'esposa' : 'pessoa'); } } }; } } return r; }
function wander(w, dt, cx, cz, R, v) {
  w.w -= dt; if (!w.g || w.w < 0) { w.w = 3 + Math.random() * 7; w.g = [cx + (Math.random() - .5) * 2 * R, cz + (Math.random() - .5) * R]; if (Math.random() < .35) w.g = null; } if (!w.g) return 0; if (blocked[cell(...w.g)]) { w.g = null; return 0; } w._ry = w.ry; const ok = stepTo(w, w.g[0], w.g[1], dt, v, .35); w.ry = w._ry; return ok ? 0 : v;
}
export function updateFamily(dt) {
  const night = G.hour > 19 || G.hour < 6, H = house(), HERE = G.inside && G.inside === H ? H : null, IN = G.up ? null : HERE; const want = {};
  if (fam.spouse) want[fam.spouse] = 1; if (openHeart()) for (const k in ALL) want[k] = 1; fam.kids.forEach((k, i) => { if (ageOf(k) >= 3) want['kid' + i] = k; });
  for (const id in W) if (!want[id]) { scene.remove(W[id].p.obj); delete W[id]; }
  for (const id in want) {
    const kid = want[id] === 1 ? null : want[id]; let w = W[id]; if (!w) { if (kid) { const [x, z] = G.homeXZ(); w = W[id] = person(id, lookOf(kid), x - 1, z + 1, sizeOf(kid)); w.kid = kid; } else if (id === fam.spouse) { const [x, z] = G.homeXZ(); w = W[id] = person(id, PEOPLE[id].look, x + 1, z); } else { const s = ALL[id].spot; w = W[id] = person(id, ALL[id].look, MARKET.x + s[0], MARKET.z + s[1]); w.ry = Math.PI; } }
    if (kid) w.p.obj.scale.setScalar(sizeOf(kid)); const o = w.p.obj, wife = id === fam.spouse; let sp = 0, y;
    // à mesa com você
    const seat = wife && IN && (G.eating?.b === IN || night); if (seat) { const [x, z] = at(IN, 1.95, .36); if (!w.sit) { w.sit = 1; w.p.hold(prop('cafe')); w.t = 0; } w.t += dt; w.x = x; w.z = z; w.ry = IN.ry + Math.PI; o.visible = true; o.position.set(x, IN.y + .47, z); o.rotation.y = w.ry; const u = w.t % 3.4, lift = clamp(Math.min(u - 1.2, 2.6 - u) * 2.6, 0, 1); w.p.pose('eat', dt, 0, 0, null, { seat: 1, lift: lift * lift * (3 - 2 * lift), chew: 0, cup: 1 }); continue; }
    if (wife && HERE && G.up && night) { const big = H.type === 'mansao', cx = big ? 3.6 : 2.4, [x, z] = at(H, cx + (big ? 1 : .85) - .12, -2.1); w.bed = 1; o.visible = true; w.ry = H.ry + Math.PI / 2; o.position.set(x, H.y + .47 + def(H).fh + .12, z); o.rotation.y = w.ry; w.p.pose('eat', dt, 0, 0, null, { seat: 1, lift: 0, chew: 0, cup: 1 }); plate('wife', o, PEOPLE[id].name, 'Pronta para dormir', '#ff9fb0', 13); continue; } if (w.bed) { w.bed = 0; [w.x, w.z] = G.homeXZ(); }
    if (w.sit) { w.sit = 0; w.p.hold(null); [w.x, w.z] = G.homeXZ(); w.g = null; }
    if (wife || kid) { const [hx, hz] = G.homeXZ(); o.visible = !night && Math.hypot(w.x - G.px, w.z - G.pz) < 80; if (!o.visible) continue; if (w.joy > 0) { w.joy -= dt; w.ry += angDiff(w.ry, Math.atan2(G.px - w.x, G.pz - w.z)) * Math.min(1, dt * 8); } else { const a = wife ? wifeStep(w, dt, H, IN) : null; if (a) { const tn = a.tool; if (w.tn !== tn) { w.tn = tn; w.p.setTool(tn); } y = a.y ?? porchY(H, w.x, w.z) ?? Math.max(height(w.x, w.z), -.4); o.visible = !(a.inside && !IN) && Math.hypot(w.x - G.px, w.z - G.pz) < 80; o.position.set(w.x, y, w.z); o.rotation.y = w.ry; w.p.pose(a.sp ? 'walk' : a.pose || 'idle', dt, a.sp, a.pose ? w.ph : 0, tn); if (!a.inside || IN) plate('wife', o, PEOPLE[id].name, w.say || 'Em casa', '#ff9fb0', 13); continue; } if (w.tn) { w.tn = null; w.p.setTool(null); } if (wife) plate('wife', o, PEOPLE[id].name, 'Pertinho de você', '#ff9fb0', 13); sp = wander(w, dt, hx, hz + 2.2, kid ? 6 : 4, kid ? 2.8 : 1.3); } }
    else { o.visible = !night && Math.hypot(w.x - G.px, w.z - G.pz) < 80; if (!o.visible) continue; const s = ALL[id].spot, d = Math.hypot(w.x - G.px, w.z - G.pz); if (w.joy > 0) w.joy -= dt; if (d < 4) w.ry += angDiff(w.ry, Math.atan2(G.px - w.x, G.pz - w.z)) * Math.min(1, dt * 5); else sp = wander(w, dt, MARKET.x + s[0], MARKET.z + s[1], 1.6, 1.1); }
    y = Math.max(height(w.x, w.z), -.4) + (w.joy > 0 ? Math.abs(Math.sin(w.joy * 8)) * (kid ? .22 : .05) : 0); o.position.set(w.x, y, w.z); o.rotation.y = w.ry; w.p.pose(sp ? 'walk' : 'idle', dt, sp);
  }
  // berço dentro de casa
  const babe = fam.kids.find(k => ageOf(k) < 3), show = (fam.crib || babe) && H && H.room; if (show && (!crib || crib.b !== H)) { if (crib) crib.o.parent?.remove(crib.o); const o = model('berco'); const D = def(H); D.fh ? o.position.set(-1.05, .48 + D.fh, 1.3) : D.tier ? o.position.set(-3.35, .48, -1.12) : o.position.set(-.55, .48, -2.6); H.obj.add(o); crib = { b: H, o, n: o.getObjectByName('nene') }; } if (!show && crib) { crib.o.parent?.remove(crib.o); crib = null; } if (crib) { crib.o.visible = (H.room2 || H.room).visible; crib.n.visible = !!babe; crib.n.scale.y = 1 + Math.sin(performance.now() / 700) * .02; }
}
export const saveFam = () => JSON.parse(JSON.stringify(fam)); export const loadFam = o => { if (!o) return; const old = Object.keys(o.met || {}).filter(k => NEIGH[k]), J = o.met.jessica; /* namoro começado antes da Jéssica passa para ela */ if (old.length) { o.met.jessica = { pts: Math.max(J?.pts || 0, ...old.map(k => o.met[k].pts || 0)), day: 0, talk: 0, gifts: 0 }; for (const k of old) delete o.met[k]; } if (NEIGH[o.spouse]) o.spouse = 'jessica'; Object.assign(fam, o); };
// retratos: o mesmo personagem, já com cabelo e camisa certos
G.peopleThumbs = () => { const pic = (k, look) => { const p = G.makePerson(look); p.pose('idle', .5); G.shotPerson(k, p.obj); }; for (const k in PEOPLE) pic('p_' + k, PEOPLE[k].look); pic('filha', { hair: 'cabelo_marias', tint: '#4a2a18', hue: 45, kid: 1 }); pic('filho', { model: 'filho' }); pic('filho2', { hair: 'chapeu', hue: 120, boy: 1, kid: 1 }); };
