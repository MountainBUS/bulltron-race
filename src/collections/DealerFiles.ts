import type { CollectionConfig } from 'payload'
import { authenticated, freigegebenerHaendler } from '../access'

/**
 * Der Downloadbereich für Händler: Preisliste, Bilder, Unterlagen.
 *
 * FÜR ALLE HÄNDLER DASSELBE. Es gibt keine Zuordnung zu einzelnen Betrieben —
 * wer freigegeben ist, sieht alles, was hier auf „sichtbar" steht.
 *
 * WARUM EINE EIGENE SAMMLUNG UND NICHT `media`. Die Medien stehen auf
 * `read: anyone`, und ihre Dateien liegen in der Vorgabe unter `public/` —
 * dort liefert sie Next aus, ohne Payload überhaupt zu fragen. Eine
 * Händlerpreisliste mit Einkaufspreisen darf nicht an einer Adresse hängen,
 * die jeder öffnen kann, der sie weitergereicht bekommt.
 *
 * Deshalb hier:
 *   - ein eigenes Verzeichnis AUSSERHALB von `public/`, siehe VERZEICHNIS,
 *   - `read: freigegebenerHaendler`. Payload prüft diese Regel bei jedem
 *     Abruf der Datei, nicht nur beim Anzeigen der Liste.
 *
 * ZUM BETRIEB: Das Verzeichnis muss ein Update des Images überleben, sonst
 * sind die Dateien nach dem nächsten Deploy weg. Ohne eigene Angabe landen sie
 * deshalb unter MEDIA_DIR (im Betrieb `/data/media`, also auf dem Volume) —
 * und damit zugleich in der nächtlichen Sicherung, die alles unter MEDIA_DIR
 * einpackt. Genauso macht es INVOICE_DIR mit den Rechnungs-PDFs.
 *
 * Mit DEALER_FILES_DIR lässt sich ein anderer Pfad setzen. Er darf nicht unter
 * `public/` liegen: Was dort liegt, liefert Next aus, ohne Payload zu fragen.
 */
import path from 'node:path'

/**
 * Wohin die Dateien geschrieben werden.
 *
 * Reihenfolge: ausdrückliche Angabe, sonst ein Unterordner von MEDIA_DIR,
 * sonst ein Ordner im Projektverzeichnis.
 *
 * Die Prüfung auf `public` ist kein Zierrat: In der Entwicklung zeigt
 * MEDIA_DIR standardmäßig auf `public/media`, und eine Preisliste mit
 * Einkaufspreisen darf dort nie landen — Next würde sie an Payload vorbei
 * ausliefern, und die Zugriffsregel unten wäre wirkungslos.
 */
const verzeichnisWaehlen = (): string => {
  const ausdruecklich = process.env.DEALER_FILES_DIR
  if (ausdruecklich) return ausdruecklich

  const medien = process.env.MEDIA_DIR
  if (medien) {
    const teile = path.normalize(medien).split(path.sep)
    if (!teile.includes('public')) return path.join(medien, 'haendler-dateien')
  }

  return 'haendler-dateien'
}

const VERZEICHNIS = verzeichnisWaehlen()

export const DATEI_ARTEN = [
  { label: 'Preisliste', value: 'preisliste' },
  { label: 'Produktbilder', value: 'bilder' },
  { label: 'Logos und Marke', value: 'marke' },
  { label: 'Datenblätter', value: 'datenblatt' },
  { label: 'Sonstiges', value: 'sonstiges' },
]

export const DealerFiles: CollectionConfig = {
  slug: 'dealer-files',
  labels: { singular: 'Händlerdatei', plural: 'Händlerdateien' },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'kind', 'published', 'updatedAt'],
    group: 'Shop',
    description:
      'Dateien für den Downloadbereich im Händlerbereich. Für alle freigegebenen Händler dieselben. Nicht öffentlich abrufbar.',
  },
  access: {
    read: freigegebenerHaendler,
    create: authenticated,
    update: authenticated,
    delete: authenticated,
  },
  upload: {
    staticDir: VERZEICHNIS,
    /* Keine abgeleiteten Grössen: Hier liegen Preislisten und Bildpakete, die
       der Händler im Original braucht. Ein verkleinertes Produktfoto nützt ihm
       für den Druck nichts. */
    mimeTypes: [
      'application/pdf',
      'image/*',
      'application/zip',
      'application/x-zip-compressed',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/csv',
    ],
  },
  defaultSort: ['kind', 'sortOrder', 'title'],
  fields: [
    {
      name: 'published',
      type: 'checkbox',
      label: 'Für Händler sichtbar',
      defaultValue: true,
      admin: {
        position: 'sidebar',
        description: 'Ohne Haken liegt die Datei im Backend, erscheint aber im Händlerbereich nicht.',
      },
    },
    {
      name: 'sortOrder',
      type: 'number',
      label: 'Reihenfolge',
      defaultValue: 0,
      admin: { position: 'sidebar', description: 'Kleinere Zahl steht weiter oben, innerhalb der Art.' },
    },
    { name: 'title', type: 'text', label: 'Bezeichnung', required: true },
    {
      name: 'kind',
      type: 'select',
      label: 'Art',
      required: true,
      defaultValue: 'sonstiges',
      options: DATEI_ARTEN,
      admin: { description: 'Bestimmt, unter welcher Überschrift die Datei im Händlerbereich steht.' },
    },
    {
      name: 'description',
      type: 'textarea',
      label: 'Beschreibung',
      admin: { description: 'Ein bis zwei Sätze. Erscheint unter der Bezeichnung.' },
    },
  ],
}
