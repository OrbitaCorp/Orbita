import type { MenuPropio } from '@/modules/landing/components/v2/NavbarV2'

/** El menú de las opciones de portada: solo lo que existe en ellas. El botón dice qué se puede crear hoy; si se abre otro módulo, se cambia. */
export const MENU_OPCIONES: MenuPropio = {
    links: [
        { label: 'Tu negocio', href: '#negocios' },
        { label: 'Precio', href: '#precios' },
        { label: 'Preguntas', href: '#faq' },
        { label: 'Nosotros', href: '/nosotros' },
    ],
    crear: 'Crear tienda o traslados',
}
