# Lokale Coding-Modelle auf einem Mac Studio (M1 Max, 64 GB)

Taugen lokale Sprachmodelle für echte Programmierarbeit?
Wir haben im Dezember 2026 drei Modelle auf einem Mac Studio gemessen, ihre Codequalität mit versteckten Tests geprüft und das beste Modell in einem Coding-Agenten autonom eine App bauen lassen.

## TL;DR

- **Bestes Modell:** `qwen4:35b-a3b` (MoE, etwa 3B aktive Parameter) in Ollama.
  Einlesen etwa 480 Tokens/s, Schreiben etwa 38 Tokens/s, 7 von 8 Programmieraufgaben gelöst.
- **Einzelne, klar beschriebene Aufgaben:** gut. Eine Funktion, ein Bugfix, Tests, ein Umbau mit klarer Vorgabe gelingen meist in wenigen Minuten.
- **Autonom etwas Größeres bauen:** nicht möglich.
  Über Nacht entstand statt eines App-Prototyps nur ein Gerüst; das Modell erkennt nicht selbst, was fehlt.
  Mit einer konkreten Liste der Lücken arbeitete es danach zügig und ehrlich ab.
- **Einordnung:** Lokale Modelle sind etwa da, wo Frontier-Modelle vor einem Jahr waren: Stück für Stück, als Ergänzung.
- **Wichtigste Einstellungen:** Denkstufe `low` (sonst denkt Qwen bis zum Token-Limit), großzügige Timeouts, Kontext nicht zu groß und nicht zu klein, Prompts auf Englisch, kein Multi-Agent-Aufbau drumherum.

## System

- Mac Studio M1 Max, 64 GB, macOS 27.2, ohne Bildschirm, gesteuert per SSH.
- Ollama 0.40.21 (Runner MLX), `OLLAMA_FLASH_ATTENTION=1`, `OLLAMA_KV_CACHE_TYPE=q8_0`.
- Coding-Agenten: Pi 1.8 und Claude Code, beide über Ollama an das lokale Modell angebunden.

## Geschwindigkeit

Gemessen mit [`messung/messen.py`](messung/messen.py) über die Anthropic-kompatible Schnittstelle `/v1/messages` von Ollama.

| Messung | qwen3.8:27b | Qwen3.8-Flash-Next (Strata, 4 Bit) | qwen4:35b-a3b |
| --- | --- | --- | --- |
| Einlesen 2.300 Tokens | 146 tok/s | etwa 118 tok/s | 470-600 tok/s |
| Einlesen 21.000 Tokens | 137 tok/s, 157 s | 145 tok/s | 478 tok/s, 44 s |
| Schreiben | 21-28 tok/s | etwa 11 tok/s | 36-41 tok/s |
| Platz auf der SSD | 18 GB | 254 GB | 35 GB |

Kein Lauf hat ausgelagert.
Strata lädt Experten des MoE-Modells bei Bedarf von der SSD nach; bei 64 GB lagen nur 16 bis 30 % im Speicher, entsprechend langsam war es.

## Codequalität

Acht TypeScript-Aufgaben (Termine, Zeitzonen, Cache-Bugfix, Wiederholungen, CSV-Parser, SQL, Rechnung, Formel-Parser) mit Tests, die das Modell nicht sieht.
Die Tests laufen mit Node in `sandbox-exec`.
Schlagen Tests fehl, bekommt das Modell die Fehlermeldungen und einen Korrekturversuch.
Alles in [`qualitaet/`](qualitaet/), Aufruf siehe unten.

| Aufgabe | qwen3.8:27b | Flash-Next | qwen4:35b-a3b |
| --- | --- | --- | --- |
| 1 Termine | gelöst | gelöst | gelöst, 2 min |
| 2 Zeitzonen | nicht gelöst | gelöst | gelöst, 6 min |
| 3 Cache-Bugfix | gelöst | gelöst | gelöst, 2 min |
| 4 Wiederholen | gelöst | gelöst | gelöst, 1 min |
| 5 CSV | gelöst | nach Korrektur | nach Korrektur, 11 min |
| 6 SQL | gelöst | gelöst | gelöst, 1 min |
| 7 Rechnung | gelöst | gelöst | gelöst, 2 min |
| 8 Formel | nach Korrektur | nach Korrektur | nicht gelöst, 20 min |
| **Sofort gelöst** | 6 von 8 | 6 von 8 | 6 von 8 |
| **Mit Korrektur gelöst** | 7 von 8 | 8 von 8 | 7 von 8 |
| **Gesamtzeit** | 1 h 35 min | 4 h 40 min | 47 min |

Alle Modelle liefen mit Denkstufe `low` und höchstens 40.000 Tokens pro Antwort.
Jede Aufgabe lief nur einmal; kleine Unterschiede sind nicht aussagekräftig.

**Denkstufe:** Mit der Standardstufe verbrauchte Qwen das ganze Token-Limit fürs Denken und lieferte keinen Code.
`medium` war bei den beiden schwersten Aufgaben nicht besser, nur langsamer:

| Aufgabe | `low` | `medium` |
| --- | --- | --- |
| 5 CSV | nach Korrektur 12/12, 11 min | nach Korrektur 11/12, 19 min |
| 8 Formel | kein Code, nach Korrektur 3/12, 20 min | kein Code (Limit erreicht), 16 min |

## Praxistest: autonom eine App bauen

Aufgabe: ein iPhone-Prototyp in SwiftUI nach einer festen Spezifikation von etwa einer Seite, mit Apples Foundation Models auf dem Gerät, Spracherkennung, Krisenerkennung, zwei Sprachen und Tests.
Werkzeuge: Pi mit `qwen4:35b-a3b` und [firstmate](https://github.com/kunchenguid/firstmate) als Supervisor, über Nacht ohne Aufsicht.
Zum Vergleich gibt es eine Fassung derselben App, die ein Frontier-Modell gebaut hat.

### Erster Lauf: über Nacht

- Etwa 25 Minuten echte Arbeit, danach Stillstand bis zum Morgen.
- Ergebnis: 10 Swift-Dateien, etwa 750 Zeilen App-Code, 30 grüne Tests. Die Frontier-Fassung hat etwa 3.000 Zeilen, Oberflächentests und einen Qualitätstest mit Apples Modell.
- Die grünen Tests täuschen: Kernfunktionen fehlten (Rückfragen wurden nur gezählt, nie gestellt; der Text wurde nicht in einzelne Sorgen zerlegt), und der Modelltest bestand, indem er still auf einen einfachen Modus auswich.
- Warum es stehen blieb:
  - Fünf Anfragen brachen nach genau 5 Minuten ab, dem Standard-Timeout von Pi.
  - Das Modell dachte 16 Minuten lang, erreichte das Token-Limit ohne Antwort, und danach weckte es nichts mehr.
  - firstmate startete keine Worker; der Supervisor schrieb den Code selbst und verbrauchte später Antworten mit Verwaltung.
  - Der Verlauf wuchs auf 155.000 Tokens; jede Anfrage ohne Cache brauchte Minuten zum Einlesen.

### Zweiter Lauf: mit Liste der Lücken

Ein kurzer Auftrag mit sechs konkreten Lücken, neue Sitzung.

- 40 Minuten, kein Abbruch, endet selbst mit einem ehrlichen Bericht.
- Alle sechs Lücken angegangen, 45 Tests grün, 1 übersprungen.
- Der Test mit Apples Modell wird übersprungen: Im Simulator blockiert Apples Sicherheitsfilter die Aufrufe („Simulator is not supported“).
  Das betrifft auch Teile der Frontier-Fassung; die Ursache ist nicht geklärt.

### Dritter Lauf: kleiner Auftrag, ohne firstmate, auf Englisch

Pi direkt im Projektordner, ein englischer Auftrag mit genauer Vorgabe.
Nach 4 Minuten erledigt, nach zwei erfolglosen Versuchen wie verlangt gestoppt und ehrlich berichtet.
Der deutlich zielstrebigste Lauf.

## Gelernt: Einstellungen und Fallstricke

**Modell**
- Denkstufe `low` setzen. Qwen denkt sonst bis zum Token-Limit und liefert keinen Code.
- Limit für Antworten etwa 40.000 Tokens; mit 16.000 kam oft gar nichts.
- Prompts möglichst auf Englisch. Qwen dachte auch bei deutschen Prompts auf Englisch und mischte beim Schreiben Sprachen (ein chinesisches Zeichen, „Die Wohnung should …“).

**Ollama**
- Ollama entlädt Modelle standardmäßig nach 5 Minuten; danach muss der ganze Verlauf ohne Cache neu eingelesen werden.
  `OLLAMA_KEEP_ALIVE=2h` hilft.

**Pi** (Beispielkonfiguration in [`pi-konfiguration/`](pi-konfiguration/))
- Paket `@earendil-works/pi-coding-agent`; das ältere `@mariozechner/pi-coding-agent` ist veraltet.
- Ollama als Anbieter mit `api: anthropic-messages` und `compat.forceAdaptiveThinking: true`, damit die Denkstufe als `effort` ankommt.
- `httpIdleTimeoutMs` hochsetzen (wir: 30 Minuten). Der Standard von 5 Minuten reicht bei langem Kontext nicht.
- `contextWindow` bewusst wählen; Pi fasst den Verlauf erst kurz vor diesem Wert zusammen.
  262k: Verlauf wuchs auf 155.000 Tokens, Einlesen ohne Cache dauerte Minuten.
  64k: Zusammenfassung alle 3 bis 4 Minuten, danach liest das Modell alles neu.
  128k war ein brauchbarer Mittelweg.
- `pi -p` im Hintergrund braucht `< /dev/null`, sonst wartet Pi still auf Eingaben.
- Hat das Modell das Token-Limit nur mit Denken verbraucht, endet der Lauf; nichts setzt ihn fort.

**Arbeitsweise**
- Kein Multi-Agent-Aufbau mit lokalem Modell: firstmate bringt etwa 20.000 Tokens Anweisungen mit, die das Modell bei jedem Neueinlesen verarbeiten muss, und es verlor sich in Verwaltung.
- Kleine, konkrete Aufträge mit Prüfkriterium („lass die Tests entscheiden“) und einer Abbruchregel („nach zwei Versuchen aufhören und berichten“).
- Grüne Tests nicht ungeprüft glauben: Das Modell schrieb Tests, die bei fehlender Funktion still auswichen.

## Selbst ausprobieren

Geschwindigkeit (Ollama muss laufen):

```sh
cd messung
python3 messen.py lauf --url http://127.0.0.1:11434 --modell qwen4:35b-a3b \
  --engine ollama --prompt prompt-kurz.txt --label kurz --aus werte.jsonl
```

Codequalität:

```sh
cd qualitaet
EXTRA='{"output_config":{"effort":"low"}}' MAXTOK=40000 \
  python3 qualitaet.py http://127.0.0.1:11434 qwen4:35b-a3b MeinLauf
```

`NUR=5-csv` beschränkt den Lauf auf eine Aufgabe.
Ergebnisse landen in `qualitaet/ergebnis.jsonl`, die Antworten der Modelle in `qualitaet/antworten/`.
Die mitgelieferten Antworten und Rohdaten stammen aus unseren Läufen.

## Grenzen

- Ein Rechner, wenige Läufe, jede Aufgabe einmal.
- Die Aufgaben sind klein und in TypeScript; andere Sprachen und größere Codebasen können anders ausfallen.
- Modell- und Werkzeugversionen ändern sich schnell; die Zahlen gelten für Dezember 2026.
