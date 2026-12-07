import type { CollectionConfig } from 'payload'
import { authenticated } from '../access'

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'Benutzer', plural: 'Benutzer' },
  auth: true,
  admin: {
    useAsTitle: 'email',
    group: 'System',
  },
  /**
   * AUSDRÜCKLICH GESETZT, nicht der Voreinstellung überlassen.
   *
   * Ohne eigene Regel lässt Payload jeden Angemeldeten lesen. Solange es nur
   * diese eine Anmeldesammlung gab, war das gleichbedeutend mit „ein Benutzer
   * des Backends". Seit es Händlerkonten gibt, nicht mehr: Nachgemessen am
   * 07.12.2026 lieferte `GET /api/users` einem angemeldeten Händler die Liste
   * der Backend-Benutzer samt E-Mail-Adressen.
   *
   * `authenticated` prüft die Sammlung und schliesst Händlerkonten aus. Die
   * Anmeldung selbst ist davon unberührt — sie läuft nicht über diese Regeln.
   */
  access: {
    read: authenticated,
    create: authenticated,
    update: authenticated,
    delete: authenticated,
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      label: 'Name',
    },
  ],
}
