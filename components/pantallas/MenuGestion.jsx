'use client'

// components/pantallas/MenuGestion.jsx — T05-01 menú de gestión · T15-03 cobro hecho.
//
// ══ EL COLOR VUELVE A SU SEMÁNTICA ══════════════════════════════════════════
//
// Hoy este menú son mosaicos de dos columnas teñidos de cinco colores —renovar
// morado, modificar plazo azul, día de cobro ámbar, recargo rojo, descuento
// verde— donde EL COLOR NO SIGNIFICA NADA. Y «días sin cobro», por venir en gris,
// parece deshabilitado.
//
// Aquí son filas, y el color solo aparece donde dice algo: SOLO «MOVER A
// PERDIDOS» VA EN ROJO, porque es la única que reconoce una pérdida.
//
// ══ CADA FILA TRAE SU VALOR ACTUAL ══════════════════════════════════════════
//
// «Modificar el plazo · 30 días», «Días sin cobro · domingos». Sin el valor hay
// que entrar a cada hoja para saber cómo está el préstamo — y la mitad de las
// veces se entra solo a mirar. Con el valor al lado, el menú contesta sin abrir
// nada.
//
// Las hojas que abre cada fila ya existen en `Gestion.jsx` (turnos 13 y 19). Esto
// es lo que faltaba: la puerta.

import { BotonMinutoProfe } from '@/components/tutoriales/PiezasProfe'
import { ROTULO_GRUPO } from '@/components/cf/ajustes'

const ROJO = 'var(--cf-red-dark)'

/* ── EL MINUTO DEL PROFE EN CADA OPCIÓN (Adenda 6, C) ──
   Tocar la fila hace la acción; tocar el botón del minuto abre el video en la
   parte de esa opción. Va con fondo propio para que nadie lo toque queriendo
   hacer la acción. `junto` es el texto del catálogo, tal cual, aunque la fila
   diga otra cosa («Anular» es la fila «Anular el préstamo»). Las filas que no
   están aquí no llevan minuto. */
const MINUTO_DE_FILA = {
  renovar: ['prestamos-renovar', 'Renovar el préstamo'],
  financiar: ['prestamos-financiar', 'Financiar el saldo'],
  recargo: ['prestamos-recargo', 'Recargo por mora'],
  descuento: ['prestamos-recargo', 'Descuento'],
  dia: ['prestamos-cuando', 'Día de cobro'],
  proximo: ['prestamos-cuando', 'Próximo cobro'],
  sincobro: ['prestamos-cuando', 'Días sin cobro'],
  plazo: ['prestamos-plazo', 'Modificar el plazo'],
  anticipado: ['prestamos-paga-todo', 'Cerrar anticipado'],
  'cambiar-modo': ['prestamos-cambiar-modo', 'Cambiar el modo de cobro'],
  perdidos: ['prestamos-cerrar', 'Marcar como clavo'],
  recuperar: ['prestamos-cerrar', 'Marcar como clavo'],
  cancelar: ['prestamos-cerrar', 'Anular'],
  eliminar: ['prestamos-cerrar', 'Eliminar'],
}

/* El nombre de cada grupo, como los del índice de Configuración (estilo «Mi
   cuenta», 18 nov 2026): en palabras normales y en gris. */
function Rotulo({ children }) {
  return <span style={ROTULO_GRUPO}>{children}</span>
}

function Fila({ id, nombre, valor, peligro, onIr, primera }) {
  const minuto = MINUTO_DE_FILA[id]
  return (
    <div style={{
      display: 'flex', alignItems: 'center', width: '100%',
      borderTop: primera ? 'none' : '1px solid var(--cf-hairline)',
    }}>
    <button
      type="button"
      onClick={onIr}
      style={{
        display: 'flex', alignItems: 'center', gap: 13, flex: 1, minWidth: 0,
        height: 52, padding: '0 16px', background: 'none', border: 0,
        cursor: 'pointer', textAlign: 'left', font: 'inherit',
        // El rojo NO es un aviso de peligro genérico: es que esta acción reconoce
        // una pérdida. Ninguna otra fila lleva color.
        color: peligro ? ROJO : 'var(--cf-ink)',
      }}
    >
      <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600 }}>{nombre}</span>
      {/* El valor actual, en gris y sin negrita: informa, no compite con el
          nombre de la acción. */}
      {valor && (
        <span className="cf-num" style={{ fontSize: 13, color: 'var(--cf-ink-3)', flex: 'none' }}>
          {valor}
        </span>
      )}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--cf-chevron)"
        strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}>
        <path d="M9 5l7 7-7 7" />
      </svg>
    </button>
    {minuto && <BotonMinutoProfe id={minuto[0]} junto={minuto[1]} style={{ marginRight: 6 }} />}
    </div>
  )
}

export function MenuGestion({
  titulo = 'Gestionar préstamo', detalle,
  grupos = [], onAccion,
  // ── T21-01 · EL CONSEJO DEL PIE ──
  // La lámina cierra con una frase que no es decoración: «con 36 días de
  // atraso, lo que suele funcionar es BAJAR LA CUOTA antes que el recargo. Un
  // cliente que no puede pagar $14.500 tampoco va a pagar $29.500».
  //
  // Es la única parte de este menú que evita una decisión cara. El recargo es
  // lo primero que se toca cuando alguien se atrasa, y es justo lo que vuelve
  // incobrable el préstamo. Lo calcula quien monta el menú, que es quien sabe
  // los días de mora y la cuota; aquí solo se pinta, y solo si llega.
  consejo,
  // Dentro de una hoja que YA tiene cabecera y asa, las suyas sobran: saldrian
  // dos titulos seguidos. Es lo que me paso al montar caja y cobradores.
  cabecera = true,
}) {
  return (
    <div style={{
      background: 'var(--cf-surface)', color: 'var(--cf-ink)',
      borderRadius: cabecera ? 'var(--cf-r-sheet) var(--cf-r-sheet) 0 0' : 0,
      boxShadow: cabecera ? '0 -12px 32px rgba(20,20,28,.18)' : 'none',
      padding: cabecera ? '10px 0 0' : 0, display: 'flex', flexDirection: 'column',
    }}>
      {cabecera && (
        <span aria-hidden style={{
          width: 38, height: 4, borderRadius: 999, alignSelf: 'center', marginBottom: 14,
          background: 'var(--cf-border-strong)',
        }} />
      )}

      <div style={{ padding: cabecera ? '0 22px 20px' : 0, display: 'flex', flexDirection: 'column', gap: 18 }}>
        {cabecera && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <span style={{
            fontFamily: 'var(--font-space-grotesk), system-ui',
            fontSize: 20, fontWeight: 600, letterSpacing: '-.02em',
          }}>{titulo}</span>
          {/* De quién y cómo va: «Steven Olmos · diario 20% · cuota 22 de 30».
              La hoja se abre desde una lista y el teléfono cambia de mano. */}
          {detalle && (
            <span className="cf-num" style={{ fontSize: 13, color: 'var(--cf-ink-3)' }}>{detalle}</span>
          )}
        </div>
        )}

        {grupos.map((g) => (
          <div key={g.titulo} style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {/* Los grupos dicen QUÉ CAMBIA cada uno: lo que se cobra, cuándo se
                cobra, o el préstamo entero. Nueve acciones sin agrupar obligan a
                leerlas todas para encontrar una. */}
            <Rotulo>{g.titulo}</Rotulo>
            <div style={{
              background: 'var(--cf-card)', border: '1px solid var(--cf-border)',
              borderRadius: 14, overflow: 'hidden',
            }}>
              {g.acciones.map((a, i) => (
                <Fila key={a.id} {...a} primera={i === 0} onIr={() => onAccion?.(a)} />
              ))}
            </div>
          </div>
        ))}

        {consejo && (
          <div style={{
            display: 'flex', alignItems: 'flex-start', gap: 10, flex: 'none',
            padding: '14px 16px', borderRadius: 14,
            background: 'var(--cf-gold-tint)', border: '1px solid var(--cf-gold-border)',
          }}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="var(--cf-gold-dark)"
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              style={{ flex: 'none', marginTop: 1 }}>
              <path d="M12 9v4M12 17h.01" />
              <path d="M10.3 3.8L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.8a2 2 0 00-3.4 0z" />
            </svg>
            <span style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--cf-gold-text)' }}>{consejo}</span>
          </div>
        )}
      </div>
    </div>
  )
}

/* ══ T15-03 · Cobro hecho ══════════════════════════════════════════════════
   EL BOTÓN DORADO ES EL SIGUIENTE CLIENTE, no «listo». Quien acaba de cobrar está
   en la puerta de al lado, y «Siguiente: Carlos Prueba 1» encadena el recorrido
   sin volver a la lista a buscar dónde se había quedado.

   Y la pantalla contesta las dos preguntas que quedan después de cobrar:
   CUÁNTO LE QUEDA DEBIENDO a este cliente, y CUÁNTO LLEVA HOY el cobrador. La
   segunda es la que le dice si va bien o si le falta media ruta.

   El recibo se confirma con el número al que se mandó: sin el número, «recibo
   enviado» no se puede comprobar cuando el cliente diga que no le llegó. */
export function CobroHecho({
  monto, cliente,
  debeEtiqueta = 'Le queda debiendo', debe,
  llevasEtiqueta = 'Llevas hoy', llevas, progreso = 0,
  recibo,
  siguiente, onSiguiente, onVolver,
}) {
  return (
    <div style={{
      height: '100%', minHeight: 0, display: 'flex', flexDirection: 'column',
      color: 'var(--cf-ink)',
    }}>
      <div style={{
        flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 26, padding: '0 32px',
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
          {/* La moneda grande, la misma que cierra el arranque. Aquí no celebra el
              producto: celebra que entró plata. */}
          <span aria-hidden style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 96, minWidth: 96, height: 96, minHeight: 96, flex: 'none',
            borderRadius: 999, background: 'var(--cf-gold)',
            border: '4px solid var(--cf-gold-light)',
            boxShadow: '0 10px 28px rgba(231,164,0,.32)',
          }}>
            <span style={{
              fontFamily: 'var(--font-space-grotesk), system-ui',
              fontSize: 42, fontWeight: 700, color: 'var(--cf-gold-ink)',
            }}>$</span>
          </span>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <span className="cf-fig" style={{
              fontFamily: 'var(--font-space-grotesk), system-ui',
              fontSize: 34, fontWeight: 600, letterSpacing: '-.035em', lineHeight: 1,
            }}>{monto}</span>
            <span style={{ fontSize: 15, color: 'var(--cf-ink-2)', textAlign: 'center' }}>
              cobrados a {cliente}
            </span>
          </div>
        </div>

        <div style={{
          width: '100%', background: 'var(--cf-card)', border: '1px solid var(--cf-border)',
          borderRadius: 'var(--cf-r-card)', padding: '18px 20px',
          display: 'flex', flexDirection: 'column', gap: 13,
        }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
            <span style={{ fontSize: 13, color: 'var(--cf-ink-2)' }}>{debeEtiqueta}</span>
            <span className="cf-fig" style={{
              fontFamily: 'var(--font-space-grotesk), system-ui',
              fontSize: 16, fontWeight: 600, flex: 'none',
            }}>{debe}</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
            <span style={{ fontSize: 13, color: 'var(--cf-ink-2)' }}>{llevasEtiqueta}</span>
            <span className="cf-fig" style={{
              fontFamily: 'var(--font-space-grotesk), system-ui',
              fontSize: 16, fontWeight: 600, flex: 'none',
            }}>{llevas}</span>
          </div>

          <div style={{
            height: 7, borderRadius: 999, background: 'var(--cf-fill)', overflow: 'hidden',
            flex: 'none', display: 'flex',
          }}>
            <span style={{
              width: `${Math.max(0, Math.min(100, progreso))}%`, height: 7,
              borderRadius: 999, background: 'var(--cf-gold)', flex: 'none',
            }} />
          </div>

          {/* CON EL NÚMERO. Sin él, «recibo enviado» no se puede comprobar cuando
              el cliente diga que no le llegó. */}
          {recibo && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 9,
              paddingTop: 12, borderTop: '1px solid var(--cf-hairline)',
            }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="#25D366" style={{ flex: 'none' }}><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg>
              <span className="cf-num" style={{ flex: 1, minWidth: 0, fontSize: 12, color: 'var(--cf-ink-2)' }}>
                {recibo}
              </span>
            </div>
          )}
        </div>
      </div>

      <div style={{
        flex: 'none', padding: '14px 22px 24px', display: 'flex', flexDirection: 'column', gap: 10,
      }}>
        {/* SIGUIENTE, con nombre y flecha. Volver a la lista existe pero queda de
            segunda: quien cobra va casa por casa, no lista por lista. */}
        {siguiente && onSiguiente && (
          <button type="button" onClick={onSiguiente} style={{
            width: '100%', height: 54, border: 'none', borderRadius: 14, cursor: 'pointer',
            background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)', font: 'inherit',
            fontSize: 17, fontWeight: 700,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
          }}>
            Siguiente: {siguiente}
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M14 7l5 5-5 5" />
            </svg>
          </button>
        )}
        {onVolver && (
          <button type="button" onClick={onVolver} style={{
            width: '100%', height: 50, borderRadius: 14, cursor: 'pointer',
            background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
            font: 'inherit', fontSize: 15, fontWeight: 600, color: 'var(--cf-ink-2)',
          }}>Volver a la lista</button>
        )}
      </div>
    </div>
  )
}
