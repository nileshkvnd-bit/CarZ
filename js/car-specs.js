// Cars, styled after GTA V's everyday traffic. Physics, sound and the model all read this.
// Original numbers and shapes, tuned for this map. Lengths in metres, mass in kg, torque in Nm.
// NOTE: maxLean stays high on purpose: in physics.js it caps cornering force (kLim), so a
// car-like 0.1 would barely turn. The visible body roll is scaled down in rider.js instead.
const grip = tar => ({ tar, tarWet: tar - 0.3, earth: tar - 0.28, earthWet: tar - 0.36, grass: tar - 0.34, grassWet: tar - 0.42, sand: tar - 0.4, sandWet: tar - 0.38, mud: tar - 0.52, mudWet: tar - 0.58, bush: tar - 0.42, bushWet: tar - 0.5 });
const curve = (peak, red) => [[0, 0], [800, peak * 0.45], [2000, peak * 0.8], [3500, peak], [Math.min(5000, red - 700), peak * 0.94], [red, peak * 0.8], [red + 700, peak * 0.5]].map(([n, t]) => [n, +t.toFixed(1)]);
function car(o) {
  const gears = [15.2, 9.7, 6.9, 5.3, 4.3, 3.56].map(g => +(g * o.gs).toFixed(2));
  return {
    car: true,
    id: o.id, name: o.name, mark: o.mark, shape: o.shape, paint: o.paint, kind: o.kind, about: o.about,
    mass: o.mass, lf: o.lf, lr: o.lr, hcg: 0.55, inertia: Math.round(o.mass * 2.1),
    rF: o.r, rR: o.r, section: 0.115,
    droop: 0.09, travel: 0.13, damp: Math.round(4800 * o.mass / 1300),
    torque: curve(o.peak, o.red), idle: 800, limit: o.red + 350, redline: o.red,
    flywheel: 0.16 + o.mass / 20000, drag: 16 + o.peak * 0.03, dragRise: 0.0032, clutch: Math.round(o.peak * 1.45),
    gears, eff: 0.88, cda: o.cda + 0.09, maxLean: 0.92, flick: o.flick || 6.6,
    tank: o.tank, reserve: Math.round(o.tank * 0.14), thirst: o.thirst || 6.5e-7,
    brakeF: Math.round(8800 * o.mass / 1300), brakeR: Math.round(4900 * o.mass / 1300),
    grip: grip(o.tar),
    fire: Array.from({ length: o.cyl }, (_, i) => i / o.cyl),
    tone: { bore: o.bore, pipe: 0.016, rasp: o.cyl >= 8 ? 0.35 : 0.45, thump: o.cyl >= 8 ? 1.5 : 1.05 },
    pop: { eager: o.cyl >= 8 ? 0.75 : 0.45, crackle: 0.55, loud: o.cyl >= 8 ? 1.1 : 0.7, pitch: o.cyl >= 8 ? 0.7 : 1.0, body: 1.1, size: o.cyl >= 8 ? 1.1 : 0.8 },
  };
}
export const CARS = {};
CARS.sultan = car({ id: 'sultan', name: 'Karin Sultan', mark: ['SULTAN', 'RS'], shape: 'sedan', paint: 'blue', kind: 'Sports sedan', about: 'All-wheel-drive rally sedan. Quick, grippy, happy everywhere.', mass: 1320, peak: 300, red: 6800, gs: 1.0, tank: 50, tar: 0.99, cda: 0.66, lf: 1.38, lr: 1.32, r: 0.33, cyl: 4, bore: 1.1 });
CARS.futo = car({ id: 'futo', name: 'Karin Futo', mark: ['FUTO', 'GT'], shape: 'coupe', paint: 'red', kind: 'Coupe', about: 'Light rear-drive coupe. Slides if you ask it to.', mass: 1050, peak: 205, red: 7200, gs: 1.05, tank: 45, tar: 0.95, cda: 0.6, lf: 1.28, lr: 1.22, r: 0.32, cyl: 4, bore: 0.95, flick: 6.4 });
CARS.blista = car({ id: 'blista', name: 'Dinka Blista', mark: ['BLISTA', ''], shape: 'hatch', paint: 'teal', kind: 'Hatchback', about: 'Small hatch, big heart. Easy in town, fun on hills.', mass: 1080, peak: 185, red: 6600, gs: 1.08, tank: 42, tar: 0.94, cda: 0.62, lf: 1.26, lr: 1.2, r: 0.315, cyl: 4, bore: 0.9 });
CARS.issi = car({ id: 'issi', name: 'Weeny Issi', mark: ['ISSI', ''], shape: 'compact', paint: 'sun', kind: 'Compact', about: 'Tiny and cheerful. Fits anywhere, sips petrol.', mass: 950, peak: 150, red: 6400, gs: 1.12, tank: 36, tar: 0.92, cda: 0.58, lf: 1.18, lr: 1.12, r: 0.305, cyl: 4, bore: 0.8, thirst: 4.5e-7, flick: 6.2 });
CARS.dilettante = car({ id: 'dilettante', name: 'Karin Dilettante', mark: ['DILETTANTE', 'HYBRID'], shape: 'hatch', paint: 'lime', kind: 'Hybrid hatch', about: 'Quiet hybrid. Slow, calm, and very frugal.', mass: 1180, peak: 140, red: 5800, gs: 1.15, tank: 40, tar: 0.9, cda: 0.57, lf: 1.3, lr: 1.24, r: 0.315, cyl: 4, bore: 0.85, thirst: 3.8e-7, flick: 5.2 });
CARS.buffalo = car({ id: 'buffalo', name: 'Bravado Buffalo', mark: ['BUFFALO', 'STX'], shape: 'muscle', paint: 'night', kind: 'Muscle sedan', about: 'Big V8 sedan. Heavy, loud, and very fast in a straight line.', mass: 1680, peak: 500, red: 6200, gs: 0.92, tank: 62, tar: 0.97, cda: 0.74, lf: 1.45, lr: 1.4, r: 0.345, cyl: 8, bore: 1.5 });
CARS.dominator = car({ id: 'dominator', name: 'Vapid Dominator', mark: ['DOMINATOR', 'GT'], shape: 'muscle', paint: 'orange', kind: 'Muscle coupe', about: 'V8 coupe with a temper. Respect the throttle.', mass: 1520, peak: 460, red: 6600, gs: 0.95, tank: 58, tar: 0.96, cda: 0.72, lf: 1.4, lr: 1.35, r: 0.34, cyl: 8, bore: 1.45 });
CARS.vigero = car({ id: 'vigero', name: 'Declasse Vigero', mark: ['VIGERO', ''], shape: 'muscle', paint: 'rust', kind: 'Classic muscle', about: 'Old-school muscle. Soft springs, deep rumble.', mass: 1450, peak: 400, red: 5800, gs: 0.98, tank: 55, tar: 0.9, cda: 0.76, lf: 1.42, lr: 1.36, r: 0.34, cyl: 8, bore: 1.5 });
CARS.phoenix = car({ id: 'phoenix', name: 'Imponte Phoenix', mark: ['PHOENIX', ''], shape: 'coupe', paint: 'sun', kind: 'Sports coupe', about: 'Long bonnet, T-top attitude, eager V8.', mass: 1380, peak: 380, red: 6200, gs: 1.0, tank: 52, tar: 0.93, cda: 0.7, lf: 1.4, lr: 1.34, r: 0.335, cyl: 8, bore: 1.35 });
CARS.emperor = car({ id: 'emperor', name: 'Albany Emperor', mark: ['EMPEROR', ''], shape: 'sedan', paint: 'snow', kind: 'Luxury sedan', about: 'A rolling sofa. Slow steering, endless comfort.', mass: 1750, peak: 330, red: 5600, gs: 1.02, tank: 65, tar: 0.88, cda: 0.78, lf: 1.52, lr: 1.48, r: 0.345, cyl: 8, bore: 1.4, flick: 4.8 });
CARS.tailgater = car({ id: 'tailgater', name: 'Obey Tailgater', mark: ['TAILGATER', 'S'], shape: 'sedan', paint: 'night', kind: 'Executive sedan', about: 'Precise German sedan. Calm at any speed.', mass: 1550, peak: 360, red: 6400, gs: 0.98, tank: 58, tar: 0.98, cda: 0.64, lf: 1.44, lr: 1.4, r: 0.34, cyl: 6, bore: 1.2 });
CARS.schafter = car({ id: 'schafter', name: 'Benefactor Schafter', mark: ['SCHAFTER', 'V12'], shape: 'sedan', paint: 'snow', kind: 'Luxury sedan', about: 'Smooth V12 barge that goes like a train.', mass: 1720, peak: 470, red: 6400, gs: 0.94, tank: 66, tar: 0.97, cda: 0.68, lf: 1.48, lr: 1.44, r: 0.345, cyl: 12, bore: 1.5 });
CARS.oracle = car({ id: 'oracle', name: 'Ubermacht Oracle', mark: ['ORACLE', 'XS'], shape: 'sedan', paint: 'teal', kind: 'Executive sedan', about: 'Sharp executive sedan. Balanced and quick.', mass: 1500, peak: 340, red: 6600, gs: 0.98, tank: 56, tar: 0.97, cda: 0.65, lf: 1.42, lr: 1.38, r: 0.335, cyl: 6, bore: 1.15 });

/** The order in the garage. */
CARS.fmj = car({ id: 'fmj', name: 'Vapid FMJ Mk V', mark: ['FMJ', 'MK V'], shape: 'supercar', paint: 'blue', kind: 'Supercar', about: 'Mid-engine track supercar. 1250 kg, huge grip, GT wing. Handle with respect.', mass: 1250, peak: 560, red: 7600, gs: 1.16, tank: 58, tar: 1.02, cda: 0.74, lf: 1.42, lr: 1.38, r: 0.345, cyl: 8, bore: 1.55, flick: 6.8 });
CARS.sentinel = car({ id: 'sentinel', name: 'Ubermacht Sentinel GTS', mark: ['SENTINEL', 'GTS'], shape: 'sport', paint: 'lime', kind: 'Sports sedan', about: 'Twin-turbo sports sedan, 1870 kg of muscle and precision. Quad exhausts.', mass: 1870, peak: 545, red: 7200, gs: 1.02, tank: 60, tar: 1.0, cda: 0.62, lf: 1.46, lr: 1.42, r: 0.35, cyl: 6, bore: 1.35, flick: 6.2 });
CARS.evx = car({ id: 'evx', name: 'Bravado Buffalo EVX', mark: ['BUFFALO', 'EVX'], shape: 'evmuscle', paint: 'night', kind: 'Electric muscle', about: 'All-electric AWD muscle. Instant torque, light bar, no exhaust, all attitude.', mass: 1820, peak: 610, red: 7200, gs: 1.06, tank: 62, tar: 1.0, cda: 0.64, lf: 1.48, lr: 1.44, r: 0.355, cyl: 4, bore: 0.7, flick: 6.0, thirst: 4.2e-7 });

export const ORDER = ['fmj', 'sentinel', 'evx', 'sultan', 'futo', 'blista', 'issi', 'dilettante', 'buffalo', 'dominator', 'vigero', 'phoenix', 'emperor', 'tailgater', 'schafter', 'oracle'];
/** Fallback for any unknown, missing or old bike-era car id: never undefined. */
export const DEFAULT_CAR = 'fmj';
export const carSpec = id => (typeof id === 'string' && Object.hasOwn(CARS, id) ? CARS[id] : CARS[DEFAULT_CAR]);
export const DRIVER_MASS = 76;
/** Drag of the surface itself, as a share of weight. */
export const ROLL = { tar: 0.014, earth: 0.028, grass: 0.045, sand: 0.085, mud: 0.09, bush: 0.17 };
/** Every car's gearbox and clutch work at the same share of its own redline. */
export const revs = S => S.redline / 8800;
export function torqueAt(S, rpm) { const T = S.torque; for (let i = 1; i < T.length; i++) if (rpm <= T[i][0]) { const [a, x] = T[i - 1], [b, y] = T[i]; return x + (y - x) * (rpm - a) / (b - a); } return 0; }
