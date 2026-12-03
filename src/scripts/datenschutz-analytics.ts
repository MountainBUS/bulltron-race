/**
 * Ergänzt die Datenschutzerklärung um die Reichweitenmessung mit Google
 * Analytics — und berichtigt zwei Stellen, die durch den Einbau falsch werden.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/datenschutz-analytics.ts
 *
 * MEHRFACH AUSFÜHRBAR: Steht „Google Analytics" schon im Text, passiert nichts.
 *
 * WARUM ES NICHT REICHT, EINEN ABSCHNITT ANZUHÄNGEN. Zwei Sätze der heutigen
 * Erklärung stimmen nicht mehr, sobald GA4 läuft:
 *
 *   Abschnitt 4 (Schriftarten): „Es wird keine Verbindung zu Servern von
 *   Google oder anderen Dritten aufgebaut, wenn Sie unsere Seiten besuchen."
 *   Der Satz steht zwar im Schriftarten-Abschnitt, ist aber allgemein
 *   formuliert und wäre damit schlicht falsch. Er wird auf die Schriften
 *   eingegrenzt.
 *
 *   Abschnitt 5 (Cookies): „Wir setzen keine Tracking- oder Marketing-Cookies."
 *   Das wäre nach einer Zustimmung unwahr. Der Satz bekommt die Bedingung.
 *
 * WAS DAS SKRIPT ÄNDERT, und nur das:
 *   - Abschnitt 4: der eine Absatz wird ersetzt
 *   - Abschnitt 5: der eine Absatz wird durch drei ersetzt
 *   - neuer Abschnitt 9 „Reichweitenmessung mit Google Analytics" vor
 *     „Ihre Rechte"
 *   - die bisherigen Abschnitte 9, 10 und 11 werden zu 10, 11 und 12
 *   - lastUpdated auf heute
 *
 * Findet das Skript eine der erwarteten Überschriften nicht, bricht es ab,
 * ohne etwas zu ändern. Es wird nichts geraten.
 *
 * ANREDE: Die Rechtstexte der Seite siezen, der Rest der Seite duzt. Der neue
 * Abschnitt siezt deshalb ebenfalls.
 *
 * ================== VOR DEM AUSFÜHREN PRÜFEN ==================
 * Drei Aussagen im Text hängen von Einstellungen ab, die in Googles Konto
 * stehen und die ich von hier aus nicht sehen kann:
 *
 *   1. AUFBEWAHRUNGSDAUER. Der Text sagt 14 Monate. Das ist die Voreinstellung
 *      für neue GA4-Eigenschaften, aber sie lässt sich ändern. Bitte in GA4
 *      unter Verwaltung > Dateneinstellungen > Datenaufbewahrung nachsehen.
 *
 *   2. AUFTRAGSVERARBEITUNG. Der Text sagt, mit Google bestehe ein Vertrag
 *      über die Auftragsverarbeitung. Für EU-Kunden ist er Bestandteil der
 *      Analytics-Bedingungen — bitte im Konto bestätigen, dass er angenommen
 *      ist.
 *
 *   3. GOOGLE-SIGNALE. Der Text sagt, Werbe- und Personalisierungsfunktionen
 *      seien abgeschaltet. Unsere Seite setzt die entsprechenden Signale auf
 *      „verweigert"; zusätzlich müssen in GA4 die „Google-Signale"
 *      ausgeschaltet sein. Bitte nachsehen.
 *
 * Und der Hinweis, den ich nicht ersetzen kann: Das hier ist ein Entwurf nach
 * bestem Wissen, keine Rechtsberatung. Vor dem Livegang sollte jemand mit
 * juristischem Auftrag darübersehen.
 * ==============================================================
 */
import { getPayload } from 'payload'
import config from '../payload.config'
import { h, p } from '../seed/lexical'

const payload = await getPayload({ config })

const treffer = await payload.find({
  collection: 'pages',
  where: { slug: { equals: 'datenschutz' } },
  limit: 1,
  overrideAccess: true,
})
const seite = treffer.docs[0] as Record<string, any> | undefined
if (!seite) {
  payload.logger.error('Keine Seite mit dem Kürzel „datenschutz" gefunden — abgebrochen.')
  process.exit(1)
}

const inhalt = seite.content as { root?: { children?: any[] } } | undefined
const knoten = inhalt?.root?.children
if (!Array.isArray(knoten) || knoten.length === 0) {
  payload.logger.error('Die Seite hat keinen auswertbaren Inhalt — abgebrochen.')
  process.exit(1)
}

/** Der sichtbare Text eines Knotens, über alle Textkinder hinweg. */
const text = (node: any): string =>
  Array.isArray(node?.children) ? node.children.map((k: any) => k?.text ?? '').join('') : ''

if (knoten.some((k) => text(k).includes('Google Analytics'))) {
  payload.logger.info('„Google Analytics" steht bereits in der Erklärung — es wird nichts geändert.')
  process.exit(0)
}

/** Sucht eine Überschrift über ihren genauen Text. */
const ueberschrift = (gesucht: string): number => {
  const i = knoten.findIndex((k) => k?.type === 'heading' && text(k).trim() === gesucht)
  if (i === -1) {
    payload.logger.error(`Überschrift „${gesucht}" nicht gefunden — abgebrochen, ohne etwas zu ändern.`)
    process.exit(1)
  }
  return i
}

const iSchrift = ueberschrift('4. Schriftarten')
const iCookies = ueberschrift('5. Cookies')
const iRechte = ueberschrift('9. Ihre Rechte')
const iSicherheit = ueberschrift('10. Datensicherheit')
const iAenderungen = ueberschrift('11. Änderungen dieser Erklärung')

/* Unter den beiden zu berichtigenden Überschriften steht je genau ein Absatz.
   Stimmt das nicht mehr, wurde der Text zwischenzeitlich bearbeitet — dann
   hier nicht blind weiterschreiben. */
const genauEinAbsatz = (i: number, name: string) => {
  const naechste = knoten.findIndex((k, j) => j > i && k?.type === 'heading')
  const dazwischen = (naechste === -1 ? knoten.length : naechste) - i - 1
  if (dazwischen !== 1) {
    payload.logger.error(
      `Unter „${name}" stehen ${dazwischen} Knoten statt einem. Der Text wurde offenbar geändert — abgebrochen.`,
    )
    process.exit(1)
  }
}
genauEinAbsatz(iSchrift, '4. Schriftarten')
genauEinAbsatz(iCookies, '5. Cookies')

/* ---------------------------------------------------- Berichtigungen ----- */

knoten[iSchrift + 1] = p(
  'Diese Website bindet Schriftarten ausschließlich lokal vom eigenen Server ein. Für die Darstellung der Schriften wird keine Verbindung zu Servern von Google oder anderen Dritten aufgebaut.',
)

const cookieAbsaetze = [
  p(
    'Ohne Ihre Einwilligung setzen wir keine Tracking- oder Marketing-Cookies. Stimmen Sie der Reichweitenmessung zu, setzt Google Analytics Cookies auf Ihrem Gerät. Einzelheiten dazu stehen in Abschnitt 9.',
  ),
  p(
    'Für die Funktion des Warenkorbs speichert Ihr Browser die ausgewählten Artikel lokal auf Ihrem Gerät (Local Storage). Diese Daten verlassen Ihr Gerät nicht und werden nicht an uns übertragen, solange Sie keine Bestellung auslösen. Sie können sie jederzeit über die Einstellungen Ihres Browsers löschen.',
  ),
  p(
    'Ebenfalls im Local Storage halten wir fest, wie Sie sich zur Reichweitenmessung entschieden haben, damit wir Sie nicht bei jedem Besuch erneut fragen müssen. Auch diese Angabe verlässt Ihr Gerät nicht.',
  ),
]

/* ---------------------------------------------------- Neuer Abschnitt ---- */

const analytics = [
  h('h2', '9. Reichweitenmessung mit Google Analytics'),
  p(
    'Diese Website nutzt Google Analytics 4, einen Dienst der Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland. Wir setzen ihn ein, um zu verstehen, welche Seiten gelesen werden und worüber Besucher zu uns finden.',
  ),
  p(
    'Die Messung findet ausschließlich mit Ihrer Einwilligung statt. Solange Sie nicht zugestimmt haben, wird kein Skript von Google geladen, keine Verbindung zu Google aufgebaut, kein Cookie gesetzt und keine IP-Adresse übermittelt. Erst wenn Sie im Hinweis am unteren Rand auf „Alle akzeptieren" klicken, wird Google Analytics nachgeladen.',
  ),
  p(
    'Rechtsgrundlage ist Ihre Einwilligung nach Art. 6 Abs. 1 lit. a DSGVO und § 25 Abs. 1 TDDDG.',
  ),
  p(
    'Erhoben werden dabei insbesondere die aufgerufenen Seiten, Zeitpunkt und Dauer des Besuchs, die ungefähre geografische Herkunft, das verwendete Gerät samt Browser sowie die Seite, von der Sie zu uns gelangt sind. Google kürzt Ihre IP-Adresse, bevor sie gespeichert wird.',
  ),
  p(
    'Eine Übermittlung in die Vereinigten Staaten ist dabei nicht ausgeschlossen. Google LLC ist unter dem EU-US Data Privacy Framework zertifiziert; Grundlage der Übermittlung ist der Angemessenheitsbeschluss der Europäischen Kommission vom 10. Juli 2023. Mit Google besteht zudem ein Vertrag über die Auftragsverarbeitung.',
  ),
  p(
    'Die Aufbewahrungsdauer der Nutzungsdaten ist in Google Analytics auf 14 Monate eingestellt. Danach werden sie automatisch gelöscht.',
  ),
  p(
    'Werbe- und Personalisierungsfunktionen von Google haben wir abgeschaltet. Ihre Daten werden über diese Website nicht für Werbezwecke verwendet.',
  ),
  p(
    'Sie können Ihre Einwilligung jederzeit mit Wirkung für die Zukunft widerrufen. Klicken Sie dazu im Fuß jeder Seite auf „Cookie-Einstellungen" und wählen Sie „Nur notwendige". Wir entfernen dann die von Google gesetzten Cookies, soweit das von unserer Seite aus möglich ist, und laden keine weiteren Daten mehr.',
  ),
  p(
    'Weitere Angaben zum Umgang mit Nutzerdaten bei Google finden Sie in dessen Datenschutzerklärung unter https://policies.google.com/privacy.',
  ),
]

/* ---------------------------------------------------- Umnummerierung ----- */

const umbenennen = (i: number, neu: string) => {
  knoten[i] = { ...knoten[i], children: [{ ...knoten[i].children[0], text: neu }] }
}
umbenennen(iRechte, '10. Ihre Rechte')
umbenennen(iSicherheit, '11. Datensicherheit')
umbenennen(iAenderungen, '12. Änderungen dieser Erklärung')

/* ---------------------------------------------------- Zusammensetzen ----- */

/* Von hinten nach vorn einsetzen, damit die vorderen Stellen gültig bleiben. */
knoten.splice(iRechte, 0, ...analytics)
knoten.splice(iCookies + 1, 1, ...cookieAbsaetze)

const heute = new Date().toISOString().slice(0, 10)

await payload.update({
  collection: 'pages',
  id: seite.id,
  overrideAccess: true,
  data: {
    content: inhalt,
    lastUpdated: heute,
  } as never,
})

payload.logger.info(
  `Datenschutzerklärung ergänzt (ID ${seite.id}): Abschnitt 4 und 5 berichtigt, Abschnitt 9 zu Google Analytics eingefügt, die folgenden drei umnummeriert, Stand auf ${heute} gesetzt.`,
)
payload.logger.warn(
  'Drei Angaben im neuen Abschnitt hängen von Einstellungen in Googles Konto ab: Aufbewahrungsdauer 14 Monate, Vertrag über die Auftragsverarbeitung, abgeschaltete Google-Signale. Bitte nachsehen. Der Text ist ein Entwurf, keine Rechtsberatung.',
)
process.exit(0)
