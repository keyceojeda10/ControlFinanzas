'use client'

// components/pantallas/InicioSencillo.jsx — Inicio guiado y completo del Modo Sencillo (Lite).
//
// Regla de oro:
//   - Cero ruido (sin tira de 10 iconos, sin rutas ni métricas técnicas repetidas).
//   - Cero datos importantes faltantes: muestra cobrado hoy, lo que falta,
//     disponible/caja, plata en la calle, mora, lista directa de a quién cobrar
//     hoy y alertas accionables reales.
//   - Cobro en 1 toque SIN SALIR DE INICIO usando exactamente las mismas piezas
//     verificadas que `/cobros-hoy` (`AtajosCobro`, `MetodoPagoSelector`,
//     `HojaWhatsApp`, `nuevaClaveCobro`, `PreguntaMontoRaro` y cola offline).
//   - 100 % las mismas cifras de `adaptarPanel` y `/api/cobros-hoy`: no recalcula nada.

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { useAvatarArmazon, useHayAvisos } from '@/components/armazon/Armazon'
import { Buscador, TintaDeLaBarra, useTintaDeLaBarra } from '@/components/armazon/CabeceraInicio'
import SelectorModoInterfaz from '@/components/cf/SelectorModoInterfaz'
import { Modal } from '@/components/ui/Modal'
import AtajosCobro from '@/components/pantallas/AtajosCobro'
import MetodoPagoSelector from '@/components/pagos/MetodoPagoSelector'
import HojaWhatsApp from '@/components/whatsapp/HojaWhatsApp'
import PreguntaMontoRaro from '@/components/cf/PreguntaMontoRaro'
import { useProcesando } from '@/components/cf/Procesando'
import { camposDePregunta } from '@/lib/dinero/monto-raro'
import { entraAlFajo } from '@/lib/dinero/cuentas'
import { nuevaClaveCobro } from '@/lib/pagos-sin-senal'
import { guardarPagoPendiente } from '@/lib/offline'
import { tituloFrecuencia } from '@/lib/frecuencia'
import { inicialesDe } from '@/lib/adaptadores/cobros'
import { despertarAudio, sonidoCobrado, vibrar } from '@/lib/celebrar'
import { getAvatarById } from '@/lib/avatars'
import { iniciales } from '@/lib/armazon'
import { BRILLO_FRANJA, RADIO_HOJA } from '@/lib/franja'

const NEGRO = '#15161A'
const NEGRO_2 = '#24252B'
const ORO = '#F5C518'

const abrirEvento = (nombre) => () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(nombre))
}

function fmtCorto(valor, fmt) {
  const n = Number(valor) || 0
  const abs = Math.abs(n)
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000
    const txt = m >= 100 ? String(Math.round(m)) : m.toFixed(1).replace(/\.0$/, '').replace('.', ',')
    return `${n < 0 ? '−' : ''}$${txt}M`
  }
  return fmt(Math.round(n))
}

export default function InicioSencillo({
  nombre = '',
  saludo = 'Hola',
  fecha = '',
  data,
  panel,
  fmt = String,
  esOwner = true,
  puedePrestar = true,
  refrescando = false,
  onRefrescar,
  preguntaPlata = null,
  oportunidades = null,
  avisoFestivo = null,
  bandaSuscripcion = null,
}) {
  const router = useRouter()
  const { orgNombre, ocultarSaldoWA, organizationId } = useAuth()
  const avatarId = useAvatarArmazon()
  const hayAvisos = useHayAvisos()
  const dibujo = getAvatarById(avatarId)
  const primero = String(nombre || '').trim().split(/\s+/)[0] || ''
  const [bordeHoja, tintaBarra] = useTintaDeLaBarra()

  const [cobrosHoy, setCobrosHoy] = useState(null)
  const [cargandoCobros, setCargandoCobros] = useState(true)
  const [metodosPago, setMetodosPago] = useState([])
  const [metodoRapido, setMetodoRapido] = useState({ metodoPago: 'efectivo', metodoPagoId: null })
  const [modalPago, setModalPago] = useState(null)
  const [waCliente, setWaCliente] = useState(null)
  const [pagando, setPagando] = useState(null)
  const [montoRaro, setMontoRaro] = useState(null)
  const [confirmDuplicado, setConfirmDuplicado] = useState(null)
  const [pagoConfirmado, setPagoConfirmado] = useState(null)
  const [deshaciendo, setDeshaciendo] = useState(false)
  const toastTimerRef = useRef(null)
  const { conPantalla } = useProcesando()

  const cargarCobrosHoy = useCallback(async () => {
    try {
      const r = await fetch('/api/cobros-hoy', { cache: 'no-store' })
      if (r.ok) setCobrosHoy(await r.json())
    } catch {} finally {
      setCargandoCobros(false)
    }
  }, [])

  useEffect(() => {
    cargarCobrosHoy()
  }, [cargarCobrosHoy, data?.cobros?.hoy, data?.prestamos?.clientesCobradosHoy])

  useEffect(() => {
    fetch('/api/metodos-pago')
      .then((r) => (r.ok ? r.json() : []))
      .then((lista) => setMetodosPago(Array.isArray(lista) ? lista : []))
      .catch(() => {})
  }, [])

  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
  }, [])

  const abrirCobroRapido = (cliente) => {
    despertarAudio()
    if (!cliente?.prestamosActivos?.length) {
      router.push(cliente?.prestamoActivo ? `/prestamos/${cliente.prestamoActivo}` : `/clientes/${cliente.id}`)
      return
    }
    setModalPago(cliente)
  }

  const ejecutarPago = async (
    metodoPago,
    { confirmarDuplicado = false, montoCustom = null, metodoPagoId = null, destino = null, respuestaMonto = null } = {},
  ) => {
    const objetivo = destino ?? modalPago
    if (!objetivo || pagando) return
    const { id: clienteId, nombre: nombreCliente, cuota, cuotaOriginal, prestamoActivo } = objetivo
    const montoFinal = Math.round(Number(montoCustom ?? cuota) || 0)
    if (montoFinal <= 0 || !prestamoActivo) return

    const tipoPago = montoFinal === Math.round(Number(cuotaOriginal ?? cuota)) ? 'completo' : 'parcial'
    const clienteCompleto = modalPago ?? (cobrosHoy?.clientes ?? []).find((x) => x.id === clienteId) ?? null
    setModalPago(null)
    setPagando(clienteId)

    const claveCobro = nuevaClaveCobro()
    const enFajo = entraAlFajo(
      metodoPago,
      metodoPagoId,
      new Set(metodosPago.filter((x) => x.esDelCobrador).map((x) => x.id)),
    )

    try {
      const url = `/api/prestamos/${prestamoActivo}/pagos${confirmarDuplicado ? '?confirmarDuplicado=1' : ''}`
      const res = await conPantalla(enFajo ? 'cobro' : 'cobroEnCuenta', () =>
        fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            claveCobro,
            montoPagado: montoFinal,
            ...camposDePregunta(respuestaMonto),
            tipo: tipoPago,
            diasAbonados: tipoPago === 'completo' ? 1 : 0,
            metodoPago,
            ...(metodoPagoId ? { metodoPagoId } : {}),
          }),
        }),
      )

      if (res.ok) {
        const d = await res.json()
        const pagoId = d.saldoAntesDelPagoId ?? d.pagos?.[0]?.id ?? null
        sonidoCobrado()
        vibrar(16)
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
        setPagoConfirmado({
          pagoId,
          prestamoId: prestamoActivo,
          clienteId,
          clienteNombre: nombreCliente,
          cliente: clienteCompleto,
          monto: montoFinal,
        })
        toastTimerRef.current = setTimeout(() => setPagoConfirmado(null), 12000)
        await Promise.all([cargarCobrosHoy(), Promise.resolve(onRefrescar?.())])
      } else if (res.status === 409) {
        const d = await res.json().catch(() => ({}))
        if (d?.montoRaro) {
          setMontoRaro({
            ...d.montoRaro,
            nombre: nombreCliente,
            reintentar: (monto, respuesta) => ejecutarPago(metodoPago, {
              montoCustom: monto,
              metodoPagoId,
              destino: objetivo,
              respuestaMonto: respuesta,
            }),
            cambiar: () => { if (clienteCompleto) setModalPago(clienteCompleto) },
          })
        } else if (d?.duplicado && !confirmarDuplicado) {
          setConfirmDuplicado({
            clienteId,
            nombre: nombreCliente,
            cuota,
            cuotaOriginal,
            prestamoActivo,
            metodoPago,
            metodoPagoId,
            montoCustom,
          })
        } else {
          alert(d?.error || 'No se pudo registrar el pago')
        }
      } else {
        const d = await res.json().catch(() => ({}))
        alert(d?.error || 'No se pudo registrar el pago')
      }
    } catch {
      try {
        await guardarPagoPendiente({
          prestamoId: prestamoActivo,
          claveCobro,
          montoPagado: montoFinal,
          tipo: tipoPago,
          diasAbonados: tipoPago === 'completo' ? 1 : 0,
          metodoPago,
          ...(metodoPagoId ? { metodoPagoId } : {}),
          clienteId,
          clienteNombre: nombreCliente,
        })
        window.dispatchEvent(new Event('paymentQueued'))
        sonidoCobrado()
        vibrar(16)
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
        setPagoConfirmado({
          pagoId: null,
          prestamoId: prestamoActivo,
          clienteId,
          clienteNombre: nombreCliente,
          cliente: clienteCompleto,
          monto: montoFinal,
          offline: true,
        })
        toastTimerRef.current = setTimeout(() => setPagoConfirmado(null), 10000)
      } catch (e) {
        alert(e?.soloLectura ? e.message : 'No se pudo guardar el pago. Revisa la conexión.')
      }
    } finally {
      setPagando(null)
    }
  }

  const registrarNoPago = async (prestamoId, motivo) => {
    const cliente = modalPago
    setModalPago(null)
    if (!cliente?.id || !prestamoId) return
    try {
      const hoy = new Date()
      const res = await fetch('/api/visitas-no-pago', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clienteId: cliente.id,
          prestamoId,
          rutaId: cliente.rutaId ?? null,
          fechaOriginal: hoy.toISOString(),
          fechaReagendada: new Date(hoy.getTime() + 24 * 60 * 60 * 1000).toISOString(),
          motivo,
        }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        alert(d?.error || 'No se pudo anotar la visita')
        return
      }
      cargarCobrosHoy()
    } catch {
      alert('Sin conexión: la visita no quedó anotada. Vuelve a intentarlo.')
    }
  }

  const deshacerUltimoPago = async () => {
    if (!pagoConfirmado?.pagoId || deshaciendo) return
    setDeshaciendo(true)
    try {
      const res = await fetch(`/api/pagos/${pagoConfirmado.pagoId}`, { method: 'DELETE' })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        alert(d?.error || 'No se pudo deshacer el cobro.')
        return
      }
      setPagoConfirmado(null)
      await Promise.all([cargarCobrosHoy(), Promise.resolve(onRefrescar?.())])
    } catch {
      alert('No se pudo deshacer el cobro. Revisa la conexión.')
    } finally {
      setDeshaciendo(false)
    }
  }

  const hero = panel?.hero ?? {}
  const totalClientes = Number(data?.clientes?.total ?? 0)
  const enMora = Number(data?.clientes?.enMora ?? 0)
  const prestamosActivos = Number(data?.prestamos?.activos ?? 0)
  const prestamosCompletados = Number(data?.prestamos?.completados ?? 0)
  const enLaCalle = Number(data?.prestamos?.carteraActiva ?? 0)
  const faltaCapital = Boolean(data?.finanzas?.faltaPlataDeHoy)
  const cajaDisponible = Number(data?.finanzas?.cajaDisponible ?? 0)
  const recaudoHoyNum = Number(data?.cobros?.hoy ?? 0)
  const recaudoMesNum = Number(data?.cobros?.mes ?? 0)
  const totalHoy = Math.max(0, Number(data?.prestamos?.clientesConCobroHoy ?? 0))
  const cobradosHoy = Number(hero.cobrados ?? 0)
  const pendientesHoy = Number(hero.pendientes ?? 0)
  const pct = Math.max(0, Math.min(100, Number(hero.porcentaje ?? 0)))

  // Guía viva de 3 pasos para cuentas nuevas (desaparece sola al registrar el primer cobro)
  const tieneClientes = totalClientes > 0
  const tienePrestamos = prestamosActivos > 0 || prestamosCompletados > 0
  const tienePagos = (data?.ultimosPagos?.length ?? 0) > 0 || recaudoHoyNum > 0 || recaudoMesNum > 0
  const mostrarGuiaArranque = esOwner && !(tieneClientes && tienePrestamos && tienePagos)
  const pasosArranqueHechos = (tieneClientes ? 1 : 0) + (tienePrestamos ? 1 : 0) + (tienePagos ? 1 : 0)

  // Pendientes reales de /api/cobros-hoy: mostramos 4 tarjetas limpias para que la pantalla respire.
  const listaPendientes = (cobrosHoy?.clientes ?? [])
    .filter((c) => Boolean(c.cobroPendienteHoy))
    .sort((a, b) => (Number(b.diasMora) || 0) - (Number(a.diasMora) || 0))
  const visibles = listaPendientes.slice(0, 4)
  // Conteo unificado: cuando /api/cobros-hoy responde, el botón y la lista muestran la misma cifra.
  const totalPorCobrarLista = cobrosHoy ? listaPendientes.length : pendientesHoy
  const incluyeAtrasados = cobrosHoy && listaPendientes.length > totalHoy

  // Alertas accionables relevantes en Modo Sencillo (sin ruido de «sin ruta asignada»)
  const alertasUtiles = (panel?.atencion ?? []).filter((a) => !String(a.destino || '').includes('sinRuta'))

  return (
    <div className="max-w-3xl lg:max-w-5xl mx-auto">
      {/* ── CABECERA MÓVIL LIMPIA OBSIDIAN & GOLD (sin tira de 10 iconos) ── */}
      <div className="lg:hidden" style={{ margin: '-20px -20px 18px' }}>
        <TintaDeLaBarra ver={tintaBarra} />
        <div
          style={{
            background: `${BRILLO_FRANJA}, ${NEGRO}`,
            padding: `calc(max(14px, env(safe-area-inset-top, 0px)) + 2px) 16px ${RADIO_HOJA + 14}px`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              onClick={abrirEvento('cf:abrir-cuenta')}
              aria-label="Tu cuenta"
              style={{
                width: 42,
                height: 42,
                borderRadius: 999,
                flex: 'none',
                border: `1.5px solid ${ORO}`,
                background: NEGRO_2,
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
                padding: 0,
                overflow: 'hidden',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {dibujo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={dibujo.src} alt="" aria-hidden style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              ) : (
                iniciales(nombre)
              )}
            </button>

            <div style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 11, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.55)' }}>
                {fecha}
              </span>
              <h1 style={{ margin: 0, fontFamily: 'var(--font-space-grotesk), system-ui', fontSize: 20, fontWeight: 700, color: '#FFFFFF', lineHeight: 1.15 }}>
                {saludo}{primero ? `, ${primero}` : ''}
              </h1>
            </div>

            <SelectorModoInterfaz variante="chip" oscuro />

            <button
              type="button"
              onClick={abrirEvento('cf:abrir-avisos')}
              aria-label="Avisos"
              style={{
                width: 38,
                height: 38,
                borderRadius: 999,
                border: 0,
                background: NEGRO_2,
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                position: 'relative',
                flex: 'none',
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M6 9.5a6 6 0 0112 0c0 6 2.5 7.5 2.5 7.5h-17S6 15.5 6 9.5z" />
                <path d="M10 20.5a2.2 2.2 0 004 0" />
              </svg>
              {hayAvisos && (
                <span style={{ position: 'absolute', top: 7, right: 8, width: 8, height: 8, borderRadius: 999, background: ORO, border: `2px solid ${NEGRO_2}` }} />
              )}
            </button>
          </div>
        </div>

        {/* Hoja superior con buscador único */}
        <div
          ref={bordeHoja}
          style={{
            marginTop: -RADIO_HOJA,
            borderTopLeftRadius: RADIO_HOJA,
            borderTopRightRadius: RADIO_HOJA,
            background: 'var(--cf-surface)',
            padding: '16px 20px 0',
          }}
        >
          <Buscador />
        </div>
      </div>

      {/* ── CABECERA ESCRITORIO LIMPIA ── */}
      <div className="hidden lg:flex items-center justify-between gap-4 mb-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[.08em]" style={{ color: 'var(--cf-ink-3)' }}>
            {fecha}
          </p>
          <h1 className="text-[26px] font-bold tracking-[-0.025em] leading-tight mt-0.5" style={{ color: 'var(--cf-ink)', fontFamily: 'var(--font-space-grotesk), system-ui' }}>
            {saludo}{primero ? `, ${primero}` : ''}
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <SelectorModoInterfaz variante="chip" />
          <button
            type="button"
            onClick={onRefrescar}
            disabled={refrescando}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 7, height: 40, padding: '0 14px',
              borderRadius: 12, cursor: refrescando ? 'progress' : 'pointer',
              background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
              font: 'inherit', fontSize: 13.5, fontWeight: 600, color: 'var(--cf-ink)',
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12a9 9 0 11-3.2-6.9M21 3v5h-5" />
            </svg>
            {refrescando ? 'Actualizando…' : 'Actualizar'}
          </button>
          {esOwner && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('cf:ver-resumen-del-dia', { detail: { vista: 'hoy' } }))}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 7, height: 40, padding: '0 14px',
                borderRadius: 12, cursor: 'pointer',
                background: '#141519', border: '1px solid rgba(245,197,24,0.34)',
                font: 'inherit', fontSize: 13.5, fontWeight: 700, color: '#F5C518',
              }}
            >
              Resumen del día
            </button>
          )}
          {puedePrestar && (
            <Link
              href="/prestamos/nuevo"
              style={{
                display: 'inline-flex', alignItems: 'center', height: 40, padding: '0 18px',
                borderRadius: 12, textDecoration: 'none',
                background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)',
                fontSize: 13.5, fontWeight: 700,
              }}
            >
              Nuevo préstamo
            </Link>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {avisoFestivo}

        {/* ── GUÍA VIVA DE 3 PASOS PARA NUEVOS (desaparece sola al primer cobro) ── */}
        {mostrarGuiaArranque && (
          <section
            aria-label="Tu arranque en 3 pasos"
            className="rounded-[20px] p-4 space-y-3"
            style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-gold-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[.07em]" style={{ color: 'var(--cf-gold-dark)' }}>
                  Tu arranque guiado
                </p>
                <p className="text-[15px] font-bold mt-0.5" style={{ color: 'var(--cf-ink)' }}>
                  Completa tu primer ciclo ({pasosArranqueHechos} de 3)
                </p>
              </div>
              <span className="cf-num text-[12px] font-extrabold px-2.5 py-1 rounded-full" style={{ background: 'var(--cf-gold-tint)', color: 'var(--cf-gold-dark)' }}>
                {Math.round((pasosArranqueHechos / 3) * 100)}%
              </span>
            </div>

            <div className="space-y-2">
              {[
                { n: 1, texto: 'Agrega o pasa tus clientes', hecho: tieneClientes, href: '/clientes/nuevo', cta: 'Agregar' },
                { n: 2, texto: 'Crea tu primer préstamo', hecho: tienePrestamos, href: '/prestamos/nuevo', cta: 'Prestar' },
                {
                  n: 3,
                  texto: 'Registra tu primer cobro',
                  hecho: tienePagos,
                  href: '/cobros-hoy',
                  onClick: visibles[0] ? () => abrirCobroRapido(visibles[0]) : null,
                  cta: 'Cobrar',
                },
              ].map((paso) => (
                <div
                  key={paso.n}
                  className="flex items-center justify-between gap-3 rounded-[12px] px-3 py-2.5"
                  style={{ background: 'var(--cf-fill)' }}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center text-[11.5px] font-extrabold shrink-0"
                      style={paso.hecho
                        ? { background: 'var(--cf-green-pill-bg)', color: 'var(--cf-green-dark)' }
                        : { background: '#141519', color: '#F5C518' }}
                    >
                      {paso.hecho ? '✓' : paso.n}
                    </span>
                    <span
                      className="text-[13.5px] font-semibold break-words"
                      style={{
                        color: paso.hecho ? 'var(--cf-ink-3)' : 'var(--cf-ink)',
                        textDecoration: paso.hecho ? 'line-through' : 'none',
                      }}
                    >
                      {paso.texto}
                    </span>
                  </span>
                  {!paso.hecho && (
                    paso.onClick ? (
                      <button
                        type="button"
                        onClick={paso.onClick}
                        className="text-[12px] font-extrabold px-3 py-1.5 rounded-[8px] shrink-0 cursor-pointer border-0"
                        style={{ background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)' }}
                      >
                        {paso.cta}
                      </button>
                    ) : (
                      <Link
                        href={paso.href}
                        className="text-[12px] font-extrabold px-3 py-1.5 rounded-[8px] shrink-0"
                        style={{ background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)', textDecoration: 'none' }}
                      >
                        {paso.cta}
                      </Link>
                    )
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── BLOQUE 1: TU DÍA DE HOY + 3 CIFRAS CLAVE (Obsidian & Gold) ── */}
        <section
          aria-label="Resumen de hoy"
          style={{
            background: '#141519',
            color: '#FFFFFF',
            border: '1px solid rgba(255,255,255,0.10)',
            borderRadius: 20,
            padding: 18,
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 11, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.58)' }}>
                Cobrado hoy
              </span>
              <div className="cf-num" style={{ fontFamily: 'var(--font-space-grotesk), system-ui', fontSize: 34, fontWeight: 700, letterSpacing: '-.03em', lineHeight: 1.08, color: '#FFFFFF', marginTop: 4 }}>
                {hero.recaudado || fmt(recaudoHoyNum)}
              </div>
              <span style={{ display: 'block', fontSize: 13, color: 'rgba(255,255,255,0.68)', marginTop: 4 }}>
                {hero.sinCobrosHoy
                  ? 'Hoy no tienes cuotas programadas'
                  : hero.meta
                    ? `de ${hero.meta} que te toca cobrar hoy`
                    : 'Sin meta programada hoy'}
              </span>
            </div>

            {!hero.sinCobrosHoy && (
              <span
                className="cf-num"
                style={{
                  fontSize: 13,
                  fontWeight: 800,
                  padding: '5px 10px',
                  borderRadius: 999,
                  flex: 'none',
                  background: pct >= 100 ? 'rgba(47,190,106,0.18)' : 'rgba(245,197,24,0.16)',
                  color: pct >= 100 ? '#2FBE6A' : '#F5C518',
                }}
              >
                {pct}%
              </span>
            )}
          </div>

          {!hero.sinCobrosHoy && (
            <div>
              <div style={{ height: 8, borderRadius: 999, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${Math.max(pct, recaudoHoyNum > 0 ? 3 : 0)}%`,
                    borderRadius: 999,
                    background: pct >= 100 ? '#2FBE6A' : '#F5C518',
                    transition: 'width 0.35s ease',
                  }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 8, fontSize: 12.5, color: 'rgba(255,255,255,0.72)' }}>
                <span>
                  Cobrados: <strong style={{ color: '#FFFFFF' }}>{cobradosHoy} de {totalHoy}</strong>
                </span>
                <span>
                  {hero.faltan
                    ? <>Te faltan: <strong className="cf-num" style={{ color: '#F5C518' }}>{hero.faltan}</strong></>
                    : pendientesHoy === 0 && totalHoy > 0
                      ? <strong style={{ color: '#2FBE6A' }}>Todo cobrado hoy</strong>
                      : null}
                </span>
              </div>
            </div>
          )}

          {/* Tira de 3 cifras vitales del negocio */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: 8,
              paddingTop: 12,
              borderTop: '1px solid rgba(255,255,255,0.09)',
            }}
          >
            <Link
              href={faltaCapital ? '/capital' : '/caja'}
              style={{
                textDecoration: 'none',
                padding: '9px 10px',
                borderRadius: 12,
                background: 'rgba(255,255,255,0.05)',
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(255,255,255,0.58)' }}>Disponible</span>
              <span className="cf-num" style={{ fontSize: 14, fontWeight: 800, color: faltaCapital ? '#F5C518' : cajaDisponible < 0 ? '#F87171' : '#FFFFFF' }}>
                {faltaCapital ? 'Anotar' : fmtCorto(cajaDisponible, fmt)}
              </span>
            </Link>

            <Link
              href="/prestamos"
              style={{
                textDecoration: 'none',
                padding: '9px 10px',
                borderRadius: 12,
                background: 'rgba(255,255,255,0.05)',
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              <span style={{ fontSize: 10.5, fontWeight: 700, color: 'rgba(255,255,255,0.58)' }}>En la calle</span>
              <span className="cf-num" style={{ fontSize: 14, fontWeight: 800, color: '#FFFFFF' }}>
                {fmtCorto(enLaCalle, fmt)}
              </span>
            </Link>

            <Link
              href="/clientes?filtro=mora"
              style={{
                textDecoration: 'none',
                padding: '9px 10px',
                borderRadius: 12,
                background: enMora > 0 ? 'rgba(240,82,82,0.14)' : 'rgba(255,255,255,0.05)',
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              <span style={{ fontSize: 10.5, fontWeight: 700, color: enMora > 0 ? '#FCA5A5' : 'rgba(255,255,255,0.58)' }}>En mora</span>
              <span className="cf-num" style={{ fontSize: 14, fontWeight: 800, color: enMora > 0 ? '#FCA5A5' : '#2FBE6A' }}>
                {enMora} {enMora === 1 ? 'cliente' : 'clientes'}
              </span>
            </Link>
          </div>
        </section>

        {preguntaPlata}

        {/* ── BLOQUE 2: 2 BOTONES GIGANTES DE ACCIÓN DIARIA ── */}
        <div className="grid grid-cols-2 gap-3">
          <Link
            href="/cobros-hoy"
            data-cta-inicio-lite="cobrar"
            style={{
              height: 58,
              borderRadius: 16,
              background: 'var(--cf-gold)',
              color: 'var(--cf-gold-ink)',
              textDecoration: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 9,
              padding: '0 14px',
              fontWeight: 800,
              fontSize: 15,
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v10M14.5 9.5c-.4-.8-1.3-1.3-2.5-1.3-1.4 0-2.5.7-2.5 1.8s1 1.6 2.5 1.9 2.5.7 2.5 1.9-1.1 1.8-2.5 1.8c-1.2 0-2.1-.5-2.5-1.3" />
            </svg>
            <span>Cobrar{totalPorCobrarLista > 0 ? ` (${totalPorCobrarLista})` : ''}</span>
          </Link>

          {puedePrestar ? (
            <Link
              href="/prestamos/nuevo"
              data-cta-inicio-lite="prestar"
              style={{
                height: 58,
                borderRadius: 16,
                background: 'var(--cf-card)',
                color: 'var(--cf-ink)',
                border: '1px solid var(--cf-border-strong)',
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 9,
                padding: '0 14px',
                fontWeight: 800,
                fontSize: 15,
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
                <circle cx="12" cy="12" r="2.5" />
                <path d="M19 3v4M17 5h4" />
              </svg>
              <span>Prestar</span>
            </Link>
          ) : (
            <Link
              href="/caja"
              style={{
                height: 58,
                borderRadius: 16,
                background: 'var(--cf-card)',
                color: 'var(--cf-ink)',
                border: '1px solid var(--cf-border-strong)',
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 9,
                padding: '0 14px',
                fontWeight: 800,
                fontSize: 15,
              }}
            >
              <span>Ver caja</span>
            </Link>
          )}
        </div>

        {/* ── BLOQUE 3: FLUJO GUIADO DIRECTO — COBRO EN 1 TOQUE SIN SALIR DE INICIO ── */}
        <section aria-label="Por cobrar hoy" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h2 className="text-[12px] font-extrabold uppercase tracking-[.06em]" style={{ color: 'var(--cf-ink-3)' }}>
              {listaPendientes.length > 0
                ? (incluyeAtrasados
                    ? `Hoy y atrasados (${listaPendientes.length})`
                    : `Por cobrar hoy (${listaPendientes.length})`)
                : 'Cobros de hoy'}
            </h2>
            <Link href="/cobros-hoy" className="text-[12.5px] font-bold whitespace-nowrap shrink-0" style={{ color: 'var(--cf-gold-dark)' }}>
              Ver todos →
            </Link>
          </div>

          {cargandoCobros ? (
            <div className="rounded-[16px] p-4 text-[13px]" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink-3)' }}>
              Cargando tus cobros de hoy…
            </div>
          ) : visibles.length > 0 ? (
            <div className="space-y-2">
              {visibles.map((c) => {
                const montoHoy = Math.round(Number(c.pideHoy ?? c.cuota ?? 0))
                const saldoReal = Math.round(Number(c.saldoTotal ?? c.saldoPendiente ?? 0))
                const mora = Number(c.diasMora) || 0
                const estaCobrando = pagando === c.id
                return (
                  <div
                    key={c.id}
                    className="rounded-[16px] p-3.5 flex items-center gap-2.5"
                    style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
                  >
                    <Link
                      href={`/clientes/${c.id}`}
                      className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-[13px] font-extrabold"
                      style={{
                        background: mora > 0 ? 'var(--cf-red-pill-bg)' : 'var(--cf-fill)',
                        color: mora > 0 ? 'var(--cf-red-dark)' : 'var(--cf-ink)',
                        textDecoration: 'none',
                      }}
                    >
                      {iniciales(c.nombre)}
                    </Link>

                    <Link href={`/clientes/${c.id}`} className="flex-1 min-w-0" style={{ textDecoration: 'none' }}>
                      <p className="text-[14.5px] font-bold leading-snug break-words" style={{ color: 'var(--cf-ink)' }}>
                        {c.nombre}
                      </p>
                      <div className="flex items-center flex-wrap gap-1.5 mt-0.5 text-[12px]" style={{ color: 'var(--cf-ink-2)' }}>
                        <span className="cf-num font-bold" style={{ color: 'var(--cf-ink)' }}>
                          {fmt(montoHoy)}
                        </span>
                        {mora > 0 ? (
                          <span
                            className="text-[10.5px] font-bold px-2 py-0.5 rounded-full"
                            style={{ background: 'var(--cf-red-pill-bg)', color: 'var(--cf-red-dark)' }}
                          >
                            {mora}d atraso
                          </span>
                        ) : (
                          <span
                            className="text-[10.5px] font-bold px-2 py-0.5 rounded-full"
                            style={{ background: 'var(--cf-green-pill-bg)', color: 'var(--cf-green-dark)' }}
                          >
                            Hoy
                          </span>
                        )}
                        {saldoReal > 0 && (
                          <span className="cf-num text-[11.5px]" style={{ color: 'var(--cf-ink-3)' }}>
                            · debe {fmt(saldoReal)}
                          </span>
                        )}
                      </div>
                    </Link>

                    {c.telefono && (
                      <button
                        type="button"
                        onClick={() => setWaCliente(c)}
                        aria-label={`WhatsApp a ${c.nombre}`}
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 10,
                          flex: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: 'var(--cf-fill)',
                          border: '1px solid var(--cf-border)',
                          color: 'var(--cf-green-dark)',
                          cursor: 'pointer',
                        }}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={estaCobrando}
                      onClick={() => abrirCobroRapido(c)}
                      style={{
                        height: 36,
                        padding: '0 13px',
                        borderRadius: 10,
                        border: 0,
                        cursor: estaCobrando ? 'default' : 'pointer',
                        flex: 'none',
                        background: 'var(--cf-gold)',
                        color: 'var(--cf-gold-ink)',
                        font: 'inherit',
                        fontSize: 13,
                        fontWeight: 800,
                        opacity: estaCobrando ? 0.65 : 1,
                      }}
                    >
                      {estaCobrando ? '…' : 'Cobrar'}
                    </button>
                  </div>
                )
              })}

              {listaPendientes.length > visibles.length && (
                <Link
                  href="/cobros-hoy"
                  className="w-full flex items-center justify-center rounded-[12px] py-3 text-[13.5px] font-bold"
                  style={{
                    background: 'var(--cf-fill)',
                    color: 'var(--cf-ink)',
                    border: '1px solid var(--cf-border)',
                    textDecoration: 'none',
                  }}
                >
                  Ver los {listaPendientes.length - visibles.length} cobros restantes en Cobrar hoy →
                </Link>
              )}
            </div>
          ) : (
            <div
              className="rounded-[16px] p-4 flex items-center justify-between gap-3 flex-wrap"
              style={{
                background: cobradosHoy > 0 ? 'var(--cf-green-pill-bg)' : 'var(--cf-card)',
                border: cobradosHoy > 0 ? '1px solid color-mix(in srgb, var(--cf-green-dark) 26%, transparent)' : '1px solid var(--cf-border)',
              }}
            >
              <div className="min-w-0">
                <p className="text-[14.5px] font-bold" style={{ color: cobradosHoy > 0 ? 'var(--cf-green-dark)' : 'var(--cf-ink)' }}>
                  {cobradosHoy > 0 ? '¡Todos los cobros de hoy están al día!' : 'Hoy no hay cuotas pendientes'}
                </p>
                <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--cf-ink-2)' }}>
                  {cobradosHoy > 0
                    ? `Cobraste ${fmt(recaudoHoyNum)} en ${cobradosHoy} ${cobradosHoy === 1 ? 'cliente' : 'clientes'}. Puedes revisar tu caja o tu resumen.`
                    : 'Puedes registrar un abono manual en Préstamos o hacer un nuevo préstamo.'}
                </p>
              </div>
              <Link
                href="/caja"
                className="text-[13px] font-bold px-3.5 py-2 rounded-[10px] shrink-0"
                style={{ background: 'var(--cf-card)', color: 'var(--cf-ink)', border: '1px solid var(--cf-border-strong)', textDecoration: 'none' }}
              >
                Ver caja
              </Link>
            </div>
          )}
        </section>

        {/* ── BLOQUE 4: ALERTAS ACCIONABLES REALES (solo si existen) ── */}
        {alertasUtiles.length > 0 && (
          <section aria-label="Requiere atención" className="space-y-2">
            <h2 className="text-[12px] font-extrabold uppercase tracking-[.06em] px-0.5" style={{ color: 'var(--cf-ink-3)' }}>
              Para revisar
            </h2>
            <div className="rounded-[16px] overflow-hidden" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
              {alertasUtiles.map((a, idx) => (
                <Link
                  key={a.texto}
                  href={a.destino}
                  className="flex items-center justify-between gap-3 px-4 py-3.5"
                  style={{
                    borderTop: idx === 0 ? 0 : '1px solid var(--cf-border)',
                    textDecoration: 'none',
                  }}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        background: a.tono === 'mora'
                          ? 'var(--cf-red-dark)'
                          : a.tono === 'ok'
                            ? 'var(--cf-green-dark)'
                            : 'var(--cf-gold-dark)',
                      }}
                    />
                    <span className="text-[13.5px] font-semibold break-words" style={{ color: 'var(--cf-ink)' }}>
                      {a.texto}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {a.monto != null && (
                      <span className="cf-num text-[13px] font-bold" style={{ color: 'var(--cf-ink-2)' }}>
                        {fmt(a.monto)}
                      </span>
                    )}
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--cf-ink-3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 6l6 6-6 6" />
                    </svg>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Oportunidades reales de renovación / cobro */}
        {oportunidades}

        {/* ── BLOQUE 5: ACCESOS CLAROS A TU NEGOCIO (nada importante se esconde) ── */}
        <section aria-label="Accesos rápidos" className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { href: '/clientes', titulo: 'Clientes', sub: `${totalClientes} ${totalClientes === 1 ? 'registrado' : 'registrados'}` },
            { href: '/prestamos', titulo: 'Préstamos', sub: `${prestamosActivos} ${prestamosActivos === 1 ? 'activo' : 'activos'}` },
            { href: '/caja', titulo: 'La caja', sub: recaudoHoyNum > 0 ? `${fmtCorto(recaudoHoyNum, fmt)} hoy` : 'Entradas y salidas' },
            { href: '/dashboard/analiticas', titulo: 'Ganancias', sub: 'Cómo va tu negocio' },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-[16px] p-3.5 flex flex-col gap-1"
              style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)', textDecoration: 'none' }}
            >
              <span className="text-[14px] font-bold" style={{ color: 'var(--cf-ink)' }}>{item.titulo}</span>
              <span className="cf-num text-[12px]" style={{ color: 'var(--cf-ink-3)' }}>{item.sub}</span>
            </Link>
          ))}
        </section>

        {/* Resumen del día en móvil */}
        {esOwner && (
          <div className="lg:hidden">
            <button
              type="button"
              data-abrir-resumen-inicio="movil-lite"
              onClick={() => window.dispatchEvent(new CustomEvent('cf:ver-resumen-del-dia', { detail: { vista: 'hoy' } }))}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '13px 16px',
                borderRadius: 16,
                cursor: 'pointer',
                textAlign: 'left',
                background: '#141519',
                color: '#FFFFFF',
                border: '1px solid rgba(245,197,24,0.30)',
                font: 'inherit',
              }}
            >
              <span style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
                <span style={{ fontSize: 13.5, fontWeight: 700, color: '#FFFFFF' }}>Tu resumen del día</span>
                <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.65)' }}>Hoy, últimos 7 días y tarjeta para compartir</span>
              </span>
              <span style={{ fontSize: 12.5, fontWeight: 800, color: '#F5C518', flex: 'none' }}>Ver</span>
            </button>
          </div>
        )}

        {/* Ayuda discreta de migración si aún está cargando su cartera */}
        {esOwner && totalClientes > 0 && totalClientes < 15 && (
          <Link
            href="/migrador"
            className="rounded-[16px] p-3.5 flex items-center justify-between gap-3"
            style={{
              background: 'var(--cf-gold-tint)',
              border: '1px solid var(--cf-gold-border)',
              textDecoration: 'none',
            }}
          >
            <div className="min-w-0">
              <p className="text-[13.5px] font-bold" style={{ color: 'var(--cf-ink)' }}>
                ¿Aún tienes clientes en cuaderno o Excel?
              </p>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--cf-ink-2)' }}>
                Pásalos en 2 minutos con fotos o archivo sin digitar uno por uno.
              </p>
            </div>
            <span className="text-[13px] font-extrabold shrink-0" style={{ color: 'var(--cf-gold-dark)' }}>
              Pasar →
            </span>
          </Link>
        )}

        {bandaSuscripcion}
      </div>

      {/* ── HOJA REAL DE COBRO EN 1 TOQUE (misma pieza verificada de /cobros-hoy) ── */}
      <Modal open={!!modalPago} onClose={() => setModalPago(null)} title="Cobrar">
        {modalPago && (
          <AtajosCobro
            nombre={modalPago.nombre}
            iniciales={inicialesDe(modalPago.nombre)}
            ocupado={!!pagando}
            prestamos={(modalPago.prestamosActivos ?? []).map((pr) => ({
              id: pr.id,
              esClavo: !!pr.esClavo,
              cuota: pr.cuotaDiaria,
              saldoPendiente: pr.saldoPendiente,
              diasMora: pr.diasMora,
              frecuencia: tituloFrecuencia(pr.frecuencia),
              pagadoHoy: pr.pagadoHoy,
              alDia: pr.montoParaPonerseAlDia,
              totalAPagar: pr.totalAPagar,
              totalPagado: pr.totalPagado,
              montoPagadoHoy: pr.montoPagadoHoy,
              avisos: [
                pr.esBalloon ? 'Es la última cuota: trae el capital completo más el interés del período.' : null,
                pr.cuotaExtraHoy && Number(pr.montoCuotaExtra) > 0 ? `Hoy lleva una cuota extra de ${fmt(pr.montoCuotaExtra)} a capital, ya incluida en la cuota.` : null,
                pr.cuotaNumero && ['lineal', 'lineal_dinamico', 'solo_interes', 'saldo'].includes(pr.modoInteres) ? `Cuota número ${pr.cuotaNumero}` : null,
              ].filter(Boolean),
            }))}
            selectorMetodo={
              <MetodoPagoSelector
                metodosPago={metodosPago}
                compact
                onSelect={({ metodoPago: mp, metodoPagoId: mpId }) => setMetodoRapido({ metodoPago: mp, metodoPagoId: mpId })}
              />
            }
            onCobrarCuota={(pr) => ejecutarPago(metodoRapido.metodoPago, {
              metodoPagoId: metodoRapido.metodoPagoId,
              destino: {
                id: modalPago.id,
                nombre: modalPago.nombre,
                cuota: pr.cuota,
                cuotaOriginal: pr.cuota,
                prestamoActivo: pr.id,
              },
            })}
            onOtroMonto={(pr, cuanto) => ejecutarPago(metodoRapido.metodoPago, {
              metodoPagoId: metodoRapido.metodoPagoId,
              destino: {
                id: modalPago.id,
                nombre: modalPago.nombre,
                cuota: cuanto,
                cuotaOriginal: pr.cuota,
                prestamoActivo: pr.id,
              },
            })}
            onNoPago={(pr, motivo) => registrarNoPago(pr.id, motivo)}
          />
        )}
      </Modal>

      {/* Confirmación de monto raro y duplicado (mismas defensas que /cobros-hoy) */}
      <PreguntaMontoRaro
        pregunta={montoRaro}
        formatMoney={fmt}
        onResponder={(monto, respuesta) => {
          const m = montoRaro
          setMontoRaro(null)
          m?.reintentar(monto, respuesta)
        }}
        onCambiar={() => {
          const m = montoRaro
          setMontoRaro(null)
          m?.cambiar()
        }}
      />

      <Modal open={!!confirmDuplicado} onClose={() => setConfirmDuplicado(null)} title="Pago duplicado">
        {confirmDuplicado && (
          <div className="space-y-4">
            <p className="text-sm" style={{ color: 'var(--cf-ink-2)' }}>
              <strong style={{ color: 'var(--cf-ink)' }}>{confirmDuplicado.nombre}</strong> ya recibió un pago por{' '}
              <strong className="cf-num" style={{ color: 'var(--cf-gold-dark)' }}>{fmt(confirmDuplicado.montoCustom ?? confirmDuplicado.cuota)}</strong> hace menos de 1 minuto.
            </p>
            <p className="text-sm" style={{ color: 'var(--cf-ink-3)' }}>¿Registrar este pago de todos modos?</p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  const d = confirmDuplicado
                  setConfirmDuplicado(null)
                  ejecutarPago(d.metodoPago, {
                    confirmarDuplicado: true,
                    metodoPagoId: d.metodoPagoId,
                    montoCustom: d.montoCustom,
                    destino: {
                      id: d.clienteId,
                      nombre: d.nombre,
                      cuota: d.cuota,
                      cuotaOriginal: d.cuotaOriginal,
                      prestamoActivo: d.prestamoActivo,
                    },
                  })
                }}
                className="flex-1 py-2.5 rounded-[12px] text-sm font-bold border-0 cursor-pointer"
                style={{ background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)' }}
              >
                Sí, registrar igual
              </button>
              <button
                type="button"
                onClick={() => setConfirmDuplicado(null)}
                className="flex-1 py-2.5 rounded-[12px] text-sm font-semibold cursor-pointer"
                style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink)', border: '1px solid var(--cf-border)' }}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Hoja real de WhatsApp con plantillas y saldo de la organización */}
      <HojaWhatsApp
        open={!!waCliente}
        onClose={() => setWaCliente(null)}
        cliente={waCliente}
        prestamo={(waCliente?.prestamosActivos ?? [])
          .slice()
          .sort((a, b) => (b.saldoPendiente ?? 0) - (a.saldoPendiente ?? 0))[0] ?? null}
        orgNombre={orgNombre}
        ocultarSaldo={ocultarSaldoWA}
        organizationId={organizationId}
      />

      {/* Toast verde tras cobrar en 1 toque: recibo / WhatsApp / deshacer */}
      {pagoConfirmado && (
        <div className="fixed bottom-24 left-3 right-3 sm:left-auto sm:right-4 sm:bottom-6 sm:w-[370px] z-50">
          <div
            className="flex flex-col gap-2.5 p-3.5 rounded-[16px]"
            style={{
              background: 'var(--cf-card)',
              border: '1.5px solid var(--cf-green)',
              boxShadow: '0 12px 32px rgba(20,20,28,0.25)',
            }}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-[12px] font-bold cf-num" style={{ color: 'var(--cf-green-dark)' }}>
                  {pagoConfirmado.offline ? 'Pago guardado sin señal' : 'Pago registrado'} · {fmt(pagoConfirmado.monto)}
                </p>
                <p className="text-[14.5px] font-bold break-words" style={{ color: 'var(--cf-ink)' }}>
                  {pagoConfirmado.clienteNombre}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPagoConfirmado(null)}
                aria-label="Cerrar"
                className="w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0 border-0 bg-transparent cursor-pointer"
                style={{ color: 'var(--cf-ink-3)' }}
              >
                ×
              </button>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href={`/prestamos/${pagoConfirmado.prestamoId}`}
                onClick={() => setPagoConfirmado(null)}
                className="flex-1 text-center py-2 rounded-[10px] text-[12.5px] font-bold"
                style={{ background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)', textDecoration: 'none' }}
              >
                Ver recibo
              </Link>
              {pagoConfirmado.pagoId && (
                <button
                  type="button"
                  disabled={deshaciendo}
                  onClick={deshacerUltimoPago}
                  className="px-3.5 py-2 rounded-[10px] text-[12.5px] font-semibold cursor-pointer"
                  style={{ background: 'var(--cf-fill)', color: 'var(--cf-red-dark)', border: '1px solid var(--cf-border)' }}
                >
                  {deshaciendo ? '…' : 'Deshacer'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
