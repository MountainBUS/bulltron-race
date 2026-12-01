/**
 * Projektion für die Händlerkarte.
 *
 * Dieselbe Rechnung wie in `scripts/build-karte.mjs`. Beides muss übereinstimmen,
 * sonst liegen die Marker neben den Umrissen — deshalb steht die Formel hier an
 * einer Stelle und wird nirgends nachgebaut.
 *
 * Mercator, weil die Umrisse so erzeugt wurden: Längengrade linear, Breitengrade
 * über den Logarithmus gestreckt. Über den ganzen Ausschnitt von den Alpen bis
 * Nordschweden wächst die Verzerrung spürbar — Schweden erscheint größer, als
 * es ist. Für eine Karte, die zeigt, wo die Partner ungefähr sitzen, ist das
 * ohne Belang; die Marker liegen richtig, weil sie dieselbe Rechnung benutzen.
 */

export type Kartendaten = {
  breite: number
  hoehe: number
  ausschnitt: { minLon: number; maxLon: number; minLat: number; maxLat: number }
  /** Länder, in denen Partner sitzen — kräftig gezeichnet. */
  kernlaender: Record<string, string>
  /** Umliegende Länder, nur als Zusammenhang, blass gezeichnet. */
  umgebung: Record<string, string>
}

const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))

/** Rechnet Längen- und Breitengrad in Koordinaten des SVG-Ausschnitts um. */
export const projizieren = (karte: Kartendaten, lat: number, lng: number): { x: number; y: number } => {
  const { minLon, maxLon, maxLat } = karte.ausschnitt
  const skalaX = karte.breite / (maxLon - minLon)
  const skalaY = skalaX * (180 / Math.PI)
  return {
    x: (lng - minLon) * skalaX,
    y: (mercY(maxLat) - mercY(lat)) * skalaY,
  }
}

/** Liegt der Punkt überhaupt im dargestellten Ausschnitt? */
export const imAusschnitt = (karte: Kartendaten, lat: number, lng: number): boolean => {
  const { x, y } = projizieren(karte, lat, lng)
  return x >= 0 && x <= karte.breite && y >= 0 && y <= karte.hoehe
}

/** Ein Ausschnitt in Koordinaten des SVG, so wie ihn `viewBox` erwartet. */
export type Ausschnitt = { x: number; y: number; breite: number; hoehe: number }

/**
 * Der Ausschnitt, der die übergebenen Punkte zeigt — und sonst möglichst wenig.
 *
 * Warum überhaupt: Die Karte reicht von den Alpen bis Nordschweden, weil dort
 * ein Partner sitzt. Stehen alle anderen in Deutschland, nimmt Deutschland
 * dadurch ein Fünftel der Fläche ein, und man erkennt nicht mehr, welcher
 * Betrieb wo sitzt. Der Ausschnitt richtet sich deshalb nach den Punkten,
 * die gerade gezeigt werden, und ändert sich mit dem Filter.
 *
 * Drei Regeln halten das Ergebnis brauchbar:
 *
 * 1. RAND. Ohne Luft klebten die äußersten Marker an der Kante, und die Nadel
 *    ragt nach oben über ihren Ort hinaus — ein Partner ganz oben wäre halb
 *    abgeschnitten. Der Rand wächst mit dem Ausschnitt, hat aber einen Boden.
 *
 * 2. MINDESTGRÖSSE. Weiter hinein als „ganz Deutschland" geht es nicht. Bei
 *    drei Partnern in Thüringen stand sonst eine leere graue Fläche auf dem
 *    Schirm: Die Umrisse sind vereinfacht, im Landesinneren ist schlicht
 *    nichts gezeichnet, woran man sich orientieren könnte. Nachgemessen an
 *    den Pfaden in `karte-dach.json` ist Deutschland 254 von 1000 Einheiten
 *    breit und 346 von 1291 hoch; ein Fenster von 28 Prozent der Breite fasst
 *    beides mit etwas Luft.
 *
 * 3. SEITENVERHÄLTNIS. Es bleibt das der Gesamtkarte. Sonst änderte die Karte
 *    bei jedem Filterklick ihre Höhe, und die halbe Seite würde springen.
 */
export const ausschnittFuer = (
  karte: Kartendaten,
  punkte: Array<{ x: number; y: number }>,
): Ausschnitt => {
  const ganz: Ausschnitt = { x: 0, y: 0, breite: karte.breite, hoehe: karte.hoehe }
  if (punkte.length === 0) return ganz

  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const p of punkte) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y)
    maxY = Math.max(maxY, p.y)
  }
  if (!Number.isFinite(minX)) return ganz

  /* Der Rand: ein Achtel der Ausdehnung, mindestens so viel, dass die Nadel
     eines Markers am Rand vollständig im Bild bleibt. */
  const randX = Math.max((maxX - minX) * 0.125, karte.breite * 0.045)
  const randY = Math.max((maxY - minY) * 0.125, karte.hoehe * 0.045)
  minX -= randX
  maxX += randX
  minY -= randY
  maxY += randY

  const verhaeltnis = karte.breite / karte.hoehe
  let breite = maxX - minX
  let hoehe = maxY - minY

  /* Siehe Regel 2: Unter dieses Fenster geht der Ausschnitt nicht. */
  const kleinste = karte.breite * 0.28
  if (breite < kleinste) breite = kleinste
  if (hoehe < kleinste / verhaeltnis) hoehe = kleinste / verhaeltnis

  /* Auf das Seitenverhältnis der Gesamtkarte bringen — immer die kürzere
     Seite strecken, damit kein Punkt aus dem Bild fällt. */
  if (breite / hoehe > verhaeltnis) hoehe = breite / verhaeltnis
  else breite = hoehe * verhaeltnis

  /* Größer als die Karte selbst ergibt keinen Sinn. */
  if (breite > karte.breite || hoehe > karte.hoehe) return ganz

  /* Um die Mitte der Punkte herum ausrichten und in die Karte schieben, falls
     der Ausschnitt über den Rand hinausragt. */
  let x = (minX + maxX) / 2 - breite / 2
  let y = (minY + maxY) / 2 - hoehe / 2
  x = Math.max(0, Math.min(x, karte.breite - breite))
  y = Math.max(0, Math.min(y, karte.hoehe - hoehe))

  return { x, y, breite, hoehe }
}
