import type { CollectionConfig } from 'payload'
import { anyone, authenticated } from '../access'
import { slugField } from '../fields/slug'
import { koordinatenZuPlz } from '../lib/geo-server'

/** Statuswerte, nach denen auf der Händlerseite gefiltert werden kann. */
export const STATUS_OPTIONEN = [
  { label: 'Händler', value: 'haendler' },
  { label: 'Einbaupartner', value: 'einbaupartner' },
]

/**
 * Die Netzwerke, die ein Händler hinterlegen kann, mit der Adresse, vor die
 * ein bloßer Name gesetzt wird. Wer „@werkstatt" einträgt, bekommt den
 * vollständigen Link; wer die ganze Adresse einträgt, behält sie.
 */
export const SOZIAL_BASIS: Record<string, string> = {
  instagram: 'https://www.instagram.com/',
  facebook: 'https://www.facebook.com/',
  youtube: 'https://www.youtube.com/@',
  tiktok: 'https://www.tiktok.com/@',
  linkedin: 'https://www.linkedin.com/company/',
}

/** Beschriftung der Netzwerke — für Backend wie Website dieselbe. */
export const SOZIAL_LABEL: Record<string, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  linkedin: 'LinkedIn',
}

export const Dealers: CollectionConfig = {
  slug: 'dealers',
  labels: { singular: 'Händler', plural: 'Händler' },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'city', 'status', 'published'],
    group: 'Shop',
    description:
      'Händler und Einbaupartner. Die Koordinaten für die Umkreissuche werden beim Speichern automatisch aus der Postleitzahl ermittelt (Deutschland, Österreich, Schweiz).',
    listSearchableFields: ['name', 'city', 'postalCode'],
  },
  access: { read: anyone, create: authenticated, update: authenticated, delete: authenticated },
  defaultSort: 'name',
  hooks: {
    beforeChange: [
      ({ data }) => {
        // Webadresse vervollständigen, damit der Link im Frontend funktioniert.
        if (data?.website && !/^https?:\/\//i.test(data.website)) {
          data.website = `https://${String(data.website).replace(/^\/+/, '')}`
        }

        /* Dasselbe für die sozialen Netzwerke. Ein Händler, der „instagram.com/
           werkstatt" einträgt, soll keinen toten Link bekommen — und ein
           Instagram-Name allein („@werkstatt") wird zur vollständigen Adresse
           ergänzt, weil sonst der Link ins Nichts führt. */
        const sozial = (data?.social ?? {}) as Record<string, unknown>
        for (const [feld, hausadresse] of Object.entries(SOZIAL_BASIS)) {
          const wert = sozial[feld]
          if (typeof wert !== 'string' || wert.trim() === '') continue
          const roh = wert.trim()
          if (/^https?:\/\//i.test(roh)) continue
          /* Drei Fälle, in dieser Reihenfolge: „@name" ist ein Benutzername,
             alles mit einem Punkt darin ist eine Adresse, der Rest ist
             ebenfalls ein Benutzername. Ohne die Punktprüfung würde aus
             „rtmmotorsport" die Adresse „https://rtmmotorsport" — ein Link
             ins Nichts. */
          if (roh.startsWith('@')) sozial[feld] = `${hausadresse}${roh.slice(1)}`
          else if (roh.includes('.')) sozial[feld] = `https://${roh.replace(/^\/+/, '')}`
          else sozial[feld] = `${hausadresse}${roh}`
        }
        if (data) data.social = sozial

        // Koordinaten aus der Postleitzahl ermitteln — außer sie wurden von
        // Hand gesetzt. Die Tabelle kennt Deutschland, Österreich und die
        // Schweiz.
        const koordinaten = data?.coordinates ?? {}
        const vonHand = koordinaten.manuell === true
        const hatWerte = typeof koordinaten.lat === 'number' && typeof koordinaten.lng === 'number'

        if (!vonHand) {
          const treffer = koordinatenZuPlz(data?.postalCode, data?.country ?? 'DE')
          if (treffer) {
            data.coordinates = { ...koordinaten, lat: treffer.lat, lng: treffer.lng }
          } else if (!hatWerte) {
            data.coordinates = { ...koordinaten, lat: null, lng: null }
          }
        }

        return data
      },
    ],
  },
  fields: [
    { name: 'name', type: 'text', label: 'Name des Betriebs', required: true },
    slugField('name'),
    {
      name: 'published',
      type: 'checkbox',
      label: 'Auf der Website anzeigen',
      defaultValue: true,
      admin: { position: 'sidebar' },
    },
    {
      name: 'featured',
      type: 'checkbox',
      label: 'Hervorheben',
      defaultValue: false,
      admin: { position: 'sidebar', description: 'Erscheint mit Rahmen und weiter oben in der Liste.' },
    },
    {
      name: 'status',
      type: 'select',
      hasMany: true,
      label: 'Status',
      required: true,
      defaultValue: ['haendler'],
      options: STATUS_OPTIONEN,
      admin: { position: 'sidebar', description: 'Mehrfachauswahl möglich.' },
    },
    {
      name: 'statusFreitext',
      type: 'text',
      label: 'Zusätzlicher Status (Freitext)',
      admin: {
        position: 'sidebar',
        description: 'Eigene Bezeichnung, z. B. „Servicepartner“ oder „Schulungszentrum“. Erscheint als weiteres Etikett und ist mitfilterbar.',
      },
    },

    {
      type: 'tabs',
      tabs: [
        {
          label: 'Anschrift',
          fields: [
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
                    /* Seit dem Händler in Älmhult. Die Postleitzahlentabelle
                       und der Kartenausschnitt decken Schweden mit ab; die
                       Einträge bekommen also Koordinaten wie alle anderen. Das
                       Land erscheint zusätzlich in der Anschrift. */
                    { label: 'Schweden', value: 'SE' },
                  ],
                  admin: { width: '25%' },
                },
              ],
            },
            {
              name: 'coordinates',
              type: 'group',
              label: 'Koordinaten',
              admin: {
                description:
                  'Werden beim Speichern aus der Postleitzahl ermittelt — für Deutschland, Österreich, die Schweiz und Schweden. Für eine genauere Position hier von Hand eintragen und den Haken darunter setzen, dann bleiben die Werte unangetastet.',
              },
              fields: [
                {
                  type: 'row',
                  fields: [
                    { name: 'lat', type: 'number', label: 'Breitengrad', admin: { width: '50%', step: 0.0001 } },
                    { name: 'lng', type: 'number', label: 'Längengrad', admin: { width: '50%', step: 0.0001 } },
                  ],
                },
                {
                  name: 'manuell',
                  type: 'checkbox',
                  label: 'Koordinaten von Hand gesetzt',
                  defaultValue: false,
                  admin: { description: 'Verhindert, dass die automatische Ermittlung sie beim Speichern überschreibt.' },
                },
              ],
            },
          ],
        },
        {
          label: 'Kontakt',
          fields: [
            { name: 'contactPerson', type: 'text', label: 'Ansprechpartner' },
            {
              type: 'row',
              fields: [
                { name: 'email', type: 'email', label: 'E-Mail', admin: { width: '50%' } },
                { name: 'phone', type: 'text', label: 'Telefon', admin: { width: '50%' } },
              ],
            },
            {
              name: 'website',
              type: 'text',
              label: 'Webseite',
              admin: { description: 'Mit oder ohne https:// — wird beim Speichern ergänzt.' },
            },
            { name: 'openingHours', type: 'textarea', label: 'Öffnungszeiten', admin: { description: 'Eine Zeile je Tag oder Zeitraum.' } },
            {
              name: 'social',
              type: 'group',
              label: 'Soziale Netzwerke',
              admin: {
                description:
                  'Mit oder ohne https:// — wird beim Speichern ergänzt. Leere Felder erscheinen nicht auf der Website.',
              },
              fields: [
                {
                  type: 'row',
                  fields: [
                    { name: 'instagram', type: 'text', label: 'Instagram', admin: { width: '50%' } },
                    { name: 'facebook', type: 'text', label: 'Facebook', admin: { width: '50%' } },
                  ],
                },
                {
                  type: 'row',
                  fields: [
                    { name: 'youtube', type: 'text', label: 'YouTube', admin: { width: '50%' } },
                    { name: 'tiktok', type: 'text', label: 'TikTok', admin: { width: '50%' } },
                  ],
                },
                { name: 'linkedin', type: 'text', label: 'LinkedIn' },
              ],
            },
          ],
        },
        {
          label: 'Leistungen',
          fields: [
            {
              name: 'services',
              type: 'select',
              hasMany: true,
              label: 'Leistungen vor Ort',
              options: [
                { label: 'Beratung', value: 'beratung' },
                { label: 'Einbau', value: 'einbau' },
                { label: 'Werkstatt', value: 'werkstatt' },
                { label: 'Abholung möglich', value: 'abholung' },
                { label: 'Vor-Ort-Service', value: 'vorort' },
              ],
            },
            { name: 'description', type: 'textarea', label: 'Kurzbeschreibung', admin: { description: 'Zwei bis drei Sätze, erscheinen auf der Karte des Händlers.' } },
            { name: 'logo', type: 'upload', relationTo: 'media', label: 'Logo' },
            { name: 'internalNote', type: 'textarea', label: 'Interne Notiz', admin: { description: 'Nur im Backend sichtbar, erscheint nicht auf der Website.' } },
          ],
        },
      ],
    },
  ],
}
