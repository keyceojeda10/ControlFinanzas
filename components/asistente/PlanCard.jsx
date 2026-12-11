'use client'
/* ══ LA TARJETA DEL PLAN ══════════════════════════════════════════════════════
 *
 * Cuando Lucas tiene que hacer varias cosas de un mensaje («crea a Camilo y
 * préstale 400 mil», «María pagó 20 y Luz 30»), las enseña todas juntas y se
 * confirman con UN toque. Nada se hace antes de Confirmar.
 *
 * Tras ejecutar, cada paso dice cómo quedó. Si uno falla, los anteriores ya
 * están hechos y NO se repiten: «Reintentar lo que falta» manda `hechos`
 * (paso → id) y el servidor se los salta. Sin eso, reintentar «crear cliente +
 * préstamo» creaba el cliente dos veces.
 *
 * Si el plan pasó préstamos del cuaderno (`delCuaderno`), al terminar pregunta la plata de hoy
 * con `desde` = cuando empezó el plan: el mismo contrato que tras una carga
 * (la caja quedó en negativo con lo prestado antes). Plan
 * 2026-12-04-lucas-super-empleado, Task 6.
 */
import { useState } from 'react'
import { BotonPrimario, BotonSecundario } from '@/components/cf/primitivos'
import PreguntaPlataDeHoy from '@/components/cf/PreguntaPlataDeHoy'
import { FilasDetalle } from './PiezasTarjeta'

const ENTERO = ['', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez']

/** Lo que dejó un intento: qué pasos quedaron hechos (paso → id) y cuál falló. */
export function estadoDelPlan(resultados = []) {
  const hechos = {}
  for (const r of resultados) if (r.ok) hechos[r.paso] = r.id ?? true
  const malo = resultados.find((r) => !r.ok && !r.pendiente)
  return {
    hechos,
    fallo: malo ? { paso: malo.paso, error: malo.error || 'No se pudo hacer.' } : null,
    todoBien: resultados.length > 0 && resultados.every((r) => r.ok),
  }
}

function Marca({ n, estado }) {
  const base = { width: 24, height: 24, borderRadius: 999, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }
  if (estado === 'hecho') {
    return (
      <span style={{ ...base, background: 'color-mix(in srgb, var(--cf-green-dark) 14%, transparent)', color: 'var(--cf-green-dark)' }} aria-label="Hecho">
        <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z" clipRule="evenodd" /></svg>
      </span>
    )
  }
  if (estado === 'fallo') {
    return (
      <span style={{ ...base, background: 'color-mix(in srgb, var(--cf-red-dark) 14%, transparent)', color: 'var(--cf-red-dark)' }} aria-label="No se hizo">
        <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" /></svg>
      </span>
    )
  }
  return (
    <span style={{ ...base, background: 'var(--cf-card)', border: '1px solid var(--cf-border)', color: estado === 'pendiente' ? 'var(--cf-ink-3)' : 'var(--cf-ink-2)', fontSize: 12, fontWeight: 700 }}>
      {n}
    </span>
  )
}

export default function PlanCard({ pasos = [], onHecho, onCancel }) {
  const [estado, setEstado] = useState('pendiente') // pendiente | ejecutando | hecho | fallo | cancelado
  const [resultados, setResultados] = useState([])
  const [hechos, setHechos] = useState({})
  const [errorGeneral, setErrorGeneral] = useState('')
  const [inicio, setInicio] = useState(null) // cuándo empezó el plan: `desde` de la plata de hoy

  /* LO QUE SE ESCRIBE EN LA TARJETA (11 dic 2026): la contraseña de un cobrador
     nuevo. Vive solo aquí, en el estado de la tarjeta: no pasa por el chat ni se
     guarda en la conversación, y viaja únicamente al confirmar. */
  const [secretos, setSecretos] = useState({})
  const ponerSecreto = (n, campo, valor) => setSecretos((s) => ({ ...s, [n]: { ...(s[n] ?? {}), [campo]: valor } }))
  const faltaLoDeLaTarjeta = pasos.some((p, k) => (p.displayData?.pide ?? []).some((c) =>
    String(secretos[k + 1]?.[c.campo] ?? '').trim().length < (c.minimo ?? 1)))

  const cuantos = pasos.length
  const titulo = cuantos === 1 ? 'Voy a hacer esto' : `Voy a hacer ${ENTERO[cuantos] ?? cuantos} cosas`
  const cuerpo = pasos.map((p, k) => ({ tool: p.tool, input: { ...p.input, ...(secretos[k + 1] ?? {}) } }))

  async function ejecutar() {
    if (!inicio) setInicio(new Date().toISOString())
    setEstado('ejecutando')
    setErrorGeneral('')
    try {
      const res = await fetch('/api/asistente/accion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pasos: cuerpo, hechos }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.status >= 500) { setEstado('cortado'); return } // pudo quedar a medias
      if (!res.ok || !Array.isArray(data.resultados)) {
        setErrorGeneral(data.error || 'No se pudo hacer. Intenta de nuevo.')
        setEstado('fallo')
        return
      }
      const e = estadoDelPlan(data.resultados)
      setResultados(data.resultados)
      setHechos((antes) => ({ ...antes, ...e.hechos }))
      setEstado(e.todoBien ? 'hecho' : 'fallo')
      if (e.todoBien) onHecho?.(data.resultados)
    } catch {
      /* Se cortó: el servidor pudo haber hecho todo o parte. Reintentar aquí
         sin saberlo puede dejar un cliente o un préstamo doble. */
      setEstado('cortado')
    }
  }

  if (estado === 'cancelado') {
    return <p className="text-xs my-1" style={{ color: 'var(--cf-ink-3)' }}>Cancelado. No hice ninguna de las {cuantos}.</p>
  }

  const resultadoDe = (n) => resultados.find((r) => r.paso === n)
  const marcaDe = (n) => {
    const r = resultadoDe(n)
    if (!r) return 'espera'
    if (r.ok) return 'hecho'
    return r.pendiente ? 'pendiente' : 'fallo'
  }
  const { fallo } = estadoDelPlan(resultados)
  // El servidor marca el préstamo que ya venía de antes (crear_prestamo con fecha pasada o abonos).
  const hizoCuaderno = estado === 'hecho' && pasos.some((p) => p.delCuaderno)
  const ocupado = estado === 'ejecutando'
  const yaIntento = resultados.length > 0 || !!errorGeneral
  // Solo con un fallo que el servidor CONTESTÓ: ahí se sabe qué quedó hecho.
  const puedeReintentar = estado === 'fallo' && yaIntento

  return (
    <div className="cf-tarjeta-lucas">
      <p className="cf-tarjeta-lucas-ceja">{estado === 'hecho' ? 'Hecho' : 'Para confirmar'}</p>
      <div>
        <p className="cf-tarjeta-lucas-titulo">
          {estado === 'hecho'
            ? (cuantos === 1 ? 'Listo, quedó hecho' : `Listo, hice las ${ENTERO[cuantos] ?? cuantos}`)
            : resultados.length ? `Hice ${resultados.filter((r) => r.ok).length} de ${cuantos}` : titulo}
        </p>
        {estado === 'pendiente' && (
          <p className="text-xs mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>Revisa y confirma. Nada se hace antes.</p>
        )}
      </div>

      <ol style={{ display: 'flex', flexDirection: 'column', gap: 14, margin: '14px 0 0', padding: 0 }}>
        {pasos.map((p, k) => {
          const n = k + 1
          const r = resultadoDe(n)
          const d = p.displayData ?? {}
          const waUrl = r?.extra?.waUrl
          return (
            <li key={n} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', listStyle: 'none' }}>
              <Marca n={n} estado={marcaDe(n)} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <p className="text-[15px] font-semibold" style={{ color: 'var(--cf-ink)', lineHeight: '24px', margin: 0 }}>{d.titulo || p.tool}</p>
                <div style={{ marginTop: -6 }}><FilasDetalle fields={d.fields ?? []} /></div>
                {(d.pide ?? []).map((c) => (
                  <label key={c.campo} style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
                    <span className="text-xs font-semibold" style={{ color: 'var(--cf-ink-2)' }}>{c.rotulo}</span>
                    <input
                      type={c.tipo === 'password' ? 'password' : 'text'}
                      autoComplete={c.tipo === 'password' ? 'new-password' : 'off'}
                      value={secretos[n]?.[c.campo] ?? ''}
                      onChange={(ev) => ponerSecreto(n, c.campo, ev.target.value)}
                      disabled={estado !== 'pendiente'}
                      placeholder={c.minimo ? `Mínimo ${c.minimo} caracteres` : ''}
                      style={{ height: 44, borderRadius: 12, border: '1px solid var(--cf-border-strong)', background: 'var(--cf-card)', color: 'var(--cf-ink)', padding: '0 12px', fontSize: 16 }}
                    />
                    <span className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>Se escribe aquí y no en el chat. Lucas no la ve.</span>
                  </label>
                ))}
                {r && !r.ok && !r.pendiente && (
                  <p className="text-xs mt-1" style={{ color: 'var(--cf-red-dark)' }}>No se hizo: {r.error || 'error'}</p>
                )}
                {r?.pendiente && (
                  <p className="text-xs mt-1" style={{ color: 'var(--cf-ink-3)' }}>Falta: va después del paso {fallo?.paso}.</p>
                )}
                {waUrl && (
                  <a href={waUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold mt-1 inline-flex items-center gap-1" style={{ color: 'var(--cf-green-dark)' }}>
                    <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M3.43 2.524A41.29 41.29 0 0110 2c2.236 0 4.43.18 6.57.524 1.437.231 2.43 1.49 2.43 2.902v5.148c0 1.413-.993 2.67-2.43 2.902a41.202 41.202 0 01-5.183.501.78.78 0 00-.528.224l-3.579 3.58A.75.75 0 016 17.25v-3.443a41.033 41.033 0 01-2.57-.33C1.993 13.244 1 11.986 1 10.573V5.426c0-1.413.993-2.67 2.43-2.902z" clipRule="evenodd" /></svg>
                    Enviar comprobante
                  </a>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      {errorGeneral && (
        <p className="text-xs" style={{ color: 'var(--cf-red-dark)', marginTop: 10 }}>{errorGeneral}</p>
      )}

      {estado === 'cortado' && (
        <p className="text-xs" style={{ color: 'var(--cf-red-dark)', marginTop: 10 }}>
          Se cortó la conexión y no sé qué alcanzó a quedar hecho. Revísalo en Clientes antes de repetirlo: si lo repites aquí, puede quedar doble.
        </p>
      )}

      {!yaIntento && (estado === 'pendiente' || ocupado) && (
        <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          <BotonSecundario cancelar disabled={ocupado} style={{ flex: 1, height: 'var(--cf-h-btn-2)' }} onClick={() => { setEstado('cancelado'); onCancel?.() }}>
            Cancelar
          </BotonSecundario>
          <BotonPrimario disabled={ocupado || faltaLoDeLaTarjeta} style={{ flex: 2, height: 'var(--cf-h-btn-2)' }} onClick={ejecutar}>
            {ocupado ? 'Haciendo...' : 'Confirmar'}
          </BotonPrimario>
        </div>
      )}

      {(puedeReintentar || (ocupado && yaIntento)) && (
        <div style={{ marginTop: 14 }}>
          <BotonPrimario disabled={ocupado} style={{ height: 'var(--cf-h-btn-2)' }} onClick={ejecutar}>
            {ocupado ? 'Haciendo...' : <>Reintentar lo que falta</>}
          </BotonPrimario>
        </div>
      )}

      {hizoCuaderno && (
        <div style={{ marginTop: 14 }}>
          <PreguntaPlataDeHoy desde={inicio} />
        </div>
      )}
    </div>
  )
}
