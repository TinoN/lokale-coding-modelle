```ts
// Rechnungsberechnung mit exakter Dezimal- und Ganzzahlarithmetik (BigInt).
// Alle Betragsangaben sind ganze Cent, Preise netto.

export type Position = {
  name: string;
  menge: number;
  einzelpreisCent: number;
  steuersatz: number; // in Prozent, ganze Zahl
};

export type Rechnungsposition = {
  name: string;
  summeCent: number;
  rabattCent: number;
};

export type Steuerzeile = {
  satz: number;
  nettoCent: number;
  steuerCent: number;
};

export type Rechnung = {
  positionen: Rechnungsposition[];
  steuern: Steuerzeile[];
  nettoCent: number;
  bruttoCent: number;
};

/**
 * Liefert `menge` mal 1000 als exakten Ganzahlswert (Tausendstel der Stückzahl).
 * Die Umrechnung erfolgt über die Dezimaldarstellung, damit kein Gleitkomma-
 * Artefakt (z. B. 1.005) das Ergebnis verfälscht. Exponentenschreibweisen
 * (1e-3) werden ebenfalls unterstützt.
 */
function tausendstelVon(menge: number): bigint {
  let text = String(menge);

  let exponent = 0;
  const ePos = text.search(/[eE]/);
  if (ePos !== -1) {
    exponent = Number(text.slice(ePos + 1));
    if (!Number.isInteger(exponent) || !Number.isFinite(exponent)) {
      throw new RangeError(`Ungültige menge: ${menge}`);
    }
    text = text.slice(0, ePos);
  }
  if (text.startsWith('-') || text.startsWith('+')) {
    throw new RangeError(`Ungültige menge: ${menge}`);
  }

  const punkt = text.indexOf('.');
  const ganzzahl = punkt === -1 ? text : text.slice(0, punkt);
  const bruch = punkt === -1 ? '' : text.slice(punkt + 1);

  const ganzzahlZiffern = ganzzahl === '' ? '0' : ganzzahl;
  const ziffern = ganzzahlZiffern + bruch;

  // Komma position nach Multiplikation mit 1000
  const kommaPos = ganzzahl.length + exponent + 3;
  let skaliert: string;
  if (kommaPos >= ziffern.length) {
    skaliert = ziffern + '0'.repeat(kommaPos - ziffern.length);
  } else {
    skaliert = ziffern.slice(0, kommaPos) + '.' + ziffern.slice(kommaPos);
  }

  // Sicherheitsnetz: mehr als drei Nachkommastellen kaufmännisch aufrunden
  const trennung = skaliert.indexOf('.');
  if (trennung !== -1 && skaliert.length - trennung - 1 > 3) {
    const ganz = skaliert.slice(0, trennung);
    const frak = skaliert.slice(trennung + 1);
    let wert = BigInt(ganz === '' ? '0' : ganz);
    if (Number(frak[3]) >= 5) wert += 1n;
    return wert;
  }

  const ohneKomma = trennung === -1 ? skaliert : skaliert.slice(0, trennung);
  return BigInt(ohneKomma === '' ? '0' : ohneKomma);
}

/** Kaufmännische Rundung (,5 aufwärts) eines nicht negativen Bruchs. */
function rundeHalbAuf(zahler: bigint, nenner: bigint): bigint {
  return (zahler * 2n + nenner) / (nenner * 2n);
}

/** Positionssumme vor Rabatt in Cent: menge * einzelpreisCent, gerundet. */
function summeVon(position: Position): bigint {
  const tausendstel = tausendstelVon(position.menge);
  const zehler = BigInt(position.einzelpreisCent) * tausendstel;
  return rundeHalbAuf(zehler, 1000n);
}

export function berechneRechnung(
  positionen: Position[],
  rabattCent: number
): Rechnung {
  if (!Number.isInteger(rabattCent)) {
    throw new RangeError('rabattCent muss eine ganze Zahl sein.');
  }
  if (rabattCent < 0) {
    throw new RangeError('rabattCent darf nicht negativ sein.');
  }

  const summen = positionen.map(summeVon);
  const summeGesamt = summen.reduce((a, b) => a + b, 0n);
  const rabatt = BigInt(rabattCent);

  if (rabatt > summeGesamt) {
    throw new RangeError('rabattCent darf die Summe aller Positionen nicht übersteigen.');
  }

  // Rabattverteilung: erst abgerundete Anteile, Rest an größte Reste
  const anteile: bigint[] = summen.map((_) => 0n);
  const reste: bigint[] = summen.map((_) => 0n);
  let verteilt = 0n;

  if (summeGesamt > 0n) {
    for (let i = 0; i < summen.length; i++) {
      const zehler = rabatt * summen[i];
      const anteil = zehler / summeGesamt; // abrunden
      anteile[i] = anteil;
      reste[i] = zehler - anteil * summeGesamt;
      verteilt += anteil;
    }
  }

  const restCent = Number(rabatt - verteilt);
  if (restCent > 0) {
    const reihenfolge = anteile
      .map((_, index) => index)
      .sort((a, b) => {
        if (reste[a] !== reste[b]) return reste[a] > reste[b] ? -1 : 1;
        return a - b; // Gleichstand: frühere Position zuerst
      });
    for (let k = 0; k < restCent && k < reihenfolge.length; k++) {
      anteile[reihenfolge[k]] += 1n;
    }
  }

  // Steuerzeilen pro Steuersatz
  const steuerGruppen = new Map<number, bigint>();
  let nettoGesamt = 0n;

  const positionenErgebnis: Rechnungsposition[] = positionen.map((position, index) => {
    const netto = summen[index] - anteile[index];
    nettoGesamt += netto;
    const groupe = steuerGruppen.get(position.steuersatz) ?? 0n;
    steuerGruppen.set(position.steuersatz, groupe + netto);

    return {
      name: position.name,
      summeCent: Number(summen[index]),
      rabattCent: Number(anteile[index]),
    };
  });

  const steuern: Steuerzeile[] = [...steuerGruppen.keys()]
    .sort((a, b) => a - b)
    .map((satz) => {
      const netto = steuerGruppen.get(satz)!;
      return {
        satz,
        nettoCent: Number(netto),
        steuerCent: Number(rundeHalbAuf(netto * BigInt(satz), 100n)),
      };
    });

  const steuernGesamt = steuern.reduce(
    (summe, zeile) => summe + BigInt(zeile.steuerCent),
    0n
  );

  return {
    positionen: positionenErgebnis,
    steuern,
    nettoCent: Number(nettoGesamt),
    bruttoCent: Number(nettoGesamt + steuernGesamt),
  };
}
```