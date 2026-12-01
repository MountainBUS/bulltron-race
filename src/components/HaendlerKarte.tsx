'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ausschnittFuer,
  imAusschnitt,
  projizieren,
  type Ausschnitt,
  type Kartendaten,
} from '../lib/karte'
import { landName } from '../lib/laender'

/**
 * Standortkarte der Händler.
 *
 * Bewusst ohne Kachelserver. Eine Karte aus Kacheln bedeutet einen fremden
 * Server, der die IP jedes Besuchers sieht — und damit eine Einwilligung und
 * ein Banner, auf das die Seite bisher verzichtet. Dazu kommt die Rechtslage
 * bei den Anbietern: Der öffentliche Kachelserver von OpenStreetMap behält
 * sich vor, gewerblichen Seiten den Zugang jederzeit und ohne Vorwarnung zu
 * entziehen, und die kostenlosen Tarife der üblichen Anbieter schließen
 * gewerbliche Nutzung ausdrücklich aus.
 *
 * Diese Karte zeichnet stattdessen die Umrisse selbst, aus einer statischen
 * Datei: 92 KB auf der Platte, rund 36 KB komprimiert über die Leitung
 * (nachgemessen). Kein Anbieter, kein Schlüssel, keine monatliche Grenze,
 * keine Übertragung an Dritte — und sie funktioniert in zehn Jahren noch
 * genauso.
 *
 * Was sie dafür nicht kann: hineinzoomen bis auf Straßenebene. Das braucht sie
 * auch nicht — sie beantwortet „wo sitzen die Händler ungefähr", die Adresse
 * steht in der Liste daneben, und „Route planen" an jedem Eintrag öffnet den
 * Kartendienst der Wahl.
 *
 * Der Ausschnitt ist dagegen nicht fest: Er folgt den Punkten, die gerade
 * gezeigt werden (`ausschnittFuer` in `lib/karte`), und ändert sich mit Filter
 * und Umkreissuche. Die Marker wachsen dabei nicht mit — sie werden
 * gegengerechnet, damit eine Nadel in jeder Zoomstufe gleich groß bleibt und
 * ihre Spitze auf dem Ort stehen bleibt.
 */

const STATUS_LABEL: Record<string, string> = {
  haendler: 'Händler',
  einbaupartner: 'Einbaupartner',
}

export type Kartenpunkt = {
  id: string
  name: string
  lat?: number | null
  lng?: number | null
  featured?: boolean
  distanz?: number | null
  /* Für die Hover-Karte am Marker. Alles optional: fehlt eine Angabe, fällt die
     Zeile weg, statt eine leere Zeile zu hinterlassen. */
  street?: string | null
  postalCode?: string | null
  city?: string | null
  country?: string | null
  status?: string[]
  statusFreitext?: string | null
  website?: string | null
}

type Props = {
  haendler: Kartenpunkt[]
  standort?: { lat: number; lng: number; label: string } | null
  /** Wird beim Klick auf einen Marker gerufen — die Liste springt dann dorthin. */
  onAuswahl?: (id: string) => void
}

/** Adresse ohne Protokoll und ohne Schrägstrich am Ende — das liest sich besser. */
const webseiteBeschriften = (adresse: string): string =>
  adresse.replace(/^https?:\/\//i, '').replace(/\/+$/, '')

/** Ein Eintrag im Backend darf „example.de" ohne Protokoll enthalten. */
const webseiteZiel = (adresse: string): string =>
  /^https?:\/\//i.test(adresse) ? adresse : `https://${adresse}`

export const HaendlerKarte = ({ haendler, standort, onAuswahl }: Props) => {
  const [karte, setKarte] = useState<Kartendaten | null>(null)
  const [fehler, setFehler] = useState(false)
  const [aktiv, setAktiv] = useState<string | null>(null)
  const geladen = useRef(false)

  /* Die Hover-Karte enthält einen Link. Ohne Nachlauf wäre er unerreichbar: Der
     Zeiger verlässt den Marker, bevor er die Karte erreicht, und sie wäre schon
     wieder zu. Deshalb schließt sie verzögert, und wer die Karte selbst betritt,
     bricht das Schließen ab. */
  const schliessen = useRef<number | null>(null)
  const zeigen = (id: string) => {
    if (schliessen.current !== null) window.clearTimeout(schliessen.current)
    schliessen.current = null
    setAktiv(id)
  }
  const spaeterSchliessen = () => {
    if (schliessen.current !== null) window.clearTimeout(schliessen.current)
    schliessen.current = window.setTimeout(() => setAktiv(null), 180)
  }
  useEffect(() => () => {
    if (schliessen.current !== null) window.clearTimeout(schliessen.current)
  }, [])

  /* Erst laden, wenn die Karte wirklich gebraucht wird — die Datei ist klein,
     aber die Händlerseite soll ohne sie vollständig nutzbar sein. */
  useEffect(() => {
    if (geladen.current) return
    geladen.current = true
    fetch('/daten/karte-dach.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Kartendaten) => setKarte(d))
      .catch(() => setFehler(true))
  }, [])

  const punkte = useMemo(() => {
    if (!karte) return []
    return haendler
      .filter((h) => typeof h.lat === 'number' && typeof h.lng === 'number')
      .filter((h) => imAusschnitt(karte, h.lat as number, h.lng as number))
      .map((h) => ({ ...h, ...projizieren(karte, h.lat as number, h.lng as number) }))
      /* Hervorgehobene zuletzt zeichnen: In SVG liegt oben, was später kommt.
         Sonst verschwindet der größere Marker unter einem kleinen daneben. */
      .sort((a, b) => Number(Boolean(a.featured)) - Number(Boolean(b.featured)))
  }, [karte, haendler])

  const eigenerPunkt = useMemo(() => {
    if (!karte || !standort) return null
    if (!imAusschnitt(karte, standort.lat, standort.lng)) return null
    return { ...projizieren(karte, standort.lat, standort.lng), label: standort.label }
  }, [karte, standort])

  /* Wohin der Ausschnitt gehört: um die gezeigten Punkte herum. Der eigene
     Standort zählt mit, sonst läge der Ausgangspunkt einer Umkreissuche
     womöglich außerhalb des Bildes. */
  const ziel = useMemo(() => {
    if (!karte) return null
    return ausschnittFuer(
      karte,
      eigenerPunkt ? [...punkte, { x: eigenerPunkt.x, y: eigenerPunkt.y }] : punkte,
    )
  }, [karte, punkte, eigenerPunkt])

  /* Der Ausschnitt springt nicht, er fährt. Beim ersten Bild gibt es nichts zu
     fahren, und wer Bewegung abgeschaltet hat, bekommt sie auch hier nicht. */
  const [ansicht, setAnsicht] = useState<Ausschnitt | null>(null)
  const jetzige = useRef<Ausschnitt | null>(null)
  const lauf = useRef<number | null>(null)

  useEffect(() => {
    if (!ziel) return
    const von = jetzige.current
    if (lauf.current !== null) window.cancelAnimationFrame(lauf.current)
    lauf.current = null

    const sofort =
      !von || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
    if (sofort) {
      jetzige.current = ziel
      setAnsicht(ziel)
      return
    }

    const beginn = performance.now()
    const dauer = 420
    const schritt = (nun: number) => {
      const t = Math.min(1, (nun - beginn) / dauer)
      /* Weich an beiden Enden, damit die Bewegung nicht ruckt. */
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
      const naechste: Ausschnitt = {
        x: von.x + (ziel.x - von.x) * e,
        y: von.y + (ziel.y - von.y) * e,
        breite: von.breite + (ziel.breite - von.breite) * e,
        hoehe: von.hoehe + (ziel.hoehe - von.hoehe) * e,
      }
      jetzige.current = naechste
      setAnsicht(naechste)
      lauf.current = t < 1 ? window.requestAnimationFrame(schritt) : null
    }
    lauf.current = window.requestAnimationFrame(schritt)

    return () => {
      if (lauf.current !== null) window.cancelAnimationFrame(lauf.current)
      lauf.current = null
    }
  }, [ziel])

  const offen = punkte.find((p) => p.id === aktiv) ?? null

  if (fehler) return null
  if (!karte) return <div className="haendler-karte haendler-karte--laedt" aria-hidden="true" />

  /* Beim allerersten Bild hat der Effekt oben noch nicht gelaufen. */
  const sicht: Ausschnitt = ansicht ?? ziel ?? { x: 0, y: 0, breite: karte.breite, hoehe: karte.hoehe }

  /* Wie weit die Karte hineingeht. Alles, was auf dem Schirm gleich groß
     bleiben soll, wird damit gegengerechnet. */
  const zoom = karte.breite / sicht.breite

  /* Anteilig im sichtbaren Ausschnitt, damit die Hover-Karte als normales HTML
     über dem SVG sitzt und in jeder Breite mitwandert. */
  const links = (x: number) => ((x - sicht.x) / sicht.breite) * 100
  const oben = (y: number) => ((y - sicht.y) / sicht.hoehe) * 100

  /* Zwei verschiedene Gründe, warum ein Partner fehlen kann, und sie dürfen
     nicht verwechselt werden: Ohne Koordinaten weiß die Karte nicht wohin —
     außerhalb des Ausschnitts weiß sie es sehr wohl, zeigt aber nur
     Deutschland, Österreich und die Schweiz. Ein Händler in Schweden ist nicht
     „ohne Koordinaten". */
  const ohneKoordinaten = haendler.filter(
    (h) => typeof h.lat !== 'number' || typeof h.lng !== 'number',
  ).length
  const ausserhalb = haendler.length - punkte.length - ohneKoordinaten

  const gruende: string[] = []
  if (ohneKoordinaten > 0)
    gruende.push(
      ohneKoordinaten === 1 ? 'bei einem fehlen die Koordinaten' : `bei ${ohneKoordinaten} fehlen die Koordinaten`,
    )
  if (ausserhalb > 0)
    gruende.push(
      ausserhalb === 1
        ? 'einer liegt außerhalb des Ausschnitts'
        : `${ausserhalb} liegen außerhalb des Ausschnitts`,
    )

  const bildunterschrift =
    punkte.length === haendler.length
      ? `${punkte.length} ${punkte.length === 1 ? 'Partner' : 'Partner'} auf der Karte`
      : `${punkte.length} von ${haendler.length} Partnern auf der Karte — ${gruende.join(', ')}`

  /* Oben am Rand klappt die Karte nach unten, sonst stünde sie außerhalb des
     Bildes. Links und rechts am Rand rückt sie an die jeweilige Kante. */
  const offenLinks = offen ? links(offen.x) : 0
  const offenOben = offen ? oben(offen.y) : 0
  const unten = offen ? offenOben < 34 : false
  const seite = offen ? (offenLinks < 26 ? 'links' : offenLinks > 74 ? 'rechts' : 'mitte') : 'mitte'

  return (
    <figure className="haendler-karte">
      <div className="haendler-karte__buehne">
        <svg
          viewBox={`${sicht.x} ${sicht.y} ${sicht.breite} ${sicht.hoehe}`}
          /* Die Umrisslinien liegen außerhalb der gegengerechneten Marker und
             würden beim Hineinfahren dicker werden. Ihre Stärke steht in der
             CSS-Datei und wird dort mit diesem Faktor multipliziert. Bewusst
             der Kehrwert und nicht der Zoom selbst: Division durch eine
             Variable ist in `calc` nicht überall erlaubt, Multiplikation
             immer. */
          style={{ ['--karte-strich' as string]: 1 / zoom }}
          role="img"
          aria-label={`Standorte von ${punkte.length} ${punkte.length === 1 ? 'Partner' : 'Partnern'} in Nord- und Mitteleuropa`}
        >
          {Object.entries(karte.umgebung).map(([name, d]) => (
            <path key={name} d={d} className="haendler-karte__nachbar" />
          ))}
          {Object.entries(karte.kernlaender).map(([name, d]) => (
            <path key={name} d={d} className="haendler-karte__land" />
          ))}

          {eigenerPunkt ? (
            <g
              className="haendler-karte__standort"
              transform={`translate(${eigenerPunkt.x} ${eigenerPunkt.y}) scale(${1 / zoom})`}
            >
              <circle cx={0} cy={0} r={16} className="haendler-karte__standort-hof" />
              <circle cx={0} cy={0} r={6} />
              <title>{eigenerPunkt.label}</title>
            </g>
          ) : null}

          {punkte.map((p) => {
            /* Die Beschriftung trägt dieselben Angaben wie die Hover-Karte —
               die ist für Vorlesesoftware ausgeblendet, weil ihr Link außerhalb
               der Tab-Reihenfolge liegt. Vollständig bedienbar ist der Eintrag
               in der Liste darunter. */
            const arten = [...(p.status ?? []).map((s) => STATUS_LABEL[s] ?? s), p.statusFreitext]
              .filter(Boolean)
              .join(', ')
            const beschriftung = [
              p.name,
              [p.postalCode, p.city].filter(Boolean).join(' '),
              arten,
              typeof p.distanz === 'number' ? `${Math.round(p.distanz)} Kilometer entfernt` : '',
            ]
              .filter(Boolean)
              .join(', ')

            return (
              <g
                key={p.id}
                className={`haendler-karte__marker${aktiv === p.id ? ' haendler-karte__marker--aktiv' : ''}${
                  p.featured ? ' haendler-karte__marker--hervor' : ''
                }`}
                /* Die Spitze der Nadel sitzt im eigenen Koordinatensystem auf
                   (0,0). Deshalb darf hier um den Ursprung skaliert werden: Die
                   Nadel bleibt gleich groß, ihre Spitze bleibt auf dem Ort. */
                transform={`translate(${p.x} ${p.y}) scale(${1 / zoom})`}
                tabIndex={0}
                role="button"
                aria-label={beschriftung}
                onMouseEnter={() => zeigen(p.id)}
                onMouseLeave={spaeterSchliessen}
                onFocus={() => zeigen(p.id)}
                onBlur={spaeterSchliessen}
                onClick={() => onAuswahl?.(p.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onAuswahl?.(p.id)
                  }
                  if (e.key === 'Escape') setAktiv(null)
                }}
              >
                {/* Der Hof liegt hinter der Nadel und wird beim Überfahren
                    eingeblendet. Bewusst kein `transform: scale` auf der Nadel:
                    Der Bezugspunkt einer CSS-Transformation im SVG ist die Mitte
                    des eigenen Kastens, nicht die Spitze — gemessen wanderte die
                    Spitze dabei um 3,5 Bildpunkte vom Ort weg. */}
                <circle
                  cx={0}
                  cy={p.featured ? -28 : -19.5}
                  r={p.featured ? 30 : 17}
                  className="haendler-karte__hof"
                />
                {p.featured ? (
                  <circle cx={0} cy={-28} r={22} className="haendler-karte__ring" />
                ) : null}
                {/* Tropfenform: Spitze sitzt genau auf dem Ort, Kreis darüber.
                    Der hervorgehobene Partner bekommt dieselbe Form in groß —
                    als eigene Geometrie, damit die Spitze am Ort bleibt. */}
                <path
                  d={
                    p.featured
                      ? 'M0 0 L-13 -20.3 A15.2 15.2 0 1 1 13 -20.3 Z'
                      : 'M0 0 L-9 -14 A10.5 10.5 0 1 1 9 -14 Z'
                  }
                  className="haendler-karte__nadel"
                />
                <circle
                  cx={0}
                  cy={p.featured ? -29 : -20}
                  r={p.featured ? 6.1 : 4.2}
                  className="haendler-karte__punkt"
                />
              </g>
            )
          })}
        </svg>

        {/* Namensfahne am hervorgehobenen Partner: Er soll auch ohne Zeiger und
            ohne Antippen als solcher zu erkennen sein. Der Text kommt aus dem
            Namen im Backend, nichts wird dazugedichtet. */}
        {punkte
          .filter((p) => p.featured)
          .map((p) => (
            <span
              key={`fahne-${p.id}`}
              className={`haendler-karte__fahne${
                links(p.x) > 55 ? ' haendler-karte__fahne--links' : ''
              }`}
              style={{
                left: `${links(p.x)}%`,
                /* Auf Höhe des Nadelkopfs, nicht der Spitze. Die 28 Einheiten
                   gelten für den ungezoomten Marker, also durch den Zoom
                   teilen — die Fahne bleibt sonst beim Hineinfahren zurück. */
                top: `${oben(p.y - 28 / zoom)}%`,
              }}
              aria-hidden="true"
            >
              {p.name}
            </span>
          ))}

        {offen ? (
          <div
            className={`haendler-karte__info haendler-karte__info--${seite}${
              unten ? ' haendler-karte__info--unten' : ''
            }`}
            style={{ left: `${offenLinks}%`, top: `${offenOben}%` }}
            aria-hidden="true"
            onMouseEnter={() => zeigen(offen.id)}
            onMouseLeave={spaeterSchliessen}
          >
            <p className="haendler-karte__info-name">{offen.name}</p>

            {offen.street || offen.postalCode || offen.city ? (
              <p className="haendler-karte__info-ort">
                {offen.street ? (
                  <>
                    {offen.street}
                    <br />
                  </>
                ) : null}
                {[offen.postalCode, offen.city].filter(Boolean).join(' ')}
                {landName(offen.country) ? (
                  <>
                    <br />
                    {landName(offen.country)}
                  </>
                ) : null}
              </p>
            ) : null}

            {(offen.status ?? []).length > 0 || offen.statusFreitext ? (
              <p className="haendler-karte__info-arten">
                {(offen.status ?? []).map((s) => (
                  <span key={s} className="haendler-karte__info-art">
                    {STATUS_LABEL[s] ?? s}
                  </span>
                ))}
                {offen.statusFreitext ? (
                  <span className="haendler-karte__info-art haendler-karte__info-art--frei">
                    {offen.statusFreitext}
                  </span>
                ) : null}
              </p>
            ) : null}

            {offen.website ? (
              <a
                className="haendler-karte__info-link"
                href={webseiteZiel(offen.website)}
                target="_blank"
                rel="noopener noreferrer"
                tabIndex={-1}
              >
                {webseiteBeschriften(offen.website)}
              </a>
            ) : null}
          </div>
        ) : null}
      </div>

      <figcaption>{bildunterschrift}</figcaption>
    </figure>
  )
}
