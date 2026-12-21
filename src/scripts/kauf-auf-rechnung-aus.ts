import { getPayload } from 'payload'
import config from '../payload.config'
import { schalter } from '../lib/skript-schalter'

/**
 * Nimmt allen Händlerkonten den Kauf auf Rechnung.
 *
 *   node_modules/.bin/payload run src/scripts/kauf-auf-rechnung-aus.ts
 *       Zeigt, bei wem der Haken steht. Es wird nichts geändert.
 *
 *   KAUF_AUF_RECHNUNG_AUS=1 node_modules/.bin/payload run …
 *       Nimmt den Haken heraus.
 *
 * WARUM. Am 21.12.2026 entschieden: Der Kauf auf Rechnung wird vorerst
 * niemandem angeboten. Die Funktion bleibt im Code und lässt sich später je
 * Konto wieder freischalten — im Backend unter Shop → Händlerkonten.
 *
 * WAS DAS SKRIPT NICHT ANFASST: bestehende Bestellungen und Rechnungen. Eine
 * Bestellung, die auf Rechnung aufgegeben wurde, bleibt offen und wird
 * bezahlt wie bisher; der Haken steuert nur, ob der Weg künftig angeboten
 * wird.
 *
 * Mehrfach ausführbar: Wo der Haken schon draussen ist, passiert nichts.
 */

const ausfuehren = schalter('ausfuehren', 'KAUF_AUF_RECHNUNG_AUS')

const payload = await getPayload({ config })

const konten = await payload.find({
  collection: 'dealer-accounts',
  limit: 500,
  sort: 'companyName',
  depth: 0,
  overrideAccess: true,
})

const betroffen = (konten.docs as Record<string, any>[]).filter((k) => k.paymentOnAccount === true)

payload.logger.info('')
payload.logger.info(`${konten.docs.length} Händlerkonten im System.`)
payload.logger.info('')

if (betroffen.length === 0) {
  payload.logger.info('Bei keinem Konto steht der Haken „Kauf auf Rechnung erlaubt". Nichts zu tun.')
  process.exit(0)
}

payload.logger.info(`HAKEN STEHT BEI (${betroffen.length}):`)
const breite = Math.max(8, ...betroffen.map((k) => String(k.companyName ?? '').length))
for (const k of betroffen) {
  payload.logger.info(`  ${String(k.companyName ?? '').padEnd(breite)}  ${String(k.email ?? '')}`)
}
payload.logger.info('')

if (!ausfuehren) {
  payload.logger.info('Es wurde NICHTS geändert.')
  payload.logger.info('Zum Ausführen: KAUF_AUF_RECHNUNG_AUS=1 davorsetzen.')
  process.exit(0)
}

let geaendert = 0
let gescheitert = 0

for (const k of betroffen) {
  try {
    await payload.update({
      collection: 'dealer-accounts',
      id: k.id,
      data: { paymentOnAccount: false } as never,
      overrideAccess: true,
    })
    geaendert += 1
    payload.logger.info(`  ausgeschaltet: ${k.companyName}`)
  } catch (fehler) {
    gescheitert += 1
    payload.logger.error({ err: fehler }, `  ${k.companyName} konnte nicht geändert werden`)
  }
}

payload.logger.info('')
payload.logger.info(`Ausgeschaltet: ${geaendert} · gescheitert: ${gescheitert}`)
if (gescheitert > 0) payload.logger.warn('Die gescheiterten noch einmal versuchen oder im Backend von Hand setzen.')
process.exit(0)
