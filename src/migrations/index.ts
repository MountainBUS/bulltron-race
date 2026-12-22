import * as migration_20260913_115141_initial from './20260913_115141_initial';
import * as migration_20260913_123612_logo_und_footer from './20260913_123612_logo_und_footer';
import * as migration_20260913_130223_hero_hintergrund from './20260913_130223_hero_hintergrund';
import * as migration_20260913_173555_haendler from './20260913_173555_haendler';
import * as migration_20260914_105757_kategorie_zuweisung from './20260914_105757_kategorie_zuweisung';
import * as migration_20260914_125405_preisliste_082026 from './20260914_125405_preisliste_082026';
import * as migration_20260914_125701_erreichbarkeit from './20260914_125701_erreichbarkeit';
import * as migration_20260914_144854_lieferzeit_felder from './20260914_144854_lieferzeit_felder';
import * as migration_20260914_150322_rennteams from './20260914_150322_rennteams';
import * as migration_20260918_130543_verkaeufer_hinweis from './20260918_130543_verkaeufer_hinweis';
import * as migration_20260925_074500_fahrer_am_fahrzeug from './20260925_074500_fahrer_am_fahrzeug';
import * as migration_20261006_121500_kategorien_mehrfach from './20261006_121500_kategorien_mehrfach';
import * as migration_20261007_090000_bauform_varianten from './20261007_090000_bauform_varianten';
import * as migration_20261008_070000_gutscheine from './20261008_070000_gutscheine';
import * as migration_20261008_140000_rechnungen from './20261008_140000_rechnungen';
import * as migration_20261008_160000_rechnungsadresse from './20261008_160000_rechnungsadresse';
import * as migration_20261008_170000_sperrtabelle from './20261008_170000_sperrtabelle';
import * as migration_20261103_090000_veranstaltungen from './20261103_090000_veranstaltungen';
import * as migration_20261204_100000_beitraege from './20261204_100000_beitraege';
import * as migration_20261207_090000_haendlerkonten from './20261207_090000_haendlerkonten';
import * as migration_20261208_100000_dropshipping from './20261208_100000_dropshipping';
import * as migration_20261214_100000_haendlerdateien from './20261214_100000_haendlerdateien'
import * as migration_20261216_100000_unterhaendler from './20261216_100000_unterhaendler'
import * as migration_20261222_100000_anmeldezeitpunkte from './20261222_100000_anmeldezeitpunkte'

export const migrations = [
  {
    up: migration_20260913_115141_initial.up,
    down: migration_20260913_115141_initial.down,
    name: '20260913_115141_initial',
  },
  {
    up: migration_20260913_123612_logo_und_footer.up,
    down: migration_20260913_123612_logo_und_footer.down,
    name: '20260913_123612_logo_und_footer',
  },
  {
    up: migration_20260913_130223_hero_hintergrund.up,
    down: migration_20260913_130223_hero_hintergrund.down,
    name: '20260913_130223_hero_hintergrund',
  },
  {
    up: migration_20260913_173555_haendler.up,
    down: migration_20260913_173555_haendler.down,
    name: '20260913_173555_haendler',
  },
  {
    up: migration_20260914_105757_kategorie_zuweisung.up,
    down: migration_20260914_105757_kategorie_zuweisung.down,
    name: '20260914_105757_kategorie_zuweisung',
  },
  {
    up: migration_20260914_125405_preisliste_082026.up,
    down: migration_20260914_125405_preisliste_082026.down,
    name: '20260914_125405_preisliste_082026',
  },
  {
    up: migration_20260914_125701_erreichbarkeit.up,
    down: migration_20260914_125701_erreichbarkeit.down,
    name: '20260914_125701_erreichbarkeit',
  },
  {
    up: migration_20260914_144854_lieferzeit_felder.up,
    down: migration_20260914_144854_lieferzeit_felder.down,
    name: '20260914_144854_lieferzeit_felder',
  },
  {
    up: migration_20260914_150322_rennteams.up,
    down: migration_20260914_150322_rennteams.down,
    name: '20260914_150322_rennteams',
  },
  {
    up: migration_20260918_130543_verkaeufer_hinweis.up,
    down: migration_20260918_130543_verkaeufer_hinweis.down,
    name: '20260918_130543_verkaeufer_hinweis'
  },
  {
    up: migration_20260925_074500_fahrer_am_fahrzeug.up,
    down: migration_20260925_074500_fahrer_am_fahrzeug.down,
    name: '20260925_074500_fahrer_am_fahrzeug'
  },
  {
    up: migration_20261006_121500_kategorien_mehrfach.up,
    down: migration_20261006_121500_kategorien_mehrfach.down,
    name: '20261006_121500_kategorien_mehrfach'
  },
  {
    up: migration_20261007_090000_bauform_varianten.up,
    down: migration_20261007_090000_bauform_varianten.down,
    name: '20261007_090000_bauform_varianten'
  },
  {
    up: migration_20261008_070000_gutscheine.up,
    down: migration_20261008_070000_gutscheine.down,
    name: '20261008_070000_gutscheine'
  },
  {
    up: migration_20261008_140000_rechnungen.up,
    down: migration_20261008_140000_rechnungen.down,
    name: '20261008_140000_rechnungen'
  },
  {
    up: migration_20261008_160000_rechnungsadresse.up,
    down: migration_20261008_160000_rechnungsadresse.down,
    name: '20261008_160000_rechnungsadresse'
  },
  {
    up: migration_20261008_170000_sperrtabelle.up,
    down: migration_20261008_170000_sperrtabelle.down,
    name: '20261008_170000_sperrtabelle'
  },
  {
    up: migration_20261103_090000_veranstaltungen.up,
    down: migration_20261103_090000_veranstaltungen.down,
    name: '20261103_090000_veranstaltungen'
  },
  {
    up: migration_20261204_100000_beitraege.up,
    down: migration_20261204_100000_beitraege.down,
    name: '20261204_100000_beitraege'
  },
  {
    up: migration_20261207_090000_haendlerkonten.up,
    down: migration_20261207_090000_haendlerkonten.down,
    name: '20261207_090000_haendlerkonten'
  },
  {
    up: migration_20261208_100000_dropshipping.up,
    down: migration_20261208_100000_dropshipping.down,
    name: '20261208_100000_dropshipping'
  },
  {
    up: migration_20261214_100000_haendlerdateien.up,
    down: migration_20261214_100000_haendlerdateien.down,
    name: '20261214_100000_haendlerdateien'
  },
  {
    up: migration_20261216_100000_unterhaendler.up,
    down: migration_20261216_100000_unterhaendler.down,
    name: '20261216_100000_unterhaendler'
  },
  {
    up: migration_20261222_100000_anmeldezeitpunkte.up,
    down: migration_20261222_100000_anmeldezeitpunkte.down,
    name: '20261222_100000_anmeldezeitpunkte'
  },
];
