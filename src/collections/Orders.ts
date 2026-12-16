import type { CollectionConfig } from 'payload'
import { authenticated } from '../access'

export const Orders: CollectionConfig = {
  slug: 'orders',
  labels: { singular: 'Bestellung', plural: 'Bestellungen' },
  admin: {
    useAsTitle: 'orderNumber',
    defaultColumns: ['orderNumber', 'email', 'total', 'status', 'createdAt'],
    group: 'Shop',
    description: 'Wird automatisch von Stripe befüllt. Zahlungsdaten liegen ausschließlich bei Stripe.',
  },
  access: {
    read: authenticated,
    // Bestellungen entstehen ausschließlich über den verifizierten Stripe-Webhook (Local API).
    create: () => false,
    update: authenticated,
    delete: authenticated,
  },
  fields: [
    { name: 'orderNumber', type: 'text', label: 'Bestellnummer', index: true },

    /* --- Händlerbestellung ------------------------------------------------
       Leer bei jeder gewöhnlichen Bestellung. Steht hier ein Konto, wurde zu
       Nettopreisen bestellt, und `priceMode` sagt der Rechnung, wie sie zu
       rechnen hat. Der Rabattsatz wird abgeschrieben, nicht verknüpft: Ändert
       sich der Satz am Konto, bleibt die Bestellung so, wie sie abgerechnet
       wurde. */
    {
      name: 'dealerAccount',
      type: 'relationship',
      relationTo: 'dealer-accounts',
      label: 'Händlerkonto',
      admin: { position: 'sidebar', description: 'Leer bei einer gewöhnlichen Bestellung.' },
    },
    {
      name: 'priceMode',
      type: 'select',
      label: 'Preisart',
      defaultValue: 'brutto',
      options: [
        { label: 'Brutto (Endkunde)', value: 'brutto' },
        { label: 'Netto (Händler)', value: 'netto' },
      ],
      admin: {
        position: 'sidebar',
        description:
          'Bestimmt, wie die Rechnung rechnet. Bei „Netto" sind Zwischensumme und Versand Nettobeträge und die Steuer kommt obendrauf.',
      },
    },
    {
      name: 'discountPercent',
      type: 'number',
      label: 'Händlerrabatt (%)',
      admin: { position: 'sidebar', step: 1, description: 'Abschrift des Satzes, der bei der Bestellung galt.' },
    },
    {
      name: 'paymentMethod',
      type: 'select',
      label: 'Zahlweg',
      defaultValue: 'stripe',
      options: [
        { label: 'Stripe', value: 'stripe' },
        { label: 'Auf Rechnung', value: 'invoice' },
        { label: 'Noch offen (Anfrage)', value: 'enquiry' },
      ],
      admin: { position: 'sidebar' },
    },
    {
      name: 'vatId',
      type: 'text',
      label: 'USt-IdNr. des Käufers',
      admin: { description: 'Nur bei Händlerbestellungen. Steht auf der Rechnung, wenn sie hinterlegt ist.' },
    },

    /* --- Provision für den übergeordneten Händler -------------------------
       Hat ein Händler das bestellende Konto als Unterhändler angelegt, wird
       seine Provision HIER FESTGESCHRIEBEN — nicht erst am Jahresende aus dem
       dann geltenden Satz gerechnet. Zwei Gründe:

       Erstens darf eine spätere Änderung des Satzes die Vergangenheit nicht
       umschreiben. Zweitens unterscheidet sich die Zwischensumme zwischen den
       beiden Bestellwegen: Bei Stripe steckt der Dropshipping-Zuschlag als
       Position in den Artikeln, beim Kauf auf Rechnung steht er daneben. Die
       Grundlage wird deshalb dort gerechnet, wo sie eindeutig ist, und als
       Zahl abgelegt.

       Gerechnet wird auf den Nettowarenwert: ohne Umsatzsteuer, ohne Versand,
       ohne Zuschlag, nach Abzug eines Gutscheins. */
    {
      name: 'commissionParent',
      type: 'relationship',
      relationTo: 'dealer-accounts',
      label: 'Provision an',
      admin: {
        position: 'sidebar',
        description: 'Der Händler, der das bestellende Konto als Unterhändler führt. Leer bei allen anderen Bestellungen.',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'commissionPercent',
          type: 'number',
          label: 'Provisionssatz (%)',
          admin: { width: '33%', step: 0.5, description: 'Abschrift des Satzes, der bei der Bestellung galt.' },
        },
        {
          name: 'commissionBase',
          type: 'number',
          label: 'Grundlage (€ netto)',
          admin: { width: '33%', step: 0.01, description: 'Warenwert ohne Steuer, Versand und Zuschlag.' },
        },
        {
          name: 'commissionAmount',
          type: 'number',
          label: 'Provision (€)',
          admin: { width: '34%', step: 0.01, description: 'Grundlage mal Satz. Fällt erst mit dem Zahlungseingang an.' },
        },
      ],
    },

    /* --- Dropshipping und Auslandsversand --------------------------------
       DROPSHIPPING heisst hier: Die Ware geht nicht an den Händler, sondern an
       dessen Kunden — die Lieferanschrift weicht von der Rechnungsanschrift
       ab. Marco hat am 08.12.2026 festgelegt, dass dafür ein Zuschlag je
       Bestellung anfällt, und zwar ausschliesslich bei Händlern.
       Endverbraucher zahlen nichts dafür.

       Der Zuschlag steht zusätzlich als eigene Position in `items`. Dieses
       Feld ist die Abschrift für Auswertung und Filter; gerechnet wird mit
       der Position, damit Rechnung, Stripe und Export ohne Sonderweg
       auskommen. */
    {
      name: 'dropship',
      type: 'checkbox',
      label: 'Dropshipping',
      defaultValue: false,
      admin: {
        position: 'sidebar',
        description: 'Lieferanschrift weicht von der Rechnungsanschrift ab. Nur bei Händlerbestellungen.',
      },
    },
    {
      name: 'dropshipFee',
      type: 'number',
      label: 'Dropshipping-Zuschlag (€ netto)',
      admin: {
        position: 'sidebar',
        step: 0.01,
        description: 'Abschrift des Betrags, der bei dieser Bestellung berechnet wurde.',
      },
    },
    {
      name: 'shippingOnRequest',
      type: 'checkbox',
      label: 'Versand auf Anfrage',
      defaultValue: false,
      admin: {
        position: 'sidebar',
        description:
          'Lieferung ins Ausland: Die Versandkosten stehen noch nicht fest. Es wurde nichts abgebucht und keine Rechnung erzeugt.',
      },
    },
    {
      name: 'status',
      type: 'select',
      label: 'Status',
      defaultValue: 'paid',
      options: [
        /* „Offen" gibt es erst, seit Händler auf Rechnung bestellen können:
           Die Bestellung liegt vor, das Geld noch nicht. Für alles, was über
           Stripe läuft, bleibt „Bezahlt" der Eingangszustand.

           „Anfrage" ist der Auslandsversand: Die Versandkosten stehen noch
           nicht fest, also wird nichts abgebucht und keine Rechnung erzeugt.
           Erst wenn der Versand feststeht, wird daraus eine Bestellung. */
        { label: 'Anfrage (Versand auf Anfrage)', value: 'enquiry' },
        { label: 'Offen (auf Rechnung)', value: 'open' },
        { label: 'Bezahlt', value: 'paid' },
        { label: 'In Bearbeitung', value: 'processing' },
        { label: 'Versendet', value: 'shipped' },
        { label: 'Storniert', value: 'cancelled' },
        { label: 'Erstattet', value: 'refunded' },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'email', type: 'email', label: 'E-Mail', admin: { width: '50%' } },
        { name: 'customerName', type: 'text', label: 'Name', admin: { width: '50%' } },
      ],
    },
    { name: 'phone', type: 'text', label: 'Telefon' },
    {
      name: 'shippingAddress',
      type: 'group',
      label: 'Lieferadresse',
      fields: [
        /* Beim Dropshipping geht die Ware an den Kunden des Händlers — dann
           steht auf dem Paket ein anderer Name als auf der Rechnung. Ohne
           dieses Feld ginge er verloren. */
        { name: 'name', type: 'text', label: 'Empfänger', admin: { description: 'Nur gefüllt, wenn er vom Rechnungsempfänger abweicht.' } },
        { name: 'line1', type: 'text', label: 'Straße und Hausnummer' },
        { name: 'line2', type: 'text', label: 'Adresszusatz' },
        {
          type: 'row',
          fields: [
            { name: 'postalCode', type: 'text', label: 'PLZ', admin: { width: '30%' } },
            { name: 'city', type: 'text', label: 'Ort', admin: { width: '40%' } },
            { name: 'country', type: 'text', label: 'Land', admin: { width: '30%' } },
          ],
        },
      ],
    },
    {
      name: 'billingAddress',
      type: 'group',
      label: 'Rechnungsadresse',
      admin: {
        description:
          'Von Stripe erhoben und meist mit der Lieferadresse identisch. Auf der Rechnung steht diese Anschrift, nicht die Lieferadresse — wer an eine Werkstatt oder als Geschenk liefern lässt, bekommt die Rechnung trotzdem auf den eigenen Namen.',
      },
      fields: [
        { name: 'line1', type: 'text', label: 'Straße und Hausnummer' },
        { name: 'line2', type: 'text', label: 'Adresszusatz' },
        {
          type: 'row',
          fields: [
            { name: 'postalCode', type: 'text', label: 'PLZ', admin: { width: '30%' } },
            { name: 'city', type: 'text', label: 'Ort', admin: { width: '40%' } },
            { name: 'country', type: 'text', label: 'Land', admin: { width: '30%' } },
          ],
        },
      ],
    },
    {
      name: 'items',
      type: 'array',
      label: 'Positionen',
      fields: [
        { name: 'product', type: 'relationship', relationTo: 'products', label: 'Produkt' },
        { name: 'title', type: 'text', label: 'Bezeichnung' },
        { name: 'sku', type: 'text', label: 'Artikelnummer' },
        { name: 'quantity', type: 'number', label: 'Menge' },
        { name: 'unitPrice', type: 'number', label: 'Einzelpreis (€)' },
        { name: 'lineTotal', type: 'number', label: 'Summe (€)' },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'subtotal', type: 'number', label: 'Zwischensumme (€)', admin: { width: '25%' } },
        { name: 'discount', type: 'number', label: 'Rabatt (€)', admin: { width: '25%', description: 'Als positive Zahl. Wird vom Warenwert abgezogen.' } },
        { name: 'shipping', type: 'number', label: 'Versand (€)', admin: { width: '25%' } },
        { name: 'total', type: 'number', label: 'Gesamt (€)', admin: { width: '25%' } },
      ],
    },
    {
      name: 'couponCode',
      type: 'text',
      label: 'Eingelöster Gutscheincode',
      admin: {
        description:
          'Steht hier ein Code, wurde er bei dieser Bestellung verwendet. Die Zahl „Bereits eingelöst" beim Gutschein selbst zählt genau diese Bestellungen.',
      },
    },
    {
      name: 'stripe',
      type: 'group',
      label: 'Stripe',
      admin: { position: 'sidebar' },
      fields: [
        { name: 'sessionId', type: 'text', label: 'Checkout-Session', index: true },
        { name: 'paymentIntentId', type: 'text', label: 'Payment Intent' },
        { name: 'paymentStatus', type: 'text', label: 'Zahlungsstatus' },
      ],
    },
    { name: 'customerNote', type: 'textarea', label: 'Notiz' },
  ],
  timestamps: true,
}
