```ts
/**
 * options for `wiederhole`
 */
export type WiederholeOptionen = {
  /** maximale Anzahl Versuche insgesamt (>= 1) */
  versuche: number;
  /** Basis der exponentiellen Wartezeit in ms */
  basisMs: number;
  /** Obergrenze fuer die exponentielle Wartezeit in ms */
  maxMs: number;
  /** optionaler Abbruch */
  signal?: AbortSignal;
  /** entscheidet, ob ein Fehler erneut versucht wird */
  sollWiederholen?: (fehler: unknown, versuch: number) => boolean;
};

type Timer = ReturnType<typeof setTimeout>;

/**
 * Wartezeit nach dem n-ten Fehlversuch.
 * Ein `retryAfterMs` am Fehler hat immer Vorrang (auch ueber `maxMs` hinaus).
 */
function wartezeitBerechnen(
  fehler: unknown,
  versuch: number,
  basisMs: number,
  maxMs: number,
): number {
  const eigenschaft = (fehler as { retryAfterMs?: unknown } | null | undefined)?.retryAfterMs;
  if (typeof eigenschaft === 'number' && Number.isFinite(eigenschaft)) {
    return Math.max(0, eigenschaft);
  }
  const exponentiell = basisMs * Math.pow(2, versuch - 1);
  const begrenzt = Math.min(exponentiell, maxMs);
  if (Number.isFinite(begrenzt)) return Math.max(0, begrenzt);
  return Math.max(0, maxMs);
}

/**
 * Wartet `ms` Millisekunden.
 * Bei Abbruch des Signals wird sofort (und ohne Rest-Timer) abgelehnt.
 */
function warten(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal !== undefined && signal.aborted) {
      reject(signal.reason);
      return;
    }

    let timer: Timer | undefined;

    const beimTimeout = (): void => {
      timer = undefined;
      signal?.removeEventListener('abort', beimAbbruch);
      resolve();
    };

    const beimAbbruch = (): void => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      signal?.removeEventListener('abort', beimAbbruch);
      reject(signal?.reason);
    };

    timer = setTimeout(beimTimeout, ms);
    signal?.addEventListener('abort', beimAbbruch, { once: true });
  });
}

/**
 * Fuehrt `aktion` mit wiederholenden Versuchen aus.
 *
 * - `versuch` zaehlt bei 1 und wird hochgezaehlt.
 * - Wartezeit: `basisMs * 2^(n-1)`, begrenzt auf `maxMs`,
 *   ausser der Fehler traegt eine Zahl `retryAfterMs` (dann genau dieser Wert).
 * - Nach dem letzten Versuch wird der letzte Fehler sofort geworfen.
 * - `sollWiederholen === false` wirft den Fehler sofort.
 * - Abbruch vor Aufruf von `aktion`: `aktion` wird nie aufgerufen.
 * - Abbruch waehrend `aktion`: das Ergebnis von `aktion` wird abgewartet;
 *   Erfolg zaehlt, Fehlschlag wird mit `signal.reason` abgelehnt.
 */
export async function wiederhole<T>(
  aktion: (versuch: number) => Promise<T>,
  opt: WiederholeOptionen,
): Promise<T> {
  const { versuche, basisMs, maxMs, signal, sollWiederholen } = opt;

  if (!(versuche >= 1)) {
    throw new RangeError(`'versuche' muss mindestens 1 sein, erhalten: ${String(versuche)}`);
  }

  if (signal !== undefined && signal.aborted) {
    throw signal.reason;
  }

  for (let versuch = 1; ; versuch++) {
    if (signal !== undefined && signal.aborted) {
      throw signal.reason;
    }

    let ergebnis: T;
    let fehlgeschlagen = false;
    let fehler: unknown;

    try {
      ergebnis = await aktion(versuch);
    } catch (fehlerWert) {
      fehlgeschlagen = true;
      fehler = fehlerWert;
    }

    // Abbruch wÃ¤hrend des Laufs: Ergebnis von `aktion` entscheidet.
    if (signal !== undefined && signal.aborted) {
      if (fehlgeschlagen) throw signal.reason;
      return ergebnis;
    }

    if (!fehlgeschlagen) return ergebnis;

    // Letzter Versuch: sofort werfen, ohne zu warten.
    if (versuch >= versuche) throw fehler;

    // AufrÃ¤umer hat abgelehnt: sofort werfen.
    if (sollWiederholen !== undefined && !sollWiederholen(fehler, versuch)) {
      throw fehler;
    }

    const wartezeit = wartezeitBerechnen(fehler, versuch, basisMs, maxMs);

    try {
      await warten(wartezeit, signal);
    } catch {
      // Abbruch waehrend des Wartens: Warten sofort beendet, Listener entfernt.
      throw signal?.reason;
    }
  }
}
```