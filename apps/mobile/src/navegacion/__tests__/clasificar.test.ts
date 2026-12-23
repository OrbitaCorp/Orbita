import { describe, expect, it } from 'vitest'
import { clasificar, esDelEquipo, esDeOrbita, esLaEntrada, type Reglas } from '../clasificar'
import { partirUrl } from '../url'

// La app es del equipo de Órbita: adentro se ve el superadmin y nada más. El
// panel de un negocio, su tienda y su login van al navegador de la app.

const produccion: Reglas = { hostDeLaWeb: 'www.orbita.site', dominioRaiz: 'orbita.site', hostsDeLaApi: [] }
const staging: Reglas = { hostDeLaWeb: 'caudaliguazu.com.ar', dominioRaiz: 'caudaliguazu.com.ar', hostsDeLaApi: ['orbita-api-staging-abc.a.run.app'] }
const local: Reglas = { hostDeLaWeb: 'localhost:3001', dominioRaiz: 'localhost', hostsDeLaApi: ['localhost:3000'] }

const en = (url: string, reglas = produccion) => clasificar(url, reglas)

describe('partirUrl()', () => {
  it('separa esquema, host, puerto, ruta y consulta', () => {
    expect(partirUrl('https://Tienda.Orbita.site:8443/admin/ventas?x=1#y')).toEqual({ esquema: 'https', host: 'tienda.orbita.site', puerto: '8443', ruta: '/admin/ventas', consulta: '?x=1' })
    expect(partirUrl('https://orbita.site')).toEqual({ esquema: 'https', host: 'orbita.site', puerto: '', ruta: '/', consulta: '' })
  })

  it('lee las que no tienen host', () => {
    expect(partirUrl('tel:+543764000000')).toEqual({ esquema: 'tel', host: '', puerto: '', ruta: '+543764000000', consulta: '' })
    expect(partirUrl('about:blank')?.esquema).toBe('about')
  })

  it('el host es lo que sigue al último arroba', () => {
    expect(partirUrl('https://orbita.site@otro.com/admin')?.host).toBe('otro.com')
    expect(partirUrl('https://orbita.site:clave@otro.com/admin')?.host).toBe('otro.com')
  })

  it('rechaza lo que no se puede leer con seguridad', () => {
    expect(partirUrl('https://otro.com\\@orbita.site/admin')).toBeNull()
    expect(partirUrl('https://orbita.site/ad\nmin')).toBeNull()
    expect(partirUrl('https:///admin')).toBeNull()
    expect(partirUrl('sin esquema')).toBeNull()
    expect(partirUrl('')).toBeNull()
    expect(partirUrl(null)).toBeNull()
  })
})

describe('clasificar(): el dominio de Órbita', () => {
  it('la entrada de la app se abre adentro', () => {
    expect(en('https://www.orbita.site/app')).toBe('vista')
    expect(en('https://orbita.site/app')).toBe('vista')
    expect(en('https://www.orbita.site/app/')).toBe('vista')
  })

  it('el superadmin se abre adentro', () => {
    expect(en('https://www.orbita.site/superadmin')).toBe('vista')
    expect(en('https://www.orbita.site/superadmin/negocios/123')).toBe('vista')
    expect(en('https://orbita.site/superadmin?seccion=sitio')).toBe('vista')
  })

  it('el login común vuelve a la entrada de la app (sesión vencida o cerrada): nunca se muestra', () => {
    expect(en('https://orbita.site/login')).toBe('entrada')
    expect(en('https://www.orbita.site/login?x=1')).toBe('entrada')
  })

  it('recuperar la contraseña se abre adentro', () => {
    expect(en('https://www.orbita.site/forgot-password')).toBe('vista')
    expect(en('https://www.orbita.site/restablecer-contrasena?token=abc')).toBe('vista')
  })

  it('lo que es de los clientes no existe en la app: el panel de un negocio, las invitaciones, el alta', () => {
    // Sin subdominios (o en el dominio raíz), el panel de un negocio cuelga de estas rutas.
    expect(en('https://www.orbita.site/admin/952a841c/ventas/dashboard')).toBe('entrada')
    expect(en('https://www.orbita.site/panel')).toBe('entrada')
    expect(en('https://www.orbita.site/panel/turnos')).toBe('entrada')
    expect(en('https://www.orbita.site/aceptar-invitacion?token=abc')).toBe('entrada')
    expect(en('https://www.orbita.site/activar/abc')).toBe('entrada')
    expect(en('https://www.orbita.site/onboarding/rubro')).toBe('entrada')
  })

  it('la portada y los planes tampoco', () => {
    expect(en('https://www.orbita.site/')).toBe('entrada')
    expect(en('https://orbita.site')).toBe('entrada')
    expect(en('https://www.orbita.site/planes')).toBe('entrada')
    expect(en('https://www.orbita.site/registro')).toBe('entrada')
  })

  it('los legales se leen en el navegador de la app', () => {
    expect(en('https://www.orbita.site/terminos')).toBe('navegador')
    expect(en('https://www.orbita.site/privacidad')).toBe('navegador')
  })

  it('una ruta que solo empieza parecido no es la misma', () => {
    expect(en('https://www.orbita.site/superadministracion')).toBe('entrada')
    expect(en('https://www.orbita.site/apple')).toBe('entrada')
    expect(en('https://www.orbita.site/login-raro')).toBe('entrada')
  })
})

describe('clasificar(): el subdominio de un negocio', () => {
  it('su panel no se abre adentro, sea del rubro que sea: va al navegador de la app', () => {
    expect(en('https://mitienda.orbita.site/panel')).toBe('navegador')
    expect(en('https://mitienda.orbita.site/admin/ventas/dashboard')).toBe('navegador')
    expect(en('https://mibarberia.orbita.site/panel/turnos')).toBe('navegador')
    expect(en('https://micancha.orbita.site/panel/alquileres?x=1')).toBe('navegador')
    expect(en('https://www.mitienda.orbita.site/admin/ventas/pedidos')).toBe('navegador')
  })

  it('su tienda y su login, también (el link de la ficha de un negocio en el superadmin)', () => {
    expect(en('https://mitienda.orbita.site/')).toBe('navegador')
    expect(en('https://mitienda.orbita.site/producto/remera-azul')).toBe('navegador')
    expect(en('https://mitienda.orbita.site/login')).toBe('navegador')
    expect(en('https://mitienda.orbita.site/reserva')).toBe('navegador')
  })

  it('ni siquiera lo que en el dominio de Órbita sí se abre adentro', () => {
    expect(en('https://mitienda.orbita.site/app')).toBe('navegador')
    expect(en('https://mitienda.orbita.site/superadmin')).toBe('navegador')
    expect(en('https://mitienda.orbita.site/api/auth/refresh')).toBe('navegador')
  })

  it('un dominio propio de un negocio es un sitio de afuera', () => {
    expect(en('https://tefaltacalleok.com/')).toBe('navegador')
    expect(en('https://tefaltacalleok.com/admin/ventas/dashboard')).toBe('navegador')
  })
})

describe('clasificar(): no dejarse engañar por el host', () => {
  it('un dominio que termina parecido no es Órbita', () => {
    expect(en('https://orbita.site.otro.com/superadmin')).toBe('navegador')
    expect(en('https://noesorbita.site/superadmin')).toBe('navegador')
    expect(en('https://www.orbita.site.otro.com/app')).toBe('navegador')
  })

  it('usuario y contraseña en la URL no cambian de quién es', () => {
    expect(en('https://www.orbita.site@otro.com/app')).toBe('navegador')
    expect(en('https://otro.com@www.orbita.site/app')).toBe('vista')
  })

  it('otro puerto no es la web', () => {
    expect(en('https://www.orbita.site:8443/app')).toBe('navegador')
    expect(en('https://www.orbita.site:8443/superadmin')).toBe('navegador')
  })

  it('lo que no se puede leer no se abre', () => {
    expect(en('https://otro.com\\@www.orbita.site/app')).toBe('ignorar')
    expect(en('')).toBe('ignorar')
    expect(en('cualquier cosa')).toBe('ignorar')
  })

  it('nunca se navega a un archivo del teléfono', () => {
    expect(en('file:///data/data/site.orbita.app/files/x.html')).toBe('ignorar')
    expect(en('content://media/external/file/1')).toBe('ignorar')
  })
})

describe('clasificar(): la API', () => {
  it('api.<dominio> se permite (descargas y redirecciones)', () => {
    expect(en('https://api.orbita.site/api/v1/exportar.csv')).toBe('vista')
  })

  it('la API en otro host se permite si está declarada', () => {
    expect(en('https://orbita-api-staging-abc.a.run.app/api/v1/x', staging)).toBe('vista')
    expect(en('https://orbita-api-staging-abc.a.run.app/api/v1/x', produccion)).toBe('navegador')
  })
})

describe('clasificar(): sitios de afuera', () => {
  it('llamar, escribir y mandar un mail se le pasan al teléfono', () => {
    expect(en('tel:+543764000000')).toBe('sistema')
    expect(en('mailto:hola@ejemplo.com')).toBe('sistema')
    expect(en('sms:+543764000000')).toBe('sistema')
    expect(en('whatsapp://send?phone=543764000000')).toBe('sistema')
    expect(en('intent://send/#Intent;scheme=whatsapp;end')).toBe('sistema')
  })

  it('los sitios que tienen app se le pasan al teléfono', () => {
    expect(en('https://wa.me/543764000000?text=hola')).toBe('sistema')
    expect(en('https://api.whatsapp.com/send?phone=543764000000')).toBe('sistema')
    expect(en('https://www.instagram.com/tefaltacalle')).toBe('sistema')
    expect(en('https://maps.app.goo.gl/abc')).toBe('sistema')
  })

  it('conectar una cuenta es un trámite web aunque el sitio tenga app', () => {
    expect(en('https://www.instagram.com/oauth/authorize?client_id=1')).toBe('navegador')
    expect(en('https://www.tiktok.com/v2/auth/authorize/?client_key=1')).toBe('navegador')
    expect(en('https://www.facebook.com/v19.0/dialog/oauth?client_id=1')).toBe('navegador')
  })

  it('cualquier otro sitio va al navegador de la app, Mercado Pago incluido', () => {
    expect(en('https://www.google.com/search?q=orbita')).toBe('navegador')
    expect(en('http://sitio-sin-cifrar.com/')).toBe('navegador')
    expect(en('https://www.mercadopago.com.ar/activities/123')).toBe('navegador')
    // El equipo no paga planes desde la app: un link de suscripción es un sitio más.
    expect(en('https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_plan_id=2c93')).toBe('navegador')
  })

  it('las páginas que arma la propia página siguen adentro', () => {
    expect(en('about:blank')).toBe('vista')
    expect(en('blob:https://www.orbita.site/1b2c')).toBe('vista')
  })
})

describe('clasificar(): desarrollo local y staging', () => {
  it('local: la web en localhost con su puerto', () => {
    expect(en('http://localhost:3001/app', local)).toBe('vista')
    expect(en('http://localhost:3001/superadmin', local)).toBe('vista')
    expect(en('http://localhost:3001/login', local)).toBe('entrada')
    // Sin subdominios, el panel de un negocio y su tienda viven en rutas del mismo host.
    expect(en('http://localhost:3001/admin/952a841c/ventas/dashboard', local)).toBe('entrada')
    expect(en('http://localhost:3001/tienda/negocio', local)).toBe('navegador')
    expect(en('http://localhost:3000/api/v1/x', local)).toBe('vista')
    // Otro puerto del mismo equipo no es la web.
    expect(en('http://localhost:8081/app', local)).toBe('navegador')
  })

  it('staging: otro dominio raíz, mismas reglas', () => {
    expect(en('https://caudaliguazu.com.ar/app', staging)).toBe('vista')
    expect(en('https://caudaliguazu.com.ar/superadmin', staging)).toBe('vista')
    expect(en('https://prueba.caudaliguazu.com.ar/admin/ventas/dashboard', staging)).toBe('navegador')
    expect(en('https://prueba.caudaliguazu.com.ar/', staging)).toBe('navegador')
    // Producción, vista desde la app de staging, es un sitio de afuera.
    expect(en('https://www.orbita.site/superadmin', staging)).toBe('navegador')
  })
})

describe('esDeOrbita()', () => {
  it('alcanza con el origen (así llegan los mensajes en Android)', () => {
    expect(esDeOrbita('https://www.orbita.site', produccion)).toBe(true)
    expect(esDeOrbita('https://orbita.site/superadmin', produccion)).toBe(true)
    expect(esDeOrbita('http://localhost:3001', local)).toBe(true)
  })

  it('el subdominio de un negocio no manda mensajes: sus páginas no se abren adentro', () => {
    expect(esDeOrbita('https://mitienda.orbita.site', produccion)).toBe(false)
    expect(esDeOrbita('https://mitienda.orbita.site/admin/ventas', produccion)).toBe(false)
  })

  it('ni la API ni un sitio de afuera', () => {
    expect(esDeOrbita('https://api.orbita.site', produccion)).toBe(false)
    expect(esDeOrbita('https://www.youtube.com', produccion)).toBe(false)
    expect(esDeOrbita('about:blank', produccion)).toBe(false)
    expect(esDeOrbita('null', produccion)).toBe(false)
  })
})

describe('esLaEntrada()', () => {
  it('la entrada es /app, en el dominio de Órbita', () => {
    expect(esLaEntrada('https://www.orbita.site/app', produccion)).toBe(true)
    expect(esLaEntrada('https://www.orbita.site/app/', produccion)).toBe(true)
    expect(esLaEntrada('http://localhost:3001/app', local)).toBe(true)
  })

  it('el login común no hace de entrada, ni el /app de un negocio', () => {
    expect(esLaEntrada('https://www.orbita.site/login', produccion)).toBe(false)
    expect(esLaEntrada('https://mitienda.orbita.site/app', produccion)).toBe(false)
    expect(esLaEntrada('https://www.orbita.site/superadmin', produccion)).toBe(false)
  })
})

describe('esDelEquipo()', () => {
  it('el superadmin y sus pantallas: lo que la app muestra, detrás de la huella', () => {
    expect(esDelEquipo('https://www.orbita.site/superadmin', produccion)).toBe(true)
    expect(esDelEquipo('https://orbita.site/superadmin?seccion=negocios', produccion)).toBe(true)
    expect(esDelEquipo('https://www.orbita.site/superadmin/negocios/b1', produccion)).toBe(true)
    expect(esDelEquipo('http://localhost:3001/superadmin/', local)).toBe(true)
  })

  it('el panel de un negocio y la entrada no; tampoco algo que solo se le parece', () => {
    expect(esDelEquipo('https://mitienda.orbita.site/admin/ventas/dashboard', produccion)).toBe(false)
    expect(esDelEquipo('https://www.orbita.site/admin/b1/ventas/dashboard', produccion)).toBe(false)
    expect(esDelEquipo('https://www.orbita.site/app', produccion)).toBe(false)
    expect(esDelEquipo('https://www.orbita.site/superadministracion', produccion)).toBe(false)
    // "superadmin" en el subdominio de un negocio no es el de Órbita.
    expect(esDelEquipo('https://mitienda.orbita.site/superadmin', produccion)).toBe(false)
    expect(esDelEquipo('https://otro.com/superadmin', produccion)).toBe(false)
    expect(esDelEquipo('https://api.orbita.site/superadmin', produccion)).toBe(false)
    expect(esDelEquipo('no es una url', produccion)).toBe(false)
  })
})
