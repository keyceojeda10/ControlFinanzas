'use client'

// components/pantallas/Lucas.jsx — turno 43 · 02/03/04, adenda 07 §5-§7.
//
// LA DECISIÓN DE FONDO DEL PAQUETE:
//
//   Lucas contesta con los COMPONENTES DE LA APP, no con párrafos.
//
// Una frase corta arriba, y debajo el MISMO bloque negro que ya existe en la
// pantalla donde ese dato vive. Un chatbot que escribe "tu ROI mensual es del
// 7,8%" obliga a creerle; uno que muestra el bloque real deja ver de dónde sale.
// Y "Ver la pantalla" lleva al sitio donde el dato vive: Lucas no reemplaza la
// app, la navega.
//
// Si la respuesta es una lista, devuelve las MISMAS tarjetas con riel de estado
// de la lista de clientes. Se leen igual, se tocan igual.
//
// EN ESCRITORIO NO ES UNA HOJA QUE TAPA: es una columna de 396px AL LADO. El
// dueño quiere preguntar algo MIENTRAS mira sus números; taparle el panel para
// contestarle le quita el contexto que le da sentido a la respuesta.

import { useState } from 'react'
import { BloqueOscuro, TiraCifras } from '@/components/cf/primitivos'
import TarjetaCliente from '@/components/cf/TarjetaCliente'
import AccesosCirculos from '@/components/cf/AccesosCirculos'
import BandaLucas from '@/components/lucas/BandaLucas'

/* ══ LA HOJA (spec 2026-12-05-lucas-identidad-design, «Por dentro») ═══════════
   Sube sobre la banda negra con radio 20 arriba. De arriba abajo:
     1. los círculos de acceso: cada uno arranca el encargo en el campo, con sus
        primeras palabras, para que el dueño solo complete «María, 20 mil»;
     2. «Te lo hago ya»: lo que Lucas propone con cifras reales (Task 14), máx. 3;
     3. «Pregúntale»: las preguntas que salen de las alertas del negocio.
   Con conversación, en el teléfono, se pliega; en PC vive en la columna de la
   derecha. Plan 2026-12-04-lucas-super-empleado, Task 10. */

const ICO = {
  pregunta: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9.2 9a3 3 0 015.7 1c0 2-3 3-3 3" /><path d="M12 17h.01" /><circle cx="12" cy="12" r="9" /></svg>,
  rayo:     <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2L4.5 13.5H12L11 22l8.5-11.5H12z" /></svg>,
}

/* Los trazos de cada círculo, a escala 24 (los pinta `AccesosCirculos`). */
const TRAZOS = {
  cobro:    <><rect x="2.5" y="6" width="19" height="12" rx="2.5" /><circle cx="12" cy="12" r="2.6" /><path d="M6 9.5v5M18 9.5v5" /></>,
  prestamo: <><path d="M3 12h12M11 7l5 5-5 5" /><path d="M20 5v14" /></>,
  gasto:    <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>,
  cuaderno: <><path d="M5 4.5A1.5 1.5 0 016.5 3H19v15H6.5A1.5 1.5 0 005 19.5z" /><path d="M5 19.5A1.5 1.5 0 006.5 21H19M9 7h6" /></>,
  informe:  <><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8l-5-5z" /><path d="M14 3v5h5M9 17v-3M12 17v-6M15 17v-2" /></>,
}

/**
 * Abierto desde una ficha (Task 19): los accesos y las preguntas son de ESE
 * cliente o préstamo. El nombre ya va escrito en lo que se prellena; Lucas sabe
 * de quién se habla por el contexto que manda el chat.
 */
export function accesosDeContexto(contexto = {}, { esOwner = false, onPrellenar } = {}) {
  /* «Cobrar hoy» y la ruta (5 dic 2026): lo más útil en la calle es dictar varios
     pagos de una vez y saber quién falta. */
  if (contexto?.tipo === 'cobros' || contexto?.tipo === 'ruta') {
    const deRuta = contexto.tipo === 'ruta' ? ' en esta ruta' : ' hoy'
    return {
      accesos: [
        { id: 'varios', texto: 'Dictar pagos', dorado: true, icono: TRAZOS.cobro, onClick: () => onPrellenar?.('Pagaron: ') },
        { id: 'cobro', texto: 'Un pago', icono: TRAZOS.cobro, onClick: () => onPrellenar?.('Anota un pago de ') },
        { id: 'gasto', texto: 'Gasto', icono: TRAZOS.gasto, onClick: () => onPrellenar?.('Anota un gasto de ') },
      ],
      preguntas: [`¿Quién me falta por cobrar${deRuta}?`, `¿Cuánto llevo cobrado${deRuta}?`, `¿Quién está más atrasado${deRuta}?`],
    }
  }
  const n = contexto?.nombre || 'este cliente'
  if (contexto?.tipo === 'prestamo') {
    return {
      accesos: [
        { id: 'cobro', texto: 'Cobro', dorado: true, icono: TRAZOS.cobro, onClick: () => onPrellenar?.(`Anota un pago de ${n} de `) },
        esOwner && { id: 'renovar', texto: 'Renovar', icono: TRAZOS.prestamo, onClick: () => onPrellenar?.(`Renuévale el préstamo a ${n} por `) },
      ].filter(Boolean),
      preguntas: ['¿Cuánto tiene que pagar hoy para saldarlo?', '¿Cuánto lleva pagado y cuánto le falta?', '¿Cuántos días de atraso tiene?'],
    }
  }
  return {
    accesos: [
      { id: 'cobro', texto: 'Cobro', dorado: true, icono: TRAZOS.cobro, onClick: () => onPrellenar?.(`Anota un pago de ${n} de `) },
      esOwner && { id: 'prestamo', texto: 'Préstamo', icono: TRAZOS.prestamo, onClick: () => onPrellenar?.(`Préstale a ${n} `) },
    ].filter(Boolean),
    preguntas: [`¿Cómo va pagando ${n}?`, `¿Cuánto me debe ${n} y desde cuándo?`, `¿Le presto más a ${n}?`],
  }
}

/**
 * Los cinco encargos. El cobrador ve solo los suyos (Cobro y Gasto: son sus
 * herramientas, `LEGADAS_DEL_COBRADOR` en lib/lucas/catalogo.js); subir el
 * cuaderno es del dueño porque `/api/carga-asesor` no acepta cobradores.
 */
export function accesosDeLucas({ esOwner = false, onPrellenar, onCuaderno, onInformes } = {}) {
  return [
    { id: 'cobro', texto: 'Cobro', dorado: true, icono: TRAZOS.cobro, onClick: () => onPrellenar?.('Anota un pago de ') },
    esOwner && { id: 'prestamo', texto: 'Préstamo', icono: TRAZOS.prestamo, onClick: () => onPrellenar?.('Préstale a ') },
    { id: 'gasto', texto: 'Gasto', icono: TRAZOS.gasto, onClick: () => onPrellenar?.('Anota un gasto de ') },
    esOwner && { id: 'cuaderno', texto: 'Cuaderno', icono: TRAZOS.cuaderno, onClick: () => onCuaderno?.() },
    /* Dejaba la frase del informe a medias y nadie la completaba (11 dic 2026).
       Ahora enseña los informes como botones: lib/lucas/informes-botones. */
    esOwner && { id: 'informe', texto: 'Informe', icono: TRAZOS.informe, onClick: () => onInformes?.() },
  ].filter(Boolean)
}

function Rotulo({ children }) {
  return (
    <span style={{
      fontSize: 11, fontWeight: 700, letterSpacing: '.09em', textTransform: 'uppercase',
      color: 'var(--cf-ink-3)', padding: '0 3px', flex: 'none',
    }}>{children}</span>
  )
}

function Grupo({ children }) {
  return (
    <div style={{
      background: 'var(--cf-card)', border: '1px solid var(--cf-border)',
      borderRadius: 'var(--cf-r-card)', overflow: 'hidden', flex: 'none',
    }}>{children}</div>
  )
}

function Fila({ icono, texto, detalle, colorDetalle, primera, destacada, onClick }) {
  return (
    <button type="button" onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 12, width: '100%', flex: 'none',
      minHeight: 56, padding: '9px 15px', cursor: 'pointer', textAlign: 'left',
      background: 'none', border: 0, borderTop: primera ? 0 : '1px solid var(--cf-hairline)',
    }}>
      <span style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: 32, minWidth: 32, height: 32, borderRadius: 10, flex: 'none',
        background: destacada ? 'var(--cf-gold-tint)' : 'var(--cf-fill)',
        color: destacada ? 'var(--cf-gold-dark)' : 'var(--cf-ink-3)',
      }}>{icono}</span>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--cf-ink)', lineHeight: 1.3 }}>{texto}</span>
        {detalle && <span className="cf-num" style={{ fontSize: 13, color: colorDetalle ?? 'var(--cf-ink-3)', lineHeight: 1.3 }}>{detalle}</span>}
      </span>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--cf-ink-4)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}><path d="M9 6l6 6-6 6" /></svg>
    </button>
  )
}

/**
 * @param {{ accesos: object[], sugerencias: {texto, detalle, pide, rojo?}[], preguntas: string[], onPedir: (t: string) => void, onSoporte?: () => void, onCobroRapido?: () => void }} props
 */
export function Hoja({ accesos = [], sugerencias = [], preguntas = [], onPedir, onSoporte, onCobroRapido }) {
  const tres = sugerencias.slice(0, 3)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 11, padding: '16px 14px 8px' }}>
      {onSoporte && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9, flex: 'none' }}>
          <button
            type="button"
            data-lucas-soporte="1"
            onClick={onSoporte}
            style={{
              display: 'flex', flexDirection: 'column', gap: 7, padding: 12, borderRadius: 16,
              cursor: 'pointer', textAlign: 'left',
              // Plano, sin degradado (las tarjetas no llevan): el tono medio del que tenía.
              background: 'color-mix(in srgb, var(--cf-gold-tint) 45%, var(--cf-card))',
              border: '1px solid var(--cf-gold-border)',
            }}
          >
            <span style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              width: 34, height: 34, borderRadius: 10,
              background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)',
            }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M11.42 15.17 17.25 21A2.652 2.652 0 0 0 21 17.25l-5.877-5.877M11.42 15.17l2.496-3.03c.317-.384.74-.626 1.208-.766M11.42 15.17l-4.655 5.653a2.548 2.548 0 1 1-3.586-3.586l6.837-5.63m5.108-.233c.55-.164 1.163-.188 1.743-.14a4.5 4.5 0 0 0 4.486-6.336l-3.276 3.277a3.004 3.004 0 0 1-2.25-2.25l3.276-3.276a4.5 4.5 0 0 0-6.336 4.486c.091 1.076-.071 2.264-.904 2.95l-.102.085" />
              </svg>
            </span>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--cf-ink)', lineHeight: 1.25 }}>Arreglar o cuadrar</span>
            <span style={{ fontSize: 11, color: 'var(--cf-ink-3)', lineHeight: 1.3 }}>Cuadra caja/bancos, corrige pagos o manda captura</span>
          </button>

          <button
            type="button"
            onClick={onCobroRapido || onSoporte}
            style={{
              display: 'flex', flexDirection: 'column', gap: 7, padding: 12, borderRadius: 16,
              cursor: 'pointer', textAlign: 'left',
              background: 'var(--cf-card)', border: '1px solid var(--cf-border)',
            }}
          >
            <span style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              width: 34, height: 34, borderRadius: 10,
              background: 'var(--cf-fill)', color: 'var(--cf-ink-2)',
            }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {TRAZOS.cobro}
              </svg>
            </span>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--cf-ink)', lineHeight: 1.25 }}>Anotar cobro o gasto</span>
            <span style={{ fontSize: 11, color: 'var(--cf-ink-3)', lineHeight: 1.3 }}>Díctame por audio o sube comprobante Nequi</span>
          </button>
        </div>
      )}

      <AccesosCirculos accesos={accesos}
        style={{ gridTemplateColumns: `repeat(${Math.max(4, accesos.length)}, minmax(0, 1fr))`, paddingBottom: 4 }} />

      {tres.length > 0 && (
        <>
          <Rotulo>Te lo hago ya</Rotulo>
          <Grupo>
            {tres.map((s, i) => (
              <Fila key={s.texto} icono={ICO.rayo} texto={s.texto} detalle={s.detalle}
                colorDetalle={s.rojo ? 'var(--cf-red-dark)' : undefined}
                destacada={i === 0} primera={i === 0} onClick={() => onPedir?.(s.pide)} />
            ))}
          </Grupo>
        </>
      )}

      {preguntas.length > 0 && (
        <>
          <span style={{ height: 4, flex: 'none' }} />
          <Rotulo>Pregúntale</Rotulo>
          <Grupo>
            {preguntas.slice(0, 3).map((t, i) => (
              <Fila key={t} icono={ICO.pregunta} texto={t} primera={i === 0} onClick={() => onPedir?.(t)} />
            ))}
          </Grupo>
        </>
      )}
    </div>
  )
}

/* ── Contestando (turno 43·02) ─────────────────────────────────────────── */

function Burbuja({ children }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end', flex: 'none' }}>
      <span style={{
        maxWidth: '82%', padding: '10px 14px',
        background: '#15161A', color: '#F3F3F6',
        borderRadius: '16px 16px 4px 16px',
        fontSize: 14, lineHeight: 1.4,
      }}>{children}</span>
    </div>
  )
}

function Chip({ children, onClick }) {
  return (
    <button type="button" onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'center', gap: 7, flex: 'none',
      height: 38, padding: '0 15px', borderRadius: 999, cursor: 'pointer',
      background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
      fontSize: 13, fontWeight: 600, color: 'var(--cf-ink)',
    }}>{children}</button>
  )
}

function Respuesta({ pregunta, frase, bloque, clientes, chips = [], siguientes = [], onElegir, onChip }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 13, padding: '14px 14px 6px' }}>
      <Burbuja>{pregunta}</Burbuja>

      {/* Una frase, plana. El párrafo no es la respuesta: es la entrada a ella. */}
      <span style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--cf-ink)', flex: 'none' }}>
        {frase}
      </span>

      {/* El MISMO bloque negro de la pantalla donde ese dato vive. */}
      {bloque && (
        <BloqueOscuro etiqueta={bloque.etiqueta} cifra={bloque.cifra} unidad={bloque.unidad} tono={bloque.tono}>
          {bloque.nota && (
            <span style={{ fontSize: 12.5, color: '#A3A8B2', lineHeight: 1.4, marginTop: -2 }}>
              {bloque.nota}
            </span>
          )}
          {bloque.columnas && (
            <>
              <span style={{ height: 1, background: 'rgba(255,255,255,.09)' }} />
              <TiraCifras columnas={bloque.columnas} sobreOscuro />
            </>
          )}
        </BloqueOscuro>
      )}

      {/* Si la respuesta es una lista, son las MISMAS tarjetas de la lista de
          clientes. Inventar una tarjeta "de chat" obligaría a aprenderla. */}
      {clientes?.map((c, i) => <TarjetaCliente key={i} {...c} />)}

      {chips.length > 0 && (
        <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', flex: 'none' }}>
          {chips.map((c) => (
            <Chip key={c.texto} onClick={() => onChip?.(c)}>
              {c.pdf && (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3v12M7.5 10.5L12 15l4.5-4.5M4 20h16" />
                </svg>
              )}
              {c.texto}
            </Chip>
          ))}
        </div>
      )}

      {/* Las DOS preguntas que siguen a ESA, no las cinco del principio. Quien
          pregunta por su ganancia va a querer saber qué ruta le rinde menos. */}
      {siguientes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, flex: 'none', paddingTop: 2 }}>
          {siguientes.map((s) => (
            <button key={s} type="button" onClick={() => onElegir?.(s)} style={{
              display: 'flex', alignItems: 'center', gap: 8, alignSelf: 'flex-start',
              maxWidth: '100%', padding: '9px 13px', borderRadius: 13, cursor: 'pointer',
              background: 'var(--cf-fill)', border: 0, textAlign: 'left',
              fontSize: 13, color: 'var(--cf-ink-2)', lineHeight: 1.35,
            }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--cf-ink-4)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}>
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/* ── Compositor ────────────────────────────────────────────────────────────
   «Escríbele…» con el clip ADENTRO (subir la cartera, Task 9) y Enviar también
   adentro; a la derecha, el micrófono, del alto del campo (lo pone quien llama:
   en el chat es `VoiceInput`, que conserva todo lo que hacía).

   Mientras graba, el campo se esconde con `display: none` y la voz ocupa la
   fila. NO se cambia el árbol: si `VoiceInput` se desmontara, perdería la
   grabación a medias. */
export function Compositor({
  valor = '', onCambiar, onEnviar, onKeyDown, campoRef, deshabilitado = false,
  clip = null, voz = null, grabando = false, adjuntos = null, tieneAdjuntos = false,
}) {
  const listo = valor.trim().length > 0 || tieneAdjuntos
  return (
    <div style={{
      flex: 'none', borderTop: '1px solid var(--cf-border)', background: 'var(--cf-card)',
      padding: '10px 12px max(10px, env(safe-area-inset-bottom))',
      position: 'relative',
    }}>
      {adjuntos}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
        <div className="cf-lucas-caja" style={{
          flex: 1, minWidth: 0, display: grabando ? 'none' : 'flex', alignItems: 'flex-end', gap: 2,
          minHeight: 52, padding: 5, borderRadius: 16,
          background: 'var(--cf-surface)', border: '1.5px solid var(--cf-border-strong)',
        }}>
          {clip}
          <textarea
            ref={campoRef}
            value={valor}
            onChange={(e) => onCambiar?.(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Escríbele…"
            rows={1}
            disabled={deshabilitado}
            className="resize-none outline-none"
            style={{
              flex: 1, minWidth: 0, minHeight: 40, maxHeight: 120, padding: '9px 8px', lineHeight: 1.45,
              background: 'transparent', border: 0, color: 'var(--cf-ink)',
              fontSize: 16,   // menos de 16 y iOS hace zoom al enfocar
            }}
          />
          {/* Un botón dorado sin nada que enviar es una promesa vacía: arranca apagado. */}
          <button type="button" aria-label="Enviar" disabled={deshabilitado || !listo}
            onClick={() => onEnviar?.()}
            style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none',
              width: 40, height: 40, borderRadius: 999, border: 0,
              cursor: listo ? 'pointer' : 'default',
              background: listo ? 'var(--cf-gold)' : 'transparent',
              color: listo ? 'var(--cf-gold-ink)' : 'var(--cf-ink-4)',
            }}>
            <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
              <path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" />
            </svg>
          </button>
        </div>
        {voz && <div style={{ flex: grabando ? 1 : 'none', minWidth: 0, display: 'flex', justifyContent: 'center' }}>{voz}</div>}
      </div>
      {/* «Puede cometer errores» no tranquiliza a quien decide sobre plata: lo que
          importa es de dónde salen los números. Sin «Toca para hablarle»: con el
          micrófono se entiende solo (Carlos, 5 dic), y el rótulo de dos renglones
          apretaba la barra. */}
      <p style={{ margin: '6px 0 0', textAlign: 'center', fontSize: 11, color: 'var(--cf-ink-3)', lineHeight: 1.4 }}>
        Lucas se puede equivocar. Los números salen de tu app.
      </p>
    </div>
  )
}

/* La pantalla entera para la galería de estilo (/estilo). El chat de verdad
   (`AsistenteChat`) arma las mismas piezas con su estado y `VoiceInput`. */
export default function Lucas({
  escritorio = false,
  respuesta,
  preguntas = [], acciones = [], sugerencias,
  onElegir, onChip, onEnviar, onConversaciones, onCerrar,
}) {
  const [texto, setTexto] = useState('')
  const sugs = sugerencias ?? acciones.map((a) => ({ texto: a.texto, pide: a.texto }))
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden',
      background: 'var(--cf-surface)',
      ...(escritorio ? { width: 396, flex: 'none', border: '1px solid var(--cf-border)', borderRadius: 20, boxShadow: 'var(--cf-sh-card)' } : null),
    }}>
      <BandaLucas onConversaciones={onConversaciones} onCerrar={onCerrar} encargosHoy={0} esperanVistoBueno={0} compacta={!!respuesta} />
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', marginTop: respuesta ? 0 : -20, borderRadius: '20px 20px 0 0', background: 'var(--cf-surface)', position: 'relative' }}>
        {respuesta
          ? <Respuesta {...respuesta} onElegir={onElegir} onChip={onChip} />
          : <Hoja accesos={accesosDeLucas({ esOwner: true, onPrellenar: setTexto })} sugerencias={sugs}
              preguntas={preguntas.map((p) => p.texto ?? p)} onPedir={onElegir} />}
      </div>
      <Compositor valor={texto} onCambiar={setTexto} onEnviar={() => { onEnviar?.(texto); setTexto('') }} />
    </div>
  )
}
