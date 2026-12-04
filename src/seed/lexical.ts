/** Kleine Helfer, um Payload-Lexical-Inhalte im Seed zu erzeugen. */

type Node = { type: string; version: number; [key: string]: unknown }

export const text = (value: string, format = 0): Node => ({
  type: 'text',
  detail: 0,
  format,
  mode: 'normal',
  style: '',
  text: value,
  version: 1,
})

const block = (type: string, children: Node[], extra: Record<string, unknown> = {}): Node => ({
  type,
  format: '',
  indent: 0,
  version: 1,
  direction: 'ltr',
  children,
  ...extra,
})

export const p = (value: string): Node => block('paragraph', [text(value)], { textFormat: 0, textStyle: '' })

export const h = (tag: 'h2' | 'h3' | 'h4', value: string): Node => block('heading', [text(value)], { tag })

export const ul = (values: string[]): Node =>
  block(
    'list',
    values.map((value, index) =>
      block('listitem', [text(value)], { value: index + 1, checked: undefined }),
    ),
    { listType: 'bullet', start: 1, tag: 'ul' },
  )

/** Der Rückgabetyp entspricht dem Lexical-Feldwert von Payload. */
export const doc = (children: Node[]): any => ({
  root: {
    type: 'root',
    format: '' as const,
    indent: 0,
    version: 1,
    direction: 'ltr' as const,
    children,
  },
})

/* ------------------------------------------------------------------------- */
/* Fließtext mit Auszeichnungen und Links.                                   */
/*                                                                           */
/* Die Helfer darüber erzeugen nur reine Absätze. Für einen Blogbeitrag       */
/* reicht das nicht: Er verweist auf Produktseiten, und einzelne Zahlen       */
/* sollen hervortreten. Die Knotenform ist nicht geraten, sondern aus         */
/* LinkNode.exportJSON von @payloadcms/richtext-lexical abgelesen —           */
/* `type: 'link'`, `version: 3`, die Ziele in `fields`.                      */
/* ------------------------------------------------------------------------- */

/** Fetter Text. Format 1 ist das Bit für „bold" in Lexical. */
export const fett = (value: string): Node => text(value, 1)

/** Ein Link im Fließtext. Interne Ziele beginnen mit einem Schrägstrich. */
export const link = (label: string, url: string): Node =>
  block('link', [text(label)], {
    /* `block` setzt version 1; der Linkknoten verlangt 3. `extra` wird nach
       den Vorgaben eingesetzt und überschreibt sie deshalb. */
    version: 3,
    fields: { linkType: 'custom', newTab: !url.startsWith('/'), url },
  })

/** Ein Absatz aus mehreren Textstücken — Text, fetter Text, Links. */
export const ps = (...teile: Node[]): Node =>
  block('paragraph', teile, { textFormat: 0, textStyle: '' })

/** Eine Liste, deren Punkte selbst aus mehreren Textstücken bestehen. */
export const uls = (punkte: Node[][]): Node =>
  block(
    'list',
    punkte.map((teile, index) => block('listitem', teile, { value: index + 1, checked: undefined })),
    { listType: 'bullet', start: 1, tag: 'ul' },
  )
