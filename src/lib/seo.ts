import type { Metadata } from 'next'
import type { Media } from '../payload-types'
import { getSiteSettings } from './payload'
import { mediaUrl } from './media'

/**
 * Baut den Open-Graph-Block für eine Seite.
 *
 * WARUM ES DEN HELFER BRAUCHT. Next führt `openGraph` aus Layout und Seite
 * nicht zusammen — setzt eine Seite den Block, ersetzt er den des Layouts
 * vollständig. Nachgemessen: Sobald eine Seite nur `images` angab, fielen
 * `og:type`, `og:locale`, `og:site_name` und `og:url` ersatzlos weg. Deshalb
 * kommen die unveränderlichen Angaben hier aus einer Hand, und jede Seite
 * ergänzt nur ihr Bild, ihren Titel und ihre Beschreibung.
 *
 * `getSiteSettings` ist mit React `cache` umhüllt, der zusätzliche Aufruf je
 * Seite kostet also keine weitere Abfrage.
 */
export const openGraphFuer = async (angaben: {
  /** Pfad der Seite, mit führendem Schrägstrich. */
  pfad: string
  /** Das Sharing-Bild der Seite. Fehlt es, greift das Standardbild aus den Einstellungen. */
  bild?: number | Media | null
  titel?: string | null
  beschreibung?: string | null
}): Promise<NonNullable<Metadata['openGraph']>> => {
  const settings = await getSiteSettings()
  const basis = process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'

  return {
    type: 'website',
    locale: 'de_DE',
    siteName: settings.siteName ?? 'BULLTRON RACE',
    url: new URL(angaben.pfad, basis).toString(),
    title: angaben.titel ?? undefined,
    description: angaben.beschreibung ?? undefined,
    images: mediaUrl(angaben.bild ?? settings.defaultSeoImage, 'hero') ?? undefined,
  }
}
