'use client'
/* ══ SEGUIMIENTO POR FASES (6 dic 2026) ═══════════════════════════════════════
 *
 * Reemplaza la lista «Para atender hoy», que Carlos dejó el 19 nov:
 *   «Se repite todos los mismos días. No hay una tabla que uno sepa en qué fase
 *    está cada cliente. Los mensajes son genéricos… Si uno los marca y los
 *    atiende, en la plataforma esa queda.»
 *
 * Una sola pantalla: una fila por negocio con su fase (lib/seguimiento/fases.js),
 * un contador por fase que filtra, la vista «Hoy» (solo a quien le toca) y
 * «Todos» (el embudo entero). El botón de WhatsApp abre el mensaje ya escrito
 * con sus datos y apunta el intento; al volver, un toque dice qué pasó y la
 * fila sale de «Hoy» en el acto hasta su próximo contacto.
 *
 * Sin sesión: el enlace va firmado por persona y por día (enlace-atender.js).
 * Fuera del armazón a propósito: es una herramienta de trabajo, no la app.
 * PC = tabla, móvil = fichas: se pintan las dos y el CSS deja una.
 */

import { Suspense, useEffect, useState, useCallback, useMemo, Fragment } from 'react'
import { useSearchParams } from 'next/navigation'
import { enlaceWhatsApp, enlaceWaMe, esAndroidNavegador } from '@/lib/seguimiento/enlace-whatsapp'
import { enHoy, elegible, contarPorFase, sumarDias, diasEntre, proximoPropuesto } from '@/lib/seguimiento/fases'
import { mensajeDe, loQueDijo } from '@/lib/seguimiento/mensajes-fase'

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const fechaCorta = (dia) => { const [, m, d] = String(dia).split('-').map(Number); return `${d} ${MESES[m - 1]}` }
const diaRelativo = (dia, hoy) => {
  if (!dia) return '—'
  const n = diasEntre(hoy, dia)
  return n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : fechaCorta(dia)
}
const diaDe = (fecha) => new Date(new Date(fecha).getTime() - 5 * 3600000).toISOString().slice(0, 10)
const haceCuanto = (fecha, hoy) => {
  if (!fecha) return 'nunca'
  const n = diasEntre(diaDe(fecha), hoy)
  return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`
}
/* Colombia: 10 dígitos que empiezan por 3 → 57 delante. */
const numeroWa = (tel) => {
  const d = String(tel ?? '').replace(/\D/g, '')
  if (d.length === 10 && d.startsWith('3')) return `57${d}`
  return d.length >= 11 ? d : null
}
const venceTxt = (f) => {
  const n = f.diasParaVencer
  if (n == null) return '—'
  if (n === 0) return 'vence hoy'
  if (n === 1) return 'vence mañana'
  if (n > 0) return `vence en ${n} días`
  return n === -1 ? 'venció ayer' : `venció hace ${-n} días`
}

const COLOR_FASE = {
  vencida: { background: 'var(--cf-red-pill-bg)', color: 'var(--cf-red-dark)', border: '1px solid var(--cf-red-pill-border)' },
  vence_pronto: { background: 'color-mix(in srgb, var(--cf-blue) 12%, transparent)', color: 'var(--cf-blue)', border: '1px solid color-mix(in srgb, var(--cf-blue) 30%, transparent)' },
  usando: { background: 'var(--cf-green-pill-bg)', color: 'var(--cf-green-dark)', border: '1px solid var(--cf-green-pill-border)' },
  pago: { background: 'var(--cf-green-pill-bg)', color: 'var(--cf-green-dark)', border: '1px solid var(--cf-green-pill-border)' },
  probando: { background: 'var(--cf-fill)', color: 'var(--cf-ink)', border: '1px solid var(--cf-border-strong)' },
  cargando: { background: 'var(--cf-fill)', color: 'var(--cf-ink-2)', border: '1px solid var(--cf-border)' },
  sin_cargar: { background: 'var(--cf-fill)', color: 'var(--cf-ink-2)', border: '1px solid var(--cf-border)' },
  perdida: { background: 'var(--cf-fill)', color: 'var(--cf-ink-3)', border: '1px solid var(--cf-border)' },
}

const ETIQUETA = { fontSize: 10, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--cf-ink-3)' }

function Fase({ fase, nombres }) {
  return (
    <span style={{
      ...COLOR_FASE[fase], height: 24, padding: '0 10px', borderRadius: 999, whiteSpace: 'nowrap',
      display: 'inline-flex', alignItems: 'center', fontSize: 12, fontWeight: 700,
    }}>{nombres[fase] ?? fase}</span>
  )
}

/** Los últimos 14 días: verde si cobró, gris si solo entró. */
function Tira({ tira, alto = 16 }) {
  return (
    <span style={{ display: 'inline-flex', gap: 2, alignItems: 'stretch' }} aria-label={`Cobró ${tira.filter((d) => d.cobro).length} y entró ${tira.filter((d) => d.entro).length} de los últimos 14 días`}>
      {tira.map((d) => (
        <span key={d.dia} title={`${fechaCorta(d.dia)}: ${d.cobro ? 'cobró' : d.entro ? 'entró sin cobrar' : 'no entró'}`} style={{
          width: 7, height: alto,
          background: d.cobro ? 'var(--cf-green)' : d.entro ? 'color-mix(in srgb, var(--cf-ink) 35%, transparent)' : 'var(--cf-fill)',
          border: d.cobro || d.entro ? 'none' : '1px solid var(--cf-border)',
        }} />
      ))}
    </span>
  )
}

function UltimoContacto({ f, resultados, hoy }) {
  const u = f.historial?.ultimo
  if (f.historial?.intentoPendiente) return <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--cf-red-dark)' }}>Escrito, falta decir qué pasó</span>
  if (!u) return <span style={{ fontSize: 12, color: 'var(--cf-ink-3)' }}>Sin contactar</span>
  return (
    <span style={{ fontSize: 12, color: 'var(--cf-ink-2)' }}>
      {resultados[u.resultado] ?? (u.resultado === 'hable' ? 'Habló' : u.resultado)} · {haceCuanto(u.cuando, hoy)}
      {u.nota ? <span style={{ color: 'var(--cf-ink-3)' }}> · «{u.nota}»</span> : null}
    </span>
  )
}

const BOTON = {
  minHeight: 44, borderRadius: 12, font: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer',
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '0 14px', textDecoration: 'none',
}
const PRIMARIO = { ...BOTON, background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)', border: '1px solid var(--cf-gold)' }
const SECUNDARIO = { ...BOTON, background: 'var(--cf-card)', color: 'var(--cf-ink)', border: '1px solid var(--cf-border-strong)' }
const chip = (activo) => ({
  ...BOTON, minHeight: 36, fontSize: 13, padding: '0 12px',
  background: activo ? 'var(--cf-ink)' : 'var(--cf-card)', color: activo ? 'var(--cf-card)' : 'var(--cf-ink)',
  border: activo ? '1px solid var(--cf-ink)' : '1px solid var(--cf-border-strong)',
})

function IconoWa() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8.625 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
      <path d="M2.25 12.76c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.184-4.183a1.14 1.14 0 0 1 .778-.332 48.294 48.294 0 0 0 5.83-.498c1.585-.233 2.708-1.626 2.708-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0 0 12 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018Z" />
    </svg>
  )
}

/** El botón de WhatsApp de la fila: abre el mensaje y apunta el intento. */
function BotonWa({ f, texto, variante, android, onEscribir, app = 'business', estilo = PRIMARIO, rotulo = 'WhatsApp' }) {
  const wa = numeroWa(f.telefono)
  if (!wa || !texto) return <span style={{ fontSize: 12, color: 'var(--cf-red-dark)' }}>Sin teléfono para WhatsApp</span>
  const href = android ? enlaceWhatsApp(wa, texto, app) : enlaceWaMe(wa, texto)
  return (
    <a href={href} target={android ? undefined : '_blank'} rel="noopener noreferrer"
      onClick={(e) => { e.stopPropagation(); onEscribir(f, variante) }} style={estilo}>
      <IconoWa />{rotulo}
    </a>
  )
}

const OPCIONES_PROXIMO = [[1, 'Mañana'], [2, 'En 2 días'], [3, 'En 3 días'], [7, 'En una semana']]

/** Lo que se abre bajo la fila: el mensaje, a quién, y qué pasó. */
function Detalle({ f, datos, android, onEscribir, onMarcar, guardando, mensaje, setMensaje }) {
  const { hoy, quien, resultados } = datos
  const propuesto = proximoPropuesto({ fase: f.fase, hoy })
  const [proximo, setProximo] = useState(propuesto)
  const [tocado, setTocado] = useState(false)
  const [pidiendo, setPidiendo] = useState(null) // 'va_a_pagar' | 'no_sirvio'
  const [fechaPromesa, setFechaPromesa] = useState(sumarDias(hoy, 1))
  const [nota, setNota] = useState('')
  const pendiente = f.historial?.intentoPendiente
  const dijo = loQueDijo(f.dijo)

  const guardar = (resultado, extra = {}) => {
    let prox = proximo
    if (!tocado || resultado === 'va_a_pagar') prox = proximoPropuesto({ fase: f.fase, resultado, fechaPromesa: extra.fechaPromesa, hoy })
    onMarcar(f, { resultado, proximo: prox, variante: pendiente?.variante ?? null, ...extra })
  }

  return (
    <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={ETIQUETA}>Mensaje para {f.nombre ?? f.negocio} · lo puedes cambiar</span>
        <textarea value={mensaje.texto} onChange={(e) => setMensaje({ ...mensaje, texto: e.target.value })} rows={6} style={{
          font: 'inherit', fontSize: 16, lineHeight: 1.45, color: 'var(--cf-ink)', background: 'var(--cf-card)',
          border: '1px solid var(--cf-border)', borderRadius: 12, padding: 12, resize: 'vertical',
        }} />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <BotonWa f={f} texto={mensaje.texto} variante={mensaje.variante} android={android} onEscribir={onEscribir} rotulo={android ? 'WhatsApp Business' : 'Escribirle por WhatsApp'} />
          {android && <BotonWa f={f} texto={mensaje.texto} variante={mensaje.variante} android={android} onEscribir={onEscribir} app="normal" estilo={SECUNDARIO} rotulo="WhatsApp" />}
          <button type="button" style={SECUNDARIO} onClick={() => setMensaje(mensajeDe(f, { quien, indice: Number(mensaje.variante.split(':')[1]) + 1 }))}>
            Otro mensaje
          </button>
          <span style={{ fontSize: 12, color: 'var(--cf-ink-3)', overflowWrap: 'anywhere' }}>
            {f.telefono ?? 'sin teléfono'}{dijo ? ` · al bot le dijo que tiene ${dijo.frase} clientes` : ''}
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={ETIQUETA}>Próximo contacto</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {OPCIONES_PROXIMO.map(([n, rotulo]) => {
            const dia = sumarDias(hoy, n)
            return <button key={n} type="button" style={chip(proximo === dia)} onClick={() => { setProximo(dia); setTocado(true) }}>{rotulo}</button>
          })}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ ...ETIQUETA, color: pendiente ? 'var(--cf-red-dark)' : 'var(--cf-ink-3)' }}>
          {pendiente ? 'Le escribiste: ¿qué pasó?' : '¿Qué pasó?'}
        </span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {Object.entries(resultados).map(([clave, rotulo]) => (
            <button key={clave} type="button" disabled={guardando} style={chip(pidiendo === clave)}
              onClick={() => (clave === 'va_a_pagar' || clave === 'no_sirvio' ? setPidiendo(clave) : guardar(clave))}>
              {rotulo}
            </button>
          ))}
        </div>
        {pidiendo === 'va_a_pagar' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <label style={{ fontSize: 13, color: 'var(--cf-ink-2)', display: 'flex', gap: 8, alignItems: 'center' }}>
              ¿Cuándo dijo que paga?
              <input type="date" value={fechaPromesa} min={hoy} onChange={(e) => setFechaPromesa(e.target.value)} style={{ font: 'inherit', fontSize: 16, height: 44, padding: '0 10px', borderRadius: 12, border: '1px solid var(--cf-border-strong)', background: 'var(--cf-card)', color: 'var(--cf-ink)' }} />
            </label>
            <button type="button" disabled={guardando || !fechaPromesa} style={PRIMARIO} onClick={() => guardar('va_a_pagar', { fechaPromesa })}>Guardar</button>
          </div>
        )}
        {pidiendo === 'no_sirvio' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={300} placeholder="¿Qué no le sirvió?" style={{ font: 'inherit', fontSize: 16, height: 44, padding: '0 12px', borderRadius: 12, border: '1px solid var(--cf-border-strong)', background: 'var(--cf-card)', color: 'var(--cf-ink)', flex: '1 1 220px' }} />
            <button type="button" disabled={guardando || !nota.trim()} style={PRIMARIO} onClick={() => guardar('no_sirvio', { nota })}>Guardar</button>
          </div>
        )}
      </div>

      {f.historial?.contactos?.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={ETIQUETA}>Contactos anteriores</span>
          {f.historial.contactos.map((c, i) => (
            <span key={i} style={{ fontSize: 12, color: 'var(--cf-ink-2)' }}>
              {fechaCorta(diaDe(c.cuando))} · {resultados[c.resultado] ?? (c.resultado === 'hable' ? 'Habló' : c.resultado)}
              {c.fechaPromesa ? ` (dijo que el ${fechaCorta(c.fechaPromesa)})` : ''}{c.nota ? ` · «${c.nota}»` : ''}{c.quien ? ` · ${c.quien}` : ''}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function Seguimiento() {
  const sp = useSearchParams()
  const firma = useMemo(() => ({ q: sp.get('q'), d: sp.get('d'), k: sp.get('k') }), [sp])
  const consulta = new URLSearchParams(Object.entries(firma).filter(([, v]) => v)).toString()
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState(null)
  const [vista, setVista] = useState('hoy')
  const [filtro, setFiltro] = useState(null)
  const [abierta, setAbierta] = useState(null)
  const [mensajes, setMensajes] = useState({})
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState(null)
  // Después de montar: en el servidor no hay `navigator`.
  const [android, setAndroid] = useState(false)
  useEffect(() => { setAndroid(esAndroidNavegador(navigator)) }, [])

  const cargar = useCallback(() => {
    return fetch(`/api/atender?${consulta}`)
      .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error || 'No se pudo cargar'); setDatos(d) })
      .catch((e) => setError(e.message))
  }, [consulta])
  useEffect(() => { cargar() }, [cargar])

  const mensajeDeFila = (f) => mensajes[f.organizationId] ?? f.mensaje
  const ponerMensaje = (id) => (m) => setMensajes((x) => ({ ...x, [id]: m }))
  const cambiarFila = (id, cambio) => setDatos((d) => ({ ...d, filas: d.filas.map((x) => (x.organizationId === id ? cambio(x) : x)) }))
  const enviar = (cuerpo) => fetch('/api/atender', {
    method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...firma, ...cuerpo }),
  })

  /* Al tocar WhatsApp: se apunta el intento y la fila se abre para decir qué pasó. */
  const escribir = (f, variante) => {
    enviar({ organizationId: f.organizationId, tipo: 'intento', fase: f.fase, variante }).catch(() => {})
    cambiarFila(f.organizationId, (x) => ({ ...x, historial: { ...x.historial, intentoPendiente: { fase: f.fase, variante, cuando: new Date().toISOString() } } }))
    setAbierta(f.organizationId)
  }

  /* Al marcar: sale de «Hoy» en el acto (se recalcula aquí con la misma regla)
     y luego se trae la tabla del servidor para quedar al día. */
  const marcar = async (f, { resultado, proximo, nota = null, fechaPromesa = null, variante = null }) => {
    setGuardando(true)
    try {
      const r = await enviar({ organizationId: f.organizationId, tipo: 'resultado', resultado, fase: f.fase, proximo, nota, fechaPromesa, variante })
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se guardó')
      const hoy = datos.hoy
      const noContestoSeguidos = resultado === 'no_contesto' ? (f.historial?.noContestoSeguidos ?? 0) + 1 : 0
      const perdida = resultado === 'no_interesa' || noContestoSeguidos >= 3
      cambiarFila(f.organizationId, (x) => {
        const ultimo = { resultado, fase: x.fase, proximo, nota, fechaPromesa, cuando: new Date().toISOString(), quien: datos.quien }
        const fase = perdida ? 'perdida' : x.fase
        const nueva = { ...x, fase, historial: { ...x.historial, ultimo, proximo, intentoPendiente: null, noContestoSeguidos, contactos: [ultimo, ...(x.historial?.contactos ?? [])] } }
        nueva.elegible = elegible(nueva)
        nueva.enHoy = enHoy(nueva, hoy)
        return nueva
      })
      setAbierta(null)
      setMensajes((x) => { const { [f.organizationId]: _, ...resto } = x; return resto })
      const cuando = diaRelativo(proximo, hoy)
      setAviso(perdida || !proximo
        ? `${f.negocio}: guardado. Pasa a Perdida.`
        : `${f.negocio}: guardado. Vuelve ${cuando === fechaCorta(proximo) ? `el ${cuando}` : cuando}.`)
      cargar()
    } catch (e) {
      setAviso(e.message)
    } finally {
      setGuardando(false)
    }
  }
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 4000); return () => clearTimeout(t) }, [aviso])

  if (error && !datos) return <p style={{ fontSize: 16, color: 'var(--cf-ink-2)' }}>{error}</p>
  if (!datos) return <p style={{ fontSize: 16, color: 'var(--cf-ink-3)' }}>Cargando…</p>

  const { hoy, nombresFase: nombres, fases, resultados } = datos
  const deHoy = datos.filas.filter((f) => f.enHoy)
  const enVista = vista === 'hoy' ? deHoy : datos.filas
  const conteo = contarPorFase(enVista)
  const visibles = filtro ? enVista.filter((f) => f.fase === filtro) : enVista
  const props = (f) => ({
    f, datos, android, onEscribir: escribir, onMarcar: marcar, guardando,
    mensaje: mensajeDeFila(f), setMensaje: ponerMensaje(f.organizationId),
  })
  const alternar = (id) => setAbierta((a) => (a === id ? null : id))

  return (
    <>
      <style>{`
        .at-titulo { font-size: 20px; letter-spacing: -.02em; }
        .at-tabla { display: none; }
        @media (min-width: 900px) {
          .at-titulo { font-size: 27px; letter-spacing: -.025em; }
          .at-tabla { display: table; }
          .at-fichas { display: none; }
        }
        .at-fila:hover td { background: var(--cf-fill); }
      `}</style>

      <header style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span style={ETIQUETA}>Control Finanzas · {datos.quien}</span>
        <h1 className="at-titulo" style={{ margin: 0, fontFamily: 'var(--font-space-grotesk), system-ui, sans-serif', fontWeight: 600, color: 'var(--cf-ink)' }}>Seguimiento de pruebas</h1>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--cf-ink-2)' }}>
          {deHoy.length === 0
            ? 'Hoy no queda nadie por atender. Cada negocio vuelve en la fecha de su próximo contacto, o antes si cambia de fase.'
            : `Hoy te tocan ${deHoy.length} de ${datos.filas.length}. Al marcar qué pasó, el negocio sale de «Hoy» hasta su próximo contacto.`}
        </p>
      </header>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {[['hoy', `Hoy · ${deHoy.length}`], ['todos', `Todos · ${datos.filas.length}`]].map(([v, rotulo]) => (
          <button key={v} type="button" style={chip(vista === v)} onClick={() => { setVista(v); setFiltro(null) }}>{rotulo}</button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {fases.filter((x) => conteo[x] > 0).map((x) => (
          <button key={x} type="button" onClick={() => setFiltro((v) => (v === x ? null : x))} style={{
            ...chip(filtro === x), minHeight: 32, fontSize: 12,
          }}>
            {nombres[x]} <span className="cf-fig" style={{ fontSize: 13 }}>{conteo[x]}</span>
          </button>
        ))}
        {filtro && <button type="button" style={{ ...chip(false), minHeight: 32, fontSize: 12, border: '1px solid transparent', color: 'var(--cf-ink-2)' }} onClick={() => setFiltro(null)}>Quitar filtro</button>}
      </div>

      <div style={{ display: 'flex', gap: 12, alignItems: 'center', fontSize: 12, color: 'var(--cf-ink-3)' }}>
        <span>Últimos 14 días:</span>
        <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><span style={{ width: 7, height: 12, background: 'var(--cf-green)' }} />cobró</span>
        <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><span style={{ width: 7, height: 12, background: 'color-mix(in srgb, var(--cf-ink) 35%, transparent)' }} />entró sin cobrar</span>
      </div>

      {visibles.length === 0 && (
        <p style={{ margin: 0, fontSize: 14, color: 'var(--cf-ink-2)' }}>
          {vista === 'hoy' ? 'Nada pendiente para hoy en esta vista.' : 'No hay negocios en esta fase.'}
        </p>
      )}

      {/* PC: la tabla. */}
      {visibles.length > 0 && (
        <table className="at-tabla" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, background: 'var(--cf-card)', border: '1px solid var(--cf-border)', borderRadius: 16, overflow: 'hidden' }}>
          <thead>
            <tr>
              {['Negocio y dueño', 'Fase', 'Prueba', 'Clientes', 'Días cobrando', 'Últimos 14 días', 'Última entrada', 'Último contacto', 'Próximo', ''].map((t) => (
                <th key={t} style={{ ...ETIQUETA, textAlign: 'left', padding: '12px 12px', borderBottom: '1px solid var(--cf-border)', whiteSpace: 'nowrap' }}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibles.map((f) => {
              const m = mensajeDeFila(f)
              const td = { padding: '12px', borderBottom: '1px solid var(--cf-border)', verticalAlign: 'middle', fontSize: 14, color: 'var(--cf-ink)' }
              return (
                <Fragment key={f.organizationId}>
                  <tr className="at-fila" onClick={() => alternar(f.organizationId)} style={{ cursor: 'pointer' }}>
                    <td style={{ ...td, minWidth: 180 }}>
                      <div style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{f.negocio}</div>
                      <div style={{ fontSize: 12, color: 'var(--cf-ink-3)', overflowWrap: 'anywhere' }}>{f.nombre ?? 'Sin nombre'} · {f.telefono ?? 'sin teléfono'}</div>
                    </td>
                    <td style={td}><Fase fase={f.fase} nombres={nombres} /></td>
                    <td style={{ ...td, fontSize: 13, whiteSpace: 'nowrap', color: f.diasParaVencer != null && f.diasParaVencer <= 3 ? 'var(--cf-red-dark)' : 'var(--cf-ink-2)' }}>
                      {venceTxt(f)}{f.venceDia ? <div style={{ fontSize: 12, color: 'var(--cf-ink-3)' }}>{fechaCorta(f.venceDia)}</div> : null}
                    </td>
                    <td style={td}>
                      <span className="cf-fig" style={{ fontSize: 15 }}>{f.clientes}</span>
                      {loQueDijo(f.dijo) ? <div style={{ fontSize: 12, color: 'var(--cf-ink-3)', whiteSpace: 'nowrap' }}>dijo {loQueDijo(f.dijo).corto}</div> : null}
                    </td>
                    <td style={td}><span className="cf-fig" style={{ fontSize: 15 }}>{f.diasCobro}</span></td>
                    <td style={td}><Tira tira={f.tira} /></td>
                    <td style={{ ...td, fontSize: 13, color: 'var(--cf-ink-2)', whiteSpace: 'nowrap' }}>{haceCuanto(f.ultimaEntrada, hoy)}</td>
                    <td style={{ ...td, minWidth: 140 }}><UltimoContacto f={f} resultados={resultados} hoy={hoy} /></td>
                    <td style={{ ...td, fontSize: 13, whiteSpace: 'nowrap', color: 'var(--cf-ink-2)' }}>{f.elegible ? diaRelativo(f.historial?.proximo ?? hoy, hoy) : '—'}</td>
                    <td style={{ ...td, textAlign: 'right' }}>
                      {m && <BotonWa f={f} texto={m.texto} variante={m.variante} android={android} onEscribir={escribir} />}
                    </td>
                  </tr>
                  {abierta === f.organizationId && m && (
                    <tr>
                      <td colSpan={10} style={{ padding: 16, borderBottom: '1px solid var(--cf-border)', background: 'var(--cf-surface)' }}>
                        <Detalle {...props(f)} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      )}

      {/* Móvil: las fichas. */}
      <div className="at-fichas" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {visibles.map((f) => {
          const m = mensajeDeFila(f)
          return (
            <article key={f.organizationId} style={{
              background: 'var(--cf-card)', border: '1px solid var(--cf-border)', borderRadius: 16,
              padding: 16, display: 'flex', flexDirection: 'column', gap: 12,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <Fase fase={f.fase} nombres={nombres} />
                <span style={{ fontSize: 12, fontWeight: 700, color: f.diasParaVencer != null && f.diasParaVencer <= 3 ? 'var(--cf-red-dark)' : 'var(--cf-ink-3)' }}>
                  {venceTxt(f)}{f.venceDia ? ` · ${fechaCorta(f.venceDia)}` : ''}
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--cf-ink)', overflowWrap: 'anywhere' }}>{f.negocio}</span>
                <span style={{ fontSize: 12, color: 'var(--cf-ink-2)', overflowWrap: 'anywhere' }}>{f.nombre ?? 'Sin nombre'} · {f.telefono ?? 'sin teléfono'}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                {[
                  [f.clientes, loQueDijo(f.dijo) ? `clientes · dijo ${loQueDijo(f.dijo).corto}` : 'clientes'],
                  [f.diasCobro, 'días cobrando'],
                  [haceCuanto(f.ultimaEntrada, hoy), 'última entrada'],
                ].map(([cifra, rotulo]) => (
                  <div key={rotulo} style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                    <span className="cf-fig" style={{ fontSize: 15, color: 'var(--cf-ink)' }}>{cifra}</span>
                    <span style={{ fontSize: 12, color: 'var(--cf-ink-3)' }}>{rotulo}</span>
                  </div>
                ))}
              </div>
              <Tira tira={f.tira} alto={20} />
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <UltimoContacto f={f} resultados={resultados} hoy={hoy} />
                {f.elegible && f.historial?.ultimo && <span style={{ fontSize: 12, color: 'var(--cf-ink-3)' }}>Próximo: {diaRelativo(f.historial.proximo ?? hoy, hoy)}</span>}
              </div>
              {m && (abierta === f.organizationId ? (
                <>
                  <Detalle {...props(f)} />
                  <button type="button" style={{ ...SECUNDARIO, border: '1px solid transparent', color: 'var(--cf-ink-2)' }} onClick={() => setAbierta(null)}>Cerrar</button>
                </>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: 8 }}>
                  <BotonWa f={f} texto={m.texto} variante={m.variante} android={android} onEscribir={escribir} estilo={{ ...PRIMARIO, minHeight: 52, fontSize: 16 }} />
                  <button type="button" style={{ ...SECUNDARIO, minHeight: 52 }} onClick={() => alternar(f.organizationId)}>Ver mensaje</button>
                </div>
              ))}
            </article>
          )
        })}
      </div>

      {aviso && (
        <div role="status" style={{
          position: 'fixed', left: '50%', bottom: 24, transform: 'translateX(-50%)', zIndex: 50,
          background: 'var(--cf-ink)', color: 'var(--cf-card)', borderRadius: 12, padding: '12px 16px',
          fontSize: 14, fontWeight: 600, maxWidth: 'calc(100vw - 32px)',
        }}>{aviso}</div>
      )}
    </>
  )
}

export default function AtenderPage() {
  return (
    <main style={{ minHeight: '100dvh', background: 'var(--cf-surface)', fontFamily: 'var(--font-manrope), system-ui, sans-serif' }}>
      <div style={{ maxWidth: 1360, margin: '0 auto', padding: '20px 16px 48px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Suspense fallback={null}><Seguimiento /></Suspense>
      </div>
    </main>
  )
}
