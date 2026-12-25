// InventorySystem: recursos, capacidade de armazenamento e coleta.
import { G, emit, on } from './core.js';
export const ITEMS = {
  palha: { name: 'Palha', price: 2, thumb: 'palha' }, madeira: { name: 'Madeira', price: 5, thumb: 'toras' }, pedra: { name: 'Pedra', price: 6, thumb: 'pedraA' },
  semente: { name: 'Semente de milho', price: 0, thumb: 'sementes' }, milho: { name: 'Milho', price: 7, thumb: 'milho' }, ovo: { name: 'Ovo', price: 12, thumb: 'ovo' },
  sem_girassol: { name: 'Semente de girassol', price: 0, thumb: 'sem_girassol' }, sem_rosa: { name: 'Muda de rosa', price: 0, thumb: 'sem_rosa' }, girassol: { name: 'Girassol', price: 13, thumb: 'girassol' }, rosa: { name: 'Rosa', price: 21, thumb: 'rosa' },
  laranja: { name: 'Laranja', price: 9, thumb: 'laranja' }, manga: { name: 'Manga', price: 12, thumb: 'manga' }, goiaba: { name: 'Goiaba', price: 10, thumb: 'goiaba' },
  leite: { name: 'Leite', price: 16, thumb: 'leite' }, leite_cabra: { name: 'Leite de cabra', price: 19, thumb: 'leite_cabra' }, la: { name: 'Lã', price: 34, thumb: 'la' }, ovo_pato: { name: 'Ovo de pato', price: 17, thumb: 'ovo_pato' }, adubo: { name: 'Adubo', price: 14, thumb: 'adubo' }, queijo: { name: 'Queijo', price: 68, thumb: 'queijo' },
  cenoura: { name: 'Cenoura', price: 8, thumb: 'cenoura' }, tomate: { name: 'Tomate', price: 10, thumb: 'tomate' }, abobora: { name: 'Abóbora', price: 27, thumb: 'abobora' }, sem_cenoura: { name: 'Semente de cenoura', price: 0, thumb: 'sem_cenoura' }, sem_tomate: { name: 'Semente de tomate', price: 0, thumb: 'sem_tomate' }, sem_abobora: { name: 'Semente de abóbora', price: 0, thumb: 'sem_abobora' },
  carne: { name: 'Carne', price: 26, thumb: 'carne' }, frango: { name: 'Frango', price: 18, thumb: 'frango' }, linguica: { name: 'Linguiça', price: 22, thumb: 'linguica' }, farinha: { name: 'Farinha', price: 0, thumb: 'farinha' }, acucar: { name: 'Açúcar', price: 0, thumb: 'acucar' }, arroz: { name: 'Arroz', price: 0, thumb: 'arroz' }, feijao: { name: 'Feijão', price: 0, thumb: 'feijao' },
  salada: { name: 'Salada', price: 0, thumb: 'salada' }, sopa: { name: 'Sopa de abóbora', price: 0, thumb: 'sopa' }, suco: { name: 'Suco de laranja', price: 0, thumb: 'suco' }, vitamina: { name: 'Vitamina de manga', price: 0, thumb: 'vitamina' }, salada_frutas: { name: 'Salada de frutas', price: 0, thumb: 'salada_frutas' }, goiabada: { name: 'Goiabada', price: 68, thumb: 'goiabada' }, doce_leite: { name: 'Doce de leite', price: 86, thumb: 'doce_leite' }, prato_feito: { name: 'Prato feito', price: 0, thumb: 'prato_feito' }, frango_assado: { name: 'Frango assado', price: 0, thumb: 'frango_assado' }, churrasco: { name: 'Churrasco', price: 0, thumb: 'churrasco' }, galinhada: { name: 'Galinhada', price: 0, thumb: 'galinhada' }, feijoada: { name: 'Feijoada', price: 0, thumb: 'feijoada' }, hamburguer: { name: 'Hambúrguer', price: 0, thumb: 'hamburguer' }, pizza: { name: 'Pizza', price: 145, thumb: 'pizza' },
  po_cafe: { name: 'Pó de café', price: 0, thumb: 'po_cafe' }, pao: { name: 'Pão', price: 0, thumb: 'pao' }, cafe: { name: 'Café', price: 0, thumb: 'cafe' }, milho_cozido: { name: 'Milho cozido', price: 0, thumb: 'milho_cozido' }, omelete: { name: 'Omelete', price: 0, thumb: 'omelete' }, pamonha: { name: 'Pamonha', price: 44, thumb: 'pamonha' }, bolo: { name: 'Bolo de fubá', price: 72, thumb: 'bolo' },
};
export const inv = Object.fromEntries(Object.keys(ITEMS).map(k => [k, 0]));
/* Dois estoques separados: o do sítio (inv) e a geladeira de casa (fri), só com a comida do fazendeiro.
   Carnes, ingredientes de mercado e pratos prontos moram sempre na geladeira: inv[k] deles aponta para lá.
   O que se colhe (milho, ovo, leite, frutas, legumes) fica no sítio e pode ser guardado na geladeira. */
const HOME = new Set(['carne', 'frango', 'linguica', 'farinha', 'acucar', 'arroz', 'feijao', 'po_cafe', 'pao', 'cafe', 'queijo', 'milho_cozido', 'omelete', 'pamonha', 'bolo', 'salada', 'sopa', 'suco', 'vitamina', 'salada_frutas', 'goiabada', 'doce_leite', 'prato_feito', 'frango_assado', 'churrasco', 'galinhada', 'feijoada', 'hamburguer', 'pizza']);
export const RAW = ['ovo', 'leite', 'milho', 'laranja', 'manga', 'goiaba', 'cenoura', 'tomate', 'abobora']; export const isHome = k => HOME.has(k);
export const fri = Object.fromEntries([...HOME, ...RAW].map(k => [k, 0]));
for (const k of HOME) Object.defineProperty(inv, k, { enumerable: true, get: () => fri[k], set: v => { fri[k] = v; } });
export const BARN_CAP = 900;
/* As sementes ficam no saco, fora do estoque; o saco e o regador têm versões maiores no mercado */
export const SEEDS = new Set(['semente', 'sem_girassol', 'sem_rosa', 'sem_cenoura', 'sem_tomate', 'sem_abobora']), BAGS = [120, 240, 420, 700], CANS = [40, 80, 140, 220];
export const seedTotal = () => { let n = 0; for (const k of SEEDS) n += inv[k]; return n; }, seedCap = () => BAGS[G.gear?.saco || 0], waterCap = () => CANS[G.gear?.agua || 0];
export const total = () => { let n = 0; for (const k in inv) if (!HOME.has(k) && !SEEDS.has(k)) n += inv[k]; return n; };
export const capacity = () => 500 + BARN_CAP * (G.count?.('celeiro') || 0) + (G.extraCap?.() || 0);
export const fridgeTotal = () => Object.values(fri).reduce((a, b) => a + b, 0), fridgeCap = () => [80, 120, 170, 250][G.homeTier?.() || 0];
/** espaço livre no estoque a que o item pertence */
export const room = k => Math.max(0, SEEDS.has(k) ? seedCap() - seedTotal() : HOME.has(k) ? fridgeCap() - fridgeTotal() : capacity() - total());
export function give(k, n, at) {
  const v = Math.min(n, room(k)); if (v < n) emit('full', k); if (v <= 0) return 0; inv[k] += v; emit('item', { k, n: v, at }); emit('inv'); return v;
}
export function take(k, n) { if (inv[k] < n) return false; inv[k] -= n; emit('inv'); return true; }
/** comida e ingredientes contam os dois lugares; gasta primeiro o da geladeira */
export const foodQty = k => HOME.has(k) ? fri[k] : inv[k] + (fri[k] || 0);
export function takeFood(k, n) { if (foodQty(k) < n) return false; if (HOME.has(k)) return take(k, n); const f = Math.min(n, fri[k] || 0); if (f) fri[k] -= f; inv[k] -= n - f; emit('inv'); return true; }
export function toFridge(k, n) { n = Math.min(n, inv[k], fridgeCap() - fridgeTotal()); if (n <= 0) return emit('full', 'pao'); inv[k] -= n; fri[k] += n; emit('inv'); emit('save'); }
export function toFarm(k, n) { n = Math.min(n, fri[k], capacity() - total()); if (n <= 0) return emit('full', k); fri[k] -= n; inv[k] += n; emit('inv'); emit('save'); }

const PL = { ovo: 'ovos', laranja: 'laranjas', manga: 'mangas', goiaba: 'goiabas', cenoura: 'cenouras', tomate: 'tomates', abobora: 'abóboras', queijo: 'queijos', pizza: 'pizzas', girassol: 'girassóis', rosa: 'rosas', pamonha: 'pamonhas', ovo_pato: 'ovos de pato', milho: 'espigas de milho', pao: 'pães', suco: 'sucos', cafe: 'cafés', bolo: 'bolos de fubá', frango: 'frangos', linguica: 'linguiças', goiabada: 'goiabadas', semente: 'sementes de milho', sem_rosa: 'mudas de rosa', sem_tomate: 'sementes de tomate' };
/** quantidade por extenso: "6 ovos", "3 de leite" */
export const qtd = (k, n) => n > 1 && PL[k] ? `${n} ${PL[k]}` : n === 1 && PL[k] ? `1 ${ITEMS[k].name.toLowerCase()}` : `${n} de ${ITEMS[k].name.toLowerCase()}`;
