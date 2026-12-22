import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

/**
 * Zwei Zeitstempel am Händlerkonto: erste und letzte Anmeldung.
 *
 * WOFÜR. Ein Konto besteht ab dem Anlegen, auch wenn nie jemand sein Passwort
 * gesetzt hat. Ohne diese Angaben lässt sich im Backend nicht unterscheiden,
 * wer seinen Zugang benutzt und wer die Einladung liegen gelassen hat. Gesetzt
 * werden sie vom afterLogin-Haken der Sammlung.
 *
 * Beide Spalten sind einfache Textspalten ohne Index und ohne Fremdschlüssel.
 * Das down() kommt deshalb mit `DROP COLUMN` aus — ein Tabellenneubau, wie ihn
 * SQLite sonst verlangt, ist hier nicht nötig.
 *
 * Das DDL stammt aus einem Lauf, bei dem Payload das Schema selbst in eine
 * leere Datenbank geschoben hat.
 */

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`dealer_accounts\` ADD \`first_login_at\` text;`)
  await db.run(sql`ALTER TABLE \`dealer_accounts\` ADD \`last_login_at\` text;`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`dealer_accounts\` DROP COLUMN \`first_login_at\`;`)
  await db.run(sql`ALTER TABLE \`dealer_accounts\` DROP COLUMN \`last_login_at\`;`)
}
