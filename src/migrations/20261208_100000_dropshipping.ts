import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

/**
 * Dropshipping-Zuschlag und Versand auf Anfrage.
 *
 * Nur neue, einfache Spalten — keine Fremdschlüssel, keine Indizes. Deshalb
 * kommt `down()` mit DROP COLUMN aus und muss keine Tabelle neu bauen.
 *
 * Von Hand geschrieben wie alles seit dem 25.09.2026; die Spaltennamen und
 * Vorgabewerte sind aus dem Schema abgeschrieben, das Payload selbst in eine
 * leere Datenbank pusht.
 *
 * ZU DEN NEUEN STATUSWERTEN: „Anfrage" bei `status` und `payment_method` sind
 * reine Auswahlwerte. SQLite speichert sie als Text ohne Prüfung — dafür
 * braucht es keine Schemaänderung.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`orders\` ADD COLUMN \`dropship\` integer DEFAULT false;`)
  await db.run(sql`ALTER TABLE \`orders\` ADD COLUMN \`dropship_fee\` numeric;`)
  await db.run(sql`ALTER TABLE \`orders\` ADD COLUMN \`shipping_on_request\` integer DEFAULT false;`)
  await db.run(sql`ALTER TABLE \`orders\` ADD COLUMN \`shipping_address_name\` text;`)
  await db.run(sql`ALTER TABLE \`site_settings\` ADD COLUMN \`dropship_fee\` numeric DEFAULT 5;`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`site_settings\` DROP COLUMN \`dropship_fee\`;`)
  await db.run(sql`ALTER TABLE \`orders\` DROP COLUMN \`shipping_address_name\`;`)
  await db.run(sql`ALTER TABLE \`orders\` DROP COLUMN \`shipping_on_request\`;`)
  await db.run(sql`ALTER TABLE \`orders\` DROP COLUMN \`dropship_fee\`;`)
  await db.run(sql`ALTER TABLE \`orders\` DROP COLUMN \`dropship\`;`)
}
