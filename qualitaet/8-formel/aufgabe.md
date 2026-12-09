Schreibe einen Auswerter für Formeln, ohne `eval`, `Function` oder externe Bibliotheken.

```ts
export class FormelFehler extends Error { position: number }   // Index im Text, ab 0
export function berechne(formel: string, variablen?: Record<string, number>): number
```

- Zahlen haben Komma oder Punkt als Dezimalzeichen: `1,5` und `1.5`.
- Vorrang von niedrig nach hoch: Vergleiche (`<`, `<=`, `>`, `>=`, `=`, `<>`), dann `+` und `-`, dann `*` und `/`, dann das Vorzeichen `-`, dann `^`.
- `^` ist rechtsassoziativ, alle anderen Operatoren sind linksassoziativ. `-2^2` ist -4, `2^-1` ist 0,5. Auch `2*-3` und `--2` sind erlaubt.
- Vergleiche ergeben 1 oder 0.
- Funktionen, Argumente durch `;` getrennt: `min` und `max` (mindestens ein Argument), `runde(x; stellen)` (kaufmännisch, `stellen` ist optional und sonst 0), `wenn(bedingung; dann; sonst)`. `wenn` wertet nur den gewählten Zweig aus, alles außer 0 gilt als wahr.
- Variablennamen beginnen mit einem Buchstaben (auch Umlaute) oder `_` und enthalten danach auch Ziffern.
- Leerzeichen sind überall zwischen den Bestandteilen erlaubt.
- Ein `FormelFehler` wird geworfen bei: unerwartetem Zeichen (Position des Zeichens), unerwartetem Ende (Position gleich Länge der Formel), unbekannter Variable oder Funktion (Position des Namensanfangs) und Division durch 0 (Position des `/`).
