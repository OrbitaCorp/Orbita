// ─── El guion que la app corre adentro de cada página ───────────────────────
//
// La app muestra el panel web en una vista web. Hay cosas que un navegador
// hace solo y una vista web no: descargar un archivo que la página arma en
// memoria (los Excel y CSV de los listados), imprimir, compartir. Y hay cosas
// que la app necesita saber de la página: de qué color pintar la barra de
// estado, cuándo terminó de cargar de verdad, a qué pantalla cambió.
//
// Este guion resuelve las dos, del lado de la página, y le avisa al armazón
// nativo con mensajes (ver mensajes.ts). Reglas que cumple:
//
//   - No depende de la web: funciona con la web publicada tal como está hoy.
//     Lee lo que cualquier página tiene (colores, historial, links).
//   - Corre más de una vez por página sin duplicarse (la app lo inyecta al
//     empezar y al terminar de cargar: en Android el primer intento puede
//     llegar tarde o temprano, ver Armazon.tsx).
//   - No crea etiquetas <style> ni <script> ni hace pedidos de red: la web
//     tiene una política de seguridad de contenido que los informaría. (Única
//     excepción: leer un archivo en memoria que la página creó antes de que
//     el guion llegara; es un pedido a una dirección `blob:`, no sale a la red.)
//   - Si algo falla, falla callado: un error acá no puede romper el panel.
//
// Está escrito como texto (y en JavaScript de siempre, sin flechas ni `let`)
// porque se evalúa adentro de la vista web, que no pasa por el compilador de
// la app. `String.raw` deja las barras invertidas de las expresiones regulares
// tal cual. La prueba __tests__/guion.test.ts lo corre contra un DOM simulado.

export interface ConfigDelGuion {
  version: string
  plataforma: 'ios' | 'android'
}

// Tope de un archivo que pasa de la página a la app: viaja como texto.
const LIMITE_DE_DESCARGA_BYTES = 25 * 1024 * 1024

const CUERPO = String.raw`
(function () {
  if (window.top !== window) return;
  if (window.__orbitaApp && window.__orbitaApp.puente) return;

  var CONFIG = __CONFIG__;
  var app = window.__orbitaApp = window.__orbitaApp || {};
  app.puente = 1;
  app.version = CONFIG.version;
  app.plataforma = CONFIG.plataforma;

  function enviar(tipo, datos) {
    try {
      var m = datos || {};
      m.orbita = 1;
      m.tipo = tipo;
      window.ReactNativeWebView.postMessage(JSON.stringify(m));
    } catch (e) {}
  }

  // ── Colores para la barra de estado y el borde de abajo ──────────────────
  // Se mira qué hay pintado en el borde de arriba y en el de abajo de la
  // página (el encabezado del panel, el fondo del login) y la app pinta sus
  // márgenes del mismo color: la página parece llegar hasta el borde.

  function dosDigitos(n) {
    var s = Math.round(Math.max(0, Math.min(255, n))).toString(16);
    return s.length < 2 ? '0' + s : s;
  }

  function aHex(r, g, b) {
    return '#' + dosDigitos(r) + dosDigitos(g) + dosDigitos(b);
  }

  function leerColor(texto) {
    var t = String(texto || '');
    var m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,\/]\s*([\d.]+%?))?\s*\)$/.exec(t);
    var escala = 1;
    if (!m) {
      // "color(srgb 0.2 0.4 0.9 / 0.5)": así devuelve el navegador un color-mix().
      m = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/.exec(t);
      escala = 255;
    }
    if (!m) return null;
    var alfa = m[4] === undefined ? 1 : (m[4].indexOf('%') > -1 ? parseFloat(m[4]) / 100 : parseFloat(m[4]));
    var r = parseFloat(m[1]) * escala;
    var g = parseFloat(m[2]) * escala;
    var b = parseFloat(m[3]) * escala;
    return { r: r, g: g, b: b, alfa: alfa, hex: aHex(r, g, b) };
  }

  // El color que se ve en un punto: el primer fondo opaco de arriba hacia abajo,
  // con los velos semitransparentes que tenga encima. Así, el fondo oscurecido
  // de un cuadro de diálogo también oscurece la barra de estado.
  function colorEn(y) {
    try {
      var x = Math.floor(window.innerWidth / 2);
      var pila = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [];
      var velos = [];
      var base = null;
      for (var i = 0; i < pila.length && !base; i++) {
        var estilo = getComputedStyle(pila[i]);
        var c = leerColor(estilo.backgroundColor);
        if (!c) continue;
        var opacidad = parseFloat(estilo.opacity);
        if (!isNaN(opacidad)) c.alfa = c.alfa * opacidad;
        if (c.alfa >= 0.9) base = c;
        else if (c.alfa > 0.02) velos.push(c);
      }
      if (!base) {
        var fondo = document.body && leerColor(getComputedStyle(document.body).backgroundColor);
        if (!fondo || fondo.alfa < 0.9) fondo = leerColor(getComputedStyle(document.documentElement).backgroundColor);
        base = fondo && fondo.alfa >= 0.9 ? fondo : null;
      }
      if (!base) return null;
      var color = { r: base.r, g: base.g, b: base.b };
      for (var j = velos.length - 1; j >= 0; j--) encima(color, velos[j], velos[j].alfa);
      sombrasDeLosCuadros(color, x, y);
      return aHex(color.r, color.g, color.b);
    } catch (e) {
      return null;
    }
  }

  // Pinta "capa" encima de "color" con la fuerza "cuanto" (de 0 a 1).
  function encima(color, capa, cuanto) {
    color.r = capa.r * cuanto + color.r * (1 - cuanto);
    color.g = capa.g * cuanto + color.g * (1 - cuanto);
    color.b = capa.b * cuanto + color.b * (1 - cuanto);
  }

  // La sombra de un cuadro abierto también pinta el borde: un cuadro que termina
  // cerca del borde de abajo lo oscurece con su sombra. El navegador la dibuja
  // encima del velo, pero no es un elemento (elementsFromPoint no la ve), así
  // que la franja quedaba del color del velo y la página, justo arriba, más
  // oscura: la de Novedades, con 16 px de margen y 60 de difuminado, la
  // oscurecía un 15 %. Se calcula como la dibuja el navegador: el rectángulo
  // del elemento, corrido y agrandado, difuminado con una campana de desvío
  // igual a la mitad del difuminado. Cuentan solo las sombras de un cuadro
  // abierto y de lo que tiene adentro (dos niveles): están encima del velo y de
  // la página.
  function campana(z) {
    // La normal acumulada, con la aproximación de erf de Abramowitz y Stegun (7.1.26).
    var x = Math.abs(z) / Math.SQRT2;
    var t = 1 / (1 + 0.3275911 * x);
    var erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
  }

  // Cuánto de una franja de sombra (de "desde" a "hasta", en un eje) cae en "punto".
  function cubre(desde, hasta, punto, desvio) {
    if (desvio <= 0) return punto >= desde && punto <= hasta ? 1 : 0;
    return campana((hasta - punto) / desvio) - campana((desde - punto) / desvio);
  }

  // "rgba(15, 23, 42, 0.24) 0px 24px 60px 0px, rgba(…) 0px 1px 0px 0px inset":
  // así devuelve el navegador box-shadow. Las de adentro (inset) no salen del cuadro.
  function capasDeSombra(texto) {
    var capas = [];
    if (!texto || texto === 'none') return capas;
    var partes = [], hondo = 0, desde = 0;
    for (var i = 0; i < texto.length; i++) {
      var ch = texto.charAt(i);
      if (ch === '(') hondo++;
      else if (ch === ')') hondo--;
      else if (ch === ',' && hondo === 0) { partes.push(texto.slice(desde, i)); desde = i + 1; }
    }
    partes.push(texto.slice(desde));
    for (var j = 0; j < partes.length; j++) {
      var parte = partes[j];
      if (/\binset\b/.test(parte)) continue;
      var deColor = /(rgba?\([^)]*\)|color\([^)]*\))/.exec(parte);
      var color = deColor ? leerColor(deColor[1]) : null;
      if (!color || color.alfa <= 0.01) continue;
      var medidas = parte.replace(deColor[1], ' ').match(/-?[\d.]+px/g) || [];
      if (medidas.length < 2) continue;
      capas.push({
        color: color, x: parseFloat(medidas[0]), y: parseFloat(medidas[1]),
        difuminado: medidas[2] ? parseFloat(medidas[2]) : 0, extension: medidas[3] ? parseFloat(medidas[3]) : 0,
      });
    }
    return capas;
  }

  function conSombraCerca(el, lista) {
    if (!el || el.nodeType !== 1 || lista.indexOf(el) > -1) return;
    lista.push(el);
  }

  function sombrasDeLosCuadros(color, x, y) {
    if (!DIALOGOS) return;
    var abiertos = document.querySelectorAll(DIALOGOS);
    var candidatos = [];
    for (var i = 0; i < abiertos.length; i++) {
      var cuadro = abiertos[i];
      var marco = cuadro.getBoundingClientRect();
      if (!(marco.width > 0 && marco.height > 0)) continue;
      conSombraCerca(cuadro, candidatos);
      for (var h = 0; h < cuadro.children.length; h++) {
        conSombraCerca(cuadro.children[h], candidatos);
        for (var n = 0; n < cuadro.children[h].children.length; n++) conSombraCerca(cuadro.children[h].children[n], candidatos);
      }
    }
    for (var c = 0; c < candidatos.length; c++) {
      var el = candidatos[c];
      var capas = capasDeSombra(getComputedStyle(el).boxShadow);
      if (!capas.length) continue;
      var r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) continue;
      // Adentro del elemento no hay sombra: lo tapa él mismo (y ya está en la pila del punto).
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) continue;
      // La primera sombra de la lista va arriba de todas: se pintan de la última a la primera.
      for (var k = capas.length - 1; k >= 0; k--) {
        var s = capas[k];
        var desvio = s.difuminado / 2;
        var cuanto = s.color.alfa
          * cubre(r.left + s.x - s.extension, r.right + s.x + s.extension, x, desvio)
          * cubre(r.top + s.y - s.extension, r.bottom + s.y + s.extension, y, desvio);
        if (cuanto > 0.002) encima(color, s.color, Math.min(1, cuanto));
      }
    }
  }

  var ultimoTema = '';
  // Si hay un cuadro abierto encima de la página, a la vista. Va junto con los
  // colores: la app no pone nada suyo (la invitación a las notificaciones)
  // encima de un cuadro de la página.
  function hayCuadroAbierto() {
    if (!DIALOGOS) return false;
    try {
      var abiertos = document.querySelectorAll(DIALOGOS);
      for (var i = 0; i < abiertos.length; i++) {
        if (abiertos[i].getAttribute('aria-hidden') === 'true') continue;
        var r = abiertos[i].getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return true;
      }
    } catch (e) {}
    return false;
  }

  function avisarTema() {
    if (!document.body) return;
    var arriba = colorEn(1);
    var abajo = colorEn(Math.max(1, window.innerHeight - 2));
    if (!arriba && !abajo) return;
    var cuadro = hayCuadroAbierto();
    var firma = arriba + '|' + abajo + '|' + cuadro;
    if (firma === ultimoTema) return;
    ultimoTema = firma;
    enviar('tema', { arriba: arriba, abajo: abajo, cuadro: cuadro });
  }

  var esperaDeTema = null;
  function programarTema() {
    if (esperaDeTema) clearTimeout(esperaDeTema);
    esperaDeTema = setTimeout(function () {
      esperaDeTema = null;
      avisarTema();
      // Otra vez un rato después: la pantalla nueva puede tardar en pintarse.
      setTimeout(avisarTema, 500);
      setTimeout(avisarTema, 1500);
    }, 120);
  }

  // ── ¿La página ya se ve? ─────────────────────────────────────────────────
  // Que el documento haya cargado no alcanza: la web muestra su propia
  // pantalla de carga encima (una capa fija, opaca, a pantalla completa) hasta
  // resolver la sesión. La app deja la suya hasta que esa capa se va, así se
  // ve una sola carga y no dos seguidas.
  //
  // Opaca es la palabra: el fondo oscurecido de un cuadro de diálogo o de un
  // tutorial también es una capa fija a pantalla completa, pero deja ver lo
  // de atrás. Eso ya es la página, no una carga.

  function hayCargaALaVista() {
    try {
      var el = document.elementFromPoint(Math.floor(window.innerWidth / 2), Math.floor(window.innerHeight / 2));
      while (el && el !== document.documentElement) {
        var cs = getComputedStyle(el);
        if (cs.position === 'fixed' && parseInt(cs.zIndex, 10) >= 9999) {
          var r = el.getBoundingClientRect();
          var fondo = leerColor(cs.backgroundColor);
          var tapa = r.width >= window.innerWidth * 0.95 && r.height >= window.innerHeight * 0.95;
          var opaca = !!fondo && fondo.alfa >= 0.9 && parseFloat(cs.opacity) >= 0.5;
          if (tapa && opaca) return true;
        }
        el = el.parentElement;
      }
    } catch (e) {}
    return false;
  }

  // Una página en blanco tampoco se ve todavía: en el centro de la pantalla no
  // hay nada pintado, solo el fondo del documento. Pasa mientras la página arma
  // su primera pantalla (en desarrollo, además, Next.js la oculta entera hasta
  // tener los estilos). Con todos sus archivos ya llegados, se espera hasta tres
  // segundos; si sigue en blanco, es que la página es así y se la da por lista.
  // Si le faltan archivos, ver la carga que se traba, más abajo.
  var TOPE_EN_BLANCO = 24;

  function enBlanco() {
    try {
      var el = document.elementFromPoint(Math.floor(window.innerWidth / 2), Math.floor(window.innerHeight / 2));
      return !el || el === document.documentElement || el === document.body;
    } catch (e) {
      return false;
    }
  }

  // Una carga que se traba: con la conexión cortada a medias, un archivo de la
  // página puede quedar esperando para siempre, sin fallar (eso lo ve lo de más
  // abajo) y sin llegar. La página queda en blanco o con su carga encima, y no
  // se arregla sola. Se la da por trabada cuando todavía no se ve, le faltan
  // archivos (el documento no terminó de cargar) y pasa este tiempo sin que
  // llegue ninguno. Con una conexión lenta siguen llegando de a uno: no cuenta.
  var QUIETA_MS = 15000;
  var ultimoAvance = Date.now();
  function cuantosArchivos() {
    try {
      return performance.getEntriesByType('resource').length;
    } catch (e) {
      return 0;
    }
  }
  try {
    // La lista de archivos del navegador tiene un tope; esto avisa cada llegada igual.
    new PerformanceObserver(function () { ultimoAvance = Date.now(); }).observe({ entryTypes: ['resource'] });
  } catch (e) {}

  var avisoLista = false;
  function vigilarCarga() {
    var seguidas = 0;
    var intentos = 0;
    var vistos = cuantosArchivos();
    var reloj = setInterval(function () {
      intentos++;
      if (avisoFalla) {
        // Llegó a medias (más abajo): ya no va a estar lista.
        clearInterval(reloj);
        return;
      }
      var llegados = cuantosArchivos();
      if (llegados !== vistos) {
        vistos = llegados;
        ultimoAvance = Date.now();
      }
      var tapada = !document.body || hayCargaALaVista();
      var noSeVe = tapada || enBlanco();
      if (noSeVe && document.readyState !== 'complete') {
        // Todavía llegan archivos: se espera, sin tope. Si dejaron de llegar, se trabó.
        if (Date.now() - ultimoAvance >= QUIETA_MS) {
          clearInterval(reloj);
          avisarFalla();
        }
        seguidas = 0;
        return;
      }
      var cargando = document.readyState === 'loading' || tapada || (intentos <= TOPE_EN_BLANCO && noSeVe);
      seguidas = cargando ? 0 : seguidas + 1;
      // Dos lecturas seguidas sin carga, o diez segundos: se da por lista.
      if (seguidas >= 2 || intentos >= 80) {
        clearInterval(reloj);
        if (!avisoLista) {
          avisoLista = true;
          avisarTema();
          enviar('lista', { url: location.href });
        }
      }
    }, 125);
  }

  // ── La página llegó a medias ─────────────────────────────────────────────
  // Con una conexión que se corta, puede llegar el documento y no los
  // archivos de la propia página (sus scripts, sus estilos). La vista web no
  // lo cuenta como un error: muestra lo que haya, que suele ser una pantalla
  // vacía o la carga de la web para siempre, y no se arregla sola cuando
  // vuelve internet. Si pasa mientras la página carga, se le avisa a la app,
  // que muestra su aviso y vuelve a intentar.
  //
  // Solo cuentan los archivos del mismo sitio que la página: si falla un
  // script de afuera (una estadística, por ejemplo), el panel anda igual. Y
  // solo mientras carga: con la página ya a la vista, un archivo que falla al
  // cambiar de pantalla termina en una navegación que falla, y de esa la app
  // ya se entera.

  var avisoFalla = false;
  function avisarFalla() {
    if (avisoFalla || avisoLista) return;
    avisoFalla = true;
    enviar('falla', { url: location.href, sinRed: navigator.onLine === false });
  }

  function esDelSitio(direccion) {
    try {
      return new URL(direccion, location.href).origin === location.origin;
    } catch (e) {
      return false;
    }
  }

  try {
    // Los errores de carga de un <script> o un <link> no suben: se escuchan al bajar (captura).
    window.addEventListener('error', function (e) {
      var el = e && e.target;
      if (!el || el === window || !el.tagName) return;
      var etiqueta = String(el.tagName).toUpperCase();
      var esEstilo = etiqueta === 'LINK' && /(^|\s)stylesheet(\s|$)/i.test(String(el.rel || ''));
      var direccion = etiqueta === 'SCRIPT' ? el.src : esEstilo ? el.href : '';
      if (direccion && esDelSitio(direccion)) avisarFalla();
    }, true);
    // Un pedazo de la página que se carga aparte y no llegó.
    window.addEventListener('unhandledrejection', function (e) {
      var r = e && e.reason;
      var texto = r ? String((r.name || '') + ' ' + (r.message || r)) : '';
      if (/ChunkLoadError|Loading (CSS )?chunk|Failed to fetch dynamically imported module|Importing a module script failed/i.test(texto)) avisarFalla();
    });
  } catch (e) {}

  // ── Cambios de pantalla sin recargar ─────────────────────────────────────
  // El panel cambia de pantalla con el historial del navegador, sin cargar
  // una página nueva: la app no se entera sola.

  var ultimaRuta = location.href;
  function avisarRuta() {
    if (location.href === ultimaRuta) return;
    ultimaRuta = location.href;
    enviar('ruta', { url: ultimaRuta });
    programarTema();
  }

  try {
    ['pushState', 'replaceState'].forEach(function (nombre) {
      var original = history[nombre];
      if (typeof original !== 'function') return;
      history[nombre] = function () {
        var r = original.apply(this, arguments);
        setTimeout(avisarRuta, 0);
        return r;
      };
    });
    window.addEventListener('popstate', function () { setTimeout(avisarRuta, 0); });
    window.addEventListener('hashchange', function () { setTimeout(avisarRuta, 0); });
  } catch (e) {}

  // ── La sesión cambió ─────────────────────────────────────────────────────
  // Entrar, renovar la sesión y salir son pedidos de la página a su propio
  // servidor (/api/auth/…) que dejan una cookie nueva. La vista web la guarda
  // en disco cuando le parece (en Android, hasta medio minuto después): si la
  // app se cierra antes, al volver presenta la cookie vieja, y el servidor, que
  // la ve repetida, cierra todas las sesiones de esa persona. Con este aviso la
  // app la guarda en el momento. Solo se miran los pedidos que ya terminaron:
  // no se toca ninguno ni se hace uno nuevo.

  try {
    if (typeof PerformanceObserver === 'function') {
      new PerformanceObserver(function (lista) {
        var pedidos = lista.getEntries();
        for (var i = 0; i < pedidos.length; i++) {
          if (/\/api\/auth\//.test(String(pedidos[i].name || ''))) {
            enviar('sesion');
            return;
          }
        }
      }).observe({ type: 'resource', buffered: true });
    }
  } catch (e) {}

  // ── Descargas ────────────────────────────────────────────────────────────
  // La página arma el archivo en memoria y "hace clic" en un link con
  // download. En un navegador eso baja el archivo; en una vista web no pasa
  // nada. Acá se lee el archivo y se le pasa a la app, que abre el menú de
  // compartir del teléfono (guardar, abrir con otra app, mandar).

  var LIMITE = __LIMITE__;
  var enMemoria = {};

  try {
    var crearUrl = URL.createObjectURL;
    var soltarUrl = URL.revokeObjectURL;
    if (typeof crearUrl === 'function') {
      URL.createObjectURL = function (objeto) {
        var u = crearUrl.apply(URL, arguments);
        try {
          if (objeto && typeof objeto.size === 'number' && typeof objeto.slice === 'function') enMemoria[u] = objeto;
        } catch (e) {}
        return u;
      };
    }
    if (typeof soltarUrl === 'function') {
      URL.revokeObjectURL = function (u) {
        // La página suelta la URL apenas hace clic: se guarda un rato más para llegar a leerla.
        setTimeout(function () { delete enMemoria[u]; }, 60000);
        return soltarUrl.apply(URL, arguments);
      };
    }
  } catch (e) {}

  function nombreSeguro(nombre) {
    var n = String(nombre || '').replace(/[\\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '').trim();
    return (n || 'archivo').slice(0, 120);
  }

  function pasarArchivo(archivo, nombre) {
    if (archivo.size > LIMITE) {
      enviar('descarga-fallida', { nombre: nombre, motivo: 'grande' });
      return;
    }
    var lector = new FileReader();
    lector.onload = function () {
      var texto = String(lector.result || '');
      var coma = texto.indexOf(',');
      enviar('descarga', { nombre: nombre, mime: archivo.type || '', base64: coma > -1 ? texto.slice(coma + 1) : '' });
    };
    lector.onerror = function () { enviar('descarga-fallida', { nombre: nombre, motivo: 'lectura' }); };
    lector.readAsDataURL(archivo);
  }

  function pasarDatos(href, nombre) {
    // data:[tipo][;base64],contenido
    var coma = href.indexOf(',');
    if (coma < 0) return false;
    var cabecera = href.slice(5, coma);
    var contenido = href.slice(coma + 1);
    var enBase64 = /;base64$/i.test(cabecera);
    var mime = cabecera.replace(/;base64$/i, '').split(';')[0] || '';
    try {
      var base64 = enBase64 ? contenido : btoa(unescape(contenido));
      if (base64.length > LIMITE * 1.4) {
        enviar('descarga-fallida', { nombre: nombre, motivo: 'grande' });
        return true;
      }
      enviar('descarga', { nombre: nombre, mime: mime, base64: base64 });
    } catch (e) {
      enviar('descarga-fallida', { nombre: nombre, motivo: 'lectura' });
    }
    return true;
  }

  // Devuelve true si se hizo cargo (y entonces el link no tiene que seguir).
  function descargar(href, nombre) {
    href = String(href || '');
    if (href.indexOf('blob:') === 0) {
      var limpio = nombreSeguro(nombre);
      var archivo = enMemoria[href];
      if (archivo) {
        pasarArchivo(archivo, limpio);
      } else {
        // La página lo armó antes de que este guion llegara: se lo pide por su dirección.
        fetch(href)
          .then(function (r) { return r.blob(); })
          .then(function (b) { pasarArchivo(b, limpio); })
          .catch(function () { enviar('descarga-fallida', { nombre: limpio, motivo: 'lectura' }); });
      }
      return true;
    }
    if (href.indexOf('data:') === 0) return pasarDatos(href, nombreSeguro(nombre));
    return false;
  }

  function descargarDeLink(a) {
    try {
      if (!a || !a.getAttribute) return false;
      var href = a.href || a.getAttribute('href') || '';
      var esArchivo = String(href).indexOf('blob:') === 0 || (a.hasAttribute('download') && String(href).indexOf('data:') === 0);
      if (!esArchivo) return false;
      return descargar(href, a.getAttribute('download'));
    } catch (e) {
      return false;
    }
  }

  try {
    var clicOriginal = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (descargarDeLink(this)) return;
      return clicOriginal.apply(this, arguments);
    };
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (a && descargarDeLink(a)) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    var abrirOriginal = window.open;
    window.open = function (url) {
      var u = String(url || '');
      if ((u.indexOf('blob:') === 0 || u.indexOf('data:') === 0) && descargar(u, '')) return null;
      return abrirOriginal.apply(window, arguments);
    };
  } catch (e) {}

  // ── Imprimir ─────────────────────────────────────────────────────────────
  // window.print() no hace nada en una vista web. Se le pasa la página a la
  // app (sin sus scripts, para que no vuelva a arrancar) y la app abre la
  // impresión del teléfono, que aplica los estilos de impresión de la página.

  try {
    window.print = function () {
      try {
        var copia = document.documentElement.cloneNode(true);
        var sobran = copia.querySelectorAll('script, noscript, iframe');
        for (var i = 0; i < sobran.length; i++) {
          if (sobran[i].parentNode) sobran[i].parentNode.removeChild(sobran[i]);
        }
        var cabeza = copia.querySelector('head');
        if (cabeza) {
          var base = document.createElement('base');
          base.setAttribute('href', location.origin + '/');
          cabeza.insertBefore(base, cabeza.firstChild);
        }
        enviar('imprimir', { html: '<!DOCTYPE html>' + copia.outerHTML, titulo: document.title || '' });
      } catch (e) {
        enviar('imprimir', { html: '', titulo: '' });
      }
    };
  } catch (e) {}

  // ── Compartir ────────────────────────────────────────────────────────────
  // La vista web de Android no trae navigator.share: se lo presta la app.

  try {
    if (typeof navigator.share !== 'function') {
      navigator.share = function (datos) {
        datos = datos || {};
        enviar('compartir', { titulo: String(datos.title || ''), texto: String(datos.text || ''), url: String(datos.url || '') });
        return Promise.resolve();
      };
      navigator.canShare = function (datos) { return !(datos && datos.files); };
    }
  } catch (e) {}

  // ── Lo que la app le pide a la página ────────────────────────────────────

  // Botón atrás de Android: si hay un cuadro de diálogo abierto (también el menú
  // lateral del celular, que se presenta como uno), se cierra igual que con la
  // tecla Escape; si no, la app vuelve una pantalla.
  //
  // Escape se manda desde adentro del cuadro (lo que tiene el foco), así le llega
  // a la página escuche donde escuche. Si un rato después el cuadro sigue ahí
  // igual que antes, es que no atiende Escape: se toca su X, como haría la
  // persona. La X es un botón sin texto cuyo nombre empieza con "Cerrar"; un
  // botón que dice "Cerrar caja" tiene texto a la vista y no se toca nunca.

  function dialogoAbierto() {
    var dialogos = document.querySelectorAll('[role="dialog"], [role="alertdialog"]');
    for (var i = dialogos.length - 1; i >= 0; i--) {
      var r = dialogos[i].getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return dialogos[i];
    }
    return null;
  }

  function firmaDe(el) {
    return (el.getAttribute('aria-label') || '') + '|' + String(el.textContent || '').slice(0, 300);
  }

  function tocarLaX(dialogo, firma) {
    if (!dialogo.isConnected || firmaDe(dialogo) !== firma) return;
    var r = dialogo.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || parseFloat(getComputedStyle(dialogo).opacity) < 0.9) return;
    var botones = dialogo.querySelectorAll('button[aria-label], [role="button"][aria-label]');
    for (var i = 0; i < botones.length; i++) {
      var b = botones[i];
      if (/^\s*(cerrar|close)\b/i.test(b.getAttribute('aria-label') || '') && !String(b.textContent || '').trim()) {
        b.click();
        return;
      }
    }
  }

  // Un desplegable abierto (el menú de la cuenta, la campana de avisos) no es un
  // cuadro, pero atrás también lo tiene que cerrar antes de dejar la pantalla.
  // Se lo reconoce por su botón, que es como la web se lo anuncia a un lector
  // de pantalla: aria-haspopup y aria-expanded="true". Un acordeón abierto
  // tiene aria-expanded pero no aria-haspopup: ese no se toca. Se cierra como
  // lo cerraría la persona: Escape, y si no lo atiende, un toque afuera.

  function desplegableAbierto() {
    var botones = document.querySelectorAll('[aria-haspopup][aria-expanded="true"], [role="combobox"][aria-expanded="true"]');
    for (var i = botones.length - 1; i >= 0; i--) {
      if (botones[i].getAttribute('aria-haspopup') === 'false') continue;
      var r = botones[i].getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return botones[i];
    }
    return null;
  }

  function tocarAfuera() {
    if (!document.body) return;
    var tipos = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'];
    for (var i = 0; i < tipos.length; i++) {
      var Clase = tipos[i].indexOf('pointer') === 0 && typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
      document.body.dispatchEvent(new Clase(tipos[i], { bubbles: true, cancelable: true }));
    }
  }

  function mandarEscape(desde) {
    desde.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }));
  }

  app.atras = function () {
    var activo = document.activeElement;
    var dialogo = null;
    try { dialogo = dialogoAbierto(); } catch (e) {}
    if (dialogo) {
      enviar('atras', { resuelto: true });
      var firma = firmaDe(dialogo);
      try { mandarEscape(activo && activo !== document.body && dialogo.contains(activo) ? activo : dialogo); } catch (e) {}
      setTimeout(function () {
        try { tocarLaX(dialogo, firma); } catch (e) {}
      }, 350);
      return;
    }
    var boton = null;
    try { boton = desplegableAbierto(); } catch (e) {}
    if (boton) {
      enviar('atras', { resuelto: true });
      try { mandarEscape(activo && activo !== document.body ? activo : boton); } catch (e) {}
      setTimeout(function () {
        try { if (boton.isConnected && boton.getAttribute('aria-expanded') === 'true') tocarAfuera(); } catch (e) {}
      }, 350);
      return;
    }
    enviar('atras', { resuelto: false });
  };

  // La persona volvió a la app (estaba en otra, o cerró el navegador de la
  // app): la página se entera como cuando una pestaña vuelve a tener foco, y
  // refresca lo que tenga que refrescar.
  app.reanudar = function () {
    try {
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('orbitaapp:reanudar'));
    } catch (e) {}
    programarTema();
  };

  // Lo que la app le cuenta o le pide a la página (avisarALaPagina, más abajo):
  //  - cómo están las notificaciones del teléfono: la web (apps/web/src/lib/app/telefono.ts)
  //    las lee de app.notificaciones y se entera de cada cambio por el evento;
  //  - que cierre la sesión: lo pide la pantalla de bloqueo cuando la persona elige entrar con
  //    su contraseña. La sesión es de la web, así que la cierra la web (lib/app/cuenta.tsx).
  app.recibir = function (aviso) {
    try {
      if (aviso && aviso.tipo === 'salir') {
        window.dispatchEvent(new Event('orbitaapp:salir'));
        return;
      }
      if (!aviso || aviso.tipo !== 'notificaciones' || !aviso.estado || typeof aviso.estado !== 'object') return;
      app.notificaciones = aviso.estado;
      window.dispatchEvent(new Event('orbitaapp:notificaciones'));
    } catch (e) {}
  };

  // ── Arranque ─────────────────────────────────────────────────────────────

  // El guion corre antes que la página: en Android todavía no existe ni <html>
  // (visto en el emulador el 07/12: sin esperarlo, el cambio de tema no se
  // vigilaba y la barra de estado quedaba clara con el panel oscuro). Lo que
  // necesita a <html> o a <body> se hace apenas aparece cada uno.

  // Cambio de tema claro/oscuro: la web cambia una clase o un atributo de <html> o <body>.
  var vigiaDelTema = null;
  try { vigiaDelTema = new MutationObserver(programarTema); } catch (e) {}
  var QUE_MIRA_EL_TEMA = { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] };

  var conRaiz = false;
  var conCuerpo = false;
  function prepararPagina() {
    var raiz = document.documentElement;
    if (raiz && !conRaiz) {
      conRaiz = true;
      try {
        // Sin el resaltado gris al tocar ni el menú de "abrir en una pestaña" al
        // mantener apretado un link: son gestos de navegador, no de app.
        raiz.style.setProperty('-webkit-tap-highlight-color', 'transparent');
        raiz.style.setProperty('-webkit-touch-callout', 'none');
      } catch (e) {}
      try { vigiaDelTema.observe(raiz, QUE_MIRA_EL_TEMA); } catch (e) {}
    }
    if (document.body && !conCuerpo) {
      conCuerpo = true;
      try { vigiaDelTema.observe(document.body, QUE_MIRA_EL_TEMA); } catch (e) {}
    }
    return conRaiz && conCuerpo;
  }
  if (!prepararPagina()) {
    try {
      // <body> aparece adentro de <html>: se mira el documento entero, y solo
      // hasta tener los dos (es el arranque de la página, dura un instante).
      var esperaDeLaPagina = new MutationObserver(function () {
        if (prepararPagina()) esperaDeLaPagina.disconnect();
      });
      esperaDeLaPagina.observe(document, { childList: true, subtree: true });
    } catch (e) {}
    document.addEventListener('DOMContentLoaded', prepararPagina);
  }

  // Un cuadro que se abre o se cierra encima de la página. Su fondo oscurecido
  // cambia el color de los bordes, y casi nunca toca <html> ni <body>: la web
  // lo agrega al final de la página, muchas veces sin bloquear el scroll. Lo
  // que se abre encima lleva role="dialog" (es el contrato con la web, el mismo
  // que usa el botón atrás), así que se mira solo eso: el resto de los cambios
  // de la página no obligan a medir de nuevo.
  var DIALOGOS = '[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog';
  function tocaUnDialogo(nodo) {
    if (!nodo || nodo.nodeType !== 1) return false;
    try {
      return nodo.matches(DIALOGOS) || !!nodo.querySelector(DIALOGOS);
    } catch (e) {
      return false;
    }
  }
  function cambiaronLosDialogos(registros) {
    for (var i = 0; i < registros.length; i++) {
      var r = registros[i];
      if (r.type === 'attributes') {
        // Uno que se vuelve cuadro o deja de serlo sin irse de la página: el menú
        // lateral del celular es role="dialog" solo mientras está abierto.
        if (r.attributeName === 'role' || r.attributeName === 'aria-modal') return programarTema();
        if (tocaUnDialogo(r.target)) return programarTema();
        continue;
      }
      for (var j = 0; j < r.addedNodes.length; j++) if (tocaUnDialogo(r.addedNodes[j])) return programarTema();
      for (var k = 0; k < r.removedNodes.length; k++) if (tocaUnDialogo(r.removedNodes[k])) return programarTema();
    }
  }
  function vigilarDialogos() {
    try {
      new MutationObserver(cambiaronLosDialogos).observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        // Los que quedan montados y se muestran o esconden cambiando un atributo.
        attributeFilter: ['class', 'hidden', 'open', 'data-state', 'aria-hidden', 'role', 'aria-modal'],
      });
    } catch (e) {}
  }
  if (document.body) vigilarDialogos();
  else document.addEventListener('DOMContentLoaded', vigilarDialogos);

  window.addEventListener('resize', programarTema);
  window.addEventListener('load', programarTema);
  document.addEventListener('DOMContentLoaded', programarTema);
  programarTema();
  vigilarCarga();
})();
true;
`

/** El guion listo para inyectar. */
export function armarGuion(config: ConfigDelGuion): string {
  const configuracion = JSON.stringify({ version: config.version, plataforma: config.plataforma })
  // Con función y no con texto: en un reemplazo, un "$&" del texto se toma como patrón.
  return CUERPO
    .replace('__CONFIG__', () => configuracion)
    .replace('__LIMITE__', () => String(LIMITE_DE_DESCARGA_BYTES))
}

/** Lo que la app corre cuando aprietan atrás en Android. Si el guion no está, contesta igual. */
export const PEDIR_ATRAS = `
(function () {
  if (window.__orbitaApp && typeof window.__orbitaApp.atras === 'function') { window.__orbitaApp.atras(); return; }
  try { window.ReactNativeWebView.postMessage(JSON.stringify({ orbita: 1, tipo: 'atras', resuelto: false })); } catch (e) {}
})();
true;
`

/** Lo que la app corre cuando la persona vuelve a ella. */
export const AVISAR_REANUDAR = `
(function () {
  if (window.__orbitaApp && typeof window.__orbitaApp.reanudar === 'function') window.__orbitaApp.reanudar();
})();
true;
`

/** Lo que la app le cuenta a la página (ver app.recibir en el guion). Si el guion no está, no pasa nada. */
export function avisarALaPagina(aviso: { tipo: 'notificaciones'; estado: object } | { tipo: 'salir' }): string {
  return `(function () {
  if (window.__orbitaApp && typeof window.__orbitaApp.recibir === 'function') window.__orbitaApp.recibir(${JSON.stringify(aviso)});
})();
true;`
}

/** Para llevar la vista a otra página sin dejar la actual en el historial. */
export function reemplazarPagina(url: string): string {
  return `window.location.replace(${JSON.stringify(url)}); true;`
}
