'use client'
/* Cuatro números. Un solo input (no cuatro cajitas: con cuatro, iOS pierde el foco
   entre una y otra), teclado numérico, 16px+ para que iOS no haga zoom, y se envía
   solo al completar el cuarto número. Encima pintamos 4 casillas visuales limpias. */
import { useState, useEffect, useRef } from 'react'

export default function PinDeCuatro({ titulo, subtitulo = '', onCompleto, error, cargando = false }) {
  const [pin, setPin] = useState('')
  const [enfocado, setEnfocado] = useState(false)
  const ref = useRef(null)

  useEffect(() => { ref.current?.focus() }, [])
  useEffect(() => { if (error) setPin('') }, [error])

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="text-center">
        <p className="text-[15px] font-bold" style={{ color: 'var(--cf-ink)' }}>{titulo}</p>
        {subtitulo && (
          <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>{subtitulo}</p>
        )}
      </div>

      {/* 4 casillas visuales + 1 único input transparente encima (iOS nunca pierde el foco) */}
      <div
        className="relative flex items-center justify-center gap-2.5 my-1 cursor-text"
        onClick={() => ref.current?.focus()}
      >
        {[0, 1, 2, 3].map((i) => {
          const lleno = i < pin.length
          const activo = enfocado && i === Math.min(pin.length, 3)
          return (
            <div
              key={i}
              aria-hidden="true"
              className="rounded-[12px] flex items-center justify-center transition-colors shrink-0"
              style={{
                width: 54,
                height: 58,
                background: 'var(--cf-fill)',
                border: error
                  ? '1.5px solid var(--cf-red-dark)'
                  : lleno || activo
                    ? '1.5px solid var(--cf-gold)'
                    : '1.5px solid var(--cf-border-strong)',
              }}
            >
              {lleno ? (
                <span className="rounded-full" style={{ width: 12, height: 12, background: 'var(--cf-ink)' }} />
              ) : activo ? (
                <span className="rounded-full" style={{ width: 2, height: 24, background: 'var(--cf-gold)' }} />
              ) : null}
            </div>
          )
        })}

        <input
          className="cf-campo-grande"
          ref={ref}
          type="password"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d*"
          maxLength={4}
          disabled={cargando}
          value={pin}
          aria-label={titulo}
          onFocus={() => setEnfocado(true)}
          onBlur={() => setEnfocado(false)}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, 4)
            setPin(v)
            if (v.length === 4) onCompleto(v)
          }}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            opacity: 0,
            fontSize: 20,
            cursor: cargando ? 'default' : 'text',
          }}
        />
      </div>

      {cargando && (
        <p className="text-[12.5px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
          Verificando PIN…
        </p>
      )}
      {error && (
        <p className="text-[13px] text-center font-medium" style={{ color: 'var(--cf-red-darker)' }}>
          {error}
        </p>
      )}
    </div>
  )
}
