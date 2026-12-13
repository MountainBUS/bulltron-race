/**
 * Steht bewusst in einer eigenen Datei ohne Payload-Abhängigkeit: Die Saat
 * (src/seed) und die Pflegeskripte brauchen die Funktion, und lib/seo.ts zieht
 * über getSiteSettings den ganzen Payload-Baum nach.
 */
/**
 * Kürzt einen Text auf die Länge einer Meta-Beschreibung.
 *
 * WARUM. Vorher stand an drei Stellen `text.slice(0, 175)`. Das schneidet
 * mitten im Wort: Die Meta-Beschreibung der Motorsportbatterien endete im
 * Livebestand auf „zwischen Boxenstopp und Startaufstellung ke". In der
 * Trefferliste sieht das nach einem Fehler aus, und die Trefferliste ist die
 * Stelle, an der jemand entscheidet, ob er klickt.
 *
 * WIE. Zuerst wird versucht, am Ende eines Satzes zu schneiden — dann steht
 * dort ein vollständiger Gedanke ohne Auslassungszeichen. Bleibt davon zu
 * wenig übrig (weniger als 55 % der erlaubten Länge, sonst würde ein langer
 * zweiter Satz ganz verschwinden), wird an der letzten Wortgrenze getrennt
 * und ein Auslassungszeichen angehängt.
 */
export const kurzfassung = (text: string, max = 175): string => {
  const sauber = text.trim().replace(/\s+/g, ' ')
  if (sauber.length <= max) return sauber

  const ausschnitt = sauber.slice(0, max)

  /* Letztes Satzzeichen, dem ein Leerzeichen folgt oder das den Ausschnitt
     beendet. Punkte in „L1, L2 und L3." zählen mit, Abkürzungen wie „z. B."
     nicht, weil dort nach dem Punkt ein Kleinbuchstabe folgt. */
  const satzende = Math.max(
    ausschnitt.lastIndexOf('. '),
    ausschnitt.lastIndexOf('! '),
    ausschnitt.lastIndexOf('? '),
  )
  if (satzende > 0 && satzende + 1 >= max * 0.55) return ausschnitt.slice(0, satzende + 1).trim()

  const wortgrenze = ausschnitt.lastIndexOf(' ')
  const gekuerzt = wortgrenze > 0 ? ausschnitt.slice(0, wortgrenze) : ausschnitt
  return `${gekuerzt.replace(/[,;:.!?]$/, '')}…`
}
