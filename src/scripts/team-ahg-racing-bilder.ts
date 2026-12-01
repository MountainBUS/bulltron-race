/**
 * Nachtrag zu AHG Racing: die neun Bilder, die Marco am 01.12.2026 geschickt
 * hat, an den bestehenden Eintrag hängen und ihn veröffentlichen.
 *
 * WARUM EIN EIGENES SKRIPT. `team-ahg-racing.ts` legt den Eintrag an und
 * bricht ab, sobald es ihn schon gibt — damit ein zweiter Lauf keine
 * redaktionelle Arbeit überschreibt. Live gibt es den Eintrag seit dem
 * 05.11.2026 (ID 7). Die Bilder, die inzwischen in `team-ahg-racing.ts`
 * stehen, erreichen ihn deshalb nie: Das Skript steigt vorher aus. Für eine
 * frische Instanz bleibt es trotzdem richtig, dort läuft der Anlegeweg mit
 * Bildern durch. Für die laufende Instanz ist dieses Skript hier zuständig.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/team-ahg-racing-bilder.ts
 *
 * MEHRFACH AUSFÜHRBAR: Steht der Nachtrag schon in der internen Notiz,
 * passiert nichts.
 *
 * WAS GEÄNDERT WIRD — und nur das:
 *   - neun Bilder hochgeladen (ein bereits hochgeladenes wird wiederverwendet)
 *   - Hauptbild, Galerie, Foto am Fahrer, Foto am Evo
 *   - published: an
 *   - interne Notiz: Nachtrag oben, die alte Notiz bleibt darunter stehen
 *
 * Alles andere bleibt, wie es im Backend steht, auch wenn dort inzwischen
 * jemand von Hand etwas geändert hat. Felder, in denen schon ein Bild liegt,
 * werden nicht überschrieben.
 */
import path from 'path'
import { fileURLToPath } from 'url'
import fs from 'fs'
import { getPayload } from 'payload'
import config from '../payload.config'

const MARKE = 'BILDER NACHGEREICHT 01.12.2026'

const bilder = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seed', 'assets', 'teams', 'ahg-racing')

/**
 * Die Alternativtexte beschreiben, was auf den Fotos zu sehen ist. Dass auf
 * allen Bildern Eugen Tomm selbst am Steuer sitzt, steht so im Fragebogen —
 * deshalb darf sein Name im Cockpitbild stehen. Wortgleich mit
 * `team-ahg-racing.ts`, damit beide Wege dasselbe Ergebnis liefern.
 */
const dateien: Record<string, { datei: string; alt: string }> = {
  flamme: {
    datei: 'ahg-racing-evo-flamme.webp',
    alt: 'Der blaue Mitsubishi Lancer Evo mit der Startnummer 58 von hinten am Kurvenausgang, eine Stichflamme schlägt aus dem Auspuff',
  },
  cockpit: {
    datei: 'ahg-racing-eugen-tomm-cockpit.webp',
    alt: 'Eugen Tomm im Rennanzug am Steuer seines Evo in der Box, durch die Frontscheibe fotografiert',
  },
  seitlich: {
    datei: 'ahg-racing-evo-seitlich.webp',
    alt: 'Der Evo von AHG Racing in der Seitenansicht auf der Rennstrecke',
  },
  ausfahrt: {
    datei: 'ahg-racing-evo-ausfahrt-flamme.webp',
    alt: 'Der Evo von schräg hinten auf der Rennstrecke, eine kleine Flamme am Auspuff',
  },
  landschaft: {
    datei: 'ahg-racing-evo-landschaft.webp',
    alt: 'Der Evo von schräg vorn auf der Rennstrecke, im Hintergrund eine grüne Böschung',
  },
  tribuene: {
    datei: 'ahg-racing-evo-tribuene.webp',
    alt: 'Der Evo in der Seitenansicht vor der Zuschauertribüne',
  },
  heck: {
    datei: 'ahg-racing-evo-heck.webp',
    alt: 'Der Evo von schräg hinten mit einer kleinen Flamme am Auspuff',
  },
  startaufstellung: {
    datei: 'ahg-racing-startaufstellung-regen.webp',
    alt: 'Der Evo im Regen in der Startaufstellung der German Time Attack Masters, daneben Gridgirls mit Schirmen',
  },
  boxengasse: {
    datei: 'ahg-racing-boxengasse-regen.webp',
    alt: 'Der Evo von vorn in der nassen Boxengasse, zu beiden Seiten Gridgirls mit Schirmen',
  },
}

const payload = await getPayload({ config })

const treffer = await payload.find({
  collection: 'teams',
  where: { slug: { equals: 'ahg-racing' } },
  limit: 1,
  overrideAccess: true,
})
const team = treffer.docs[0] as Record<string, any> | undefined
if (!team) {
  payload.logger.error(
    'Kein Eintrag mit dem Kürzel „ahg-racing" gefunden. Auf einer frischen Instanz zuerst team-ahg-racing.ts laufen lassen — das legt den Eintrag samt Bildern an.',
  )
  process.exit(1)
}
if (String(team.internalNote ?? '').includes(MARKE)) {
  payload.logger.info('Der Bildnachtrag steht bereits in der Notiz — es wird nichts geändert.')
  process.exit(0)
}

/* Alle neun Dateien müssen da sein, bevor irgendetwas geschrieben wird. Sonst
   stünde am Ende ein halb bebilderter Eintrag, und niemand wüsste, welche
   Hälfte fehlt. */
const fehlend = Object.values(dateien)
  .map((d) => d.datei)
  .filter((datei) => !fs.existsSync(path.join(bilder, datei)))
if (fehlend.length > 0) {
  payload.logger.error(`Bilddateien fehlen, abgebrochen ohne Änderung: ${fehlend.join(', ')}`)
  process.exit(1)
}

/** Lädt ein Bild hoch. Ein bereits hochgeladenes wird wiederverwendet. */
const medium = async (schluessel: keyof typeof dateien): Promise<number> => {
  const { datei, alt } = dateien[schluessel]
  const schon = await payload.find({
    collection: 'media',
    where: { filename: { equals: datei } },
    limit: 1,
    overrideAccess: true,
  })
  if (schon.docs[0]) return schon.docs[0].id as number
  const neu = await payload.create({
    collection: 'media',
    overrideAccess: true,
    data: { alt },
    filePath: path.join(bilder, datei),
  })
  return neu.id as number
}

/* Die Arrays werden mit ihren IDs zurückgeschrieben, damit Payload die
   vorhandenen Zeilen aktualisiert statt neue anzulegen. */
const fahrer = (team.drivers ?? []) as Record<string, any>[]
const eugen = fahrer.findIndex((f) => String(f.name ?? '').trim() === 'Eugen Tomm')
if (eugen === -1) {
  payload.logger.error('Am Eintrag steht kein Fahrer „Eugen Tomm" — abgebrochen, ohne etwas zu ändern.')
  process.exit(1)
}

const fahrzeuge = (team.vehicles ?? []) as Record<string, any>[]
/* Alle neun Bilder zeigen den Evo, keines den BMW 328i. */
const evo = fahrzeuge.findIndex((f) => String(f.model ?? '').includes('Evo'))
if (evo === -1) {
  payload.logger.error('Am Eintrag steht kein Fahrzeug mit „Evo" im Modell — abgebrochen, ohne etwas zu ändern.')
  process.exit(1)
}

/* Nichts überschreiben, was im Backend schon gepflegt ist. */
const vorhandenesHauptbild = team.mainImage != null
const vorhandeneGalerie = Array.isArray(team.gallery) && team.gallery.length > 0
const vorhandenesFahrerfoto = fahrer[eugen]?.photo != null
const vorhandenesFahrzeugfoto = fahrzeuge[evo]?.photo != null

if (!vorhandenesFahrerfoto) fahrer[eugen] = { ...fahrer[eugen], photo: await medium('cockpit') }
if (!vorhandenesFahrzeugfoto) fahrzeuge[evo] = { ...fahrzeuge[evo], photo: await medium('seitlich') }

const hauptbild = vorhandenesHauptbild ? undefined : await medium('flamme')
const galerie = vorhandeneGalerie
  ? undefined
  : [
      { image: await medium('tribuene') },
      { image: await medium('landschaft') },
      { image: await medium('heck') },
      { image: await medium('ausfahrt') },
      { image: await medium('startaufstellung') },
      { image: await medium('boxengasse') },
    ]

const uebersprungen = [
  vorhandenesHauptbild ? 'Hauptbild' : null,
  vorhandeneGalerie ? 'Galerie' : null,
  vorhandenesFahrerfoto ? 'Fahrerfoto' : null,
  vorhandenesFahrzeugfoto ? 'Fahrzeugfoto' : null,
].filter(Boolean)

const nachtrag = [
  `${MARKE}:`,
  '',
  '- Neun Fotos eingebaut: Hauptbild (Stichflamme am Kurvenausgang), sechs in der Galerie, eins am Fahrer (Cockpit) und eins am Evo (Seitenansicht). Alle neun zeigen den Mitsubishi Evo, keines den BMW 328i — deshalb hat nur der Evo ein Fahrzeugfoto. Dass auf allen Bildern Eugen Tomm selbst am Steuer sitzt, steht im Fragebogen; das Cockpitbild nennt ihn deshalb beim Namen. Ein Teamlogo war nicht dabei.',
  uebersprungen.length > 0
    ? `- NICHT ANGERÜHRT, weil dort schon etwas stand: ${uebersprungen.join(', ')}.`
    : null,
  '- VERÖFFENTLICHT, so von Marco entschieden, nachdem die Bilder da waren.',
  '',
  'BILDNACHWEIS — BITTE KLÄREN: Alle neun Dateien tragen das Wasserzeichen „JAPSite" am unteren Rand. Der Fragebogen nennt als Nachweis dagegen „Bilder wurden teilweise von Vivenlizeran gemacht". Das passt nicht zusammen. Die Nutzungsrechte hat das Team im Formular bestätigt, aber falls eine Namensnennung vereinbart ist, gehört sie als Bildunterschrift an die betroffenen Bilder. Bisher steht an keinem eine.',
  '',
  'ZWEI BILDER ZEIGEN GRIDGIRLS (Startaufstellung im Regen und Boxengasse im Regen). Beide sind Aufnahmen von der German Time Attack Masters und kamen so vom Team. Wenn sie nicht auf die Seite sollen, in der Galerie je ein Klick zum Entfernen.',
  '',
  'DIE BEIDEN PUNKTE VON DER ANLAGE BLEIBEN OFFEN: kein Batteriemodell bei beiden Fahrzeugen, und die Renntermine aus dem Bogen liegen alle in der Vergangenheit. Siehe unten.',
  '',
  '--- Notiz vom 05.11.2026 (Stand damals) ---',
  '',
]
  .filter((zeile) => zeile !== null)
  .join('\n')

await payload.update({
  collection: 'teams',
  id: team.id,
  overrideAccess: true,
  data: {
    published: true,
    drivers: fahrer,
    vehicles: fahrzeuge,
    ...(hauptbild ? { mainImage: hauptbild } : {}),
    ...(galerie ? { gallery: galerie } : {}),
    internalNote: nachtrag + String(team.internalNote ?? ''),
  } as never,
})

payload.logger.info(
  `AHG Racing (ID ${team.id}) aktualisiert und veröffentlicht: ${
    hauptbild ? 'Hauptbild' : 'Hauptbild unverändert'
  }, ${galerie ? `${galerie.length} Bilder in der Galerie` : 'Galerie unverändert'}, Foto am Fahrer und am Evo.`,
)
if (uebersprungen.length > 0) {
  payload.logger.warn(`Nicht angerührt, weil dort schon etwas stand: ${uebersprungen.join(', ')}.`)
}
payload.logger.warn(
  'Bildnachweis prüfen: Die Dateien tragen das Wasserzeichen „JAPSite", der Fragebogen nennt „Vivenlizeran". Steht in der internen Notiz.',
)
process.exit(0)
