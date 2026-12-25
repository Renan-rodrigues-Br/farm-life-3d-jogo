// DietSystem: o que cada bicho come, qual é a comida preferida e o petisco dado na mão.
import { G } from './core.js';
import { inv, ITEMS } from './inventory.js';
/* fav: preferida (produz 15% mais e melhora o humor); treat: petisco na mão; eat: ordem em que a equipe usa */
export const DIETS = {
  galinha: { fav: 'milho', treat: 'couve', eat: ['racao_aves', 'milho', 'trigo', 'couve'] },
  pato: { fav: 'couve', treat: 'couve', eat: ['racao_aves', 'milho', 'couve', 'trigo'] },
  coelho: { fav: 'alfafa', treat: 'cenoura', eat: ['racao_coelho', 'alfafa', 'couve'] },
  porco: { fav: 'abobora', treat: 'abobora', eat: ['racao_suina', 'milho', 'abobora', 'cenoura'] },
  cabra: { fav: 'alfafa', treat: 'couve', eat: ['racao_ovinos', 'palha', 'alfafa'] },
  ovelha: { fav: 'aveia', treat: 'aveia', eat: ['racao_ovinos', 'palha', 'aveia'] },
  vaca: { fav: 'cana', treat: 'cana', eat: ['racao_gado', 'palha', 'alfafa', 'cana'] },
  cavalo: { fav: 'aveia', treat: 'cenoura', eat: ['racao_cavalo', 'palha', 'aveia', 'alfafa'] },
  burro: { fav: 'palha', treat: 'cenoura', eat: ['palha', 'racao_cavalo', 'aveia'] },
};
export const RATION = { palha: 3, milho: 8, trigo: 9, couve: 8, cenoura: 9, abobora: 14, cana: 9, alfafa: 9, aveia: 10, racao_aves: 16, racao_coelho: 16, racao_suina: 16, racao_ovinos: 15, racao_gado: 14, racao_cavalo: 14 };
export const food = k => k === 'palha' ? 'Feno' : ITEMS[k].name; export const lover = (k, L) => L.filter(s => DIETS[s].fav === k);
/** comidas aceitas num abrigo: só as de quem mora nele */
export const dietFor = L => [...new Set(L.flatMap(s => DIETS[s].eat))];
export const dietText = s => { const D = DIETS[s]; return `Prefere ${food(D.fav).toLowerCase()}. Também come ${D.eat.filter(k => k !== D.fav).map(k => food(k).toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' e $1')}${D.treat !== D.fav ? `. Petisco: ${food(D.treat).toLowerCase()}` : ''}`; };
export const treatOf = s => inv[DIETS[s].treat] > 0 ? DIETS[s].treat : null;
/** enquanto houver da comida preferida no cocho */
export const happyFood = (d, s) => d.fav > 4 && d.favK === DIETS[s].fav; export const putIn = (d, k, v) => { const o = d.feed || 0; d.feed = Math.min(100, o + v); if (d.favK !== k) { d.favK = k; d.fav = 0; } d.fav = Math.min(d.feed, (d.fav || 0) + (d.feed - o)); };
