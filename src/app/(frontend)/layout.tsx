import React from 'react'
import type { Metadata, Viewport } from 'next'
import './globals.css'
import { CartProvider } from '../../components/CartProvider'
import { Header } from '../../components/Header'
import { Footer } from '../../components/Footer'
import { getSiteSettings } from '../../lib/payload'
import { mediaUrl } from '../../lib/media'
import { shopEnabled } from '../../lib/shop'
import { Einwilligung } from '../../components/Einwilligung'
import { messId } from '../../lib/messung'
import { preisSicht } from '../../lib/haendler-anzeige'
import { HaendlerLeiste } from '../../components/HaendlerLeiste'
import { JsonLd, firmaKnoten, websiteKnoten } from '../../lib/strukturierte-daten'

export const viewport: Viewport = {
  themeColor: '#12171a',
  width: 'device-width',
  initialScale: 1,
}

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings()
  const base = process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'

  return {
    metadataBase: new URL(base),
    title: {
      default: `${settings.siteName ?? 'BULLTRON RACE'} — ${settings.tagline ?? ''}`.trim(),
      template: `%s · ${settings.siteName ?? 'BULLTRON RACE'}`,
    },
    description: settings.defaultSeoDescription ?? undefined,
    openGraph: {
      type: 'website',
      locale: 'de_DE',
      url: base,
      siteName: settings.siteName ?? 'BULLTRON RACE',
      images: mediaUrl(settings.defaultSeoImage, 'hero') ?? undefined,
    },
    /* Ohne diese Angabe setzt Next „summary" — eine kleine quadratische Karte.
       Die Sharing-Bilder sind querformatig, deshalb die grosse Karte. Fehlt an
       einer Seite das Bild, fällt die Darstellung von selbst auf die kleine
       Karte zurück. */
    twitter: { card: 'summary_large_image' },
    /* Favicon. Die Dateien liegen unter public/ und stammen alle aus
       public/marke.svg — derselben Bildmarke, die Kopf und Fuß der Seite
       tragen (LogoMark in components/Icons.tsx) und die auch das Backend in
       der Kopfzeile zeigt. Gefüllt statt umrissen, weil die Kontur bei 16
       Pixeln verschwindet; der Blitz ist ausgespart, damit die Marke auf
       hellen wie auf dunklen Browserleisten sitzt.

       apple-touch-icon.png ist die Ausnahme mit eigenem Hintergrund: Apple
       ersetzt Transparenz durch Schwarz, deshalb dort die dunkle Hausfarbe
       und Luft am Rand. */
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: '16x16 32x32 48x48' },
        { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
        { url: '/icon-512.png', type: 'image/png', sizes: '512x512' },
      ],
      apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
    },
    robots: { index: true, follow: true },
  }
}

const fallbackNav = [
  { label: 'Produkte', url: '/produkte' },
  { label: 'Motorsport', url: '/motorsportbatterien' },
  { label: 'Rennsport', url: '/rennsportbatterien' },
  { label: 'Motorrad', url: '/motorradbatterien' },
]

export default async function FrontendLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSiteSettings()
  /* Hängt an der Sitzung. Die Seiten darunter sind ohnehin dynamisch. */
  const { haendler, steuersatz } = await preisSicht()

  // Ohne Shop führen Warenkorb und Kasse ins Leere — Links raus.
  const shopPfade = ['/warenkorb', '/kasse', '/bestellung']
  const sichtbar = (url: string) => shopEnabled || !shopPfade.includes(url)

  const nav = (settings.mainNav ?? [])
    .filter((item) => sichtbar(item.url))
    .map((item) => ({ label: item.label, url: item.url }))

  const columns = (settings.footerColumns ?? []).map((column) => ({
    title: column.title,
    links: (column.links ?? [])
      .filter((link) => sichtbar(link.url))
      .map((link) => ({ label: link.label, url: link.url })),
  }))

  return (
    <html lang="de">
      <body>
        {/* Firma und Website stehen einmal fuer die ganze Seite. Die
            Seitenknoten (Kategorie, Produkt, Beitrag) verweisen ueber die
            feste @id darauf, statt die Firma zu wiederholen. */}
        <JsonLd knoten={[firmaKnoten(settings), websiteKnoten(settings)]} />

        <CartProvider>
          <div className="page-wrap">
            <a className="skip-link" href="#inhalt">
              Zum Inhalt springen
            </a>

            {haendler ? <HaendlerLeiste haendler={haendler} steuersatz={steuersatz} /> : null}

            <Header
              siteName={settings.siteName ?? 'BULLTRON RACE'}
              logoUrl={mediaUrl(settings.logo, 'card')}
              nav={nav.length > 0 ? nav : fallbackNav}
              ctaLabel={settings.headerCtaLabel}
              ctaUrl={settings.headerCtaUrl}
              announcement={settings.announcement}
            />

            <main id="inhalt">{children}</main>

            <Footer
              siteName={settings.siteName ?? 'BULLTRON RACE'}
              logoUrl={mediaUrl(settings.footerLogo ?? settings.logo, 'card')}
              tagline={settings.tagline}
              about={settings.footerText}
              columns={columns}
              contact={{
                company: settings.companyName,
                street: settings.street,
                postalCode: settings.postalCode,
                city: settings.city,
                phone: settings.phone,
                mobile: settings.mobile,
                email: settings.email,
                hours: settings.openingHours,
              }}
              copyright={settings.copyright}
              paymentNote={settings.paymentNote}
              /* Für einen angemeldeten Händler stimmt „inkl. gesetzlicher
                 MwSt." nicht — er sieht überall Nettopreise. Eine falsche
                 Preisangabe im Fuß wäre eine Preisangabe zu viel. */
              priceNote={
                haendler
                  ? `Händlerpreise, alle Beträge netto zzgl. ${steuersatz} % Umsatzsteuer und Versandkosten.`
                  : settings.legal?.priceNote
              }
            />
          </div>

          {/* Steht bewusst ausserhalb von .page-wrap: Das Banner legt sich
              ueber die Seite und soll nicht in deren Raster geraten. Ohne
              gesetzte Mess-ID rendert es nichts. Der Wert wird hier, im
              Server-Baustein, zur Laufzeit gelesen — siehe lib/messung.ts. */}
          <Einwilligung messId={messId()} />
        </CartProvider>
      </body>
    </html>
  )
}
