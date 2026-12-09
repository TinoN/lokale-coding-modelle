```ts
/**
 * Auswerter für eine kleine Formelsprache – ohne eval, ohne Function, ohne Bibliothek.
 *
 * Die Formel wird zeichenweise mit rekursivem Abstieg geparst und direkt ausgewertet.
 *
 * Grammatik (Vorrang von niedrig nach hoch):
 *
 *   vergleich   := additiv ( ('<'|'<='|'>'|'>='|'='|'<>') additiv )
 *   additiv     := produkt  ( ('+'|'-') produkt )
 *   produkt     := vorzeichen ( ('*'|'/') vorzeichen )
 *   vorzeichen  := '-' vorzeichen | potenz          (Voronzeichen, rechtsassoziativ)
 *   potenz      := primaer ('^' vorzeichen)         (rechtsassoziativ)
 *   primaer     := zahl | name | '(' vergleich ')'
 *
 * Namen: min, max (>=1 Argument), runde(x; stellen), wenn(bedingung; dann; sonst).
 * Argumente werden mit ';' getrennt, Leerzeichen sind ueberall erlaubt.
 */

/** Fehler beim Auswerten einer Formel; `position` ist der Index im Formeltext (ab 0). */
export class FormelFehler extends Error {
  position: number;

  constructor(meldung: string, position: number) {
    super(`${meldung} (Position ${position})`);
    this.name = 'FormelFehler';
    this.position = position;
  }
}

/** Ein Teiltext der Formel, zum Beispiel ein einzelnes Funktionsargument. */
type Bereich = { von: number; bis: number };

const LEERZEICHEN = /\s/;
const NAMENSANFANG = /[\p{L}_]/u;
const NAMENZEICHEN = /[\p{L}\p{Nd}_]/u;
const NUR_DEZIMALZIFFERN = /^[0-9.]+$/;
const FUNKTIONEN: ReadonlySet<string> = new Set(['min', 'max', 'runde', 'wenn']);
/** Laengere Operatoren zuerst, damit '<>' vor '<' gesucht wird. */
const VERGLEICHSOPERATOREN: readonly string[] = ['<>', '<=', '>=', '<', '>', '='];

function istZiffer(zeichen: string | undefined): boolean {
  if (zeichen === undefined || zeichen === '') return false;
  return zeichen >= '0' && zeichen <= '9';
}

function istNamenanfang(zeichen: string): boolean {
  return NAMENSANFANG.test(zeichen);
}

function istNamenzeichen(zeichen: string): boolean {
  return NAMENZEICHEN.test(zeichen);
}

function istLeerzeichen(zeichen: string): boolean {
  return LEERZEICHEN.test(zeichen);
}

/** Erhoemt eine Ziffernfolge als Zeichenkette um eins (ohne Float-Umwege). */
function incrementiere(ziffern: string): string {
  const zeichen = ziffern.split('');
  for (let index = zeichen.length - 1; index >= 0; index--) {
    if (zeichen[index] !== '9') {
      zeichen[index] = String.fromCharCode(zeichen.charCodeAt(index) + 1);
      return zeichen.join('');
    }
    zeichen[index] = '0';
  }
  return '1' + zeichen.join('');
}

/** Rundet einen positive Wert so, dass .5 immer aufgerundet wird. */
function halbAuf(wert: number): number {
  const abgerundet = Math.floor(wert);
  const rest = wert - abgerundet;
  if (rest >= 0.5 - 1e-9) return abgerundet + 1;
  return abgerundet;
}

function mitVorzeichen(wert: number, negativ: boolean): number {
  const ergebnis = negativ ? -wert : wert;
  return ergebnis === 0 ? 0 : ergebnis;
}

/**
 * Kaufmaennisches Runden: .5 wird vom Nullpunkt weg gerundet (2.5 -> 3, -2.5 -> -3).
 * Gerundet wird auf der Dezimaldarstellung des Wertes, damit runde(2.675; 2) = 2.68 ergibt.
 */
function kaufmaennisch(wert: number, stellen: number): number {
  if (!Number.isFinite(wert)) return wert;

  const stellenZahl = Math.trunc(stellen);
  if (Number.isNaN(stellenZahl)) return NaN;
  if (wert === 0) return 0;

  const negativ = wert < 0;
  const absolut = Math.abs(wert);

  if (stellenZahl < 0) {
    const faktor = Math.pow(10, -stellenZahl);
    return mitVorzeichen(halbAuf(absolut / faktor) * faktor, negativ);
  }

  const darstellung = absolut.toString();
  if (!NUR_DEZIMALZIFFERN.test(darstellung)) {
    // exponentielle Notation, z. B. 1.23e-7
    const faktor = Math.pow(10, stellenZahl);
    return mitVorzeichen(halbAuf(absolut * faktor) / faktor, negativ);
  }

  const punkt = darstellung.indexOf('.');
  const vorkomma = punkt < 0 ? darstellung : darstellung.slice(0, punkt);
  const nachkomma = punkt < 0 ? '' : darstellung.slice(punkt + 1);

  if (nachkomma.length <= stellenZahl) return mitVorzeichen(absolut, negativ);

  const aufwerten = nachkomma.charCodeAt(stellenZahl) >= '5'.charCodeAt(0);
  let ziffern = vorkomma + nachkomma.slice(0, stellenZahl);
  if (aufwerten) ziffern = incrementiere(ziffern);

  let ergebnisText: string;
  if (stellenZahl === 0) {
    ergebnisText = ziffern;
  } else {
    const grenze = ziffern.length - stellenZahl;
    ergebnisText = `${ziffern.slice(0, grenze)}.${ziffern.slice(grenze)}`;
  }
  return mitVorzeichen(Number(ergebnisText), negativ);
}

function vergleichswert(operator: string, links: number, rechts: number): number {
  switch (operator) {
    case '<':
      return links < rechts ? 1 : 0;
    case '<=':
      return links <= rechts ? 1 : 0;
    case '>':
      return links > rechts ? 1 : 0;
    case '>=':
      return links >= rechts ? 1 : 0;
    case '=':
      return links === rechts ? 1 : 0;
    default:
      return links !== rechts ? 1 : 0;
  }
}

class Auswerker {
  private readonly text: string;
  private readonly variablen: Record<string, number>;
  private readonly laenge: number;
  private pos: number;

  constructor(text: string, variablen: Record<string, number>, pos: number = 0) {
    this.text = text;
    this.variablen = variablen;
    this.laenge = text.length;
    this.pos = pos;
  }

  /** Wert der gesamten Formel (bzw. des Abschnitts ab `pos`). */
  gesamtwert(): number {
    const wert = this.vergleich();
    this.unbeachtet();
    if (this.pos !== this.laenge) this.zeichenErwarten();
    return wert;
  }

  // ---------------------------------------------------------------- Tokens

  private unbeachtet(): void {
    while (this.pos < this.laenge && istLeerzeichen(this.text[this.pos])) this.pos++;
  }

  private endePruefen(): void {
    if (this.pos >= this.laenge) throw new FormelFehler('Unerwartetes Ende', this.laenge);
  }

  private zeichenErwarten(): never {
    this.endePruefen();
    throw new FormelFehler(`Unerwartetes Zeichen '${this.text[this.pos]}'`, this.pos);
  }

  // -------------------------------------------------------------- Auswertung

  private vergleich(): number {
    let links = this.additiv();
    for (;;) {
      this.unbeachtet();
      const operator = this.leseVergleichsoperator();
      if (operator === null) return links;
      const rechts = this.additiv();
      links = vergleichswert(operator, links, rechts);
    }
  }

  private leseVergleichsoperator(): string | null {
    for (const operator of VERGLEICHSOPERATOREN) {
      if (this.text.startsWith(operator, this.pos)) return operator;
    }
    return null;
  }

  private additiv(): number {
    let links = this.produkt();
    for (;;) {
      this.unbeachtet();
      const zeichen = this.text[this.pos];
      if (zeichen !== '+' && zeichen !== '-') return links;
      this.pos++;
      const rechts = this.produkt();
      links = zeichen === '+' ? links + rechts : links - rechts;
    }
  }

  private produkt(): number {
    let links = this.vorzeichen();
    for (;;) {
      this.unbeachtet();
      const zeichen = this.text[this.pos];
      if (zeichen !== '*' && zeichen !== '/') return links;
      const positionDesStrichs = this.pos;
      this.pos++;
      const rechts = this.vorzeichen();
      if (zeichen === '/') {
        if (rechts === 0) throw new FormelFehler('Division durch 0', positionDesStrichs);
        links = links / rechts;
      } else {
        links = links * rechts;
      }
    }
  }

  private vorzeichen(): number {
    this.unbeachtet();
    if (this.text[this.pos] === '-') {
      this.pos++;
      return -this.vorzeichen();
    }
    return this.potenz();
  }

  private potenz(): number {
    const basis = this.primaer();
    this.unbeachtet();
    if (this.text[this.pos] !== '^') return basis;
    this.pos++;
    const exponent = this.vorzeichen(); // rechtsassoziativ, Vorzeichen erlaubt
    return Math.pow(basis, exponent);
  }

  private primaer(): number {
    this.unbeachtet();
    this.endePruefen();

    const zeichen = this.text[this.pos];
    if (istZiffer(zeichen) || this.folgtDezimalziffer(zeichen)) return this.zahl();
    if (istNamenanfang(zeichen)) return this.name();

    if (zeichen === '(') {
      this.pos++;
      const wert = this.vergleich();
      this.unbeachtet();
      if (this.text[this.pos] !== ')') this.zeichenErwarten();
      this.pos++;
      return wert;
    }

    this.zeichenErwarten();
  }

  private folgtDezimalziffer(zeichen: string | undefined): boolean {
    return (zeichen === ',' || zeichen === '.') && istZiffer(this.text[this.pos + 1]);
  }

  private zahl(): number {
    let text = '';
    while (istZiffer(this.text[this.pos])) {
      text += this.text[this.pos];
      this.pos++;
    }
    if (this.folgtDezimalziffer(this.text[this.pos])) {
      text += '.';
      this.pos++;
      while (istZiffer(this.text[this.pos])) {
        text += this.text[this.pos];
        this.pos++;
      }
    }
    text += this.lesExponenten();
    return Number(text);
  }

  /** Optionale Exponentenschreibweise wie 1,5E-3 – nur wenn sie eindeutig ist. */
  private lesExponenten(): string {
    const zeichen = this.text[this.pos];
    if (zeichen !== 'e' && zeichen !== 'E') return '';

    const merker = this.pos;
    this.pos++;
    let vorzeichen = '';
    if (this.text[this.pos] === '+' || this.text[this.pos] === '-') {
      vorzeichen = this.text[this.pos];
      this.pos++;
    }
    if (!istZiffer(this.text[this.pos])) {
      this.pos = merker;
      return '';
    }
    let exponent = '';
    while (istZiffer(this.text[this.pos])) {
      exponent += this.text[this.pos];
      this.pos++;
    }
    return `e${vorzeichen}${exponent}`;
  }

  private name(): number {
    const anfang = this.pos;
    while (istNamenzeichen(this.text[this.pos])) {
      this.pos++;
    }
    const name = this.text.slice(anfang, this.pos);

    this.unbeachtet();
    if (this.text[this.pos] === '(') return this.funktion(name, anfang);

    if (!Object.prototype.hasOwnProperty.call(this.variablen, name)) {
      throw new FormelFehler(`Unbekannte Variable '${name}'`, anfang);
    }
    return this.variablen[name];
  }

  private funktion(name: string, anfang: number): number {
    this.pos++; // offnernde Klammer
    const { bereiche, schluss } = this.leseArgumente();
    if (!FUNKTIONEN.has(name)) {
      throw new FormelFehler(`Unbekannte Funktion '${name}'`, anfang);
    }

    switch (name) {
      case 'min':
      case 'max': {
        if (bereiche.length === 0) {
          throw new FormelFehler(`${name} benoetigt mindestens ein Argument`, schluss);
        }
        const argumente = this.werteVon(bereiche);
        return name === 'min' ? Math.min(...argumente) : Math.max(...argumente);
      }
      case 'runde': {
        if (bereiche.length === 0) {
          throw new FormelFehler('runde benoetigt mindestens ein Argument', schluss);
        }
        if (bereiche.length > 2) {
          throw new FormelFehler('Unerwartetes Zeichen', bereiche[2].von);
        }
        const werte = this.werteVon(bereiche);
        return kaufmaennisch(werte[0], werte.length > 1 ? werte[1] : 0);
      }
      default: {
        // 'wenn': nur den gewaehlten Zweig auswerten
        this.unbeachtet();
        if (this.text[schluss] !== ')') this.zeichenErwarten();
        const bedingung = this.wertVon(bereiche[0]);
        if (bereiche.length === 1 || bereiche.length > 3) {
          throw new FormelFehler(
            bereiche.length === 1 ? 'wenn benoetigt drei Argumente' : 'Unerwartetes Zeichen',
            bereiche.length === 1 ? schluss : bereiche[3].von,
          );
        }
        return bedingung !== 0 ? this.wertVon(bereiche[1]) : this.wertVon(bereiche[2]);
      }
    }
  }

  /** Sucht die schliessende Klammer und schneidet die Argumentbereiche heraus. */
  private leseArgumente(): { bereiche: Bereich[]; schluss: number } {
    const bereiche: Bereich[] = [];
    let tiefe = 0;
    let start = this.pos;

    for (;;) {
      if (this.pos >= this.laenge) throw new FormelFehler('Unerwartetes Ende', this.laenge);
      const zeichen = this.text[this.pos];

      if (zeichen === '(') {
        tiefe++;
      } else if (zeichen === ')') {
        if (tiefe === 0) break;
        tiefe--;
      } else if (zeichen === ';' && tiefe === 0) {
        bereiche.push({ von: start, bis: this.pos });
        start = this.pos + 1;
      }
      this.pos++;
    }

    const schluss = this.pos;
    this.pos++; // schliessende Klammer

    if (bereiche.length > 0 || this.text.slice(start, schluss).trim() !== '') {
      bereiche.push({ von: start, bis: schluss });
    }
    return { bereiche, schluss };
  }

  private werteVon(bereiche: readonly Bereich[]): number[] {
    return bereiche.map((bereich) => this.wertVon(bereich));
  }

  /** Wertet einen Teiltext eigenstaendig aus und achtet auf Ueberbleibsel. */
  private wertVon(bereich: Bereich): number {
    const teilauswerker = new Auswerker(this.text, this.variablen, bereich.von);
    const wert = teilauswerker.vergleich();
    teilauswerker.unbeachtet();
    if (teilauswerker.pos !== bereich.bis) {
      throw new FormelFehler(
        `Unerwartetes Zeichen '${this.text[teilauswerker.pos]}'`,
        teilauswerker.pos,
      );
    }
    return wert;
  }
}

/**
 * Wertet `formel` aus und liefert einen Zahlenwert.
 * Vergleichsoperatoren ergeben 1 oder 0, Namen werden aus `variablen` ersetzt.
 */
export function berechne(formel: string, variablen?: Record<string, number>): number {
  return new Auswerker(formel, variablen ?? {}).gesamtwert();
}
```