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
 * ================== ZWEI ANMERKUNGEN ==================
 * IBAN GEPRÜFT: DE08 7933 0111 0002 2707 31 — 22 Stellen, Prüfsumme nach
 * ISO 13616 ergibt 1, die IBAN ist also in sich stimmig. Bankleitzahl
 * 79330111 gehört zum Bankhaus Max Flessa KG (Flessabank).
 *
 * BIC BERICHTIGT: Marco hat „FLESDEMXXX" geschrieben — zehn Stellen. Ein BIC
 * hat acht oder elf. Der BIC der Flessabank lautet FLESDEMM (acht Stellen)
 * beziehungsweise FLESDEMMXXX mit der Kennung für die Hauptstelle; es fehlte
 * also ein M. Eingetragen ist FLESDEMMXXX. Bitte am Kontoauszug gegenprüfen —
 * ich habe es nachgeschlagen, nicht bei der Bank bestätigen lassen.
 *
 * Für eine SEPA-Überweisung innerhalb der EU genügt ohnehin die IBAN; der BIC
 * ist seit 2016 nicht mehr erforderlich. Ein falscher BIC auf der Rechnung
 * sähe trotzdem schlecht aus.
 * ======================================================
 *
 * KONTOINHABER bleibt leer. Er erscheint nur im Zahlungsblock offener
 * Rechnungen und nur, wenn er gesetzt ist — sonst ist ohnehin klar, dass das
 * Konto zur rechnungstellenden Firma gehört. Soll dort ausdrücklich
 * „ProVerDa GmbH" stehen, im Backend eintragen.
 */
import { getPayload } from 'payload'
import config from '../payload.config'

const WERTE = {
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

if (!einstellungen.bankAccountHolder) {
  payload.logger.warn(
    'Kein Kontoinhaber hinterlegt. Das ist in Ordnung — er erscheint dann nicht im Zahlungsblock offener Rechnungen. Soll dort „ProVerDa GmbH" stehen, im Backend unter Kontakt und Rechnung eintragen.',
  )
}
payload.logger.warn(
  'BIC: Aus „FLESDEMXXX" (zehn Stellen) wurde FLESDEMMXXX. Ein BIC hat acht oder elf Stellen. Bitte am Kontoauszug gegenprüfen.',
)
process.exit(0)
