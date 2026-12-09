```ts
/**
 * CSV-Parser ohne externe Bibliotheken.
 *
 * Regeln:
 *  - Die erste Zeile, die ueberhaupt Zeichen enthaelt, ist die Kopfzeile.
 *    Spaltennamen werden getrimmt, Werte nie.
 *  - Das Trennzeichen ist das Zeichen aus `;`, `,` und Tabulator, das in der
 *    Kopfzeile ausserhalb von Anfuehrungszeichen am haeufigsten vorkommt.
 *    Bei Gleichstand gilt die Reihenfolge `;`, `,`, Tabulator.
 *  - Beginnt ein Feld mit `"`, darf es Trennzeichen und Zeilenumbrueche
 *    enthalten; `""` steht fuer ein `"`. Zeilenumbrueche im Feld bleiben
 *    unveraendert. Steht `"` nicht am Feldanfang, ist es ein normales Zeichen.
 *  - Zeilenenden sind `\n`, `\r\n` und `\r`; Zeilen ganz ohne Zeichen werden
 *    uebersprungen. Ein BOM am Anfang wird entfernt.
 *  - Doppelte Spaltennamen erhallen Anhange: `name`, `name_2`, `name_3`.
 *  - Fehlende Felder am Zeilenende werden zu `''`.
 *  - Zu viele Felder oder ein nicht geschlossenes Anfuehrungszeichen werfen
 *    einen Error mit `Zeile N` (N = Zeile im Text, ab 1 zaehlt).
 */

/** Byte Order Mark am Dateianfang. */
const BOM = 0xfeff;

/** Umschliessendes Anfuehrungszeichen. */
const QUOTE = '"';

const LF = '\n';
const CR = '\r';

/** Trennzeichen-Kandidaten; bei Gleichstand gilt genau diese Reihenfolge. */
const DELIMITER_CANDIDATES: string[] = [';', ',', '\t'];

/** Gruende, warum ein einzelnes Feld endet. */
const END_EOF = 0;
const END_DELIMITER = 1;
const END_LINE = 2;
const END_UNCLOSED_QUOTE = 3;

type FieldEnd = 0 | 1 | 2 | 3;

interface Field {
  /** Roher Feldwert, niemals getrimmt. */
  value: string;
  /** Index direkt hinter dem Feld. */
  next: number;
  end: FieldEnd;
}

interface RawRow {
  /** Startposition des Datensatzes im Text (nur fuer Fehlermeldungen noetig). */
  start: number;
  fields: string[];
}

export function parseCsv(text: string): Record<string, string>[] {
  const source: string = removeBom(text);
  const headerStart: number = findFirstContentLine(source);

  // Ohne Kopfzeile gibt es nichts zu liefern.
  if (headerStart < 0) {
    return [];
  }

  const headerLine: string = source.slice(headerStart, findLineEnd(source, headerStart));
  const delimiter: string = detectDelimiter(headerLine);

  const rows: RawRow[] = readRows(source, headerStart, delimiter);
  const columns: string[] = uniqueNames(rows[0].fields.map((name: string): string => name.trim()));

  const records: Record<string, string>[] = [];
  for (let index = 1; index < rows.length; index += 1) {
    const row: RawRow = rows[index];

    if (row.fields.length > columns.length) {
      throw new Error(
        `Zeile ${lineNumberAt(source, row.start)}: zu viele Felder ` +
          `(${row.fields.length}, die Kopfzeile hat ${columns.length})`,
      );
    }

    const record: Record<string, string> = {};
    let column = 0;
    for (const name of columns) {
      record[name] = row.fields[column] ?? '';
      column += 1;
    }
    records.push(record);
  }

  return records;
}

/** Liest ab `start` alle Datensaeetze (Kopfzeile + Daten) mit dem Trennzeichen. */
function readRows(text: string, start: number, delimiter: string): RawRow[] {
  const rows: RawRow[] = [];
  let position: number = start;

  while (true) {
    position = skipBlankLines(text, position);
    if (position >= text.length) {
      break;
    }

    const rowStart: number = position;
    const fields: string[] = [];
    let end: FieldEnd = END_EOF;

    while (true) {
      const field: Field = readField(text, position, delimiter);
      if (field.end === END_UNCLOSED_QUOTE) {
        throw new Error(
          `Zeile ${lineNumberAt(text, rowStart)}: nicht geschlossenes ` +
            `Anfuehrungszeichen in Feld ${fields.length + 1}`,
        );
      }
      fields.push(field.value);
      position = field.next;
      end = field.end;
      if (end !== END_DELIMITER) {
        break;
      }
    }

    rows.push({ start: rowStart, fields });
    if (end === END_EOF) {
      break;
    }
  }

  return rows;
}

/** Liest genau ein Feld ab `start`; `""` inquoted Feldern ist ein `"`. */
function readField(text: string, start: number, delimiter: string): Field {
  const length: number = text.length;

  if (text[start] === QUOTE) {
    let position: number = start + 1;
    let segmentStart: number = position;
    const chunks: string[] = [];
    let closed: boolean = false;
    let contentEnd: number = position;

    while (position < length) {
      if (text[position] === QUOTE) {
        if (text[position + 1] === QUOTE) {
          // Escape: ein echtes Anfuehrungszeichen, weiter im Feld.
          chunks.push(text.slice(segmentStart, position));
          position += 2;
          segmentStart = position;
          continue;
        }
        // Schliessendes Anfuehrungszeichen: dieser Index selbst gehoert nicht
        // zum Wert, darf aber nicht mitgerutscht werden.
        closed = true;
        contentEnd = position;
        break;
      }
      position += 1;
    }

    if (!closed) {
      return { value: '', next: length, end: END_UNCLOSED_QUOTE };
    }

    chunks.push(text.slice(segmentStart, contentEnd));

    // Was nach dem schliessenden Quote steht, bis Trennzeichen/Zeilenende,
    // gehoert weiterhin zum Feld (zeilenweite Zeilenumbrueche inklusive).
    const valueEnd: number = findFieldValueEnd(text, contentEnd + 1, delimiter);
    chunks.push(text.slice(contentEnd + 1, valueEnd));

    return closeField(text, valueEnd, delimiter, chunks.join(''));
  }

  const valueEnd: number = findFieldValueEnd(text, start, delimiter);
  return closeField(text, valueEnd, delimiter, text.slice(start, valueEnd));
}

/** Position des naechsten Trennzeichens oder Zeilenendens ab `from`. */
function findFieldValueEnd(text: string, from: number, delimiter: string): number {
  const length: number = text.length;
  for (let position = from; position < length; position += 1) {
    const char: string = text[position];
    if (char === delimiter || char === LF || char === CR) {
      return position;
    }
  }
  return length;
}

/** Aus Feldposition + Wert wird ein Field mit Ende-Marker. */
function closeField(text: string, end: number, delimiter: string, value: string): Field {
  if (end >= text.length) {
    return { value, next: end, end: END_EOF };
  }
  if (text[end] === delimiter) {
    return { value, next: end + 1, end: END_DELIMITER };
  }
  return { value, next: end + lineBreakLength(text, end), end: END_LINE };
}

/** Trennzeichen der Kopfzeile: haeufigstes Vorkommen ausserhalb von Quotes. */
function detectDelimiter(headerLine: string): string {
  const counts: Map<string, number> = new Map();
  let inQuotes: boolean = false;
  let position: number = 0;

  while (position < headerLine.length) {
    const char: string = headerLine[position];

    if (char === QUOTE) {
      if (inQuotes && headerLine[position + 1] === QUOTE) {
        position += 2;
        continue;
      }
      inQuotes = !inQuotes;
      position += 1;
      continue;
    }

    if (!inQuotes && isDelimiterCandidate(char)) {
      counts.set(char, (counts.get(char) ?? 0) + 1);
    }
    position += 1;
  }

  let best: string = DELIMITER_CANDIDATES[0] ?? ',';
  let bestCount: number = -1;
  for (const candidate of DELIMITER_CANDIDATES) {
    const count: number = counts.get(candidate) ?? 0;
    if (count > bestCount) {
      bestCount = count;
      best = candidate;
    }
  }
  return best;
}

function isDelimiterCandidate(char: string): boolean {
  return char === ';' || char === ',' || char === '\t';
}

/** Spaltennamen: `name`, `name_2`, `name_3`, ... (kollisionsfrei). */
function uniqueNames(names: string[]): string[] {
  const used: Set<string> = new Set();
  const result: string[] = [];

  for (const name of names) {
    let candidate: string = name;
    let suffix: number = 1;
    while (used.has(candidate)) {
      suffix += 1;
      candidate = `${name}_${suffix}`;
    }
    used.add(candidate);
    result.push(candidate);
  }

  return result;
}

/** Entfernt ein fuehrendes BOM. */
function removeBom(text: string): string {
  return text.charCodeAt(0) === BOM ? text.slice(1) : text;
}

/** Startposition der ersten Zeile mit mindestens einem Zeichen, sonst -1. */
function findFirstContentLine(text: string): number {
  const position: number = skipBlankLines(text, 0);
  return position < text.length ? position : -1;
}

/** Uberspringt Zeilenumbrueche, die keine Zeichen enthalten. */
function skipBlankLines(text: string, position: number): number {
  let index: number = position;
  while (index < text.length && isLineBreak(text[index])) {
    index += lineBreakLength(text, index);
  }
  return index;
}

/** Index des Zeilenendens einer Zeile ab `start`, sonst text.length. */
function findLineEnd(text: string, start: number): number {
  for (let index = start; index < text.length; index += 1) {
    const char: string = text[index];
    if (char === LF || char === CR) {
      return index;
    }
  }
  return text.length;
}

function isLineBreak(char: string): boolean {
  return char === LF || char === CR;
}

/** Laenge eines Zeilenendens: `\r\n` = 2, sonst 1. */
function lineBreakLength(text: string, index: number): number {
  return text[index] === CR && text[index + 1] === LF ? 2 : 1;
}

/** 1-basierte Zeilennummer von `position`, leere Zeilen mitgezaehlt. */
function lineNumberAt(text: string, position: number): number {
  let line: number = 1;
  let index: number = 0;
  const limit: number = position < text.length ? position : text.length;

  while (index < limit) {
    const char: string = text[index];
    if (char === LF) {
      line += 1;
    } else if (char === CR) {
      line += 1;
      if (text[index + 1] === LF) {
        index += 1;
      }
    }
    index += 1;
  }

  return line;
}
```