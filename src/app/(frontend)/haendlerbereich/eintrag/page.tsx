import React from 'react'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { haendlerZugang } from '../../../../lib/haendler-zugang'
import { HaendlerEintrag, type EintragDaten } from '../../../../components/HaendlerEintrag'
import { HaendlerRahmen } from '../../../../components/HaendlerRahmen'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Händlerkarte · Händlerbereich',
  robots: { index: false, follow: false },
}

/** Den Datensatz in die Form bringen, die das Formular erwartet. */
const eintragDaten = (d: Record<string, any>): EintragDaten => ({
  name: d.name ?? '',
  contactPerson: d.contactPerson ?? '',
  street: d.street ?? '',
  postalCode: d.postalCode ?? '',
  city: d.city ?? '',
  country: d.country ?? 'DE',
  phone: d.phone ?? '',
  email: d.email ?? '',
  website: d.website ?? '',
  openingHours: d.openingHours ?? '',
  instagram: d.social?.instagram ?? '',
  facebook: d.social?.facebook ?? '',
  youtube: d.social?.youtube ?? '',
  tiktok: d.social?.tiktok ?? '',
  linkedin: d.social?.linkedin ?? '',
})

export default async function EintragSeite() {
  const zugang = await haendlerZugang()
  if (zugang.art !== 'ok') redirect('/haendlerbereich')

  const { konto, payload, istUnterhaendler, cashbackSatz } = zugang

  /* Der verknüpfte Eintrag auf der Händlerkarte. Ohne Verknüpfung entfällt
     das Formular — und der Händler bekommt einen Satz, der sagt, woran es
     liegt, statt eines leeren Formulars. */
  const eintragId = typeof konto.dealer === 'object' ? (konto.dealer as any)?.id : konto.dealer
  const eintrag = eintragId
    ? ((await payload
        .findByID({ collection: 'dealers', id: eintragId, depth: 0, overrideAccess: true })
        .catch(() => null)) as Record<string, any> | null)
    : null

  return (
    <HaendlerRahmen
      aktiv="eintrag"
      firma={String(konto.companyName ?? '')}
      kennung={String(konto.email ?? '')}
      titel="Dein Eintrag auf der Karte"
      lead="Was hier steht, sehen Kunden auf der Händlerkarte. Änderungen sind sofort online."
      zeigeUnterhaendler={!istUnterhaendler && cashbackSatz > 0}
    >
      {eintrag ? (
        <HaendlerEintrag start={eintragDaten(eintrag)} />
      ) : (
        <p className="muted" style={{ maxWidth: '44rem' }}>
          Mit diesem Zugang ist noch kein Eintrag auf der Händlerkarte verknüpft. Melde dich kurz bei uns — dann
          stellen wir die Verbindung her, und du kannst deine Daten hier selbst pflegen.
        </p>
      )}
    </HaendlerRahmen>
  )
}
