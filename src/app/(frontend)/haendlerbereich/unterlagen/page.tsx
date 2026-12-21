import React from 'react'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { haendlerZugang } from '../../../../lib/haendler-zugang'
import { DATEI_ARTEN } from '../../../../collections/DealerFiles'
import { IconDownload } from '../../../../components/Icons'
import { HaendlerRahmen } from '../../../../components/HaendlerRahmen'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Unterlagen · Händlerbereich',
  robots: { index: false, follow: false },
}

/** Dateigröße in der Einheit, die ein Mensch lesen mag. */
const dateigroesse = (bytes?: number | null): string => {
  if (typeof bytes !== 'number' || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

export default async function UnterlagenSeite() {
  const zugang = await haendlerZugang()
  if (zugang.art !== 'ok') redirect('/haendlerbereich')

  const { konto, payload, istUnterhaendler, cashbackSatz } = zugang

  /* `overrideAccess` ist hier richtig: Die Leserechte der Sammlung greifen
     beim Abruf der Datei selbst — dass diese Seite überhaupt gerendert wird,
     setzt eine freigegebene Anmeldung voraus. */
  const dateien = await payload.find({
    collection: 'dealer-files',
    where: { published: { equals: true } },
    limit: 200,
    sort: ['kind', 'sortOrder', 'title'],
    depth: 0,
    overrideAccess: true,
  })

  return (
    <HaendlerRahmen
      aktiv="unterlagen"
      firma={String(konto.companyName ?? '')}
      kennung={String(konto.email ?? '')}
      titel="Unterlagen"
      lead="Preisliste, Datenblätter und alles Weitere, was wir für euch hinterlegt haben."
      zeigeUnterhaendler={!istUnterhaendler && cashbackSatz > 0}
    >
      {dateien.docs.length === 0 ? (
        <p className="muted">Hier erscheinen Preisliste, Bilder und Unterlagen, sobald wir die ersten hinterlegt haben.</p>
      ) : (
        DATEI_ARTEN.filter((art) => dateien.docs.some((d: any) => d.kind === art.value)).map((art) => (
          <div key={art.value} className="download-gruppe">
            <h3 className="download-gruppe__titel">{art.label}</h3>
            <ul className="download-liste">
              {dateien.docs
                .filter((d: any) => d.kind === art.value)
                .map((datei: any) => (
                  <li key={datei.id}>
                    <a href={datei.url} download className="download-zeile">
                      <span className="download-zeile__symbol" aria-hidden="true">
                        <IconDownload />
                      </span>
                      <span className="download-zeile__text">
                        <span className="download-zeile__titel">{datei.title}</span>
                        {datei.description ? (
                          <span className="download-zeile__sub">{datei.description}</span>
                        ) : null}
                      </span>
                      <span className="download-zeile__meta">{dateigroesse(datei.filesize)}</span>
                    </a>
                  </li>
                ))}
            </ul>
          </div>
        ))
      )}
    </HaendlerRahmen>
  )
}
