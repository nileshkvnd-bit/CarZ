// The time of day. Minutes since the first midnight; pure rules, so every player and the tests agree.
import { smooth, clamp } from './math.js?v=car3';
export const DAY = 1440, RATE = 0.5, START = 8 * 60, NOON = 10 * 60; // a day lasts 48 minutes of play; a trip begins at eight; the hour used when time is switched off
export const hour = m => (((m % DAY) + DAY) % DAY) / 60;
/** 0 by day, 1 at night. */
export const dark = m => { const h = hour(m); return h > 12 ? smooth(18.1, 19.4, h) : 1 - smooth(4.9, 6.1, h); };
/** How golden the light is: 1 at sunrise and sunset. */
export const gold = m => { const h = hour(m); return Math.max(smooth(16.2, 17.9, h) * (1 - smooth(18.4, 19.5, h)), smooth(4.9, 5.8, h) * (1 - smooth(6.6, 8, h))); };
/** How high the sun stands compared with midday, 0 at the horizon. */
export const height = m => { const h = hour(m); return clamp(Math.min(smooth(5.4, 9, h), 1 - smooth(15.2, 18.8, h))); };
/** "7:40 pm", in steps of ten minutes. */
export function clockText(m) { const t = Math.floor(((m % DAY) + DAY) % DAY / 10) * 10, h = Math.floor(t / 60); return `${h % 12 || 12}:${String(t % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; }
/** How long everybody sleeps: until half past six in the evening or at night, three hours by day. */
export const restFor = m => { const h = hour(m), to = 6.5; return h >= 17 ? Math.ceil((24 - h + to) * 60) : h < 5.5 ? Math.ceil((to - h) * 60) : 180; };
