export const sql = `
WITH te AS (SELECT * FROM termin WHERE status = 'stattgefunden' AND beginn >= '2026-01-01' AND beginn < '2027-01-01'),
r AS (SELECT te.therapeut_id, r.betrag_cent AS b, COALESCE((SELECT SUM(z.betrag_cent) FROM zahlung z WHERE z.rechnung_id = r.id), 0) AS z
      FROM rechnung r JOIN te ON te.id = r.termin_id WHERE r.storniert = 0)
SELECT t.name,
  (SELECT COUNT(*) FROM te WHERE te.therapeut_id = t.id) AS termine,
  (SELECT COUNT(DISTINCT klient_id) FROM te WHERE te.therapeut_id = t.id) AS klienten,
  COALESCE((SELECT SUM(b) FROM r WHERE r.therapeut_id = t.id), 0) AS umsatz_cent,
  COALESCE((SELECT SUM(z) FROM r WHERE r.therapeut_id = t.id), 0) AS bezahlt_cent,
  COALESCE((SELECT SUM(MAX(b - z, 0)) FROM r WHERE r.therapeut_id = t.id), 0) AS offen_cent
FROM therapeut t WHERE t.aktiv = 1 ORDER BY offen_cent DESC, t.name`;
