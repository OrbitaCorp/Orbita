// Permisos por persona del panel de plataforma.
//
// El rol decide lo que alguien puede por defecto. Un PERMISO es una excepción que un superadmin le habilita (o le
// saca) a una persona puntual desde Superadmin → Admins → Editar, sin cambiarle el rol: por ejemplo, que Mili (de
// marketing) pueda publicar el sitio web. La API lo lee de la base en cada pedido (ver PERMISOS_DE_PLATAFORMA y
// ConPermiso en apps/api/src/common/decorators/platform-role.decorator.ts); esta lista tiene que ser la misma.
//
// Un SUPERADMIN ya puede todo: los permisos solo le suman a quien no lo es.

export type PermisoDePlataforma = 'sitio'

export const PERMISOS_DE_PLATAFORMA: { id: PermisoDePlataforma; nombre: string; detalle: string }[] = [
    {
        id: 'sitio',
        nombre: 'Editar y publicar el sitio web',
        detalle: 'Superadmin → Sitio web: los textos de orbita.site, las temáticas de temporada, las plantillas y el calendario.',
    },
]

/** Si esa persona puede hacer lo que pide el permiso: por ser superadmin o porque se lo habilitaron. */
export function tienePermiso(admin: { role: string; permisos?: string[] } | null | undefined, permiso: PermisoDePlataforma): boolean {
    if (!admin) return false
    return admin.role === 'SUPERADMIN' || (admin.permisos?.includes(permiso) ?? false)
}

/** El nombre corto de cada permiso, para las pastillas de la lista de admins. */
export const NOMBRE_CORTO_DE_PERMISO: Record<PermisoDePlataforma, string> = { sitio: 'Sitio web' }
