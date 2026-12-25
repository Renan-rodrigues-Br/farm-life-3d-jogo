// ReputationSystem: como a vila vê você. Atender quem chama no portão melhora; deixar esperando piora. Muda os preços e o movimento da vila.
import { G, emit, on, clamp } from './core.js';
import { sfx } from './audio.js';
export const rep = { v: 50, day: 0, lost: 0 }; const MAXLOSS = 12;
export const TITLES = [[0, 'Malvisto na vila'], [20, 'Vizinho ausente'], [40, 'Conhecido'], [60, 'Bom vizinho'], [80, 'Querido da vila']]; export const title = () => TITLES.filter(([a]) => rep.v >= a).pop()[1];
/** preço na vila: de 20% a menos até 15% a mais; a cidade não é afetada */
export const repK = () => rep.v < 50 ? .8 + rep.v / 50 * .2 : 1 + (rep.v - 50) / 50 * .15; G.repK = repK; export const repPct = () => Math.round((repK() - 1) * 100);
/** de quanto em quanto tempo aparece gente: mais fama, mais visita */
export const flow = () => 1.4 - rep.v / 100 * .8; G.repFlow = flow;
export function addRep(v, why) {
  if (rep.day !== G.day) { rep.day = G.day; rep.lost = 0; } if (v < 0) { v = -Math.min(-v, MAXLOSS - rep.lost); if (!v) return; rep.lost -= v; } const a = title(), o = rep.v; rep.v = clamp(rep.v + v, 0, 100); const b = title(); if (rep.v === o) return; emit('rep', rep.v - o);
  if (why || a !== b) emit('toast', { t: `${why || ''}${why ? ' ' : ''}Reputação ${v > 0 ? 'subiu' : 'caiu'} para ${Math.round(rep.v)}${a !== b ? `: ${b}` : ''}.`, kind: v < 0 ? 'warn' : undefined }); if (a !== b) sfx(v > 0 ? 'fanfare' : 'error'); emit('save');
}
export const saveRep = () => ({ ...rep }), loadRep = o => { if (o) Object.assign(rep, o); };
