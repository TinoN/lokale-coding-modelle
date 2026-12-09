#!/usr/bin/env python3
"""Gespraech mit Folgefragen: Wie lange dauert es bis zum ersten Token, wenn der Anfang schon im Cache liegt?
Aufruf: cache-test.py URL MODELL ENGINE AUSGABE.jsonl"""
import json, sys, time, urllib.request
url, modell, engine, ziel = sys.argv[1:5]
lang, kurz = open("prompt-lang.txt").read(), open("prompt-kurz.txt").read()
runden = [("1. Anfrage, 21.000 Tokens neu", f"Kennung cache-{int(time.time())}\n" + lang),
          ("kurze Folgefrage", "Welche Tabelle gehoert zu process_item_100? Antworte in einem Satz."),
          ("Folgefrage mit 2.300 Tokens neuem Text", "Hier ist eine weitere Datei:\n" + kurz)]
verlauf = []
for name, text in runden:
    verlauf.append({"role": "user", "content": text})
    req = urllib.request.Request(url + "/v1/messages", json.dumps({"model": modell, "max_tokens": 1500, "stream": True, "messages": verlauf}).encode(),
                                 {"Content-Type": "application/json", "x-api-key": "lokal", "anthropic-version": "2023-06-01"})
    t0, erst, bloecke, u = time.monotonic(), None, {}, {}
    with urllib.request.urlopen(req, timeout=3600) as r:
        for z in r:
            if not z.startswith(b"data:"):
                continue
            ev = json.loads(z[5:])
            if ev["type"] == "error":
                sys.exit(str(ev))
            u.update({k: v for k, v in (ev.get("usage") or (ev.get("message") or {}).get("usage") or {}).items() if v is not None})
            if ev["type"] == "content_block_start":
                bloecke[ev["index"]] = dict(ev["content_block"])
            if ev["type"] == "content_block_delta":
                d = ev["delta"]
                for k in ("text", "thinking", "signature"):
                    if d.get(k):
                        bloecke[ev["index"]][k] = bloecke[ev["index"]].get(k, "") + d[k]
                        if k != "signature":
                            erst = erst or time.monotonic()
    verlauf.append({"role": "assistant", "content": [bloecke[i] for i in sorted(bloecke)]})     # wie Claude Code: samt Denk-Bloecken
    e = {"engine": engine, "runde": name, "ttft_s": round(erst - t0, 1), "gesamt_s": round(time.monotonic() - t0, 1), "usage": u}
    print(json.dumps(e, ensure_ascii=False), flush=True)
    open(ziel, "a").write(json.dumps(e, ensure_ascii=False) + "\n")
