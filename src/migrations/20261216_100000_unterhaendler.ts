import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

/**
 * Unterhändler und Provision.
 *
 * 1. Zwei Sammlungen: Dublettenmeldungen (commission_conflicts) und
 *    Jahresabrechnungen (commission_statements samt Zeilentabelle).
 * 2. Am Händlerkonto: die Verknüpfung zum übergeordneten Händler und der
 *    Provisionssatz.
 * 3. An der Bestellung: Händler, Satz, Grundlage und Betrag — beim Anlegen
 *    festgeschrieben, damit eine spätere Satzänderung die Vergangenheit nicht
 *    umschreibt.
 * 4. In den Einstellungen: die Obergrenze, bis zu der ein Händler den Satz
 *    selbst setzen darf.
 *
 * Das DDL stammt aus einem Lauf, bei dem Payload das Schema selbst in eine
 * leere Datenbank geschoben hat, danach Zeile für Zeile übernommen.
 *
 * ZUM down(): SQLite kann eine Spalte mit Fremdschlüssel oder Index nicht
 * einfach fallen lassen. `parent_account_id` an den Konten und
 * `commission_parent_id` an den Bestellungen haben beides, deshalb werden die
 * zwei Tabellen neu gebaut. Die Spaltenlisten darin sind der Stand VOR dieser
 * Migration.
 */

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`commission_conflicts\` (
	\`id\` integer PRIMARY KEY NOT NULL,
	\`status\` text DEFAULT 'offen' NOT NULL,
	\`reason\` text NOT NULL,
	\`headline\` text NOT NULL,
	\`new_account_id\` integer,
	\`existing_account_id\` integer,
	\`new_parent_id\` integer,
	\`existing_parent_id\` integer,
	\`match_value\` text,
	\`note\` text,
	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (\`new_account_id\`) REFERENCES \`dealer_accounts\`(\`id\`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (\`existing_account_id\`) REFERENCES \`dealer_accounts\`(\`id\`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (\`new_parent_id\`) REFERENCES \`dealer_accounts\`(\`id\`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (\`existing_parent_id\`) REFERENCES \`dealer_accounts\`(\`id\`) ON UPDATE no action ON DELETE set null
);
  `)
  await db.run(sql`CREATE INDEX \`commission_conflicts_new_account_idx\` ON \`commission_conflicts\` (\`new_account_id\`);`)
  await db.run(sql`CREATE INDEX \`commission_conflicts_existing_account_idx\` ON \`commission_conflicts\` (\`existing_account_id\`);`)
  await db.run(sql`CREATE INDEX \`commission_conflicts_new_parent_idx\` ON \`commission_conflicts\` (\`new_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`commission_conflicts_existing_parent_idx\` ON \`commission_conflicts\` (\`existing_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`commission_conflicts_updated_at_idx\` ON \`commission_conflicts\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`commission_conflicts_created_at_idx\` ON \`commission_conflicts\` (\`created_at\`);`)

  await db.run(sql`CREATE TABLE \`commission_statements\` (
	\`id\` integer PRIMARY KEY NOT NULL,
	\`status\` text DEFAULT 'entwurf' NOT NULL,
	\`year\` numeric NOT NULL,
	\`paid_at\` text,
	\`headline\` text NOT NULL,
	\`dealer_account_id\` integer NOT NULL,
	\`total\` numeric,
	\`note\` text,
	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (\`dealer_account_id\`) REFERENCES \`dealer_accounts\`(\`id\`) ON UPDATE no action ON DELETE set null
);
  `)
  await db.run(sql`CREATE INDEX \`commission_statements_year_idx\` ON \`commission_statements\` (\`year\`);`)
  await db.run(sql`CREATE INDEX \`commission_statements_dealer_account_idx\` ON \`commission_statements\` (\`dealer_account_id\`);`)
  await db.run(sql`CREATE INDEX \`commission_statements_updated_at_idx\` ON \`commission_statements\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`commission_statements_created_at_idx\` ON \`commission_statements\` (\`created_at\`);`)

  await db.run(sql`CREATE TABLE \`commission_statements_lines\` (
	\`_order\` integer NOT NULL,
	\`_parent_id\` integer NOT NULL,
	\`id\` text PRIMARY KEY NOT NULL,
	\`sub_account_id\` integer,
	\`sub_name\` text,
	\`order_count\` numeric,
	\`base\` numeric,
	\`percent\` numeric,
	\`amount\` numeric,
	FOREIGN KEY (\`sub_account_id\`) REFERENCES \`dealer_accounts\`(\`id\`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (\`_parent_id\`) REFERENCES \`commission_statements\`(\`id\`) ON UPDATE no action ON DELETE cascade
);
  `)
  await db.run(sql`CREATE INDEX \`commission_statements_lines_order_idx\` ON \`commission_statements_lines\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`commission_statements_lines_parent_id_idx\` ON \`commission_statements_lines\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`commission_statements_lines_sub_account_idx\` ON \`commission_statements_lines\` (\`sub_account_id\`);`)

  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`commission_conflicts_id\` integer REFERENCES commission_conflicts(id);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_commission_conflicts_id_idx\` ON \`payload_locked_documents_rels\` (\`commission_conflicts_id\`);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`commission_statements_id\` integer REFERENCES commission_statements(id);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_commission_statements_id_idx\` ON \`payload_locked_documents_rels\` (\`commission_statements_id\`);`)

  await db.run(sql`ALTER TABLE \`dealer_accounts\` ADD \`parent_account_id\` integer REFERENCES dealer_accounts(id);`)
  await db.run(sql`CREATE INDEX \`dealer_accounts_parent_account_idx\` ON \`dealer_accounts\` (\`parent_account_id\`);`)
  await db.run(sql`ALTER TABLE \`dealer_accounts\` ADD \`commission_percent\` numeric DEFAULT 5;`)

  await db.run(sql`ALTER TABLE \`orders\` ADD \`commission_parent_id\` integer REFERENCES dealer_accounts(id);`)
  await db.run(sql`CREATE INDEX \`orders_commission_parent_idx\` ON \`orders\` (\`commission_parent_id\`);`)
  await db.run(sql`ALTER TABLE \`orders\` ADD \`commission_percent\` numeric;`)
  await db.run(sql`ALTER TABLE \`orders\` ADD \`commission_base\` numeric;`)
  await db.run(sql`ALTER TABLE \`orders\` ADD \`commission_amount\` numeric;`)

  await db.run(sql`ALTER TABLE \`site_settings\` ADD \`commission_percent\` numeric DEFAULT 5;`)

  /* Die Gutschrift über das Cashback läuft als Rechnungsart `credit` im
     bestehenden Nummernkreis. Sie braucht den Verweis auf die Abrechnung und
     auf das Händlerkonto; an der Abrechnung steht umgekehrt die Nummer. */
  await db.run(sql`ALTER TABLE \`invoices\` ADD \`commission_statement_id\` integer REFERENCES commission_statements(id);`)
  await db.run(sql`CREATE INDEX \`invoices_commission_statement_idx\` ON \`invoices\` (\`commission_statement_id\`);`)
  await db.run(sql`ALTER TABLE \`invoices\` ADD \`dealer_account_id\` integer REFERENCES dealer_accounts(id);`)
  await db.run(sql`CREATE INDEX \`invoices_dealer_account_idx\` ON \`invoices\` (\`dealer_account_id\`);`)
  await db.run(sql`ALTER TABLE \`commission_statements\` ADD \`credit_number\` text;`)

  /* Angebote aus dem Backend, mit eigenem Nummernkreis. */
  await db.run(sql`CREATE TABLE \`quotes\` (
	\`id\` integer PRIMARY KEY NOT NULL,
	\`status\` text DEFAULT 'entwurf' NOT NULL,
	\`quote_number\` text,
	\`quote_year\` numeric,
	\`quote_sequence\` numeric,
	\`valid_until\` text,
	\`sent_at\` text,
	\`pdf_file\` text,
	\`company\` text,
	\`customer_name\` text NOT NULL,
	\`email\` text NOT NULL,
	\`phone\` text,
	\`street\` text,
	\`postal_code\` text,
	\`city\` text,
	\`country\` text DEFAULT 'DE',
	\`shipping\` numeric DEFAULT 0,
	\`items_gross\` numeric,
	\`gross_total\` numeric,
	\`intro\` text,
	\`outro\` text,
	\`internal_note\` text,
	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`quotes_quote_number_idx\` ON \`quotes\` (\`quote_number\`);`)
  await db.run(sql`CREATE INDEX \`quotes_quote_year_idx\` ON \`quotes\` (\`quote_year\`);`)
  await db.run(sql`CREATE INDEX \`quotes_quote_sequence_idx\` ON \`quotes\` (\`quote_sequence\`);`)
  await db.run(sql`CREATE INDEX \`quotes_updated_at_idx\` ON \`quotes\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`quotes_created_at_idx\` ON \`quotes\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`quotes_items\` (
	\`_order\` integer NOT NULL,
	\`_parent_id\` integer NOT NULL,
	\`id\` text PRIMARY KEY NOT NULL,
	\`product_id\` integer NOT NULL,
	\`quantity\` numeric DEFAULT 1,
	\`discount_percent\` numeric,
	\`unit_price_override\` numeric,
	\`unit_price\` numeric,
	\`title\` text,
	\`sku\` text,
	\`list_price\` numeric,
	\`line_total\` numeric,
	FOREIGN KEY (\`product_id\`) REFERENCES \`products\`(\`id\`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (\`_parent_id\`) REFERENCES \`quotes\`(\`id\`) ON UPDATE no action ON DELETE cascade
);
  `)
  await db.run(sql`CREATE INDEX \`quotes_items_order_idx\` ON \`quotes_items\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`quotes_items_parent_id_idx\` ON \`quotes_items\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`quotes_items_product_idx\` ON \`quotes_items\` (\`product_id\`);`)
  await db.run(sql`CREATE TABLE \`quotes_reminders\` (
	\`_order\` integer NOT NULL,
	\`_parent_id\` integer NOT NULL,
	\`id\` text PRIMARY KEY NOT NULL,
	\`day\` numeric,
	\`sent_at\` text,
	FOREIGN KEY (\`_parent_id\`) REFERENCES \`quotes\`(\`id\`) ON UPDATE no action ON DELETE cascade
);
  `)
  await db.run(sql`CREATE INDEX \`quotes_reminders_order_idx\` ON \`quotes_reminders\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`quotes_reminders_parent_id_idx\` ON \`quotes_reminders\` (\`_parent_id\`);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`quotes_id\` integer REFERENCES quotes(id);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_quotes_id_idx\` ON \`payload_locked_documents_rels\` (\`quotes_id\`);`)
  await db.run(sql`ALTER TABLE \`site_settings\` ADD \`quote_reminder_email\` text;`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`site_settings\` DROP COLUMN \`quote_reminder_email\`;`)
  await db.run(sql`ALTER TABLE \`commission_statements\` DROP COLUMN \`credit_number\`;`)
  await db.run(sql`ALTER TABLE \`site_settings\` DROP COLUMN \`commission_percent\`;`)

  await db.run(sql`PRAGMA foreign_keys=OFF;`)

  /* invoices: zwei Spalten mit Fremdschlüssel und Index, deshalb Neubau. */
  await db.run(sql`CREATE TABLE \`__new_invoices\` (
	\`id\` integer PRIMARY KEY NOT NULL,
	\`invoice_number\` text NOT NULL,
	\`year\` numeric NOT NULL,
	\`sequence\` numeric NOT NULL,
	\`kind\` text DEFAULT 'invoice' NOT NULL,
	\`price_mode\` text DEFAULT 'brutto',
	\`due_date\` text,
	\`invoice_date\` text NOT NULL,
	\`cancelled\` integer DEFAULT false,
	\`net_total\` numeric,
	\`tax_rate\` numeric,
	\`tax_total\` numeric,
	\`gross_total\` numeric,
	\`items_gross\` numeric,
	\`discount_gross\` numeric,
	\`shipping_gross\` numeric,
	\`coupon_code\` text,
	\`customer_name\` text,
	\`email\` text,
	\`address_line1\` text,
	\`address_line2\` text,
	\`address_postal_code\` text,
	\`address_city\` text,
	\`address_country\` text,
	\`order_id\` integer,
	\`order_number\` text,
	\`paid_at\` text,
	\`payment_reference\` text,
	\`cancels_id\` integer,
	\`cancelled_by_id\` integer,
	\`cancellation_reason\` text,
	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	\`url\` text,
	\`thumbnail_u_r_l\` text,
	\`filename\` text,
	\`mime_type\` text,
	\`filesize\` numeric,
	\`width\` numeric,
	\`height\` numeric,
	\`focal_x\` numeric,
	\`focal_y\` numeric,
	FOREIGN KEY (\`order_id\`) REFERENCES \`orders\`(\`id\`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (\`cancels_id\`) REFERENCES \`invoices\`(\`id\`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (\`cancelled_by_id\`) REFERENCES \`invoices\`(\`id\`) ON UPDATE no action ON DELETE set null
);
  `)
  await db.run(sql`INSERT INTO \`__new_invoices\`("id", "invoice_number", "year", "sequence", "kind", "price_mode", "due_date", "invoice_date", "cancelled", "net_total", "tax_rate", "tax_total", "gross_total", "items_gross", "discount_gross", "shipping_gross", "coupon_code", "customer_name", "email", "address_line1", "address_line2", "address_postal_code", "address_city", "address_country", "order_id", "order_number", "paid_at", "payment_reference", "cancels_id", "cancelled_by_id", "cancellation_reason", "updated_at", "created_at", "url", "thumbnail_u_r_l", "filename", "mime_type", "filesize", "width", "height", "focal_x", "focal_y") SELECT "id", "invoice_number", "year", "sequence", "kind", "price_mode", "due_date", "invoice_date", "cancelled", "net_total", "tax_rate", "tax_total", "gross_total", "items_gross", "discount_gross", "shipping_gross", "coupon_code", "customer_name", "email", "address_line1", "address_line2", "address_postal_code", "address_city", "address_country", "order_id", "order_number", "paid_at", "payment_reference", "cancels_id", "cancelled_by_id", "cancellation_reason", "updated_at", "created_at", "url", "thumbnail_u_r_l", "filename", "mime_type", "filesize", "width", "height", "focal_x", "focal_y" FROM \`invoices\`;`)
  await db.run(sql`DROP TABLE \`invoices\`;`)
  await db.run(sql`ALTER TABLE \`__new_invoices\` RENAME TO \`invoices\`;`)
  await db.run(sql`CREATE UNIQUE INDEX \`invoices_invoice_number_idx\` ON \`invoices\` (\`invoice_number\`);`)
  await db.run(sql`CREATE INDEX \`invoices_year_idx\` ON \`invoices\` (\`year\`);`)
  await db.run(sql`CREATE INDEX \`invoices_sequence_idx\` ON \`invoices\` (\`sequence\`);`)
  await db.run(sql`CREATE INDEX \`invoices_order_idx\` ON \`invoices\` (\`order_id\`);`)
  await db.run(sql`CREATE INDEX \`invoices_cancels_idx\` ON \`invoices\` (\`cancels_id\`);`)
  await db.run(sql`CREATE INDEX \`invoices_cancelled_by_idx\` ON \`invoices\` (\`cancelled_by_id\`);`)
  await db.run(sql`CREATE INDEX \`invoices_updated_at_idx\` ON \`invoices\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`invoices_created_at_idx\` ON \`invoices\` (\`created_at\`);`)
  await db.run(sql`CREATE UNIQUE INDEX \`invoices_filename_idx\` ON \`invoices\` (\`filename\`);`)

  /* orders: Spalte mit Fremdschlüssel und Index, deshalb Neubau. */
  await db.run(sql`CREATE TABLE \`__new_orders\` (
	\`id\` integer PRIMARY KEY NOT NULL,
	\`order_number\` text,
	\`dealer_account_id\` integer,
	\`price_mode\` text DEFAULT 'brutto',
	\`discount_percent\` numeric,
	\`payment_method\` text DEFAULT 'stripe',
	\`vat_id\` text,
	\`dropship\` integer DEFAULT false,
	\`dropship_fee\` numeric,
	\`shipping_on_request\` integer DEFAULT false,
	\`status\` text DEFAULT 'paid',
	\`email\` text,
	\`customer_name\` text,
	\`phone\` text,
	\`shipping_address_name\` text,
	\`shipping_address_line1\` text,
	\`shipping_address_line2\` text,
	\`shipping_address_postal_code\` text,
	\`shipping_address_city\` text,
	\`shipping_address_country\` text,
	\`billing_address_line1\` text,
	\`billing_address_line2\` text,
	\`billing_address_postal_code\` text,
	\`billing_address_city\` text,
	\`billing_address_country\` text,
	\`subtotal\` numeric,
	\`discount\` numeric,
	\`shipping\` numeric,
	\`total\` numeric,
	\`coupon_code\` text,
	\`stripe_session_id\` text,
	\`stripe_payment_intent_id\` text,
	\`stripe_payment_status\` text,
	\`customer_note\` text,
	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (\`dealer_account_id\`) REFERENCES \`dealer_accounts\`(\`id\`) ON UPDATE no action ON DELETE set null
);
  `)
  await db.run(sql`INSERT INTO \`__new_orders\`("id", "order_number", "dealer_account_id", "price_mode", "discount_percent", "payment_method", "vat_id", "dropship", "dropship_fee", "shipping_on_request", "status", "email", "customer_name", "phone", "shipping_address_name", "shipping_address_line1", "shipping_address_line2", "shipping_address_postal_code", "shipping_address_city", "shipping_address_country", "billing_address_line1", "billing_address_line2", "billing_address_postal_code", "billing_address_city", "billing_address_country", "subtotal", "discount", "shipping", "total", "coupon_code", "stripe_session_id", "stripe_payment_intent_id", "stripe_payment_status", "customer_note", "updated_at", "created_at") SELECT "id", "order_number", "dealer_account_id", "price_mode", "discount_percent", "payment_method", "vat_id", "dropship", "dropship_fee", "shipping_on_request", "status", "email", "customer_name", "phone", "shipping_address_name", "shipping_address_line1", "shipping_address_line2", "shipping_address_postal_code", "shipping_address_city", "shipping_address_country", "billing_address_line1", "billing_address_line2", "billing_address_postal_code", "billing_address_city", "billing_address_country", "subtotal", "discount", "shipping", "total", "coupon_code", "stripe_session_id", "stripe_payment_intent_id", "stripe_payment_status", "customer_note", "updated_at", "created_at" FROM \`orders\`;`)
  await db.run(sql`DROP TABLE \`orders\`;`)
  await db.run(sql`ALTER TABLE \`__new_orders\` RENAME TO \`orders\`;`)
  await db.run(sql`CREATE INDEX \`orders_order_number_idx\` ON \`orders\` (\`order_number\`);`)
  await db.run(sql`CREATE INDEX \`orders_dealer_account_idx\` ON \`orders\` (\`dealer_account_id\`);`)
  await db.run(sql`CREATE INDEX \`orders_stripe_stripe_session_id_idx\` ON \`orders\` (\`stripe_session_id\`);`)
  await db.run(sql`CREATE INDEX \`orders_updated_at_idx\` ON \`orders\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`orders_created_at_idx\` ON \`orders\` (\`created_at\`);`)

  /* dealer_accounts: Spalte mit Fremdschlüssel und Index, deshalb Neubau. */
  await db.run(sql`CREATE TABLE \`__new_dealer_accounts\` (
	\`id\` integer PRIMARY KEY NOT NULL,
	\`approval\` text DEFAULT 'angefragt' NOT NULL,
	\`discount_percent\` numeric DEFAULT 20,
	\`payment_on_account\` integer DEFAULT true,
	\`invited_at\` text,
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
  await db.run(sql`INSERT INTO \`__new_dealer_accounts\`("id", "approval", "discount_percent", "payment_on_account", "invited_at", "dealer_id", "company_name", "contact_person", "phone", "vat_id", "website", "billing_address_line1", "billing_address_line2", "billing_address_postal_code", "billing_address_city", "billing_address_country", "shipping_same_as_billing", "shipping_address_line1", "shipping_address_line2", "shipping_address_postal_code", "shipping_address_city", "shipping_address_country", "application_note", "internal_note", "updated_at", "created_at", "email", "reset_password_token", "reset_password_expiration", "salt", "hash", "login_attempts", "lock_until") SELECT "id", "approval", "discount_percent", "payment_on_account", "invited_at", "dealer_id", "company_name", "contact_person", "phone", "vat_id", "website", "billing_address_line1", "billing_address_line2", "billing_address_postal_code", "billing_address_city", "billing_address_country", "shipping_same_as_billing", "shipping_address_line1", "shipping_address_line2", "shipping_address_postal_code", "shipping_address_city", "shipping_address_country", "application_note", "internal_note", "updated_at", "created_at", "email", "reset_password_token", "reset_password_expiration", "salt", "hash", "login_attempts", "lock_until" FROM \`dealer_accounts\`;`)
  await db.run(sql`DROP TABLE \`dealer_accounts\`;`)
  await db.run(sql`ALTER TABLE \`__new_dealer_accounts\` RENAME TO \`dealer_accounts\`;`)
  await db.run(sql`CREATE INDEX \`dealer_accounts_dealer_idx\` ON \`dealer_accounts\` (\`dealer_id\`);`)
  await db.run(sql`CREATE INDEX \`dealer_accounts_updated_at_idx\` ON \`dealer_accounts\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`dealer_accounts_created_at_idx\` ON \`dealer_accounts\` (\`created_at\`);`)
  await db.run(sql`CREATE UNIQUE INDEX \`dealer_accounts_email_idx\` ON \`dealer_accounts\` (\`email\`);`)

  /* Sperrtabelle ohne die zwei neuen Verweisspalten. */
  await db.run(sql`CREATE TABLE \`__new_payload_locked_documents_rels\` (
	\`id\` integer PRIMARY KEY NOT NULL,
	\`order\` integer,
	\`parent_id\` integer NOT NULL,
	\`path\` text NOT NULL,
	\`products_id\` integer,
	\`categories_id\` integer,
	\`coupons_id\` integer,
	\`dealers_id\` integer,
	\`dealer_accounts_id\` integer,
	\`dealer_files_id\` integer,
	\`teams_id\` integer,
	\`events_id\` integer,
	\`posts_id\` integer,
	\`orders_id\` integer,
	\`invoices_id\` integer,
	\`pages_id\` integer,
	\`media_id\` integer,
	\`users_id\` integer,
	FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_locked_documents\`(\`id\`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (\`products_id\`) REFERENCES \`products\`(\`id\`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (\`categories_id\`) REFERENCES \`categories\`(\`id\`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (\`coupons_id\`) REFERENCES \`coupons\`(\`id\`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (\`dealers_id\`) REFERENCES \`dealers\`(\`id\`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (\`dealer_accounts_id\`) REFERENCES \`dealer_accounts\`(\`id\`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (\`dealer_files_id\`) REFERENCES \`dealer_files\`(\`id\`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (\`teams_id\`) REFERENCES \`teams\`(\`id\`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (\`events_id\`) REFERENCES \`events\`(\`id\`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (\`posts_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (\`orders_id\`) REFERENCES \`orders\`(\`id\`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (\`invoices_id\`) REFERENCES \`invoices\`(\`id\`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (\`pages_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade
);
  `)
  await db.run(sql`INSERT INTO \`__new_payload_locked_documents_rels\`("id", "order", "parent_id", "path", "products_id", "categories_id", "coupons_id", "dealers_id", "dealer_accounts_id", "dealer_files_id", "teams_id", "events_id", "posts_id", "orders_id", "invoices_id", "pages_id", "media_id", "users_id") SELECT "id", "order", "parent_id", "path", "products_id", "categories_id", "coupons_id", "dealers_id", "dealer_accounts_id", "dealer_files_id", "teams_id", "events_id", "posts_id", "orders_id", "invoices_id", "pages_id", "media_id", "users_id" FROM \`payload_locked_documents_rels\`;`)
  await db.run(sql`DROP TABLE \`payload_locked_documents_rels\`;`)
  await db.run(sql`ALTER TABLE \`__new_payload_locked_documents_rels\` RENAME TO \`payload_locked_documents_rels\`;`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_order_idx\` ON \`payload_locked_documents_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_parent_idx\` ON \`payload_locked_documents_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_path_idx\` ON \`payload_locked_documents_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_products_id_idx\` ON \`payload_locked_documents_rels\` (\`products_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_categories_id_idx\` ON \`payload_locked_documents_rels\` (\`categories_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_coupons_id_idx\` ON \`payload_locked_documents_rels\` (\`coupons_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_dealers_id_idx\` ON \`payload_locked_documents_rels\` (\`dealers_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_dealer_accounts_id_idx\` ON \`payload_locked_documents_rels\` (\`dealer_accounts_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_dealer_files_id_idx\` ON \`payload_locked_documents_rels\` (\`dealer_files_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_teams_id_idx\` ON \`payload_locked_documents_rels\` (\`teams_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_events_id_idx\` ON \`payload_locked_documents_rels\` (\`events_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_posts_id_idx\` ON \`payload_locked_documents_rels\` (\`posts_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_orders_id_idx\` ON \`payload_locked_documents_rels\` (\`orders_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_invoices_id_idx\` ON \`payload_locked_documents_rels\` (\`invoices_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_pages_id_idx\` ON \`payload_locked_documents_rels\` (\`pages_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_media_id_idx\` ON \`payload_locked_documents_rels\` (\`media_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_users_id_idx\` ON \`payload_locked_documents_rels\` (\`users_id\`);`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)

  await db.run(sql`DROP TABLE \`quotes_reminders\`;`)
  await db.run(sql`DROP TABLE \`quotes_items\`;`)
  await db.run(sql`DROP TABLE \`quotes\`;`)
  await db.run(sql`DROP TABLE \`commission_statements_lines\`;`)
  await db.run(sql`DROP TABLE \`commission_statements\`;`)
  await db.run(sql`DROP TABLE \`commission_conflicts\`;`)
}
