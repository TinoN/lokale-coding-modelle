Schreibe eine einzelne SELECT-Abfrage für SQLite.

```sql
CREATE TABLE therapeut (id INTEGER PRIMARY KEY, name TEXT NOT NULL, aktiv INTEGER NOT NULL);
CREATE TABLE termin (id INTEGER PRIMARY KEY, therapeut_id INTEGER NOT NULL, klient_id INTEGER NOT NULL, beginn TEXT NOT NULL, status TEXT NOT NULL); -- beginn: 'JJJJ-MM-TT HH:MM'
CREATE TABLE rechnung (id INTEGER PRIMARY KEY, termin_id INTEGER NOT NULL, betrag_cent INTEGER NOT NULL, storniert INTEGER NOT NULL);
CREATE TABLE zahlung (id INTEGER PRIMARY KEY, rechnung_id INTEGER NOT NULL, betrag_cent INTEGER NOT NULL);
```

Gesucht ist eine Zeile pro aktivem Therapeuten, auch ohne Termine, mit diesen Spalten:

- `name`
- `termine`: Zahl der Termine im Jahr 2026 mit Status `stattgefunden`. Nur diese Termine zählen auch für alle weiteren Spalten.
- `klienten`: Zahl der verschiedenen Klienten in diesen Terminen
- `umsatz_cent`: Summe der nicht stornierten Rechnungen zu diesen Terminen
- `bezahlt_cent`: Summe der Zahlungen auf diese nicht stornierten Rechnungen
- `offen_cent`: Summe der offenen Beträge pro Rechnung. Eine überzahlte Rechnung zählt 0 und gleicht andere Rechnungen nicht aus.

Ein Termin kann mehrere Rechnungen haben, eine Rechnung mehrere Zahlungen. Summen ohne Daten sind 0, nicht NULL. Sortierung: `offen_cent` absteigend, dann `name` aufsteigend.

Gib eine TypeScript-Datei zurück, die die Abfrage so exportiert:

```ts
export const sql = `SELECT ...`;
```
