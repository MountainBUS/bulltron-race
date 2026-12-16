import type { CollectionConfig } from 'payload'
import { authenticated } from '../access'

/**
 * Meldungen über Unterhändler, die es offenbar schon gibt.
 *
 * WOZU. Zwei Händler dürfen nicht denselben Betrieb als ihren Unterhändler
 * führen — sonst zahlt der Shop am Jahresende zweimal Provision auf denselben
 * Umsatz, und zwischen den beiden Händlern steht ein Streit, den niemand
 * schlichten kann. Legt ein Händler einen Unterhändler an, der zu einem
 * bestehenden Konto passt, entsteht hier ein Eintrag — und im Dashboard des
 * Backends steht eine Meldung.
 *
 * DER UNTERHÄNDLER WIRD TROTZDEM ANGELEGT, aber ohne Freigabe: Er kann sich
 * nicht anmelden und sammelt keine Provision, solange der Fall offen ist. Die
 * Alternative wäre, die Anlage abzulehnen — dann stünde der Händler vor einer
 * Meldung, die er nicht auflösen kann, und niemand im Shop wüsste davon.
 *
 * ERKANNT WIRD NACH DREI MERKMALEN, so von Marco am 16.12.2026 entschieden:
 * gleiche E-Mail-Adresse, gleiche Umsatzsteuer-Identifikationsnummer, oder
 * gleicher Firmenname bei gleicher Postleitzahl. Alle drei vergleichen
 * normalisiert — siehe lib/unterhaendler.ts.
 */

export const KONFLIKT_GRUND = [
  { label: 'Gleiche E-Mail-Adresse', value: 'email' },
  { label: 'Gleiche USt-IdNr.', value: 'vatId' },
  { label: 'Gleicher Firmenname und gleiche PLZ', value: 'name' },
]

export const KONFLIKT_STATUS = [
  { label: 'Offen', value: 'offen' },
  { label: 'Geklärt — Zuordnung bleibt', value: 'bestaetigt' },
  { label: 'Geklärt — Zuordnung aufgehoben', value: 'aufgehoben' },
]

export const CommissionConflicts: CollectionConfig = {
  slug: 'commission-conflicts',
  labels: { singular: 'Dublettenmeldung', plural: 'Dublettenmeldungen' },
  admin: {
    useAsTitle: 'headline',
    defaultColumns: ['headline', 'reason', 'status', 'createdAt'],
    group: 'Shop',
    description:
      'Ein Händler hat einen Unterhändler angelegt, den es offenbar schon gibt. Solange die Meldung offen steht, bleibt der neue Zugang gesperrt.',
    listSearchableFields: ['headline'],
  },
  /* Nur das Backend. Händler sehen die Meldungen nicht — darin stehen Namen
     und Adressen von Betrieben, die zu einem anderen Händler gehören. */
  access: { read: authenticated, create: authenticated, update: authenticated, delete: authenticated },
  defaultSort: '-createdAt',
  fields: [
    {
      name: 'status',
      type: 'select',
      label: 'Stand',
      required: true,
      defaultValue: 'offen',
      options: KONFLIKT_STATUS,
      admin: {
        position: 'sidebar',
        description:
          'Offene Meldungen stehen im Dashboard. „Zuordnung bleibt" heißt: Der neue Unterhändler ist berechtigt — dann gehört er noch freigegeben. „Aufgehoben" heißt: Er gehört zum anderen Händler.',
      },
    },
    {
      name: 'reason',
      type: 'select',
      label: 'Woran erkannt',
      required: true,
      options: KONFLIKT_GRUND,
      admin: { position: 'sidebar' },
    },
    {
      name: 'headline',
      type: 'text',
      label: 'Meldung',
      required: true,
      admin: { description: 'Eine Zeile zum Überfliegen. Wird beim Anlegen gesetzt.' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'newAccount',
          type: 'relationship',
          relationTo: 'dealer-accounts',
          label: 'Neu angelegt',
          admin: { width: '50%' },
        },
        {
          name: 'existingAccount',
          type: 'relationship',
          relationTo: 'dealer-accounts',
          label: 'Besteht bereits',
          admin: { width: '50%' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'newParent',
          type: 'relationship',
          relationTo: 'dealer-accounts',
          label: 'Gemeldet von',
          admin: { width: '50%', description: 'Der Händler, der den neuen Unterhändler angelegt hat.' },
        },
        {
          name: 'existingParent',
          type: 'relationship',
          relationTo: 'dealer-accounts',
          label: 'Bisher zugeordnet zu',
          admin: {
            width: '50%',
            description: 'Leer, wenn der bestehende Betrieb ein eigenständiger Händler ist und kein Unterhändler.',
          },
        },
      ],
    },
    {
      name: 'matchValue',
      type: 'text',
      label: 'Übereinstimmender Wert',
      admin: { description: 'Die Adresse, die Nummer oder der Name, an dem es hängt.' },
    },
    { name: 'note', type: 'textarea', label: 'Notiz' },
  ],
}
