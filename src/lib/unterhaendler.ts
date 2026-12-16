/**
 * Unterhändler und Provision — die Regeln an einer Stelle.
 *
 * Diese Datei kommt ohne Payload aus, damit sie sich einzeln prüfen lässt und
 * Skripte sie laden können, ohne die ganze Konfiguration mitzuziehen.
 */

/* ------------------------------------------------------------- Rechnen --- */

/**
 * Bestellstatus, die als bezahlt gelten.
 *
 * `open` fehlt mit Absicht: Eine Bestellung auf Rechnung steht so lange auf
 * „offen", bis jemand den Zahlungseingang vermerkt. Provision auf Geld zu
 * zahlen, das noch nicht da ist, wäre ein Vorschuss. `cancelled` und
 * `refunded` fallen ebenso heraus, `enquiry` ist noch keine Bestellung.
 */
export const BEZAHLTE_STATUS = ['paid', 'processing', 'shipped'] as const

export const istBezahlt = (status?: string | null): boolean =>
  BEZAHLTE_STATUS.includes(String(status) as (typeof BEZAHLTE_STATUS)[number])

/**
 * Provisionsbetrag in Euro, auf den Cent gerundet.
 *
 * Gerundet wird einmal, am Ende — nicht je Bestellung und dann noch einmal in
 * der Summe. Das Skript rechnet deshalb erst die Grundlage je Unterhändler
 * zusammen und ruft diese Funktion einmal.
 */
export const provisionBetrag = (grundlageEuro: number, satzProzent: number): number => {
  if (!Number.isFinite(grundlageEuro) || !Number.isFinite(satzProzent)) return 0
  if (grundlageEuro <= 0 || satzProzent <= 0) return 0
  return Math.round(grundlageEuro * satzProzent) / 100
}

/* -------------------------------------------------------- Vergleichen --- */

/**
 * Rechtsformen, die beim Vergleich zweier Firmennamen wegfallen.
 *
 * „Müller GmbH" und „Müller" sollen als derselbe Betrieb auffallen, wenn
 * dieselbe Postleitzahl dahintersteht. Dass dabei gelegentlich „Müller GmbH"
 * und „Müller KG" zusammenfallen, ist gewollt: Die Prüfung meldet, sie sperrt
 * nicht endgültig.
 */
const RECHTSFORMEN = [
  'gmbh und co kg',
  'gmbh co kg',
  'gmbh',
  'mbh',
  'ug haftungsbeschraenkt',
  'ug',
  'ag',
  'kgaa',
  'kg',
  'ohg',
  'gbr',
  'ek',
  'eu',
  'ev',
  'se',
  'ltd',
  'bv',
  'srl',
  'sarl',
  'inc',
  'llc',
]

/** Umlaute und ß in eine Form bringen, die sich vergleichen lässt. */
const entumlauten = (wert: string): string =>
  wert
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')

/**
 * Firmenname auf seinen Kern.
 *
 * Kleinschreibung, Umlaute aufgelöst, alles außer Buchstaben und Ziffern raus,
 * dann die Rechtsform am Ende abgeschnitten. „fahrstil DeePartment e.U." und
 * „Fahrstil Deepartment eU" ergeben denselben Wert.
 */
export const nameSchluessel = (wert?: string | null): string => {
  if (!wert) return ''
  let s = entumlauten(String(wert).toLowerCase())
  /* Punkte fallen ersatzlos weg, bevor der Rest zu Leerzeichen wird. Sonst
     zerfiele „e.U." in die zwei Wörter „e" und „u" und die Rechtsform würde
     nicht mehr erkannt. Nachgemessen an „fahrstil DeePartment e.U.". */
  s = s.replace(/\./g, '')
  s = s.replace(/[^a-z0-9]+/g, ' ').trim()
  let geaendert = true
  while (geaendert) {
    geaendert = false
    for (const form of RECHTSFORMEN) {
      if (s.endsWith(` ${form}`)) {
        s = s.slice(0, -(form.length + 1)).trim()
        geaendert = true
        break
      }
    }
  }
  return s.replace(/\s+/g, '')
}

/** Umsatzsteuer-Identifikationsnummer ohne Leerzeichen und Bindestriche. */
export const ustSchluessel = (wert?: string | null): string =>
  wert ? String(wert).toUpperCase().replace(/[^A-Z0-9]/g, '') : ''

/** E-Mail-Adresse klein und ohne Rand. */
export const mailSchluessel = (wert?: string | null): string => (wert ? String(wert).trim().toLowerCase() : '')

/** Postleitzahl ohne Leerzeichen. */
export const plzSchluessel = (wert?: string | null): string =>
  wert ? String(wert).replace(/\s+/g, '').toUpperCase() : ''

/* ------------------------------------------------------ Dubletten --- */

export type Kandidat = {
  email?: string | null
  vatId?: string | null
  companyName?: string | null
  postalCode?: string | null
}

export type Konto = Kandidat & { id: number | string; parentAccount?: unknown }

export type Treffer = {
  reason: 'email' | 'vatId' | 'name'
  konto: Konto
  wert: string
}

/**
 * Sucht unter bestehenden Konten nach demselben Betrieb.
 *
 * Drei Merkmale, in dieser Reihenfolge geprüft; je Konto wird höchstens ein
 * Treffer gemeldet, und zwar der aussagekräftigste. Die E-Mail-Adresse steht
 * vorn, weil sie eindeutig ist; der Name steht hinten, weil er der weichste
 * Vergleich ist.
 *
 * Die Postleitzahl allein ist nie ein Treffer — sonst meldete jeder zweite
 * Betrieb einer Kleinstadt eine Dublette.
 */
export const dublettenFinden = (kandidat: Kandidat, bestand: Konto[]): Treffer[] => {
  const mail = mailSchluessel(kandidat.email)
  const ust = ustSchluessel(kandidat.vatId)
  const name = nameSchluessel(kandidat.companyName)
  const plz = plzSchluessel(kandidat.postalCode)

  const treffer: Treffer[] = []

  for (const konto of bestand) {
    if (mail && mailSchluessel(konto.email) === mail) {
      treffer.push({ reason: 'email', konto, wert: mail })
      continue
    }
    if (ust && ustSchluessel(konto.vatId) === ust) {
      treffer.push({ reason: 'vatId', konto, wert: ust })
      continue
    }
    if (name && plz && nameSchluessel(konto.companyName) === name && plzSchluessel(konto.postalCode) === plz) {
      treffer.push({ reason: 'name', konto, wert: `${kandidat.companyName} · ${plz}` })
    }
  }

  return treffer
}

/**
 * Für den Satz „… hat <X> wie ein bestehendes Konto": deshalb im Akkusativ.
 * Für eine Beschriftung ohne Satz stehen die Bezeichnungen in
 * collections/CommissionConflicts.ts unter KONFLIKT_GRUND.
 */
export const GRUND_TEXT: Record<Treffer['reason'], string> = {
  email: 'dieselbe E-Mail-Adresse',
  vatId: 'dieselbe USt-IdNr.',
  name: 'denselben Firmennamen bei derselben Postleitzahl',
}

/* -------------------------------------------------- An der Bestellung --- */

/**
 * Die Provisionsfelder für eine neue Bestellung.
 *
 * Gibt ein leeres Objekt zurück, wenn das bestellende Konto keinem Händler
 * untersteht oder der Satz auf null steht — dann steht an der Bestellung
 * nichts, und die Jahresabrechnung übergeht sie.
 *
 * Der Betrag wird hier je Bestellung gerundet. Das weicht um höchstens einen
 * halben Cent je Bestellung von einer Rundung am Jahresende ab; dafür steht an
 * jeder Bestellung ein Betrag, der sich nachrechnen lässt. Die Jahresabrechnung
 * rechnet trotzdem aus den Grundlagen und rundet selbst einmal — siehe
 * scripts/provision-abrechnung.ts.
 */
export const provisionFelder = (
  konto: { parentAccount?: unknown; commissionPercent?: number | null } | null | undefined,
  grundlageEuro: number,
): Record<string, number | string> => {
  if (!konto) return {}
  const elter =
    typeof konto.parentAccount === 'object' && konto.parentAccount !== null
      ? (konto.parentAccount as Record<string, any>).id
      : konto.parentAccount
  if (!elter) return {}

  const satz = Number(konto.commissionPercent ?? 0)
  if (!(satz > 0)) return {}

  const grundlage = Math.max(0, Math.round(grundlageEuro * 100) / 100)
  if (!(grundlage > 0)) return {}

  return {
    commissionParent: elter as number,
    commissionPercent: satz,
    commissionBase: grundlage,
    commissionAmount: provisionBetrag(grundlage, satz),
  }
}
