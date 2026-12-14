import type { Access } from 'payload'

export const anyone: Access = () => true

/**
 * Angemeldet im Backend.
 *
 * ACHTUNG, DAS WAR EINMAL ANDERS: Bis zu den Händlerkonten gab es nur eine
 * Anmeldesammlung, und „angemeldet" hiess zwangsläufig „Benutzer des
 * Backends". Seit es eine zweite Sammlung gibt, ist ein angemeldeter Händler
 * ebenfalls `req.user` — ein blosses `Boolean(user)` hätte ihm über die
 * Schnittstelle Lese- und Schreibrechte auf Bestellungen, Rechnungen,
 * Gutscheine, Produkte und die Einstellungen gegeben. Nachgemessen am
 * 07.12.2026: `GET /api/orders` antwortete einem angemeldeten Händler mit 200
 * und allen Kundendaten.
 *
 * Deshalb prüft die Regel die Sammlung. Jede bestehende Verwendung behält
 * damit genau die Bedeutung, die sie vorher hatte.
 */
export const authenticated: Access = ({ req: { user } }) => user?.collection === 'users'

/**
 * Nur Benutzer des Backends. Gleichbedeutend mit `authenticated` — der Name
 * steht dort, wo die Absicht „das darf nur die Verwaltung" ausdrücklich
 * benannt werden soll.
 */
export const istAdmin: Access = authenticated

/** Das eigene Händlerkonto — und für Backend-Benutzer alle. */
export const eigenesKonto: Access = ({ req: { user } }) => {
  if (!user) return false
  if (user.collection === 'users') return true
  if (user.collection === 'dealer-accounts') return { id: { equals: user.id } }
  return false
}

/**
 * Freigegebene Händler — und Benutzer des Backends.
 *
 * Für den Downloadbereich: Die Dateien liegen ausserhalb des öffentlichen
 * Verzeichnisses und werden von Payload ausgeliefert, nicht von Next. Damit
 * entscheidet diese Regel bei jedem einzelnen Abruf, auch wenn jemand die
 * Dateiadresse weiterreicht.
 *
 * Geprüft wird nicht nur die Sammlung, sondern auch die Freigabe: Ein Konto im
 * Zustand „angefragt" kann sich zwar nicht anmelden (siehe beforeLogin in den
 * Händlerkonten), aber die Regel soll nicht davon abhängen, dass jener Haken
 * woanders richtig sitzt.
 */
export const freigegebenerHaendler: Access = ({ req: { user } }) => {
  if (!user) return false
  if (user.collection === 'users') return true
  if (user.collection !== 'dealer-accounts') return false
  return (user as Record<string, any>).approval === 'freigegeben'
}
