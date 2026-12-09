#!/usr/bin/env python3
"""Misst einen Server ueber /v1/messages (Streaming) und schreibt die Ergebnistabelle.

  messen.py lauf  --url URL --modell NAME --engine NAME --prompt DATEI --label TEXT --aus DATEI.jsonl [--max-tokens 600]
  messen.py tabelle --ein DATEI.jsonl --strata-info DATEI --paket TEXT --ziel ergebnisse.md

Einlesen = Eingabe-Tokens / Zeit bis zum ersten Token.
Schreiben = (Ausgabe-Tokens - 1) / Zeit vom ersten bis zum letzten Token (Denk-Tokens zaehlen mit).
Jeder Lauf beginnt mit einer eigenen Kennung, damit kein Prompt-Cache das Einlesen beschoenigt.
"""
import argparse, json, re, subprocess, sys, threading, time, urllib.request
from datetime import date


def sh(*cmd):
    return subprocess.run(cmd, capture_output=True, text=True).stdout


def swap_mb():
    m = re.search(r"used = ([\d.]+)M", sh("sysctl", "-n", "vm.swapusage"))
    return float(m.group(1)) if m else 0.0


def swapouts():
    m = re.search(r"Swapouts:\s+(\d+)", sh("vm_stat"))
    return int(m.group(1)) if m else 0


def frei_prozent():
    m = re.search(r"free percentage: (\d+)%", sh("memory_pressure", "-Q"))
    return int(m.group(1)) if m else None


class Speicher(threading.Thread):
    """Beobachtet waehrend des Laufs den freien Speicher und den Swap."""
    def __init__(self):
        super().__init__(daemon=True)
        self.ende = threading.Event()
        self.min_frei, self.max_swap, self.swapouts0 = 100, swap_mb(), swapouts()

    def run(self):
        while not self.ende.wait(2):
            f = frei_prozent()
            self.min_frei = min(self.min_frei, f if f is not None else 100)
            self.max_swap = max(self.max_swap, swap_mb())

    def fertig(self):
        self.ende.set()
        self.join()
        f = frei_prozent()
        return {"frei_min_prozent": min(self.min_frei, f if f is not None else 100),
                "swap_max_mb": round(max(self.max_swap, swap_mb())),
                "swapouts": swapouts() - self.swapouts0}


def lauf(a):
    text = f"Kennung {a.label}\n" + open(a.prompt, encoding="utf-8").read()
    body = {"model": a.modell, "max_tokens": a.max_tokens, "stream": True,
            "messages": [{"role": "user", "content": text}]}
    req = urllib.request.Request(a.url.rstrip("/") + "/v1/messages", json.dumps(body).encode(),
                                 {"Content-Type": "application/json", "x-api-key": "lokal", "anthropic-version": "2023-06-01"})
    sp = Speicher()
    sp.start()
    t0 = time.monotonic()
    erst = letzt = None
    ein = aus = cache = 0
    stopp = None
    with urllib.request.urlopen(req, timeout=a.timeout) as r:
        for roh in r:
            if not roh.startswith(b"data:"):
                continue
            try:
                ev = json.loads(roh[5:])
            except ValueError:
                continue
            typ = ev.get("type")
            if typ == "error":
                sys.exit(f"Server meldet Fehler: {ev}")
            if typ == "content_block_delta":
                d = ev.get("delta", {})
                if d.get("text") or d.get("thinking"):
                    letzt = time.monotonic()
                    erst = erst or letzt
            u = ev.get("usage") or (ev.get("message") or {}).get("usage") or {}
            if u.get("input_tokens"):            # Strata bucht neu gelesene Tokens als cache_creation
                ein = u["input_tokens"] + (u.get("cache_creation_input_tokens") or 0)
            aus = u.get("output_tokens") or aus
            cache = u.get("cache_read_input_tokens") or cache
            if typ == "message_delta":
                stopp = ev.get("delta", {}).get("stop_reason")
    if erst is None or not aus:
        sys.exit("Keine Antwort-Tokens erhalten")
    gesamt_ein = ein + cache                 # Anthropic-Zaehlweise: input_tokens ohne Cache-Treffer
    ttft, dauer = erst - t0, letzt - erst
    e = {"engine": a.engine, "label": a.label, "prompt": a.prompt.rsplit("/", 1)[-1], "ein": gesamt_ein, "cache": cache,
         "aus": aus, "ttft_s": round(ttft, 2), "lesen_tps": round(ein / ttft, 1),
         "schreiben_tps": round((aus - 1) / dauer, 1) if dauer > 0 else None, "stopp": stopp, **sp.fertig()}
    with open(a.aus, "a", encoding="utf-8") as f:
        f.write(json.dumps(e, ensure_ascii=False) + "\n")
    print(json.dumps(e, ensure_ascii=False))


def de(x, n=1):
    return "-" if x is None else f"{x:.{n}f}".replace(".", ",")


def tabelle(a):
    z = [json.loads(l) for l in open(a.ein, encoding="utf-8") if l.strip()]
    info = open(a.strata_info, encoding="utf-8").read() if a.strata_info else ""
    out = [f"\n## Strata gegen Ollama ({date.today().isoformat()})\n", f"Strata-Paket: {a.paket}.\n",
           "Ollama-Modell: qwen3.8:27b.\n",
           "Gemessen mit `messen.py` über `/v1/messages`, gleiche Prompts für beide, höchstens 600 Tokens Ausgabe.\n",
           "| Engine | Lauf | Eingabe (Tokens) | Erster Token (s) | Einlesen (Tokens/s) | Schreiben (Tokens/s) | Ausgabe (Tokens) | Speicher frei, Minimum | Swap max. (MB) | Neue Swapouts (Seiten) |",
           "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    for e in z:
        out.append(f"| {e['engine']} | {e['label']} | {e['ein']} | {de(e['ttft_s'], 2)} | {de(e['lesen_tps'])} | {de(e['schreiben_tps'])} | "
                   f"{e['aus']} | {e['frei_min_prozent']} % | {e['swap_max_mb']} | {e['swapouts']} |")
    if any(e["cache"] for e in z):
        out.append("\nMindestens ein Lauf hatte Cache-Treffer beim Einlesen; die Einlesegeschwindigkeit zählt nur die neu gelesenen Tokens.")
    if info.strip():
        out += ["\nMeldungen von Strata zu Arena und Speicher:\n", "```", info.strip(), "```"]
    with open(a.ziel, "a", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")


p = argparse.ArgumentParser()
s = p.add_subparsers(dest="befehl", required=True)
l = s.add_parser("lauf")
for n in ("url", "modell", "engine", "prompt", "label", "aus"):
    l.add_argument("--" + n, required=True)
l.add_argument("--max-tokens", type=int, default=600)
l.add_argument("--timeout", type=int, default=3600)
t = s.add_parser("tabelle")
for n in ("ein", "paket", "ziel"):
    t.add_argument("--" + n, required=True)
t.add_argument("--strata-info")
a = p.parse_args()
lauf(a) if a.befehl == "lauf" else tabelle(a)
