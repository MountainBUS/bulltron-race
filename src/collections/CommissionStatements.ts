import type { CollectionConfig } from 'payload'
import { authenticated } from '../access'
import { gutschriftHandler } from '../lib/rechnung-export'

/**
 * Die Jahresabrechnung der Provision — eine je Händler und Jahr.
 *
 * SIE WIRD GERECHNET, NICHT GEPFLEGT. Das Skript
 * `src/scripts/provision-abrechnung.ts` legt sie an und schreibt die Zeilen.
 * Von Hand gehört hier nur eines gesetzt: der Stand.
 *
 * WARUM SIE ÜBERHAUPT GESPEICHERT WIRD. Die Provisionssätze können sich
 * ändern, Bestellungen können storniert werden, und eine Auszahlung muss
 * belegbar sein. Eine festgeschriebene Abrechnung hält fest, was zu einem
 * Zeitpunkt galt. Ein zweiter Lauf rührt sie nicht mehr an.
 *
 * NICHT ENTHALTEN: die Umsatzsteuer auf die Provision. Eine Provision ist eine
 * steuerbare Leistung des Händlers an den Shop; üblich ist eine Gutschrift im
 * Sinne des § 14 Abs. 2 UStG. Was daraus wird — Gutschrift, Eigenrechnung des
 * Händlers, Reverse Charge bei ausländischen Händlern —, gehört vor der ersten
 * Auszahlung auf den Tisch der Steuerberatung. Diese Sammlung rechnet den
 * Nettobetrag und sagt nichts über die Steuer.
 */

export const ABRECHNUNG_STATUS = [
  { label: 'Entwurf', value: 'entwurf' },
  { label: 'Festgeschrieben', value: 'festgeschrieben' },
  { label: 'Ausgezahlt', value: 'ausgezahlt' },
]

export const CommissionStatements: CollectionConfig = {
  slug: 'commission-statements',
  labels: { singular: 'Provisionsabrechnung', plural: 'Provisionsabrechnungen' },
  admin: {
    useAsTitle: 'headline',
    defaultColumns: ['headline', 'year', 'total', 'status'],
    group: 'Shop',
    description:
      'Je Händler und Jahr eine Abrechnung. Erzeugt vom Skript provision-abrechnung.ts. Ein Entwurf wird bei jedem Lauf neu gerechnet, eine festgeschriebene Abrechnung nicht mehr angefasst.',
  },
  access: { read: authenticated, create: authenticated, update: authenticated, delete: authenticated },
  endpoints: [{ path: '/:id/gutschrift', method: 'post', handler: gutschriftHandler }],
  defaultSort: ['-year', 'headline'],
  fields: [
    {
      name: 'status',
      type: 'select',
      label: 'Stand',
      required: true,
      defaultValue: 'entwurf',
      options: ABRECHNUNG_STATUS,
      admin: {
        position: 'sidebar',
        description:
          'Solange „Entwurf", rechnet jeder Lauf des Skripts neu. Ab „Festgeschrieben" bleibt die Abrechnung, wie sie ist.',
      },
    },
    {
      name: 'year',
      type: 'number',
      label: 'Jahr',
      required: true,
      index: true,
      admin: { position: 'sidebar' },
    },
    {
      name: 'paidAt',
      type: 'date',
      label: 'Ausgezahlt am',
      admin: { position: 'sidebar', date: { pickerAppearance: 'dayOnly', displayFormat: 'dd.MM.yyyy' } },
    },
    {
      name: 'gutschriftKnopf',
      type: 'ui',
      label: 'Gutschrift',
      admin: { position: 'sidebar', components: { Field: '/components/admin/GutschriftKnopf#GutschriftKnopf' } },
    },
    { name: 'headline', type: 'text', label: 'Bezeichnung', required: true },
    {
      name: 'dealerAccount',
      type: 'relationship',
      relationTo: 'dealer-accounts',
      label: 'Händler',
      required: true,
      index: true,
      admin: { description: 'Wer die Provision bekommt.' },
    },
    {
      name: 'total',
      type: 'number',
      label: 'Summe (€ netto)',
      admin: { step: 0.01, readOnly: true, description: 'Summe der Zeilen. Umsatzsteuer ist darin nicht enthalten.' },
    },
    {
      name: 'lines',
      type: 'array',
      label: 'Zeilen',
      labels: { singular: 'Unterhändler', plural: 'Unterhändler' },
      admin: { readOnly: true, description: 'Eine Zeile je Unterhändler. Vom Skript gerechnet.' },
      fields: [
        {
          name: 'subAccount',
          type: 'relationship',
          relationTo: 'dealer-accounts',
          label: 'Unterhändler',
        },
        { name: 'subName', type: 'text', label: 'Name' },
        {
          type: 'row',
          fields: [
            { name: 'orderCount', type: 'number', label: 'Bestellungen', admin: { width: '25%' } },
            { name: 'base', type: 'number', label: 'Nettowarenwert (€)', admin: { width: '25%', step: 0.01 } },
            { name: 'percent', type: 'number', label: 'Satz (%)', admin: { width: '25%', step: 0.5 } },
            { name: 'amount', type: 'number', label: 'Provision (€)', admin: { width: '25%', step: 0.01 } },
          ],
        },
      ],
    },
    {
      name: 'creditNumber',
      type: 'text',
      label: 'Gutschrift',
      admin: {
        readOnly: true,
        description:
          'Die Nummer der Gutschrift, sobald sie erzeugt wurde. Das Dokument selbst steht unter Shop → Rechnungen.',
      },
    },
    {
      name: 'note',
      type: 'textarea',
      label: 'Notiz',
      admin: { description: 'Wird vom Skript gesetzt und beschreibt, was gezählt wurde.' },
    },
  ],
}
