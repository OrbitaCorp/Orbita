# El superadmin de siempre, para el teléfono y la app

Copia tal cual de las pantallas del superadmin como estaban antes del rediseño. En la computadora y en
la tableta se ve el diseño nuevo (`modules/superadmin/`); en el teléfono y adentro de la app, esta
carpeta, hasta que el nuevo se apruebe en un celular. Lo decide `SegunElEquipo.tsx`.

- **Mientras esta carpeta exista, un cambio en una pantalla del superadmin se hace en las dos.** Lo que
  no está acá adentro (los datos de Módulos, los permisos, los mensajes de Leads) se comparte y se toca
  una sola vez.
- Para ver el nuevo en un teléfono: `/superadmin?diseno=nuevo`. Vale para esa pestaña.
- Cuando se apruebe: borrar esta carpeta y `SegunElEquipo.tsx`, y que las cuatro páginas de
  `pages/superadmin` vuelvan a dibujar lo suyo directo.
