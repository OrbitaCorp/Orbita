// La pantalla "Más" de los paneles en el celular: tarjetas con filas, como en una app. La usan Tienda
// (modules/ventas/panel/mas/Mas.tsx) y Turnos (modules/turnos/admin/MasTurnos.tsx).
export const CSS_MAS = `
.mas { max-width: 560px; margin: 0 auto; padding: 16px 16px 32px; display: flex; flex-direction: column; gap: 14px; box-sizing: border-box; }
.mas button { font-family: inherit; -webkit-tap-highlight-color: transparent; }
.mas button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.mas-perfil {
    display: flex; align-items: center; gap: 14px; padding: 14px; min-height: 72px; width: 100%; cursor: pointer;
    background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 16px; color: var(--color-text);
}
.mas-avatar {
    width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center; flex-shrink: 0;
    background: var(--color-primary); color: var(--color-on-primary); font-size: 16px; font-weight: 700;
}
.mas-perfil-nombre { font-size: 16px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mas-perfil-sub { font-size: 13px; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mas-flecha { color: var(--color-muted); flex-shrink: 0; }
.mas-buscar {
    display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 14px; border-radius: 12px;
    background: var(--color-surface); border: 1px solid var(--color-border); color: var(--color-muted);
}
.mas-buscar:focus-within { border-color: var(--color-primary); }
.mas-buscar input {
    flex: 1; min-width: 0; height: 100%; border: none; outline: none; background: transparent;
    color: var(--color-text); font-family: inherit; font-size: 16px;
}
.mas-orbi {
    display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 14px; min-height: 60px; cursor: pointer;
    background: transparent; border: 1px dashed var(--color-border-strong); border-radius: 14px;
}
.mas-grupo { display: flex; flex-direction: column; gap: 8px; }
.mas-grupo-titulo { margin: 6px 4px 0; font-size: 13px; font-weight: 600; color: var(--color-muted); }
.mas-lista { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 16px; overflow: hidden; }
.mas-fila {
    text-decoration: none; box-sizing: border-box;
    display: flex; align-items: center; gap: 14px; width: 100%; min-height: 52px; padding: 0 14px; cursor: pointer;
    background: transparent; border: none; border-top: 1px solid var(--color-border); color: var(--color-body); text-align: left;
    transition: background-color 150ms ease;
}
.mas-fila:first-child { border-top: none; }
.mas-fila:active { background: var(--color-surface-alt); }
.mas-fila-label { flex: 1; min-width: 0; font-size: 15px; font-weight: 500; color: var(--color-text); }
.mas-fila-detalle { display: block; margin-top: 1px; font-size: 13px; font-weight: 400; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mas-badge {
    min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; box-sizing: border-box;
    background: var(--color-primary); color: var(--color-on-primary); font-size: 11px; font-weight: 700;
    line-height: 20px; text-align: center; font-family: "Geist Mono", monospace;
}
.mas-switch { width: 44px; height: 26px; border-radius: 13px; background: var(--color-border-strong); position: relative; flex-shrink: 0; transition: background-color 150ms ease; }
.mas-switch span { position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; transition: transform 150ms ease; }
.mas-switch[data-on] { background: var(--color-primary); }
.mas-switch[data-on] span { transform: translateX(18px); }
.mas-peligro {
    display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; padding: 0 14px; cursor: pointer;
    background: transparent; border: none; color: var(--color-error); font-size: 14px; font-weight: 600;
}
.mas-inicial {
    width: 30px; height: 30px; margin-left: -5px; border-radius: 50%; display: grid; place-items: center; flex-shrink: 0;
    background: var(--color-surface-alt); color: var(--color-body); font-size: 11.5px; font-weight: 600;
}
.mas-vacio { margin: 8px 4px; font-size: 14px; color: var(--color-muted); }
`
