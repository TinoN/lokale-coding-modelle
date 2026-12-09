```ts
/**
 * Freie Terminzeiten.
 *
 * Alle Zeiten sind Minuten seit Mitternacht (ganzzahlig, 0..1440 üblich).
 * Der Termin ist ein半offenes Intervall [start, start + dauer].
 */

export type Intervall = { start: number; ende: number };

type Opt = { dauer: number; raster: number; puffer: number };

/** Nur verwertbare Intervalle: finite Zahlen und echte Ausdehnung. */
function istGueltig(iv: Intervall | null | undefined): iv is Intervall {
  return (
    iv !== null &&
    iv !== undefined &&
    Number.isFinite(iv.start) &&
    Number.isFinite(iv.ende) &&
    iv.ende > iv.start
  );
}

/**
 * Kopiert die Intervalle (Eingabe bleibt unverändert), sortiert sie und
 * vereinigt überlappende bzw. direkt aneinandergrenzende Intervalle zu
 * durchgehenden Arbeits-/Belegzeiten.
 */
function durchgehend(intervalle: readonly Intervall[] | null | undefined): Intervall[] {
  if (!Array.isArray(intervalle)) return [];
  const kopien: Intervall[] = [];
  for (const iv of intervalle) {
    if (istGueltig(iv)) kopien.push({ start: iv.start, ende: iv.ende });
  }
  kopien.sort((a, b) => a.start - b.start || a.ende - b.ende);

  const ergebnis: Intervall[] = [];
  for (const iv of kopien) {
    const letztes = ergebnis[ergebnis.length - 1];
    if (letztes !== undefined && iv.start <= letztes.ende) {
      // überlappend oder grenzend an -> zusammenziehen
      if (iv.ende > letztes.ende) letztes.ende = iv.ende;
    } else {
      ergebnis.push(iv);
    }
  }
  return ergebnis;
}

/**
 * Existiert ein Belegintervall, das den um `puffer` erweiterten Termin
 * [s - puffer, s + dauer + puffer] (strikt) schneidet?
 *
 * Geschnitten == "der Abstand ist kleiner als puffer".
 * Da die Belegintervalle vereinigt und sortiert sind (und damit auch nach
 * `ende` aufsteigend), genügt eine Binärsuche nach dem ersten Intervall
 * mit ende > s - puffer.
 */
function blockiert(
  s: number,
  dauer: number,
  puffer: number,
  belegtDurchgehend: Intervall[],
): boolean {
  const erweiterterStart = s - puffer;
  const erweiterterEnde = s + dauer + puffer;

  let unten = 0;
  let oben = belegtDurchgehend.length;
  while (unten < oben) {
    const mitte = (unten + oben) >>> 1;
    if (belegtDurchgehend[mitte].ende > erweiterterStart) oben = mitte;
    else unten = mitte + 1;
  }
  const kandidat = belegtDurchgehend[unten];
  return kandidat !== undefined && kandidat.start < erweiterterEnde;
}

/**
 * Mögliche Startzeiten eines Termins der Länge `dauer`, aufsteigend und
 * ohne Duplikate.
 *
 * Regeln:
 *  - Startzeit ist ein Vielfaches von `raster` ab Mitternacht.
 *  - Der Termin liegt vollständig in einer (vereinigt betrachten) Arbeitszeit.
 *  - Zu jedem Belegintervall stehen vor und nach dem Termin mindestens
 *    `puffer` Minuten frei (der Puffer darf außerhalb der Arbeitszeit liegen).
 *
 * Die Übergaben werden nicht verändert.
 */
export function freieTermine(
  arbeitszeiten: Intervall[],
  belegt: Intervall[],
  opt: { dauer: number; raster: number; puffer: number },
): number[] {
  const { dauer, raster, puffer } = opt;

  const ergebnis = new Set<number>();
  if (!(raster > 0) || !(dauer >= 0) || !(puffer >= 0)) return [];

  const arbeit = durchgehend(arbeitszeiten);
  if (arbeit.length === 0) return [];
  const geblockt = durchgehend(belegt);

  for (const wunsch of arbeit) {
    // Startzeiten liegen in [Arbeitsbeginn, Arbeitsende - dauer] (und >= 0)
    const von = Math.max(wunsch.start, 0);
    const bis = wunsch.ende - dauer;
    if (bis < von) continue;

    const erster = Math.ceil(von / raster) * raster;
    const letzter = Math.floor(bis / raster) * raster;

    for (let s = erster; s <= letzter; s += raster) {
      if (!blockiert(s, dauer, puffer, geblockt)) ergebnis.add(s);
    }
  }

  return [...ergebnis].sort((a, b) => a - b);
}
```