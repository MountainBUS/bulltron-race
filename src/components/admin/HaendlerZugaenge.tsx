import React from 'react'
import { getPayloadClient } from '../../lib/payload'

/**
 * Wer hat seine Registrierung abgeschlossen — und wer nicht.
 *
 * DIE FRAGE DAHINTER (Marco, 22.12.2026): Nach dem Versand von 15 Einladungen
 * war nicht zu sehen, wer den Link benutzt hat. Ein Konto besteht ab dem
 * Anlegen; ob jemals jemand damit hineingekommen ist, stand nirgends.
 *
 * FÜNF ZUSTÄNDE, und jeder sagt, was zu tun ist:
 *
 *   aktiv           Passwort gesetzt und angemeldet. Fertig.
 *   wartet          Einladung raus, aber nie angemeldet.
 *   abgelaufen      wie „wartet", nur ist der Link älter als sieben Tage —
 *                   er gilt nicht mehr, eine neue Einladung muss raus.
 *   nicht eingeladen Zugang besteht, Einladung wurde nie verschickt.
 *   gesperrt        Zugang nicht freigegeben.
 *   ohne Zugang     Betrieb auf der Karte, aber kein Konto — fast immer,
 *                   weil keine E-Mail-Adresse hinterlegt ist.
 *
 * ZU DEN ALTDATEN. Die Zeitstempel gibt es erst seit dem 22.12.2026. Wer sich
 * vorher angemeldet hat, hat kein `firstLoginAt`. Deshalb zählt zusätzlich
 * ein zweites Merkmal: Ist eine Einladung raus und steht am Konto KEIN
 * Rücksetz-Token mehr, dann wurde der Link benutzt und ein Passwort gesetzt.
 * Diese Konten stehen als „Passwort gesetzt" da — nicht als „aktiv", weil
 * eine Anmeldung damit nicht belegt ist.
 */

const FRIST_TAGE = 7

const datum = (wert?: string | null): string =>
  wert
    ? new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeZone: 'Europe/Berlin' }).format(new Date(wert))
    : '—'

type Lage = 'aktiv' | 'passwort' | 'wartet' | 'abgelaufen' | 'nicht-eingeladen' | 'gesperrt' | 'ohne-zugang'

const BESCHRIFTUNG: Record<Lage, string> = {
  aktiv: 'Angemeldet',
  passwort: 'Passwort gesetzt',
  wartet: 'Wartet auf Anmeldung',
  abgelaufen: 'Link abgelaufen',
  'nicht-eingeladen': 'Nicht eingeladen',
  gesperrt: 'Nicht freigegeben',
  'ohne-zugang': 'Kein Zugang',
}

/* Grün nur für „fertig", Rot nur für das, was wirklich hakt. Alles andere
   bleibt neutral — sonst sieht eine Liste aus 20 Betrieben nach Alarm aus. */
const FARBE: Record<Lage, string> = {
  aktiv: '#4ea96b',
  passwort: '#4ea96b',
  wartet: '#d6a028',
  abgelaufen: '#e8646f',
  'nicht-eingeladen': '#d6a028',
  gesperrt: '#8e9aa0',
  'ohne-zugang': '#e8646f',
}

/* Was oben steht, zuerst: offene Punkte vor erledigten. */
const REIHENFOLGE: Lage[] = ['abgelaufen', 'ohne-zugang', 'wartet', 'nicht-eingeladen', 'gesperrt', 'passwort', 'aktiv']

type Zeile = {
  betrieb: string
  mail: string
  lage: Lage
  eingeladen?: string | null
  angemeldet?: string | null
}

export const HaendlerZugaenge = async () => {
  let zeilen: Zeile[] = []

  try {
    const payload = await getPayloadClient()

    const haendler = await payload.find({
      collection: 'dealers',
      limit: 500,
      sort: 'name',
      depth: 0,
      overrideAccess: true,
    })

    /* `showHiddenFields` holt den Rücksetz-Token mit. Er ist das einzige
       Merkmal, an dem sich für Altdaten ablesen lässt, ob der Einladungslink
       benutzt wurde. */
    const konten = await payload.find({
      collection: 'dealer-accounts',
      limit: 500,
      depth: 0,
      overrideAccess: true,
      showHiddenFields: true,
    })

    const jetzt = Date.now()
    const nachEintrag = new Map<number, Record<string, any>>()
    const nachMail = new Map<string, Record<string, any>>()
    for (const k of konten.docs as Record<string, any>[]) {
      const verknuepft = typeof k.dealer === 'object' ? k.dealer?.id : k.dealer
      if (verknuepft) nachEintrag.set(Number(verknuepft), k)
      if (k.email) nachMail.set(String(k.email).toLowerCase(), k)
    }

    const lageVon = (k: Record<string, any>): Lage => {
      if (k.approval !== 'freigegeben') return 'gesperrt'
      if (k.firstLoginAt) return 'aktiv'
      if (!k.invitedAt) return 'nicht-eingeladen'
      /* Kein Token mehr: Der Link wurde benutzt, das Passwort steht. */
      if (!k.resetPasswordToken) return 'passwort'
      const alter = (jetzt - new Date(String(k.invitedAt)).getTime()) / 86400000
      return alter > FRIST_TAGE ? 'abgelaufen' : 'wartet'
    }

    const erfasst = new Set<number>()

    for (const d of haendler.docs as Record<string, any>[]) {
      const mail = String(d.email ?? '').trim().toLowerCase()
      const konto = nachEintrag.get(Number(d.id)) ?? (mail ? nachMail.get(mail) : undefined)

      if (!konto) {
        zeilen.push({ betrieb: String(d.name ?? ''), mail: mail || '— keine Adresse —', lage: 'ohne-zugang' })
        continue
      }

      erfasst.add(Number(konto.id))
      zeilen.push({
        betrieb: String(d.name ?? konto.companyName ?? ''),
        mail: String(konto.email ?? ''),
        lage: lageVon(konto),
        eingeladen: konto.invitedAt ?? null,
        angemeldet: konto.firstLoginAt ?? null,
      })
    }

    /* Konten ohne Eintrag auf der Händlerkarte — Unterhändler zum Beispiel. */
    for (const k of konten.docs as Record<string, any>[]) {
      if (erfasst.has(Number(k.id))) continue
      zeilen.push({
        betrieb: String(k.companyName ?? `Konto ${k.id}`),
        mail: String(k.email ?? ''),
        lage: lageVon(k),
        eingeladen: k.invitedAt ?? null,
        angemeldet: k.firstLoginAt ?? null,
      })
    }

    zeilen.sort((a, b) => {
      const d = REIHENFOLGE.indexOf(a.lage) - REIHENFOLGE.indexOf(b.lage)
      return d !== 0 ? d : a.betrieb.localeCompare(b.betrieb, 'de')
    })
  } catch {
    /* Das Dashboard darf an diesem Baustein nicht scheitern. */
    return null
  }

  if (zeilen.length === 0) return null

  const zaehle = (lage: Lage) => zeilen.filter((z) => z.lage === lage).length
  const fertig = zaehle('aktiv') + zaehle('passwort')
  const offen = zeilen.length - fertig

  return (
    <div style={{ marginBottom: '2rem' }}>
      <h2 style={{ marginBottom: '0.3rem' }}>Händlerzugänge</h2>
      <p style={{ marginTop: 0, marginBottom: '1rem', opacity: 0.75, fontSize: '0.9rem' }}>
        {fertig} von {zeilen.length} haben ihren Zugang eingerichtet, {offen}{' '}
        {offen === 1 ? 'steht noch offen' : 'stehen noch offen'}.
      </p>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
          <thead>
            <tr>
              {['Betrieb', 'Adresse', 'Stand', 'Eingeladen', 'Erste Anmeldung'].map((t, i) => (
                <th
                  key={t}
                  style={{
                    textAlign: i > 2 ? 'right' : 'left',
                    padding: '0.4rem 0.6rem',
                    borderBottom: '1px solid var(--theme-elevation-150)',
                    fontSize: '0.74rem',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    opacity: 0.7,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {zeilen.map((z) => (
              <tr key={`${z.betrieb}-${z.mail}`}>
                <td style={{ padding: '0.4rem 0.6rem', borderBottom: '1px solid var(--theme-elevation-100)' }}>
                  {z.betrieb}
                </td>
                <td
                  style={{
                    padding: '0.4rem 0.6rem',
                    borderBottom: '1px solid var(--theme-elevation-100)',
                    opacity: 0.75,
                  }}
                >
                  {z.mail}
                </td>
                <td
                  style={{
                    padding: '0.4rem 0.6rem',
                    borderBottom: '1px solid var(--theme-elevation-100)',
                    color: FARBE[z.lage],
                    whiteSpace: 'nowrap',
                  }}
                >
                  {BESCHRIFTUNG[z.lage]}
                </td>
                <td
                  style={{
                    padding: '0.4rem 0.6rem',
                    borderBottom: '1px solid var(--theme-elevation-100)',
                    textAlign: 'right',
                    whiteSpace: 'nowrap',
                    opacity: 0.75,
                  }}
                >
                  {datum(z.eingeladen)}
                </td>
                <td
                  style={{
                    padding: '0.4rem 0.6rem',
                    borderBottom: '1px solid var(--theme-elevation-100)',
                    textAlign: 'right',
                    whiteSpace: 'nowrap',
                    opacity: 0.75,
                  }}
                >
                  {datum(z.angemeldet)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p style={{ marginTop: '0.8rem', fontSize: '0.78rem', opacity: 0.6, maxWidth: '52rem' }}>
        „Passwort gesetzt“ steht bei Zugängen, die den Einladungslink benutzt haben, bevor die Anmeldungen
        aufgezeichnet wurden — seit dem 22.12.2026 wird die erste Anmeldung festgehalten. Ein abgelaufener Link
        lässt sich mit einer erneuten Einladung ersetzen:
        {' '}
        <code>HAENDLER_EINLADUNGEN_SENDEN=1 HAENDLER_EINLADUNGEN_ERNEUT=1</code>, begrenzt mit{' '}
        <code>HAENDLER_EINLADUNGEN_NUR</code>.
      </p>
    </div>
  )
}
