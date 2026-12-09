Schreibe eine Funktion, die freie Terminzeiten berechnet. Alle Zeiten sind Minuten seit Mitternacht.

```ts
export type Intervall = { start: number; ende: number };
export function freieTermine(arbeitszeiten: Intervall[], belegt: Intervall[], opt: { dauer: number; raster: number; puffer: number }): number[]
```

- Zurückgegeben werden die möglichen Startzeiten, aufsteigend und ohne Duplikate.
- Eine Startzeit ist ein Vielfaches von `raster`, gezählt ab Mitternacht.
- Der Termin (`dauer` Minuten) liegt ganz in der Arbeitszeit. Überlappende oder direkt aneinandergrenzende Arbeitszeiten gelten als eine durchgehende Arbeitszeit.
- Zwischen dem Termin und jedem belegten Intervall liegen mindestens `puffer` Minuten, davor und danach. Der Puffer selbst darf außerhalb der Arbeitszeit liegen.
- Die Eingaben können unsortiert sein und sich überlappen. Intervalle mit `ende <= start` werden ignoriert.
- Die Eingaben dürfen nicht verändert werden.
