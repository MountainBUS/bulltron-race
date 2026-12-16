import type { CollectionConfig } from 'payload'
import { authenticated } from '../access'
import { angebotHandler, angebotPdfHandler } from '../lib/angebot-export'
import { positionRechnen, summenRechnen } from '../lib/angebot-rechnen'

/**
 * Angebote, die das Backend schreibt.
 *
 * WAS SIE SIND: ein Schriftstück an einen Kunden über Produkte aus dem
 * Sortiment, mit eigenem Preis oder eigenem Rabatt je Position. Kein
 * Warenkorb, keine Zahlung — ein Angebot ist eine Einladung, keine Bestellung.
 *
 * PREISE. Je Position gibt es zwei Wege: einen Prozentsatz auf den
 * Listenpreis, oder einen Preis von Hand. Ist beides gesetzt, gilt der Preis
 * von Hand — er ist die ausdrücklichere Angabe. Gerechnet wird beim Speichern
 * im Haken weiter unten, damit die Zahlen am Datensatz stehen und das PDF
 * nichts mehr zu rechnen hat.
 *
 * NACHFASSEN. Nach dem Versand erinnert `scripts/angebot-erinnerungen.ts` nach
 * drei und nach sieben Tagen. Das Skript gehört als tägliche Aufgabe in
 * Coolify; ohne sie geht keine Erinnerung raus.
 */

export const ANGEBOT_STATUS = [
  { label: 'Entwurf', value: 'entwurf' },
  { label: 'Versendet', value: 'versendet' },
  { label: 'Angenommen', value: 'angenommen' },
  { label: 'Abgelehnt', value: 'abgelehnt' },
  { label: 'Abgelaufen', value: 'abgelaufen' },
]

/** Stände, bei denen noch nachgefasst wird. */
export const OFFENE_STAENDE = ['versendet']

export const Quotes: CollectionConfig = {
  slug: 'quotes',
  labels: { singular: 'Angebot', plural: 'Angebote' },
  admin: {
    useAsTitle: 'quoteNumber',
    defaultColumns: ['quoteNumber', 'customerName', 'grossTotal', 'status', 'sentAt'],
    group: 'Shop',
    description:
      'Angebote an Kunden, auf Grundlage der Produkte im Shop. Nach dem Versand erinnert das System nach drei und sieben Tagen ans Nachfassen.',
    listSearchableFields: ['quoteNumber', 'customerName', 'company', 'email'],
  },
  access: { read: authenticated, create: authenticated, update: authenticated, delete: authenticated },
  endpoints: [
    { path: '/:id/versenden', method: 'post', handler: angebotHandler },
    { path: '/:id/pdf', method: 'get', handler: angebotPdfHandler },
  ],
  defaultSort: '-createdAt',
  hooks: {
    beforeChange: [
      async ({ data, originalDoc, req }) => {
        /* Ist das Angebot schon beim Kunden, stehen Bezeichnung und
           Artikelnummer fest: Was auf dem verschickten PDF steht, darf sich
           nicht hinterher ändern, nur weil jemand ein Produkt umbenennt.
           Solange es Entwurf ist, kommen sie bei jedem Speichern frisch aus
           dem Produkt — sonst bliebe nach einem Produktwechsel die alte
           Bezeichnung stehen. */
        const verschickt = Boolean(data?.sentAt ?? (originalDoc as Record<string, any>)?.sentAt)

        /* --- Positionen rechnen ------------------------------------------
           Der Listenpreis kommt aus der Datenbank, nicht aus dem Formular:
           Was im Browser steht, ist eine Anzeige. */
        const positionen = (data?.items ?? []) as Record<string, any>[]
        const zeilen: { lineTotal: number }[] = []

        for (const p of positionen) {
          const id = typeof p.product === 'object' ? p.product?.id : p.product
          let liste: number | null = null

          if (id) {
            try {
              const produkt = (await req.payload.findByID({
                collection: 'products',
                id,
                depth: 0,
                overrideAccess: true,
              })) as Record<string, any>
              liste = Number(produkt.price ?? 0)
              if (!verschickt || !p.title) p.title = produkt.title
              if (!verschickt || !p.sku) p.sku = produkt.sku ?? null
            } catch {
              /* Produkt gelöscht: Dann bleibt, was an der Position steht. */
            }
          }

          const gerechnet = positionRechnen(p, liste)
          p.listPrice = gerechnet.listPrice
          p.quantity = gerechnet.quantity
          p.unitPrice = gerechnet.unitPrice
          p.lineTotal = gerechnet.lineTotal
          zeilen.push({ lineTotal: gerechnet.lineTotal })
        }

        const summen = summenRechnen(zeilen, data?.shipping)

        if (data) {
          data.itemsGross = summen.itemsGross
          data.grossTotal = summen.grossTotal
        }

        return data
      },
    ],
  },
  fields: [
    {
      name: 'status',
      type: 'select',
      label: 'Stand',
      required: true,
      defaultValue: 'entwurf',
      options: ANGEBOT_STATUS,
      admin: {
        position: 'sidebar',
        description:
          'Erinnerungen gehen nur an Angebote im Stand „Versendet". Sobald der Kunde zu- oder abgesagt hat, gehört der Stand umgestellt — dann hört das Nachfassen auf.',
      },
    },
    {
      name: 'quoteNumber',
      type: 'text',
      label: 'Angebotsnummer',
      unique: true,
      index: true,
      admin: {
        position: 'sidebar',
        readOnly: true,
        description: 'Wird beim Versand vergeben.',
      },
    },
    /* Jahr und laufende Nummer stehen als eigene Felder da, damit die nächste
       freie Nummer über eine Zahl ermittelt werden kann. Über die Nummer als
       Text sortiert stünde „AN-2026-10000" vor „AN-2026-9999". */
    {
      name: 'quoteYear',
      type: 'number',
      label: 'Jahr der Nummer',
      index: true,
      admin: { position: 'sidebar', readOnly: true, hidden: true },
    },
    {
      name: 'quoteSequence',
      type: 'number',
      label: 'Laufende Nummer',
      index: true,
      admin: { position: 'sidebar', readOnly: true, hidden: true },
    },
    {
      name: 'validUntil',
      type: 'date',
      label: 'Gültig bis',
      admin: {
        position: 'sidebar',
        date: { pickerAppearance: 'dayOnly', displayFormat: 'dd.MM.yyyy' },
        description: 'Steht auf dem Angebot. Leer lassen, wenn keine Frist genannt werden soll.',
      },
    },
    {
      name: 'sentAt',
      type: 'date',
      label: 'Versendet am',
      admin: {
        position: 'sidebar',
        readOnly: true,
        date: { pickerAppearance: 'dayOnly', displayFormat: 'dd.MM.yyyy' },
        description: 'Ab diesem Tag zählen die drei und die sieben Tage bis zur Erinnerung.',
      },
    },
    {
      name: 'pdfFile',
      type: 'text',
      label: 'Abgelegtes PDF',
      admin: {
        position: 'sidebar',
        readOnly: true,
        hidden: true,
        description: 'Dateiname des zuletzt verschickten PDF. Die Erinnerung hängt genau diese Datei an.',
      },
    },
    {
      name: 'versendenKnopf',
      type: 'ui',
      label: 'Versenden',
      admin: { position: 'sidebar', components: { Field: '/components/admin/AngebotKnopf#AngebotKnopf' } },
    },

    {
      type: 'tabs',
      tabs: [
        {
          label: 'Kunde',
          fields: [
            {
              type: 'row',
              fields: [
                { name: 'company', type: 'text', label: 'Firma', admin: { width: '50%' } },
                { name: 'customerName', type: 'text', label: 'Ansprechpartner', required: true, admin: { width: '50%' } },
              ],
            },
            {
              type: 'row',
              fields: [
                { name: 'email', type: 'email', label: 'E-Mail', required: true, admin: { width: '50%' } },
                {
                  name: 'phone',
                  type: 'text',
                  label: 'Telefon',
                  admin: {
                    width: '50%',
                    description: 'Steht in der Erinnerungsmail als anklickbare Nummer — zum Anrufen vom Handy.',
                  },
                },
              ],
            },
            { name: 'street', type: 'text', label: 'Straße und Hausnummer' },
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
                  options: [
                    { label: 'Deutschland', value: 'DE' },
                    { label: 'Österreich', value: 'AT' },
                    { label: 'Schweiz', value: 'CH' },
                    { label: 'Schweden', value: 'SE' },
                  ],
                  admin: { width: '25%' },
                },
              ],
            },
          ],
        },
        {
          label: 'Positionen',
          fields: [
            {
              name: 'items',
              type: 'array',
              label: 'Positionen',
              labels: { singular: 'Position', plural: 'Positionen' },
              minRows: 1,
              admin: {
                description:
                  'Entweder einen Rabatt in Prozent auf den Listenpreis eintragen oder einen Preis von Hand. Ist beides gesetzt, gilt der Preis von Hand. Die Preise stehen in der Rechnung unter den Positionen.',
              },
              fields: [
                {
                  name: 'product',
                  type: 'relationship',
                  relationTo: 'products',
                  label: 'Produkt',
                  required: true,
                },
                {
                  type: 'row',
                  fields: [
                    { name: 'quantity', type: 'number', label: 'Menge', defaultValue: 1, min: 1, admin: { width: '33%' } },
                    {
                      name: 'discountPercent',
                      type: 'number',
                      label: 'Rabatt (%)',
                      min: 0,
                      max: 100,
                      admin: { width: '33%', step: 0.5 },
                    },
                    {
                      name: 'unitPriceOverride',
                      type: 'number',
                      label: 'Preis von Hand (€)',
                      min: 0,
                      admin: { width: '34%', step: 0.01 },
                    },
                  ],
                },
                /* Was folgt, rechnet der Haken beim Speichern. Im Formular
                   stünden diese Felder bis dahin leer da und sähen aus, als
                   wäre etwas kaputt — die Vorschau unter den Positionen
                   zeigt die Werte, sobald ein Produkt gewählt ist. Sie
                   bleiben am Datensatz, weil PDF und Erinnerung sie lesen. */
                { name: 'unitPrice', type: 'number', label: 'Einzelpreis (€)', admin: { hidden: true } },
                { name: 'title', type: 'text', label: 'Bezeichnung', admin: { hidden: true } },
                { name: 'sku', type: 'text', label: 'Artikelnummer', admin: { hidden: true } },
                { name: 'listPrice', type: 'number', label: 'Listenpreis (€)', admin: { hidden: true } },
                { name: 'lineTotal', type: 'number', label: 'Summe (€)', admin: { hidden: true } },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'shipping',
                  type: 'number',
                  label: 'Versand (€)',
                  defaultValue: 0,
                  admin: {
                    width: '33%',
                    step: 0.01,
                    description: 'Brutto, wie er auf dem Angebot stehen soll.',
                  },
                },
              ],
            },
            { name: 'itemsGross', type: 'number', label: 'Warenwert (€)', admin: { hidden: true } },
            { name: 'grossTotal', type: 'number', label: 'Gesamt (€)', admin: { hidden: true } },
            {
              name: 'vorschau',
              type: 'ui',
              label: 'Rechnung',
              admin: { components: { Field: '/components/admin/AngebotVorschau#AngebotVorschau' } },
            },
          ],
        },
        {
          label: 'Text und Notizen',
          fields: [
            {
              name: 'intro',
              type: 'textarea',
              label: 'Einleitung',
              admin: { description: 'Steht auf dem Angebot über den Positionen. Leer lassen für den Standardtext.' },
            },
            {
              name: 'outro',
              type: 'textarea',
              label: 'Schlusstext',
              admin: { description: 'Steht unter den Beträgen. Leer lassen für den Standardtext.' },
            },
            {
              name: 'internalNote',
              type: 'textarea',
              label: 'Interne Notiz',
              admin: { description: 'Nur im Backend. Erscheint in der Erinnerungsmail, damit der Anruf vorbereitet ist.' },
            },
          ],
        },
        {
          label: 'Nachfassen',
          fields: [
            {
              name: 'reminders',
              type: 'array',
              label: 'Verschickte Erinnerungen',
              admin: { readOnly: true, description: 'Setzt das Erinnerungsskript.' },
              fields: [
                { name: 'day', type: 'number', label: 'Nach Tagen' },
                { name: 'sentAt', type: 'date', label: 'Verschickt am' },
              ],
            },
          ],
        },
      ],
    },
  ],
}
