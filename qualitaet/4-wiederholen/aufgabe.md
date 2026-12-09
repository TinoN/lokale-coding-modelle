Schreibe eine Funktion, die eine asynchrone Aktion bei Fehlern wiederholt.

```ts
export function wiederhole<T>(aktion: (versuch: number) => Promise<T>, opt: {
  versuche: number;      // höchstens so viele Versuche insgesamt
  basisMs: number;
  maxMs: number;
  signal?: AbortSignal;
  sollWiederholen?: (fehler: unknown, versuch: number) => boolean;
}): Promise<T>
```

- `versuch` beginnt bei 1. Ist `versuche` kleiner als 1, wird das Promise mit einem `RangeError` abgelehnt.
- Wartezeit nach dem n-ten Fehlversuch: `basisMs * 2^(n-1)`, höchstens `maxMs`. Hat der Fehler eine Zahl `retryAfterMs`, gilt genau diese Zeit, auch wenn sie über `maxMs` liegt.
- Nach dem letzten Versuch wird sofort der letzte Fehler geworfen, ohne zu warten.
- Gibt `sollWiederholen` `false` zurück, wird der Fehler sofort geworfen.
- Ist `signal` schon abgebrochen, wird `aktion` nicht aufgerufen. Ein Abbruch während des Wartens beendet das Warten sofort. In beiden Fällen wird mit `signal.reason` abgelehnt.
- Wird abgebrochen, während `aktion` läuft, wird deren Ende abgewartet. Gelingt sie, zählt das Ergebnis. Scheitert sie, wird mit `signal.reason` abgelehnt.
- Nach dem Ende bleiben keine Event-Listener am Signal und keine Timer zurück.
