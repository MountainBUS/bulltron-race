import React from 'react'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { haendlerZugang } from '../../../../lib/haendler-zugang'
import { HaendlerStammdaten } from '../../../../components/HaendlerStammdaten'
import { LEERE_ANSCHRIFT, type Anschrift } from '../../../../components/HaendlerFelder'
import { HaendlerRahmen } from '../../../../components/HaendlerRahmen'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Stammdaten · Händlerbereich',
  robots: { index: false, follow: false },
}

/** Eine Anschrift aus dem Datensatz in die Form, die das Formular erwartet. */
const anschrift = (wert: unknown): Anschrift => {
  const q = (wert ?? {}) as Record<string, unknown>
  return {
    line1: String(q.line1 ?? ''),
    line2: String(q.line2 ?? ''),
    postalCode: String(q.postalCode ?? ''),
    city: String(q.city ?? ''),
    country: typeof q.country === 'string' && q.country ? q.country : 'DE',
  }
}

export default async function StammdatenSeite() {
  const zugang = await haendlerZugang()
  if (zugang.art !== 'ok') redirect('/haendlerbereich')

  const { konto, istUnterhaendler, cashbackSatz } = zugang

  return (
    <HaendlerRahmen
      aktiv="stammdaten"
      firma={String(konto.companyName ?? '')}
      kennung={String(konto.email ?? '')}
      titel="Daten für die Rechnung"
      lead="Diese Angaben stehen auf jeder Rechnung und bestimmen, wohin geliefert wird."
      zeigeUnterhaendler={!istUnterhaendler && cashbackSatz > 0}
    >
      <HaendlerStammdaten
        start={{
          companyName: konto.companyName ?? '',
          contactPerson: konto.contactPerson ?? '',
          phone: konto.phone ?? '',
          vatId: konto.vatId ?? '',
          website: konto.website ?? '',
          billingAddress: anschrift(konto.billingAddress) ?? LEERE_ANSCHRIFT,
          shippingSameAsBilling: konto.shippingSameAsBilling !== false,
          shippingAddress: anschrift(konto.shippingAddress),
        }}
      />
    </HaendlerRahmen>
  )
}
