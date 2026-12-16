'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Feld, LAENDER, Textfeld } from './HaendlerFelder'

export type UnterhaendlerZeile = {
  id: number
  companyName: string
  email: string
  approval: string
  commissionPercent: number
  /* Aufgelaufen im laufenden Jahr, aus den Bestellungen gerechnet. */
  jahrBetrag: string
  jahrBestellungen: number
}

const STATUS_TEXT: Record<string, string> = {
  angefragt: 'wartet auf Freigabe',
  freigegeben: 'freigegeben',
  abgelehnt: 'abgelehnt',
  gesperrt: 'gesperrt',
}

const LEER = {
  companyName: '',
  email: '',
  contactPerson: '',
  phone: '',
  vatId: '',
  website: '',
  street: '',
  postalCode: '',
  city: '',
  country: 'DE',
  commissionPercent: '',
}

/**
 * Unterhändler anlegen und ihren Provisionssatz pflegen.
 *
 * WAS HIER NICHT STEHT: der Rabattsatz, zu dem der Unterhändler einkauft. Den
 * setzt der Shop, nicht der Händler — sonst bestimmte der Händler, was sein
 * Unterhändler den Shop kostet.
 *
 * Ein neu angelegter Zugang ist nicht sofort nutzbar; er wartet auf die
 * Freigabe durch den Shop. Das steht auch so in der Liste, damit niemand auf
 * eine Anmeldung wartet, die noch nicht möglich ist.
 */
export const HaendlerUnterhaendler = ({
  zeilen,
  grenze,
  jahr,
}: {
  zeilen: UnterhaendlerZeile[]
  grenze: number
  jahr: number
}) => {
  const router = useRouter()
  const [neu, setNeu] = useState({ ...LEER })
  const [offen, setOffen] = useState(zeilen.length === 0)
  const [meldung, setMeldung] = useState<string | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)

  const setze = (feld: keyof typeof LEER) => (wert: string) => setNeu((alt) => ({ ...alt, [feld]: wert }))

  const anlegen = async (ereignis: React.FormEvent) => {
    ereignis.preventDefault()
    setLaeuft(true)
    setFehler(null)
    setMeldung(null)
    try {
      const antwort = await fetch('/shop/api/haendler/unterhaendler', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...neu, commissionPercent: neu.commissionPercent || 0 }),
      })
      const ergebnis = await antwort.json().catch(() => ({}))
      if (!antwort.ok) throw new Error(ergebnis.error || 'Konnte nicht angelegt werden.')
      setMeldung(ergebnis.hinweis || 'Angelegt.')
      setNeu({ ...LEER })
      setOffen(false)
      router.refresh()
    } catch (gefangen) {
      setFehler(gefangen instanceof Error ? gefangen.message : 'Unbekannter Fehler.')
    } finally {
      setLaeuft(false)
    }
  }

  const grenzeText = String(grenze).replace('.', ',')

  return (
    <div>
      {zeilen.length > 0 ? (
        <div className="konto-tabelle__huelle">
          <table className="konto-tabelle">
            <thead>
              <tr>
                <th scope="col">Unterhändler</th>
                <th scope="col">Stand</th>
                <th scope="col">Satz</th>
                <th scope="col">{jahr}: Bestellungen</th>
                <th scope="col">{jahr}: Provision</th>
              </tr>
            </thead>
            <tbody>
              {zeilen.map((zeile) => (
                <SatzZeile key={zeile.id} zeile={zeile} grenze={grenze} />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">
          Noch kein Unterhändler angelegt. Für jeden Betrieb, den du hier einträgst, bekommst du eine Provision auf
          dessen Bestellungen — abgerechnet einmal im Jahr.
        </p>
      )}

      {meldung ? (
        <div className="notice notice--info" role="status" style={{ marginTop: '1.4rem', maxWidth: '44rem' }}>
          {meldung}
        </div>
      ) : null}

      <div style={{ marginTop: '1.6rem' }}>
        {offen ? null : (
          <button type="button" className="btn btn--ghost" onClick={() => setOffen(true)}>
            Unterhändler anlegen
          </button>
        )}
      </div>

      {offen ? (
        <form className="formular" onSubmit={anlegen} style={{ maxWidth: '44rem', marginTop: '1.6rem' }}>
          <div className="formular__gruppe">
            <p className="formular__titel">Neuer Unterhändler</p>
            <p className="feld__hinweis" style={{ marginTop: '-0.4rem' }}>
              Der Betrieb bekommt einen eigenen Zugang mit eigenen Preisen. Wir prüfen ihn und schalten ihn frei;
              danach erhält er eine Einladung per E-Mail. Bestellt er, bekommst du deinen Satz auf den
              Nettowarenwert.
            </p>
            <Textfeld id="uh-firma" label="Firma" wert={neu.companyName} setzen={setze('companyName')} pflicht />
            <div className="formular__reihe">
              <Textfeld id="uh-mail" label="E-Mail" typ="email" wert={neu.email} setzen={setze('email')} pflicht />
              <Textfeld id="uh-person" label="Ansprechpartner" wert={neu.contactPerson} setzen={setze('contactPerson')} />
            </div>
            <div className="formular__reihe">
              <Textfeld id="uh-telefon" label="Telefon" typ="tel" wert={neu.phone} setzen={setze('phone')} />
              <Textfeld
                id="uh-ustid"
                label="USt-IdNr."
                wert={neu.vatId}
                setzen={setze('vatId')}
                hinweis="Hilft uns, Doppelmeldungen zu erkennen."
              />
            </div>
          </div>

          <div className="formular__gruppe">
            <p className="formular__titel">Anschrift</p>
            <Textfeld id="uh-strasse" label="Straße und Hausnummer" wert={neu.street} setzen={setze('street')} />
            <div className="formular__reihe">
              <Textfeld id="uh-plz" label="PLZ" wert={neu.postalCode} setzen={setze('postalCode')} />
              <Textfeld id="uh-ort" label="Ort" wert={neu.city} setzen={setze('city')} />
              <Feld id="uh-land" label="Land">
                <select id="uh-land" value={neu.country} onChange={(e) => setze('country')(e.target.value)}>
                  {LAENDER.map((land) => (
                    <option key={land.wert} value={land.wert}>
                      {land.name}
                    </option>
                  ))}
                </select>
              </Feld>
            </div>
          </div>

          <div className="formular__gruppe">
            <Textfeld
              id="uh-satz"
              label="Deine Provision in Prozent"
              wert={neu.commissionPercent}
              setzen={setze('commissionPercent')}
              platzhalter="0"
              hinweis={`Höchstens ${grenzeText} Prozent. Gerechnet auf den Nettowarenwert bezahlter Bestellungen — ohne Umsatzsteuer, ohne Versand, ohne Dropshipping-Zuschlag.`}
            />
          </div>

          {fehler ? (
            <div className="notice" role="status">
              {fehler}
            </div>
          ) : null}

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button type="submit" className="btn" disabled={laeuft}>
              {laeuft ? 'Wird angelegt …' : 'Anlegen'}
            </button>
            {zeilen.length > 0 ? (
              <button type="button" className="btn btn--ghost" onClick={() => setOffen(false)} disabled={laeuft}>
                Abbrechen
              </button>
            ) : null}
          </div>
        </form>
      ) : null}
    </div>
  )
}

/** Eine Zeile der Liste — der Satz lässt sich darin ändern. */
const SatzZeile = ({ zeile, grenze }: { zeile: UnterhaendlerZeile; grenze: number }) => {
  const router = useRouter()
  const [satz, setSatz] = useState(String(zeile.commissionPercent).replace('.', ','))
  const [laeuft, setLaeuft] = useState(false)
  const [hinweis, setHinweis] = useState<string | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)

  const geaendert = satz.replace(',', '.') !== String(zeile.commissionPercent)

  const speichern = async () => {
    setLaeuft(true)
    setFehler(null)
    setHinweis(null)
    try {
      const antwort = await fetch('/shop/api/haendler/unterhaendler', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: zeile.id, commissionPercent: satz.replace(',', '.') }),
      })
      const ergebnis = await antwort.json().catch(() => ({}))
      if (!antwort.ok) throw new Error(ergebnis.error || 'Konnte nicht gespeichert werden.')
      setHinweis(ergebnis.hinweis || 'Gespeichert.')
      router.refresh()
    } catch (gefangen) {
      setFehler(gefangen instanceof Error ? gefangen.message : 'Unbekannter Fehler.')
    } finally {
      setLaeuft(false)
    }
  }

  return (
    <tr>
      <td>
        {zeile.companyName}
        <br />
        <span className="muted" style={{ fontSize: '0.86rem' }}>
          {zeile.email}
        </span>
        {fehler ? (
          <>
            <br />
            <span style={{ color: 'var(--primary-bright)', fontSize: '0.86rem' }}>{fehler}</span>
          </>
        ) : null}
        {hinweis ? (
          <>
            <br />
            <span className="muted" style={{ fontSize: '0.86rem' }}>
              {hinweis}
            </span>
          </>
        ) : null}
      </td>
      <td>{STATUS_TEXT[zeile.approval] ?? zeile.approval}</td>
      <td>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <input
            type="text"
            inputMode="decimal"
            value={satz}
            aria-label={`Provision für ${zeile.companyName} in Prozent, höchstens ${grenze}`}
            onChange={(e) => setSatz(e.target.value)}
            style={{ width: '5rem' }}
          />
          <span>%</span>
          {geaendert ? (
            <button type="button" className="btn btn--sm" onClick={speichern} disabled={laeuft}>
              {laeuft ? '…' : 'Setzen'}
            </button>
          ) : null}
        </span>
      </td>
      <td className="mono-num">{zeile.jahrBestellungen}</td>
      <td className="mono-num">{zeile.jahrBetrag}</td>
    </tr>
  )
}
