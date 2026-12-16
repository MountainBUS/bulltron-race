import { getPayload } from 'payload'
import config from '../payload.config'
import { logoAnhang, mailVersandBereit } from '../lib/mail'
import { erinnerungHtml, erinnerungText, type MailAngebot } from '../lib/angebot-mail'
import { angebotLesen } from '../lib/angebot-ablage'
import { schalter } from '../lib/skript-schalter'

/**
 * Erinnert ans Nachfassen offener Angebote.
 *
 *   node_modules/.bin/payload run src/scripts/angebot-erinnerungen.ts
 *       Schickt fällige Erinnerungen und vermerkt sie am Angebot.
 *
 *   ANGEBOT_ERINNERUNGEN_PROBE=1 node_modules/.bin/payload run …
 *       Zeigt nur, was fällig wäre. Es geht keine Mail raus. (Über `tsx`
 *       oder `node` tut `--probe` dasselbe; `payload run` reicht Argumente
 *       nicht durch, deshalb die Variable.)
 *
 * DAS SKRIPT MUSS TÄGLICH LAUFEN. Next.js hat keinen eigenen Zeitgeber; in
 * Coolify gehört dafür eine geplante Aufgabe eingerichtet, etwa werktags um
 * 7:40 Uhr. Ohne sie geht keine Erinnerung raus, und niemandem fällt es auf —
 * deshalb steht es hier und im Projektdokument.
 *
 * WANN ERINNERT WIRD: drei und sieben Tage nach dem Versand, und nur solange
 * das Angebot auf „Versendet" steht. Sobald der Stand auf angenommen,
 * abgelehnt oder abgelaufen gesetzt ist, hört das Nachfassen auf.
 *
 * WAS IN DER MAIL STEHT: das Angebot als PDF, die Positionen in Kurzform und
 * die vollständige Anschrift samt Telefonnummer als `tel:`-Verweis — damit
 * sich vom Handy aus direkt anrufen lässt. Dazu die interne Notiz, falls eine
 * hinterlegt ist.
 *
 * MEHRFACH AUSFÜHRBAR: Was verschickt wurde, steht am Angebot. Ein zweiter
 * Lauf am selben Tag schickt nichts doppelt.
 */

const TAGE = [3, 7]
const probe = schalter('probe', 'ANGEBOT_ERINNERUNGEN_PROBE')

const payload = await getPayload({ config })

const einstellungen = (await payload.findGlobal({ slug: 'site-settings', depth: 0 })) as Record<string, any>
const an = String(einstellungen.quoteReminderEmail || einstellungen.email || '').trim()

if (!an) {
  payload.logger.error(
    'Keine Empfängeradresse. Unter Website-Einstellungen → Händler die „E-Mail für Angebots-Erinnerungen" eintragen.',
  )
  process.exit(1)
}


const basis = (process.env.NEXT_PUBLIC_SERVER_URL || '').replace(/\/$/, '')
const logo = await logoAnhang()

const offene = await payload.find({
  collection: 'quotes',
  where: { status: { equals: 'versendet' }, sentAt: { exists: true } },
  limit: 500,
  depth: 0,
  overrideAccess: true,
})

payload.logger.info('')
payload.logger.info(`${offene.docs.length} Angebote stehen auf „versendet".`)

const jetzt = Date.now()
let verschickt = 0
let gescheitert = 0
let faellig = 0

for (const roh of offene.docs as Record<string, any>[]) {
  const versandAm = new Date(roh.sentAt).getTime()
  if (!Number.isFinite(versandAm)) continue

  const schon = new Set(((roh.reminders ?? []) as Record<string, any>[]).map((e) => Number(e.day)))
  const vergangen = (jetzt - versandAm) / 86400000

  /* Die höchste fällige Stufe, die noch nicht raus ist. Lagen zwei Stufen
     gleichzeitig an — etwa weil das Skript ein paar Tage nicht lief —, geht
     nur eine Mail raus, und zwar die spätere. Zwei Erinnerungen in derselben
     Minute liest niemand als zwei. */
  const stufe = TAGE.filter((t) => vergangen >= t && !schon.has(t)).pop()
  if (!stufe) continue

  faellig += 1
  const nummer = roh.quoteNumber ?? `Angebot ${roh.id}`
  const wer = [roh.company, roh.customerName].filter(Boolean).join(', ')
  payload.logger.info(`  fällig: ${nummer} — ${wer} (${Math.floor(vergangen)} Tage her, Stufe ${stufe})`)

  if (probe) continue

  if (!mailVersandBereit()) {
    payload.logger.error('Kein Mailversand eingerichtet. Es ging nichts raus.')
    process.exit(1)
  }

  const fuerDieMail: MailAngebot = {
    quoteNumber: nummer,
    company: roh.company,
    customerName: roh.customerName,
    email: roh.email,
    phone: roh.phone,
    street: roh.street,
    postalCode: roh.postalCode,
    city: roh.city,
    country: roh.country,
    items: (roh.items ?? []) as MailAngebot['items'],
    itemsGross: Number(roh.itemsGross ?? 0),
    shipping: Number(roh.shipping ?? 0),
    grossTotal: Number(roh.grossTotal ?? 0),
    validUntil: roh.validUntil ? new Date(roh.validUntil) : null,
    sentAt: roh.sentAt ? new Date(roh.sentAt) : null,
    internalNote: roh.internalNote,
  }

  const tage = Math.floor(vergangen)
  const text = erinnerungText(fuerDieMail, basis, tage)
  const html = erinnerungHtml(fuerDieMail, einstellungen, basis, logo, tage)

  const anhaenge: { filename: string; content: Buffer; contentType: string; cid?: string }[] = []
  if (logo) anhaenge.push({ filename: logo.filename, content: logo.content, cid: logo.cid, contentType: logo.contentType })
  if (roh.pdfFile) {
    const pdf = await angebotLesen(String(roh.pdfFile))
    if (pdf) anhaenge.push({ filename: String(roh.pdfFile), content: pdf, contentType: 'application/pdf' })
    else payload.logger.warn(`  PDF zu ${nummer} nicht gefunden — die Mail geht ohne Anhang raus.`)
  }

  try {
    await payload.sendEmail({
      to: an,
      subject: `Nachfassen: ${nummer} — ${wer || 'Kunde'}`,
      text,
      html,
      ...(anhaenge.length > 0 ? { attachments: anhaenge } : {}),
    })
    await payload.update({
      collection: 'quotes',
      id: roh.id,
      overrideAccess: true,
      data: {
        reminders: [...((roh.reminders ?? []) as unknown[]), { day: stufe, sentAt: new Date().toISOString() }],
      } as never,
    })
    verschickt += 1
    payload.logger.info(`  verschickt an ${an}`)
  } catch (fehler) {
    gescheitert += 1
    payload.logger.error({ err: fehler }, `  Erinnerung zu ${nummer} nicht verschickt`)
  }
}

payload.logger.info('')
if (probe) {
  payload.logger.info(`Probe: ${faellig} Erinnerungen wären fällig. Es ging keine Mail raus.`)
} else {
  payload.logger.info(`Fällig: ${faellig} · verschickt: ${verschickt} · gescheitert: ${gescheitert}`)
  if (gescheitert > 0) {
    payload.logger.warn('Die gescheiterten bekommen keinen Vermerk — der nächste Lauf holt sie nach.')
  }
}
process.exit(0)
