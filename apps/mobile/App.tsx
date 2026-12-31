import { Component, type ReactNode } from 'react'
import * as SplashScreen from 'expo-splash-screen'
import * as SystemUI from 'expo-system-ui'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { Armazon } from './src/Armazon'
import { PantallaDeAviso } from './src/pantallas/PantallaDeAviso'
import { limpiarDescargas } from './src/puente/acciones'
import { COLORES } from './src/tema'

// La imagen de arranque se queda hasta que la app dibuja lo suyo, que empieza
// igual: el arranque animado (Armazon.tsx la saca). Va acá, fuera de todo
// componente, para que corra antes del primer dibujo.
SplashScreen.preventAutoHideAsync().catch(() => {})
SplashScreen.setOptions({ duration: 200, fade: true })
// El fondo de la ventana, para que no se vea blanco en ningún cambio de tamaño.
SystemUI.setBackgroundColorAsync(COLORES.fondo).catch(() => {})
// Los archivos bajados en usos anteriores ya se compartieron o se descartaron.
limpiarDescargas()

export default function App() {
  return (
    <SafeAreaProvider>
      <LimiteDeErrores>
        <Armazon />
      </LimiteDeErrores>
    </SafeAreaProvider>
  )
}

// Si el armazón falla por un error propio, en vez de cerrarse la app muestra
// el aviso de siempre y deja empezar de nuevo.
class LimiteDeErrores extends Component<{ children: ReactNode }, { fallo: boolean; intento: number }> {
  state = { fallo: false, intento: 0 }

  static getDerivedStateFromError() {
    return { fallo: true }
  }

  componentDidCatch() {
    SplashScreen.hide()
  }

  reintentar = () => this.setState(anterior => ({ fallo: false, intento: anterior.intento + 1 }))

  render() {
    if (this.state.fallo) return <PantallaDeAviso motivo="error" alReintentar={this.reintentar} />
    return <LlaveDeIntento key={this.state.intento}>{this.props.children}</LlaveDeIntento>
  }
}

// Solo para que cambiar la llave arme el armazón de nuevo.
function LlaveDeIntento({ children }: { children: ReactNode }) {
  return <>{children}</>
}
