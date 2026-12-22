package site.orbita.nativo

import android.webkit.CookieManager
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Lo nativo de Android que la app necesita y React Native no trae. Dos cosas:
//
// 1. Guardar en disco las cookies de la vista web.
//
//    La sesión del panel vive en una cookie (el token de refresh), y el servidor
//    la cambia por una nueva cada vez que se usa. La vista web de Android anota
//    esos cambios en memoria y los escribe en disco cada 30 segundos. Si la
//    persona cierra la app en ese medio minuto, en el teléfono queda la cookie
//    anterior, que el servidor ya dio de baja: al volver a abrir la app, el
//    servidor ve un token viejo, lo toma por robado y cierra todas las sesiones
//    de esa persona (apps/api/src/auth/auth.service.ts, refresh()).
//
//    Un navegador evita esto escribiendo las cookies cada vez que pasa a
//    segundo plano. Este módulo hace lo mismo: al salir de la app, y cuando la
//    app se lo pide (cada vez que la página entra, renueva la sesión o sale).
//
// 2. Mandar la app al fondo con el botón atrás, sin cerrarla.
//
//    Es lo que hace Android desde la versión 12 con la pantalla principal de
//    cualquier app. Si en cambio se la cierra (lo que hace React Native), al
//    volver se arma todo de nuevo: la vista web recarga el panel desde el
//    principio, y algunas versiones de la vista web se caen al destruirse y
//    crearse otra vez en el mismo proceso (se vio con la 124 del emulador).
//
// Solo Android: en iOS las cookies las guarda un proceso del sistema, aparte de
// la app, y no hay botón atrás.
class OrbitaNativoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("OrbitaNativo")

    AsyncFunction("guardarCookies") {
      guardarCookies()
    }

    // Devuelve si pudo; si no (no hay pantalla), la app cierra como siempre.
    AsyncFunction<Boolean>("alFondo") {
      return@AsyncFunction appContext.currentActivity?.moveTaskToBack(true) ?: false
    }.runOnQueue(Queues.MAIN)

    OnActivityEntersBackground {
      guardarCookies()
    }
  }

  private fun guardarCookies() {
    try {
      CookieManager.getInstance().flush()
    } catch (e: Throwable) {
      // Sin vista web disponible no hay cookies que guardar.
    }
  }
}
