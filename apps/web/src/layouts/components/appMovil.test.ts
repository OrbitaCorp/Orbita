import { describe, expect, it } from 'vitest'
import { conBarra, destinoDeVolver, esRaiz, pestanaDe, tituloMovil } from './appMovil'

describe('panel como app en el celular', () => {
    it('cada sección cae en su pestaña y el resto en Más', () => {
        expect(pestanaDe('dashboard')).toBe('inicio')
        expect(pestanaDe('catalogo')).toBe('productos')
        expect(pestanaDe('categorias')).toBe('productos')
        expect(pestanaDe('pedidos')).toBe('pedidos')
        expect(pestanaDe('configuracion')).toBe('mas')
        expect(pestanaDe('clientes')).toBe('mas')
    })

    it('la barra está en las listas y no en formularios, detalles ni Configuración', () => {
        expect(conBarra('dashboard', '')).toBe(true)
        expect(conBarra('pedidos', '')).toBe(true)
        expect(conBarra('pedidos', 'historial')).toBe(true)
        expect(conBarra('pedidos', 'detalle')).toBe(false)
        expect(conBarra('pedidos', 'nuevo')).toBe(false)
        expect(conBarra('catalogo', 'nuevo')).toBe(false)
        expect(conBarra('descuentos', 'crear')).toBe(false)
        expect(conBarra('configuracion', '')).toBe(false)
        expect(conBarra('configuracion', 'pagos')).toBe(false)
        expect(conBarra('mensajes', '')).toBe(true)
        expect(conBarra('mensajes', '', { conv: 'c1' })).toBe(false)
        expect(conBarra('mas', '')).toBe(true)
    })

    it('las raíces de pestaña no tienen flecha de volver', () => {
        for (const s of ['dashboard', 'catalogo', 'pedidos', 'mas']) {
            expect(esRaiz(s, '')).toBe(true)
            expect(destinoDeVolver(s, '')).toBeNull()
        }
    })

    it('la flecha vuelve al padre de la pantalla', () => {
        expect(destinoDeVolver('pedidos', 'detalle')).toEqual({ seccion: 'pedidos' })
        expect(destinoDeVolver('catalogo', 'nuevo')).toEqual({ seccion: 'catalogo' })
        expect(destinoDeVolver('categorias', '')).toEqual({ seccion: 'catalogo' })
        expect(destinoDeVolver('configuracion', 'pagos')).toEqual({ seccion: 'mas' })
        expect(destinoDeVolver('clientes', '')).toEqual({ seccion: 'mas' })
        expect(destinoDeVolver('clientes', 'detalle')).toEqual({ seccion: 'clientes' })
        expect(destinoDeVolver('cupones', '')).toEqual({ seccion: 'descuentos' })
        expect(destinoDeVolver('mensajes', '', { conv: 'c1' })).toEqual({ seccion: 'mensajes' })
    })

    it('Configuración muestra el nombre de la vista como título', () => {
        expect(tituloMovil('configuracion', 'pagos')).toBe('Pagos')
        expect(tituloMovil('configuracion', '')).toBe('Datos del negocio')
        expect(tituloMovil('catalogo', 'nuevo', { editar: 'p1' })).toBe('Editar producto')
        expect(tituloMovil('dashboard', '')).toBeNull()
    })
})
