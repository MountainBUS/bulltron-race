/**
 * Trägt den Händlerbereich in den Footer ein — einmalig auf einer bestehenden
 * Instanz.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/navigation-haendlerbereich.ts
 *
 * Mehrfach ausführbar: Ein vorhandener Eintrag wird nicht verdoppelt.
 *
 * NUR IN DEN FOOTER, NICHT IN DIE HAUPTNAVIGATION. Der Händlerbereich geht die
 * meisten Besucher nichts an; in der Kopfzeile nähme er den Platz der
 * Produktwege ein. Im Footer sucht ihn, wer ihn braucht — so machen es andere
 * Shops mit Fachhandelszugängen auch.
 */
import { getPayload } from 'payload'
import config from '../payload.config'

const payload = await getPayload({ config })
const settings = (await payload.findGlobal({ slug: 'site-settings', depth: 0 })) as Record<string, any>

const footer: Array<Record<string, any>> = Array.isArray(settings.footerColumns)
  ? settings.footerColumns.map((spalte: Record<string, any>) => ({
      ...spalte,
      links: Array.isArray(spalte.links) ? [...spalte.links] : spalte.links,
    }))
  : []

let geaendert = false
for (const spalte of footer) {
  if (spalte?.title !== 'Service' || !Array.isArray(spalte.links)) continue
  if (spalte.links.some((link: Record<string, any>) => link?.url === '/haendlerbereich')) continue
  spalte.links.push({ label: 'Händlerbereich', url: '/haendlerbereich' })
  geaendert = true
  payload.logger.info('Footer: Händlerbereich ergänzt')
}

if (!geaendert) {
  payload.logger.info('Der Footer führt den Händlerbereich bereits — nichts zu tun.')
  process.exit(0)
}

await payload.updateGlobal({
  slug: 'site-settings',
  overrideAccess: true,
  data: { footerColumns: footer } as never,
})

payload.logger.info('Gespeichert.')
process.exit(0)
