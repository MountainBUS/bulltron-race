import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/admin',
          '/warenkorb',
          '/kasse',
          '/bestellung',
          '/shop/api',
          /* Der Händlerbereich und alles darunter: Anmeldung, Registrierung,
             Downloads und die Passwortseite. Die Seiten tragen ohnehin
             `noindex`, aber eine Adresse mit einem Token darin soll gar nicht
             erst abgerufen werden. */
          '/haendlerbereich',
          /* Die Dateien des Downloadbereichs. Sie antworten ohne Anmeldung mit
             403 — gecrawlt werden müssen sie trotzdem nicht. */
          '/api/dealer-files',
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  }
}
