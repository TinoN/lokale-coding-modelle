```ts
/**
 * Kompakter CSV-Parser ohne externe Abhängigkeiten.
 *
 * Regeln:
 * - Die erste Zeile mit mindestens einem Zeichen ist die Kopfzeile; ihre
 *   Spaltennamen werden getrimmt, die Werte der Datenzeilen nicht.
 * - Das Trennzeichen ist das Zeichen aus `;`, `,` und TAB, das in der
 *   Kopfzeile außerhalb von Anführungszeichen am häufigsten vorkommt. Bei
 *   Gleichstand entscheidet die Reihenfolge `;`, `,`, TAB.
 * - Felder, die mit `"` beginnen, dürfen Trennzeichen und Zeilenumbrüche
 *   enthalten; `""` steht darin für ein `"`. Zeilenumbrüche bleiben unverändert.
 *   Nicht mit `"` beginnende Felder behandeln `"` als normales Zeichen.
 * - Zeilenenden sind \n, \r\n und \r; Zeilen ganz ohne Zeichen werden
 *   übersprungen. Ein BOM am Dateianfang wird entfernt.
 * - Doppelte Spaltennamen erhalten den Anhang `_2`, `_3`, ...
 * - Fehlende Felder am Zeilenende werden zu "", zu viele Felder sowie nicht
 *   geschlossene Anführungszeichen werfen einen Error mit "Zeile N".
 */

type Delimiter = ";" | "," | "\t";

const DELIMITER_CANDIDATES: readonly Delimiter[] = [";", ",", "\t"];

const QUOTE = '"';
const LINE_FEED = "\n";
const CARRIAGE_RETURN = "\r";

interface RawField {
  /** Feldinhalt, so wie er gelesen wurde (ohne die umgebenden Anführungszeichen). */
  value: string;
  /** Index des Zeichens, an dem das Feld endet. */
  end: number;
  /** Wodurch das Feld beendet wurde. */
  kind: "eof" | "break" | "delim";
  /** true, wenn die führenden Anführungszeichen nie geschlossen wurden. */
  unclosed: boolean;
}

interface RawRecord {
  /** Rohwerte der Zeile, unverändert (nicht getrimmt). */
  fields: string[];
  /** Zeilennummer (ab 1), in der der Datensatz beginnt. */
  line: number;
  /** true, wenn die Zeile überhaupt keine Zeichen enthielt. */
  empty: boolean;
}

function isLineBreakAt(text: string, index: number): boolean {
  const char = text[index];
  return char === LINE_FEED || char === CARRIAGE_RETURN;
}

/** Länge des Zeilenumbruchs an `index`: 1 für \n und \r, 2 für \r\n. */
function lineBreakLengthAt(text: string, index: number): number {
  return text[index] === CARRIAGE_RETURN && text[index + 1] === LINE_FEED ? 2 : 1;
}

/**
 * Anzahl der Zeilenumbrüche im Bereich [from, to). Der Bereich muss den
 * Zeilenumbruchschluss inklusive enthalten, damit \r\n korrekt als EIN
 * Umbruch gezählt wird (das \n eines \r\n-Paares wird übersprungen).
 */
function countLineBreaks(text: string, from: number, to: number): number {
  let breaks = 0;
  for (let index = from; index < to; index++) {
    const char = text[index];
    if (char === LINE_FEED) {
      if (text[index - 1] !== CARRIAGE_RETURN) breaks++;
    } else if (char === CARRIAGE_RETURN) {
      breaks++;
    }
  }
  return breaks;
}

/** Erste Zeile mit mindestens einem Zeichen, sonst null. */
function findHeaderLine(text: string): string | null {
  const length = text.length;
  let start = 0;
  while (start < length) {
    let end = start;
    while (end < length && !isLineBreakAt(text, end)) end++;
    if (end > start) return text.slice(start, end);
    start = end + lineBreakLengthAt(text, end);
  }
  return null;
}

/** Häufigstes Trennzeichen der Kopfzeile außerhalb von Anführungszeichen. */
function detectDelimiter(headerLine: string): Delimiter {
  const counts: Record<string, number> = { ";": 0, ",": 0, "\t": 0 };
  let inQuotes = false;
  for (let index = 0; index < headerLine.length; index++) {
    const char = headerLine[index];
    if (char === QUOTE) {
      if (inQuotes && headerLine[index + 1] === QUOTE) {
        index++; // "" innerhalb eines geschlossenen Feldes
        continue;
      }
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && counts[char] !== undefined) counts[char] += 1;
  }
  let best: Delimiter = DELIMITER_CANDIDATES[0];
  let bestCount = -1;
  for (const candidate of DELIMITER_CANDIDATES) {
    const count = counts[candidate];
    if (count > bestCount) {
      bestCount = count;
      best = candidate;
    }
  }
  return best;
}

/** Liest das eine Feld, das bei `start` beginnt. */
function readField(text: string, start: number, delimiter: Delimiter): RawField {
  const length = text.length;

  // Feld ohne führenden Anführungszeichen: " ist hier ein normales Zeichen.
  if (text[start] !== QUOTE) {
    let index = start;
    while (index < length) {
      const char = text[index];
      if (char === delimiter) {
        return { value: text.slice(start, index), end: index, kind: "delim", unclosed: false };
      }
      if (char === LINE_FEED || char === CARRIAGE_RETURN) {
        return { value: text.slice(start, index), end: index, kind: "break", unclosed: false };
      }
      index++;
    }
    return { value: text.slice(start, length), end: length, kind: "eof", unclosed: false };
  }

  // Quoted field: Trennzeichen und Zeilenumbrüche erlaubt, "" == ".
  let index = start + 1;
  let value = "";
  let chunkStart = index;
  let closed = false;
  while (index < length) {
    const char = text[index];
    if (char !== QUOTE) {
      index++;
      continue;
    }
    if (text[index + 1] === QUOTE) {
      value += text.slice(chunkStart, index) + QUOTE;
      index += 2;
      chunkStart = index;
      continue;
    }
    value += text.slice(chunkStart, index);
    closed = true;
    index += 1;
    break;
  }
  if (!closed) {
    return {
      value: value + text.slice(chunkStart, length),
      end: length,
      kind: "eof",
      unclosed: true,
    };
  }

  // Toleranz für Zeichen hinter dem schließenden Anführungszeichen.
  chunkStart = index;
  while (index < length) {
    const char = text[index];
    if (char === delimiter) {
      return { value: value + text.slice(chunkStart, index), end: index, kind: "delim", unclosed: false };
    }
    if (char === LINE_FEED || char === CARRIAGE_RETURN) {
      return { value: value + text.slice(chunkStart, index), end: index, kind: "break", unclosed: false };
    }
    index++;
  }
  return { value: value + text.slice(chunkStart, length), end: length, kind: "eof", unclosed: false };
}

/** Erzeugt alle Rohdatensätze des Textes, Zeile für Zeile (lazy). */
function* readRecords(text: string, delimiter: Delimiter): Generator<RawRecord, void, undefined> {
  const length = text.length;
  let position = 0;
  let line = 1;

  while (position < length) {
    const startLine = line;

    // Komplett leere Zeile: überspringen, aber Zeilenzähler weiterführen.
    if (isLineBreakAt(text, position)) {
      position += lineBreakLengthAt(text, position);
      line += 1;
      yield { fields: [], line: startLine, empty: true };
      continue;
    }

    const fields: string[] = [];
    for (;;) {
      const fieldStart = position;
      const field = readField(text, position, delimiter);
      if (field.unclosed) {
        throw new Error(`Zeile ${startLine}: nicht geschlossenes Anführungszeichen`);
      }
      fields.push(field.value);

      if (field.kind === "break") {
        // Den abschließenden Zeilenumbruch mitzählen (\r\n gilt als einer).
        const consumedEnd = field.end + lineBreakLengthAt(text, field.end);
        line += countLineBreaks(text, fieldStart, consumedEnd);
      } else {
        line += countLineBreaks(text, fieldStart, field.end);
      }

      if (field.kind === "delim") {
        position = field.end + 1;
        if (position === length) {
          // Trennzeichen am Dateiende: ein leeres Feld hängt noch an.
          fields.push("");
          break;
        }
        continue;
      }
      position = field.kind === "break" ? field.end + lineBreakLengthAt(text, field.end) : field.end;
      break;
    }

    yield { fields, line: startLine, empty: false };
  }
}

/** Spaltennamen: getrimmt, doppelte Namen mit _2, _3, ... eindeutig gemacht. */
function buildColumnNames(fields: readonly string[]): string[] {
  const seen = new Map<string, number>();
  const names: string[] = [];
  for (const field of fields) {
    const base = field.trim();
    const occurrence = (seen.get(base) ?? 0) + 1;
    seen.set(base, occurrence);
    names.push(occurrence === 1 ? base : `${base}_${occurrence}`);
  }
  return names;
}

/** Setzt eine Eigenschaft immer sauber, auch bei Namen wie __proto__. */
function put(row: Record<string, string>, key: string, value: string): void {
  Object.defineProperty(row, key, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}

/**
 * Parst CSV-Text zu Objekten. Die erste nicht leere Zeile liefert die
 * Spaltennamen; ohne Kopfzeile ist das Ergebnis [].
 */
export function parseCsv(text: string): Record<string, string>[] {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  const headerLine = findHeaderLine(source);
  if (headerLine === null) return [];

  const delimiter = detectDelimiter(headerLine);
  const records = readRecords(source, delimiter);

  let header: RawRecord | undefined;
  for (;;) {
    const step = records.next();
    if (step.done === true) break;
    if (step.value !== undefined && !step.value.empty) {
      header = step.value;
      break;
    }
  }
  if (header === undefined) return [];

  const names = buildColumnNames(header.fields);
  const rows: Record<string, string>[] = [];

  for (;;) {
    const step = records.next();
    if (step.done === true) break;
    const record = step.value;
    if (record === undefined || record.empty) continue;

    if (record.fields.length > names.length) {
      throw new Error(`Zeile ${record.line}: zu viele Felder`);
    }

    const row: Record<string, string> = {};
    for (let column = 0; column < names.length; column++) {
      put(row, names[column], record.fields[column] ?? "");
    }
    rows.push(row);
  }

  return rows;
}
```