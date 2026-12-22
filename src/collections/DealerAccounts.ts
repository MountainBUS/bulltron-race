import type { CollectionConfig, Field } from 'payload'
import { APIError } from 'payload'
import { eigenesKonto, istAdmin } from '../access'

/**
 * Händlerkonten — der Zugang zum Händlerbereich.
 *
 * EIGENE SAMMLUNG, NICHT `users`. Das Backend meldet seine Benutzer über die
 * Sammlung `users` an (admin.user in der Konfiguration). Läge ein Händlerkonto
 * dort, hinge der Ausschluss vom Backend allein an einer Zugriffsregel — ein
 * Fehler darin, und ein Händler stünde in der Verwaltung. In einer eigenen
 * Sammlung kann Payload das Händler-Token für das Backend gar nicht erst
 * annehmen.
 *
 * ZU BEACHTEN: Payload legt für beide Sammlungen dasselbe Cookie an. Wer im
 * selben Browser als Händler angemeldet ist und sich dann im Backend anmeldet,
 * verliert die Händler-Sitzung und umgekehrt. Für den Betrieb unerheblich, beim
 * Ausprobieren aber verwirrend — dafür ein zweites Browserfenster nehmen.
 *
 * FREIGABE VON HAND. Registrieren kann sich jeder; angemeldet wird erst, wenn
 * der Status auf „freigegeben" steht. Das erledigt der beforeLogin-Haken weiter
 * unten, nicht die Oberfläche: Ein nicht freigegebenes Konto soll auch über die
 * Schnittstelle keine Sitzung bekommen.
 *
 * WAS DER HÄNDLER AN SICH SELBST NICHT ÄNDERN DARF: Freigabestatus, Rabattsatz,
 * Kauf auf Rechnung, Verknüpfung zum Karteneintrag und die interne Notiz. Das
 * steht als Feldrecht an den Feldern selbst — eine Regel auf der Sammlung würde
 * ihm auch das Pflegen seiner Anschrift verbieten.
 */

export const FREIGABE_OPTIONEN = [
  { label: 'Angefragt', value: 'angefragt' },
  { label: 'Freigegeben', value: 'freigegeben' },
  { label: 'Abgelehnt', value: 'abgelehnt' },
  { label: 'Gesperrt', value: 'gesperrt' },
]

export const LAND_OPTIONEN = [
  { label: 'Deutschland', value: 'DE' },
  { label: 'Österreich', value: 'AT' },
  { label: 'Schweiz', value: 'CH' },
  { label: 'Schweden', value: 'SE' },
]

/** Vorgabe für den Rabattsatz, wenn niemand etwas anderes einträgt. */
export const RABATT_VORGABE = 20

/* Felder, die nur das Backend setzen darf. `req.user` ist beim Registrieren
   leer und beim angemeldeten Händler aus der falschen Sammlung — beides
   scheitert an derselben Prüfung. */
const nurBackend = {
  create: ({ req }: { req: { user?: { collection?: string } | null } }) => req.user?.collection === 'users',
  update: ({ req }: { req: { user?: { collection?: string } | null } }) => req.user?.collection === 'users',
}

/** Eine Anschrift. Zweimal gebraucht — Rechnung und Lieferung. */
const anschrift = (name: string, label: string): Field => ({
  name,
  type: 'group',
  label,
  fields: [
    { name: 'line1', type: 'text', label: 'Straße und Hausnummer' },
    { name: 'line2', type: 'text', label: 'Adresszusatz' },
    {
      type: 'row',
      fields: [
        { name: 'postalCode', type: 'text', label: 'PLZ', admin: { width: '30%' } },
        { name: 'city', type: 'text', label: 'Ort', admin: { width: '45%' } },
        {
          name: 'country',
          type: 'select',
          label: 'Land',
          defaultValue: 'DE',
          options: LAND_OPTIONEN,
          admin: { width: '25%' },
        },
      ],
    },
  ],
})

export const DealerAccounts: CollectionConfig = {
  slug: 'dealer-accounts',
  labels: { singular: 'Händlerkonto', plural: 'Händlerkonten' },
  auth: {
    /* Sieben Tage statt der Vorgabe von einer Stunde.
       Über denselben Weg laufen die Einladungen an die Betriebe, die schon im
       System stehen: Sie bekommen eine Mail mit einem Link, über den sie ihr
       erstes Passwort setzen. Eine Stunde wäre für eine Mail, die über ein
       Wochenende liegen bleibt, zu knapp. Der Link gilt nur einmal — Payload
       setzt die Frist beim Setzen des Passworts auf „jetzt". */
    forgotPassword: { expiration: 7 * 24 * 60 * 60 * 1000 },
  },
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'companyName', 'approval', 'discountPercent'],
    group: 'Shop',
    description:
      'Zugänge zum Händlerbereich. Registrieren kann sich jeder; anmelden kann sich nur, wessen Konto hier auf „freigegeben" steht.',
    listSearchableFields: ['email', 'companyName', 'city'],
  },
  access: {
    /* Registrieren darf jeder. Was dabei gesetzt werden kann, entscheiden die
       Feldrechte weiter unten. */
    create: () => true,
    read: eigenesKonto,
    update: eigenesKonto,
    delete: istAdmin,
    /* Händlerkonten haben im Backend nichts zu suchen. Die Konfiguration
       verwendet ohnehin `users`; die Regel sagt es noch einmal ausdrücklich.
       `admin` verlangt einen Wahrheitswert, deshalb nicht `istAdmin`. */
    admin: ({ req }) => req.user?.collection === 'users',
  },
  hooks: {
    /* WANN WAR JEMAND ZULETZT DA. Ohne diese beiden Zeitstempel lässt sich
       nicht sagen, ob ein Betrieb seinen Zugang je benutzt hat — ein Konto
       besteht ab dem Anlegen, auch wenn nie jemand das Passwort gesetzt hat.
       Genau das wollte Marco am 22.12.2026 im Backend sehen.

       `firstLoginAt` wird nur einmal gesetzt und danach nie wieder angefasst:
       Es ist der Beleg, dass die Registrierung abgeschlossen wurde.

       Der Haken darf die Anmeldung nicht scheitern lassen. Schlägt das
       Schreiben fehl, kommt der Händler trotzdem hinein; die Übersicht ist
       dann für dieses Konto ungenau, mehr nicht. */
    afterLogin: [
      async ({ req, user }) => {
        try {
          const jetzt = new Date().toISOString()
          const konto = user as Record<string, any>
          await req.payload.update({
            collection: 'dealer-accounts',
            id: konto.id,
            data: {
              lastLoginAt: jetzt,
              ...(konto.firstLoginAt ? {} : { firstLoginAt: jetzt }),
            } as never,
            overrideAccess: true,
            /* Verknüpfungen brauchen hier niemand aufzulösen. */
            depth: 0,
          })
        } catch (fehler) {
          req.payload.logger.error({ err: fehler }, 'Anmeldezeitpunkt konnte nicht vermerkt werden')
        }
        return user
      },
    ],
    beforeLogin: [
      ({ user }) => {
        const status = (user as Record<string, any>)?.approval
        if (status === 'freigegeben') return user
        if (status === 'abgelehnt') {
          throw new APIError('Dieser Zugang wurde nicht freigegeben. Bitte wende dich an uns.', 403)
        }
        if (status === 'gesperrt') {
          throw new APIError('Dieser Zugang ist gesperrt. Bitte wende dich an uns.', 403)
        }
        throw new APIError(
          'Dein Zugang ist noch nicht freigegeben. Wir prüfen die Anmeldung von Hand und melden uns.',
          403,
        )
      },
    ],
  },
  fields: [
    /* --------------------------------------------------- Seitenleiste ---- */
    {
      name: 'approval',
      type: 'select',
      label: 'Freigabe',
      defaultValue: 'angefragt',
      options: FREIGABE_OPTIONEN,
      required: true,
      access: nurBackend,
      admin: {
        position: 'sidebar',
        description: 'Erst „freigegeben" erlaubt die Anmeldung. Vorher und danach kommt eine Meldung statt einer Sitzung.',
      },
    },
    {
      name: 'discountPercent',
      type: 'number',
      label: 'Rabatt in Prozent',
      defaultValue: RABATT_VORGABE,
      min: 0,
      max: 90,
      access: nurBackend,
      admin: {
        position: 'sidebar',
        step: 1,
        description:
          'Gilt auf die unverbindliche Preisempfehlung aller Produkte. Vorgabe 20, Spezialpreise 30 — jede andere Zahl geht genauso.',
      },
    },
    /* AUS, SOLANGE NICHTS ANDERES GESETZT IST. Am 21.12.2026 entschieden: Der
       Kauf auf Rechnung wird vorerst niemandem angeboten. Die Vorgabe stand
       bis dahin auf „an", und geprüft wurde auf „nicht ausdrücklich verboten"
       — ein Konto ohne gesetztes Feld hätte den Weg also bekommen. Jetzt gilt
       überall „nur wenn ausdrücklich erlaubt": Wer ihn haben soll, bekommt
       den Haken im Backend einzeln gesetzt. */
    {
      name: 'paymentOnAccount',
      type: 'checkbox',
      label: 'Kauf auf Rechnung erlaubt',
      defaultValue: false,
      access: nurBackend,
      admin: {
        position: 'sidebar',
        description:
          'Ohne Haken bleibt für dieses Konto nur die sofortige Zahlung über Stripe — so ist es derzeit bei allen. Mit Haken hat der Händler an der Kasse die Wahl; das setzt zusätzlich eine hinterlegte IBAN und eine vollständige deutsche Rechnungsanschrift voraus.',
      },
    },
    /* ------------------------------------------- Unterhändler ----------- */
    {
      name: 'parentAccount',
      type: 'relationship',
      relationTo: 'dealer-accounts',
      label: 'Unterhändler von',
      access: nurBackend,
      admin: {
        position: 'sidebar',
        description:
          'Gesetzt, wenn dieses Konto von einem Händler als Unterhändler angelegt wurde. Dessen Provision hängt an den Bestellungen dieses Kontos.',
      },
    },
    {
      name: 'commissionPercent',
      type: 'number',
      label: 'Cashback in Prozent',
      defaultValue: 5,
      min: 0,
      max: 100,
      access: nurBackend,
      admin: {
        position: 'sidebar',
        step: 0.5,
        condition: (data: Record<string, any>) => Boolean(data?.parentAccount),
        description:
          'Was der übergeordnete Händler an den Bestellungen dieses Kontos verdient, gerechnet auf den Nettowarenwert bezahlter Bestellungen. Beim Anlegen kommt der Satz aus den Einstellungen unter „Händler"; hier lässt er sich für dieses eine Konto abweichend setzen. Der Händler selbst kann ihn nicht ändern.',
      },
    },
    {
      name: 'firstLoginAt',
      type: 'date',
      label: 'Erste Anmeldung',
      access: nurBackend,
      admin: {
        position: 'sidebar',
        readOnly: true,
        date: { pickerAppearance: 'dayAndTime', displayFormat: 'dd.MM.yyyy HH:mm' },
        description:
          'Steht ein Datum, hat der Betrieb sein Passwort gesetzt und sich angemeldet — die Registrierung ist damit abgeschlossen. Leer heisst: Der Zugang wurde nie benutzt.',
      },
    },
    {
      name: 'lastLoginAt',
      type: 'date',
      label: 'Zuletzt angemeldet',
      access: nurBackend,
      admin: {
        position: 'sidebar',
        readOnly: true,
        date: { pickerAppearance: 'dayAndTime', displayFormat: 'dd.MM.yyyy HH:mm' },
      },
    },
    {
      name: 'invitedAt',
      type: 'date',
      label: 'Einladung verschickt am',
      access: nurBackend,
      admin: {
        position: 'sidebar',
        readOnly: true,
        description:
          'Setzt das Einladungsskript. Leer heißt: Der Betrieb weiß noch nichts von seinem Zugang.',
      },
    },
    {
      name: 'dealer',
      type: 'relationship',
      relationTo: 'dealers',
      label: 'Eintrag auf der Händlerkarte',
      access: nurBackend,
      admin: {
        position: 'sidebar',
        description:
          'Optional. Verknüpft das Konto mit dem öffentlichen Eintrag. Die Karte bleibt davon unberührt — ein Konto erscheint nie von selbst dort.',
      },
    },

    /* ---------------------------------------------------------- Reiter --- */
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Betrieb',
          fields: [
            { name: 'companyName', type: 'text', label: 'Firma', required: true },
            {
              type: 'row',
              fields: [
                { name: 'contactPerson', type: 'text', label: 'Ansprechpartner', admin: { width: '50%' } },
                { name: 'phone', type: 'text', label: 'Telefon', admin: { width: '50%' } },
              ],
            },
            {
              name: 'vatId',
              type: 'text',
              label: 'Umsatzsteuer-Identifikationsnummer',
              admin: {
                description:
                  'Freiwillig, wird bei der Prüfung der Anmeldung herangezogen. Auf der Rechnung steht sie mit, wenn sie hinterlegt ist.',
              },
            },
            {
              name: 'website',
              type: 'text',
              label: 'Website',
              admin: { description: 'Hilft bei der Prüfung, ob der Betrieb zu uns passt.' },
            },
          ],
        },
        {
          label: 'Rechnungsdaten',
          fields: [
            anschrift('billingAddress', 'Rechnungsanschrift'),
            {
              name: 'shippingSameAsBilling',
              type: 'checkbox',
              label: 'Lieferanschrift entspricht der Rechnungsanschrift',
              defaultValue: true,
            },
            {
              ...(anschrift('shippingAddress', 'Abweichende Lieferanschrift') as Record<string, any>),
              admin: { condition: (data: Record<string, any>) => data?.shippingSameAsBilling === false },
            } as Field,
          ],
        },
        {
          label: 'Notizen',
          fields: [
            {
              name: 'applicationNote',
              type: 'textarea',
              label: 'Nachricht zur Anmeldung',
              admin: {
                description: 'Was der Betrieb bei der Registrierung geschrieben hat. Wird nicht öffentlich gezeigt.',
              },
            },
            {
              name: 'internalNote',
              type: 'textarea',
              label: 'Interne Notiz',
              access: nurBackend,
              admin: { description: 'Nur im Backend sichtbar. Der Händler sieht sie nicht.' },
            },
          ],
        },
      ],
    },
  ],
}
