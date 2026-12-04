/**
 * Trägt den Blog in Navigation und Footer ein — einmalig auf einer
 * bestehenden Instanz.
 *
 * Hintergrund wie bei navigation-teams.ts und navigation-veranstaltungen.ts:
 * Navigation und Footer sind gepflegte Inhalte, keine Struktur. Sie stehen im
 * Seed, und der Seed läuft auf einer laufenden Instanz nicht noch einmal — er
 * würde alle Inhalte löschen. Dieses Skript ergänzt deshalb nur die beiden
 * fehlenden Einträge und lässt alles andere unangetastet.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/navigation-blog.ts
 *
 * Mehrfach ausführbar: bereits vorhandene Einträge werden nicht verdoppelt.
 *
 * ERST AUSFÜHREN, WENN EIN BEITRAG FREIGEGEBEN IST. Die Übersicht trägt ohne
 * Beiträge nur einen Hinweis — ein Menüpunkt, der auf eine leere Seite führt,
 * ist schlechter als keiner.
 */
import { getPayload } from 'payload'
import config from '../payload.config'

const payload = await getPayload({ config })

const beitraege = await payload.find({
  collection: 'posts',
  where: { published: { equals: true } },
  limit: 1,
  overrideAccess: true,
})
if (beitraege.totalDocs === 0) {
  payload.logger.warn(
    'Es ist noch kein Beitrag freigegeben. Der Menüpunkt würde auf eine leere Übersicht führen — abgebrochen, ohne etwas zu ändern.',
  )
  process.exit(1)
}

const settings = (await payload.findGlobal({ slug: 'site-settings', depth: 0 })) as Record<string, any>

const hauptnavigation: Array<{ label: string; url: string }> = Array.isArray(settings.mainNav)
  ? [...settings.mainNav]
  : []

let geaendert = false

if (!hauptnavigation.some((eintrag) => eintrag?.url === '/blog')) {
  /* Hinter die Termine, also an das Ende der inhaltlichen Punkte und vor
     alles, was zum Kaufen gehört. */
  const position = hauptnavigation.findIndex((eintrag) => eintrag?.url === '/veranstaltungen')
  const neu = { label: 'Blog', url: '/blog' }
  if (position >= 0) hauptnavigation.splice(position + 1, 0, neu)
  else hauptnavigation.push(neu)
  geaendert = true
  payload.logger.info('Hauptnavigation: Blog ergänzt')
}

const footer: Array<Record<string, any>> = Array.isArray(settings.footerColumns)
  ? settings.footerColumns.map((spalte: Record<string, any>) => ({
      ...spalte,
      links: Array.isArray(spalte.links) ? [...spalte.links] : spalte.links,
    }))
  : []
for (const spalte of footer) {
  if (spalte?.title !== 'Service' || !Array.isArray(spalte.links)) continue
  if (spalte.links.some((link: Record<string, any>) => link?.url === '/blog')) continue
  const position = spalte.links.findIndex((link: Record<string, any>) => link?.url === '/veranstaltungen')
  const neu = { label: 'Blog', url: '/blog' }
  if (position >= 0) spalte.links.splice(position + 1, 0, neu)
  else spalte.links.push(neu)
  geaendert = true
  payload.logger.info('Footer: Blog ergänzt')
}

if (!geaendert) {
  payload.logger.info('Navigation und Footer führen den Blog bereits — nichts zu tun.')
  process.exit(0)
}

await payload.updateGlobal({
  slug: 'site-settings',
  overrideAccess: true,
  data: { mainNav: hauptnavigation, footerColumns: footer } as never,
})

payload.logger.info('Gespeichert.')
process.exit(0)
