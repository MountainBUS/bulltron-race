'use client'

import React from 'react'

/**
 * Die Formularbausteine des Händlerbereichs.
 *
 * Registrierung und Stammdatenpflege fragen dieselben Angaben ab. Stünden sie
 * zweimal da, liefen sie auseinander — etwa wenn ein Pflichtfeld dazukommt.
 */

export type Anschrift = {
  line1: string
  line2: string
  postalCode: string
  city: string
  country: string
}

export const LEERE_ANSCHRIFT: Anschrift = { line1: '', line2: '', postalCode: '', city: '', country: 'DE' }

export const LAENDER = [
  { wert: 'DE', name: 'Deutschland' },
  { wert: 'AT', name: 'Österreich' },
  { wert: 'CH', name: 'Schweiz' },
  { wert: 'SE', name: 'Schweden' },
]

type FeldProps = {
  id: string
  label: string
  pflicht?: boolean
  hinweis?: string
  children: React.ReactNode
}

export const Feld = ({ id, label, pflicht, hinweis, children }: FeldProps) => (
  <div className="feld">
    <label className="feld__label" htmlFor={id}>
      {label}
      {pflicht ? <span className="feld__pflicht" aria-hidden="true"> *</span> : null}
    </label>
    {children}
    {hinweis ? <p className="feld__hinweis">{hinweis}</p> : null}
  </div>
)

type TextfeldProps = {
  id: string
  label: string
  wert: string
  setzen: (wert: string) => void
  typ?: string
  pflicht?: boolean
  hinweis?: string
  autoComplete?: string
  platzhalter?: string
}

export const Textfeld = ({
  id,
  label,
  wert,
  setzen,
  typ = 'text',
  pflicht,
  hinweis,
  autoComplete,
  platzhalter,
}: TextfeldProps) => (
  <Feld id={id} label={label} pflicht={pflicht} hinweis={hinweis}>
    <input
      id={id}
      type={typ}
      value={wert}
      required={pflicht}
      autoComplete={autoComplete}
      placeholder={platzhalter}
      onChange={(ereignis) => setzen(ereignis.target.value)}
    />
  </Feld>
)

type AnschriftProps = {
  praefix: string
  titel: string
  wert: Anschrift
  setzen: (wert: Anschrift) => void
  pflicht?: boolean
  /** Welche Länder zur Auswahl stehen. Ohne Angabe alle vier. */
  laender?: typeof LAENDER
}

export const AnschriftFelder = ({ praefix, titel, wert, setzen, pflicht, laender = LAENDER }: AnschriftProps) => {
  const aendern = (teil: Partial<Anschrift>) => setzen({ ...wert, ...teil })
  return (
    <div className="formular__gruppe">
      <p className="formular__titel">{titel}</p>
      <Textfeld
        id={`${praefix}-line1`}
        label="Straße und Hausnummer"
        wert={wert.line1}
        setzen={(v) => aendern({ line1: v })}
        pflicht={pflicht}
        autoComplete="address-line1"
      />
      <Textfeld
        id={`${praefix}-line2`}
        label="Adresszusatz"
        wert={wert.line2}
        setzen={(v) => aendern({ line2: v })}
        autoComplete="address-line2"
      />
      <div className="formular__reihe">
        <Textfeld
          id={`${praefix}-plz`}
          label="PLZ"
          wert={wert.postalCode}
          setzen={(v) => aendern({ postalCode: v })}
          pflicht={pflicht}
          autoComplete="postal-code"
        />
        <Textfeld
          id={`${praefix}-ort`}
          label="Ort"
          wert={wert.city}
          setzen={(v) => aendern({ city: v })}
          pflicht={pflicht}
          autoComplete="address-level2"
        />
        <Feld id={`${praefix}-land`} label="Land">
          <select
            id={`${praefix}-land`}
            value={wert.country}
            onChange={(ereignis) => aendern({ country: ereignis.target.value })}
          >
            {laender.map((land) => (
              <option key={land.wert} value={land.wert}>
                {land.name}
              </option>
            ))}
          </select>
        </Feld>
      </div>
    </div>
  )
}
