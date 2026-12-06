'use client'

/* ══ INICIO — LA CABECERA DEL PANEL ══════════════════════════════════════════
 *
 * Sustituye a Dashboard, Negocio y Métricas: tres pantallas que contestaban lo
 * mismo con cifras distintas. Lo que dijo el dueño el 14 ago 2026:
 *
 *   «Hay un montón de paneles, pero con datos iguales que se duplican y son
 *    igual de irrelevantes. El MRR puede decir 2.500.000, pero a día de hoy no
 *    sé cuántos ya me han pagado.»
 *
 * Por eso lo PRIMERO que se ve no es el MRR, es lo que entró. El MRR es una
 * promesa; el libro de pagos es plata. Van juntos a propósito: la promesa
 * debajo del hecho, para que la distancia entre las dos se vea sola.
 *
 * ⚠ Nada de esta pantalla cuenta a las 210 organizaciones sin arrancar. Eran el
 *   43% del total y engordaban todas las cifras del panel viejo.
 */

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { formatMoney } from '@/lib/i18n'
import { Tarjeta, FilaTarjeta, BloqueOscuro, TiraCifras, Pastilla, EstadoVacio } from '@/components/cf/primitivos'
import { BarrasVerticales, PilaEsqueletos } from '@/components/cf/primitivos2'
import { SEGMENTOS } from '@/lib/admin/segmentos'
import { Toggle } from '@/components/ui/Toggle'

/* Las cargas de cartera que tiene que atender Carlos (bloque 4): las que el dueño
   le pasó con «Necesito ayuda» («ayuda») y las que se quedaron pegadas
   importando. Lo que el dueño todavía revisa NO cuenta: no es suyo. El número va a
   la vista, no escondido en un menú. Los estados están escritos a mano (esta
   página es de cliente y `ESTADOS_POR_ATENDER` trae prisma); una prueba los
   compara con los del servidor. */
function EnlaceCargas() {
  const [n, setN] = useState(null)
  useEffect(() => {
    fetch('/api/admin/cargas').then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setN(j.cargas.filter((c) => ['ayuda', 'importando'].includes(c.estado)).length))
      .catch(() => {})
  }, [])
  return (
    <Link href="/admin/cargas" style={{
      gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '12px 16px', borderRadius: 12, background: 'var(--cf-card)',
      border: `1px solid ${n ? 'var(--cf-gold-border)' : 'var(--cf-border)'}`,
      color: 'var(--cf-ink)', textDecoration: 'none', fontSize: 13, fontWeight: 600,
    }}>
      <span>Cargas de cartera <span style={{ fontWeight: 400, color: 'var(--cf-ink-3)' }}>· {n == null ? 'con asesor' : `${n} por atender`}</span></span>
      <span aria-hidden style={{ color: 'var(--cf-gold-dark)' }}>→</span>
    </Link>
  )
}

/* ══ MODO RÁPIDO PARA TODOS ═══════════════════════════════════════════════════
 *
 * El «modo rápido» sirve el armazón de cada pantalla desde el teléfono y lo
 * refresca por detrás; las cifras siguen yendo a la red. Nace ENCENDIDO para
 * todos (decisión del dueño, 23 nov 2026) y este interruptor lo apaga para todos
 * sin desplegar: la app lo vuelve a preguntar al abrir y al volver a la pestaña
 * (a más tardar a los 30 minutos).
 *
 * El interruptor no se mueve hasta que el servidor contesta, y tampoco inventa
 * su estado si la lectura falla: un interruptor que miente es peor que uno quieto.
 */
function ModoRapidoParaTodos() {
  const [encendido, setEncendido] = useState(null) // null = el servidor aún no contestó
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetch('/api/admin/ajustes')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (typeof j?.modoRapido === 'boolean' ? setEncendido(j.modoRapido) : setError('No se pudo leer el ajuste')))
      .catch(() => setError('No se pudo leer el ajuste'))
  }, [])

  const cambiar = async (nuevo) => {
    setGuardando(true)
    setError(null)
    try {
      const r = await fetch('/api/admin/ajustes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modoRapido: nuevo }),
      })
      const j = await r.json().catch(() => null)
      if (!r.ok || typeof j?.modoRapido !== 'boolean') throw new Error(j?.error || 'No se pudo guardar')
      setEncendido(j.modoRapido)
    } catch (e) {
      setError(e?.message || 'No se pudo guardar')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Tarjeta style={{ gridColumn: '1 / -1' }}>
      <Toggle
        label="Modo rápido para todos"
        checked={!!encendido}
        disabled={encendido === null || guardando}
        onChange={cambiar}
      />
      <p style={{ fontSize: 12, color: 'var(--cf-ink-3)', lineHeight: 1.45 }}>
        Las pantallas salen al instante desde el teléfono y las cifras se traen de la red. Si alguien reporta algo raro, apágalo aquí y en unos minutos todos vuelven al modo de siempre.
      </p>
      {error && <p style={{ fontSize: 12, color: 'var(--cf-red)' }}>{error}</p>}
    </Tarjeta>
  )
}

const TITULO = { fontSize: 15, fontWeight: 700, color: 'var(--cf-ink)' }
const AYUDA  = { fontSize: 12, color: 'var(--cf-ink-3)' }

/* ══ EL SALDO DE ANTHROPIC (6 dic 2026) ═══════════════════════════════════════
 * Carlos: «podemos llevar el control del saldo de esa api en alguna parte que yo
 * me pueda enterar?». Anthropic no da el saldo por la API: él anota aquí el que
 * ve en su consola y el sistema le resta lo que el bot gasta (BotGastoApi). Con 5
 * días o menos, el vigilante le avisa por Telegram (escalamientos). Es una
 * estimación y lo dice; anotar el saldo real la recalibra.
 */
const usd = (n) => `US$ ${Number(n).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const diaCorto = (f) => new Date(f).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' })

function SaldoAnthropic() {
  const [saldo, setSaldo] = useState(null) // null = cargando · undefined = falló · false = nada anotado
  const [valor, setValor] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetch('/api/admin/ajustes')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setSaldo(j && 'saldoAnthropic' in j ? (j.saldoAnthropic ?? false) : undefined))
      .catch(() => setSaldo(undefined))
  }, [])

  const anotar = async (e) => {
    e.preventDefault()
    const n = Number(String(valor).replace(',', '.'))
    if (!Number.isFinite(n) || n < 0) { setError('Escribe el saldo en dólares, por ejemplo 20 o 12,50'); return }
    setGuardando(true)
    setError(null)
    try {
      const r = await fetch('/api/admin/ajustes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ saldoAnthropicUsd: n }),
      })
      const j = await r.json().catch(() => null)
      if (!r.ok) throw new Error(j?.error || 'No se pudo guardar')
      setSaldo(j?.saldoAnthropic ?? false)
      setValor('')
    } catch (err) {
      setError(err?.message || 'No se pudo guardar')
    } finally {
      setGuardando(false)
    }
  }

  const bajo = saldo && saldo.bajo
  return (
    <Tarjeta style={{ gridColumn: '1 / -1' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <h2 style={TITULO}>Saldo de Anthropic</h2>
        <span style={AYUDA}>estimado · lo usa el bot de WhatsApp</span>
      </div>
      {saldo === null && <p style={AYUDA}>Leyendo…</p>}
      {saldo === undefined && <p style={{ fontSize: 12, color: 'var(--cf-red)' }}>No se pudo leer el saldo</p>}
      {saldo === false && (
        <p style={{ fontSize: 13, color: 'var(--cf-ink-2)', lineHeight: 1.45 }}>
          Anota el saldo que ves en la consola de Anthropic. Desde ahí se le va restando lo que gasta el bot, y te aviso por Telegram cuando queden 5 días.
        </p>
      )}
      {saldo && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <p className="font-mono-display" style={{ fontSize: 28, fontWeight: 700, color: bajo ? 'var(--cf-red)' : 'var(--cf-ink)' }}>{usd(saldo.saldo)}</p>
          <p style={{ fontSize: 13, color: bajo ? 'var(--cf-red)' : 'var(--cf-ink-2)' }}>
            {saldo.dias === null ? 'Sin gasto en la última semana' : `Alcanza para unos ${saldo.dias} día${saldo.dias === 1 ? '' : 's'} · ${usd(saldo.gastoDiario)} al día`}
          </p>
          <p style={AYUDA}>Anotaste {usd(saldo.usd)} el {diaCorto(saldo.fecha)} · el bot ha gastado {usd(saldo.gastado)} desde entonces</p>
        </div>
      )}
      <form onSubmit={anotar} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input
          type="text" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)}
          placeholder="Saldo de la consola, en US$" aria-label="Saldo que ves en la consola de Anthropic, en dólares"
          style={{ flex: '1 1 200px', minWidth: 0, height: 44, padding: '0 12px', fontSize: 16, borderRadius: 10, border: '1px solid var(--cf-border-strong)', background: 'var(--cf-card)', color: 'var(--cf-ink)' }}
        />
        <button type="submit" disabled={guardando || !valor.trim()} className="cf-pulsa"
          style={{ height: 44, padding: '0 18px', borderRadius: 10, border: 0, background: 'var(--cf-ink)', color: 'var(--cf-card)', fontSize: 14, fontWeight: 700, cursor: 'pointer', opacity: guardando || !valor.trim() ? 0.5 : 1 }}>
          {guardando ? 'Anotando…' : 'Anotar'}
        </button>
      </form>
      {error && <p style={{ fontSize: 12, color: 'var(--cf-red)' }}>{error}</p>}
    </Tarjeta>
  )
}

function Seccion({ titulo, ayuda, children, accion, ancha = false }) {
  return (
    <section style={{
      display: 'flex', flexDirection: 'column', gap: 10,
      minWidth: 0,
      ...(ancha ? { gridColumn: '1 / -1' } : null),
    }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <h2 style={TITULO}>{titulo}</h2>
          {ayuda && <p style={AYUDA}>{ayuda}</p>}
        </div>
        {accion}
      </div>
      {children}
    </section>
  )
}

function Telefono({ numero }) {
  if (!numero) return <span style={{ ...AYUDA, fontStyle: 'italic' }}>sin teléfono</span>
  return (
    <a
      href={`https://wa.me/${String(numero).replace(/\D/g, '')}`}
      target="_blank" rel="noreferrer"
      style={{ fontSize: 12, color: 'var(--cf-gold-text)', textDecoration: 'none', whiteSpace: 'nowrap' }}
    >
      {numero}
    </a>
  )
}

const fechaCorta = (d) => new Date(d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Bogota' })

const GRUPO = {
  porRevisar: { rotulo: 'Por revisar', tono: 'atraso' },
  temporal:   { rotulo: 'Temporal',    tono: 'aldia' },
  definitivo: { rotulo: 'Definitivo',  tono: 'aldia' },
  terminado:  { rotulo: 'Ya paga lista', tono: 'neutro' },
}

/* ══ PRECIOS PREFERENCIALES ═══════════════════════════════════════════════════
 *
 * «Que avisara qué clientes tienen precio preferencial, y si es por algún
 *  tiempo limitado.» — el dueño, 12 sep 2026.
 *
 * Arriba los pagos que no son ningún precio conocido y que nadie ha decidido:
 * mientras sigan así, el cobro automático cobra lo pagado y no la lista. Luego
 * los temporales por fecha de fin, los definitivos y los que ya terminaron.
 * La decisión se toma en la ficha de cada uno.
 */
function PreciosPreferenciales({ precios }) {
  const filas = precios?.filas ?? []
  const c = precios?.conteo ?? {}
  const ayuda = filas.length === 0
    ? 'Todos pagan precio de lista'
    : [
        c.porRevisar && `${c.porRevisar} por revisar`,
        c.temporal && `${c.temporal} temporal${c.temporal === 1 ? '' : 'es'}${c.terminaPronto ? ` (${c.terminaPronto} termina${c.terminaPronto === 1 ? '' : 'n'} este mes)` : ''}`,
        c.definitivo && `${c.definitivo} definitivo${c.definitivo === 1 ? '' : 's'}`,
        c.terminado && `${c.terminado} terminado${c.terminado === 1 ? '' : 's'} hace poco`,
      ].filter(Boolean).join(' · ')

  return (
    <Seccion ancha titulo="Precios preferenciales" ayuda={ayuda}>
      {filas.length === 0 ? (
        <EstadoVacio
          titulo="Nadie paga distinto"
          explicacion="Un precio preferencial se pone en la ficha del negocio, en «Precio»."
        />
      ) : (
        <Tarjeta>
          {filas.map((f, i) => {
            const g = GRUPO[f.grupo]
            const pais = f.country || 'co'
            const cobro = f.proximoCobro
            let detalle
            if (f.grupo === 'porRevisar') {
              /* Solo el cobro automático mira el último pago: pagando a mano sale
                 lo del checkout (`aMano`). Decir «se le cobra $25.000» a secas
                 era verdad a medias para quien no tiene el Nequi puesto. */
              detalle = `Pagó ${formatMoney(f.ultimoPago?.montoCOP, pais)}. `
                + (f.cobroAutomatico
                  ? `El cobro automático le cobra ${formatMoney(cobro?.monto, pais)}/mes en vez de ${formatMoney(cobro?.lista, pais)}.`
                  : `Con cobro automático pagaría ${formatMoney(cobro?.monto, pais)}/mes; a mano, ${formatMoney(cobro?.aMano, pais)}.`)
                + ' Nadie ha dicho si es un precio preferencial.'
            } else if (f.grupo === 'terminado') {
              detalle = `Tenía ${formatMoney(f.preferencial.monto, pais)}/mes hasta el ${fechaCorta(f.preferencial.hasta)}. Ahora ${formatMoney(cobro?.lista, pais)}/mes.`
            } else {
              detalle = `${formatMoney(f.preferencial.monto, pais)}/mes en vez de ${formatMoney(cobro?.lista, pais)}`
                + (f.grupo === 'temporal' ? `, hasta el ${fechaCorta(f.preferencial.hasta)}. Después, lista.` : ', sin fecha de fin.')
            }
            return (
              <FilaTarjeta key={f.id} primera={i === 0}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, width: '100%', minWidth: 0 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Link href={`/admin/organizaciones/${f.id}`} style={{ fontSize: 13, fontWeight: 600, color: 'var(--cf-ink)', textDecoration: 'none' }}>
                        {f.nombre}
                      </Link>
                      {f.interna && <Pastilla>Cuenta interna</Pastilla>}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--cf-ink-2)', lineHeight: 1.45 }}>{detalle}</span>
                    {f.deOtroPlan && (
                      <span style={{ fontSize: 12, color: 'var(--cf-red-dark)' }}>
                        Es de otro plan y no se le aplica.
                      </span>
                    )}
                    {cobro && (
                      <span style={{ fontSize: 11, color: 'var(--cf-ink-3)' }}>
                        {f.cobroAutomatico ? 'Próximo cobro' : 'Próximo pago'} {fechaCorta(cobro.fecha)}:{' '}
                        <span className="cf-fig">{formatMoney(f.cobroAutomatico ? cobro.monto : cobro.aMano, pais)}</span>
                        {f.cobroAutomatico ? ' · se cobra solo con Nequi' : ' · paga a mano'}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flex: 'none' }}>
                    <Pastilla tono={f.grupo === 'temporal' && f.diasParaTerminar <= 30 ? 'atraso' : g.tono}>
                      {f.grupo === 'temporal' && f.diasParaTerminar <= 30
                        ? (f.diasParaTerminar <= 1 ? 'Termina hoy' : `Termina en ${f.diasParaTerminar} días`)
                        : g.rotulo}
                    </Pastilla>
                  </div>
                </div>
              </FilaTarjeta>
            )
          })}
        </Tarjeta>
      )}
    </Seccion>
  )
}

export default function AdminInicio() {
  const [d, setD]       = useState(null)
  const [error, setErr] = useState(null)

  useEffect(() => {
    fetch('/api/admin/inicio')
      .then((r) => r.json())
      .then((j) => (j?.error ? setErr(j.error) : setD(j)))
      .catch(() => setErr('No se pudo cargar'))
  }, [])

  if (error) return <p style={{ fontSize: 13, color: 'var(--cf-red)' }}>{error}</p>
  if (!d) return (
    <div style={{ maxWidth: 760, margin: '0 auto' }}>
      <PilaEsqueletos cuantos={4} alto={116} />
    </div>
  )

  const { entro, deberiaEntrar, vivos, aLlamar } = d
  const diferencia = entro.esteMes - entro.mesPasado

  return (
    /* En PC las dos primeras secciones van una al lado de la otra: a 1440px, en
       una sola columna de 760, la mitad derecha de la pantalla quedaba vacía.
       `auto-fit` lo resuelve sin puntos de corte: en el teléfono es una columna
       y en el escritorio son dos. Las dos de abajo cruzan entero porque son
       listas, y una lista partida por la mitad se lee peor. */
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
      alignItems: 'start',
      gap: 26,
      maxWidth: 1120,
      margin: '0 auto',
    }}>

      {/* El seguimiento (reenganche, en riesgo, oferta del 35 %) vive en su
          propia pantalla: el menú tiene nueve entradas a propósito. */}
      <Link href="/admin/seguimiento" style={{
        gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '12px 16px', borderRadius: 12, background: 'var(--cf-card)', border: '1px solid var(--cf-border)',
        color: 'var(--cf-ink)', textDecoration: 'none', fontSize: 13, fontWeight: 600,
      }}>
        <span>Seguimiento <span style={{ fontWeight: 400, color: 'var(--cf-ink-3)' }}>· bajas, en riesgo y oferta del 35 %</span></span>
        <span aria-hidden style={{ color: 'var(--cf-gold-dark)' }}>→</span>
      </Link>
      <EnlaceCargas />
      <ModoRapidoParaTodos />
      <SaldoAnthropic />

      {/* ── 1 · CUÁNTO ENTRÓ ─────────────────────────────────────────────── */}
      <Seccion
        titulo="Lo que entró este mes"
        ayuda="Pagos registrados, no proyección"
      >
        <BloqueOscuro etiqueta="Cobrado este mes" cifra={formatMoney(entro.esteMes)} tono="ganancia">
          <TiraCifras
            sobreOscuro
            columnas={[
              { etiqueta: 'Mes pasado', valor: formatMoney(entro.mesPasado) },
              {
                // Corto a propósito: TiraCifras recorta, y «MENOS QUE EL P…»
                // no dice nada. El signo lo lleva la palabra.
                etiqueta: diferencia >= 0 ? 'De más' : 'De menos',
                valor: formatMoney(Math.abs(diferencia)),
              },
              { etiqueta: 'Pagos', valor: String(entro.pagosEsteMes) },
            ]}
          />
        </BloqueOscuro>

        {entro.serie?.length > 0 && (
          <Tarjeta style={{ padding: 16 }}>
            <BarrasVerticales
              alto={104}
              barras={entro.serie.map((m, i) => ({
                valor: m.entro,
                etiqueta: m.rotulo,
                tono: i === entro.serie.length - 1 ? 'oro' : 'inactiva',
              }))}
            />
          </Tarjeta>
        )}

        {/* Honestidad sobre el origen del dato: lo de antes de agosto se rescató
            leyendo el texto de los registros de administración. */}
        {entro.reconstruidos > 0 && (
          <p style={{ ...AYUDA, lineHeight: 1.5 }}>
            {entro.reconstruidos} de esos pagos se reconstruyeron a partir de los registros de
            administración, porque hasta hoy el sistema no guardaba el historial. Los nuevos
            quedan apuntados solos.
          </p>
        )}
      </Seccion>

      {/* ── 2 · CUÁNTO DEBERÍA ENTRAR ────────────────────────────────────── */}
      <Seccion
        titulo="Lo que debería entrar"
        ayuda={`${deberiaEntrar.pagando} suscripciones al día`}
      >
        <Tarjeta>
          <FilaTarjeta primera>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, width: '100%' }}>
              <span style={{ fontSize: 13, color: 'var(--cf-ink-2)' }}>Al mes, si todos renuevan</span>
              <span className="cf-fig" style={{ fontSize: 16, fontWeight: 700, color: 'var(--cf-ink)' }}>
                {formatMoney(deberiaEntrar.mrr)}
              </span>
            </div>
          </FilaTarjeta>
          <FilaTarjeta>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, width: '100%' }}>
              <span style={{ fontSize: 13, color: 'var(--cf-ink-2)' }}>Vence en 7 días</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Pastilla tono={deberiaEntrar.vencenPronto > 0 ? 'atraso' : 'neutro'} numerica>
                  {deberiaEntrar.vencenPronto}
                </Pastilla>
                <span className="cf-fig" style={{ fontSize: 15, fontWeight: 700, color: 'var(--cf-ink)' }}>
                  {formatMoney(deberiaEntrar.montoVencePronto)}
                </span>
              </span>
            </div>
          </FilaTarjeta>
        </Tarjeta>

        {deberiaEntrar.proximos?.length > 0 && (
          <Tarjeta>
            {deberiaEntrar.proximos.map((p, i) => (
              <FilaTarjeta key={p.id} primera={i === 0}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, width: '100%', minWidth: 0 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                    {/* El nombre no se recorta: es lo que identifica. */}
                    <Link href={`/admin/organizaciones/${p.id}`} style={{ fontSize: 13, fontWeight: 600, color: 'var(--cf-ink)', textDecoration: 'none' }}>
                      {p.nombre}
                    </Link>
                    <Telefono numero={p.ownerTelefono} />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2, flex: 'none' }}>
                    <span className="cf-fig" style={{ fontSize: 13, fontWeight: 700, color: 'var(--cf-ink)' }}>
                      {formatMoney(p.precio)}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--cf-ink-3)' }}>
                      {p.diasRestantes <= 0 ? 'hoy' : p.diasRestantes === 1 ? 'mañana' : `en ${p.diasRestantes} días`}
                    </span>
                  </div>
                </div>
              </FilaTarjeta>
            ))}
          </Tarjeta>
        )}
      </Seccion>

      {/* ── QUIÉN PAGA DISTINTO DE LA LISTA ──────────────────────────────── */}
      <PreciosPreferenciales precios={d.precios} />

      {/* ── 3 · QUIÉN ESTÁ VIVO ──────────────────────────────────────────── */}
      <Seccion ancha titulo="Quién está usando el sistema" ayuda={`${vivos.totalReal} negocios de verdad, sin contar los que nunca arrancaron`}>
        <Tarjeta style={{ padding: 16 }}>
          <TiraCifras
            columnas={[
              { etiqueta: 'Ahora mismo', valor: String(vivos.activosAhora) },
              { etiqueta: 'Se registraron hoy', valor: String(vivos.registrosHoy) },
              { etiqueta: 'Esta semana', valor: String(vivos.registrosSemana) },
              { etiqueta: 'Este mes', valor: String(vivos.registrosMes) },
            ]}
          />
        </Tarjeta>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--cf-gap-chips)' }}>
          {SEGMENTOS.map((s) => (
            <Link key={s.id} href={`/admin/organizaciones?segmento=${s.id}`} style={{ textDecoration: 'none' }}>
              <Pastilla tono={s.tono} numerica>
                {s.rotulo} · {vivos.porSegmento?.[s.id] ?? 0}
              </Pastilla>
            </Link>
          ))}
        </div>
      </Seccion>

      {/* ── 4 · QUÉ SE ESTÁ CAYENDO ──────────────────────────────────────── */}
      <Seccion
        ancha
        titulo="A quién llamar"
        ayuda="Pagaron y se fueron, o probaron en serio y se les venció"
      >
        {aLlamar.length === 0 ? (
          <EstadoVacio
            titulo="Nadie por ahora"
            explicacion="Ni bajas de pago ni pruebas vencidas con datos cargados."
          />
        ) : (
          <Tarjeta>
            {aLlamar.map((c, i) => (
              <FilaTarjeta key={c.id} primera={i === 0}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, width: '100%', minWidth: 0 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                    <Link href={`/admin/organizaciones/${c.id}`} style={{ fontSize: 13, fontWeight: 600, color: 'var(--cf-ink)', textDecoration: 'none' }}>
                      {c.nombre}
                    </Link>
                    <span style={{ fontSize: 11, color: 'var(--cf-ink-3)' }}>
                      {c.clientes} clientes · {c.prestamos} préstamos · {c.diasSinActividad} días sin entrar
                    </span>
                    <Telefono numero={c.ownerTelefono} />
                  </div>
                  <Pastilla tono={c.segmento === 'churn' ? 'mora' : 'neutro'}>
                    {c.segmento === 'churn' ? 'Pagaba' : 'Probó'}
                  </Pastilla>
                </div>
              </FilaTarjeta>
            ))}
          </Tarjeta>
        )}
      </Seccion>
    </div>
  )
}
