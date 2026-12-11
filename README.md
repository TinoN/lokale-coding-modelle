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
- **Wichtigste Einstellungen:** Denkstufe `low` (sonst denkt Qwen bis zum Token-Limit), großzügige Timeouts, Kontext nicht zu groß und nicht zu klein, Prompts auf Englisch, kein Agenten-Organisator wie [firstmate](https://github.com/kunchenguid/firstmate) drumherum.

## TL;DR (English)

- **Best model:** `qwen4:35b-a3b` (MoE, about 3B active parameters) in Ollama on a Mac Studio M1 Max with 64 GB.
  Prompt processing about 480 tokens/s, generation about 38 tokens/s, 7 of 8 coding tasks solved.
- **Small, well-defined tasks:** good. A function, a bug fix, tests or a clearly specified refactor usually take a few minutes.
- **Building something larger autonomously:** not possible.
  Overnight it produced only a skeleton instead of an app prototype; the model does not notice what is missing.
  Given a concrete list of gaps, it then worked through them quickly and honestly.
- **Verdict:** Local models are roughly where frontier models were a year ago: piece by piece, as a complement.
- **Key settings:** reasoning effort `low` (otherwise Qwen thinks until the token limit), generous timeouts, a context window neither too large nor too small, prompts in English, and no agent orchestrator such as [firstmate](https://github.com/kunchenguid/firstmate) on top.
  Setup commands and the reasoning behind each setting are in the German sections below.

## Schnellstart: so haben wir es eingerichtet

Getestet auf macOS mit Apple Silicon und 64 GB.
Das Modell belegt geladen etwa 24 bis 27 GB.

**1. Ollama und Modell**

```sh
brew install ollama            # mindestens 0.40.21, ältere Versionen kennen qwen4 nicht
brew services start ollama
ollama pull qwen4:35b-a3b      # 35 GB; bei uns lud Ollama nur mit 5-6 MB/s (etwa 1,5 h)
```

**2. Modell länger geladen halten**

Ollama entlädt ein Modell nach 5 Minuten ohne Anfrage.
Danach muss der ganze Verlauf ohne Cache neu eingelesen werden, bei langen Sitzungen dauert das Minuten.
Wir halten es 2 Stunden geladen.
Beim Homebrew-Dienst steht die Einstellung in dessen Launch-Agent:

```sh
P=~/Library/LaunchAgents/$(ls ~/Library/LaunchAgents | grep -i ollama)
/usr/libexec/PlistBuddy -c "Add :EnvironmentVariables:OLLAMA_KEEP_ALIVE string 2h" "$P"
launchctl bootout gui/$(id -u) "$P"; launchctl bootstrap gui/$(id -u) "$P"
# ohne Bildschirm, nur per SSH angemeldet: user/$(id -u) statt gui/$(id -u)
ollama ps                      # nach einer Anfrage: UNTIL zeigt „2 hours from now“
```

Homebrew schreibt diese Datei bei `brew services restart` oder einem Update neu; danach erneut eintragen.
Wer `ollama serve` selbst startet, setzt einfach `OLLAMA_KEEP_ALIVE=2h` in der Umgebung.

**3. Pi als Coding-Agent**

```sh
npm install -g @earendil-works/pi-coding-agent     # nicht das veraltete @mariozechner/pi-coding-agent
mkdir -p ~/.pi/agent
cp pi-konfiguration/models.json pi-konfiguration/settings.json ~/.pi/agent/
pi --list-models qwen                               # zeigt ollama  qwen4:35b-a3b  131.1K ...
cd mein-projekt && pi
```

Was in den beiden Dateien steht und warum:

| Einstellung | Wert | Warum |
| --- | --- | --- |
| `api` | `anthropic-messages` | Ollama spricht die Anthropic-Schnittstelle; so kommt die Denkstufe als `effort` an. |
| `compat.forceAdaptiveThinking` | `true` | Pi schickt die Denkstufe dann als `output_config.effort`, so wie unsere Messskripte; ohne den Schalter haben wir nicht getestet. |
| `defaultThinkingLevel` | `low` | Mit höheren Stufen denkt Qwen bis zum Token-Limit und liefert keinen Code. |
| `maxTokens` | `40000` | Mit 16.000 brachen schwere Aufgaben ohne Code ab; gelöste Aufgaben brauchten bis zu 35.000 Tokens samt Denken. |
| `contextWindow` | `131072` | Pi fasst den Verlauf erst kurz vor diesem Wert zusammen; siehe unten. |
| `httpIdleTimeoutMs` | `1800000` (30 min) | Der Standard von 5 Minuten brach Anfragen mit langem Kontext ab. |

**Alternative: Claude Code mit dem lokalen Modell**

```sh
ollama launch claude --model qwen4:35b-a3b
# in der Sitzung: /effort low
```

Funktioniert, aber Claude Code bringt einen großen Systemprompt mit.
Die erste Antwort kam nach etwa 36 Sekunden, bei Pi nach etwa 10.

**Eigene Skripte gegen Ollama**

Über `/v1/messages` die Denkstufe mitschicken: `"output_config": {"effort": "low"}` und `"max_tokens": 40000`.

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

**Denkstufe:** Mit der Standardstufe lieferte Qwen keinen Code; `medium` war bei den beiden schwersten Aufgaben nicht besser, nur langsamer:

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
  - firstmate half nicht, siehe unten.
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

## Agenten-Organisatoren wie firstmate: mit lokalen Modellen lieber nicht

Im Praxistest lief Pi mit [firstmate](https://github.com/kunchenguid/firstmate).
firstmate macht aus einem Coding-Agenten einen Supervisor, der eine Crew aus weiteren Agenten startet und überwacht.
Mit einem lokalen Modell hat das eher geschadet.

Lokal kosten Tokens kein Geld, aber Zeit, Kontext und Aufmerksamkeit des Modells:
- **Zeit:** firstmate bringt etwa 20.000 Tokens Anweisungen mit.
  Bei 480 Tokens/s sind das rund 40 Sekunden, jedes Mal wenn der Cache fehlt, also nach jeder Zusammenfassung und nach jedem Entladen des Modells.
- **Kontext:** Die Grundlast belegt dauerhaft Platz.
  Mit 64k Kontext fasste Pi deshalb alle 3 bis 4 Minuten zusammen.
- **Fokus:** Das Modell verlor sich in der Verwaltung (Abwesenheitsmodus, Backlog, Wake-Queue).
  Statt Worker zu starten, programmierte der Supervisor selbst.
- **Vergleich:** Ohne firstmate arbeitete dasselbe Modell deutlich zielstrebiger (dritter Lauf), allerdings an einem kleineren Auftrag.

firstmate ist für Frontier-Modelle gebaut, die so viele Anweisungen verkraften und eine Crew wirklich steuern können.
Unsere Empfehlung gilt also für lokale Modelle: den Agenten schlank halten, direkt im Projektordner starten und kleine, konkrete Aufträge geben.

## Gelernt: Einstellungen und Fallstricke

Denkstufe, Token-Limit, Timeout und Keep-Alive stehen im Schnellstart; hier der Rest.

**Modell und Ollama**
- Prompts möglichst auf Englisch. Qwen dachte auch bei deutschen Prompts auf Englisch und mischte beim Schreiben Sprachen (ein chinesisches Zeichen, „Die Wohnung should …“).
- Ollama reserviert für `qwen4:35b-a3b` von sich aus 262.144 Tokens Kontext; mit `OLLAMA_KV_CACHE_TYPE=q8_0` passte das mit dem Modell in 64 GB.

**Pi**
- `contextWindow` bewusst wählen; Pi fasst den Verlauf erst kurz vor diesem Wert zusammen.
  262k: Der Verlauf wuchs auf 155.000 Tokens, Einlesen ohne Cache dauerte Minuten, Anfragen brachen ab.
  64k: Zusammenfassung alle 3 bis 4 Minuten, danach liest das Modell alle Dateien neu.
  128k war ein brauchbarer Mittelweg.
  Eine Änderung gilt in einer laufenden Sitzung erst, wenn man mit `/model` das Modell neu wählt.
- `pi -p "Auftrag"` im Hintergrund oder in Skripten braucht `< /dev/null`, sonst wartet Pi still auf Eingaben und schickt nie eine Anfrage.
- Hat das Modell das Token-Limit nur mit Denken verbraucht, endet der Lauf; nichts setzt ihn fort.
  Bei unbeaufsichtigten Läufen deshalb regelmäßig nachsehen.

**Arbeitsweise**
- Kleine, konkrete Aufträge mit Prüfkriterium („lass die Tests entscheiden“) und einer Abbruchregel („nach zwei Versuchen aufhören und berichten“).
- Grüne Tests nicht ungeprüft glauben: Das Modell schrieb Tests, die bei fehlender Funktion still auswichen.

**Vorlage für einen Auftrag**, mit der das Modell am besten arbeitete (gekürzt):

```text
Project: this folder, <what it is>. Spec in <file>, status in <file>.
Problem: <what is wrong, with the exact error message>.

Task:
1. <one concrete change, with file name and, if known, the API to use>
2. Run <exact test command>. It must actually run and print <the number you want>.
3. Run all tests and write the result honestly into <report file>.
Do not change <what must stay>. Do not think long, let the tests decide.
After two failed attempts, stop and write that into <report file>.
```

## Selbst ausprobieren

Voraussetzungen: macOS (die Skripte nutzen `sandbox-exec`, `vm_stat` und `memory_pressure`), Python 3, Node 26 (führt TypeScript ohne Übersetzung aus) und ein laufendes Ollama.

Geschwindigkeit:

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
`python3 qualitaet.py selbsttest` prüft die Referenzlösungen (8 Zeilen mit vollen Punkten, danach zwei absichtliche Fehlerfälle).
Folgefragen mit Prompt-Cache: `python3 messung/cache-test.py URL MODELL ENGINE AUSGABE.jsonl`.
Ergebnisse landen in `qualitaet/ergebnis.jsonl`, die Antworten der Modelle in `qualitaet/antworten/`; dort liegen auch unsere Läufe.

## Grenzen

- Ein Rechner, wenige Läufe, jede Aufgabe einmal.
- Die Aufgaben sind klein und in TypeScript; andere Sprachen und größere Codebasen können anders ausfallen.
- Modell- und Werkzeugversionen ändern sich schnell; die Zahlen gelten für Dezember 2026.

## Siehe auch

- [MiniMax H3 lokal](https://tinon.github.io/minimax-h3-lokal/de.html): Text zu Video mit Ton auf demselben Mac Studio, mit Rechenzeiten und Fallstricken ([Repo](https://github.com/TinoN/minimax-h3-lokal)).
