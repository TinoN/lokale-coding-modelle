```ts
export function parseCsv(text: string): Record<string, string>[] {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

  const DELIMS = [';', ',', '\t'];

  // skip empty lines before header
  let pos = 0;
  let lineNum = 1;
  while (pos < text.length) {
    if (text[pos] === '\n') { pos++; lineNum++; continue; }
    if (text[pos] === '\r') {
      pos++;
      if (pos < text.length && text[pos] === '\n') pos++;
      lineNum++;
      continue;
    }
    break;
  }
  if (pos >= text.length) return [];

  // find end of header record (first EOL outside quotes)
  let i = pos;
  let inQ = false;
  let headerEnd = -1;
  while (i < text.length) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') i += 2;
        else { inQ = false; i++; }
      } else {
        if (ch === '\r') {
          i++; lineNum++;
          if (i < text.length && text[i] === '\n') i++;
        } else if (ch === '\n') { lineNum++; i++; }
        else i++;
      }
    } else {
      if (ch === '"') { inQ = true; i++; }
      else if (ch === '\n') { headerEnd = i; i++; break; }
      else if (ch === '\r') {
        headerEnd = i; i++;
        if (i < text.length && text[i] === '\n') i++;
        break;
      } else i++;
    }
  }
  if (headerEnd === -1) headerEnd = text.length;

  // account for the header line itself
  if (headerEnd < text.length) lineNum++;

  const headerText = text.slice(pos, headerEnd);
  if (headerText.length === 0) return [];

  // determine delimiter by counting outside quotes in header
  const counts = [0, 0, 0];
  inQ = false;
  for (let j = 0; j < headerText.length; j++) {
    if (inQ) {
      if (headerText[j] === '"') {
        if (j + 1 < headerText.length && headerText[j + 1] === '"') j++;
        else inQ = false;
      }
    } else {
      if (headerText[j] === '"') inQ = true;
      else {
        if (headerText[j] === ';') counts[0]++;
        else if (headerText[j] === ',') counts[1]++;
        else if (headerText[j] === '\t') counts[2]++;
      }
    }
  }
  let di = 0;
  if (counts[1] > counts[di]) di = 1;
  if (counts[2] > counts[di]) di = 2;
  const delim = DELIMS[di];

  // split header into fields
  const rawHeader = splitFields(headerText, delim);
  const trimmed = rawHeader.map(f => f.trim());

  // deduplicate column names
  const seen = new Map<string, number>();
  const colNames: string[] = [];
  for (const name of trimmed) {
    if (seen.has(name)) {
      const n = (seen.get(name) ?? 1) + 1;
      seen.set(name, n);
      colNames.push(name + '_' + n);
    } else {
      seen.set(name, 1);
      colNames.push(name);
    }
  }

  // parse data records
  const results: Record<string, string>[] = [];

  while (i < text.length) {
    // skip empty lines
    if (text[i] === '\n') { i++; lineNum++; continue; }
    if (text[i] === '\r') {
      i++;
      if (i < text.length && text[i] === '\n') i++;
      lineNum++;
      continue;
    }

    const startLine = lineNum;
    const fields = parseRecord(text, i, delim, lineNum);

    if (fields.unclosed) {
      throw new Error(`Zeile ${startLine}`);
    }

    const rec = fields.fields;
    if (rec.length > colNames.length) {
      throw new Error(`Zeile ${startLine}`);
    }

    const obj: Record<string, string> = {};
    for (let c = 0; c < colNames.length; c++) {
      obj[colNames[c]] = c < rec.length ? rec[c] : '';
    }
    results.push(obj);

    i = fields.next;
    lineNum = fields.lineAfter;
  }

  return results;
}

function splitFields(text: string, delim: string): string[] {
  const result: string[] = [];
  let field = '';
  let state = 0; // 0=start,1=quoted,2=after_quote,3=unquoted
  let j = 0;

  while (j < text.length) {
    const ch = text[j];
    if (state === 0) {
      if (ch === '"') { state = 1; j++; }
      else { state = 3; }
    } else if (state === 1) {
      if (ch === '"') {
        if (j + 1 < text.length && text[j + 1] === '"') { field += '"'; j += 2; }
        else { state = 2; j++; }
      } else { field += ch; j++; }
    } else if (state === 2) {
      if (ch === delim) { result.push(field); field = ''; state = 0; j++; }
      else { field += ch; state = 3; j++; }
    } else {
      if (ch === delim) { result.push(field); field = ''; state = 0; j++; }
      else { field += ch; j++; }
    }
  }
  result.push(field);
  return result;
}

function parseRecord(
  text: string,
  start: number,
  delim: string,
  lineStart: number
): { fields: string[]; next: number; lineAfter: number; unclosed: boolean } {
  const fields: string[] = [];
  let field = '';
  let state = 0; // 0=start,1=quoted,2=after_quote,3=unquoted
  let i = start;
  let lineNum = lineStart;
  let ended = false;

  while (i < text.length) {
    const ch = text[i];
    if (state === 0) {
      if (ch === '"') { state = 1; i++; }
      else { state = 3; }
    } else if (state === 1) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') { field += '"'; i += 2; }
        else { state = 2; i++; }
      } else if (ch === '\r') {
        field += '\r'; i++; lineNum++;
        if (i < text.length && text[i] === '\n') { field += '\n'; i++; }
      } else if (ch === '\n') {
        field += '\n'; i++; lineNum++;
      } else { field += ch; i++; }
    } else if (state === 2) {
      if (ch === delim) {
        fields.push(field); field = ''; state = 0; i++;
      } else if (ch === '\n') {
        fields.push(field); field = '';
        i++; lineNum++; ended = true; break;
      } else if (ch === '\r') {
        fields.push(field); field = '';
        i++; lineNum++;
        if (i < text.length && text[i] === '\n') i++;
        ended = true; break;
      } else { field += ch; state = 3; i++; }
    } else {
      if (ch === delim) {
        fields.push(field); field = ''; state = 0; i++;
      } else if (ch === '\n') {
        fields.push(field); field = '';
        i++; lineNum++; ended = true; break;
      } else if (ch === '\r') {
        fields.push(field); field = '';
        i++; lineNum++;
        if (i < text.length && text[i] === '\n') i++;
        ended = true; break;
      } else { field += ch; i++; }
    }
  }

  if (!ended) {
    if (state === 1) return { fields, next: i, lineAfter: lineNum, unclosed: true };
    fields.push(field);
  }

  return { fields, next: i, lineAfter: lineNum, unclosed: false };
}
```