// La escena espacial con el tema de la landing. El componente vive en el design
// system (lo comparten la landing, el alta, el login y los paneles); acá solo se
// le pasa el tema del ThemeContext de la landing, y sin provider va en oscuro.
//
// Si la temática del sitio trae color y pide teñir la escena (Superadmin → Sitio
// web), el planeta y su resplandor salen de ese color en vez del azul. Fuera de
// un SitioProvider (el alta) no hay temática y la escena queda como siempre.
//
// `detalles`: lo que la fiesta apoya en el horizonte (solo en la portada): los regalos de
// Navidad o el brindis de Año Nuevo.
import { useMemo } from 'react';
import { EscenaEspacial as Escena } from '@/design-system/EscenaEspacial';
import { useThemeOpcional } from '@/modules/landing/context/ThemeContext';
import { coloresDeFiesta, paletaDeEscena } from '@/lib/sitio/color';
import { useSitio } from '@/lib/sitio/SitioContext';
import { conDetallesDeAnioNuevo, conDetallesDeNavidad } from '@/lib/sitio/tematicas';
import { BrindisEnElHorizonte } from './tematica/DetallesAnioNuevo';
import { RegalosEnElHorizonte } from './tematica/DetallesNavidad';

export function EscenaEspacial({ planeta = true, detalles = false }: { planeta?: boolean; detalles?: boolean }) {
    const isDark = useThemeOpcional()?.isDark ?? true;
    const { tematica } = useSitio();
    const color = tematica.escena ? tematica.color : null;
    // Memoizada: la escena rearma su canvas cuando cambia la paleta.
    const paleta = useMemo(() => (color ? paletaDeEscena(color, isDark) : null), [color, isDark]);
    const EnElHorizonte = !detalles ? null : conDetallesDeNavidad(tematica) ? RegalosEnElHorizonte : conDetallesDeAnioNuevo(tematica) ? BrindisEnElHorizonte : null;
    return (
        <Escena
            planeta={planeta}
            oscuro={isDark}
            paletaPropia={paleta}
            sobreElHorizonte={EnElHorizonte ? (punto, W) => <EnElHorizonte punto={punto} W={W} colores={coloresDeFiesta(tematica)} /> : undefined}
        />
    );
}
