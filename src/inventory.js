// InventorySystem: recursos, capacidade de armazenamento e coleta.
import { G, emit, on } from './core.js';
export const ITEMS = {
  palha: { name: 'Palha', price: 2, thumb: 'palha' }, madeira: { name: 'Madeira', price: 5, thumb: 'toras' }, pedra: { name: 'Pedra', price: 6, thumb: 'pedraA' },
  semente: { name: 'Semente de milho', price: 0, thumb: 'sementes' }, milho: { name: 'Milho', price: 7, thumb: 'milho' }, ovo: { name: 'Ovo', price: 12, thumb: 'ovo' },
  sem_girassol: { name: 'Semente de girassol', price: 0, thumb: 'sem_girassol' }, sem_rosa: { name: 'Muda de rosa', price: 0, thumb: 'sem_rosa' }, girassol: { name: 'Girassol', price: 13, thumb: 'girassol' }, rosa: { name: 'Rosa', price: 21, thumb: 'rosa' },
  laranja: { name: 'Laranja', price: 9, thumb: 'laranja' }, manga: { name: 'Manga', price: 12, thumb: 'manga' }, goiaba: { name: 'Goiaba', price: 10, thumb: 'goiaba' },
  leite: { name: 'Leite', price: 16, thumb: 'leite' }, leite_cabra: { name: 'Leite de cabra', price: 19, thumb: 'leite_cabra' }, la: { name: 'Lã', price: 34, thumb: 'la' }, ovo_pato: { name: 'Ovo de pato', price: 17, thumb: 'ovo_pato' }, adubo: { name: 'Adubo', price: 14, thumb: 'adubo' }, queijo: { name: 'Queijo', price: 68, thumb: 'queijo' },
  cenoura: { name: 'Cenoura', price: 8, thumb: 'cenoura' }, tomate: { name: 'Tomate', price: 10, thumb: 'tomate' }, abobora: { name: 'Abóbora', price: 27, thumb: 'abobora' }, sem_cenoura: { name: 'Semente de cenoura', price: 0, thumb: 'sem_cenoura' }, sem_tomate: { name: 'Semente de tomate', price: 0, thumb: 'sem_tomate' }, sem_abobora: { name: 'Semente de abóbora', price: 0, thumb: 'sem_abobora' },
  carne: { name: 'Carne', price: 26, thumb: 'carne' }, frango: { name: 'Frango', price: 18, thumb: 'frango' }, linguica: { name: 'Linguiça', price: 22, thumb: 'linguica' }, farinha: { name: 'Farinha', price: 0, thumb: 'farinha' }, acucar: { name: 'Açúcar', price: 0, thumb: 'acucar' }, arroz: { name: 'Arroz', price: 6, thumb: 'arroz' }, feijao: { name: 'Feijão', price: 7, thumb: 'feijao' },
  salada: { name: 'Salada', price: 0, thumb: 'salada' }, sopa: { name: 'Sopa de abóbora', price: 0, thumb: 'sopa' }, suco: { name: 'Suco de laranja', price: 0, thumb: 'suco' }, vitamina: { name: 'Vitamina de manga', price: 0, thumb: 'vitamina' }, salada_frutas: { name: 'Salada de frutas', price: 0, thumb: 'salada_frutas' }, goiabada: { name: 'Goiabada', price: 68, thumb: 'goiabada' }, doce_leite: { name: 'Doce de leite', price: 86, thumb: 'doce_leite' }, prato_feito: { name: 'Prato feito', price: 0, thumb: 'prato_feito' }, frango_assado: { name: 'Frango assado', price: 0, thumb: 'frango_assado' }, churrasco: { name: 'Churrasco', price: 0, thumb: 'churrasco' }, galinhada: { name: 'Galinhada', price: 0, thumb: 'galinhada' }, feijoada: { name: 'Feijoada', price: 0, thumb: 'feijoada' }, hamburguer: { name: 'Hambúrguer', price: 0, thumb: 'hamburguer' }, pizza: { name: 'Pizza', price: 145, thumb: 'pizza' },
  bife: { name: 'Bife acebolado', price: 48, thumb: 'bife' }, linguica_frita: { name: 'Linguiça frita', price: 42, thumb: 'linguica_frita' }, ovo_cozido: { name: 'Ovos cozidos', price: 0, thumb: 'ovo_cozido' }, coalhada: { name: 'Coalhada', price: 0, thumb: 'coalhada' }, semente_torrada: { name: 'Sementes de girassol torradas', price: 0, thumb: 'semente_torrada' },
  cafe_grao: { name: 'Café em grão', price: 12, thumb: 'cafe_grao' }, cana: { name: 'Cana', price: 7, thumb: 'cana' }, sem_feijao: { name: 'Semente de feijão', price: 0, thumb: 'sem_feijao' }, sem_arroz: { name: 'Semente de arroz', price: 0, thumb: 'sem_arroz' }, sem_cafe: { name: 'Muda de café', price: 0, thumb: 'sem_cafe' }, sem_cana: { name: 'Muda de cana', price: 0, thumb: 'sem_cana' },
  trigo: { name: 'Trigo', price: 8, thumb: 'trigo' }, sem_trigo: { name: 'Semente de trigo', price: 0, thumb: 'sem_trigo' },
  aveia: { name: 'Aveia', price: 5, thumb: 'aveia' }, alfafa: { name: 'Alfafa', price: 4, thumb: 'alfafa' }, couve: { name: 'Couve', price: 6, thumb: 'couve' }, sem_aveia: { name: 'Semente de aveia', price: 0, thumb: 'sem_aveia' }, sem_alfafa: { name: 'Semente de alfafa', price: 0, thumb: 'sem_alfafa' }, sem_couve: { name: 'Semente de couve', price: 0, thumb: 'sem_couve' }, racao_ovinos: { name: 'Ração de cabras e ovelhas', price: 3, thumb: 'racao_ovinos' },
  racao_aves: { name: 'Ração de aves', price: 4, thumb: 'racao_aves' }, racao_gado: { name: 'Ração de gado', price: 3, thumb: 'racao_gado' }, racao_cavalo: { name: 'Ração de cavalo', price: 3, thumb: 'racao_cavalo' }, racao_suina: { name: 'Ração suína', price: 4, thumb: 'racao_suina' }, racao_coelho: { name: 'Ração de coelho', price: 3, thumb: 'racao_coelho' }, racao_cao: { name: 'Ração de cachorro', price: 5, thumb: 'racao_cao' }, racao_gato: { name: 'Ração de gato', price: 5, thumb: 'racao_gato' }, suplemento: { name: 'Suplemento', price: 12, thumb: 'suplemento' }, remedio: { name: 'Remédio veterinário', price: 20, thumb: 'remedio' },
  tilapia: { name: 'Tilápia', price: 24, thumb: 'tilapia' }, traira: { name: 'Traíra', price: 42, thumb: 'traira' }, dourado: { name: 'Dourado', price: 130, thumb: 'dourado' }, peixe_frito: { name: 'Peixe frito', price: 60, thumb: 'peixe_frito' },
  po_cafe: { name: 'Pó de café', price: 0, thumb: 'po_cafe' }, pao: { name: 'Pão', price: 0, thumb: 'pao' }, cafe: { name: 'Café', price: 0, thumb: 'cafe' }, milho_cozido: { name: 'Milho cozido', price: 0, thumb: 'milho_cozido' }, omelete: { name: 'Omelete', price: 0, thumb: 'omelete' }, pamonha: { name: 'Pamonha', price: 44, thumb: 'pamonha' }, bolo: { name: 'Bolo de fubá', price: 72, thumb: 'bolo' },
};
export const inv = Object.fromEntries(Object.keys(ITEMS).map(k => [k, 0]));
/* Dois estoques separados: o do sítio (inv) e a geladeira de casa (fri), só com a comida do fazendeiro.
   Ingredientes de mercado e pratos prontos moram sempre na geladeira: inv[k] deles aponta para lá.
   Colheita, ovos, leite e carne dos animais ficam na despensa da fazenda; você escolhe o que levar para casa. */
const HOME = new Set(['peixe_frito', 'bife', 'linguica_frita', 'ovo_cozido', 'coalhada', 'semente_torrada', 'farinha', 'acucar', 'po_cafe', 'pao', 'cafe', 'queijo', 'milho_cozido', 'omelete', 'pamonha', 'bolo', 'salada', 'sopa', 'suco', 'vitamina', 'salada_frutas', 'goiabada', 'doce_leite', 'prato_feito', 'frango_assado', 'churrasco', 'galinhada', 'feijoada', 'hamburguer', 'pizza']);
export const RAW = ['tilapia', 'traira', 'dourado', 'arroz', 'feijao', 'cafe_grao', 'cana', 'carne', 'frango', 'linguica', 'ovo', 'ovo_pato', 'leite', 'leite_cabra', 'girassol', 'milho', 'trigo', 'laranja', 'manga', 'goiaba', 'cenoura', 'tomate', 'abobora', 'couve']; export const isHome = k => HOME.has(k);
export const fri = Object.fromEntries([...HOME, ...RAW].map(k => [k, 0]));
for (const k of HOME) Object.defineProperty(inv, k, { enumerable: true, get: () => fri[k], set: v => { fri[k] = v; } });
export const BARN_CAP = 900;
/* As sementes ficam no saco, fora do estoque; o saco e o regador têm versões maiores no mercado */
export const SEEDS = new Set(['semente', 'sem_girassol', 'sem_rosa', 'sem_cenoura', 'sem_tomate', 'sem_abobora', 'sem_trigo', 'sem_feijao', 'sem_arroz', 'sem_cafe', 'sem_cana', 'sem_aveia', 'sem_alfafa', 'sem_couve']), BAGS = [120, 240, 420, 700], CANS = [40, 80, 140, 220];
export const seedTotal = () => { let n = 0; for (const k of SEEDS) n += inv[k]; return n; }, seedCap = () => BAGS[G.gear?.saco || 0], waterCap = () => CANS[G.gear?.agua || 0];
/* Armazéns de um produto só: o que cabe neles não ocupa o estoque geral */
export const STORES = { silo_milho: { items: ['milho'], cap: 1500, txt: 'milho' }, silo_trigo: { items: ['trigo'], cap: 1500, txt: 'trigo' }, paiol: { items: ['palha'], cap: 1500, txt: 'palha' }, deposito: { items: ['laranja', 'manga', 'goiaba', 'cenoura', 'tomate', 'abobora', 'girassol', 'rosa', 'arroz', 'feijao', 'cafe_grao', 'cana', 'aveia', 'alfafa', 'couve'], cap: 1500, txt: 'frutas, legumes, grãos e flores' } };
const ST = Object.entries(STORES), sum = L => L.reduce((a, k) => a + inv[k], 0);
export const storeCap = t => STORES[t].cap * (G.count?.(t) || 0), storeUse = t => Math.min(storeCap(t), sum(STORES[t].items));
export const total = () => { let n = 0; for (const k in inv) if (!HOME.has(k) && !SEEDS.has(k)) n += inv[k]; for (const [t] of ST) n -= storeUse(t); return n; };
export const capacity = () => 500 + BARN_CAP * (G.count?.('celeiro') || 0) + (G.extraCap?.() || 0);
export const fridgeTotal = () => Object.values(fri).reduce((a, b) => a + b, 0), fridgeCap = () => [80, 120, 170, 250][G.homeTier?.() || 0];
/** espaço livre no estoque a que o item pertence */
export const room = k => Math.max(0, SEEDS.has(k) ? seedCap() - seedTotal() : HOME.has(k) ? fridgeCap() - fridgeTotal() : capacity() - total() + ST.reduce((a, [t, o]) => a + (o.items.includes(k) ? storeCap(t) - storeUse(t) : 0), 0));
/* parte da colheita que vai direto para casa: deixa de ser vendida, e o jogo soma quanto isso custou */
const SHARE_MAX = 20; let frac = {}; G.share = 0; G.kept = { day: 0, n: 0, v: 0 };
export function keep(k, n) { if (G.kept.day !== G.day) G.kept = { day: G.day, n: 0, v: 0 }; G.kept.n += n; G.kept.v += Math.round(n * ITEMS[k].price * (G.eco?.k[k] ?? 1)); }
function share(k, n) { if (!G.share || !RAW.includes(k)) return 0; frac[k] = (frac[k] || 0) + n * G.share / 100; const q = Math.max(0, Math.min(Math.floor(frac[k]), n, SHARE_MAX - fri[k], fridgeCap() * .9 - fridgeTotal() | 0)); frac[k] = frac[k] % 1; if (q) { fri[k] += q; keep(k, q); } return q; }
export function give(k, n, at) {
  const h = share(k, n); if (h) { n -= h; emit('kept', { k, n: h, at }); if (!n) { emit('inv'); return h; } }
  const v = Math.min(n, room(k)); if (v < n) emit('full', k); if (v <= 0) return h; inv[k] += v; emit('item', { k, n: v, at }); emit('inv'); return v + h;
}
/** o que pôr no cocho das galinhas: a ração rende o dobro do milho */
export const henFeed = () => inv.racao_aves > 0 ? ['racao_aves', 28] : inv.milho > 0 ? ['milho', 14] : inv.trigo > 0 ? ['trigo', 12] : inv.couve > 0 ? ['couve', 10] : null;
export function take(k, n) { if (inv[k] < n) return false; inv[k] -= n; emit('inv'); return true; }
/** comida e ingredientes contam os dois lugares; gasta primeiro o da geladeira */
export const foodQty = k => HOME.has(k) ? fri[k] : inv[k] + (fri[k] || 0);
export function takeFood(k, n) { if (foodQty(k) < n) return false; if (HOME.has(k)) return take(k, n); const f = Math.min(n, fri[k] || 0); if (f) fri[k] -= f; inv[k] -= n - f; emit('inv'); return true; }
export function toFridge(k, n) { n = Math.min(n, inv[k], fridgeCap() - fridgeTotal()); if (n <= 0) return emit('full', 'pao'); inv[k] -= n; fri[k] += n; keep(k, n); emit('inv'); emit('save'); }
export function toFarm(k, n) { n = Math.min(n, fri[k], room(k)); if (n <= 0) return emit('full', k); fri[k] -= n; inv[k] += n; keep(k, -n); emit('inv'); emit('save'); }

const PL = { aveia: 'feixes de aveia', alfafa: 'fardos de alfafa', couve: 'couves', arroz: 'pacotes de arroz', feijao: 'pacotes de feijão', cafe_grao: 'sacas de café', cana: 'canas', carne: 'carnes', bife: 'bifes', leite_cabra: 'leites de cabra', leite: 'leites', ovo: 'ovos', laranja: 'laranjas', manga: 'mangas', goiaba: 'goiabas', cenoura: 'cenouras', tomate: 'tomates', abobora: 'abóboras', queijo: 'queijos', pizza: 'pizzas', girassol: 'girassóis', rosa: 'rosas', pamonha: 'pamonhas', ovo_pato: 'ovos de pato', milho: 'espigas de milho', trigo: 'feixes de trigo', pao: 'pães', suco: 'sucos', cafe: 'cafés', bolo: 'bolos de fubá', frango: 'frangos', linguica: 'linguiças', goiabada: 'goiabadas', semente: 'sementes de milho', sem_rosa: 'mudas de rosa', sem_tomate: 'sementes de tomate' };
/** quantidade por extenso: "6 ovos", "3 de leite" */
export const qtd = (k, n) => n > 1 && PL[k] ? `${n} ${PL[k]}` : n === 1 && PL[k] ? `1 ${ITEMS[k].name.toLowerCase()}` : `${n} de ${ITEMS[k].name.toLowerCase()}`;
