import { useId, type Ref } from 'react'

/** Un importe grande y fácil de leer. Es texto y no type=number: acepta "1.500,50" y no cambia con la rueda del mouse. */
export function Importe({ label, value, onChange, placeholder, ayuda, error, ref, grande = true }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; ayuda?: string; error?: string; ref?: Ref<HTMLInputElement>; grande?: boolean
}) {
  const id = useId()
  return (
    <div className={`rv-campo${grande ? ' pos-plata' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <span className="rv-con-prefijo"><i>$</i>
        <input ref={ref} id={id} className="rv-input" inputMode="decimal" autoComplete="off" value={value} placeholder={placeholder} maxLength={16}
          onChange={e => onChange(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error || ayuda ? `${id}-n` : undefined} />
      </span>
      {(error || ayuda) && <span id={`${id}-n`} className={error ? 'rv-error' : 'rv-ayuda'} role={error ? 'alert' : undefined}>{error || ayuda}</span>}
    </div>
  )
}
