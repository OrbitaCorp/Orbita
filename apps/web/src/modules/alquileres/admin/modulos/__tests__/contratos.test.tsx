// Contratos y cobros: las cuotas, quién debe, qué no se puede tocar y el recibo.
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { HOY, type NegocioAlquiler } from '../../../datos'
import { negocioDeEjemplo, registrosDeEjemplo } from '../../../datos/ejemplos'
import { infoDeModulo } from '../../../datos/modulos'
import { cuotasDe, expensasDelMes, precioDelMes, type DatosDe, type Registro } from '../../../datos/registros'
import Contratos from '../Contratos'
import { CambiarExpensas, CobrarMes, Ficha, FormularioContrato, Recibo, TerminarContrato } from '../contratoVentanas'
import {
  choqueDeContrato, cobradosAfuera, coincide, conExpensas, conPago, cuotasDelMes, datosDeForm, deudores, estadoDeLugar, filasDeRecibo, mensajeDeuda, mesesAnteriores, motivoDeNoCambiarExpensas, plazoCumplido, porVencer, problemaDeContrato, problemaDePago, reciboHtml, sinPago, totalesDelMes, type FormContrato,
} from '../contratoCuentas'

const hoy = '2026-11-14'
type D = DatosDe['contrato']
const datos = (c: Partial<D> = {}): D => ({ inquilino: 'Ana', telefono: '3757 550101', inicio: '2026-09-01', diaPago: 10, precios: [{ desde: '2026-09', monto: 1000 }], cadaMeses: 3, indice: 'IPC', deposito: 500, pagos: [], ...c })
const contrato = (id: string, c: Partial<D> = {}, r: Partial<Registro<'contrato'>> = {}): Registro<'contrato'> => ({ id, tipo: 'contrato', estado: 'vigente', recursoId: 'c1', datos: datos(c), version: 1, creado: hoy, ...r })
const pago = (id: string, periodo: string, monto = 1000) => ({ id, periodo, monto, metodo: 'EFECTIVO' as const, fecha: `${periodo}-05` })
const nada = async () => null
const props = (n: NegocioAlquiler, registros: Registro[], id: 'contratos' | 'aumentos' | 'arreglos' = 'contratos') => ({ negocio: n, reservas: [], clientes: [], real: false, modulo: infoDeModulo(n.rubro, id), registros, crear: nada, cambiar: nada, borrar: nada, crearSerie: nada, terminarSerie: nada, onCambiarReserva: nada, onVerReserva: () => {} })

describe('cuotasDe y precioDelMes', () => {
  it('una por mes, con su estado', () => {
    const q = cuotasDe(datos({ pagos: [pago('a', '2026-09'), pago('b', '2026-10', 400)], diaPago: 20 }), hoy)
    expect(q.map(x => [x.periodo, x.estado, x.falta])).toEqual([['2026-09', 'pagada', 0], ['2026-10', 'vencida', 600], ['2026-11', 'pendiente', 1000]])
  })
  it('el día de pago todavía no está vencido, y al siguiente sí', () => {
    expect(cuotasDe(datos({ inicio: '2026-11-01' }), '2026-11-10')[0].estado).toBe('pendiente')
    expect(cuotasDe(datos({ inicio: '2026-11-01' }), '2026-11-11')[0].estado).toBe('vencida')
  })
  it('quien entra después del día de pago no debe antes de entrar', () => expect(cuotasDe(datos({ inicio: '2026-11-20' }), hoy)[0].vence).toBe('2026-11-20'))
  it('el mes en que termina cuenta, salvo que termine el día 1', () => {
    expect(cuotasDe(datos({ fin: '2026-11-02' }), hoy, '2027-01').map(x => x.periodo)).toEqual(['2026-09', '2026-10', '2026-11'])
    expect(cuotasDe(datos({ fin: '2026-11-01' }), hoy, '2027-01').map(x => x.periodo)).toEqual(['2026-09', '2026-10'])
    expect(cuotasDe(datos({ fin: '2027-09-01', terminadoEl: '2026-10-15' }), hoy)).toHaveLength(2)
  })
  it('suma las expensas, cruza el año y usa el precio de cada mes', () => {
    const d = datos({ inicio: '2026-12-01', expensas: [{ desde: '2026-12', monto: 50 }], precios: [{ desde: '2027-01', monto: 1200 }, { desde: '2026-12', monto: 1000 }] })
    expect(cuotasDe(d, '2027-02-01').map(x => [x.periodo, x.monto])).toEqual([['2026-12', 1050], ['2027-01', 1250], ['2027-02', 1250]])
  })
  it('antes del primer precio vale el primero; sin precios, cero', () => {
    expect(precioDelMes({ precios: [{ desde: '2026-09', monto: 7 }] }, '2026-01')).toBe(7)
    expect(precioDelMes({ precios: [] }, '2026-01')).toBe(0)
  })
})

describe('expensas', () => {
  const d = datos({ expensas: [{ desde: '2026-09', monto: 50 }], pagos: [pago('a', '2026-09', 1050)] })
  it('cambiarlas no mueve el mes ya cobrado', () => {
    const n = conExpensas(d, '2026-10', 80)
    expect(cuotasDe(n, hoy).map(q => [q.monto, q.falta])).toEqual([[1050, 0], [1080, 1080], [1080, 1080]])
    expect(motivoDeNoCambiarExpensas(d, '2026-10', 80)).toBeNull()
    expect(motivoDeNoCambiarExpensas(d, '2026-09', 80)).toContain('Elegí desde octubre 2026')
    expect(filasDeRecibo(n, 'X', 'a').at(-1)?.[1]).toBe('Queda pagado entero')
  })
  it('antes de las primeras no hay, y corregir el mismo mes reemplaza', () => {
    expect(expensasDelMes({ expensas: [{ desde: '2026-10', monto: 5 }] }, '2026-09')).toBe(0)
    expect(expensasDelMes({}, '2026-09')).toBe(0)
    expect(conExpensas(conExpensas(d, '2026-10', 80), '2026-10', 90).expensas).toEqual([{ desde: '2026-09', monto: 50 }, { desde: '2026-10', monto: 90 }])
  })
  it('un mes cobrado más adelante con sus propias expensas no frena el cambio de uno anterior', () => {
    const n = { ...conExpensas(d, '2026-11', 80), pagos: [...d.pagos, pago('b', '2026-11', 1080)] }
    expect(motivoDeNoCambiarExpensas(n, '2026-10', 60)).toBeNull()
    expect(motivoDeNoCambiarExpensas(n, '2026-11', 60)).toContain('Ya cobraste noviembre')
  })
})

describe('quién debe', () => {
  const lista = [contrato('aldia', { pagos: ['2026-09', '2026-10', '2026-11'].map((p, i) => pago(`p${i}`, p)) }), contrato('uno', { inicio: '2026-11-01' }), contrato('tres'), contrato('sefue', { terminadoEl: '2026-10-01' }, { estado: 'terminado' })]
  it('primero quien hace más que debe, incluso si ya se fue', () => {
    expect(deudores(lista, hoy).map(d => [d.c.id, d.total])).toEqual([['tres', 3000], ['sefue', 1000], ['uno', 1000]])
    expect(deudores(lista, hoy)[0].dias).toBe(65)
  })
  it('el mes suma lo cobrado y lo que falta', () => {
    const f = cuotasDelMes(lista, hoy, '2026-11')
    expect(f.map(x => x.c.id).at(-1)).toBe('aldia')
    expect(totalesDelMes(f)).toEqual({ cobrado: 1000, falta: 2000 })
  })
  it('el mensaje dice los meses y el total', () => expect(mensajeDeuda({ nombre: 'Cocheras' }, datos(), 'Cochera 1', cuotasDe(datos(), hoy))).toContain('septiembre 2026, octubre 2026 y noviembre 2026: $3.000 en total'))
})

describe('cobrar y deshacer', () => {
  const q = cuotasDe(datos({ pagos: [pago('a', '2026-09', 400)] }), hoy)[0]
  it('admite una parte, y no más de lo que falta ni una fecha que no llegó', () => {
    expect(problemaDePago(q, 100, hoy, hoy)).toBeNull()
    expect(problemaDePago(q, 600, hoy, hoy)).toBeNull()
    expect(problemaDePago(q, 601, hoy, hoy)).toContain('$600')
    expect(problemaDePago(q, 0, hoy, hoy)).toBeTruthy()
    expect(problemaDePago(q, 1, '2026-11-15', hoy)).toBeTruthy()
    expect(problemaDePago(undefined, 1, hoy, hoy)).toBeTruthy()
  })
  it('deshacer deja la deuda como estaba', () => {
    const d = conPago(datos(), pago('x', '2026-09'))
    expect(cuotasDe(d, hoy)[0].falta).toBe(0)
    expect(sinPago(d, 'x')).toEqual(datos())
  })
})

describe('un lugar, un contrato', () => {
  it('el día en que uno termina puede entrar otro', () => {
    const l = [contrato('a', { fin: '2027-01-01' })]
    expect(choqueDeContrato(l, { recursoId: 'c1', inicio: '2027-01-01' }, hoy)).toBeUndefined()
    expect(choqueDeContrato(l, { recursoId: 'c1', inicio: '2026-12-31' }, hoy)?.id).toBe('a')
    expect(choqueDeContrato(l, { recursoId: 'c1', inicio: '2026-08-01', fin: '2026-09-01' }, hoy)).toBeUndefined()
    expect(choqueDeContrato(l, { recursoId: 'c2', inicio: hoy }, hoy)).toBeUndefined()
    expect(choqueDeContrato(l, { id: 'a', recursoId: 'c1', inicio: hoy }, hoy)).toBeUndefined()
  })
  it('sin fecha de fin, o con el plazo cumplido y sin terminar, sigue ocupado', () => {
    expect(choqueDeContrato([contrato('a')], { recursoId: 'c1', inicio: '2030-01-01' }, hoy)?.id).toBe('a')
    const cumplido = contrato('b', { fin: '2026-11-01' })
    expect(plazoCumplido(cumplido, hoy)).toBe(true)
    expect(choqueDeContrato([cumplido], { recursoId: 'c1', inicio: hoy }, hoy)?.id).toBe('b')
    expect(estadoDeLugar([cumplido], 'c1', hoy).ocupa?.id).toBe('b')
  })
  it('terminado, el lugar queda libre ese mismo día', () => {
    const t = contrato('a', { terminadoEl: hoy }, { estado: 'terminado' })
    expect(estadoDeLugar([t], 'c1', hoy).ocupa).toBeUndefined()
    expect(choqueDeContrato([t], { recursoId: 'c1', inicio: hoy }, hoy)).toBeUndefined()
  })
  it('avisa los que vencen en 60 días y los que ya cumplieron', () => {
    expect(porVencer([contrato('lejos', { fin: '2027-01-14' }), contrato('justo', { fin: '2027-01-13' }), contrato('ya', { fin: '2026-11-01' }), contrato('sin')], hoy).map(c => c.id)).toEqual(['ya', 'justo'])
  })
  it('busca por patente sin importar espacios ni mayúsculas', () => {
    const c = contrato('a', { inquilino: 'Nadia Ferró', patente: 'AF 555 GH' })
    expect(coincide(c, 'Cochera 2', 'af555')).toBe(true)
    expect(coincide(c, 'Cochera 2', 'ferro')).toBe(true)
    expect(coincide(c, 'Cochera 2', 'cochera 2')).toBe(true)
    expect(coincide(c, 'Cochera 2', 'zz')).toBe(false)
    expect(coincide(c, 'Cochera 2', '-')).toBe(false)
  })
})

describe('guardar un contrato', () => {
  const f = (c: Partial<FormContrato> = {}): FormContrato => ({ inquilino: ' Ana ', telefono: '', email: '', documento: '', garante: '', patente: 'ab 1', recursoId: 'c1', inicio: hoy, fin: '', diaPago: 10, precio: 1000, precioDesde: '2026-11', expensas: 0, cadaMeses: 0, indice: 'IPC', deposito: 0, notas: '', anteriores: '', ...c })
  it('pide lo mínimo', () => {
    expect(problemaDeContrato(f(), [], hoy)).toBeNull()
    for (const c of [{ inquilino: ' ' }, { recursoId: '' }, { inicio: '' }, { fin: hoy }, { diaPago: 29 }, { diaPago: 0 }, { precio: 0 }] as Partial<FormContrato>[]) expect(problemaDeContrato(f(c), [], hoy)).toBeTruthy()
    expect(problemaDeContrato(f(), [contrato('a')], hoy)).toContain('Ya lo tiene Ana')
  })
  it('uno que ya venía: pregunta por los meses de antes y los anota solo si están pagos', () => {
    const viejo = f({ inicio: '2026-09-15' })
    expect(mesesAnteriores('2026-09-15', '', hoy)).toEqual(['2026-09', '2026-10'])
    expect(problemaDeContrato(viejo, [], hoy)).toContain('meses anteriores')
    let i = 0
    const pagos = datosDeForm({ ...viejo, anteriores: 'pagos' }, hoy, () => `n${i++}`)
    expect(cuotasDe(pagos, hoy).map(q => q.falta)).toEqual([0, 0, 1000])
    expect(datosDeForm({ ...viejo, anteriores: 'debe' }, hoy, () => 'x').pagos).toEqual([])
  })
  it('con algo cobrado no cambia el precio ni las expensas, y no deja ese mes afuera', () => {
    const c = contrato('a', { pagos: [pago('p', '2026-10')], expensas: [{ desde: '2026-09', monto: 50 }] })
    const e = f({ inicio: '2026-09-01', precio: 9, expensas: 9 })
    expect(datosDeForm(e, hoy, () => 'x', c)).toMatchObject({ precios: c.datos.precios, expensas: c.datos.expensas, pagos: c.datos.pagos })
    expect(datosDeForm({ ...e, inicio: '2026-08-01' }, hoy, () => 'x', c).expensas).toEqual([{ desde: '2026-08', monto: 50 }])
    expect(datosDeForm(e, hoy, () => 'x').expensas).toEqual([{ desde: '2026-09', monto: 9 }])
    expect(problemaDeContrato({ ...e, inicio: '2026-11-01' }, [c], hoy, c)).toContain('Ya cobraste octubre 2026')
    expect(problemaDeContrato({ ...e, fin: '2026-10-01' }, [c], hoy, c)).toContain('Ya cobraste octubre 2026')
    expect(cobradosAfuera(c.datos.pagos, '2026-09-01', '2026-10-02')).toEqual([])
  })
  it('corregir el teléfono no vuelve a mirar el lugar', () => {
    const c = contrato('a'), otro = contrato('b', { inicio: '2027-01-01' })
    expect(problemaDeContrato(f({ inicio: '2026-09-01' }), [c, otro], hoy, c)).toBeNull()
  })
})

describe('el recibo', () => {
  const d = datos({ inquilino: '<img src=x onerror=alert(1)>', documento: '"20"', pagos: [pago('a', '2026-09', 400), pago('b', '2026-09', 600)] })
  it('dice lo que faltaba después de ese pago', () => {
    expect(filasDeRecibo(d, 'Cochera 1', 'a').at(-1)?.[1]).toBe('Faltan $600')
    expect(filasDeRecibo(d, 'Cochera 1', 'b').at(-1)?.[1]).toBe('Queda pagado entero')
    expect(filasDeRecibo(d, 'Cochera 1', 'zz')).toEqual([])
  })
  it('escapa todo y aclara que no es una factura', () => {
    const h = reciboHtml({ nombre: '</title><script>x</script>', direccion: 'A & B', telefono: '' }, filasDeRecibo(d, '<b>Cochera</b>', 'a'))
    expect(h).not.toMatch(/<img|<script|<b>/)
    expect(h).toContain('A &amp; B')
    expect(h).toContain('No es una factura')
  })
})

describe('las pantallas se dibujan', () => {
  it.each(['depto-mes', 'cochera', 'oficina-mes'])('%s', rubro => {
    const n = negocioDeEjemplo(rubro)
    const regs = registrosDeEjemplo(n.rubro)
    const html = renderToStaticMarkup(<Contratos {...props(n, regs)} />)
    expect(html).toContain('Te deben')
    expect(html).toContain('Cobrado este mes')
    const c = regs.find(r => r.tipo === 'contrato') as unknown as Registro<'contrato'>
    const base = { negocio: n, lugar: 'X', onCerrar: () => {}, cambiar: nada, contrato: c }
    expect(renderToStaticMarkup(<CobrarMes {...base} onCobrado={() => {}} />)).toContain('Qué mes')
    const ficha = (x: typeof c) => renderToStaticMarkup(<Ficha {...base} contrato={x} contratos={[x]} borrar={nada} onCobrar={() => {}} onRecibo={() => {}} onEditar={() => {}} onExpensas={() => {}} onTerminar={() => {}} />)
    expect(ficha(c)).toContain(': Pagada')
    // Al día, se abre en el último mes que pagó: ahí están el recibo y deshacer.
    const alDia = { ...c, datos: cuotasDe(c.datos, HOY).filter(q => q.falta > 0).reduce((d, q) => conPago(d, { id: q.periodo, periodo: q.periodo, monto: q.falta, metodo: 'EFECTIVO', fecha: HOY }), c.datos) }
    expect(ficha(alDia)).toContain('Deshacer')
    expect(renderToStaticMarkup(<Recibo negocio={n} lugar="X" onCerrar={() => {}} datos={c.datos} pagoId={c.datos.pagos[0].id} />)).toContain('No es una factura')
    expect(renderToStaticMarkup(<CambiarExpensas {...base} />)).toContain('Expensas por mes')
    const form = renderToStaticMarkup(<FormularioContrato negocio={n} contratos={[]} onCerrar={() => {}} crear={nada} cambiar={nada} />)
    expect(form.includes('Garante')).toBe(rubro === 'depto-mes')
    expect(form.includes('Patente')).toBe(rubro === 'cochera')
  })
  it('terminar avisa la deuda y no la marca cobrada', () => {
    const n = negocioDeEjemplo('cochera')
    const html = renderToStaticMarkup(<TerminarContrato negocio={n} lugar="X" onCerrar={() => {}} cambiar={nada} contrato={contrato('a', { inicio: `${HOY.slice(0, 7)}-01` })} />)
    expect(html).toContain('Queda debiendo $1.000')
    expect(html).toContain('No se marca como cobrado')
  })
  it('vacía', () => expect(renderToStaticMarkup(<Contratos {...props(negocioDeEjemplo('cochera'), [])} />)).toContain('Todavía no hay contratos'))
})
