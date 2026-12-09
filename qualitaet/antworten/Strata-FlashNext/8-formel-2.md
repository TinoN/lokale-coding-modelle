```typescript
export class FormelFehler extends Error {
  position: number;
  constructor(message: string, position: number) {
    super(message);
    this.position = position;
  }
}

type Token =
  | { art: 'zahl'; wert: string; pos: number }
  | { art: 'ident'; wert: string; pos: number }
  | { art: 'op'; wert: string; pos: number }
  | { art: 'lp'; pos: number }
  | { art: 'rp'; pos: number }
  | { art: 'semi'; pos: number };

type Knoten =
  | { art: 'zahl'; wert: number }
  | { art: 'var'; name: string; pos: number }
  | { art: 'bin'; op: string; links: Knoten; rechts: Knoten; pos: number }
  | { art: 'unaer'; operand: Knoten; pos: number }
  | { art: 'aufruf'; name: string; args: Knoten[]; pos: number; rpPos: number };

function lexieren(formel: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < formel.length) {
    if (/\s/.test(formel[i])) { i++; continue; }
    if (/[0-9]/.test(formel[i]) || (formel[i] === '.' && i + 1 < formel.length && /[0-9]/.test(formel[i + 1]))) {
      const start = i;
      while (i < formel.length && /[0-9]/.test(formel[i])) i++;
      if (i < formel.length && (formel[i] === '.' || formel[i] === ',') && i + 1 < formel.length && /[0-9]/.test(formel[i + 1])) {
        i++;
        while (i < formel.length && /[0-9]/.test(formel[i])) i++;
      }
      tokens.push({ art: 'zahl', wert: formel.slice(start, i), pos: start });
      continue;
    }
    if (/[a-zA-ZäöüÄÖÜß_]/.test(formel[i])) {
      const start = i;
      i++;
      while (i < formel.length && /[a-zA-ZäöüÄÖÜß_0-9]/.test(formel[i])) i++;
      tokens.push({ art: 'ident', wert: formel.slice(start, i), pos: start });
      continue;
    }
    if (i + 1 < formel.length) {
      const zwei = formel.slice(i, i + 2);
      if (zwei === '<=' || zwei === '>=' || zwei === '<>') {
        tokens.push({ art: 'op', wert: zwei, pos: i });
        i += 2;
        continue;
      }
    }
    if ('+-*/^=<>'.includes(formel[i])) {
      tokens.push({ art: 'op', wert: formel[i], pos: i });
      i++;
      continue;
    }
    if (formel[i] === '(') { tokens.push({ art: 'lp', pos: i }); i++; continue; }
    if (formel[i] === ')') { tokens.push({ art: 'rp', pos: i }); i++; continue; }
    if (formel[i] === ';') { tokens.push({ art: 'semi', pos: i }); i++; continue; }
    throw new FormelFehler('Unerwartetes Zeichen: ' + formel[i], i);
  }
  return tokens;
}

function parsen(tokens: Token[], laenge: number): Knoten {
  let pos = 0;
  function kuck(): Token | undefined { return pos < tokens.length ? tokens[pos] : undefined; }
  function nimm(): Token {
    const t = kuck();
    if (!t) throw new FormelFehler('Unerwartetes Ende', laenge);
    pos++;
    return t;
  }

  function Ausdruck(): Knoten { return Vergleich(); }

  function Vergleich(): Knoten {
    let links = Additiv();
    while (kuck() && kuck()!.art === 'op') {
      const v = (kuck() as { art: 'op'; wert: string }).wert;
      if (v === '<' || v === '<=' || v === '>' || v === '>=' || v === '=' || v === '<>') {
        const op = nimm();
        const rechts = Additiv();
        links = { art: 'bin', op: (op as { wert: string }).wert, links, rechts, pos: op.pos };
      } else break;
    }
    return links;
  }

  function Additiv(): Knoten {
    let links = Multiplikativ();
    while (kuck() && kuck()!.art === 'op') {
      const v = (kuck() as { art: 'op'; wert: string }).wert;
      if (v === '+' || v === '-') {
        const op = nimm();
        const rechts = Multiplikativ();
        links = { art: 'bin', op: (op as { wert: string }).wert, links, rechts, pos: op.pos };
      } else break;
    }
    return links;
  }

  function Multiplikativ(): Knoten {
    let links = Unary();
    while (kuck() && kuck()!.art === 'op') {
      const v = (kuck() as { art: 'op'; wert: string }).wert;
      if (v === '*' || v === '/') {
        const op = nimm();
        const rechts = Unary();
        links = { art: 'bin', op: (op as { wert: string }).wert, links, rechts, pos: op.pos };
      } else break;
    }
    return links;
  }

  function Unary(): Knoten {
    if (kuck() && kuck()!.art === 'op' && (kuck() as { wert: string }).wert === '-') {
      const op = nimm();
      const operand = Unary();
      return { art: 'unaer', operand, pos: op.pos };
    }
    return Potenz();
  }

  function Potenz(): Knoten {
    const basis = Atom();
    if (kuck() && kuck()!.art === 'op' && (kuck() as { wert: string }).wert === '^') {
      const op = nimm();
      const exponent = Unary();
      return { art: 'bin', op: '^', links: basis, rechts: exponent, pos: op.pos };
    }
    return basis;
  }

  function Atom(): Knoten {
    const t = kuck();
    if (!t) throw new FormelFehler('Unerwartetes Ende', laenge);
    if (t.art === 'zahl') {
      pos++;
      return { art: 'zahl', wert: parseFloat(t.wert.replace(',', '.')) };
    }
    if (t.art === 'ident') {
      pos++;
      if (kuck() && kuck()!.art === 'lp') {
        return Funktionsaufruf(t.wert, t.pos);
      }
      return { art: 'var', name: t.wert, pos: t.pos };
    }
    if (t.art === 'lp') {
      pos++;
      const ausdruck = Ausdruck();
      erwarte('rp');
      return ausdruck;
    }
    throw new FormelFehler('Unerwartetes Zeichen: ' + (t as { wert?: string }).wert, t.pos);
  }

  function Funktionsaufruf(name: string, namePos: number): Knoten {
    pos++; // '(' verbrauchen
    const args: Knoten[] = [];
    if (kuck() && kuck()!.art !== 'rp') {
      args.push(Ausdruck());
      while (kuck() && kuck()!.art === 'semi') {
        pos++;
        args.push(Ausdruck());
      }
    }
    const rpToken = nimm();
    if (rpToken.art !== 'rp') throw new FormelFehler('Unerwartetes Zeichen: ' + (rpToken as { wert?: string }).wert, rpToken.pos);
    return { art: 'aufruf', name, args, pos: namePos, rpPos: rpToken.pos };
  }

  function erwarte(art: string): Token {
    const t = kuck();
    if (!t) throw new FormelFehler('Unerwartetes Ende', laenge);
    if (t.art !== art) throw new FormelFehler('Unerwartetes Zeichen: ' + (t as { wert?: string }).wert, t.pos);
    pos++;
    return t;
  }

  const ergebnis = Ausdruck();
  if (pos < tokens.length) {
    throw new FormelFehler('Unerwartetes Zeichen: ' + (tokens[pos] as { wert?: string }).wert, tokens[pos].pos);
  }
  return ergebnis;
}

function kaufmaennisch(x: number, stellen: number): number {
  const faktor = Math.pow(10, stellen);
  const verschoben = x * faktor;
  let gerundet: number;
  if (verschoben >= 0) {
    gerundet = Math.round(verschoben);
  } else {
    gerundet = -Math.round(-verschoben);
  }
  return gerundet / faktor;
}

function auswerten(knoten: Knoten, variablen: Record<string, number>): number {
  switch (knoten.art) {
    case 'zahl':
      return knoten.wert;

    case 'var': {
      if (Object.prototype.hasOwnProperty.call(variablen, knoten.name)) return variablen[knoten.name];
      throw new FormelFehler('Unbekannte Variable: ' + knoten.name, knoten.pos);
    }

    case 'unaer':
      return -auswerten(knoten.operand, variablen);

    case 'bin': {
      const l = auswerten(knoten.links, variablen);
      const r = auswerten(knoten.rechts, variablen);
      switch (knoten.op) {
        case '+': return l + r;
        case '-': return l - r;
        case '*': return l * r;
        case '/':
          if (r === 0) throw new FormelFehler('Division durch 0', knoten.pos);
          return l / r;
        case '^': return Math.pow(l, r);
        case '<': return l < r ? 1 : 0;
        case '<=': return l <= r ? 1 : 0;
        case '>': return l > r ? 1 : 0;
        case '>=': return l >= r ? 1 : 0;
        case '=': return l === r ? 1 : 0;
        case '<>': return l !== r ? 1 : 0;
        default: throw new FormelFehler('Unbekannter Operator', knoten.pos);
      }
    }

    case 'aufruf': {
      const name = knoten.name.toLowerCase();

      if (name === 'min') {
        if (knoten.args.length < 1) throw new FormelFehler('min benötigt mindestens ein Argument', knoten.rpPos);
        let erg = Infinity;
        for (const a of knoten.args) erg = Math.min(erg, auswerten(a, variablen));
        return erg;
      }

      if (name === 'max') {
        if (knoten.args.length < 1) throw new FormelFehler('max benötigt mindestens ein Argument', knoten.rpPos);
        let erg = -Infinity;
        for (const a of knoten.args) erg = Math.max(erg, auswerten(a, variablen));
        return erg;
      }

      if (name === 'runde') {
        if (knoten.args.length < 1 || knoten.args.length > 2) {
          throw new FormelFehler('runde erwartet 1 oder 2 Argumente', knoten.rpPos);
        }
        const x = auswerten(knoten.args[0], variablen);
        const stellen = knoten.args.length === 2 ? Math.round(auswerten(knoten.args[1], variablen)) : 0;
        return kaufmaennisch(x, stellen);
      }

      if (name === 'wenn') {
        if (knoten.args.length !== 3) throw new FormelFehler('wenn erwartet 3 Argumente', knoten.rpPos);
        const bedingung = auswerten(knoten.args[0], variablen);
        if (bedingung !== 0) {
          return auswerten(knoten.args[1], variablen);
        } else {
          return auswerten(knoten.args[2], variablen);
        }
      }

      throw new FormelFehler('Unbekannte Funktion: ' + knoten.name, knoten.pos);
    }
  }
}

export function berechne(formel: string, variablen?: Record<string, number>): number {
  const tokens = lexieren(formel);
  const ast = parsen(tokens, formel.length);
  return auswerten(ast, variablen ?? Object.create(null));
}
```