Schreibe eine Funktion, die wöchentliche Serientermine in einer Zeitzone berechnet, ohne externe Bibliotheken.

```ts
export function serientermine(s: {
  startDatum: string;        // 'JJJJ-MM-TT', Ortsdatum des ersten Termins
  uhrzeit: string;           // 'HH:MM', Ortszeit
  zeitzone: string;          // IANA-Name, z. B. 'Europe/Berlin'
  intervallWochen: number;   // 1 = jede Woche, 2 = alle zwei Wochen
  anzahl: number;            // Zahl der Termine vor Abzug der Ausnahmen
  ausnahmen?: string[];      // Ortsdaten 'JJJJ-MM-TT', die ausfallen
}): string[]                 // UTC-Zeitpunkte im Format von Date.prototype.toISOString()
```

- Die Ortszeit bleibt über Zeitumstellungen hinweg gleich.
- Gibt es die Ortszeit an einem Tag nicht (Umstellung auf Sommerzeit), wird der Termin um die Länge der Lücke nach hinten verschoben. Beispiel: 02:30 in Berlin am 29.03.2026 wird zu 03:30 Ortszeit.
- Gibt es die Ortszeit zweimal (Umstellung auf Winterzeit), gilt der frühere Zeitpunkt.
- Das Ergebnis darf nicht von der Zeitzone des Rechners abhängen.
