Schreibe einen CSV-Parser ohne externe Bibliotheken.

```ts
export function parseCsv(text: string): Record<string, string>[]
```

- Die erste nicht leere Zeile ist die Kopfzeile. Spaltennamen werden getrimmt, Werte nicht.
- Trennzeichen ist das Zeichen aus `;`, `,` und Tabulator, das in der Kopfzeile außerhalb von Anführungszeichen am häufigsten vorkommt. Bei Gleichstand gilt diese Reihenfolge.
- Ein Feld, das mit `"` beginnt, darf Trennzeichen und Zeilenumbrüche enthalten. `""` steht darin für ein Anführungszeichen. Zeilenumbrüche im Feld bleiben unverändert. In Feldern, die nicht mit `"` beginnen, ist `"` ein normales Zeichen.
- Zeilenenden sind `\n`, `\r\n` oder `\r`. Zeilen ganz ohne Zeichen werden übersprungen. Ein BOM am Anfang wird entfernt.
- Doppelte Spaltennamen erhalten Anhänge: `name`, `name_2`, `name_3`.
- Fehlende Felder am Zeilenende werden zu `''`.
- Hat eine Zeile zu viele Felder oder wird ein Anführungszeichen nicht geschlossen, wird ein `Error` geworfen. Seine Meldung enthält `Zeile N`. N ist die Zeile im Text (ab 1, leere Zeilen und Umbrüche in Feldern mitgezählt), in der der Datensatz beginnt.
- Ohne Kopfzeile ist das Ergebnis `[]`.
