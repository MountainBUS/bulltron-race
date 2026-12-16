/**
 * Schalter für die Pflegeskripte unter `src/scripts/`.
 *
 * WARUM ES DIESE DATEI GIBT. Die Skripte laufen im Container mit
 *
 *   node_modules/.bin/payload run src/scripts/<name>.ts
 *
 * und `payload run` reicht Argumente NICHT an das Skript durch: `process.argv`
 * enthält dort nur den Node-Pfad und den Pfad der Payload-CLI. Ein Skript, das
 * allein auf `--senden` hört, tut unter `payload run` also stillschweigend das
 * Gegenteil dessen, was auf der Kommandozeile steht — und niemand merkt es,
 * weil es ohne Fehler durchläuft.
 *
 * Deshalb liest jeder Schalter beides: das Argument (für einen Lauf über
 * `tsx` oder `node`) und eine Umgebungsvariable (für `payload run`):
 *
 *   HAENDLER_EINLADUNGEN_SENDEN=1 node_modules/.bin/payload run src/scripts/…
 */

const WAHR = ['1', 'true', 'ja', 'yes']

/** Ein An-Aus-Schalter. Gesetzt ist er, wenn das Argument ODER die Variable da ist. */
export const schalter = (name: string, variable: string): boolean => {
  if (process.argv.includes(`--${name}`)) return true
  return WAHR.includes(String(process.env[variable] ?? '').trim().toLowerCase())
}

/** Ein Schalter mit Wert, etwa `--jahr 2026`. Das Argument geht der Variablen vor. */
export const wert = (name: string, variable: string): string | null => {
  const i = process.argv.indexOf(`--${name}`)
  const folgt = i >= 0 ? process.argv[i + 1] : undefined
  if (folgt && !folgt.startsWith('--')) return folgt

  const aus = String(process.env[variable] ?? '').trim()
  return aus === '' ? null : aus
}
