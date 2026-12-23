-- AUTO-81 · Permisos de las apps del grupo. Se dan a los administradores (roles con roles.gestionar), sin duplicar.
-- El resto de roles no recibe ninguno: los asigna Pablo desde Roles.
UPDATE "role" r
SET "features" = ARRAY(
      SELECT DISTINCT f FROM unnest(
        r."features" || ARRAY['app.ventas','app.gastos','app.tareas','app.catalogos','app.carteleria','app.yorgi']
      ) AS f
      ORDER BY f
    ),
    "updated_at" = CURRENT_TIMESTAMP
WHERE 'roles.gestionar' = ANY(r."features");
