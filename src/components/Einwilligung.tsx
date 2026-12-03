'use client'

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

/**
 * Einwilligung in die Reichweitenmessung mit Google Analytics 4.
 *
 * GRUNDHALTUNG: Vor der Zustimmung passiert nichts. Kein Skript wird geladen,
 * keine Verbindung zu Google aufgebaut, kein Cookie gesetzt, keine IP
 * übertragen. Erst der Klick auf „Alle akzeptieren" lädt gtag.js nach. Das ist
 * die strenge Auslegung — Googles „Consent Mode" in der fortgeschrittenen
 * Fassung würde schon vorher cookielose Signale senden, also eine Verbindung zu
 * Google herstellen, bevor jemand zugestimmt hat. Genau das soll hier nicht
 * passieren.
 *
 * OHNE MESS-ID PASSIERT GAR NICHTS. Ist `NEXT_PUBLIC_GA_ID` nicht gesetzt,
 * rendert dieser Baustein nichts — kein Banner, kein Skript. Dev- und
 * Vorschauinstanzen bleiben dadurch von selbst sauber, ohne dass jemand daran
 * denken muss.
 *
 * WIDERRUF: Die Entscheidung liegt im localStorage unter einem Schlüssel, der
 * die Fassung mitführt. Ein Widerruf entfernt die Zustimmung, löscht die von
 * Google gesetzten Cookies, soweit vom Skript aus erreichbar, und lädt die
 * Seite neu — denn ein einmal geladenes gtag.js lässt sich nicht
 * zurückholen. Der Link dafür steht im Fuß jeder Seite.
 *
 * SEITENWECHSEL: Next wechselt die Seite ohne neuen Seitenaufbau. gtag zählt
 * dann von selbst nur den ersten Aufruf. Deshalb meldet `Seitenzaehler` jeden
 * weiteren Wechsel von Hand.
 */

const SCHLUESSEL = 'bulltron-einwilligung-v1'
const ZUGESTIMMT = 'alle'
const ABGELEHNT = 'notwendige'

/** Das Ereignis, mit dem der Link im Fuß das Banner wieder aufruft. */
export const EINWILLIGUNG_OEFFNEN = 'bulltron:einwilligung-oeffnen'

type Stand = typeof ZUGESTIMMT | typeof ABGELEHNT | null

/* Der Zugriff auf localStorage wirft in manchen Browsern, etwa bei
   blockierten Seitendaten. Dann gibt es eben keine gespeicherte Antwort. */
const lesen = (): Stand => {
  try {
    const wert = window.localStorage.getItem(SCHLUESSEL)
    return wert === ZUGESTIMMT || wert === ABGELEHNT ? wert : null
  } catch {
    return null
  }
}

const schreiben = (wert: Stand) => {
  try {
    if (wert === null) window.localStorage.removeItem(SCHLUESSEL)
    else window.localStorage.setItem(SCHLUESSEL, wert)
  } catch {
    /* Ohne Speicher fragt die Seite beim nächsten Aufruf erneut. Das ist
       unschön, aber korrekt: Ohne Nachweis gilt keine Zustimmung. */
  }
}

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

/** Lädt gtag.js nach und meldet den ersten Seitenaufruf. */
const gtagLaden = (messId: string) => {
  if (document.getElementById('ga4-skript')) return

  window.dataLayer = window.dataLayer || []
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments)
  }
  window.gtag('js', new Date())
  /* `anonymize_ip` braucht GA4 nicht mehr — die Kürzung geschieht dort immer.
     `ads_data_redaction` und die beiden Werbe-Signale stehen trotzdem auf
     „verweigert": Die Einwilligung ist für Reichweitenmessung eingeholt
     worden, nicht für Werbung. */
  window.gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'granted',
  })
  window.gtag('config', messId, { send_page_view: true })

  const skript = document.createElement('script')
  skript.id = 'ga4-skript'
  skript.async = true
  skript.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(messId)}`
  document.head.appendChild(skript)
}

/** Entfernt, was von Google im Browser liegt — soweit per Skript erreichbar. */
const spurenLoeschen = () => {
  const heute = new Date(0).toUTCString()
  for (const eintrag of document.cookie.split(';')) {
    const name = eintrag.trim().split('=')[0]
    if (!/^_ga|^_gid|^_gat|^_gcl/.test(name)) continue
    /* Einmal für die Domain, einmal ohne — GA setzt auf der Hauptdomain. */
    document.cookie = `${name}=; expires=${heute}; path=/`
    document.cookie = `${name}=; expires=${heute}; path=/; domain=.${window.location.hostname}`
  }
}

/* ------------------------------------------------------------------ Zähler */

const SeitenzaehlerInner = ({ messId, aktiv }: { messId: string; aktiv: boolean }) => {
  const pfad = usePathname()
  const parameter = useSearchParams()
  /* Den ersten Aufruf meldet `config` bereits. Erst ab dem zweiten zählen. */
  const ersterLauf = useRef(true)

  useEffect(() => {
    if (!aktiv || typeof window.gtag !== 'function') return
    if (ersterLauf.current) {
      ersterLauf.current = false
      return
    }
    const abfrage = parameter?.toString()
    window.gtag('event', 'page_view', {
      page_path: abfrage ? `${pfad}?${abfrage}` : pfad,
      page_location: window.location.href,
      page_title: document.title,
      send_to: messId,
    })
  }, [pfad, parameter, aktiv, messId])

  return null
}

/* useSearchParams verlangt eine Suspense-Grenze, sonst fällt jede statisch
   erzeugte Seite auf clientseitiges Rendern zurück. */
const Seitenzaehler = (eigenschaften: { messId: string; aktiv: boolean }) => (
  <Suspense fallback={null}>
    <SeitenzaehlerInner {...eigenschaften} />
  </Suspense>
)

/* ------------------------------------------------------------------ Banner */

export const Einwilligung = ({ messId }: { messId?: string }) => {
  const [stand, setStand] = useState<Stand>(null)
  const [gefragt, setGefragt] = useState(false)
  const [sichtbar, setSichtbar] = useState(false)
  const zuerst = useRef<HTMLButtonElement | null>(null)

  /* Erst nach dem ersten Bild im Browser entscheiden — auf dem Server gibt es
     keinen localStorage, und ein Banner im HTML würde kurz aufblitzen. */
  useEffect(() => {
    if (!messId) return
    const gespeichert = lesen()
    setStand(gespeichert)
    setGefragt(true)
    if (gespeichert === ZUGESTIMMT) gtagLaden(messId)
    else if (gespeichert === null) setSichtbar(true)
  }, [messId])

  /* Der Link im Fuß ruft das Banner wieder auf. */
  useEffect(() => {
    const wieder = () => setSichtbar(true)
    window.addEventListener(EINWILLIGUNG_OEFFNEN, wieder)
    return () => window.removeEventListener(EINWILLIGUNG_OEFFNEN, wieder)
  }, [])

  useEffect(() => {
    if (sichtbar) zuerst.current?.focus()
  }, [sichtbar])

  const annehmen = useCallback(() => {
    if (!messId) return
    schreiben(ZUGESTIMMT)
    setStand(ZUGESTIMMT)
    setSichtbar(false)
    gtagLaden(messId)
  }, [messId])

  const ablehnen = useCallback(() => {
    const vorher = lesen()
    schreiben(ABGELEHNT)
    setStand(ABGELEHNT)
    setSichtbar(false)
    spurenLoeschen()
    /* War vorher zugestimmt, läuft gtag.js bereits. Es lässt sich nicht
       zurücknehmen, also wird neu geladen. */
    if (vorher === ZUGESTIMMT) window.location.reload()
  }, [])

  if (!messId) return null

  return (
    <>
      <Seitenzaehler messId={messId} aktiv={gefragt && stand === ZUGESTIMMT} />

      {sichtbar ? (
        <div
          className="einwilligung"
          role="dialog"
          aria-modal="false"
          aria-labelledby="einwilligung-titel"
          aria-describedby="einwilligung-text"
        >
          <div className="container einwilligung__inhalt">
            <div>
              <p className="einwilligung__titel" id="einwilligung-titel">
                Dürfen wir mitzählen?
              </p>
              <p className="einwilligung__text" id="einwilligung-text">
                Wir würden gern mit Google Analytics messen, welche Seiten gelesen werden. Dafür
                werden Cookies gesetzt und Daten an Google übertragen, auch in die USA. Ohne deine
                Zustimmung passiert nichts davon — die Seite funktioniert vollständig. Du kannst
                deine Entscheidung jederzeit im Fuß der Seite ändern. Mehr dazu in der{' '}
                <a href="/datenschutz">Datenschutzerklärung</a>.
              </p>
            </div>

            {/* Beide Knöpfe gleich groß, gleiche Schrift, ein Klick. Ablehnen
                darf nicht schwerer sein als Zustimmen. */}
            <div className="einwilligung__knoepfe">
              <button type="button" className="btn einwilligung__knopf" onClick={annehmen} ref={zuerst}>
                Alle akzeptieren
              </button>
              <button type="button" className="btn einwilligung__knopf einwilligung__knopf--aus" onClick={ablehnen}>
                Nur notwendige
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

/** Der Link im Fuß. Öffnet das Banner erneut. */
export const EinwilligungAendern = ({ messId }: { messId?: string }) => {
  if (!messId) return null
  return (
    <button
      type="button"
      className="einwilligung__link"
      onClick={() => window.dispatchEvent(new Event(EINWILLIGUNG_OEFFNEN))}
    >
      Cookie-Einstellungen
    </button>
  )
}
