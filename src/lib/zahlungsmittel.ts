/**
 * Die Zahlungsmittel, die über Stripe zur Verfügung stehen.
 *
 * WARUM AN EINER STELLE. Sie standen fest im Fuß als Kacheln und ein zweites
 * Mal als Text im Zahlungshinweis der Einstellungen. Der Händlerbereich las
 * daraufhin den Teil hinter dem Gedankenstrich jenes Hinweises aus — und
 * stand ohne Aufzählung da, sobald jemand den Hinweis kürzte. Genau das
 * passierte am 22.12.2026: Aus „Sichere Zahlung über Stripe — Kreditkarte,
 * Apple Pay, Google Pay, Klarna" wurde „Sichere Zahlung über Stripe:", weil
 * die Kacheln dahinter stehen.
 *
 * Jetzt kommt die Liste von hier. Wer ein Zahlungsmittel abschaltet, ändert
 * diese Datei — und Fuß wie Händlerbereich sagen dasselbe.
 *
 * WAS WIRKLICH ANGEBOTEN WIRD, entscheidet das Stripe-Konto. Diese Liste ist
 * eine Angabe für Menschen, keine Konfiguration: Sie gehört nachgeführt, wenn
 * sich bei Stripe etwas ändert.
 */

export const ZAHLUNGSMITTEL = ['Visa', 'Mastercard', 'Apple Pay', 'Google Pay', 'Klarna'] as const

/** „Visa, Mastercard, Apple Pay, Google Pay und Klarna" — für Fließtext. */
export const zahlungsmittelSatz = (): string => {
  const liste = [...ZAHLUNGSMITTEL]
  if (liste.length === 0) return 'die gängigen Zahlungsmittel'
  if (liste.length === 1) return liste[0]!
  const letztes = liste.pop()!
  return `${liste.join(', ')} und ${letztes}`
}
