// SupplySystem: compra de emergência, entregue na hora e bem mais cara que no mercado.
// Vale para o material que falta na obra, ração e sementes; os funcionários pedem a sua autorização.
import { G, emit, on, money } from './core.js';
import { inv, give, ITEMS, room, henFeed } from './inventory.js';
import { list, def } from './construction.js';
import { foodOf } from './livestock.js';
import { eco } from './economy.js';
import { CROPS } from './farming.js';
import { sfx } from './audio.js';

export const EXPRESS = { madeira: 18, pedra: 21, milho: 24, palha: 5 }, PER_FEED = 1.7;
/** cada compra rápida encarece as próximas em 15%; a cada dia o preço recua um pouco */
G.rush = 0; export const rushK = () => 1 + .15 * Math.min(20, G.rush || 0), ex = k => Math.ceil(EXPRESS[k] * rushK()), rushUp = () => { G.rush = Math.min(20, (G.rush || 0) + 1); }, rushText = () => G.rush ? `Compra rápida está ${Math.round((rushK() - 1) * 100)}% mais cara. Cada uso sobe 15%, e cada dia que passa baixa um pouco.` : 'Cada compra rápida deixa as próximas 15% mais caras.';
on('midnight', () => { G.rush = Math.max(0, (G.rush || 0) - 2); });
const up5 = v => Math.ceil(v / 5) * 5;
/* ---- ração ---- */
const herd = b => b.data.birds || b.data.an || []; export const hasFeed = b => b.data.birds ? !!henFeed() : !!foodOf(b);
export const feedCost = b => up5((100 - (b.data.feed || 0)) * PER_FEED * rushK());
/** abrigos com o cocho baixo e sem nada no estoque para pôr nele */
export const starving = (lim = 40) => list.filter(b => b.done && herd(b).length && !b.data.paid && (b.data.feed || 0) < lim && !hasFeed(b));
export function buyFeed(b) { if (!eco.spend(feedCost(b))) return false; rushUp(); b.data.feed = 100; b.data.paid = 0; sfx('sow'); emit('feed'); emit('toast', { t: 'Ração entregue: cocho cheio' }); emit('save'); return true; }
/* ---- materiais que faltam ---- */
export const lackCost = L => (L.madeira || 0) * ex('madeira') + (L.pedra || 0) * ex('pedra');
/** abre a oferta de compra do que falta; `then` conclui a entrega */
G.offerLack = (title, need, rs, then) => { const L = { madeira: Math.max(0, need.madeira - inv.madeira), pedra: Math.max(0, need.pedra - inv.pedra) }; if (!L.madeira && !L.pedra) return false; sfx('tick'); G.lack = { title, L, rs: rs || 0, then }; emit('open', 'falta'); return true; };
export function buyLack() { const q = G.lack, c = lackCost(q.L); if (eco.money < c + q.rs) return eco.spend(c + q.rs); if (!eco.spend(c)) return false; rushUp(); for (const k in q.L) inv[k] += q.L[k]; emit('inv'); G.lack = null; q.then(); emit('save'); return true; }
export function buyExpress(k, n) { if (room(k) < n) return emit('full', k); if (eco.spend(n * ex(k))) { rushUp(); give(k, n); emit('save'); } }
/* ---- pedidos dos funcionários: um cartão pequeno com sim ou não ---- */
export let ask = null; const quiet = {}; let left = 0;
function put(o) { if (ask || (quiet[o.key] || 0) > G.time || G.mode !== 'play' || G.eating) return; ask = o; left = o.left || 40; sfx('bell', .5); emit('ask', o); }
/** conserto pedido por um funcionário */
export function askFix(w, key, text, cost, yes, off) { put({ key: 'fix' + key, left: 150, who: w.name, text, cost, yes, off }); }
/** o vendedor chegou ao mercado e pergunta quanto vender */
export function askSale(w, all, sum, F) { put({ key: 'sale' + w.id, who: w.name, left: 1e9, text: `Cheguei ao mercado, como você mandou. Quer vender tudo (${all} itens) ou escolher quanto?`, btns: [[`Tudo: ${money(sum)}`, F.all], ['Escolher quanto', F.pick], ['Não vender', F.no]], off: () => !F.here() }); }
on('asklock', o => { ask = null; delete quiet.lock; put({ key: 'lock', who: o.w.name, left: 60, text: 'Você desfez a terra arada. Paro de arar aqui? Vale para mim e para toda a equipe.', btns: [['Não arar mais aqui', o.keep], ['Pode arar de novo', o.free]] }); });
/** perguntas da viagem à cidade; devolve se a pergunta coube na tela */
export function askTrip(o) { if (ask) return false; delete quiet[o.key]; put({ left: 45, ...o }); return ask?.key === o.key; }
export function choose(i) { const o = ask; if (!o) return; ask = null; emit('ask', null); o.btns[i][1](); }
export function reply(yes) { const o = ask; if (!o) return; if (yes && eco.money < o.cost) return eco.spend(o.cost); ask = null; quiet[o.key] = G.time + (yes ? 20 : 150); emit('ask', null); if (yes) o.yes(); }
export function updateSupply(dt) { if (ask && G.mode === 'play') { if (ask.off?.()) { ask = null; emit('ask', null); } else if ((left -= dt) < 0) reply(false); } }
const names = L => { const n = [...new Set(L.map(b => def(b).name.toLowerCase()))]; return n.length > 1 ? n.slice(0, -1).join(', ') + ' e ' + n[n.length - 1] : n[0]; };
/** o tratador não achou comida: compra sozinho, se combinado, ou pergunta. A ração paga ele mesmo leva até o cocho */
export function askFeed(w, auto) {
  const L = starving(); if (!L.length) return; const cost = L.reduce((a, b) => a + feedCost(b), 0), go = () => { let s = 0; for (const b of L) if (list.includes(b) && !b.data.paid) { const c = feedCost(b); if (eco.money < c) continue; eco.money -= c; s += c; b.data.paid = 1; } if (s) { rushUp(); emit('money', -s); sfx('coin'); emit('work', { who: w.name, text: `comprou ração por ${money(s)}` }); emit('save'); } };
  if (auto) { if (eco.money >= cost && !((quiet.auto || 0) > G.time)) { quiet.auto = G.time + 10; go(); } return; }
  put({ key: 'feed', who: w.name, text: `Acabou a ração: ${names(L)}. Quer que eu compre para alimentar os animais?`, cost, yes: go, off: () => !starving().length });
}
export const seedCost = (k, n) => Math.ceil(n * CROPS[k].seed * 2 * rushK()); export function buySeeds(k, n) { const C = CROPS[k]; n = Math.min(n, room(C.item)); if (n < 1) return emit('full', C.item); if (eco.spend(seedCost(k, n))) { rushUp(); give(C.item, n); emit('save'); } }
export function askSeeds(w) { const C = CROPS[w.crop], n = Math.min(30, Math.max(1, room(C.item))), cost = Math.ceil(n * C.seed * 2 * rushK()); if (w.auto && eco.money >= cost && room(C.item) >= n) { if ((quiet['as' + w.crop] || 0) > G.time) return; quiet['as' + w.crop] = G.time + 8; if (eco.spend(cost)) { rushUp(); give(C.item, n, [w.x, w.z]); emit('work', { who: w.name, text: `comprou ${n} sementes de ${C.name.toLowerCase()}` }); emit('save'); } return; } put({ key: 'seed' + w.crop, who: w.name, text: `Acabaram as sementes de ${C.name.toLowerCase()}. Compro ${n} para continuar plantando?`, cost, yes: () => { if (room(C.item) < n) return emit('full', C.item); if (eco.spend(cost)) { rushUp(); give(C.item, n, [w.x, w.z]); emit('save'); } }, off: () => inv[C.item] > 0 }); }
