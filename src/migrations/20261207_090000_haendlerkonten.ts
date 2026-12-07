import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

/**
 * Händlerkonten: eigene Anmeldesammlung, dazu die Felder an Bestellung,
 * Rechnung und Einstellungen, die der Händlerbereich braucht.
 *
 * Von Hand geschrieben wie alles seit dem 25.09.2026. Das Schema ist nicht
 * geraten: Payload hat es in eine leere Datenbank gepusht, der Aufbau ist von
 * dort abgeschrieben. Die Fassung vor dieser Migration — für `down()` — stammt
 * aus einer Datenbank, die allein über die vorhandenen Migrationen entstanden
 * ist, nicht aus dem Push: Beide unterscheiden sich in Spaltenreihenfolge und
 * Schreibweise der Fremdschlüssel, und `down()` muss den Zustand herstellen,
 * den die Migrationen hinterlassen haben.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  /* --- Die Sammlung selbst ----------------------------------------------- */
  await db.run(sql`CREATE TABLE \`dealer_accounts\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`approval\` text DEFAULT 'angefragt' NOT NULL,
  	\`discount_percent\` numeric DEFAULT 20,
  	\`payment_on_account\` integer DEFAULT true,
  	\`dealer_id\` integer,
  	\`company_name\` text NOT NULL,
  	\`contact_person\` text,
  	\`phone\` text,
  	\`vat_id\` text,
  	\`website\` text,
  	\`billing_address_line1\` text,
  	\`billing_address_line2\` text,
  	\`billing_address_postal_code\` text,
  	\`billing_address_city\` text,
  	\`billing_address_country\` text DEFAULT 'DE',
  	\`shipping_same_as_billing\` integer DEFAULT true,
  	\`shipping_address_line1\` text,
  	\`shipping_address_line2\` text,
  	\`shipping_address_postal_code\` text,
  	\`shipping_address_city\` text,
  	\`shipping_address_country\` text DEFAULT 'DE',
  	\`application_note\` text,
  	\`internal_note\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`email\` text NOT NULL,
  	\`reset_password_token\` text,
  	\`reset_password_expiration\` text,
  	\`salt\` text,
  	\`hash\` text,
  	\`login_attempts\` numeric DEFAULT 0,
  	\`lock_until\` text,
  	FOREIGN KEY (\`dealer_id\`) REFERENCES \`dealers\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`dealer_accounts_dealer_idx\` ON \`dealer_accounts\` (\`dealer_id\`);`)
  await db.run(sql`CREATE INDEX \`dealer_accounts_updated_at_idx\` ON \`dealer_accounts\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`dealer_accounts_created_at_idx\` ON \`dealer_accounts\` (\`created_at\`);`)
  await db.run(sql`CREATE UNIQUE INDEX \`dealer_accounts_email_idx\` ON \`dealer_accounts\` (\`email\`);`)

  /* Die Sitzungstabelle gehört zur Anmeldung: Payload legt je Anmeldung eine
     Zeile an und kann eine Sitzung damit einzeln beenden. */
  await db.run(sql`CREATE TABLE \`dealer_accounts_sessions\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`created_at\` text,
  	\`expires_at\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`dealer_accounts\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`dealer_accounts_sessions_order_idx\` ON \`dealer_accounts_sessions\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`dealer_accounts_sessions_parent_id_idx\` ON \`dealer_accounts_sessions\` (\`_parent_id\`);`)

  /* --- Bestellung --------------------------------------------------------- */
  await db.run(sql`ALTER TABLE \`orders\` ADD COLUMN \`dealer_account_id\` integer REFERENCES dealer_accounts(id);`)
  await db.run(sql`CREATE INDEX \`orders_dealer_account_idx\` ON \`orders\` (\`dealer_account_id\`);`)
  await db.run(sql`ALTER TABLE \`orders\` ADD COLUMN \`price_mode\` text DEFAULT 'brutto';`)
  await db.run(sql`ALTER TABLE \`orders\` ADD COLUMN \`discount_percent\` numeric;`)
  await db.run(sql`ALTER TABLE \`orders\` ADD COLUMN \`payment_method\` text DEFAULT 'stripe';`)
  await db.run(sql`ALTER TABLE \`orders\` ADD COLUMN \`vat_id\` text;`)

  /* --- Rechnung ----------------------------------------------------------- */
  await db.run(sql`ALTER TABLE \`invoices\` ADD COLUMN \`price_mode\` text DEFAULT 'brutto';`)
  await db.run(sql`ALTER TABLE \`invoices\` ADD COLUMN \`due_date\` text;`)

  /* --- Einstellungen ------------------------------------------------------ */
  await db.run(sql`ALTER TABLE \`site_settings\` ADD COLUMN \`payment_term_days\` numeric DEFAULT 14;`)
  await db.run(
    sql`ALTER TABLE \`site_settings\` ADD COLUMN \`invoice_note_on_account\` text DEFAULT 'Bitte überweise den Rechnungsbetrag bis zum angegebenen Datum ohne Abzug auf das unten genannte Konto. Die Lieferung erfolgt innerhalb von 2 bis 4 Werktagen.';`,
  )
  await db.run(sql`ALTER TABLE \`site_settings\` ADD COLUMN \`bank_account_holder\` text;`)
  await db.run(sql`ALTER TABLE \`site_settings\` ADD COLUMN \`bank_name\` text;`)
  await db.run(sql`ALTER TABLE \`site_settings\` ADD COLUMN \`iban\` text;`)
  await db.run(sql`ALTER TABLE \`site_settings\` ADD COLUMN \`bic\` text;`)

  /* --- Verweistabellen von Payload ---------------------------------------- */
  await db.run(
    sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`dealer_accounts_id\` integer REFERENCES dealer_accounts(id);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_dealer_accounts_id_idx\` ON \`payload_locked_documents_rels\` (\`dealer_accounts_id\`);`,
  )
  await db.run(
    sql`ALTER TABLE \`payload_preferences_rels\` ADD \`dealer_accounts_id\` integer REFERENCES dealer_accounts(id);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_preferences_rels_dealer_accounts_id_idx\` ON \`payload_preferences_rels\` (\`dealer_accounts_id\`);`,
  )
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  /* SQLite lässt eine Spalte nicht fallen, die in einem Index oder einem
     Fremdschlüssel steht. Betroffen sind `orders.dealer_account_id` und die
     beiden Verweistabellen — die werden deshalb neu gebaut und die Daten
     übernommen. Alles andere geht mit DROP COLUMN.

     NACHGEMESSEN: Nach `down()` stimmt das Schema mit dem Stand davor überein
     bis auf Anführungszeichen um den Tabellennamen (die setzt SQLite beim
     RENAME selbst) und die Schreibweise der Fremdschlüssel — hier als
     FOREIGN-KEY-Klausel statt als REFERENCES hinter der Spalte, wie es schon
     die Migrationen für Rennteams, Veranstaltungen und Beiträge tun. Inhaltlich
     gleichwertig. */
  await db.run(sql`PRAGMA foreign_keys=OFF;`)

  await db.run(sql`CREATE TABLE \`__new_orders\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order_number\` text,
  	\`status\` text DEFAULT 'paid',
  	\`email\` text,
  	\`customer_name\` text,
  	\`phone\` text,
  	\`shipping_address_line1\` text,
  	\`shipping_address_line2\` text,
  	\`shipping_address_postal_code\` text,
  	\`shipping_address_city\` text,
  	\`shipping_address_country\` text,
  	\`subtotal\` numeric,
  	\`shipping\` numeric,
  	\`total\` numeric,
  	\`stripe_session_id\` text,
  	\`stripe_payment_intent_id\` text,
  	\`stripe_payment_status\` text,
  	\`customer_note\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`discount\` numeric,
  	\`coupon_code\` text,
  	\`billing_address_line1\` text,
  	\`billing_address_line2\` text,
  	\`billing_address_postal_code\` text,
  	\`billing_address_city\` text,
  	\`billing_address_country\` text
  );
  `)
  await db.run(sql`INSERT INTO \`__new_orders\`("id", "order_number", "status", "email", "customer_name", "phone", "shipping_address_line1", "shipping_address_line2", "shipping_address_postal_code", "shipping_address_city", "shipping_address_country", "subtotal", "shipping", "total", "stripe_session_id", "stripe_payment_intent_id", "stripe_payment_status", "customer_note", "updated_at", "created_at", "discount", "coupon_code", "billing_address_line1", "billing_address_line2", "billing_address_postal_code", "billing_address_city", "billing_address_country") SELECT "id", "order_number", "status", "email", "customer_name", "phone", "shipping_address_line1", "shipping_address_line2", "shipping_address_postal_code", "shipping_address_city", "shipping_address_country", "subtotal", "shipping", "total", "stripe_session_id", "stripe_payment_intent_id", "stripe_payment_status", "customer_note", "updated_at", "created_at", "discount", "coupon_code", "billing_address_line1", "billing_address_line2", "billing_address_postal_code", "billing_address_city", "billing_address_country" FROM \`orders\`;`)
  await db.run(sql`DROP TABLE \`orders\`;`)
  await db.run(sql`ALTER TABLE \`__new_orders\` RENAME TO \`orders\`;`)
  await db.run(sql`CREATE INDEX \`orders_order_number_idx\` ON \`orders\` (\`order_number\`);`)
  await db.run(sql`CREATE INDEX \`orders_stripe_stripe_session_id_idx\` ON \`orders\` (\`stripe_session_id\`);`)
  await db.run(sql`CREATE INDEX \`orders_updated_at_idx\` ON \`orders\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`orders_created_at_idx\` ON \`orders\` (\`created_at\`);`)

  await db.run(sql`CREATE TABLE \`__new_payload_locked_documents_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`products_id\` integer,
  	\`categories_id\` integer,
  	\`orders_id\` integer,
  	\`pages_id\` integer,
  	\`media_id\` integer,
  	\`users_id\` integer,
  	\`dealers_id\` integer,
  	\`teams_id\` integer,
  	\`coupons_id\` integer,
  	\`invoices_id\` integer,
  	\`events_id\` integer,
  	\`posts_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_locked_documents\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`products_id\`) REFERENCES \`products\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`categories_id\`) REFERENCES \`categories\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`orders_id\`) REFERENCES \`orders\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`pages_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`dealers_id\`) REFERENCES \`dealers\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`teams_id\`) REFERENCES \`teams\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`coupons_id\`) REFERENCES \`coupons\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`invoices_id\`) REFERENCES \`invoices\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`events_id\`) REFERENCES \`events\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`posts_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`INSERT INTO \`__new_payload_locked_documents_rels\`("id", "order", "parent_id", "path", "products_id", "categories_id", "orders_id", "pages_id", "media_id", "users_id", "dealers_id", "teams_id", "coupons_id", "invoices_id", "events_id", "posts_id") SELECT "id", "order", "parent_id", "path", "products_id", "categories_id", "orders_id", "pages_id", "media_id", "users_id", "dealers_id", "teams_id", "coupons_id", "invoices_id", "events_id", "posts_id" FROM \`payload_locked_documents_rels\`;`)
  await db.run(sql`DROP TABLE \`payload_locked_documents_rels\`;`)
  await db.run(sql`ALTER TABLE \`__new_payload_locked_documents_rels\` RENAME TO \`payload_locked_documents_rels\`;`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_order_idx\` ON \`payload_locked_documents_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_parent_idx\` ON \`payload_locked_documents_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_path_idx\` ON \`payload_locked_documents_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_products_id_idx\` ON \`payload_locked_documents_rels\` (\`products_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_categories_id_idx\` ON \`payload_locked_documents_rels\` (\`categories_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_orders_id_idx\` ON \`payload_locked_documents_rels\` (\`orders_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_pages_id_idx\` ON \`payload_locked_documents_rels\` (\`pages_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_media_id_idx\` ON \`payload_locked_documents_rels\` (\`media_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_users_id_idx\` ON \`payload_locked_documents_rels\` (\`users_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_dealers_id_idx\` ON \`payload_locked_documents_rels\` (\`dealers_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_teams_id_idx\` ON \`payload_locked_documents_rels\` (\`teams_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_coupons_id_idx\` ON \`payload_locked_documents_rels\` (\`coupons_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_invoices_id_idx\` ON \`payload_locked_documents_rels\` (\`invoices_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_events_id_idx\` ON \`payload_locked_documents_rels\` (\`events_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_posts_id_idx\` ON \`payload_locked_documents_rels\` (\`posts_id\`);`)

  await db.run(sql`CREATE TABLE \`__new_payload_preferences_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`users_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_preferences\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`INSERT INTO \`__new_payload_preferences_rels\`("id", "order", "parent_id", "path", "users_id") SELECT "id", "order", "parent_id", "path", "users_id" FROM \`payload_preferences_rels\`;`)
  await db.run(sql`DROP TABLE \`payload_preferences_rels\`;`)
  await db.run(sql`ALTER TABLE \`__new_payload_preferences_rels\` RENAME TO \`payload_preferences_rels\`;`)
  await db.run(sql`CREATE INDEX \`payload_preferences_rels_order_idx\` ON \`payload_preferences_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`payload_preferences_rels_parent_idx\` ON \`payload_preferences_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_preferences_rels_path_idx\` ON \`payload_preferences_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`payload_preferences_rels_users_id_idx\` ON \`payload_preferences_rels\` (\`users_id\`);`)

  await db.run(sql`DROP TABLE \`dealer_accounts_sessions\`;`)
  await db.run(sql`DROP TABLE \`dealer_accounts\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)

  await db.run(sql`ALTER TABLE \`invoices\` DROP COLUMN \`due_date\`;`)
  await db.run(sql`ALTER TABLE \`invoices\` DROP COLUMN \`price_mode\`;`)

  await db.run(sql`ALTER TABLE \`site_settings\` DROP COLUMN \`bic\`;`)
  await db.run(sql`ALTER TABLE \`site_settings\` DROP COLUMN \`iban\`;`)
  await db.run(sql`ALTER TABLE \`site_settings\` DROP COLUMN \`bank_name\`;`)
  await db.run(sql`ALTER TABLE \`site_settings\` DROP COLUMN \`bank_account_holder\`;`)
  await db.run(sql`ALTER TABLE \`site_settings\` DROP COLUMN \`invoice_note_on_account\`;`)
  await db.run(sql`ALTER TABLE \`site_settings\` DROP COLUMN \`payment_term_days\`;`)
}
