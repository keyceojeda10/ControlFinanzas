'use client'
/* ══ LA COLUMNA DE LUCAS EN EL CHAT ═══════════════════════════════════════════
 *
 * Carlos, 5 dic 2026: «se ven muy raras las burbujas». En la captura, la marca
 * de Lucas salía diminuta y suelta al pie de CADA burbuja, y las tarjetas iban
 * a todo el ancho, fuera de su columna: no se sabía qué decía Lucas y qué era
 * de la app.
 *
 * Ahora todo lo de Lucas (texto o tarjeta) va en una sola columna: la marca en
 * su círculo carbón arriba, solo en el PRIMER mensaje de cada tanda, y un hueco
 * del mismo ancho en los siguientes para que todo quede alineado.
 * Plan 2026-12-04-lucas-super-empleado, Task 17.
 */
import MarcaLucas from '@/components/lucas/MarcaLucas'

export const ANCHO_MARCA = 28

export default function FilaLucas({ primero = true, children }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
      {primero ? (
        <span aria-hidden="true" className="shrink-0 inline-flex items-center justify-center"
          style={{ width: ANCHO_MARCA, height: ANCHO_MARCA, borderRadius: 999, background: '#15161A', border: '1px solid var(--cf-border-strong)', marginTop: 2 }}>
          <MarcaLucas tam={14} sobreOscuro estado="quieto" />
        </span>
      ) : (
        <span aria-hidden="true" className="shrink-0" style={{ width: ANCHO_MARCA }} />
      )}
      <div style={{ flex: 1, minWidth: 0, maxWidth: 560 }}>{children}</div>
    </div>
  )
}
