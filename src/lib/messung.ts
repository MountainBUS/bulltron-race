/**
 * Die Mess-ID für Google Analytics, zur Laufzeit gelesen.
 *
 * WARUM NICHT MEHR ÜBER NEXT_PUBLIC_. Alles mit diesem Präfix schreibt Next
 * beim Bauen fest in den Code. Das hat zwei Tücken, und beide sind am
 * 03.12.2026 eingetreten:
 *
 *   1. Coolify überspringt den Build, wenn zum selben Commit schon ein Abbild
 *      existiert („No build configuration changed & image found … Build step
 *      skipped"). Eine nachträglich gesetzte Variable kommt dann nie an.
 *   2. Die Variable muss in Coolify ausdrücklich als „Build Variable"
 *      markiert sein. Ohne den Haken ist sie zur Bauzeit nicht da, und der
 *      Fehler ist unsichtbar — die Seite läuft einfach ohne Messung weiter.
 *
 * Beides sind Zustände, die man nicht sieht und die niemand meldet. Deshalb
 * liest die Seite die ID jetzt zur Laufzeit: `GA_MESS_ID` ist eine ganz
 * normale Umgebungsvariable, kein Build-Argument. Sie zu ändern kostet einen
 * Neustart des Containers, keinen Neubau.
 *
 * Gelesen wird das hier ausschließlich in Server-Bausteinen. Der Wert wird
 * von dort als Eigenschaft an den Einwilligungsbaustein gereicht, der im
 * Browser läuft. Eine Mess-ID ist ohnehin öffentlich — sie steht in jedem
 * ausgelieferten Skript —, es geht hier nicht um Geheimhaltung, sondern
 * darum, wann der Wert gelesen wird.
 *
 * NEXT_PUBLIC_GA_ID wird weiterhin als Rückfallebene akzeptiert, damit eine
 * bereits gesetzte Build-Variable nicht plötzlich wirkungslos wird.
 */
export const messId = (): string | undefined => {
  const wert = process.env.GA_MESS_ID || process.env.NEXT_PUBLIC_GA_ID
  const sauber = wert?.trim()
  if (!sauber) return undefined

  /* Ein Tippfehler in der Umgebung soll auffallen, statt still nichts zu tun.
     GA4-Mess-IDs beginnen mit G- und bestehen danach aus Zahlen und
     Grossbuchstaben. */
  if (!/^G-[A-Z0-9]{4,}$/.test(sauber)) {
    console.warn(
      `[Messung] „${sauber}" sieht nicht nach einer GA4-Mess-ID aus (erwartet wird G-XXXXXXXXXX). Die Reichweitenmessung bleibt aus.`,
    )
    return undefined
  }

  return sauber
}
