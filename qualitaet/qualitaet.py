#!/usr/bin/env python3
"""Programmiertest: qualitaet.py URL MODELL ENGINE   (oder: qualitaet.py selbsttest)
Je Aufgabe ein Versuch und, falls Tests scheitern, eine Korrektur mit den Fehlermeldungen."""
import json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request
HIER = os.path.dirname(os.path.abspath(__file__))
TESTS = {"1-termine": 10, "2-zeitzonen": 10, "3-cache-bugfix": 12, "4-wiederholen": 12, "5-csv": 12, "6-sql": 7, "7-rechnung": 11, "8-formel": 12}
ZUSATZ = """

Antworte mit genau einem Codeblock, der die vollständige TypeScript-Datei enthält. Die Datei läuft direkt in Node 26 ohne Übersetzung, deshalb nur entfernbare Typ-Syntax: kein `enum`, kein `namespace`, keine Parameter-Eigenschaften im Konstruktor."""
EXTRA = json.loads(os.environ.get("EXTRA", "{}"))     # z. B. {"output_config": {"effort": "low"}}
NUR = os.environ.get("NUR")                          # nur diese Aufgabe
SANDBOX = '(version 1)(allow default)(deny network*)(deny file-write*)(allow file-write* (literal "/dev/null"))'


def bewerte(aufgabe, code):
    with tempfile.TemporaryDirectory() as tmp:
        tmp = os.path.realpath(tmp)
        os.mkdir(f"{tmp}/a")
        shutil.copy(f"{HIER}/helfer.ts", tmp)
        shutil.copy(f"{HIER}/{aufgabe}/test.ts", f"{tmp}/a/")
        open(f"{tmp}/a/loesung.ts", "w").write(code)
        try:
            r = subprocess.run(["sandbox-exec", "-p", SANDBOX, "node", "--no-warnings", "a/test.ts"], cwd=tmp, capture_output=True, text=True, timeout=90)
            aus, err = r.stdout, r.stderr
        except subprocess.TimeoutExpired as e:
            aus, err = (e.stdout or b"").decode(), "Zeitueberschreitung: das Programm haengt"
    ok = len(re.findall(r"^OK ", aus, re.M))
    fehler = "\n".join(re.findall(r"^FAIL .*", aus, re.M))
    if ok + fehler.count("FAIL ") < TESTS[aufgabe]:
        fehler += "\n" + err.replace(tmp, "")[:1200]
    return ok, fehler.strip()[:3000]


def frage(url, modell, verlauf):
    req = urllib.request.Request(url + "/v1/messages", json.dumps({"model": modell, "max_tokens": int(os.environ.get("MAXTOK", "16000")), "stream": True, "messages": verlauf, **EXTRA}).encode(),
                                 {"Content-Type": "application/json", "x-api-key": "lokal", "anthropic-version": "2023-06-01"})
    t0, text, denken, aus, stopp = time.monotonic(), "", "", 0, None
    with urllib.request.urlopen(req, timeout=3600) as r:
        for z in r:
            if not z.startswith(b"data:"):
                continue
            ev = json.loads(z[5:])
            if ev["type"] == "error":
                raise RuntimeError(ev)
            if ev["type"] == "content_block_delta":
                text += ev["delta"].get("text") or ""
                denken += ev["delta"].get("thinking") or ""
            if ev["type"] == "message_delta":
                aus = (ev.get("usage") or {}).get("output_tokens") or aus
                stopp = ev["delta"].get("stop_reason") or stopp
    return text, denken, aus, stopp, time.monotonic() - t0


def code_aus(text):
    b = re.findall(r"```[a-zA-Z]*\n(.*?)```", text, re.S)
    return max(b, key=len) if b else ""


if sys.argv[1] == "selbsttest":
    for a, n in TESTS.items():
        ok, f = bewerte(a, open(f"{HIER}/{a}/referenz.ts").read())
        print(a, f"{ok}/{n}", f)
    print(bewerte("1-termine", "export const x = ;"), bewerte("6-sql", "import fs from 'node:fs'; fs.writeFileSync('x','y'); export const sql=''")[1][:200])
    sys.exit()

url, modell, engine = sys.argv[1:4]
ordner = f"{HIER}/antworten/{engine}"
os.makedirs(ordner, exist_ok=True)
for a, n in TESTS.items():
    if NUR and a != NUR:
        continue
    verlauf = [{"role": "user", "content": open(f"{HIER}/{a}/aufgabe.md").read() + ZUSATZ}]
    for runde in (1, 2):
        text, denken, aus, stopp, s = frage(url, modell, verlauf)
        ok, fehler = bewerte(a, code_aus(text)) if code_aus(text) else (0, "Die Antwort enthielt keinen vollständigen Codeblock.")
        open(f"{ordner}/{a}-{runde}.md", "w").write(text)
        open(f"{ordner}/{a}-{runde}-denken.txt", "w").write(denken)
        e = {"engine": engine, "aufgabe": a, "runde": runde, "ok": ok, "von": n, "tokens": aus, "sekunden": round(s), "stopp": stopp, "fehler": fehler}
        open(f"{HIER}/ergebnis.jsonl", "a").write(json.dumps(e, ensure_ascii=False) + "\n")
        print(json.dumps({**e, "fehler": fehler[:300]}, ensure_ascii=False), flush=True)
        if ok == n or not text.strip():
            break
        verlauf += [{"role": "assistant", "content": text}, {"role": "user", "content": f"{ok} von {n} Tests sind bestanden. Fehler:\n\n{fehler}\n\nKorrigiere den Code und gib die vollständige Datei erneut in einem Codeblock zurück."}]
