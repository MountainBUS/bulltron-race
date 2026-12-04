import type { CollectionConfig } from 'payload'
import { anyone, authenticated } from '../access'
import { slugField } from '../fields/slug'
import { seoField } from '../fields/seo'

/** Art des Beitrags. Steuert nur die Beschriftung und den Filter. */
export const BEITRAGSART_OPTIONEN = [
  { label: 'Ratgeber', value: 'ratgeber' },
  { label: 'Technik', value: 'technik' },
  { label: 'Aus dem Unternehmen', value: 'unternehmen' },
]

/**
 * Beiträge — der Blog.
 *
 * WAS HIER HINEINGEHÖRT und was nicht: Beiträge sind Texte mit einem Datum,
 * die altern dürfen. Was dauerhaft gilt — Versandbedingungen, Garantie,
 * Impressum — gehört in eine Seite, nicht hierher. Umgekehrt gehört ein
 * Ratgeber nicht in eine Seite: Er braucht ein Datum, damit man ihm ansieht,
 * wie frisch er ist, und er soll in einer Übersicht auftauchen.
 *
 * DATUM IST PFLICHT. Ohne Datum lässt sich nichts ordnen, und ein Ratgeber
 * ohne erkennbares Alter ist im Zweifel wertlos — bei technischen Angaben
 * will man wissen, von wann sie stammen. Deshalb trägt jede Beitragsseite
 * sichtbar den Stand.
 *
 * VERKNÜPFTE PRODUKTE sind kein Dekor. Sie erscheinen am Fuß des Beitrags als
 * Kacheln und sind der Weg vom Text in den Shop. Deshalb werden sie als
 * Beziehung gepflegt und nicht als Links im Fließtext: Ändert sich ein Preis
 * oder ein Name, stimmt die Kachel weiterhin.
 */
export const Posts: CollectionConfig = {
  slug: 'posts',
  labels: { singular: 'Beitrag', plural: 'Beiträge' },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'publishedAt', 'kind', 'published'],
    group: 'Inhalte',
    description:
      'Ratgeber und Beiträge mit Datum. Jeder Eintrag bekommt eine eigene Seite unter /blog. Was dauerhaft gilt und nicht altert, gehört stattdessen in eine Seite.',
    listSearchableFields: ['title', 'excerpt'],
  },
  access: { read: anyone, create: authenticated, update: authenticated, delete: authenticated },
  /* Neueste zuerst — im Backend wie auf der Website. */
  defaultSort: '-publishedAt',
  fields: [
    { name: 'title', type: 'text', label: 'Titel', required: true },
    slugField('title'),
    {
      name: 'published',
      type: 'checkbox',
      label: 'Auf der Website anzeigen',
      defaultValue: false,
      admin: {
        position: 'sidebar',
        description: 'Steht absichtlich auf aus: Ein Beitrag wird erst fertig geschrieben und dann freigegeben.',
      },
    },
    {
      name: 'publishedAt',
      type: 'date',
      label: 'Datum',
      required: true,
      admin: {
        position: 'sidebar',
        date: { pickerAppearance: 'dayOnly', displayFormat: 'dd.MM.yyyy' },
        description: 'Bestimmt die Reihenfolge in der Übersicht und steht sichtbar am Beitrag.',
      },
    },
    {
      name: 'kind',
      type: 'select',
      label: 'Art',
      defaultValue: 'ratgeber',
      options: BEITRAGSART_OPTIONEN,
      admin: { position: 'sidebar' },
    },

    {
      type: 'tabs',
      tabs: [
        /* ------------------------------------------------ 1. Beitrag ------ */
        {
          label: 'Beitrag',
          fields: [
            {
              name: 'excerpt',
              type: 'textarea',
              label: 'Teaser',
              admin: {
                description:
                  'Zwei bis drei Sätze für die Übersicht und für die Vorschau beim Teilen. Bleibt das Feld leer, steht in der Übersicht nur der Titel.',
              },
            },
            {
              name: 'mainImage',
              type: 'upload',
              relationTo: 'media',
              label: 'Titelbild',
              admin: { description: 'Erscheint in der Übersicht und oben auf der Beitragsseite. Ohne Bild bleibt dort der Markenhintergrund.' },
            },
            {
              name: 'author',
              type: 'text',
              label: 'Verfasst von',
              admin: { description: 'Optional. Bleibt das Feld leer, steht am Beitrag nur das Datum.' },
            },
            {
              name: 'content',
              type: 'richText',
              label: 'Inhalt',
              required: true,
            },
          ],
        },

        /* ------------------------------------------------ 2. Produkte ----- */
        {
          label: 'Verknüpfte Produkte',
          fields: [
            {
              name: 'relatedProducts',
              type: 'relationship',
              relationTo: 'products',
              hasMany: true,
              label: 'Produkte zum Beitrag',
              admin: {
                description:
                  'Erscheinen als Kacheln am Fuß des Beitrags. Reihenfolge hier bestimmt die Reihenfolge dort. Leer lassen, wenn der Beitrag nichts verkaufen soll.',
              },
            },
          ],
        },

        /* ------------------------------------------------ 3. SEO ---------- */
        { label: 'SEO', fields: [seoField] },

        /* ------------------------------------------------ 4. Notiz -------- */
        {
          label: 'Notizen',
          fields: [
            {
              name: 'internalNote',
              type: 'textarea',
              label: 'Interne Notiz',
              admin: { description: 'Nur im Backend sichtbar, erscheint nicht auf der Website.' },
            },
          ],
        },
      ],
    },
  ],
}
