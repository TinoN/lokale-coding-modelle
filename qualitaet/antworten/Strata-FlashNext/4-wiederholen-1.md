```ts
export async function wiederhole<T>(
  aktion: (versuch: number) => Promise<T>,
  opt: {
    versuche: number;
    basisMs: number;
    maxMs: number;
    signal?: AbortSignal;
    sollWiederholen?: (fehler: unknown, versuch: number) => boolean;
  }
): Promise<T> {
  const { versuche, basisMs, maxMs, signal, sollWiederholen } = opt;

  if (versuche < 1) {
    throw new RangeError("versuche muss mindestens 1 sein");
  }

  for (let versuch = 1; versuch <= versuche; versuch++) {
    if (signal?.aborted) {
      throw signal.reason;
    }

    let fehler: unknown;
    try {
      return await aktion(versuch);
    } catch (e) {
      fehler = e;
    }

    // Wurde das Signal während der Aktion abgebrochen?
    if (signal?.aborted) {
      throw signal.reason;
    }

    // Letzter Versuch: sofort werfen, ohne zu warten
    if (versuch === versuche) {
      throw fehler;
    }

    // Soll nicht wiederholt werden?
    if (sollWiederholen && !sollWiederholen(fehler, versuch)) {
      throw fehler;
    }

    // Wartezeit berechnen
    let wartezeit: number;
    if (
      fehler !== null &&
      typeof fehler === "object" &&
      "retryAfterMs" in (fehler as object) &&
      typeof (fehler as { retryAfterMs: unknown }).retryAfterMs === "number"
    ) {
      wartezeit = (fehler as { retryAfterMs: number }).retryAfterMs;
    } else {
      wartezeit = Math.min(basisMs * 2 ** (versuch - 1), maxMs);
    }

    // Warten – bei Abbruch sofort beendet
    await wartezeitMitSignal(wartezeit, signal);
  }

  // Unerreichbar, da die Schleife mindestens einmal durchläuft
  // und im letzten Durchlauf immer zurückgegeben oder geworfen wird.
  throw new Error("unreachable");
}

function wartezeitMitSignal(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    let onAbort: (() => void) | undefined;

    const cleanup = () => {
      if (timer !== undefined) clearTimeout(timer);
      if (onAbort && signal) signal.removeEventListener("abort", onAbort);
    };

    timer = setTimeout(() => {
      cleanup();
      resolve();
    }, ms);

    if (signal) {
      onAbort = () => {
        cleanup();
        reject(signal.reason);
      };
      signal.addEventListener("abort", onAbort);
    }
  });
}
```