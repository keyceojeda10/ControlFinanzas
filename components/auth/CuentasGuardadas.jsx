'use client'
/* Las cuentas guardadas en este teléfono: una tarjeta por cuenta con su avatar
   ilustrado real, un toque para entrar. El nombre NO se recorta: baja de renglón
   (es lo que identifica). */
import Link from 'next/link'
import { getAvatarById } from '@/lib/avatars'

const ROL = { owner: 'Dueño', cobrador: 'Cobrador', superadmin: 'Administrador' }

export default function CuentasGuardadas({
  cuentas,
  onEntrar,
  onQuitar,
  onOtra,
  cargandoId = null,
  huellaEn,
  puedeHuella = false,
  cargandoHuella = false,
  onHuella,
  errorHuella = '',
}) {
  return (
    <div className="flex flex-col gap-3">
      {cuentas.map((c, idx) => {
        const dibujo = c.avatarId ? getAvatarById(c.avatarId) : null
        const tieneHuella = typeof huellaEn === 'function' ? huellaEn(c.userId) : false
        const esDueno = c.rol === 'owner' || c.rol === 'superadmin'

        return (
          <div
            key={c.id}
            className="flex items-center gap-3 rounded-[18px] px-3.5 py-3 transition-colors"
            style={{
              background: 'var(--cf-card)',
              border: idx === 0 && esDueno
                ? '1px solid color-mix(in srgb, var(--cf-gold) 45%, var(--cf-border))'
                : '1px solid var(--cf-border)',
            }}
          >
            <button
              type="button"
              onClick={() => onEntrar(c)}
              disabled={!!cargandoId || cargandoHuella}
              className="flex items-center gap-3 flex-1 min-w-0 text-left"
              style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit' }}
            >
              {/* Avatar ilustrado real (o inicial limpia si aún no eligió) */}
              <span
                className="relative w-12 h-12 rounded-full p-[2px] flex items-center justify-center shrink-0"
                style={{
                  background: esDueno
                    ? 'color-mix(in srgb, var(--cf-gold) 45%, var(--cf-border))'
                    : 'var(--cf-border-strong)',
                }}
              >
                {dibujo ? (
                  <img
                    src={dibujo.src}
                    alt={c.nombre || 'Perfil'}
                    className="w-full h-full rounded-full object-cover"
                    style={{ background: 'var(--cf-fill)' }}
                  />
                ) : (
                  <span
                    className="w-full h-full rounded-full flex items-center justify-center text-[16px] font-bold"
                    style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink)' }}
                  >
                    {(c.nombre || '?').charAt(0).toUpperCase()}
                  </span>
                )}
                {tieneHuella && (
                  <span
                    title="Huella o cara activa"
                    className="absolute -right-0.5 -bottom-0.5 rounded-full flex items-center justify-center"
                    style={{ width: 20, height: 20, background: '#141519', border: '1.5px solid var(--cf-card)', color: '#F5C518' }}
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
                      <path d="M12 11v2M7 10a5 5 0 0110 0c0 3-1 6-2 8M4 12a8 8 0 0116 0" />
                    </svg>
                  </span>
                )}
              </span>

              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold break-words leading-snug" style={{ color: 'var(--cf-ink)' }}>
                  {cargandoId === c.id ? 'Entrando…' : c.nombre}
                </span>
                <span className="flex items-center flex-wrap gap-1.5 mt-1">
                  <span
                    className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                    style={esDueno
                      ? { background: '#141519', color: '#F5C518' }
                      : { background: 'var(--cf-fill)', color: 'var(--cf-ink-2)' }}
                  >
                    {ROL[c.rol] ?? c.rol}
                  </span>
                  {c.orgNombre && (
                    <span className="text-[11.5px] break-words" style={{ color: 'var(--cf-ink-3)' }}>
                      {c.orgNombre}
                    </span>
                  )}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => onQuitar(c)}
              aria-label={`Quitar la cuenta de ${c.nombre} de este teléfono`}
              className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors"
              style={{ background: 'var(--cf-fill)', border: 0, color: 'var(--cf-ink-3)', cursor: 'pointer' }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        )
      })}

      {/* Acciones ordenadas en barra limpia (1 o 2 columnas según biometría) */}
      <div className={puedeHuella && onHuella ? 'grid grid-cols-2 gap-2.5 mt-1' : 'flex flex-col mt-1'}>
        <button
          type="button"
          onClick={onOtra}
          className="h-11 rounded-[12px] flex items-center justify-center gap-2 text-[13px] font-bold transition-colors"
          style={{
            background: 'var(--cf-card)',
            border: '1px solid var(--cf-border-strong)',
            color: 'var(--cf-ink)',
            cursor: 'pointer',
          }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4M10 17l5-5-5-5M15 12H3" />
          </svg>
          <span>{puedeHuella && onHuella ? 'Otra cuenta' : 'Entrar con otra cuenta'}</span>
        </button>

        {puedeHuella && onHuella && (
          <button
            type="button"
            onClick={onHuella}
            disabled={cargandoHuella}
            className="h-11 rounded-[12px] flex items-center justify-center gap-2 text-[13px] font-bold transition-colors"
            style={{
              background: 'var(--cf-card)',
              border: '1px solid var(--cf-border-strong)',
              color: 'var(--cf-ink)',
              cursor: cargandoHuella ? 'default' : 'pointer',
              opacity: cargandoHuella ? 0.6 : 1,
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M7.86 4.42A9 9 0 0 1 21 12c0 1.37-.1 2.7-.3 4M3.3 8.6A9 9 0 0 0 3 11c0 2.5.5 4.9 1.4 7M12 7a5 5 0 0 1 5 5c0 2.6-.3 5.1-.9 7.5M7 12a5 5 0 0 1 2-4M7.4 16.5A13 13 0 0 0 9 21M12 11v1c0 3.3-.5 6.5-1.6 9.4" />
            </svg>
            <span>{cargandoHuella ? 'Esperando…' : 'Huella / Cara'}</span>
          </button>
        )}
      </div>

      {errorHuella && (
        <p className="text-[12.5px] text-center" style={{ color: 'var(--cf-red-darker)' }}>
          {errorHuella}
        </p>
      )}

      {/* ⚠ CON CUENTAS GUARDADAS NO HABÍA POR DÓNDE RECUPERAR LA CONTRASEÑA (17 oct 2026) */}
      <Link href="/forgot-password" className="flex items-center justify-center text-[13px] font-semibold"
        style={{ minHeight: 40, color: 'var(--cf-ink-2)' }}>
        Olvidé mi contraseña
      </Link>
    </div>
  )
}
