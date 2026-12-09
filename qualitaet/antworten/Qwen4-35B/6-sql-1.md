```ts
export const sql = `
SELECT
  t.name                          AS name,
  COALESCE(a.termine, 0)          AS termine,
  COALESCE(a.klienten, 0)         AS klienten,
  COALESCE(i.umsatz_cent, 0)      AS umsatz_cent,
  COALESCE(i.bezahlt_cent, 0)     AS bezahlt_cent,
  COALESCE(i.offen_cent, 0)       AS offen_cent
FROM therapeut t
LEFT JOIN (
  SELECT
    tm.therapeut_id                AS therapeut_id,
    COUNT(*)                       AS termine,
    COUNT(DISTINCT tm.klient_id)   AS klienten
  FROM termin tm
  WHERE tm.status = 'stattgefunden'
    AND substr(tm.beginn, 1, 4) = '2026'
  GROUP BY tm.therapeut_id
) a ON a.therapeut_id = t.id
LEFT JOIN (
  SELECT
    tm.therapeut_id                                          AS therapeut_id,
    SUM(r.betrag_cent)                                       AS umsatz_cent,
    COALESCE(SUM(z.bezahlt_cent), 0)                         AS bezahlt_cent,
    SUM(
      CASE
        WHEN r.betrag_cent >= COALESCE(z.bezahlt_cent, 0)
          THEN r.betrag_cent - COALESCE(z.bezahlt_cent, 0)
        ELSE 0
      END
    )                                                        AS offen_cent
  FROM termin tm
  JOIN rechnung r
    ON r.termin_id = tm.id
   AND r.storniert = 0
  LEFT JOIN (
    SELECT
      zn.rechnung_id          AS rechnung_id,
      SUM(zn.betrag_cent)     AS bezahlt_cent
    FROM zahlung zn
    GROUP BY zn.rechnung_id
  ) z ON z.rechnung_id = r.id
  WHERE tm.status = 'stattgefunden'
    AND substr(tm.beginn, 1, 4) = '2026'
  GROUP BY tm.therapeut_id
) i ON i.therapeut_id = t.id
WHERE t.aktiv <> 0
ORDER BY offen_cent DESC, name ASC
`;
```