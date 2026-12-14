import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

/**
 * Zwei Dinge auf einmal:
 *
 * 1. Die Sammlung „Händlerdateien" (dealer_files) für den Downloadbereich.
 *    Eine Upload-Sammlung, deren Dateien ausserhalb von `public/` liegen und
 *    deren Leserecht bei jedem Abruf geprüft wird.
 * 2. Fünf Spalten an den Händlern für die sozialen Netzwerke.
 * 3. Eine Spalte an den Händlerkonten: wann die Einladung verschickt wurde.
 *
 * Das DDL stammt nicht aus der Hand, sondern aus einem Lauf, bei dem Payload
 * das Schema selbst in eine leere Datenbank geschoben hat; danach Zeile für
 * Zeile übernommen.
 */

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`dealer_files\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`published\` integer DEFAULT true,
  	\`sort_order\` numeric DEFAULT 0,
  	\`title\` text NOT NULL,
  	\`kind\` text DEFAULT 'sonstiges' NOT NULL,
  	\`description\` text,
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
  	\`focal_y\` numeric
  );
  `)
  await db.run(sql`CREATE INDEX \`dealer_files_updated_at_idx\` ON \`dealer_files\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`dealer_files_created_at_idx\` ON \`dealer_files\` (\`created_at\`);`)
  await db.run(sql`CREATE UNIQUE INDEX \`dealer_files_filename_idx\` ON \`dealer_files\` (\`filename\`);`)

  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`dealer_files_id\` integer REFERENCES dealer_files(id);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_dealer_files_id_idx\` ON \`payload_locked_documents_rels\` (\`dealer_files_id\`);`)

  /* Soziale Netzwerke. Einfache Textspalten ohne Index und ohne
     Fremdschlüssel — die lassen sich auch wieder fallen lassen. */
  await db.run(sql`ALTER TABLE \`dealers\` ADD \`social_instagram\` text;`)
  await db.run(sql`ALTER TABLE \`dealers\` ADD \`social_facebook\` text;`)
  await db.run(sql`ALTER TABLE \`dealers\` ADD \`social_youtube\` text;`)
  await db.run(sql`ALTER TABLE \`dealers\` ADD \`social_tiktok\` text;`)
  await db.run(sql`ALTER TABLE \`dealers\` ADD \`social_linkedin\` text;`)

  /* Wann die Einladung an diesen Betrieb rausging. Leer heisst: noch keine. */
  await db.run(sql`ALTER TABLE \`dealer_accounts\` ADD \`invited_at\` text;`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`dealer_accounts\` DROP COLUMN \`invited_at\`;`)
  await db.run(sql`ALTER TABLE \`dealers\` DROP COLUMN \`social_linkedin\`;`)
  await db.run(sql`ALTER TABLE \`dealers\` DROP COLUMN \`social_tiktok\`;`)
  await db.run(sql`ALTER TABLE \`dealers\` DROP COLUMN \`social_youtube\`;`)
  await db.run(sql`ALTER TABLE \`dealers\` DROP COLUMN \`social_facebook\`;`)
  await db.run(sql`ALTER TABLE \`dealers\` DROP COLUMN \`social_instagram\`;`)

  /* REIHENFOLGE: Erst die Verweistabelle neu bauen, dann dealer_files fallen
     lassen. Andersherum scheitert das DROP am Fremdschlüssel in
     payload_locked_documents_rels — nachgemessen am 14.12.2026, der Lauf brach
     mit „FOREIGN KEY constraint failed" ab.

     SQLite kann eine Spalte mit Fremdschlüssel nicht einfach fallen lassen,
     deshalb die Tabelle neu bauen. Die Spaltenliste ist der Stand VOR dieser
     Migration: alles ausser dealer_files_id. */
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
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
  await db.run(sql`INSERT INTO \`__new_payload_locked_documents_rels\`("id", "order", "parent_id", "path", "products_id", "categories_id", "coupons_id", "dealers_id", "dealer_accounts_id", "teams_id", "events_id", "posts_id", "orders_id", "invoices_id", "pages_id", "media_id", "users_id") SELECT "id", "order", "parent_id", "path", "products_id", "categories_id", "coupons_id", "dealers_id", "dealer_accounts_id", "teams_id", "events_id", "posts_id", "orders_id", "invoices_id", "pages_id", "media_id", "users_id" FROM \`payload_locked_documents_rels\`;`)
  await db.run(sql`DROP TABLE \`payload_locked_documents_rels\`;`)
  await db.run(sql`ALTER TABLE \`__new_payload_locked_documents_rels\` RENAME TO \`payload_locked_documents_rels\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_order_idx\` ON \`payload_locked_documents_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_parent_idx\` ON \`payload_locked_documents_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_path_idx\` ON \`payload_locked_documents_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_products_id_idx\` ON \`payload_locked_documents_rels\` (\`products_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_categories_id_idx\` ON \`payload_locked_documents_rels\` (\`categories_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_coupons_id_idx\` ON \`payload_locked_documents_rels\` (\`coupons_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_dealers_id_idx\` ON \`payload_locked_documents_rels\` (\`dealers_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_dealer_accounts_id_idx\` ON \`payload_locked_documents_rels\` (\`dealer_accounts_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_teams_id_idx\` ON \`payload_locked_documents_rels\` (\`teams_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_events_id_idx\` ON \`payload_locked_documents_rels\` (\`events_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_posts_id_idx\` ON \`payload_locked_documents_rels\` (\`posts_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_orders_id_idx\` ON \`payload_locked_documents_rels\` (\`orders_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_invoices_id_idx\` ON \`payload_locked_documents_rels\` (\`invoices_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_pages_id_idx\` ON \`payload_locked_documents_rels\` (\`pages_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_media_id_idx\` ON \`payload_locked_documents_rels\` (\`media_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_users_id_idx\` ON \`payload_locked_documents_rels\` (\`users_id\`);`)

  await db.run(sql`DROP TABLE \`dealer_files\`;`)
}
