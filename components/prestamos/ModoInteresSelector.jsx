'use client'
import { useState } from 'react'
import { formatMoney } from '@/lib/i18n'
import { calcularPrestamo } from '@/lib/calculos'
import { etiquetaModo } from '@/lib/dinero/modos'

// `base` dice QUÉ SIGNIFICA el porcentaje que escribió el prestamista. No es
// cosmético: el mismo "20%" vale tres cosas distintas según el modo.
//   'mes'     -> se prorratea por los días que dure el préstamo
//   'total'   -> es del préstamo completo; el plazo no cambia el interés
//   'periodo' -> se cobra ENTERO en cada cobro (semanal = 20% por semana)
const BASES = {
  mes:     { texto: 'El % es por mes',             color: 'var(--cf-ink-2)' },
  total:   { texto: 'El % es de todo el préstamo', color: 'var(--cf-green-dark)' },
  periodo: { texto: 'El % es por cada cobro',      color: 'var(--cf-gold-dark)' },
}

/* El NOMBRE de cada modo sale del diccionario único (`etiquetaModo`): aquí el
   clásico se llamaba «Cuota fija» y en el resto del sistema «Clásico», y el
   profe de los tutoriales los dice en voz alta (DETALLES-PRESTAMOS #49). La
   frase que explica qué hace queda debajo del nombre. */
const MODOS = [
  {
    key: 'fijo', label: etiquetaModo('fijo'), frase: 'Cuota fija', tag: 'Recomendado', base: 'mes', avanzado: false,
    desc: 'La cuota es igual todas las veces. Capital e interés repartidos parejo. Es el más usado.',
    formula: 'Interés = Monto × % × meses.  Cuota = (Monto + Interés) ÷ número de cobros.',
  },
  {
    key: 'unico', label: etiquetaModo('unico'), frase: 'Interés de una sola vez', tag: null, base: 'total', avanzado: false,
    desc: 'Cobras el interés una sola vez, dure lo que dure. Si prestas $250.000 al 20%, son $50.000 así sean 6 semanas o 6 meses.',
    formula: 'Interés = Monto × % (una sola vez).  Cuota = (Monto + Interés) ÷ cobros.',
  },
  {
    key: 'solo_interes', label: etiquetaModo('solo_interes'), frase: 'Solo interés, capital al final', tag: null, base: 'periodo', avanzado: false,
    desc: 'Cada cobro es solo interés. El capital completo vuelve al final, en una cuota grande.',
    formula: 'Cada cobro = Capital × %.  El último cobro incluye el capital completo.',
  },
  {
    key: 'saldo', label: etiquetaModo('saldo'), frase: 'Interés sobre lo que falta', tag: 'Como los bancos', base: 'mes', avanzado: false,
    desc: 'El interés se calcula sobre lo que aún debe: a medida que abona capital, el interés baja.',
    formula: 'Cuota fija (sistema francés). El interés de cada cuota = saldo pendiente × %; el resto abona capital.',
  },
  {
    key: 'manual', label: etiquetaModo('manual'), frase: 'Yo decido la cuota', tag: null, base: null, avanzado: false,
    desc: 'Tú pones la cuota exacta. El sistema calcula cuántos cobros hacen falta. Aquí el % no se usa.',
    formula: 'Tú fijas la cuota. Número de cobros = Total a pagar ÷ cuota.',
  },
  {
    key: 'lineal', label: etiquetaModo('lineal'), frase: 'Cuota que va bajando', tag: null, base: 'periodo', avanzado: true,
    desc: 'El capital se divide parejo y el interés baja cada cobro, porque va sobre lo que falta.',
    formula: 'Capital ÷ cobros (parejo) + interés del período (saldo × %). La cuota baja cada vez.',
  },
  {
    key: 'lineal_dinamico', label: etiquetaModo('lineal_dinamico'), frase: 'Cuota que se ajusta al pago real', tag: null, base: 'periodo', avanzado: true,
    desc: 'Igual que la que va bajando, pero recalcula los cobros que faltan según lo que de verdad pagó.',
    formula: 'Como decreciente, pero recalcula los cobros restantes según lo ya pagado.',
  },
]

// ─── Asistente: preguntas con EJEMPLOS reales (más claras que la lista) ────
const PREGUNTA_1 = {
  titulo: '¿Cuál se parece más a tu forma de prestar?',
  ayuda: 'Piensa en cómo le cobras a un cliente típico.',
  opciones: [
    { label: 'Le cobro una cuota igual cada vez', ej: 'El cliente paga lo mismo cada cobro hasta terminar de pagar.', next: 'q2' },
    { label: 'Le cobro solo el interés; el capital al final', ej: 'Cada cobro es solo la ganancia. Al final me devuelve todo lo prestado de una.', modo: 'solo_interes' },
    { label: 'Le cobro un interés fijo, una sola vez', ej: 'Presto $100.000 y me devuelve $120.000, se demore lo que se demore.', modo: 'unico' },
    { label: 'Yo decido cuánto paga cada cuota', ej: 'Sin fórmulas: yo pongo el valor exacto de cada cobro.', modo: 'manual' },
  ],
}
const PREGUNTA_2 = {
  titulo: '¿El interés se mantiene, o baja si el cliente abona?',
  ayuda: 'Cuando el cliente adelanta capital, ¿qué pasa con el interés?',
  opciones: [
    { label: 'Se mantiene parejo', ej: 'Cobro el mismo interés sobre lo que presté, de principio a fin. Es lo más común.', modo: 'fijo' },
    { label: 'Baja cuando abona capital', ej: 'Si el cliente adelanta, le cobro interés solo sobre lo que aún debe. Como los bancos.', modo: 'saldo' },
  ],
}

function calcularEjemplo(modo, { monto, tasa, frecuencia, diasPlazo, interesPorMes = false }) {
  const m = Number(monto)
  const p = Number(diasPlazo)
  if (!m || !p) return null
  try {
    return calcularPrestamo({ montoPrestado: m, tasaInteres: Number(tasa), diasPlazo: p, fechaInicio: new Date(), frecuencia, modoInteres: modo, interesPorMes: interesPorMes && modo === 'lineal' })
  } catch { return null }
}

/* ── EL AVISO QUE FALTABA ──────────────────────────────────────────────────
 *
 * Los tres modos con `base: 'periodo'` cobran el porcentaje ENTERO en cada
 * cobro. La pantalla ya lo dice —«El % es por cada cobro»— y la cuenta obedece
 * a esa etiqueta: no hay ningún fallo de cálculo. Lo que pasa es que nadie lee
 * esa línea como «treinta veces».
 *
 * Medido en producción (agosto 2026): de 10.469 préstamos, 446 usan estos
 * modos y cinco cayeron en diario o semanal. Dos los cancelaron al ver la
 * cifra. Uno lleva desde el 6 de agosto sin un pago: $300.000 prestados que
 * pedían SIETE VECES esa plata. Y a otro cliente le llevan cobrados $596.674
 * sobre $200.000, que es correcto y es una barbaridad.
 *
 * Así que se avisa cuando el resultado ya no tiene defensa: el interés iguala o
 * supera a lo que se entrega. Con eso, «Globo mensual a 3 cobros» —que es un
 * uso legítimo y da 60%— no molesta a nadie, y el diario a 30 cobros salta.
 *
 * No bloquea. Es su negocio y su tasa; lo que no puede pasar es que se entere
 * el día que el cliente no vuelve. */
/* La frase corta de un modo («Cuota fija»), para la fila plegada del préstamo nuevo. */
export function fraseDelModo(key) {
  return MODOS.find((m) => m.key === key)?.frase ?? ''
}

export function avisoDelPorcentaje(modo, ej, { monto, tasa }) {
  const m = MODOS.find((x) => x.key === modo)
  if (!m || m.base !== 'periodo' || !ej) return null
  const prestado = Number(monto)
  const interes = Number(ej.totalInteres)
  if (!prestado || !interes || ej.numPeriodos <= 1) return null
  if (interes < prestado) return null
  return {
    cobros: ej.numPeriodos,
    tasa: Number(tasa),
    interes,
    prestado,
    veces: Math.round((interes / prestado) * 10) / 10,
  }
}

const AVISO_ICONO = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="shrink-0 mt-px">
    <path d="M12 9v4M12 17h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
  </svg>
)

/** El cartel, igual en la lista, en el asistente y junto al total.
 *
 * ⚠ SE EXPORTA A PROPÓSITO. Dentro del selector no basta: el simulador enseña
 * los modos en una hoja que SE CIERRA al elegir, así que el aviso se pintaba y
 * desaparecía en el mismo gesto. Un aviso que solo existe donde nadie lo mira
 * es lo mismo que no tenerlo — y en este repo ya pasó con el modo abreviado.
 * Por eso va también donde está el total, que es lo que se lee antes de dar el
 * préstamo. */
export function AvisoPorCobro({ aviso }) {
  if (!aviso) return null
  return (
    <div className="flex items-start gap-2 mt-2 rounded-[10px] p-2.5"
      /* Los tres tokens del aviso rojo del sistema. `--cf-red-darker` es
         justamente «texto rojo dentro de aviso rojo»: existe para esto. */
      style={{ background: 'var(--cf-red-bg)', border: '1px solid var(--cf-red-border)',
        color: 'var(--cf-red-darker)' }}>
      {AVISO_ICONO}
      <p className="text-[13px] leading-snug">
        <span className="font-bold">El {aviso.tasa}% se cobra {aviso.cobros} veces, una en cada cobro.</span>{' '}
        Son <span className="font-semibold tabular-nums">{formatMoney(aviso.interes)}</span> de interés
        sobre <span className="tabular-nums">{formatMoney(aviso.prestado)}</span> prestados
        — <span className="font-semibold">{aviso.veces} veces</span> lo que entregas.
        Si querías cobrar el {aviso.tasa}% una sola vez, el modo es «Interés de una sola vez».
      </p>
    </div>
  )
}

const CHECK = (
  <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M16.704 5.29a1 1 0 010 1.415l-7.997 8a1 1 0 01-1.414 0L3.296 10.71a1 1 0 011.415-1.415l3.29 3.29 7.288-7.295a1 1 0 011.415 0z" clipRule="evenodd" /></svg>
)

/* ── ESTILO «MI CUENTA» (19 nov 2026) ──
   Era todo a 11 px con las etiquetas en mayúsculas («RECOMENDADO»; «COMO LOS
   BANCOS» caía sola en otro renglón). Ahora: nombre a 16, la frase al lado, la
   etiqueta como pastilla y lo que explica a 13. `sinRotulo`: la página ya trae
   su título («¿Cómo cobra el interés?») y «Modo de interés» lo repetía. */
const PASTILLA = { display: 'inline-flex', alignItems: 'center', height: 24, padding: '0 9px', borderRadius: 999, fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }

export default function ModoInteresSelector({ interesPorMes = false, modoInteres, onChange, calculo, monto, tasa, frecuencia, diasPlazo, preferido = null, onGuardarPreferido, sinRotulo = false }) {
  // paso: 'lista' | 'q1' | 'q2' | 'resultado'
  const [paso, setPaso] = useState('lista')
  const [sugerido, setSugerido] = useState(null)
  const [verAvanzados, setVerAvanzados] = useState(false)

  const ctx = { monto, tasa, frecuencia, diasPlazo, interesPorMes }
  const modoData = (k) => MODOS.find(m => m.key === k)

  const elegirOpcion = (op) => {
    if (op.next === 'q2') { setPaso('q2'); return }
    if (op.modo) { setSugerido(op.modo); setPaso('resultado') }
  }

  const aplicarSugerido = (comoPredeterminado) => {
    onChange(sugerido)
    if (comoPredeterminado && onGuardarPreferido) onGuardarPreferido(sugerido)
    setPaso('lista')
    if (modoData(sugerido)?.avanzado) setVerAvanzados(true)
  }

  // ── Asistente: preguntas ──
  if (paso === 'q1' || paso === 'q2') {
    const preg = paso === 'q1' ? PREGUNTA_1 : PREGUNTA_2
    return (
      <div className="rounded-[16px] p-4" style={{ background: 'var(--cf-surface)', border: '1px solid var(--cf-border)' }}>
        <div className="flex items-start justify-between gap-3 mb-1">
          <div>
            <p className="text-[13px] font-semibold" style={{ color: 'var(--cf-gold-dark)' }}>
              {paso === 'q1' ? 'Pregunta 1 de 2' : 'Pregunta 2 de 2'}
            </p>
            <p className="text-[17px] font-bold leading-tight mt-0.5" style={{ color: 'var(--cf-ink)' }}>{preg.titulo}</p>
          </div>
          <button type="button" onClick={() => setPaso(paso === 'q2' ? 'q1' : 'lista')}
            className="text-[14px] font-semibold shrink-0 -mt-2 -mr-2 px-2" style={{ color: 'var(--cf-ink-2)', minHeight: 44 }}>
            {paso === 'q2' ? 'Atrás' : 'Cerrar'}
          </button>
        </div>
        <p className="text-[13px] mb-3" style={{ color: 'var(--cf-ink-3)' }}>{preg.ayuda}</p>
        <div className="space-y-2">
          {preg.opciones.map((op, i) => (
            <button key={i} type="button" onClick={() => elegirOpcion(op)}
              className="w-full text-left rounded-[12px] p-3 transition-all active:scale-[0.99]"
              style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
              <p className="text-[15px] font-semibold" style={{ color: 'var(--cf-ink)' }}>{op.label}</p>
              <p className="text-[13px] mt-1 leading-snug" style={{ color: 'var(--cf-ink-3)' }}>{op.ej}</p>
            </button>
          ))}
        </div>
        {/* Salida para quien no encaja en las opciones comunes (ej: cuota que va
            bajando). Abre la lista completa con los modos avanzados desplegados,
            en vez de mandarlo a un modo equivocado. */}
        {paso === 'q1' && (
          <button type="button" onClick={() => { setVerAvanzados(true); setPaso('lista') }}
            className="w-full text-center text-[14px] font-semibold mt-2" style={{ color: 'var(--cf-ink-2)', minHeight: 44 }}>
            Ninguna se parece: ver todos los modos
          </button>
        )}
      </div>
    )
  }

  // ── Asistente: resultado ──
  if (paso === 'resultado') {
    const md = modoData(sugerido)
    const ej = calcularEjemplo(sugerido, ctx)
    return (
      <div className="rounded-[16px] p-4" style={{ background: 'color-mix(in srgb, var(--cf-gold) 8%, var(--cf-surface))', border: '1.5px solid var(--cf-gold)' }}>
        <p className="mb-1 text-[13px] font-semibold text-[var(--cf-ink-2)]" style={{ color: 'var(--cf-ink-2)' }}>Tu modo ideal es</p>
        <p className="text-lg font-bold" style={{ color: 'var(--cf-ink)' }}>{md?.label}{md?.frase ? <span className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}> · {md.frase}</span> : null}</p>
        {md?.base && <p className="text-[13px] font-semibold mt-0.5" style={{ color: BASES[md.base].color }}>{BASES[md.base].texto}</p>}
        <p className="text-[13px] mt-1.5 leading-snug" style={{ color: 'var(--cf-ink-2)' }}>{md?.desc}</p>
        {ej && sugerido !== 'manual' && (
          <p className="text-[14px] mt-2 font-semibold tabular-nums" style={{ color: 'var(--cf-gold-dark)' }}>
            {ej.numPeriodos} cuotas de {formatMoney(ej.cuotaDiaria)} · Total {formatMoney(ej.totalAPagar)}
          </p>
        )}
        <p className="text-[13px] mt-2.5 leading-snug rounded-[10px] p-2.5" style={{ background: 'var(--cf-card)', color: 'var(--cf-ink-2)', border: '1px solid var(--cf-border)' }}>
          <span className="font-semibold" style={{ color: 'var(--cf-ink-3)' }}>Cómo se calcula: </span>{md?.formula}
        </p>
        <AvisoPorCobro aviso={avisoDelPorcentaje(sugerido, ej, ctx)} />
        <div className="flex flex-col gap-2 mt-4">
          {onGuardarPreferido ? (
            <>
              <button type="button" onClick={() => aplicarSugerido(true)}
                className="h-11 rounded-[12px] text-sm font-bold flex items-center justify-center gap-2"
                style={{ background: 'var(--cf-gold)', color: '#111' }}>
                {CHECK} Usar siempre este modo
              </button>
              <button type="button" onClick={() => aplicarSugerido(false)}
                className="h-10 rounded-[12px] text-sm font-semibold"
                style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink-2)' }}>
                Solo para este préstamo
              </button>
            </>
          ) : (
            <button type="button" onClick={() => aplicarSugerido(false)}
              className="h-11 rounded-[12px] text-sm font-bold flex items-center justify-center gap-2"
              style={{ background: 'var(--cf-gold)', color: '#111' }}>
              {CHECK} Usar este modo
            </button>
          )}
          <button type="button" onClick={() => setPaso('q1')}
            className="text-[14px] font-semibold" style={{ color: 'var(--cf-ink-2)', minHeight: 44 }}>
            Volver a responder
          </button>
        </div>
      </div>
    )
  }

  // ── Lista (vista por defecto) ──
  const visibles = MODOS.filter(m => !m.avanzado || verAvanzados || modoInteres === m.key)
  const renderModo = (m) => {
    const activo = modoInteres === m.key
    const esPreferido = preferido === m.key
    const ej = calcularEjemplo(m.key, ctx)
    return (
      <button key={m.key} type="button" onClick={() => onChange(m.key)}
        className="w-full text-left rounded-[16px] p-4 transition-all"
        style={{ background: activo ? 'color-mix(in srgb, var(--cf-gold) 8%, var(--cf-card))' : 'var(--cf-card)', border: activo ? '1.5px solid var(--cf-gold)' : '1px solid var(--cf-border)' }}>
        <div className="flex items-start gap-3">
          <div className="mt-0.5 w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center" style={{ borderColor: activo ? 'var(--cf-gold)' : 'var(--cf-border-strong)' }}>
            {activo && <div className="w-2.5 h-2.5 rounded-full" style={{ background: 'var(--cf-gold)' }} />}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-x-2 gap-y-1 mb-1 flex-wrap">
              <span className="text-[16px] font-semibold" style={{ color: 'var(--cf-ink)' }}>{m.label}</span>
              <span className="text-[14px]" style={{ color: 'var(--cf-ink-2)' }}>· {m.frase}</span>
              {esPreferido && (
                <span style={{ ...PASTILLA, background: 'var(--cf-gold-tint)', color: 'var(--cf-gold-dark)' }}>Tu modo habitual</span>
              )}
              {m.tag && !esPreferido && (
                <span style={{ ...PASTILLA, background: m.key === 'fijo' ? 'var(--cf-green-pill-bg)' : 'var(--cf-fill)', color: m.key === 'fijo' ? 'var(--cf-green-dark)' : 'var(--cf-ink-2)' }}>{m.tag}</span>
              )}
            </div>
            {m.base && (() => { const base = interesPorMes && m.key === 'lineal' ? BASES.mes : BASES[m.base]; return <p className="text-[13px] font-semibold mb-1" style={{ color: base.color }}>{base.texto}</p> })()}
            <p className="text-[13px] leading-snug" style={{ color: 'var(--cf-ink-3)' }}>{interesPorMes && m.key === 'lineal' ? 'El capital se divide parejo. El interés baja cada mes y cada quincena paga la mitad.' : m.desc}</p>
            {ej && m.key !== 'manual' && (
              <p className="text-[13px] mt-1.5 font-semibold tabular-nums" style={{ color: activo ? 'var(--cf-gold-dark)' : 'var(--cf-ink-2)' }}>
                {ej.numPeriodos} cuotas de {formatMoney(ej.cuotaDiaria)} · Total {formatMoney(ej.totalAPagar)}
                <span style={{ color: 'var(--cf-ink-3)' }}> · Interés {formatMoney(ej.totalInteres)}</span>
              </p>
            )}
            {/* La formula aparece SOLO en el modo elegido (para los que quieren el
                detalle), sin llenar todas las tarjetas de botones. */}
            {activo && (
              <p className="text-[13px] mt-2 leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
                <span className="font-semibold">Cómo se calcula: </span>{interesPorMes && m.key === 'lineal' ? 'Capital ÷ cobros (parejo) + la mitad del interés del mes (lo que debe al empezar el mes × %).' : m.formula}
              </p>
            )}
            {/* ⚠ Solo en el modo ELEGIDO. En las siete tarjetas a la vez sería
                ruido rojo permanente y se dejaría de leer, que es peor que no
                ponerlo. */}
            {activo && <AvisoPorCobro aviso={avisoDelPorcentaje(m.key, ej, ctx)} />}
          </div>
        </div>
      </button>
    )
  }

  const hayAvanzadosOcultos = MODOS.some(m => m.avanzado) && !verAvanzados

  return (
    <div>
      {!sinRotulo && (
        <label className="block mb-2 text-[13px] font-semibold text-[var(--cf-ink-2)]" style={{ color: 'var(--cf-ink-2)' }}>
          Modo de interés
        </label>
      )}

      {/* Asistente: quita la fricción de leer 7 modos y decidir */}
      <button type="button" onClick={() => { setSugerido(null); setPaso('q1') }}
        className="w-full flex items-center gap-2.5 rounded-[12px] p-3 mb-3 transition-all active:scale-[0.99]"
        style={{ background: 'color-mix(in srgb, var(--cf-gold) 10%, transparent)', border: '1px dashed color-mix(in srgb, var(--cf-gold) 45%, transparent)' }}>
        <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ background: 'var(--cf-gold)', color: '#111' }}>
          <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M12 17h.008M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
        </div>
        <div className="text-left">
          <p className="text-[15px] font-bold" style={{ color: 'var(--cf-ink)' }}>¿No sabes cuál usar?</p>
          <p className="text-[13px]" style={{ color: 'var(--cf-ink-3)' }}>Responde 2 preguntas y te decimos cuál es tu modo ideal.</p>
        </div>
      </button>

      <div className="space-y-2.5">
        {visibles.map(renderModo)}
      </div>

      {hayAvanzadosOcultos && (
        <button type="button" onClick={() => setVerAvanzados(true)}
          className="w-full mt-2 h-11 rounded-[12px] text-[14px] font-semibold flex items-center justify-center gap-1.5" style={{ color: 'var(--cf-ink-2)', background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
          Ver modos avanzados
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
        </button>
      )}
    </div>
  )
}
