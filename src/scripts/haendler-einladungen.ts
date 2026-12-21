import crypto from 'node:crypto'
import { getPayload } from 'payload'
import config from '../payload.config'
import { mailVersandBereit } from '../lib/mail'
import { einladungsMail } from '../lib/haendler-einladung'
import { schalter, wert as schalterWert } from '../lib/skript-schalter'

/**
 * Zugänge für die Händler anlegen, die schon im System stehen — und sie auf
 * Wunsch einladen.
 *
 * ZWEI SCHRITTE, BEWUSST GETRENNT. So von Marco am 14.12.2026 entschieden:
 * erst die Liste sehen, dann versenden.
 *
 *   node_modules/.bin/payload run src/scripts/haendler-einladungen.ts
 *       Legt fehlende Zugänge an und zeigt, wer welche Adresse bekommt.
 *       Es geht keine einzige Mail raus.
 *
 *   HAENDLER_EINLADUNGEN_SENDEN=1 node_modules/.bin/payload run …
 *       Verschickt die Einladungen an alle Zugänge, die noch keine bekommen
 *       haben. Wer schon eine hat, wird übergangen.
 *
 *   ... HAENDLER_EINLADUNGEN_ERNEUT=1
 *       Auch an die, die schon eine bekommen haben. Für den Fall, dass eine
 *       Mail im Nirgendwo gelandet ist.
 *
 *   ... HAENDLER_EINLADUNGEN_NUR="werk45"
 *       Verschickt NUR an diesen einen Betrieb — zum Ausprobieren, bevor alle
 *       auf einmal angeschrieben werden. Es zählt die E-Mail-Adresse genau
 *       oder ein Stück des Firmennamens. Passt nichts oder mehr als einer,
 *       bricht das Skript ab und verschickt nichts.
 *
 * `payload run` reicht Argumente nicht an das Skript durch — deshalb die
 * Variablen. Über `tsx` oder `node` tun `--senden` und `--erneut` dasselbe.
 *
 * Mehrfach ausführbar: Ein vorhandener Zugang wird nicht angefasst — weder
 * sein Rabattsatz noch seine Freigabe noch seine Verknüpfung.
 *
 * WAS EIN NEU ANGELEGTER ZUGANG BEKOMMT:
 *   - Freigabe „freigegeben". Diese Betriebe sind bereits Händler; sie sollen
 *     sich anmelden können, sobald sie ihr Passwort gesetzt haben.
 *   - Rabatt 20 Prozent, die Vorgabe. Wer 30 bekommt, wird im Backend
 *     umgestellt — am besten, BEVOR die Einladungen rausgehen.
 *   - Die Verknüpfung zum Eintrag auf der Händlerkarte. Daran hängt, dass der
 *     Betrieb seine Daten selbst pflegen kann.
 *   - Ein zufälliges Passwort, das nirgends ausgegeben wird. Der Händler setzt
 *     sein eigenes über den Link in der Einladung.
 */

const senden = schalter('senden', 'HAENDLER_EINLADUNGEN_SENDEN')
const erneut = schalter('erneut', 'HAENDLER_EINLADUNGEN_ERNEUT')

const payload = await getPayload({ config })

const haendler = await payload.find({
  collection: 'dealers',
  limit: 500,
  sort: 'name',
  depth: 0,
  overrideAccess: true,
})

const konten = await payload.find({
  collection: 'dealer-accounts',
  limit: 500,
  depth: 0,
  overrideAccess: true,
})

/* Vorhandene Zugänge zweifach nachschlagbar: über die Verknüpfung und über
   die Adresse. Ein Betrieb, der sich selbst registriert hat, soll kein
   zweites Konto bekommen. */
const nachEintrag = new Map<number, Record<string, any>>()
const nachMail = new Map<string, Record<string, any>>()
for (const k of konten.docs as Record<string, any>[]) {
  const verknuepft = typeof k.dealer === 'object' ? k.dealer?.id : k.dealer
  if (verknuepft) nachEintrag.set(Number(verknuepft), k)
  if (k.email) nachMail.set(String(k.email).toLowerCase(), k)
}

type Zeile = {
  betrieb: string
  mail: string
  konto: Record<string, any> | null
  lage: 'neu' | 'vorhanden' | 'ohne-mail' | 'verknuepft'
}

const zeilen: Zeile[] = []

for (const d of haendler.docs as Record<string, any>[]) {
  const mail = String(d.email ?? '').trim().toLowerCase()

  const bestehend = nachEintrag.get(Number(d.id)) ?? (mail ? nachMail.get(mail) : undefined)

  if (bestehend) {
    /* Nur eine fehlende Verknüpfung wird nachgetragen — sonst bliebe das
       Konto ohne Zugriff auf den eigenen Karteneintrag. Alles andere bleibt,
       wie es ist. */
    const verknuepft = typeof bestehend.dealer === 'object' ? bestehend.dealer?.id : bestehend.dealer
    if (!verknuepft) {
      await payload.update({
        collection: 'dealer-accounts',
        id: bestehend.id,
        data: { dealer: d.id } as never,
        overrideAccess: true,
      })
      zeilen.push({ betrieb: d.name, mail: String(bestehend.email), konto: bestehend, lage: 'verknuepft' })
    } else {
      zeilen.push({ betrieb: d.name, mail: String(bestehend.email), konto: bestehend, lage: 'vorhanden' })
    }
    continue
  }

  if (!mail) {
    zeilen.push({ betrieb: d.name, mail: '', konto: null, lage: 'ohne-mail' })
    continue
  }

  const angelegt = await payload.create({
    collection: 'dealer-accounts',
    overrideAccess: true,
    data: {
      email: mail,
      /* Nirgends ausgegeben. Der Händler setzt sein eigenes über den Link. */
      password: crypto.randomBytes(24).toString('base64url'),
      companyName: d.name,
      contactPerson: d.contactPerson ?? undefined,
      phone: d.phone ?? undefined,
      website: d.website ?? undefined,
      approval: 'freigegeben',
      dealer: d.id,
      billingAddress: {
        line1: d.street ?? undefined,
        postalCode: d.postalCode ?? undefined,
        city: d.city ?? undefined,
        country: ['DE', 'AT', 'CH', 'SE'].includes(String(d.country)) ? String(d.country) : 'DE',
      },
      applicationNote: 'Zugang vom Shop angelegt, nicht vom Betrieb selbst beantragt.',
    } as never,
  })

  zeilen.push({ betrieb: d.name, mail, konto: angelegt as Record<string, any>, lage: 'neu' })
}

/* ------------------------------------------------------------- Ausgabe --- */

const breite = Math.max(8, ...zeilen.map((z) => z.betrieb.length))
const zeige = (z: Zeile, hinweis: string) =>
  payload.logger.info(`  ${z.betrieb.padEnd(breite)}  ${(z.mail || '—').padEnd(34)}  ${hinweis}`)

payload.logger.info('')
payload.logger.info(`${haendler.docs.length} Händler im System.`)
payload.logger.info('')

const neu = zeilen.filter((z) => z.lage === 'neu')
const verknuepft = zeilen.filter((z) => z.lage === 'verknuepft')
const vorhanden = zeilen.filter((z) => z.lage === 'vorhanden')
const ohneMail = zeilen.filter((z) => z.lage === 'ohne-mail')

if (neu.length > 0) {
  payload.logger.info(`NEU ANGELEGT (${neu.length}):`)
  for (const z of neu) zeige(z, `Rabatt ${Number(z.konto?.discountPercent ?? 0)} %, freigegeben`)
  payload.logger.info('')
}
if (verknuepft.length > 0) {
  payload.logger.info(`VORHANDEN, VERKNÜPFUNG NACHGETRAGEN (${verknuepft.length}):`)
  for (const z of verknuepft) zeige(z, 'kann jetzt den eigenen Karteneintrag pflegen')
  payload.logger.info('')
}
if (vorhanden.length > 0) {
  payload.logger.info(`SCHON VORHANDEN, UNVERÄNDERT (${vorhanden.length}):`)
  for (const z of vorhanden) {
    const eingeladen = z.konto?.invitedAt ? `eingeladen am ${String(z.konto.invitedAt).slice(0, 10)}` : 'noch nicht eingeladen'
    zeige(z, `${z.konto?.approval ?? '?'}, Rabatt ${Number(z.konto?.discountPercent ?? 0)} %, ${eingeladen}`)
  }
  payload.logger.info('')
}
if (ohneMail.length > 0) {
  payload.logger.warn(`OHNE E-MAIL-ADRESSE — kein Zugang möglich (${ohneMail.length}):`)
  for (const z of ohneMail) zeige(z, 'Adresse im Backend nachtragen, dann dieses Skript erneut laufen lassen')
  payload.logger.info('')
}

/* ------------------------------------------- Konten ohne Karteneintrag --- */

/* Nicht jeder Zugang hängt an einem Eintrag auf der Händlerkarte. Von einem
   Händler angelegte Unterhändler zum Beispiel stehen nirgends auf der Karte —
   sie sollen aber eingeladen werden, sobald der Shop sie freigegeben hat.
   Deshalb hier ein zweiter Durchgang über alle freigegebenen Konten, die in
   der Liste oben nicht vorkommen. */
const schonErfasst = new Set(zeilen.map((z) => Number(z.konto?.id)).filter(Boolean))
const weitere: Zeile[] = []

for (const k of konten.docs as Record<string, any>[]) {
  if (schonErfasst.has(Number(k.id))) continue
  if (k.approval !== 'freigegeben') continue
  if (!k.email) continue
  weitere.push({ betrieb: String(k.companyName ?? `Konto ${k.id}`), mail: String(k.email), konto: k, lage: 'vorhanden' })
}

if (weitere.length > 0) {
  payload.logger.info(`FREIGEGEBENE ZUGÄNGE OHNE KARTENEINTRAG (${weitere.length}):`)
  for (const z of weitere) {
    const eingeladen = z.konto?.invitedAt ? `eingeladen am ${String(z.konto.invitedAt).slice(0, 10)}` : 'noch nicht eingeladen'
    const unter = z.konto?.parentAccount ? 'Unterhändler' : 'eigenständig'
    payload.logger.info(`  ${z.betrieb.padEnd(breite)}  ${z.mail.padEnd(34)}  ${unter}, ${eingeladen}`)
  }
  payload.logger.info('')
}

/* ------------------------------------------------------------- Versand --- */

/* Nicht freigegebene Zugänge bleiben draussen. Die Einladung sagt „ab sofort
   gibt es für euch einen Zugang"; wer danach sein Passwort setzt und sich
   nicht anmelden kann, weil `beforeLogin` den Stand prüft, steht vor einer
   verschlossenen Tür. Am 21.12.2026 stand ProVerDa GmbH auf „angefragt" und
   hätte eine Einladung bekommen. */
const gesperrt = [...zeilen, ...weitere].filter(
  (z) => z.konto && z.mail && z.konto.approval !== 'freigegeben' && !z.konto.invitedAt,
)

if (gesperrt.length > 0) {
  payload.logger.warn(`NICHT FREIGEGEBEN — bekommen keine Einladung (${gesperrt.length}):`)
  for (const z of gesperrt) {
    payload.logger.warn(`  ${z.betrieb.padEnd(breite)}  ${z.mail.padEnd(34)}  Stand „${z.konto?.approval}"`)
  }
  payload.logger.info('  Freigabe im Backend unter Shop → Händlerkonten, dann dieses Skript erneut.')
  payload.logger.info('')
}

let einzuladen = [...zeilen, ...weitere]
  .filter((z) => z.konto && z.mail)
  .filter((z) => z.konto?.approval === 'freigegeben')
  .filter((z) => erneut || !z.konto?.invitedAt)

/* ------------------------------------------------- Auf einen begrenzen ---
   Ohne diese Begrenzung geht die Einladung an ALLE auf einmal. Wer sie erst
   an einem Betrieb ausprobieren will - und das ist der vernünftige Weg -
   setzt HAENDLER_EINLADUNGEN_NUR. Bei mehr als einem Treffer bricht das
   Skript lieber ab, als den falschen Betrieb anzuschreiben: Eine verschickte
   Mail lässt sich nicht zurückholen. */
const nur = schalterWert('nur', 'HAENDLER_EINLADUNGEN_NUR')

if (nur) {
  const suche = nur.trim().toLowerCase()
  const mitKonto = [...zeilen, ...weitere].filter((z) => z.konto && z.mail)
  const gefunden = mitKonto.filter(
    (z) => z.mail.toLowerCase() === suche || z.betrieb.toLowerCase().includes(suche),
  )

  if (gefunden.length === 0) {
    payload.logger.error(`Kein Betrieb passt auf „${nur}“. Es ging nichts raus.`)
    process.exit(1)
  }

  if (gefunden.length > 1) {
    payload.logger.error(
      `„${nur}“ passt auf ${gefunden.length} Betriebe. Genauer angeben — es ging nichts raus:`,
    )
    for (const z of gefunden) payload.logger.error(`  ${z.betrieb} — ${z.mail}`)
    process.exit(1)
  }

  const treffer = gefunden[0]!

  if (!einzuladen.some((z) => Number(z.konto?.id) === Number(treffer.konto?.id))) {
    payload.logger.error(
      `${treffer.betrieb} wurde schon eingeladen (${String(treffer.konto?.invitedAt ?? '').slice(0, 10)}). ` +
        'Für eine erneute Einladung zusätzlich HAENDLER_EINLADUNGEN_ERNEUT=1 setzen.',
    )
    process.exit(1)
  }

  einzuladen = [treffer]
  payload.logger.info(`BEGRENZT AUF EINEN BETRIEB: ${treffer.betrieb} — ${treffer.mail}`)
  payload.logger.info('')
}

if (!senden) {
  payload.logger.info('Es wurde KEINE Mail verschickt.')
  payload.logger.info(
    `Zum Versand an ${einzuladen.length} ${einzuladen.length === 1 ? 'Betrieb' : 'Betriebe'}: ` +
      'dasselbe Skript noch einmal mit HAENDLER_EINLADUNGEN_SENDEN=1 davor.',
  )
  payload.logger.warn('Vorher prüfen: Stimmen die Rabattsätze? Die Vorgabe ist 20 Prozent.')
  if (!nur) {
    payload.logger.info(
      'Erst an einem ausprobieren: HAENDLER_EINLADUNGEN_NUR="<Firmenname oder Adresse>" davorsetzen.',
    )
  }
  process.exit(0)
}

if (!mailVersandBereit()) {
  payload.logger.error('Kein Mailversand eingerichtet (SMTP_HOST und MAIL_FROM fehlen). Es ging nichts raus.')
  process.exit(1)
}

let verschickt = 0
let gescheitert = 0

for (const z of einzuladen) {
  try {
    const token = await payload.forgotPassword({
      collection: 'dealer-accounts',
      data: { email: z.mail },
      disableEmail: true,
    })
    if (typeof token !== 'string') throw new Error('Kein Token erhalten')

    await einladungsMail(payload, { an: z.mail, firma: z.betrieb, token, art: 'einladung' })
    await payload.update({
      collection: 'dealer-accounts',
      id: z.konto!.id,
      data: { invitedAt: new Date().toISOString() } as never,
      overrideAccess: true,
    })
    verschickt += 1
    payload.logger.info(`  verschickt an ${z.mail} (${z.betrieb})`)
  } catch (fehler) {
    gescheitert += 1
    payload.logger.error({ err: fehler }, `  gescheitert: ${z.mail} (${z.betrieb})`)
  }
}

payload.logger.info('')
payload.logger.info(`Verschickt: ${verschickt} · gescheitert: ${gescheitert}`)
if (gescheitert > 0) {
  payload.logger.warn('Die gescheiterten behalten kein Einladungsdatum — ein erneuter Lauf mit --senden holt sie nach.')
}
process.exit(0)
