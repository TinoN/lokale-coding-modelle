```ts
/**
 * Formelauswerter für eine kleine Formelsprache.
 *
 * Es werden weder eval noch Function noch externe Bibliotheken benutzt: die Formel
 * wird zeichenweise mit rekursivem Abstieg geparst und direkt ausgewertet.
 *
 * Grammatik, Vorrang von niedrig nach hoch:
 *
 *   vergleich  := additiv ( ('<'|'<='|'>'|'>='|'='|'<>') additiv )
 *   additiv    := produkt  ( ('+'|'-') produkt )
 *   produkt    := vorzeichen ( ('*'|'/') vorzeichen )
 *   vorzeichen := '-' vorzeichen | potenz            (Voronzeichen, rechtsassoziativ)
 *   potenz     := primaer ('^' vorzeichen)           (rechtsassoziativ)
 *   primaer    := zahl | name | '(' vergleich ')'
 *
 * Zahlen: '1,5' und '1.5'.  Leerzeichen sind zwischen allen Bestandteilen erlaubt.
 * Funktionen: min, max (mindestens ein Argument), runde(x; stellen), wenn(b; d; s).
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

/** Ein Teiltext der Formel, z. B. ein einzelnes Funktionsargument. */
type Bereich = { von: number; bis: number };

const LEERZEICHEN = /\s/;
const NAMENSANFANG = /[\p{L}_]/u;
const NAMENZEICHEN = /[\p{L}\p{Nd}_]/u;
const FUNKTIONEN: ReadonlySet<string> = new Set(['min', 'max', 'runde', 'wenn']);
const VERGLEICHSOPERATOREN: readonly string[] = ['<>', '<=', '>=', '<', '>', '='];

function istZiffer(zeichen: string): boolean {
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

/** Erhöht eine (beliebig lange) Ziffernfolge um eins; als Zeichenkette, damit nichts lostcht. */
function erhoehe(ziffern: string): string {
  const zeichen = ziffern.split('');
  for (let index = zeichen.length - 1; index >= 0; index--) {
    if (zeichen[index] !== '9') {
      zeichen[index] = String(Number(zeichen[index]) + 1);
      return zeichen.join('');
    }
    zeichen[index] = '0';
  }
  return '1' + zeichen.join('');
}

/**
 * Rundet kaufmännisch, das heißt .5 wird immer vom Nullpunkt weg gerundet
 * (runde(2.5) = 3, runde(-2.5) = -3).  Gerundet wird auf der Dezimaldarstellung
 * des Wertes, damit z. B. runde(2.675; 2) = 2.68 ergibt.
 */
function kaufmaennisch(wert: number, stellen: number): number {
  if (!Number.isFinite(wert)) return wert;

  const nachkommastellen = Math.trunc(stellen);
  if (Number.isNaN(nachkommastellen)) return NaN;
  if (wert === 0) return 0;

  const negativ = wert < 0;
  const [mantisse, exponentText] = Math.abs(wert).toExponential().split('e');