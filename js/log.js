// What a rider has done: metres ridden, places stopped at and trips made. Pure, so the tests run it. The same rules are in supabase/leaderboard.sql.
import { placeAt } from './needs.js?v=car1';
import { PLACES } from './sites.js?v=car1';
export const TRIP = { metres: 3000, places: 2 }; // since the last trip was counted
const IDS = new Set(PLACES.map(p => p.id)), num = v => (Number.isFinite(v) && v > 0 ? v : 0), ids = a => [...new Set(Array.isArray(a) ? a.filter(x => IDS.has(x)) : [])];
export function makeLog(was) {
  const L = {
    metres: num(was?.metres), places: ids(was?.places), trips: Math.floor(num(was?.trips)), leg: { metres: num(was?.leg?.metres), places: ids(was?.leg?.places) }, /** this ride only, for the leaderboard: metres, and stops it has not confirmed */ ride: 0, stops: [], odo: 0, t: 0, at: null,
    /** A new ride. An unfinished trip starts over, as it does on the server. */
    begin(odo = 0) { L.ride = 0; L.stops = []; L.odo = odo; L.at = null; L.leg = { metres: 0, places: [] }; },
    /** Call often. Only our own wheels count, so a passenger collects places but no distance. Returns 'place', 'trip' or null, with the place in L.at. */
    step(ride, dt) {
      const d = ride.bike.odo - L.odo; L.odo = ride.bike.odo; if (d > 0 && d < 60) { L.metres += d; L.ride += d; L.leg.metres += d; } if ((L.t += dt) < 0.5) return null; L.t = 0; let out = null;
      const p = Math.abs(ride.foot.mode === 'ride' ? ride.bike.v : ride.here.v || 0) < 1.2 && !ride.bike.crash ? placeAt(ride.here) : null; if (p && p !== L.at) { L.at = p; if (L.stops.at(-1) !== p.id) L.stops.push(p.id); if (L.stops.length > 40) L.stops.shift(); if (!L.leg.places.includes(p.id)) L.leg.places.push(p.id); if (!L.places.includes(p.id)) { L.places.push(p.id); out = 'place'; } } else if (!p && ride.here.v > 3) L.at = null;
      if (L.leg.metres >= TRIP.metres && L.leg.places.length >= TRIP.places) { L.trips++; L.leg = { metres: 0, places: [] }; out = 'trip'; } return out;
    },
    save: () => ({ metres: Math.round(L.metres), places: L.places, trips: L.trips, leg: { metres: Math.round(L.leg.metres), places: L.leg.places } }),
  }; return L;
}
