```typescript
export class FormelFehler extends Error {
  position: number;
  constructor(message: string, position: number) {
    super(message);
    this.name = "FormelFehler";
    this.position = position;
  }
}

interface Token {
  type: string;
  value: string;
  pos: number;
}

type AstNode =
  | { type: "number"; value: number }
  | { type: "variable"; name: string; pos: number }
  | { type: "binary"; op: string; left: AstNode; right: AstNode; pos: number }
  | { type: "unary"; operand: AstNode; pos: number }
  | { type: "power"; base: AstNode; exponent: AstNode; pos: number }
  | { type: "call"; name: string; args: AstNode[]; pos: number };

function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

function isLetter(ch: string): boolean {
  return (
    (ch >= "a" && ch <= "z") ||
    (ch >= "A" && ch <= "Z") ||
    ch === "ä" || ch === "ö" || ch === "ü" ||
    ch === "Ä" || ch === "Ö" || ch === "Ü" ||
    ch === "ß"
  );
}

function identStart(ch: string): boolean {
  return isLetter(ch) || ch === "_";
}

function identPart(ch: string): boolean {
  return identStart(ch) || isDigit(ch);
}

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = src.length;

  while (i < n) {
    const c = src[i];

    if (c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\f" || c === "\v") {
      i++;
      continue;
    }

    const pos = i;

    // Number
    if (isDigit(c)) {
      let s = "";
      while (i < n && isDigit(src[i])) {
        s += src[i];
        i++;
      }
      if (i < n && (src[i] === "." || src[i] === ",") && i + 1 < n && isDigit(src[i + 1])) {
        s += src[i];
        i++;
        while (i < n && isDigit(src[i])) {
          s += src[i];
          i++;
        }
      }
      tokens.push({ type: "number", value: s, pos });
      continue;
    }

    // Identifier
    if (identStart(c)) {
      let s = "";
      while (i < n && identPart(src[i])) {
        s += src[i];
        i++;
      }
      tokens.push({ type: "ident", value: s, pos });
      continue;
    }

    // Two-character operators
    if (i + 1 < n) {
      const two = src[i] + src[i + 1];
      if (two === "<=" || two === ">=" || two === "<>") {
        tokens.push({ type: "op", value: two, pos });
        i += 2;
        continue;
      }
    }

    // Single-character operators
    if (
      c === "+" || c === "-" || c === "*" || c === "/" ||
      c === "^" || c === "<" || c === ">" || c === "="
    ) {
      tokens.push({ type: "op", value: c, pos });
      i++;
      continue;
    }

    // Parentheses and semicolon
    if (c === "(") { tokens.push({ type: "lp", value: "(", pos }); i++; continue; }
    if (c === ")") { tokens.push({ type: "rp", value: ")", pos }); i++; continue; }
    if (c === ";") { tokens.push({ type: "semi", value: ";", pos }); i++; continue; }

    throw new FormelFehler(`Unerwartetes Zeichen: '${c}'`, pos);
  }

  return tokens;
}

class Parser {
  private toks: Token[];
  private idx: number;
  private len: number;

  constructor(toks: Token[], len: number) {
    this.toks = toks;
    this.idx = 0;
    this.len = len;
  }

  private peek(): Token | undefined {
    return this.toks[this.idx];
  }

  private next(): Token {
    const t = this.toks[this.idx];
    if (t === undefined) {
      throw new FormelFehler("Unerwartetes Ende", this.len);
    }
    this.idx++;
    return t;
  }

  private isOp(...vals: string[]): boolean {
    const t = this.peek();
    return t !== undefined && t.type === "op" && vals.includes(t.value);
  }

  parse(): AstNode {
    const node = this.comparison();
    if (this.idx < this.toks.length) {
      throw new FormelFehler(
        `Unerwartetes Zeichen: '${this.toks[this.idx].value}'`,
        this.toks[this.idx].pos
      );
    }
    return node;
  }

  private comparison(): AstNode {
    let left = this.addSub();
    while (this.isOp("<", "<=", ">", ">=", "=", "<>")) {
      const op = this.next();
      const right = this.addSub();
      left = { type: "binary", op: op.value, left, right, pos: op.pos };
    }
    return left;
  }

  private addSub(): AstNode {
    let left = this.mulDiv();
    while (this.isOp("+", "-")) {
      const op = this.next();
      const right = this.mulDiv();
      left = { type: "binary", op: op.value, left, right, pos: op.pos };
    }
    return left;
  }

  private mulDiv(): AstNode {
    let left = this.unary();
    while (this.isOp("*", "/")) {
      const op = this.next();
      const right = this.unary();
      left = { type: "binary", op: op.value, left, right, pos: op.pos };
    }
    return left;
  }

  private unary(): AstNode {
    if (this.isOp("-")) {
      const op = this.next();
      return { type: "unary", operand: this.unary(), pos: op.pos };
    }
    return this.power();
  }

  private power(): AstNode {
    const base = this.atom();
    if (this.isOp("^")) {
      const op = this.next();
      const exponent = this.unary();
      return { type: "power", base, exponent, pos: op.pos };
    }
    return base;
  }

  private atom(): AstNode {
    const t = this.peek();
    if (t === undefined) {
      throw new FormelFehler("Unerwartetes Ende", this.len);
    }

    if (t.type === "number") {
      this.next();
      return { type: "number", value: parseFloat(t.value.replace(",", ".")) };
    }

    if (t.type === "lp") {
      this.next();
      const expr = this.comparison();
      this.next();
      return expr;
    }

    if (t.type === "ident") {
      this.next();
      const nt = this.peek();
      if (nt !== undefined && nt.type === "lp") {
        this.next();
        const args: AstNode[] = [];
        const after = this.peek();
        if (after !== undefined && after.type !== "rp") {
          args.push(this.comparison());
          while (this.peek() !== undefined && this.peek()!.type === "semi") {
            this.next();
            args.push(this.comparison());
          }
        }
        this.next();
        return { type: "call", name: t.value, args, pos: t.pos };
      }
      return { type: "variable", name: t.value, pos: t.pos };
    }

    throw new FormelFehler(`Unerwartetes Zeichen: '${t.value}'`, t.pos);
  }
}

function evalNode(node: AstNode, vars: Record<string, number>): number {
  switch (node.type) {
    case "number":
      return node.value;

    case "variable": {
      if (!Object.prototype.hasOwnProperty.call(vars, node.name)) {
        throw new FormelFehler(`Unbekannte Variable: '${node.name}'`, node.pos);
      }
      return vars[node.name];
    }

    case "binary": {
      const l = evalNode(node.left, vars);
      const r = evalNode(node.right, vars);
      switch (node.op) {
        case "+":  return l + r;
        case "-":  return l - r;
        case "*":  return l * r;
        case "/":
          if (r === 0) throw new FormelFehler("Division durch 0", node.pos);
          return l / r;
        case "<":  return l < r  ? 1 : 0;
        case "<=": return l <= r ? 1 : 0;
        case ">":  return l > r  ? 1 : 0;
        case ">=": return l >= r ? 1 : 0;
        case "=":  return l === r ? 1 : 0;
        case "<>": return l !== r ? 1 : 0;
      }
      throw new FormelFehler("Unbekannter Operator", node.pos);
    }

    case "unary":
      return -evalNode(node.operand, vars);

    case "power":
      return Math.pow(evalNode(node.base, vars), evalNode(node.exponent, vars));

    case "call": {
      const name = node.name.toLowerCase();
      switch (name) {
        case "min": {
          if (node.args.length === 0) {
            throw new FormelFehler("min braucht mindestens ein Argument", node.pos);
          }
          let result = evalNode(node.args[0], vars);
          for (let i = 1; i < node.args.length; i++) {
            const v = evalNode(node.args[i], vars);
            if (v < result) result = v;
          }
          return result;
        }

        case "max": {
          if (node.args.length === 0) {
            throw new FormelFehler("max braucht mindestens ein Argument", node.pos);
          }
          let result = evalNode(node.args[0], vars);
          for (let i = 1; i < node.args.length; i++) {
            const v = evalNode(node.args[i], vars);
            if (v > result) result = v;
          }
          return result;
        }

        case "runde": {
          if (node.args.length === 0) {
            throw new FormelFehler("runde braucht mindestens ein Argument", node.pos);
          }
          const x = evalNode(node.args[0], vars);
          const stellen = node.args.length >= 2 ? evalNode(node.args[1], vars) : 0;
          const factor = Math.pow(10, stellen);
          if (x >= 0) {
            return Math.round(x * factor) / factor;
          }
          return -Math.round(-x * factor) / factor;
        }

        case "wenn": {
          if (node.args.length !== 3) {
            throw new FormelFehler("wenn braucht 3 Argumente", node.pos);
          }
          const cond = evalNode(node.args[0], vars);
          if (cond !== 0) {
            return evalNode(node.args[1], vars);
          }
          return evalNode(node.args[2], vars);
        }

        default:
          throw new FormelFehler(`Unbekannte Funktion: '${node.name}'`, node.pos);
      }
    }
  }
}

export function berechne(formel: string, variablen?: Record<string, number>): number {
  const tokens = tokenize(formel);
  const parser = new Parser(tokens, formel.length);
  const ast = parser.parse();
  return evalNode(ast, variablen ?? {});
}
```