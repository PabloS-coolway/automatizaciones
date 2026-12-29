-- AUTO-94 · Yorgi se apaga (su función pasó a «Preguntar» de Ventas del día) y Growth AI ocupa su tarjeta.
-- Se quita app.yorgi de todos los roles y app.growth se da solo a los administradores (roles con roles.gestionar).
UPDATE "role" r
SET "features" = ARRAY(
      SELECT DISTINCT f FROM unnest(
        array_remove(r."features", 'app.yorgi')
          || CASE WHEN 'roles.gestionar' = ANY(r."features") THEN ARRAY['app.growth'] ELSE ARRAY[]::text[] END
      ) AS f
      ORDER BY f
    ),
    "updated_at" = CURRENT_TIMESTAMP
WHERE 'app.yorgi' = ANY(r."features") OR 'roles.gestionar' = ANY(r."features");
