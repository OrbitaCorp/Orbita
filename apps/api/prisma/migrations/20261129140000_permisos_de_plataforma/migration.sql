-- Permisos que un superadmin le habilita a alguien del equipo que no lo es
-- (Superadmin -> Admins). Hoy uno solo: "sitio" = editar y publicar orbita.site
-- (Superadmin -> Sitio web). Una columna nueva con lista vacia por defecto: no
-- cambia lo que puede nadie hasta que un superadmin lo habilite. Ver
-- PERMISOS_DE_PLATAFORMA en src/common/decorators/platform-role.decorator.ts.
ALTER TABLE "platform_admins" ADD COLUMN "permisos" TEXT[] DEFAULT ARRAY[]::TEXT[];
