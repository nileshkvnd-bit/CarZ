// What a rider can choose, and the short text that carries it to friends: who.gear.jacket.helmet.skin.car.paint
import { CARS, DEFAULT_CAR } from './car-specs.js?v=car3';
export const WHO = [['m', 'Man'], ['f', 'Woman']], GEAR = [['road', 'Road'], ['trail', 'Trail'], ['town', 'Town']];
export const JACKET = { slate: ['#59626a', '#c23a16'], sand: ['#b39a6c', '#22372c'], leaf: ['#3f5f3a', '#e0a21a'], sea: ['#1f5a78', '#ece3cf'], plum: ['#6b2c4c', '#e6b9a0'], coal: ['#26282b', '#e0a21a'] };
export const HELMET = { cream: '#ece9e0', brick: '#b3301f', teal: '#0f6a63', sun: '#e0a21a', navy: '#22395f', black: '#1b1c1e' };
export const SKIN = { a: 2, b: 0, c: 1, d: 3 }, SWATCH = { a: '#5a3620', b: '#6b4226', c: '#7d4e2e', d: '#8a5a38' }, PAINT = ['rust', 'red', 'orange', 'sun', 'lime', 'teal', 'blue', 'snow', 'night'];
export const DEFAULT = { who: 'm', gear: 'trail', jacket: 'slate', helmet: 'cream', skin: 'c', car: DEFAULT_CAR, paint: 'blue' }, KEYS = Object.keys(DEFAULT);
const OK = { who: v => WHO.some(w => w[0] === v), gear: v => GEAR.some(w => w[0] === v), jacket: v => Object.hasOwn(JACKET, v), helmet: v => Object.hasOwn(HELMET, v), skin: v => Object.hasOwn(SKIN, v), car: v => Object.hasOwn(CARS, v), paint: v => PAINT.includes(v) };
/** Anything unknown becomes the default, so text from the network cannot break the game. */
export const tidy = o => { const src = o && typeof o === 'object' && !Object.hasOwn(CARS, o.car ?? '') && Object.hasOwn(CARS, o.bike ?? '') ? { ...o, car: o.bike } : o; return Object.fromEntries(KEYS.map(k => [k, Object.hasOwn(src || {}, k) && typeof src[k] === 'string' && OK[k](src[k]) ? src[k] : DEFAULT[k]])); };
export const pack = o => KEYS.map(k => tidy(o)[k]).join('.');
export const unpack = t => { const p = String(t || '').split('.'); return tidy(Object.fromEntries(KEYS.map((k, i) => [k, p[i]]))); };
