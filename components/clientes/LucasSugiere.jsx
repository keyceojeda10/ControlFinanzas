'use client'

// components/clientes/LucasSugiere.jsx — E05, la recomendación con marca y acción.
//
// ══ ERA UN BANNER GRIS CON UNA CHISPA Y UNA ✕ ══════════════════════════════
//
// Indistinguible de un aviso del sistema, y decía una frase: «lleva 80% pagado
// — cliente con buen historial de pago». Cierto y sin salida: para actuar había
// que ir a buscar el tope, el historial y el botón de prestar.
//
// De la lámina: «una recomendación sin monto y sin botón es una frase; con los
// dos, es una decisión que el dueño toma en dos segundos».
//
// Y al pie va el descargo que la hace honesta: la app no aprueba un crédito,
// resume lo que ya sabe. El monto sale del tope que el propio dueño puso.

import { useState, useEffect } from 'react'
import MarcaLucas from '@/components/lucas/MarcaLucas'

/* ⚠ LA ESTRELLA NO ESTÁ CENTRADA EN SU PROPIO LIENZO.
   El trazado va de y=2 (la punta) a y=18 (las patas): su centro visual está en
   y=10, no en y=12, que es el centro del `viewBox`. Con `alignItems: center` el
   navegador centra la CAJA del svg, no el dibujo que hay dentro, así que en el
   cuadro dorado de 30px el icono quedaba 1,3px alto — poco, pero se ve.
   Reportado: «el icono de lucas no se ve centrado en su cuadro».

   Se baja el dibujo 2 unidades con un `translate` en vez de reescribir el
   trazado a mano: es reversible y se entiende de un vistazo. */

export default function LucasSugiere({ sugerencia, onPrestar, onOtroMonto, claveCierre, onPreguntar }) {
  /* El cierre se recuerda en `sessionStorage` con el MISMO patrón que
     `AiTipBanner`: se guarda el TITULAR, no un simple «cerrado». Así, si la
     situación del cliente cambia —se pone al día, abre otro préstamo— el aviso
     nuevo vuelve a salir en vez de quedarse mudo para siempre. */
  const [cerrado, setCerrado] = useState(false)
  const titularActual = sugerencia?.titular ?? null

  useEffect(() => { setCerrado(false) }, [titularActual])
  useEffect(() => {
    if (!claveCierre || !titularActual || typeof window === 'undefined') return
    if (sessionStorage.getItem(`lucas-cerrado-${claveCierre}`) === titularActual) setCerrado(true)
  }, [claveCierre, titularActual])

  if (!sugerencia?.titular || cerrado) return null
  const { tono, titular, porque, etiqueta, monto } = sugerencia
  const esOferta = tono === 'oferta' && monto > 0 && !!onPrestar

  const cerrar = () => {
    setCerrado(true)
    if (claveCierre && typeof window !== 'undefined') {
      sessionStorage.setItem(`lucas-cerrado-${claveCierre}`, titular)
    }
  }

  /* ⚠ SE PUEDE CERRAR SOLO CUANDO NO HAY NADA QUE HACER.
     Este bloque perdió su ✕ a propósito: la lámina lo convirtió de aviso
     descartable en una decisión con monto y botón, y una decisión no se cierra,
     se toma.

     Pero cuando NO es una oferta —«ya tiene 3 préstamos abiertos», «se atrasó un
     día»— no trae botones: es una advertencia, y una advertencia que no se puede
     quitar de en medio molesta cada vez que se abre la ficha. Reportado con
     captura: «tampoco permite cerrarlo».

     Con oferta la ✕ NO sale: ahí hay dos botones y cerrar sería esquivar la
     decisión, que es justo lo que el rediseño vino a evitar. */
  const sePuedeCerrar = !esOferta && !!claveCierre

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{
        // Claro, no un tercer bloque negro bajo la banda de la ficha (19 nov 2026).
        background: 'var(--cf-gold-tint)', borderRadius: 18, padding: '17px 19px',
        border: '1px solid color-mix(in srgb, var(--cf-gold-dark) 22%, transparent)',
        display: 'flex', flexDirection: 'column', gap: 12,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{
            width: 30, height: 30, flex: 'none', borderRadius: 10,
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            // Carbón con «la voz» clara: sobre dorado se perdía la barra dorada (spec 2026-12-05).
            background: '#15161A',
          }}><MarcaLucas tam={18} sobreOscuro /></span>
          <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: 'var(--cf-ink)' }}>
            Lucas te sugiere
          </span>
          {etiqueta && (
            <span style={{
              flex: 'none', fontSize: 12, color: 'var(--cf-ink-3)',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>{etiqueta}</span>
          )}
          {sePuedeCerrar && (
            <button
              type="button"
              onClick={cerrar}
              aria-label="Cerrar la sugerencia"
              style={{
                flex: 'none', width: 26, height: 26, marginRight: -6, padding: 0,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                border: 0, background: 'none', cursor: 'pointer', color: 'var(--cf-ink-3)',
                borderRadius: 8,
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        {/* El titular lleva la cifra dentro, en dorado: es lo que se lee de un
            vistazo y lo que decide. */}
        <p style={{ margin: 0, fontSize: 16, fontWeight: 700, lineHeight: 1.35, color: 'var(--cf-ink)' }}>
          {esOferta ? partirEnLaCifra(titular) : titular}
        </p>

        {porque && (
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--cf-ink-2)' }}>
            {porque}
          </p>
        )}

        {esOferta && (
          <div style={{
            display: 'flex', gap: 8, paddingTop: 12,
            borderTop: '1px solid color-mix(in srgb, var(--cf-gold-dark) 22%, transparent)',
          }}>
            <button
              type="button"
              onClick={() => onPrestar(monto)}
              style={{
                flex: 1, minWidth: 0, height: 44, borderRadius: 13, border: 0, cursor: 'pointer',
                background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)',
                font: 'inherit', fontSize: 14, fontWeight: 700,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}
            >
              Prestarle ${Math.round(monto).toLocaleString('es-CO')}
            </button>
            {onOtroMonto && (
              <button
                type="button"
                onClick={onOtroMonto}
                style={{
                  flex: 'none', height: 44, padding: '0 16px', borderRadius: 13, cursor: 'pointer',
                  background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
                  color: 'var(--cf-ink)', font: 'inherit', fontSize: 14, fontWeight: 700,
                }}
              >
                Otro monto
              </button>
            )}
          </div>
        )}

        {/* EL SELLO ES UNA PUERTA (Task 19). Carlos: «son solamente recomendaciones
            con el sello de Lucas… colocar un Lucas real». Abre Lucas en una hoja
            que ya sabe de qué cliente se habla. */}
        {onPreguntar && (
          <button type="button" onClick={onPreguntar} className="cf-pulsa" style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, height: 44, borderRadius: 13,
            background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)', cursor: 'pointer',
            color: 'var(--cf-ink)', font: 'inherit', fontSize: 14, fontWeight: 700,
          }}>
            <span>Pregúntale a Lucas</span>
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m8.25 4.5 7.5 7.5-7.5 7.5" /></svg>
          </button>
        )}
      </div>

      {/* ⚠ EL DESCARGO NO ES LETRA PEQUEÑA DE ADORNO. La app no está aprobando
          un crédito: está recordando el tope que el dueño puso y cómo le ha
          pagado ese cliente. Decirlo es lo que hace honesta la sugerencia. */}
      {esOferta && (
        <p style={{
          margin: 0, padding: '10px 15px', borderRadius: 13,
          background: 'var(--cf-card)', border: '1px solid var(--cf-border)',
          fontSize: 11.5, lineHeight: 1.45, color: 'var(--cf-ink-3)',
        }}>
          Es una sugerencia, no una aprobación. Sale del tope que le pusiste y de
          cómo te ha pagado.
        </p>
      )}
    </div>
  )
}

/* La cifra del titular, en dorado. Se parte por el «$…» en vez de recomponer la
   frase: así el texto lo escribe quien decide qué decir —`clienteTips`— y aquí
   solo se le da color. */
function partirEnLaCifra(texto) {
  const m = /\$[\d.,]+/.exec(texto)
  if (!m) return texto
  return (
    <>
      {texto.slice(0, m.index)}
      <span style={{ color: 'var(--cf-gold)', fontWeight: 700 }}>{m[0]}</span>
      {texto.slice(m.index + m[0].length)}
    </>
  )
}
