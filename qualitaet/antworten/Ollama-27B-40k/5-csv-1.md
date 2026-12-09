```typescript
export function parseCsv(text: string): Record<string, string>[] {
  // BOM entfernen
  if (text.length > 0 && text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
  }

  const len = text.length;
  let pos = 0;
  let line = 1;

  function skipLineEnding(): void {
    if (text[pos] === "\r" && text[pos + 1] === "\n") {
      pos += 2;
    } else {
      pos++;
    }
    line++;
  }

  function skipEmptyLines(): void {
    while (pos < len && (text[pos] === "\r" || text[pos] === "\n")) {
      skipLineEnding();
    }
  }

  // Erste nicht leere Zeile = Kopfzeile
  skipEmptyLines();
  if (pos >= len) return [];

  // --- Pass 1: Trennzeichen-Kandidaten in der Kopfzeile zählen ---
  const headerStart = pos;
  const headerStartLine = line;
  let semi = 0;
  let comma = 0;
  let tab = 0;
  let inQ = false;

  while (pos < len) {
    const ch = text[pos];
    if (inQ) {
      if (ch === '"') {
        if (text[pos + 1] === '"') {
          pos += 2;
        } else {
          inQ = false;
          pos++;
        }
      } else if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && text[pos + 1] === "\n") pos += 2;
        else pos++;
        line++;
      } else {
        pos++;
      }
    } else {
      if (ch === '"') {
        inQ = true;
        pos++;
      } else if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && text[pos + 1] === "\n") pos += 2;
        else pos++;
        line++;
        break;
      } else if (ch === ";") {
        semi++;
        pos++;
      } else if (ch === ",") {
        comma++;
        pos++;
      } else if (ch === "\t") {
        tab++;
        pos++;
      } else {
        pos++;
      }
    }
  }

  if (inQ) {
    throw new Error(`Zeile ${headerStartLine}: Anführungszeichen nicht geschlossen`);
  }

  // Trennzeichen bestimmen (Gleichstand: ; > , > Tab)
  let del: string;
  if (semi >= comma && semi >= tab) {
    del = ";";
  } else if (comma >= tab) {
    del = ",";
  } else {
    del = "\t";
  }

  // --- Pass 2: Kopfzeile mit bekanntem Trennzeichen parsen ---
  pos = headerStart;
  line = headerStartLine;
  const headers = parseFields(del, headerStartLine);

  // Doppelt vorkommende Spaltennamen umbenennen
  const columns: string[] = [];
  const counts = new Map<string, number>();
  for (const raw of headers) {
    const name = raw.trim();
    const c = counts.get(name);
    if (c === undefined) {
      counts.set(name, 1);
      columns.push(name);
    } else {
      const next = c + 1;
      counts.set(name, next);
      columns.push(`${name}_${next}`);
    }
  }

  const nCols = columns.length;
  const result: Record<string, string>[] = [];

  // --- Datenzeilen parsen ---
  while (true) {
    skipEmptyLines();
    if (pos >= len) break;

    const startLine = line;
    const fields = parseFields(del, startLine);

    if (fields.length > nCols) {
      throw new Error(`Zeile ${startLine}: Zu viele Felder`);
    }

    const row: Record<string, string> = {};
    for (let i = 0; i < nCols; i++) {
      row[columns[i]] = i < fields.length ? fields[i] : "";
    }
    result.push(row);
  }

  return result;

  // --- Felder einer Zeile parsen ---
  function parseFields(delimiter: string, startLine: number): string[] {
    const fields: string[] = [];
    let field = "";
    let q = false;

    while (pos < len) {
      const ch = text[pos];

      if (q) {
        // Innerhalb eines Quotes
        if (ch === '"') {
          if (text[pos + 1] === '"') {
            field += '"';
            pos += 2;
          } else {
            q = false;
            pos++;
          }
        } else if (ch === "\r" || ch === "\n") {
          if (ch === "\r" && text[pos + 1] === "\n") {
            field += "\r\n";
            pos += 2;
          } else {
            field += ch;
            pos++;
          }
          line++;
        } else {
          field += ch;
          pos++;
        }
      } else {
        // Außerhalb eines Quotes
        if (ch === '"') {
          if (field === "") {
            q = true;
            pos++;
          } else {
            field += ch;
            pos++;
          }
        } else if (ch === "\r" || ch === "\n") {
          if (ch === "\r" && text[pos + 1] === "\n") pos += 2;
          else pos++;
          line++;
          fields.push(field);
          return fields;
        } else if (ch === delimiter) {
          fields.push(field);
          field = "";
          pos++;
        } else {
          field += ch;
          pos++;
        }
      }
    }

    // EOF erreicht
    if (q) {
      throw new Error(`Zeile ${startLine}: Anführungszeichen nicht geschlossen`);
    }
    fields.push(field);
    return fields;
  }
}
```