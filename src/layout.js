// Layout-Regeln, abhängig von der Größe der Grafik selbst (nicht vom Browserfenster),
// damit sie im iframe und direkt im Artikel (Script-Embed) gleich funktionieren.

/** Embed: Text links, Karte rechts, sobald die Fläche flach (ab 16:10) und mind. 720 px breit ist. */
export function isSideBySide(width, height) {
  return width >= 720 && width / height >= 1.6;
}

/** 1 Einheit (--u) in px. Feste Formate: kurze Seite / 1080. Embed: nach Layout, damit Text in jede Höhe passt. */
export function unitFor(format, width, height) {
  if (format !== "embed") return Math.min(width, height) / 1080;
  return isSideBySide(width, height) ? Math.min(width / 1920, height / 1080) : Math.min(width / 1080, height / 1350);
}

/**
 * Höhe, die von der Fensterhöhe abgezogen wird, damit die Grafik unter die feste Kopfleiste
 * der Website passt. Nur auf breiten Bildschirmen: mobil blendet sich die Leiste beim Scrollen aus.
 */
export function headerOffset(headerHeight, viewportWidth) {
  if (!(headerHeight > 0) || viewportWidth <= 768) return 0;
  return Math.min(120, Math.round(headerHeight));
}
