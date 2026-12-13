import React from 'react'
import type { Media, Product, SiteSetting } from '../payload-types'
import { mediaUrl } from './media'

/**
 * Strukturierte Daten (JSON-LD) fuer die Seiten des Shops.
 *
 * WARUM DIESE DATEI. Vorher trugen nur die Produktseite und der Blogbeitrag
 * eigene strukturierte Daten; die Kategorieseiten — also genau die Seiten, die
 * bei Google auf die Kategoriebegriffe ranken — hatten gar keine, obwohl sie
 * Brotkrumen, eine Produktliste und einen FAQ-Abschnitt im Markup haben. Diese
 * Datei baut die Knoten an einer Stelle, damit jede Seite dieselbe Firma,
 * dieselbe Marke und dieselben Angaben nennt.
 *
 * AUFBAU. Jede Seite gibt einen @graph aus. Die Firma und die Website stehen
 * einmal im Layout und bekommen eine feste @id; die Seitenknoten verweisen mit
 * { '@id': ... } darauf, statt die Firma zu wiederholen. Google fasst die
 * Knoten einer Seite ueber diese Verweise zusammen.
 *
 * WAS HIER NICHT STEHT. Keine Bewertungen (aggregateRating, review): es gibt
 * keine erhobenen Kundenbewertungen, und erfundene waeren nicht nur wertlos,
 * sondern ein Verstoss gegen Googles Richtlinien. Kein priceValidUntil: eine
 * Preiszusage bis zu einem Datum hat niemand gegeben.
 */

export const basisUrl = () => process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'

export const absolut = (pfad: string) => new URL(pfad, basisUrl()).toString()

/** Feste Kennungen, damit Seitenknoten auf Firma und Website verweisen koennen. */
export const idFirma = () => `${basisUrl()}/#organisation`
export const idWebsite = () => `${basisUrl()}/#website`

type Knoten = Record<string, unknown>

/** Entfernt leere Felder, damit kein `"telephone": null` im Markup landet. */
const sauber = (knoten: Knoten): Knoten =>
  Object.fromEntries(Object.entries(knoten).filter(([, wert]) => wert !== undefined && wert !== null && wert !== ''))

/* ------------------------------------------------------------------ */
/* Firma und Website — stehen einmal im Layout                          */
/* ------------------------------------------------------------------ */

export const firmaKnoten = (settings: SiteSetting): Knoten => {
  const logo = mediaUrl(settings.logo as Media | number | null | undefined, 'card')

  return sauber({
    '@type': 'Organization',
    '@id': idFirma(),
    name: settings.siteName ?? 'BULLTRON RACE',
    url: absolut('/'),
    logo: logo ? absolut(logo) : undefined,
    /* Die Marke gehoert der BULLTRON GmbH, Verkaeufer und Betreiber ist die
       ProVerDa GmbH. legalName nennt deshalb den Betreiber, name die Marke —
       so steht es auch im Impressum und im Hinweis auf den Verkaeufer. */
    legalName: settings.companyName ?? undefined,
    telephone: settings.phone ?? undefined,
    email: settings.email ?? undefined,
    vatID: settings.vatId ?? undefined,
    address: settings.street
      ? sauber({
          '@type': 'PostalAddress',
          streetAddress: settings.street,
          postalCode: settings.postalCode ?? undefined,
          addressLocality: settings.city ?? undefined,
          addressCountry: 'DE',
        })
      : undefined,
  })
}

export const websiteKnoten = (settings: SiteSetting): Knoten =>
  sauber({
    '@type': 'WebSite',
    '@id': idWebsite(),
    name: settings.siteName ?? 'BULLTRON RACE',
    url: absolut('/'),
    inLanguage: 'de-DE',
    publisher: { '@id': idFirma() },
  })

/* ------------------------------------------------------------------ */
/* Seitenknoten                                                         */
/* ------------------------------------------------------------------ */

/**
 * Brotkrumen. Die Stufen sind dieselben, die das Markup als `nav.crumbs`
 * zeigt — die letzte Stufe ohne Link, weil sie die aktuelle Seite ist.
 */
export const brotkrumenKnoten = (stufen: { name: string; pfad?: string }[]): Knoten => ({
  '@type': 'BreadcrumbList',
  itemListElement: stufen.map((stufe, i) =>
    sauber({
      '@type': 'ListItem',
      position: i + 1,
      name: stufe.name,
      item: stufe.pfad ? absolut(stufe.pfad) : undefined,
    }),
  ),
})

/**
 * FAQ. Nur aufrufen, wenn die Kategorie wirklich Fragen gepflegt hat —
 * ein leeres FAQPage-Objekt waere eine Angabe ohne Inhalt.
 */
export const fragenKnoten = (faq: { question: string; answer: string }[]): Knoten => ({
  '@type': 'FAQPage',
  mainEntity: faq.map((eintrag) => ({
    '@type': 'Question',
    name: eintrag.question,
    acceptedAnswer: { '@type': 'Answer', text: eintrag.answer },
  })),
})

/**
 * Die Produktliste einer Kategorieseite. Bewusst nur Verweise auf die
 * Produktseiten: deren vollstaendige Product-Daten stehen dort, und eine
 * zweite, kuerzere Fassung derselben Produkte waere eine Dublette.
 */
export const produktListeKnoten = (produkte: Pick<Product, 'title' | 'slug'>[]): Knoten => ({
  '@type': 'ItemList',
  numberOfItems: produkte.length,
  itemListElement: produkte.map((produkt, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: produkt.title,
    url: absolut(`/produkte/${produkt.slug}`),
  })),
})

/* ------------------------------------------------------------------ */
/* Angaben zum Angebot — Versand und Ruecksendung                       */
/* ------------------------------------------------------------------ */

/**
 * Versandangaben aus den Einstellungen.
 *
 * Die Lieferlaender kommen aus `shippingCountries` und nicht aus einer Liste
 * im Code: im Shop ist derzeit nur Deutschland bestellbar, alles andere laeuft
 * ueber die Versandanfrage. Ein hier behauptetes Lieferland, in das niemand
 * bestellen kann, waere eine falsche Angabe.
 */
export const versandKnoten = (settings: SiteSetting): Knoten | undefined => {
  const laender = (settings.shippingCountries ?? []).map((land) => land?.code).filter(Boolean) as string[]
  if (laender.length === 0 || typeof settings.shippingCost !== 'number') return undefined

  const von = settings.deliveryDaysMin
  const bis = settings.deliveryDaysMax

  return sauber({
    '@type': 'OfferShippingDetails',
    shippingRate: {
      '@type': 'MonetaryAmount',
      value: settings.shippingCost.toFixed(2),
      currency: 'EUR',
    },
    shippingDestination: laender.map((code) => ({ '@type': 'DefinedRegion', addressCountry: code })),
    /* Nur wenn im Backend wirklich eine Lieferzeit hinterlegt ist. Die Felder
       duerfen leer bleiben, dann wird auch keine zugesagt. */
    deliveryTime:
      typeof von === 'number' && typeof bis === 'number'
        ? {
            '@type': 'ShippingDeliveryTime',
            transitTime: { '@type': 'QuantitativeValue', minValue: von, maxValue: bis, unitCode: 'DAY' },
          }
        : undefined,
  })
}

/**
 * Ruecksendebedingungen, wortgetreu aus der Widerrufsbelehrung in den AGB:
 * vierzehn Tage, und „Sie tragen die unmittelbaren Kosten der Ruecksendung der
 * Waren." Deshalb ReturnShippingFees und nicht FreeReturn. Einen Betrag nennt
 * die Belehrung nicht — wegen der Gefahrgutvorschriften wird der Versandweg
 * einzeln abgestimmt —, also steht hier auch keiner.
 */
export const ruecksendeKnoten = (settings: SiteSetting): Knoten | undefined => {
  const laender = (settings.shippingCountries ?? []).map((land) => land?.code).filter(Boolean) as string[]
  if (laender.length === 0) return undefined

  return {
    '@type': 'MerchantReturnPolicy',
    applicableCountry: laender,
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: 14,
    returnMethod: 'https://schema.org/ReturnByMail',
    returnFees: 'https://schema.org/ReturnShippingFees',
  }
}

/* ------------------------------------------------------------------ */
/* Ausgabe                                                              */
/* ------------------------------------------------------------------ */

/**
 * Gibt einen @graph als `<script type="application/ld+json">` aus.
 *
 * `dangerouslySetInnerHTML` ist hier der vorgesehene Weg: React wuerde den
 * JSON-Text sonst escapen und Google bekaeme kein gueltiges JSON. Die Werte
 * stammen aus dem eigenen Backend und gehen durch JSON.stringify; zusaetzlich
 * wird `<` maskiert, damit ein Inhalt mit „</script>" das Element nicht
 * vorzeitig schliessen kann.
 */
export const JsonLd = ({ knoten }: { knoten: Knoten[] }) => {
  const text = JSON.stringify({ '@context': 'https://schema.org', '@graph': knoten }).replace(/</g, '\\u003c')
  return React.createElement('script', {
    type: 'application/ld+json',
    dangerouslySetInnerHTML: { __html: text },
  })
}
