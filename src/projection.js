// Einfache equirektangulare Projektion mit cos(51°)-Korrektur – für Deutschland ausreichend.

export const GERMANY_BOUNDS = { minLon: 5.8, maxLon: 15.1, minLat: 47.25, maxLat: 55.1 };
const K = Math.cos((51 * Math.PI) / 180);

/** Passt die Bounds seitenverhältnistreu und zentriert in die Box ein. */
export function makeProjection(bounds, box) {
  const wUnits = (bounds.maxLon - bounds.minLon) * K;
  const hUnits = bounds.maxLat - bounds.minLat;
  const scale = Math.min(box.w / wUnits, box.h / hUnits);
  const offX = box.x + (box.w - wUnits * scale) / 2;
  const offY = box.y + (box.h - hUnits * scale) / 2;
  return {
    scale,
    project(lon, lat) {
      return [offX + (lon - bounds.minLon) * K * scale, offY + (bounds.maxLat - lat) * scale];
    },
  };
}
