import path from 'path'
import { fileURLToPath } from 'url'
import { buildConfig } from 'payload'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { de } from '@payloadcms/translations/languages/de'
import { nodemailerAdapter } from '@payloadcms/email-nodemailer'
import sharp from 'sharp'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { Categories } from './collections/Categories'
import { Coupons } from './collections/Coupons'
import { Invoices } from './collections/Invoices'
import { Products } from './collections/Products'
import { Dealers } from './collections/Dealers'
import { DealerAccounts } from './collections/DealerAccounts'
import { DealerFiles } from './collections/DealerFiles'
import { CommissionConflicts } from './collections/CommissionConflicts'
import { CommissionStatements } from './collections/CommissionStatements'
import { Quotes } from './collections/Quotes'
import { Teams } from './collections/Teams'
import { Events } from './collections/Events'
import { Posts } from './collections/Posts'
import { Pages } from './collections/Pages'
import { Orders } from './collections/Orders'
import { Home } from './globals/Home'
import { SiteSettings } from './globals/SiteSettings'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  admin: {
    user: Users.slug,
    /* Das Backend ist immer dunkel. Ohne diese Zeile gilt die Payload-Voreinstellung
       'all': dann sucht die Oberflaeche ein Cookie `payload-theme` und faellt, wenn
       keins da ist, auf die Betriebssystem-Einstellung des jeweiligen Rechners
       zurueck — das Backend sah deshalb je nach Geraet hell oder dunkel aus.
       Mit 'dark' entfaellt auch die Auswahl Automatisch/Hell/Dunkel im Benutzerkonto. */
    theme: 'dark',
    importMap: { baseDir: path.resolve(dirname) },
    meta: {
      titleSuffix: ' · Bulltron Race',
      icons: [{ rel: 'icon', type: 'image/png', url: '/admin/favicon.png' }],
    },
    /* Anmeldeseite und Kopfzeile tragen das Bulltron-Race-Logo statt des
       Payload-Zeichens. Die Pfade sind relativ zu importMap.baseDir (src). */
    components: {
      graphics: {
        Logo: '/components/admin/Logo#Logo',
        Icon: '/components/admin/Icon#Icon',
      },
      /* Offene Dublettenmeldungen stehen oben im Dashboard. Gibt es keine,
         rendert der Baustein nichts — siehe components/admin/Dublettenmeldungen. */
      beforeDashboard: [
        '/components/admin/Dublettenmeldungen#Dublettenmeldungen',
        '/components/admin/HaendlerZugaenge#HaendlerZugaenge',
        '/components/admin/CashbackUebersicht#CashbackUebersicht',
      ],
    },
  },
  collections: [
    Products,
    Categories,
    Coupons,
    Dealers,
    DealerAccounts,
    DealerFiles,
    CommissionConflicts,
    CommissionStatements,
    Quotes,
    Teams,
    Events,
    Posts,
    Orders,
    Invoices,
    Pages,
    Media,
    Users,
  ],
  globals: [Home, SiteSettings],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db: sqliteAdapter({
    client: { url: process.env.DATABASE_URI || 'file:./bulltron.db' },
    // In der Entwicklung schreibt Payload Schemaänderungen direkt in die
    // Datenbank. In der Produktion ist das abgeschaltet — dort zählen die
    // Migrationen in src/migrations, die beim Containerstart laufen.
    push: process.env.NODE_ENV !== 'production',
  }),
  sharp,
  /* E-Mail-Versand für die Bestellbestätigung.
     Ohne SMTP_HOST bleibt der Adapter aus; Payload schreibt Mails dann nur ins
     Protokoll. Das ist Absicht — die Entwicklungsumgebung soll nichts an echte
     Adressen schicken. Auf der Live-Instanz muss der Zugang gesetzt sein, sonst
     geht die nach § 312i BGB und nach den eigenen AGB zugesagte Bestätigung
     nicht raus. */
  ...(process.env.SMTP_HOST
    ? {
        email: nodemailerAdapter({
          defaultFromAddress: process.env.MAIL_FROM || '',
          defaultFromName: process.env.MAIL_FROM_NAME || 'BULLTRON RACE',
          transportOptions: {
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT || 587),
            // 465 spricht von Anfang an TLS, 587 handelt es über STARTTLS aus.
            secure: Number(process.env.SMTP_PORT || 587) === 465,
            auth: process.env.SMTP_USER
              ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
              : undefined,
          },
        }),
      }
    : {}),
  // Das Backend läuft ausschließlich auf Deutsch.
  i18n: { supportedLanguages: { de }, fallbackLanguage: 'de' },
  upload: { limits: { fileSize: 10_000_000 } },
})
