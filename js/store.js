// Small settings store. The "rd." prefix keeps it apart from Hill Country Ride, which can live on the same web address.
export const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('rd.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('rd.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };
