'use client'

// components/pantallas/Recibo.jsx — T07-04 recibo.
//
// ══ EL DEUDOR LO VA A GUARDAR ══════════════════════════════════════════════
//
// Esta pantalla no es una confirmación para el cobrador —esa es T15-03, «cobro
// hecho»— sino un COMPROBANTE para el cliente. Por eso el borde troquelado, por
// eso el monto de 40px, y por eso «Recibido por Pepito»: un comprobante sin
// nombre de quien lo dio no zanja ninguna discusión.
//
// ══ EL NÚMERO DE RECIBO NO EXISTE TODAVÍA ══════════════════════════════════
//
// PENDIENTE-BACKEND. La lámina lo dibuja como «CF-2026-04871», pero el modelo
// `Pago` no tiene ningún campo de número ni de código: solo un `id` cuid, que no
// se le puede leer en voz alta a nadie. Un número consecutivo por organización y
// año es una columna nueva más su contador.
//
// Mientras no exista, LA FILA NO SE PINTA. Enseñar el cuid haría un comprobante
// que nadie puede citar; inventar un número haría uno que no se puede verificar.
// Hay una prueba que se muere el día que el campo aparezca en el esquema.
//
// El recibo COMO VISTA sí existe hoy y no necesita número: es la fila del pago
// abierta. Lo que no existe es el código impreso.

import { useEffect, useRef, useState } from 'react'
import LlevasHoy from '@/components/cf/LlevasHoy'
import { guardarSonido, sonidoEncendido } from '@/lib/celebrar'

const VERDE_WA = '#25D366'

function Fila({ etiqueta, valor, mono, cifra }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
      <span style={{ fontSize: 13, color: 'var(--cf-ink-2)', flex: 'none' }}>{etiqueta}</span>
      <span
        className={cifra ? 'cf-fig' : mono ? undefined : 'cf-num'}
        style={{
          flex: 1, minWidth: 0, textAlign: 'right',
          fontSize: cifra ? 16 : mono ? 13 : 14,
          fontWeight: cifra ? 600 : mono ? 600 : 700,
          fontFamily: mono ? 'ui-monospace, monospace' : undefined,
        }}
      >{valor}</span>
    </div>
  )
}

/* ══ LA CAPA DEL COMPROBANTE ══════════════════════════════════════════════
 *
 * ⚠ ESTABA ESCRITA DOS VECES —en `RegistrarPago` y en la ficha de la ruta— y es
 * exactamente como este recibo ya divergió antes: se arregla un camino y el otro
 * se queda con el fallo. Vive aquí y la usan los dos.
 *
 * En el TELÉFONO ocupa todo, que es lo correcto: el cobrador acaba de cobrar y
 * esto es lo único que le importa. En un MONITOR salía la misma página estirada
 * de lado a lado —«Cliente ......... Fantasma 4» con metro y medio de puntos en
 * medio— y el dueño lo reportó con captura: «se ve muy fea así estirada, cuando
 * la mayoría de las cosas del sistema son modales». Desde `lg` el fondo se
 * atenúa y el comprobante se centra, como la hoja de cobro de la que viene. */
export const CAPA_RECIBO = {
  /* ⚠ EL FONDO VA POR CLASE, NO EN EL `style`.
     Un estilo en línea le gana SIEMPRE a la clase, así que con
     `background: 'var(--cf-surface)'` inline el `lg:bg-…` no pintaba nada y la
     capa seguía saliendo clara en el monitor. Es la misma trampa que ya está
     escrita en la barra de acción de «Cobrar hoy», y volví a caer.

     `--cf-surface`, no `--cf-bg`: ese token NO EXISTE, y un nombre inventado no
     da error — la capa sale transparente y se ve la lista por detrás. Lo caza
     `tokens-existen.test.js`. */
  className: 'bg-[var(--cf-surface)] '
    + 'lg:bg-[rgba(20,20,28,0.5)] lg:backdrop-blur-[2px] '
    + 'lg:flex lg:items-center lg:justify-center',
  style: { position: 'fixed', inset: 0, zIndex: 10002, overflowY: 'auto' },
}

export function Recibo({
  // ⚠ Sin valor por defecto: con `negocio` vacío se imprimía «Recibido por
  // Juan · Control Finanzas» en el recibo que ve el deudor. El emisor del
  // recibo es quien prestó, nunca el software.
  monto, cliente, saldo, proximoCobro, numero, recibidoPor, negocio = '',
  // `saldoAntes` — lo que se debía JUSTO ANTES de este cobro, ya formateado.
  // Con él la pantalla enseña la resta entera (antes → ahora) en vez de pedirle
  // al cliente que se fíe del resultado. Sin cifra no se pinta: solo existe en
  // el momento del cobro, y en un comprobante reimpreso no hay de dónde sacarla.
  saldoAntes,
  // `frenteACuota` — { cuota, faltaron } o { cuota, deMas }, ya formateados. Solo
  // cuando el pago NO fue la cuota justa: «$200.000 de una cuota de $450.000»
  // salía igual que una cuota completa (soporte del 12 oct 2026).
  frenteACuota = null,
  cuando,
  // `ubicacion` — true si este cobro quedó con su ubicación. Va FUERA del papel:
  // es respaldo de quien cobra y del dueño, no algo que el cliente se lleve.
  ubicacion = false,
  onWhatsApp, onGuardarImagen, onImprimir, onSiguiente,
  telefono,
  // ── LO QUE SOLO TENÍA EL COMPROBANTE VIEJO ──
  // Esta pantalla vivía únicamente en el cobro desde la ruta; los otros dos
  // caminos —la ficha del préstamo y el cobro por QR— sacaban una versión
  // escrita a mano dentro de `RegistrarPago.jsx`. Al unificarlos hay que
  // traerse lo que aquella hacía y ésta no, o el rediseño «pierde funciones en
  // silencio», que ya pasó con el modo abreviado.
  //
  // `titulo` — no todo pago es un pago: también se aplican recargos, descuentos,
  // abonos a capital y pagos de solo interés, y el comprobante lo decía.
  titulo = 'Pago registrado',
  // `offline` — el cobro guardado sin señal. Es el aviso MÁS importante de los
  // cuatro: sin él, el cobrador ve el visto verde y cree que ya subió.
  offline = false,
  // `medioPago` — «Efectivo» o «Transferencia · Nequi». Con la caja discriminada
  // por medio de pago, esto es lo que deja constancia de por dónde entró.
  medioPago,
  // `evidencia` — la foto adjunta. `{ url, subiendo, onAdjuntar }`; sin el
  // objeto no se pinta nada (en la ruta no se usa).
  evidencia,
  // EL NOMBRE DEL SIGUIENTE, no «Siguiente cobro». El pie de T15-03 lo dice
  // literal: «la accion dorada NO es "listo": es el nombre del siguiente,
  // porque en la calle el cobro no termina, SIGUE». Un boton que dice a quien
  // se va ahorra mirar la lista para saberlo.
  siguienteNombre,
  // «Volver a la lista queda de segunda» — existe, pero sin peso.
  onCerrar,
  // ── EL TERCER DATO DE T15-03 ──
  // «Tres datos y una salida: cuánto entró, cuánto le queda al cliente y CÓMO
  // VA EL DÍA — con la barra que el cobrador vigila». Los dos primeros ya
  // estaban (el monto y el saldo); éste faltaba, y es el que dice si se puede
  // ir a casa. `{ texto: '$76.500 de $145.000', porcentaje: 53 }`.
  //
  // Desde el 19 sep, con los NÚMEROS además del texto —`antes`, `ahora`, `meta`,
  // `formatear` y `efectivo`— la barra se vuelve `LlevasHoy`: el total gira de
  // lo que llevaba a lo que lleva y los billetes caen en la billetera. Sin los
  // números sale la barra de siempre.
  progresoDia,
  // Cuando el cobro NO viene de una ruta (ficha, listas, QR) no hay cifra del
  // día a mano: se pide DESPUÉS de guardar (`lib/dia-cobrado.js`) y «Llevas hoy»
  // sale en cuanto llega. `async () => ({ antes, ahora, meta, formatear, efectivo })`.
  cargarProgresoDia,
}) {
  const refMonto = useRef(null)
  const [conSonido, setConSonido] = useState(() => (typeof window === 'undefined' ? true : sonidoEncendido()))
  const tieneNumeros = (p) => p && Number.isFinite(p.antes) && Number.isFinite(p.ahora) && typeof p.formatear === 'function'
  const [progresoCargado, setProgresoCargado] = useState(null)
  useEffect(() => {
    if (tieneNumeros(progresoDia) || !cargarProgresoDia) return
    let vivo = true
    Promise.resolve(cargarProgresoDia()).then((p) => { if (vivo && tieneNumeros(p)) setProgresoCargado(p) }).catch(() => {})
    return () => { vivo = false }
    // Una vez por comprobante.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const dia = tieneNumeros(progresoDia) ? progresoDia : progresoCargado
  const conNumeros = Boolean(dia)
  return (
    <div
      /* ⚠ `lg:w-[520px]` Y NO SOLO `max-w`: dentro de un contenedor flex el
         `w-full` se encoge al contenido, y la tarjeta salía de 289px —más
         estrecha que en el teléfono—. El ancho se fija. */
      className={'w-full max-w-[520px] mx-auto '
        + 'lg:w-[520px] lg:flex-none lg:h-auto lg:max-h-[88vh] lg:my-8 lg:overflow-hidden '
        + 'lg:bg-[var(--cf-card)] lg:rounded-[20px] lg:shadow-2xl'}
      style={{
        height: '100%', minHeight: 0, display: 'flex', flexDirection: 'column',
        color: 'var(--cf-ink)',
      }}>
      <div style={{
        flex: 1, minHeight: 0, overflowY: 'auto', padding: '24px 24px 0',
        display: 'flex', flexDirection: 'column', gap: 20,
      }}>
        {/* ══ LLEVAS HOY VA PRIMERO ══
            Estaba debajo del comprobante y en el teléfono quedaba fuera de la
            pantalla: los billetes caían en una billetera que nadie veía («sale
            al revés de lo que hicimos», el dueño, 19 sep). Arriba se ve entera,
            y los billetes suben desde el monto recibido hasta ella. */}
        {conNumeros && <LlevasHoy progreso={dia} origenRef={refMonto} />}

        <div style={{ position: 'relative', flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
          {/* EL SONIDO SE APAGA AQUÍ, donde suena: hay quien cobra en una tienda
              o en misa, y un control en «Configuración» nadie lo va a buscar.
              Arriba a la derecha, a la altura del visto y al filo del
              comprobante: el sitio de un botón de barra, no en medio de «Llevas
              hoy» (el dueño, 19 sep: «sale como en la mitad»). */}
          {conNumeros && (
            <button type="button" aria-pressed={conSonido}
              aria-label={conSonido ? 'Silenciar el sonido de cobro' : 'Activar el sonido de cobro'}
              onClick={() => { const v = !conSonido; setConSonido(v); guardarSonido(v) }}
              style={{
                position: 'absolute', top: 12, right: -8, width: 40, height: 40, borderRadius: 999,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                background: 'none', border: 0, cursor: 'pointer', color: 'var(--cf-ink-3)',
              }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5 6 9H3v6h3l5 4V5z" />
                {conSonido ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <path d="m16 9 5 5M21 9l-5 5" />}
              </svg>
            </button>
          )}
          {/* Verde, no dorado. El dorado de esta pantalla es «siguiente cobro»:
              el visto es un hecho consumado, no la acción que sigue.

              ⚠ SALVO SIN SEÑAL. Un cobro guardado en el teléfono todavía no ha
              subido, y el visto verde diría que sí: el cobrador tiene que saber
              que eso aún le puede faltar al cuadre. Reloj ámbar.

              El fondo va con `--cf-gold-tint`, que el propio fichero de tokens
              describe como «aviso ámbar», NO con `--cf-gold`: ese está reservado
              a seguir la ruta y es el único de la pantalla. Lo defiende una
              prueba, y tiene razón — dos dorados y ninguno destaca. */}
          {/* El visto se DIBUJA y deja dos anillos finos que se abren: el pulso
              del cobro (aprobado el 19 sep, «la animación de pulso»). Sin señal
              no hay fiesta: el reloj ámbar sale quieto. */}
          <span aria-hidden className={offline ? undefined : 'cf-recibo-sello'} style={{
            position: 'relative',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 64, height: 64, minWidth: 64, minHeight: 64, flex: 'none',
            borderRadius: 999,
            background: offline ? 'var(--cf-gold-tint)' : 'var(--cf-green)',
            border: offline ? '1.5px solid var(--cf-gold-dark)' : 'none',
          }}>
            {!offline && <><i className="cf-recibo-anillo" /><i className="cf-recibo-anillo" /></>}
            {offline ? (
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="var(--cf-gold-dark)"
                strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
              </svg>
            ) : (
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#FFF"
                strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path className="cf-recibo-visto" d="M5 13l4 4L19 7" />
              </svg>
            )}
          </span>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
            {/* No todo pago es un pago: también hay recargos, descuentos, abonos
                a capital y pagos de solo interés, y el comprobante viejo los
                nombraba. Llamar «Pago registrado» a un recargo sería mentir en
                el papel que el cliente se guarda. */}
            {/* ⚠ SIN SEÑAL, EL TÍTULO DICE LA VERDAD. Decía «Pago registrado» en
                grande y «guardado en el teléfono» en 13px ámbar debajo: el
                cobrador leía el título, mandaba el recibo y seguía. Al día
                siguiente el cliente seguía en mora y él, convencido de que
                había registrado. El título es lo único que se lee. */}
            <span style={{
              fontFamily: 'var(--font-space-grotesk), system-ui',
              fontSize: 23, fontWeight: 600, letterSpacing: '-.02em', textAlign: 'center',
              color: offline ? 'var(--cf-gold-text)' : undefined,
            }}>{offline ? 'Guardado en el teléfono' : titulo}</span>
            {/* Fecha Y HORA. Dos pagos el mismo día son dos recibos distintos, y
                sin la hora no se distinguen. */}
            {cuando && !offline && (
              <span className="cf-num" style={{ fontSize: 13, color: 'var(--cf-ink-3)' }}>{cuando}</span>
            )}
            {offline && (
              <span style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--cf-ink-2)', textAlign: 'center', maxWidth: 300 }}>
                Sin señal. <strong>Todavía no está en el sistema</strong>: sube solo
                cuando vuelva, y hasta entonces el cliente se verá pendiente.
              </span>
            )}
          </div>
        </div>

        <div style={{
          flex: 'none', background: 'var(--cf-card)', border: '1px solid var(--cf-border)',
          borderRadius: 'var(--cf-r-card)', padding: 22,
          display: 'flex', flexDirection: 'column', gap: 16,
        }}>
          {/* El troquelado va con `dashed`, que es lo que dice «esto se corta y se
              guarda». Un separador continuo es una tarjeta más. */}
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5,
            paddingBottom: 16, borderBottom: '1px dashed var(--cf-border-strong)',
          }}>
            <span style={{
              fontSize: 10, fontWeight: 700, letterSpacing: '.1em',
              textTransform: 'uppercase', color: 'var(--cf-ink-3)',
            }}>Recibió</span>
            <span ref={refMonto} className="cf-fig" style={{ fontSize: 40, letterSpacing: '-.035em' }}>{monto}</span>
          </div>

          <Fila etiqueta="Cliente" valor={cliente} />
          {/* POR DÓNDE ENTRÓ. Va DENTRO del troquelado porque es dato del
              comprobante, no del cobrador: si mañana el cliente reclama que
              transfirió, aquí está escrito. Desde que la caja se discrimina por
              medio de pago (Nequi, Bancolombia, efectivo…) esta línea es la que
              ata el recibo con el cuadre. */}
          {medioPago && <Fila etiqueta="Pagó con" valor={medioPago} />}
          {frenteACuota?.cuota && <Fila etiqueta="Le tocaba" valor={frenteACuota.cuota} cifra />}
          {frenteACuota?.faltaron && <Fila etiqueta="Quedó faltando" valor={frenteACuota.faltaron} cifra />}
          {frenteACuota?.deMas && <Fila etiqueta="Pagó de más" valor={frenteACuota.deMas} cifra />}
          {/* LA RESTA SE LEE DE ARRIBA ABAJO: antes debía, pagó, queda. Va
              pegada al saldo y con el mismo peso de cifra; separarlas o darle
              menos importancia devuelve el problema de origen, que es que el
              cliente solo ve el resultado. */}
          {saldoAntes && <Fila etiqueta="Antes debía" valor={saldoAntes} cifra />}
          {saldo && <Fila etiqueta="Saldo pendiente" valor={saldo} cifra />}
          {proximoCobro && <Fila etiqueta="Próximo cobro" valor={proximoCobro} />}

          {/* PENDIENTE-BACKEND: `Pago` no tiene número de recibo. Sin él, la fila
              no se pinta — ni cuid ni número inventado. */}
          {numero && (
            <div style={{ paddingTop: 16, borderTop: '1px dashed var(--cf-border-strong)' }}>
              <Fila etiqueta="Recibo" valor={numero} mono />
            </div>
          )}

          {/* Quién lo recibió. Sin nombre, el comprobante no zanja nada. */}
          <span style={{
            fontSize: 11, lineHeight: 1.45, color: 'var(--cf-ink-3)', textAlign: 'center',
          }}>
            {recibidoPor ? `Recibido por ${recibidoPor} · ${negocio}` : negocio}
          </span>
        </div>

        {/* ── «UBICACIÓN REGISTRADA» ──
            Desde que el cobro no espera al GPS (20 sep 2026) ya no se nota que la
            ubicación se toma, y el dueño preguntó si seguía. Una línea discreta
            que lo confirma; aparece también cuando llega tarde. */}
        {ubicacion && (
          <span data-recibo-ubicacion style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5,
            fontSize: 11.5, fontWeight: 600, color: 'var(--cf-ink-3)',
          }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 10.5c0 6.5-8 11-8 11s-8-4.5-8-11a8 8 0 1116 0z" /><circle cx="12" cy="10.5" r="2.6" />
            </svg>
            Ubicación registrada
          </span>
        )}

        {/* LA FOTO DE EVIDENCIA. También fuera del troquelado: es respaldo del
            cobrador para cuando alguien discute un cobro, no algo que el cliente
            se lleve. Solo con el pago ya subido —sin `id` en el servidor no hay
            dónde colgarla—, por eso el llamador no pasa `evidencia` si el pago
            quedó offline. */}
        {evidencia && (
          <div style={{ flex: 'none', padding: '0 2px' }}>
            {evidencia.url ? (
              <div style={{
                position: 'relative', borderRadius: 14, overflow: 'hidden',
                border: '1px solid var(--cf-border)',
              }}>
                <img src={evidencia.url} alt="Evidencia del cobro"
                  style={{ display: 'block', width: '100%', height: 128, objectFit: 'cover' }} />
                <span style={{
                  position: 'absolute', right: 8, bottom: 8,
                  display: 'inline-flex', alignItems: 'center', gap: 5,
                  padding: '4px 9px', borderRadius: 999,
                  background: 'rgba(0,0,0,.7)', color: '#FFF', fontSize: 11, fontWeight: 600,
                }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 13l4 4L19 7" />
                  </svg>
                  Foto guardada
                </span>
              </div>
            ) : (
              <button type="button" onClick={evidencia.onAdjuntar} disabled={evidencia.subiendo}
                style={{
                  ...SECUNDARIO, width: '100%', height: 46, fontSize: 14,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  color: 'var(--cf-ink-2)', opacity: evidencia.subiendo ? 0.6 : 1,
                }}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                  <circle cx="12" cy="13" r="3" />
                </svg>
                {evidencia.subiendo ? 'Subiendo…' : 'Adjuntar foto de evidencia'}
              </button>
            )}
          </div>
        )}

        {/* CÓMO VA EL DÍA. Fuera del troquelado a propósito: no es parte del
            comprobante del cliente —a él no le importa la meta de la ruta— sino
            del cobrador que acaba de cobrar. */}
        {progresoDia && !conNumeros && !cargarProgresoDia && (
          <div style={{
            flex: 'none', display: 'flex', flexDirection: 'column', gap: 9,
            padding: '2px 2px 0',
          }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
              <span style={{
                fontSize: 10, fontWeight: 700, letterSpacing: '.1em',
                textTransform: 'uppercase', color: 'var(--cf-ink-3)', flex: 'none',
              }}>Llevas hoy</span>
              <span className="cf-num" style={{ fontSize: 14, fontWeight: 700 }}>{progresoDia.texto}</span>
            </div>
            {/* `flex: none` obligatorio: sin él la barra colapsa a 0px dentro de
                una columna flex y el estado desaparece. */}
            <div style={{
              flex: 'none', height: 7, borderRadius: 999,
              background: 'var(--cf-fill-2)', overflow: 'hidden',
            }}>
              <div style={{
                height: '100%', borderRadius: 999, background: 'var(--cf-green)',
                width: `${Math.max(0, Math.min(100, progresoDia.porcentaje ?? 0))}%`,
              }} />
            </div>
          </div>
        )}
      </div>

      <style>{`
        .cf-recibo-sello { animation: cf-recibo-sello .28s cubic-bezier(.16,1,.3,1) both; }
        .cf-recibo-visto { stroke-dasharray: 22; animation: cf-recibo-visto .32s cubic-bezier(.16,1,.3,1) .12s both; }
        .cf-recibo-anillo { position: absolute; inset: 0; border-radius: 999px; border: 2px solid var(--cf-green);
          opacity: 0; animation: cf-recibo-anillo .7s cubic-bezier(.16,1,.3,1) .2s; }
        .cf-recibo-anillo + .cf-recibo-anillo { animation-delay: .34s; }
        @keyframes cf-recibo-sello { from { opacity: 0; transform: scale(.86) } to { opacity: 1; transform: none } }
        @keyframes cf-recibo-visto { from { stroke-dashoffset: 22 } to { stroke-dashoffset: 0 } }
        @keyframes cf-recibo-anillo { from { opacity: .5; transform: scale(1) } to { opacity: 0; transform: scale(2.3) } }
        @media (prefers-reduced-motion: reduce) {
          .cf-recibo-sello, .cf-recibo-visto, .cf-recibo-anillo { animation: none; }
        }
      `}</style>

      <div style={{
        flex: 'none', padding: '14px 24px 24px',
        display: 'flex', flexDirection: 'column', gap: 10,
      }}>
        {/* Verde WhatsApp: la excepción de marca externa permitida. Apagado sin
            teléfono, que es lo que pasa en la mitad de los clientes cargados en
            la calle. */}
        {onWhatsApp && <button
          type="button"
          disabled={!telefono}
          onClick={onWhatsApp}
          style={{
            height: 54, border: 'none', borderRadius: 14,
            background: telefono ? VERDE_WA : 'var(--cf-fill-2)',
            color: telefono ? '#FFF' : 'var(--cf-ink-3)',
            cursor: telefono ? 'pointer' : 'default',
            font: 'inherit', fontSize: 16, fontWeight: 700,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9,
          }}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg>
          {telefono ? 'Enviar por WhatsApp' : 'Sin teléfono para enviarlo'}
        </button>}

        <div style={{ display: 'flex', gap: 10 }}>
          {/* «Ver el recibo», no «Guardar imagen»: desde el 14 sep 2026 esto
              abre la vista previa, y desde ella se manda o se guarda. Un botón
              dice lo que va a pasar al tocarlo. */}
          <button type="button" onClick={onGuardarImagen} style={SECUNDARIO}>Ver el recibo</button>
          <button type="button" onClick={onImprimir} style={SECUNDARIO}>Imprimir</button>
        </div>

        {/* El único dorado: seguir la ruta. Quien cobra va casa por casa. */}
        {onSiguiente && (
          <button type="button" onClick={onSiguiente} style={{
            height: 44, border: 'none', borderRadius: 14,
            background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)', cursor: 'pointer',
            font: 'inherit', fontSize: 15, fontWeight: 700,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>{siguienteNombre ? `Sigue: ${siguienteNombre}` : 'Siguiente cobro'}</button>
        )}

        {/* De segunda, como pide la lamina: sin relleno y sin borde. */}
        {onCerrar && (
          <button type="button" onClick={onCerrar} style={{
            height: 40, border: 0, background: 'none', cursor: 'pointer',
            font: 'inherit', fontSize: 14, fontWeight: 700, color: 'var(--cf-ink-3)',
          }}>{siguienteNombre ? 'Volver a la lista' : 'Listo'}</button>
        )}
      </div>
    </div>
  )
}

const SECUNDARIO = {
  flex: 1, minWidth: 0, height: 48, borderRadius: 14, cursor: 'pointer',
  background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
  color: 'var(--cf-ink)', font: 'inherit', fontSize: 14, fontWeight: 600,
}
