/**
 * Trägt die Bankverbindung in die Einstellungen ein — einmalig auf einer
 * bestehenden Instanz.
 *
 * Im Container ausführen:
 *   node_modules/.bin/payload run src/scripts/bankverbindung.ts
 *
 * Mehrfach ausführbar: Stehen die Werte schon so da, passiert nichts.
 *
 * WOHER DIE WERTE STAMMEN: Marco am 10.12.2026. Sie stehen ab sofort im Fuß
 * jeder Rechnung und zusätzlich im Zahlungsblock offener Rechnungen.
 *
 * IBAN GEPRÜFT: DE08 7933 0111 0002 2707 31 — 22 Stellen, Prüfsumme nach
 * ISO 13616 ergibt 1, die IBAN ist also in sich stimmig. Bankleitzahl
 * 79330111 gehört zum Bankhaus Max Flessa KG (Flessabank).
 *
 * BIC: In der ersten Fassung stand „FLESDEMXXX" — zehn Stellen. Ein BIC hat
 * acht oder elf; der BIC der Flessabank lautet FLESDEMM beziehungsweise
 * FLESDEMMXXX mit der Kennung für die Hauptstelle. Marco hat das fehlende M
 * am 12.12.2026 bestätigt. Eingetragen ist FLESDEMMXXX.
 *
 * KONTOINHABER: ProVerDa GmbH — die Firma, die den Shop betreibt und die
 * Rechnung stellt. Von Marco am 12.12.2026 bestätigt. Sie erscheint im
 * Zahlungsblock offener Rechnungen über der Bankverbindung.
 */
import { getPayload } from 'payload'
import config from '../payload.config'

const WERTE = {
  bankAccountHolder: 'ProVerDa GmbH',
  bankName: 'Bankhaus Max Flessa KG',
  iban: 'DE08 7933 0111 0002 2707 31',
  bic: 'FLESDEMMXXX',
}

const payload = await getPayload({ config })

const einstellungen = (await payload.findGlobal({ slug: 'site-settings', depth: 0 })) as Record<string, any>

const offen = Object.entries(WERTE).filter(([feld, wert]) => einstellungen[feld] !== wert)
if (offen.length === 0) {
  payload.logger.info('Die Bankverbindung steht bereits so in den Einstellungen — es wird nichts geändert.')
  process.exit(0)
}

for (const [feld, wert] of offen) {
  const vorher = einstellungen[feld]
  payload.logger.info(`${feld}: ${vorher ? `„${vorher}" → ` : ''}„${wert}"`)
}

await payload.updateGlobal({
  slug: 'site-settings',
  overrideAccess: true,
  data: WERTE as never,
})

payload.logger.info('Gespeichert. Die Angaben stehen ab der nächsten Rechnung im Fuß.')

/* Umsatzsteuer-ID und Handelsregister standen schon vorher auf jeder Rechnung.
   Der Lauf sagt trotzdem, was dort steht — damit es jemand gesehen hat. */
payload.logger.info(
  `Zur Kenntnis, unverändert: USt-IdNr. ${einstellungen.vatId ?? '(leer)'} · ` +
    `${einstellungen.registerCourt ?? '(kein Registergericht)'}, ${einstellungen.registerNumber ?? '(keine Registernummer)'}`,
)

process.exit(0)
