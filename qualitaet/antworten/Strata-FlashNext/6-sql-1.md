```ts
export const sql = `SELECT
  t.name AS name,
  COUNT(DISTINCT te.id) AS termine,
  COUNT(DISTINCT te.klient_id) AS klienten,
  COALESCE(SUM(r.betrag_cent), 0) AS umsatz_cent,
  COALESCE(SUM(z_sum.betrag_cent), 0) AS bezahlt_cent,
  COALESCE(SUM(MAX(0, r.betrag_cent - COALESCE(z_sum.betrag_cent, 0))), 0) AS offen_cent
FROM therapeut t
LEFT JOIN termin te
  ON te.therapeut_id = t.id
 AND te.status = 'stattgefunden'
 AND te.beginn >= '2026-01-01'
 AND te.beginn < '2027-01-01'
LEFT JOIN rechnung r
  ON r.termin_id = te.id
 AND r.storniert = 0
LEFT JOIN (
  SELECT rechnung_id, SUM(betrag_cent) AS betrag_cent
  FROM zahlung
  GROUP BY rechnung_id
) z_sum ON z_sum.rechnung_id = r.id
WHERE t.aktiv = 1
GROUP BY t.id, t.name
ORDER BY offen_cent DESC, name ASC`;
```