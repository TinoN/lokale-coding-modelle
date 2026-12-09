Schreibe eine Funktion, die eine Rechnung centgenau berechnet. Alle Preise sind netto in Cent.

```ts
export type Position = { name: string; menge: number; einzelpreisCent: number; steuersatz: number };
export function berechneRechnung(positionen: Position[], rabattCent: number): {
  positionen: { name: string; summeCent: number; rabattCent: number }[];
  steuern: { satz: number; nettoCent: number; steuerCent: number }[];
  nettoCent: number;
  bruttoCent: number;
}
```

- `menge` hat höchstens drei Nachkommastellen, `einzelpreisCent` und `steuersatz` (in Prozent) sind ganze Zahlen ab 0.
- `summeCent` ist Menge mal Einzelpreis vor Rabatt, kaufmännisch auf ganze Cent gerundet (ab ,5 aufwärts). Rundungsfehler von Gleitkommazahlen dürfen das Ergebnis nicht verfälschen: 1,005 mal 100 Cent sind 101 Cent.
- `rabattCent` wird im Verhältnis von `summeCent` auf die Positionen verteilt. Jede Position erhält zuerst den abgerundeten Anteil. Die übrigen Cent gehen einzeln an die Positionen mit dem größten abgerundeten Rest, bei Gleichstand an die frühere Position.
- `steuern` enthält pro vorkommendem Steuersatz eine Zeile, aufsteigend nach Satz. `nettoCent` ist dort die Summe nach Rabatt, `steuerCent` die darauf berechnete Steuer, kaufmännisch gerundet.
- `nettoCent` ist die Gesamtsumme nach Rabatt, `bruttoCent` die Gesamtsumme samt Steuern.
- Ist `rabattCent` negativ, keine ganze Zahl oder größer als die Summe aller Positionen, wird ein `RangeError` geworfen.
