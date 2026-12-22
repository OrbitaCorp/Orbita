import { describe, expect, it } from 'vitest'
import { clasificar, esDelEquipo, esDeOrbita, esDePaso, esElFinDeLaSesion, esLaEntrada, esPanelDeUnNegocio, esPantallaDelPanel, type Reglas } from '../clasificar'
import { partirUrl } from '../url'

const produccion: Reglas = { hostDeLaWeb: 'www.orbita.site', dominioRaiz: 'orbita.site', hostsDeLaApi: [], entradaDeRespaldo: false }
const conRespaldo: Reglas = { ...produccion, entradaDeRespaldo: true }
const staging: Reglas = { hostDeLaWeb: 'caudaliguazu.com.ar', dominioRaiz: 'caudaliguazu.com.ar', hostsDeLaApi: ['orbita-api-staging-abc.a.run.app'], entradaDeRespaldo: false }
const local: Reglas = { hostDeLaWeb: 'localhost:3001', dominioRaiz: 'localhost', hostsDeLaApi: ['localhost:3000'], entradaDeRespaldo: false }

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

  it('el login común vuelve a la entrada de la app (sesión vencida o cerrada)', () => {
    expect(en('https://orbita.site/login')).toBe('entrada')
    expect(en('https://www.orbita.site/login?x=1')).toBe('entrada')
  })

  it('mientras la web no tenga /app, el login común se abre adentro', () => {
    expect(en('https://www.orbita.site/login', conRespaldo)).toBe('vista')
  })

  it('las pantallas de cuenta se abren adentro', () => {
    expect(en('https://www.orbita.site/forgot-password')).toBe('vista')
    expect(en('https://www.orbita.site/restablecer-contrasena?token=abc')).toBe('vista')
    expect(en('https://www.orbita.site/aceptar-invitacion?token=abc')).toBe('vista')
  })

  it('el superadmin se abre adentro', () => {
    expect(en('https://www.orbita.site/superadmin')).toBe('vista')
    expect(en('https://www.orbita.site/superadmin/negocios/123')).toBe('vista')
  })

  it('la portada, los planes y el alta no existen en la app', () => {
    expect(en('https://www.orbita.site/')).toBe('entrada')
    expect(en('https://orbita.site')).toBe('entrada')
    expect(en('https://www.orbita.site/planes')).toBe('entrada')
    expect(en('https://www.orbita.site/onboarding/rubro')).toBe('entrada')
    expect(en('https://www.orbita.site/registro')).toBe('entrada')
  })

  it('los legales se leen en el navegador de la app', () => {
    expect(en('https://www.orbita.site/terminos')).toBe('navegador')
    expect(en('https://www.orbita.site/privacidad')).toBe('navegador')
  })

  it('una ruta que solo empieza parecido no es la misma', () => {
    expect(en('https://www.orbita.site/administracion')).toBe('entrada')
    expect(en('https://www.orbita.site/apple')).toBe('entrada')
    expect(en('https://www.orbita.site/login-raro')).toBe('entrada')
  })
})

describe('clasificar(): el subdominio de un negocio', () => {
  it('el panel se abre adentro, sea del rubro que sea', () => {
    expect(en('https://mitienda.orbita.site/panel')).toBe('vista')
    expect(en('https://mitienda.orbita.site/admin/ventas/dashboard')).toBe('vista')
    expect(en('https://mibarberia.orbita.site/panel/turnos')).toBe('vista')
    expect(en('https://micancha.orbita.site/panel/alquileres?x=1')).toBe('vista')
  })

  it('el login de clientes (a donde manda el panel al cerrar sesión) vuelve a la entrada', () => {
    expect(en('https://mitienda.orbita.site/login')).toBe('entrada')
  })

  it('la tienda pública va al navegador de la app', () => {
    expect(en('https://mitienda.orbita.site/')).toBe('navegador')
    expect(en('https://mitienda.orbita.site/producto/remera-azul')).toBe('navegador')
    expect(en('https://mitienda.orbita.site/perfil')).toBe('navegador')
    expect(en('https://mitienda.orbita.site/reserva')).toBe('navegador')
  })

  it('"www." de más adelante del subdominio sigue siendo el negocio', () => {
    expect(en('https://www.mitienda.orbita.site/admin/ventas/pedidos')).toBe('vista')
  })

  it('un dominio propio de un negocio es un sitio de afuera', () => {
    expect(en('https://tefaltacalleok.com/')).toBe('navegador')
    // Y su /admin no es el panel: el panel vive en el subdominio de Órbita.
    expect(en('https://tefaltacalleok.com/admin/ventas/dashboard')).toBe('navegador')
  })
})

describe('clasificar(): no dejarse engañar por el host', () => {
  it('un dominio que termina parecido no es Órbita', () => {
    expect(en('https://orbita.site.otro.com/admin')).toBe('navegador')
    expect(en('https://noesorbita.site/admin')).toBe('navegador')
    expect(en('https://mitienda.orbita.site.otro.com/panel')).toBe('navegador')
  })

  it('usuario y contraseña en la URL no cambian de quién es', () => {
    expect(en('https://www.orbita.site@otro.com/app')).toBe('navegador')
    expect(en('https://otro.com@www.orbita.site/app')).toBe('vista')
  })

  it('otro puerto no es la web', () => {
    expect(en('https://www.orbita.site:8443/app')).toBe('navegador')
    expect(en('https://mitienda.orbita.site:8443/panel')).toBe('navegador')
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

  it('cualquier otro sitio va al navegador de la app', () => {
    expect(en('https://www.google.com/search?q=orbita')).toBe('navegador')
    expect(en('http://sitio-sin-cifrar.com/')).toBe('navegador')
  })

  it('las páginas que arma la propia página siguen adentro', () => {
    expect(en('about:blank')).toBe('vista')
    expect(en('blob:https://mitienda.orbita.site/1b2c')).toBe('vista')
  })
})

describe('clasificar(): Mercado Pago', () => {
  it('conectar la cuenta y ver un cobro van al navegador de la app', () => {
    expect(en('https://auth.mercadopago.com.ar/authorization?client_id=1&state=abc')).toBe('navegador')
    expect(en('https://www.mercadopago.com.ar/activities/123')).toBe('navegador')
    expect(en('https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=123')).toBe('navegador')
  })

  it('pagar el plan de Órbita (una suscripción) no se puede desde la app', () => {
    expect(en('https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_plan_id=2c93')).toBe('compra')
    expect(en('https://www.mercadopago.com/subscriptions/checkout?preapproval_id=2c93')).toBe('compra')
    expect(en('https://www.mercadopago.com.ar/checkout?preapproval_plan_id=2c93')).toBe('compra')
  })

  it('un dominio que imita a Mercado Pago es un sitio cualquiera', () => {
    expect(en('https://mercadopago.com.ar.otro.com/subscriptions/checkout')).toBe('navegador')
  })
})

describe('clasificar(): desarrollo local y staging', () => {
  it('local: la web en localhost con su puerto', () => {
    expect(en('http://localhost:3001/app', local)).toBe('vista')
    expect(en('http://localhost:3001/admin/952a841c/ventas/dashboard', local)).toBe('vista')
    expect(en('http://localhost:3001/login', local)).toBe('entrada')
    // Sin subdominios, la tienda vive en una ruta del mismo host.
    expect(en('http://localhost:3001/tienda/negocio', local)).toBe('navegador')
    expect(en('http://localhost:3000/api/v1/x', local)).toBe('vista')
    // Otro puerto del mismo equipo no es la web.
    expect(en('http://localhost:8081/app', local)).toBe('navegador')
  })

  it('staging: otro dominio raíz, mismas reglas', () => {
    expect(en('https://caudaliguazu.com.ar/app', staging)).toBe('vista')
    expect(en('https://prueba.caudaliguazu.com.ar/admin/ventas/dashboard', staging)).toBe('vista')
    expect(en('https://prueba.caudaliguazu.com.ar/', staging)).toBe('navegador')
    // Producción, vista desde la app de staging, es un sitio de afuera.
    expect(en('https://mitienda.orbita.site/panel', staging)).toBe('navegador')
  })
})

describe('esDeOrbita()', () => {
  it('alcanza con el origen (así llegan los mensajes en Android)', () => {
    expect(esDeOrbita('https://www.orbita.site', produccion)).toBe(true)
    expect(esDeOrbita('https://mitienda.orbita.site', produccion)).toBe(true)
    expect(esDeOrbita('https://mitienda.orbita.site/admin/ventas', produccion)).toBe(true)
  })

  it('ni la API ni un sitio de afuera mandan mensajes', () => {
    expect(esDeOrbita('https://api.orbita.site', produccion)).toBe(false)
    expect(esDeOrbita('https://www.youtube.com', produccion)).toBe(false)
    expect(esDeOrbita('about:blank', produccion)).toBe(false)
    expect(esDeOrbita('null', produccion)).toBe(false)
  })
})

describe('esDePaso() y esLaEntrada()', () => {
  it('/panel es solo un salto', () => {
    expect(esDePaso('https://mitienda.orbita.site/panel', produccion)).toBe(true)
    expect(esDePaso('https://mitienda.orbita.site/panel/', produccion)).toBe(true)
    expect(esDePaso('https://mitienda.orbita.site/panel/turnos', produccion)).toBe(false)
    expect(esDePaso('https://mitienda.orbita.site/admin/ventas/dashboard', produccion)).toBe(false)
    expect(esDePaso('https://otro.com/panel', produccion)).toBe(false)
  })

  it('la entrada es /app; /login solo mientras hace de respaldo', () => {
    expect(esLaEntrada('https://www.orbita.site/app', produccion)).toBe(true)
    expect(esLaEntrada('https://www.orbita.site/login', produccion)).toBe(false)
    expect(esLaEntrada('https://www.orbita.site/login', conRespaldo)).toBe(true)
    expect(esLaEntrada('https://mitienda.orbita.site/app', produccion)).toBe(false)
  })
})

describe('esElFinDeLaSesion()', () => {
  it('es el /login a donde manda la web al cerrar o vencer la sesión', () => {
    expect(esElFinDeLaSesion('https://www.orbita.site/login', produccion)).toBe(true)
    expect(esElFinDeLaSesion('https://www.orbita.site/login/', produccion)).toBe(true)
    expect(esElFinDeLaSesion('https://www.orbita.site/login?returnTo=%2Fadmin', produccion)).toBe(true)
    // El login de clientes de la tienda: a donde manda el panel de un negocio al salir.
    expect(esElFinDeLaSesion('https://mitienda.orbita.site/login', produccion)).toBe(true)
    // También mientras /login hace de entrada de respaldo: igual es salir.
    expect(esElFinDeLaSesion('https://www.orbita.site/login', conRespaldo)).toBe(true)
  })

  it('no es salir: la entrada, el panel, la portada ni otro sitio', () => {
    expect(esElFinDeLaSesion('https://www.orbita.site/app', produccion)).toBe(false)
    expect(esElFinDeLaSesion('https://mitienda.orbita.site/admin/ventas/dashboard', produccion)).toBe(false)
    expect(esElFinDeLaSesion('https://www.orbita.site/', produccion)).toBe(false)
    expect(esElFinDeLaSesion('https://www.orbita.site/login-viejo', produccion)).toBe(false)
    expect(esElFinDeLaSesion('https://otro.com/login', produccion)).toBe(false)
    expect(esElFinDeLaSesion('mailto:hola@orbita.site', produccion)).toBe(false)
  })
})

describe('esPantallaDelPanel()', () => {
  it('solo el panel de un negocio y el superadmin', () => {
    expect(esPantallaDelPanel('https://mitienda.orbita.site/admin/ventas/pedidos/36', produccion)).toBe(true)
    expect(esPantallaDelPanel('https://mitienda.orbita.site/panel', produccion)).toBe(true)
    expect(esPantallaDelPanel('https://www.orbita.site/superadmin', produccion)).toBe(true)
  })

  it('ni la API, ni las rutas internas, ni la tienda', () => {
    expect(esPantallaDelPanel('https://api.orbita.site/api/v1/x', produccion)).toBe(false)
    expect(esPantallaDelPanel('https://mitienda.orbita.site/api/auth/logout', produccion)).toBe(false)
    expect(esPantallaDelPanel('https://mitienda.orbita.site/', produccion)).toBe(false)
    expect(esPantallaDelPanel('https://otro.com/admin', produccion)).toBe(false)
  })
})

describe('esDelEquipo()', () => {
  it('el superadmin y sus pantallas: donde la app pide la huella', () => {
    expect(esDelEquipo('https://www.orbita.site/superadmin', produccion)).toBe(true)
    expect(esDelEquipo('https://orbita.site/superadmin?seccion=negocios', produccion)).toBe(true)
    expect(esDelEquipo('https://www.orbita.site/superadmin/negocios/b1', produccion)).toBe(true)
    expect(esDelEquipo('http://localhost:3001/superadmin/', local)).toBe(true)
  })

  it('el panel de un negocio y la entrada no; tampoco algo que solo se le parece', () => {
    expect(esDelEquipo('https://mitienda.orbita.site/admin/ventas/dashboard', produccion)).toBe(false)
    expect(esDelEquipo('https://www.orbita.site/app', produccion)).toBe(false)
    expect(esDelEquipo('https://www.orbita.site/superadministracion', produccion)).toBe(false)
    // "superadmin" en el subdominio de un negocio no es el de Órbita.
    expect(esDelEquipo('https://mitienda.orbita.site/superadmin', produccion)).toBe(false)
    expect(esDelEquipo('https://otro.com/superadmin', produccion)).toBe(false)
    expect(esDelEquipo('no es una url', produccion)).toBe(false)
  })
})

describe('esPanelDeUnNegocio()', () => {
  it('Tienda, Turnos, Alquileres y Gimnasio: donde la app invita a activar las notificaciones', () => {
    expect(esPanelDeUnNegocio('https://mitienda.orbita.site/admin/ventas/dashboard', produccion)).toBe(true)
    expect(esPanelDeUnNegocio('https://mibarberia.orbita.site/panel/turnos?vista=agenda', produccion)).toBe(true)
    expect(esPanelDeUnNegocio('http://localhost:3001/admin/b1/ventas/pedidos', local)).toBe(true)
  })

  it('el superadmin no es un negocio, y la entrada tampoco', () => {
    expect(esPanelDeUnNegocio('https://www.orbita.site/superadmin', produccion)).toBe(false)
    expect(esPanelDeUnNegocio('https://www.orbita.site/app', produccion)).toBe(false)
    expect(esPanelDeUnNegocio('https://otro.com/admin', produccion)).toBe(false)
  })
})
