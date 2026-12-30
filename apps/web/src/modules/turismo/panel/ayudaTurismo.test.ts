import { describe, expect, it } from 'vitest'
import {
    COPY_CIERRE_TURISMO,
    COPY_PASO_TURISMO,
    RECORRIDOS_TURISMO,
    RECORRIDO_ORBI_TURISMO,
    SUGERENCIAS_TURISMO,
    decidirPrimerosPasosTurismo,
    recorridoTurismoDe,
} from './ayudaTurismo'

describe('ayudaTurismo', () => {
    it('guía en 2 pasos propios: destino → Mi Página → cierre → Orbi → correo', () => {
        expect(decidirPrimerosPasosTurismo({
            cumplidas: null, seccion: 'dashboard', pospuesto: false, enCurso: false, tramo: 'apariencia',
        })).toEqual({ tipo: 'nada' })

        // Paso 1 en Inicio: modal de destino (sin categoría intermedia)
        expect(decidirPrimerosPasosTurismo({
            cumplidas: [], seccion: 'dashboard', pospuesto: false, enCurso: false, tramo: 'apariencia',
        })).toEqual({ tipo: 'modal', paso: 'destino' })

        // Paso 1 pospuesto en Inicio
        expect(decidirPrimerosPasosTurismo({
            cumplidas: [], seccion: 'dashboard', pospuesto: true, enCurso: false, tramo: 'apariencia',
        })).toEqual({ tipo: 'nada' })

        // Paso 1 dentro de Destinos (catalogo): tira guía incluso si pospuso antes
        const tiraDestino = decidirPrimerosPasosTurismo({
            cumplidas: [], seccion: 'catalogo', pospuesto: true, enCurso: true, tramo: 'apariencia',
        })
        expect(tiraDestino.tipo).toBe('tira')
        if (tiraDestino.tipo === 'tira') {
            expect(tiraDestino.paso).toBe('destino')
            expect(tiraDestino.texto).toContain('Paso 1 de 2')
        }

        // Con destino creado sin estar en curso: no molesta
        expect(decidirPrimerosPasosTurismo({
            cumplidas: ['producto'], seccion: 'dashboard', pospuesto: false, enCurso: false, tramo: 'apariencia',
        })).toEqual({ tipo: 'nada' })

        // Con destino creado en curso: Paso 2 (Mi Página)
        expect(decidirPrimerosPasosTurismo({
            cumplidas: ['producto'], seccion: 'dashboard', pospuesto: false, enCurso: true, tramo: 'apariencia',
        })).toEqual({ tipo: 'modal', paso: 'apariencia' })

        // Dentro de Mi Página (configuracion?vista=apariencia): tira de Paso 2
        const tiraApariencia = decidirPrimerosPasosTurismo({
            cumplidas: ['producto'], seccion: 'configuracion', vista: 'apariencia', pospuesto: false, enCurso: true, tramo: 'apariencia', conCambios: false,
        })
        expect(tiraApariencia.tipo).toBe('tira')
        if (tiraApariencia.tipo === 'tira') {
            expect(tiraApariencia.paso).toBe('apariencia')
            expect(tiraApariencia.texto).toContain('10 plantillas')
        }

        // Cierre → Orbi → correo en Inicio
        expect(decidirPrimerosPasosTurismo({
            cumplidas: ['producto'], seccion: 'dashboard', pospuesto: false, enCurso: true, tramo: 'cierre',
        })).toEqual({ tipo: 'cierre' })
        expect(decidirPrimerosPasosTurismo({
            cumplidas: ['producto'], seccion: 'dashboard', pospuesto: false, enCurso: true, tramo: 'orbi',
        })).toEqual({ tipo: 'orbi' })
        expect(decidirPrimerosPasosTurismo({
            cumplidas: ['producto'], seccion: 'dashboard', pospuesto: false, enCurso: true, tramo: 'correo',
        })).toEqual({ tipo: 'correo' })
    })

    it('recorridos breves, válidos y sin vocabulario de tienda', () => {
        const prohibidos = ['Remeras', 'Zapatillas', 'Pedidos', 'Mercado Pago', 'Descuentos', 'Difusión', 'Importar Excel']
        const corpus = [
            JSON.stringify(COPY_PASO_TURISMO),
            JSON.stringify(COPY_CIERRE_TURISMO),
            JSON.stringify(RECORRIDO_ORBI_TURISMO),
            JSON.stringify(RECORRIDOS_TURISMO),
            JSON.stringify(SUGERENCIAS_TURISMO),
        ].join('\n')

        for (const palabra of prohibidos) {
            expect(corpus).not.toContain(palabra)
        }

        for (const [clave, r] of Object.entries(RECORRIDOS_TURISMO)) {
            expect(r.pasos.length, clave).toBeGreaterThan(0)
            expect(r.pasos.length, clave).toBeLessThanOrEqual(5)
            expect(r.pasos.some((p) => !p.opcional), clave).toBe(true)
            for (const p of r.pasos) {
                expect(p.titulo.length, `${clave}: ${p.titulo}`).toBeLessThanOrEqual(40)
                expect(p.texto.length, `${clave}: ${p.titulo}`).toBeLessThanOrEqual(190)
            }
        }

        expect(recorridoTurismoDe('descuentos')).toBeNull()
        expect(recorridoTurismoDe('pedidos')).toBeNull()
        expect(recorridoTurismoDe('vehiculos')).not.toBeNull()
        expect(recorridoTurismoDe('blog')).not.toBeNull()
        expect(recorridoTurismoDe('google-ads')).not.toBeNull()
        expect(recorridoTurismoDe('mensajes')).not.toBeNull()
        expect(recorridoTurismoDe('testimonios')).not.toBeNull()
        expect(recorridoTurismoDe('configuracion/apariencia')).not.toBeNull()
    })
})
