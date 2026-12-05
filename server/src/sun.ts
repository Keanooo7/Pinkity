// Rough solar geometry: how many hours of direct sun reach a window or spot facing `heading` today.
// Good to about ±15 min, which is plenty for "full / partial / shade".

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Sun altitude and azimuth (degrees; azimuth 0 = north, clockwise) at local solar time `hour` (0–24). */
export function sunPosition(lat: number, dayOfYear: number, hour: number) {
  const decl = rad(23.44) * Math.sin(rad((360 / 365) * (284 + dayOfYear)));
  const phi = rad(lat);
  const h = rad(15 * (hour - 12));
  const alt = Math.asin(Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(h));
  const az = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi));
  return { altitude: deg(alt), azimuth: (deg(az) + 180 + 360) % 360 };
}

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
export const compassName = (heading: number) => COMPASS[Math.round((((heading % 360) + 360) % 360) / 45) % 8];

/**
 * Hours today when the sun is above ~10° and within ±70° of the direction the spot faces
 * (a window or wall blocks light from behind and from steep side angles).
 */
export function directSunHours(lat: number, heading: number, date = new Date()) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const day = Math.floor((date.getTime() - start) / 86_400_000);
  let hours = 0;
  let peak = 0;
  let first: number | undefined;
  let last: number | undefined;
  for (let t = 0; t < 24; t += 0.1) {
    const { altitude, azimuth } = sunPosition(lat, day, t);
    peak = Math.max(peak, altitude);
    const off = Math.abs(((azimuth - heading + 540) % 360) - 180);
    if (altitude > 10 && off < 70) {
      hours += 0.1;
      first ??= t;
      last = t;
    }
  }
  return {
    hours: Math.round(hours * 2) / 2,
    peak_altitude: Math.round(peak),
    window: first === undefined ? null : `${fmt(first)}–${fmt(last!)} solar time`,
  };
}

function fmt(t: number) {
  const h = Math.floor(t), m = Math.round((t - h) * 60);
  const hh = ((h + 11) % 12) + 1;
  return `${hh}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}
