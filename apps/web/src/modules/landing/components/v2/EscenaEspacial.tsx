// La escena espacial con el tema de la landing. El componente vive en el design
// system (lo comparten la landing, el alta, el login y los paneles); acá solo se
// le pasa el tema del ThemeContext de la landing, y sin provider va en oscuro.
//
// Si la temática del sitio trae color y pide teñir la escena (Superadmin → Sitio
// web), el planeta y su resplandor salen de ese color en vez del azul. Fuera de
// un SitioProvider (el alta) no hay temática y la escena queda como siempre.
//
// `regalos`: los paquetes de Navidad apoyados en el horizonte (solo en la portada).
import { useMemo } from 'react';
import { EscenaEspacial as Escena } from '@/design-system/EscenaEspacial';
import { useThemeOpcional } from '@/modules/landing/context/ThemeContext';
import { coloresDeFiesta, paletaDeEscena } from '@/lib/sitio/color';
import { useSitio } from '@/lib/sitio/SitioContext';
import { RegalosEnElHorizonte } from './tematica/DetallesNavidad';

export function EscenaEspacial({ planeta = true, regalos = false }: { planeta?: boolean; regalos?: boolean }) {
    const isDark = useThemeOpcional()?.isDark ?? true;
    const { tematica } = useSitio();
    const color = tematica.escena ? tematica.color : null;
    // Memoizada: la escena rearma su canvas cuando cambia la paleta.
    const paleta = useMemo(() => (color ? paletaDeEscena(color, isDark) : null), [color, isDark]);
    return (
        <Escena
            planeta={planeta}
            oscuro={isDark}
            paletaPropia={paleta}
            sobreElHorizonte={regalos ? (punto, W) => <RegalosEnElHorizonte punto={punto} W={W} colores={coloresDeFiesta(tematica)} /> : undefined}
        />
    );
}
