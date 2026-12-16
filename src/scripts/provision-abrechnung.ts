import { getPayload } from 'payload'
import config from '../payload.config'
import { istBezahlt, provisionBetrag } from '../lib/unterhaendler'
import { schalter, wert as schalterWert } from '../lib/skript-schalter'

/**
 * Die Jahresabrechnung der Provision.
 *
 *   node_modules/.bin/payload run src/scripts/provision-abrechnung.ts
 *       Rechnet das zuletzt abgeschlossene Jahr und legt je Händler einen
 *       Entwurf an. Mehrfach ausführbar: Ein Entwurf wird neu gerechnet.
 *
 *   ... --jahr 2026   (unter `payload run`: PROVISION_JAHR=2026)
 *       Ein anderes Jahr.
 *
 *   ... --festschreiben   (unter `payload run`: PROVISION_FESTSCHREIBEN=1)
 *       Setzt die gerechneten Abrechnungen danach auf „festgeschrieben".
 *       Ab dann rührt sie kein weiterer Lauf mehr an.
 *
 * WAS GEZÄHLT WIRD. Bestellungen mit hinterlegter Provision, deren Datum im
 * Jahr liegt und deren Stand als bezahlt gilt: bezahlt, in Bearbeitung,
 * versendet. Offene Rechnungen zählen nicht — Provision auf Geld, das noch
 * nicht da ist, wäre ein Vorschuss. Storniert und erstattet fallen heraus.
 *
 * WOHER DER SATZ KOMMT. Aus der Bestellung, nicht aus dem heute geltenden
 * Satz des Unterhändlers. Hat ein Händler den Satz im Lauf des Jahres
 * geändert, entstehen für denselben Unterhändler zwei Zeilen — eine je Satz.
 * Das ist die ehrliche Darstellung: Beide galten, jeder für seinen Zeitraum.
 *
 * GERUNDET WIRD EINMAL JE ZEILE, nicht je Bestellung. Zur Kontrolle wird die
 * Summe der an den Bestellungen festgeschriebenen Beträge gegengerechnet; eine
 * Abweichung von mehr als zwei Cent wird gemeldet.
 *
 * KEINE UMSATZSTEUER. Eine Provision ist eine steuerbare Leistung des Händlers
 * an den Shop. Ob daraus eine Gutschrift nach § 14 Abs. 2 UStG wird, eine
 * Eigenrechnung des Händlers oder bei ausländischen Händlern eine Abrechnung
 * ohne Steuer — das gehört vor der ersten Auszahlung auf den Tisch der
 * Steuerberatung. Hier steht ein Nettobetrag und sonst nichts.
 */

/* `payload run` reicht Argumente nicht an das Skript durch, deshalb liest
   jeder Schalter auch eine Umgebungsvariable:
     PROVISION_JAHR=2026 PROVISION_FESTSCHREIBEN=1 node_modules/.bin/payload run … */
const festschreiben = schalter('festschreiben', 'PROVISION_FESTSCHREIBEN')
const jahrAngabe = schalterWert('jahr', 'PROVISION_JAHR')
const jahr = Number(jahrAngabe ?? new Date().getFullYear() - 1)

if (!Number.isInteger(jahr) || jahr < 2020 || jahr > 2100) {
  console.error(`Unbrauchbares Jahr: ${jahrAngabe}`)
  process.exit(1)
}

const payload = await getPayload({ config })

const euro = (wert: number): string =>
  new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(wert)

/* --------------------------------------------------------- Einsammeln --- */

const bestellungen = await payload.find({
  collection: 'orders',
  where: {
    commissionParent: { exists: true },
    createdAt: {
      greater_than_equal: `${jahr}-01-01T00:00:00.000Z`,
      less_than: `${jahr + 1}-01-01T00:00:00.000Z`,
    },
  },
  limit: 20000,
  depth: 0,
  sort: 'createdAt',
  overrideAccess: true,
})

type Zeile = {
  subId: number
  percent: number
  base: number
  orderCount: number
  /* Summe der an den Bestellungen festgeschriebenen Beträge — zur Gegenprobe. */
  summeEinzeln: number
}

/** je Händler: je Unterhändler und Satz eine Zeile. */
const nachHaendler = new Map<number, Map<string, Zeile>>()
let uebergangen = 0

for (const roh of bestellungen.docs as Record<string, any>[]) {
  if (!istBezahlt(roh.status)) {
    uebergangen += 1
    continue
  }
  const elter = typeof roh.commissionParent === 'object' ? roh.commissionParent?.id : roh.commissionParent
  const sub = typeof roh.dealerAccount === 'object' ? roh.dealerAccount?.id : roh.dealerAccount
  const satz = Number(roh.commissionPercent ?? 0)
  const grundlage = Number(roh.commissionBase ?? 0)
  if (!elter || !sub || !(satz > 0) || !(grundlage > 0)) {
    uebergangen += 1
    continue
  }

  const proHaendler = nachHaendler.get(Number(elter)) ?? new Map<string, Zeile>()
  const schluessel = `${sub}:${satz}`
  const bisher = proHaendler.get(schluessel) ?? {
    subId: Number(sub),
    percent: satz,
    base: 0,
    orderCount: 0,
    summeEinzeln: 0,
  }
  bisher.base += grundlage
  bisher.orderCount += 1
  bisher.summeEinzeln += Number(roh.commissionAmount ?? 0)
  proHaendler.set(schluessel, bisher)
  nachHaendler.set(Number(elter), proHaendler)
}

payload.logger.info('')
payload.logger.info(`Provisionsabrechnung ${jahr}`)
payload.logger.info(
  `${bestellungen.docs.length} Bestellungen mit Provision im Zeitraum, davon ${uebergangen} nicht gezählt (nicht bezahlt, storniert oder ohne Satz).`,
)
payload.logger.info('')

if (nachHaendler.size === 0) {
  payload.logger.info('Keine abzurechnende Provision. Es wurde nichts angelegt.')
  process.exit(0)
}

/* --------------------------------------------------------- Schreiben --- */

/** Namen in einem Rutsch nachschlagen, statt je Zeile einzeln. */
const namen = new Map<number, string>()
const alleKonten = await payload.find({ collection: 'dealer-accounts', limit: 2000, depth: 0, overrideAccess: true })
for (const k of alleKonten.docs as Record<string, any>[]) namen.set(Number(k.id), String(k.companyName ?? `Konto ${k.id}`))

let angelegt = 0
let erneuert = 0
let gesperrt = 0
let gesamt = 0

for (const [haendlerId, zeilenMap] of [...nachHaendler.entries()].sort((a, b) =>
  (namen.get(a[0]) ?? '').localeCompare(namen.get(b[0]) ?? '', 'de'),
)) {
  const zeilen = [...zeilenMap.values()].sort(
    (a, b) => (namen.get(a.subId) ?? '').localeCompare(namen.get(b.subId) ?? '', 'de') || a.percent - b.percent,
  )

  const lines = zeilen.map((z) => ({
    subAccount: z.subId,
    subName: namen.get(z.subId) ?? `Konto ${z.subId}`,
    orderCount: z.orderCount,
    base: Math.round(z.base * 100) / 100,
    percent: z.percent,
    amount: provisionBetrag(z.base, z.percent),
  }))
  const summe = Math.round(lines.reduce((s, l) => s + l.amount, 0) * 100) / 100
  const gegenprobe = Math.round(zeilen.reduce((s, z) => s + z.summeEinzeln, 0) * 100) / 100

  const name = namen.get(haendlerId) ?? `Konto ${haendlerId}`
  payload.logger.info(`${name}`)
  for (const l of lines) {
    payload.logger.info(
      `  ${l.subName.padEnd(28)} ${String(l.orderCount).padStart(3)} Best.  ` +
        `${euro(l.base).padStart(12)} x ${String(l.percent).replace('.', ',')} %  =  ${euro(l.amount).padStart(10)}`,
    )
  }
  payload.logger.info(`  ${''.padEnd(28)} ${''.padStart(3)}        ${''.padStart(12)}   Summe:  ${euro(summe)}`)
  if (Math.abs(summe - gegenprobe) > 0.02) {
    payload.logger.warn(
      `  Gegenprobe weicht ab: Summe der Einzelbeträge ${euro(gegenprobe)}, hier gerechnet ${euro(summe)}. Bitte ansehen.`,
    )
  }

  /* Gibt es die Abrechnung schon? Ein Entwurf wird neu gerechnet, alles
     andere bleibt unangetastet. */
  const vorhanden = await payload.find({
    collection: 'commission-statements',
    where: { year: { equals: jahr }, dealerAccount: { equals: haendlerId } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const alt = vorhanden.docs[0] as Record<string, any> | undefined

  const daten = {
    status: festschreiben ? 'festgeschrieben' : 'entwurf',
    year: jahr,
    headline: `${name} — Provision ${jahr}`,
    dealerAccount: haendlerId,
    total: summe,
    lines,
    note: [
      `Gerechnet am ${new Date().toISOString().slice(0, 10)}.`,
      'Gezählt: Bestellungen mit Stand bezahlt, in Bearbeitung oder versendet.',
      'Grundlage: Nettowarenwert ohne Umsatzsteuer, Versand und Dropshipping-Zuschlag.',
      'Der Betrag ist netto. Zur steuerlichen Behandlung sagt diese Abrechnung nichts.',
    ].join('\n'),
  }

  if (alt && alt.status !== 'entwurf') {
    gesperrt += 1
    payload.logger.warn(`  Abrechnung steht bereits auf „${alt.status}" — nicht angefasst.`)
    payload.logger.info('')
    continue
  }

  if (alt) {
    await payload.update({ collection: 'commission-statements', id: alt.id, data: daten as never, overrideAccess: true })
    erneuert += 1
  } else {
    await payload.create({ collection: 'commission-statements', data: daten as never, overrideAccess: true })
    angelegt += 1
  }
  gesamt += summe
  payload.logger.info('')
}

payload.logger.info(
  `Angelegt: ${angelegt} · neu gerechnet: ${erneuert} · unangetastet: ${gesperrt} · Summe über alle: ${euro(Math.round(gesamt * 100) / 100)}`,
)
if (!festschreiben) {
  payload.logger.info('Die Abrechnungen stehen als Entwurf. Zum Festschreiben denselben Aufruf mit PROVISION_FESTSCHREIBEN=1 davor.')
} else {
  payload.logger.warn('Festgeschrieben. Ein weiterer Lauf ändert daran nichts mehr.')
}
payload.logger.warn(
  'Vor der Auszahlung klären, wie die Provision abgerechnet wird — Gutschrift, Eigenrechnung oder ohne Steuer. Hier steht nur der Nettobetrag.',
)
process.exit(0)
