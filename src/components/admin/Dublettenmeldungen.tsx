import React from 'react'
import { getPayloadClient } from '../../lib/payload'
import { KONFLIKT_GRUND } from '../../collections/CommissionConflicts'

/**
 * Offene Dublettenmeldungen, oben im Dashboard des Backends.
 *
 * WARUM AN DIESER STELLE. Eine Meldung, die nur in einer Sammlung steht, sieht
 * nur, wer dort nachschaut. Zwei Händler, die denselben Betrieb für sich
 * beanspruchen, kosten am Jahresende Geld und zwischendurch Vertrauen — das
 * gehört auf die erste Seite, die jemand nach der Anmeldung sieht.
 *
 * Gibt es nichts zu melden, rendert der Baustein nichts. Ein dauerhaftes
 * „Alles in Ordnung" lernt man zu übersehen.
 *
 * Ein Server-Baustein: Er fragt die Datenbank selbst. Die Zugriffsrechte der
 * Sammlung stehen auf „nur Backend", und das Dashboard sieht ohnehin nur, wer
 * dort angemeldet ist.
 */

const GRUND_LABEL: Record<string, string> = Object.fromEntries(
  KONFLIKT_GRUND.map((eintrag) => [eintrag.value, eintrag.label]),
)

export const Dublettenmeldungen = async () => {
  let meldungen: Record<string, any>[] = []
  try {
    const payload = await getPayloadClient()
    const treffer = await payload.find({
      collection: 'commission-conflicts',
      where: { status: { equals: 'offen' } },
      limit: 20,
      sort: '-createdAt',
      depth: 0,
      overrideAccess: true,
    })
    meldungen = treffer.docs as Record<string, any>[]
  } catch {
    /* Beim ersten Start kann die Tabelle noch fehlen. Dann lieber nichts
       zeigen als das Dashboard zerlegen. */
    return null
  }

  if (meldungen.length === 0) return null

  return (
    <div
      style={{
        border: '1px solid #e03e51',
        borderLeftWidth: 4,
        background: 'rgba(224, 62, 81, 0.07)',
        padding: '1.1rem 1.3rem',
        marginBottom: '1.6rem',
        borderRadius: 3,
      }}
    >
      <h3 style={{ margin: '0 0 0.2rem', fontSize: '1rem' }}>
        {meldungen.length === 1
          ? 'Eine offene Dublettenmeldung'
          : `${meldungen.length} offene Dublettenmeldungen`}
      </h3>
      <p style={{ margin: '0 0 0.9rem', opacity: 0.75, fontSize: '0.88rem' }}>
        Ein Händler hat einen Unterhändler angelegt, den es offenbar schon gibt. Solange die Meldung offen steht,
        bleibt der neue Zugang gesperrt und sammelt keine Provision.
      </p>
      <ul style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.45rem' }}>
        {meldungen.map((meldung) => (
          <li key={meldung.id} style={{ fontSize: '0.92rem' }}>
            <a href={`/admin/collections/commission-conflicts/${meldung.id}`}>{meldung.headline}</a>
            <span style={{ opacity: 0.6 }}>
              {' '}
              — {GRUND_LABEL[meldung.reason] ?? meldung.reason}
              {meldung.matchValue ? `: ${meldung.matchValue}` : ''}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
