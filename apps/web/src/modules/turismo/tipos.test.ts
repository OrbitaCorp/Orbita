import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { StorefrontConfigResponse } from '@/lib/storefront/api'
import {
  PLANTILLAS_TURISMO,
  esRubroTurismo,
  fondoFuerte,
  temaDelNegocio,
  esPlantillaTurismo,
  obtenerPlantillaTurismo,
  textoPrecioTurismo,
  urlWhatsappMensaje,
  mensajeWhatsappDestino,
  mensajeWhatsappCotizador,
  leerConfigTurismo,
  serializarConfigTurismo,
  mensajeWhatsappChofer,
  leerFlotaTurismo,
  leerFlotaDeSecciones,
  serializarFlotaTurismo,
  leerDatosDestino,
  specsDeDestino,
  DIFERENCIALES_DEFAULT,
  MAX_VEHICULOS_TURISMO,
  horarioDelNegocio,
  limpiarTelefonoWhatsapp,
  telefonoCompleto,
  telefonoLegible,
  tituloDestino,
  urlLlamar,
} from './tipos'
import { crearTraductor } from './idiomas'
import { contraste } from '@/lib/storefront/primarioTema'
import { lugaresDelMosaico } from './storefront/DestinosDiseno'

describe('Rubro Turismo — tipos, 10 plantillas y helpers', () => {
  it('define 10 plantillas distintas con ids únicos', () => {
    expect(PLANTILLAS_TURISMO).toHaveLength(10)
    const ids = new Set(PLANTILLAS_TURISMO.map((p) => p.id))
    expect(ids.size).toBe(10)
    for (const p of PLANTILLAS_TURISMO) {
      expect(esPlantillaTurismo(p.id)).toBe(true)
    }
    expect(esPlantillaTurismo('vidriera')).toBe(false)
    expect(obtenerPlantillaTurismo('inexistente').id).toBe('turismo-selva')
  })

  // La API solo acepta las de su lista (TURISMO_HOME_TEMPLATES) y Orbi manda por WhatsApp los links de las de su
  // catálogo (whatsapp-dueno-disenos.ts): si una se queda afuera, el panel la ofrece y la API la rechaza.
  it('coinciden con la lista de la API y con el catálogo de Orbi por WhatsApp', () => {
    const leer = (ruta: string) => readFileSync(fileURLToPath(new URL(ruta, import.meta.url)), 'utf8')
    const dto = leer('../../../../api/src/businesses/dto/set-home-template.dto.ts')
    const m = dto.match(/TURISMO_HOME_TEMPLATES = \[([^\]]*)\]/)
    expect(m).not.toBeNull()
    const api = [...m![1].matchAll(/'(turismo-[a-z]+)'/g)].map((x) => x[1])
    expect(api).toEqual(PLANTILLAS_TURISMO.map((p) => p.id))
    const catalogo = leer('../../../../api/src/whatsapp/whatsapp-dueno-disenos.ts')
    for (const p of PLANTILLAS_TURISMO) expect(catalogo, p.id).toContain(`id: '${p.id}', nombre: '${p.nombre}'`)
  })

  it('cada plantilla tiene su propia foto de portada, y todas son de Misiones', () => {
    const fotos = PLANTILLAS_TURISMO.flatMap((p) => [p.heroDefaultImg, p.sobreDefaultImg])
    expect(new Set(fotos).size).toBe(fotos.length)
    // Las de Misiones van con el prefijo mis-; las dos de antes también son de la provincia.
    for (const f of fotos) expect(f).toMatch(/^\/plantillas-turismo\/(mis-[a-z-]+|cataratas-hero|triple-frontera)\.jpg$/)
  })

  // Pasó: eran diez nombres sobre cuatro diseños, y lo único que cambiaba era el color, la letra y la foto.
  it('ninguna repite la portada ni la forma de mostrar los destinos de otra', () => {
    const portadas = PLANTILLAS_TURISMO.map((p) => p.diseno.portada)
    const destinos = PLANTILLAS_TURISMO.map((p) => p.diseno.destinos)
    expect(new Set(portadas).size).toBe(PLANTILLAS_TURISMO.length)
    expect(new Set(destinos).size).toBe(PLANTILLAS_TURISMO.length)
    expect(new Set(PLANTILLAS_TURISMO.map((p) => p.diseno.orden.join())).size).toBeGreaterThanOrEqual(8)
  })

  it('todas muestran todas las secciones, y el cotizador una sola vez', () => {
    for (const { id, diseno } of PLANTILLAS_TURISMO) {
      const enPortada = diseno.portada === 'formulario' || diseno.portada === 'marco'
      const esperadas = ['blog', 'choferes', ...(enPortada ? [] : ['cotizador']), 'destinos', 'nosotros', 'opiniones', 'vehiculos']
      expect([...diseno.orden].sort(), id).toEqual(esperadas)
    }
  })

  it('el texto blanco del pie y las franjas se lee con cualquier color del negocio', () => {
    for (const p of PLANTILLAS_TURISMO) {
      for (const color of [null, '#FDE047', '#A7F3D0', '#1D4ED8']) {
        expect(contraste(fondoFuerte(temaDelNegocio(p.id, color)), '#FFFFFF'), `${p.id} ${color}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('el mosaico de destinos nunca deja un hueco', () => {
    for (let n = 1; n <= 40; n++) {
      const lugares = lugaresDelMosaico(n)
      expect(lugares).toHaveLength(n)
      expect(lugares.reduce((suma, [c, f]) => suma + c * f, 0) % 4, String(n)).toBe(0)
    }
  })

  it('detecta el rubro turismo sin importar mayúsculas', () => {
    expect(esRubroTurismo('turismo')).toBe(true)
    expect(esRubroTurismo('Turismo')).toBe(true)
    expect(esRubroTurismo('tienda')).toBe(false)
    expect(esRubroTurismo(undefined)).toBe(false)
  })

  it('formatea precio estimado o consulta por WhatsApp según corresponda', () => {
    expect(textoPrecioTurismo(0)).toEqual({ tienePrecio: false, etiqueta: 'A consultar por WhatsApp' })
    const conPrecio = textoPrecioTurismo(25000)
    expect(conPrecio.tienePrecio).toBe(true)
    expect(conPrecio.etiqueta).toContain('25.000')
  })

  it('arma links de WhatsApp limpios para destinos y cotizador', () => {
    const msgDest = mensajeWhatsappDestino('Cataratas del Iguazú', 30000)
    expect(msgDest).toContain('Cataratas del Iguazú')
    expect(msgDest).toContain('30.000')

    const msgCot = mensajeWhatsappCotizador({
      origen: 'Aeropuerto IGR',
      destino: 'Hotel Cataratas',
      fecha: '2026-12-20',
      pasajeros: '3 a 4 personas',
    })
    expect(msgCot).toContain('Aeropuerto IGR')
    expect(msgCot).toContain('Hotel Cataratas')
    expect(msgCot).toContain('3 a 4 personas')

    const url = urlWhatsappMensaje('+54 9 3757 55-0139', msgCot)
    expect(url).toMatch(/^https:\/\/wa\.me\/5493757550139\?text=/)
    expect(urlWhatsappMensaje('', msgCot)).toBeNull()
  })

  it('serializa y vuelve a leer la configuración de Turismo sin perder datos', () => {
    const base = leerConfigTurismo(null)
    const modificado = {
      ...base,
      heroTitulo: 'Traslados en Puerto Iguazú',
      mostrarCotizador: false,
      experienciaBadge: '+10 años de experiencia',
    }
    const secciones = serializarConfigTurismo({ otra: { x: '1' } }, modificado)
    expect(secciones.otra).toEqual({ x: '1' })
    expect(secciones.turismoHero.titulo).toBe('Traslados en Puerto Iguazú')
    expect(secciones.turismoCotizador.activo).toBe('false')
    expect(secciones.turismoSobreMi.badge).toBe('+10 años de experiencia')
    expect(secciones.turismoChoferes.activo).toBe('false')
  })

  it('serializa y lee choferes opcionales purgando los eliminados', () => {
    const base = leerConfigTurismo(null)
    expect(base.mostrarChoferes).toBe(false)
    expect(base.choferes).toEqual([])

    const conDos = {
      ...base,
      mostrarChoferes: true,
      choferesTitulo: 'Nuestros choferes',
      choferes: [
        {
          id: 'c1',
          nombre: 'Chófer 01 — Damaris',
          vehiculo: 'Chevrolet Spin blanco · A/C',
          descripcion: 'Puntual y conocedora de Iguazú.',
          foto: 'https://img.test/damaris.jpg',
          whatsapp: '5493757367481',
          idiomas: 'Español / Portugués',
        },
        {
          id: 'c2',
          nombre: 'Chófer 02 — Lucas',
          vehiculo: 'Toyota Corolla',
          descripcion: 'Traslados ejecutivos.',
          foto: 'https://img.test/lucas.jpg',
          whatsapp: '',
          idiomas: '',
        },
      ],
    }

    const sec1 = serializarConfigTurismo({ turismoChofer_5: { id: 'viejo', nombre: 'Viejo' } }, conDos)
    expect(sec1.turismoChoferes.activo).toBe('true')
    expect(sec1.turismoChoferes.cantidad).toBe('2')
    expect(sec1.turismoChofer_0.nombre).toBe('Chófer 01 — Damaris')
    expect(sec1.turismoChofer_1.nombre).toBe('Chófer 02 — Lucas')
    expect(sec1.turismoChofer_5).toBeUndefined()

    const leido = leerConfigTurismo({
      business: { id: 'b', name: 'Destino Iguazú', subdomain: 'destino-iguazu', mode: 'SHOWCASE', industry: 'turismo', isActive: true, isPaused: false },
      appearance: { homeTemplateData: { secciones: sec1 } },
    } as never)
    expect(leido.mostrarChoferes).toBe(true)
    expect(leido.choferes).toHaveLength(2)
    expect(leido.choferes[0].vehiculo).toBe('Chevrolet Spin blanco · A/C')

    const msg = mensajeWhatsappChofer('Chófer 01 — Damaris', 'Chevrolet Spin blanco')
    expect(msg).toContain('Chófer 01 — Damaris')
    expect(msg).toContain('Chevrolet Spin blanco')
  })
})

describe('Traslados — llamar, flota y datos del viaje', () => {
  it('arma el link para llamar y lo muestra como lo lee una persona', () => {
    expect(urlLlamar('+54 9 3757 12-3456')).toBe('tel:+5493757123456')
    expect(urlLlamar('')).toBeNull()
    expect(urlLlamar('123')).toBeNull()
    expect(telefonoLegible('5493757123456')).toBe('3757 12-3456')
    expect(telefonoLegible('5491122334455')).toBe('11 2233-4455')
    expect(telefonoLegible('5493764123456')).toBe('376 412-3456')
    expect(telefonoLegible('5545999887766')).toBe('+5545999887766')
  })

  it.each([
    '3757 55-0139', '03757 55-0139', '03757 15 55-0139', '3757 15550139', '+54 3757 550139', '+54 9 3757 55-0139', '5493757550139', '005493757550139', '543757550139',
  ])('«%s» abre el mismo chat', (escrito) => {
    expect(limpiarTelefonoWhatsapp(escrito)).toBe('5493757550139')
    expect(telefonoCompleto(escrito)).toBe(true)
  })

  it('entiende áreas de 2 y 3 cifras y no toca los de otro país', () => {
    expect(limpiarTelefonoWhatsapp('011 15 2233-4455')).toBe('5491122334455')
    expect(limpiarTelefonoWhatsapp('0376 15 412-3456')).toBe('5493764123456')
    expect(limpiarTelefonoWhatsapp('+55 45 99988-7766')).toBe('5545999887766')
    expect(limpiarTelefonoWhatsapp('+1 305 555 0199')).toBe('13055550199')
    expect(limpiarTelefonoWhatsapp('+595 981 123456')).toBe('595981123456')
    expect(['+55 45 99988-7766', '+595 981 123456'].every(telefonoCompleto)).toBe(true)
  })

  it('un número a medias se nota antes de guardarlo', () => {
    for (const mal of ['', '55-0139', '15 55-0139', '54937576145', '+54 9 3757 55013999']) expect(telefonoCompleto(mal)).toBe(false)
  })

  it('no muestra el horario que se completaba solo', () => {
    expect(horarioDelNegocio('Todos los días · 24 hs')).toBe('')
    expect(horarioDelNegocio(' Todos los días de 6 a 22 ')).toBe('Todos los días de 6 a 22')
    expect(horarioDelNegocio(null)).toBe('')
  })

  it('titula el destino como lo busca la gente, sin repetir «traslado»', () => {
    expect(tituloDestino('Cataratas del Iguazú')).toBe('Traslado a Cataratas del Iguazú')
    expect(tituloDestino('Traslado al aeropuerto')).toBe('Traslado al aeropuerto')
    expect(tituloDestino('Excursión a San Ignacio')).toBe('Excursión a San Ignacio')
  })

  it('lee la flota, saltea los vacíos y no la borra al guardar Mi Página', () => {
    const secciones = {
      turismoVehiculo_0: { nombre: ' Spin ', foto: 'a.jpg', pasajeros: '6', valijas: 'x', aire: 'true' },
      turismoVehiculo_1: { nombre: '', foto: '' },
    }
    const config = { appearance: { homeTemplateData: { secciones } } } as unknown as StorefrontConfigResponse
    expect(leerFlotaTurismo(config)).toEqual([
      { id: 'vehiculo-1', nombre: 'Spin', foto: 'a.jpg', foto2: '', pasajeros: 6, valijas: 0, aire: true, detalle: '' },
    ])
    expect(leerFlotaTurismo(null)).toEqual([])
    expect(serializarConfigTurismo(secciones, leerConfigTurismo(config)).turismoVehiculo_0).toEqual(secciones.turismoVehiculo_0)
  })

  it('el mensaje lleva día, hora y tipo de viaje, y no inventa el destino', () => {
    const msg = mensajeWhatsappCotizador({ destino: 'Cataratas', fecha: '2027-01-15', hora: '08:30', idaYVuelta: true })
    expect(msg).toContain('• Fecha estimada: 15/01/2027')
    expect(msg).toContain('• Hora: 08:30')
    expect(msg).toContain('• Viaje: ida y vuelta')
    expect(mensajeWhatsappCotizador({ destino: '', pasajeros: '2 personas' })).not.toContain('Destino')
    expect(msg).not.toContain('Valijas')
    const conTodo = mensajeWhatsappCotizador({ destino: 'Cataratas', valijas: '3', notas: 'Vuelo AR1720, silla de bebé' }, crearTraductor('en'))
    expect(conTodo).toContain('• Suitcases: 3')
    expect(conTodo).toContain('• Details: Vuelo AR1720, silla de bebé')
  })

  it('los textos de fábrica no prometen nada del servicio', () => {
    const c = leerConfigTurismo(null)
    const todo = [c.heroEtiqueta, c.heroTitulo, c.heroSubtitulo, c.cotizadorTitulo, c.sobreTitulo, c.sobreTexto, c.experienciaBadge, c.choferesSubtitulo, ...DIFERENCIALES_DEFAULT.flatMap((d) => [d.titulo, d.texto])].join(' ')
    expect(todo).not.toMatch(/puntual|garantiz|segur|cómod|habilit|24\/7|aire acondicionado|experiencia|sin apuro/i)
  })

  it('un texto de fábrica viejo que quedó guardado se toma como vacío, y lo que escribió el dueño se respeta', () => {
    const conSecciones = (secciones: Record<string, Record<string, string>>) =>
      leerConfigTurismo({ appearance: { homeTemplateData: { secciones } } } as unknown as StorefrontConfigResponse)
    const viejo = conSecciones({
      turismoHero: { etiqueta: 'Traslados seguros y a medida', titulo: 'Viajá cómodo y seguro con Remises Sol' },
      turismoSobreMi: { badge: 'Atención personalizada' },
      turismoDiferenciales: { t0: 'Puntualidad garantizada', d0: 'Salimos a horario.' },
    })
    expect(viejo.heroEtiqueta).toBe('Traslados')
    expect(viejo.heroTitulo).not.toContain('seguro')
    expect(viejo.experienciaBadge).toBe('')
    expect(viejo.diferenciales[0]).toEqual({ titulo: DIFERENCIALES_DEFAULT[0].titulo, texto: 'Salimos a horario.' })
    expect(conSecciones({ turismoHero: { titulo: 'Viajá seguro a Cataratas' } }).heroTitulo).toBe('Viajá seguro a Cataratas')
  })

  it('guarda la flota sin tocar lo demás, saca los borrados y respeta el máximo', () => {
    const auto = (i: number) => ({ id: `v${i}`, nombre: `Auto ${i}`, foto: '', foto2: '', pasajeros: 4, valijas: 0, aire: i === 0, detalle: '' })
    const antes = { turismoHero: { titulo: 'Hola' }, turismoChofer_0: { id: 'c', nombre: 'Ana' }, turismoVehiculo_4: { id: 'viejo', nombre: 'Viejo' } }
    const sec = serializarFlotaTurismo(antes, [auto(0), auto(1)])
    expect(sec.turismoHero).toEqual({ titulo: 'Hola' })
    expect(sec.turismoChofer_0.nombre).toBe('Ana')
    expect(sec.turismoVehiculo_4).toBeUndefined()
    expect(leerFlotaDeSecciones(sec)).toEqual([auto(0), auto(1)])
    expect(leerFlotaDeSecciones(serializarFlotaTurismo({}, Array.from({ length: 20 }, (_, i) => auto(i))))).toHaveLength(MAX_VEHICULOS_TURISMO)
  })

  it('la API deja guardar una página con todo cargado', () => {
    const dto = readFileSync(fileURLToPath(new URL('../../../../api/src/businesses/dto/home-template-data.dto.ts', import.meta.url)), 'utf8')
    const tope = Number(dto.match(/MAX_SECCIONES = (\d+)/)?.[1])
    const base = leerConfigTurismo(null)
    const choferes = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, nombre: `Chofer ${i}`, vehiculo: '', descripcion: '', foto: '', whatsapp: '', idiomas: '' }))
    const flota = Array.from({ length: MAX_VEHICULOS_TURISMO }, (_, i) => ({ id: `v${i}`, nombre: `Auto ${i}`, foto: '', foto2: '', pasajeros: 4, valijas: 0, aire: false, detalle: '' }))
    const sec = serializarFlotaTurismo(serializarConfigTurismo({}, { ...base, mostrarChoferes: true, choferes }), flota)
    expect(Object.keys(sec).length).toBeLessThanOrEqual(tope)
  })

  it('los datos del destino van y vuelven, sin perder las características que cargó Orbi', () => {
    const specs = [
      { label: 'Idioma', value: 'Español' },
      { label: 'Distancia', value: '18 km' },
      { label: 'Tiempo de viaje', value: '25 minutos' },
      { label: 'Incluye', value: 'Ida y vuelta' },
      { label: 'Incluye', value: 'Estacionamiento' },
      { label: 'Antes de viajar', value: 'La entrada se paga aparte' },
    ]
    const d = leerDatosDestino(specs)
    expect(d).toEqual({ distancia: '18 km', tiempo: '25 minutos', incluye: ['Ida y vuelta', 'Estacionamiento'], antes: ['La entrada se paga aparte'], otros: [specs[0]] })
    expect(specsDeDestino(d)).toEqual([...specs.slice(1), specs[0]])
    expect(specsDeDestino({ ...leerDatosDestino(), incluye: ['', '  '] })).toEqual([])
  })
})
