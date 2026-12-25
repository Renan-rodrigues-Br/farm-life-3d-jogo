// SeasonSystem: quatro estações de 5 dias. Mudam a chance de chuva, a cor do campo e o ritmo da roça.
import * as THREE from 'three';
import { G, emit, on } from './core.js';
export const LEN = 5; const c = (r, g, b) => new THREE.Color(r, g, b);
/* t = chance de cada tempo quando o sol acaba: chuva, nublado, neblina; col = tom do capim, leaf = tom das copas */
export const SEASONS = [
  { name: 'Primavera', icon: '🌸', t: [.24, .4, .08], col: c(1, 1, 1), leaf: c(1.04, 1.04, 1), grow: 1.1, say: 'Chuvas leves e a roça cresce 10% mais rápido.' },
  { name: 'Verão', icon: '☀️', t: [.38, .3, 0], col: c(.86, 1.04, .82), leaf: c(.86, 1, .8), grow: 1.05, say: 'Dias quentes, com pancadas rápidas de chuva.' },
  { name: 'Outono', icon: '🍂', t: [.12, .45, .12], col: c(1.75, 1.02, .5), leaf: c(2.3, .86, .3), grow: 1, say: 'Chove pouco e as árvores ficam douradas.' },
  { name: 'Inverno', icon: '❄️', t: [.05, .35, .35], col: c(1.95, 1.2, .95), leaf: c(1.5, 1.04, .8), grow: .88, say: 'Tempo seco e neblina de manhã. Regue mais: a roça cresce um pouco mais devagar.' }];
export const index = () => Math.floor((G.day - 1) / LEN) % 4, season = () => SEASONS[index()], daysLeft = () => LEN - (G.day - 1) % LEN;
export const blade = { value: c(1, 1, 1) }, grass = { value: c(1, 1, 1) }, leaf = { value: c(1, 1, 1) }; let last = -1, first = true, dry = 0;
/** próximo tempo e quanto dura, em segundos. Depois de chover, o céu abre por um bom tempo */
export function nextWeather(kind) { if (kind !== 'sol') return ['sol', 380 + Math.random() * 320]; const [a, b, f] = season().t, r = Math.random(); if (G.time - dry < 700 && r < a) return ['nublado', 70 + Math.random() * 60]; if (r < a) { dry = G.time; return ['chuva', 45 + Math.random() * 40]; } if (r < a + b) return ['nublado', 80 + Math.random() * 80]; if (r < a + b + f) return ['neblina', 60 + Math.random() * 50]; return ['sol', 200 + Math.random() * 200]; }
export function updateSeason(dt) { const i = index(), S = SEASONS[i], k = first ? 1 : Math.min(1, dt * .15); grass.value.lerp(S.col, k); blade.value.set('#fff').lerp(grass.value, .55); leaf.value.lerp(S.leaf, k); if (i !== last) { if (!first) emit('season', S); last = i; } first = false; }
G.growK = () => season().grow;
