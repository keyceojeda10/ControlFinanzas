'use client'
// app/(dashboard)/caja/page.jsx - Caja del día

import { CabeceraSeccion, Buscador } from '@/components/armazon/CabeceraInicio'
import { PastillaProfe } from '@/components/tutoriales/PiezasProfe'
import { iniciales } from '@/lib/armazon'
import { conPantalla } from '@/components/cf/Procesando'
import { lineasDeLaBanda } from '@/lib/dinero/conciliacion'
import DeDondeSale from '@/components/dinero/DeDondeSale'
import { formatMoney } from '@/lib/i18n'
import { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth }             from '@/hooks/useAuth'
import { useOffline }          from '@/components/providers/OfflineProvider'
import { guardarEnCache, leerDeCache } from '@/lib/offline'
import { Card }                from '@/components/ui/Card'
import { Button }              from '@/components/ui/Button'
import { Badge }              from '@/components/ui/Badge'
import { Modal }               from '@/components/ui/Modal'
import MoneyInput              from '@/components/ui/MoneyInput'
import { SkeletonCard }        from '@/components/ui/Skeleton'
import EmptyState              from '@/components/ui/EmptyState'
import ReportarGasto          from '@/components/gastos/ReportarGasto'
import ListaGastos            from '@/components/gastos/ListaGastos'
import ListadoPagos           from '@/components/pagos/ListadoPagos'
import CajaCobradorDetalle    from '@/components/caja/CajaCobradorDetalle'
import FiltroPeriodo          from '@/components/caja/FiltroPeriodo'
import DesgloseMetodoPago     from '@/components/caja/DesgloseMetodoPago'
import DesglosePorCuenta      from '@/components/caja/DesglosePorCuenta'
import CuadreDia              from '@/components/caja/CuadreDia'
import { enLaManoDelDia }     from '@/lib/dinero/en-la-mano'
import { entraAlFajo }        from '@/lib/dinero/cuentas'
import ReporteDia             from '@/components/reportes/ReporteDia'
import { nivelReportes }      from '@/lib/planes'
import { CajaDia, PestanasCaja } from '@/components/pantallas/Caja'
import CajaEscritorio from '@/components/pantallas/CajaEscritorio'
import CajaPorRuta from '@/components/caja/CajaPorRuta'
import { agruparCajaPorRuta, totalesCajaPorRuta } from '@/lib/adaptadores/caja-por-ruta'
import { RegistrarAcciones } from '@/components/acciones/AccionesProvider'
import QueNecesitas from '@/components/acciones/QueNecesitas'
import DeslizarParaConfirmar from '@/components/cf/DeslizarParaConfirmar'
import CajaEntregada from '@/components/cf/CajaEntregada'
import { useTactil } from '@/lib/tactil'
import { AvisoPrimeraVez } from '@/components/tutoriales/PiezasProfe'
import { useModoSencillo } from '@/components/providers/ModoSencilloProvider'
import RitualCierreDia from '@/components/caja/RitualCierreDia'
import { usePestanaProfe } from '@/components/tutoriales/ProfeProvider'
import { diferenciaDelCierre } from '@/lib/adaptadores/ruta'

const DAY_MS = 24 * 60 * 60 * 1000
const FECHA_REGEX = /^\d{4}-\d{2}-\d{2}$/

const fmtFecha = (d) => {
  if (!d) return '—'
  const fecha = typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
    ? new Date(d + 'T12:00:00-05:00')
    : new Date(d)
  return fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Bogota' })
}

const fmtHora = (d) => {
  if (!d) return '—'
  return new Date(d).toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'America/Bogota',
  })
}

const getMetodoPagoLabel = (pago) => {
  if (pago?.metodoPago === 'transferencia') {
    return pago?.plataforma ? `Transferencia (${pago.plataforma})` : 'Transferencia'
  }
  if (pago?.metodoPago === 'efectivo') return 'Efectivo'
  return 'Método no definido'
}

const getColombiaDateStr = () => {
  const d = new Date(Date.now() - 5 * 60 * 60 * 1000)
  return d.toISOString().slice(0, 10)
}

const diasDesdeFechaColombia = (fechaBase, fechaObjetivo) => {
  const base = new Date(fechaBase + 'T00:00:00-05:00')
  const objetivo = new Date(fechaObjetivo + 'T00:00:00-05:00')
  return Math.round((base - objetivo) / DAY_MS)
}

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

export default function CajaPage() {
  const searchParams = useSearchParams()
  const fechaParam = searchParams.get('fecha')
  const tabParam = searchParams.get('tab')
  const { esCobrador, esOwner, session, plan, puedeReportarGastos, puedeVerSaldoCaja, puedeVerCapital, puedeVerCapitalRuta, puedeReabrirCajaSinAprobacion, loading: authLoading } = useAuth()
  const { esSencillo } = useModoSencillo()
  const ownerId = session?.user?.id ?? null

  const { lastSyncedAt } = useOffline()

  const [cajaData, setCajaData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [totalRecogido, setTotalRecogido] = useState('')
  const [guardando, setGuardando] = useState(false)
  // El cierre recién entregado, con la foto de sus cifras: con él se pinta
  // «Día cerrado» (aprobado el 19 sep) encima de la caja.
  const [cajaEntregada, setCajaEntregada] = useState(null)
  const tactil = useTactil()
  const [errorCaja, setErrorCaja] = useState('')
  const [exito, setExito] = useState(false)
  /* «Lo que prestaste» se puede abrir. Ver el comentario largo junto al
     renglón: el dueño tuvo que escribir a soporte porque la cifra no se podía
     comprobar. */
  const [verPrestados, setVerPrestados] = useState(false)
  const [showGasto, setShowGasto] = useState(false)
  const [showAjusteCaja, setShowAjusteCaja] = useState(false)
/* ══ QUÉ PASÓ CON ESA PLATA ══════════════════════════════════════════════════
 *
 * Aquí solo había «Ingreso / Egreso», y las dos cosas se guardaban como
 * `ajuste` — una corrección de caja. No había forma de decir «saqué plata del
 * negocio».
 *
 * Lo destapó Oswaldo Castilla el 16 ago 2026: sacó $282.000 para comprarle una
 * cicla a su mamá, no encontró dónde decirlo, lo registró como GASTO, y se pasó
 * la mañana peleándose con el descuadre que eso le provocó. Su mensaje fue
 * literal: «dame un retiro mi amigo».
 *
 * El servidor ya distinguía los tres tipos —`inyeccion`, `retiro`, `ajuste`—,
 * la conciliación ya resta los retiros y la banda ya tiene su renglón «Plata
 * que sacaste». Lo único que faltaba era preguntarlo.
 *
 * ⚠ SIN OPCIÓN POR DEFECTO, A PROPÓSITO. Antes salía «Ingreso» marcado y todo
 *   caía en `ajuste`. Si ahora una de estas viniera marcada, a quien no mire el
 *   selector le cambiaríamos el TIPO de sus movimientos sin que se entere. Que
 *   lo diga él: es un gesto deliberado y son cuatro palabras.
 */
const MOVIMIENTOS_MANUALES = [
  { id: 'inyeccion', rotulo: 'Metí plata',    pista: 'entra al negocio',   movimiento: 'inyeccion', direccion: 'ingreso', entra: true },
  { id: 'retiro',    rotulo: 'Saqué plata',   pista: 'sale del negocio',   movimiento: 'retiro',    direccion: 'egreso',  entra: false },
  { id: 'sobra',     rotulo: 'Sobra en caja', pista: 'corregir la cuenta', movimiento: 'ajuste',    direccion: 'ingreso', entra: true },
  { id: 'falta',     rotulo: 'Falta en caja', pista: 'corregir la cuenta', movimiento: 'ajuste',    direccion: 'egreso',  entra: false },
]
  const [ajusteTipo, setAjusteTipo] = useState(null)
  const [ajusteMonto, setAjusteMonto] = useState('')
  const [ajusteDescripcion, setAjusteDescripcion] = useState('')
  const [guardandoAjuste, setGuardandoAjuste] = useState(false)
  const [errorAjuste, setErrorAjuste] = useState('')
  const [cobradorExpandido, setCobradorExpandido] = useState({})

  // ⚠ ARRIBA DEL TODO, CON LOS DEMAS HOOKS.
  //
  // Los puse mas abajo, junto al codigo que los usa, que se lee mucho mejor. Y
  // resulta que en la linea 470 hay un `if (loading) return`: en el primer
  // render se saltaban y en el segundo se ejecutaban. React lo rechaza con el
  // error #310 y la pantalla entera se cae. Compilaba perfecto y ninguna
  // prueba lo vio; salio al ABRIR la caja.
  //
  // Que cifra se esta explicando ahora mismo. `null` = la hoja cerrada.
  const router = useRouter()
  const [cifraExplicada, setCifraExplicada] = useState(null)
  const [exitoAjuste, setExitoAjuste] = useState(false)
  const [gastosPendientes, setGastosPendientes] = useState(0)
  // `?tab=cuadre&cobrador=…` llega desde «Registrar cierre» de una ruta (#1).
  const [cajaTab, setCajaTab] = useState(tabParam === 'gastos' ? 'gastos' : tabParam === 'cuadre' ? 'cuadre' : 'cobros')
  useEffect(() => {
    if (esSencillo && (cajaTab === 'porruta' || cajaTab === 'cuadre')) {
      setCajaTab('cobros')
    }
  }, [esSencillo, cajaTab])
  // La pastilla del profe abre el video de la pestaña («Por ruta», «Cuadre»); en
  // las demás, el de la caja (TUTORIALES-CATALOGO: D1 con `pestana`).
  usePestanaProfe({ porruta: 'Por ruta', cuadre: 'Cuadre' }[cajaTab] ?? null)
  const [fechaSeleccionada, setFechaSeleccionada] = useState(
    typeof fechaParam === 'string' && FECHA_REGEX.test(fechaParam)
      ? fechaParam
      : getColombiaDateStr()
  )
  const [modoAjusteCierre, setModoAjusteCierre] = useState(false)
  const [reabriendoCierre, setReabriendoCierre] = useState(false)
  const [procesandoSolicitud, setProcesandoSolicitud] = useState(null)
  const [isOffline, setIsOffline] = useState(false)
  useEffect(() => {
    const goOnline = () => { setIsOffline(false) }
    window.addEventListener('online', goOnline)
    return () => window.removeEventListener('online', goOnline)
  }, [])
  const [filtroCobrador, setFiltroCobrador] = useState('')
  // Filtro de periodo de la caja: { modo:'hoy'|'7d'|'30d'|'mes'|'rango', fecha, desde, hasta }
  const [periodo, setPeriodo] = useState({ modo: 'hoy', fecha: null, desde: null, hasta: null })
  // Datos del rango histórico acumulado (cuando modo != 'hoy')
  const [rangoData, setRangoData] = useState(null)
  // Pestaña "Caja por ruta": cobrador seleccionado + su detalle (caja completa)
  const [cajaRutaCobradorId, setCajaRutaCobradorId] = useState('')
  const [cajaRutaData, setCajaRutaData] = useState(null)
  const [cajaRutaLoading, setCajaRutaLoading] = useState(false)
  const [cajaRutaError, setCajaRutaError] = useState('')
  // Historial de cierres del owner (carga perezosa al expandir)
  const [historialAbierto, setHistorialAbierto] = useState(false)
  const [historial, setHistorial] = useState(null)
  const [historialCargando, setHistorialCargando] = useState(false)
  const hasLoadedOnceRef = useRef(false)
  const [showReporte, setShowReporte] = useState(false)
  const [showUpgradeReporte, setShowUpgradeReporte] = useState(false)
  const [rutasDisponibles, setRutasDisponibles] = useState([])
  const [bannerCajaVisible, setBannerCajaVisible] = useState(() => {
    try { return localStorage.getItem('cf-banner-caja') !== 'hidden' } catch { return true }
  })

  const cerrarBannerCaja = () => {
    setBannerCajaVisible(false)
    try { localStorage.setItem('cf-banner-caja', 'hidden') } catch {}
  }

  const abrirReporte = async () => {
    if (nivelReportes(plan) < 1) {
      setShowUpgradeReporte(true)
      return
    }
    setShowReporte(true)
    if (rutasDisponibles.length === 0) {
      try {
        const res = await fetch('/api/rutas')
        if (res.ok) {
          const rutas = await res.json()
          // `esperadoHoy` y `cobrosHoy` los tira este `map` desde siempre y los
          // necesita la caja por ruta (T08-02) para decir «4 de 5 cobros» y lo
          // que se esperaba. Ya venían en la respuesta; solo se descartaban.
          setRutasDisponibles((rutas || []).map(r => ({
            id: r.id, nombre: r.nombre, cobrador: r.cobrador?.nombre,
            esperadoHoy: r.esperadoHoy, cobrosHoy: r.cobrosHoy, cobradosHoy: r.cobradosHoy,
          })))
        }
      } catch {}
    }
  }

  // Solo al montar: si llega ?fecha= en la URL (deep-link), úsala como fecha inicial.
  // No reaccionar a fechaParam después: el usuario cambia la fecha con el input y NO
  // debemos revertirla a la de la URL (ese era el bug: se devolvía a hoy).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (typeof fechaParam !== 'string' || !FECHA_REGEX.test(fechaParam)) return
    if (fechaParam === fechaSeleccionada) return
    setFechaSeleccionada(fechaParam)
    setExito(false)
    setModoAjusteCierre(false)
  }, [])

  const fetchData = useCallback(async ({ soft = false } = {}) => {
    const shouldUseSoftRefresh = soft && hasLoadedOnceRef.current
    if (!shouldUseSoftRefresh) setLoading(true)
    setError('')
    setIsOffline(false)
    const cacheKey = `caja:${fechaSeleccionada}`

    // Offline: go straight to IndexedDB
    if (!navigator.onLine) {
      try {
        let cached = await leerDeCache(cacheKey)
        if (!cached) cached = await leerDeCache('sync:caja')
        if (cached) { setCajaData(cached); if (!navigator.onLine) setIsOffline(true); setLoading(false); hasLoadedOnceRef.current = true; return }
      } catch {}
    }

    try {
      const res = await fetch(`/api/caja?fecha=${fechaSeleccionada}`)
      const data = await res.json()
      if (data.offline) throw new Error('offline')
      if (data.error) {
        setError(data.error)
      } else {
        setCajaData(data)
        guardarEnCache(cacheKey, data).catch(() => {})
      }
    } catch {
      /* ⚠ CON RED PERO SIN RESPUESTA, SOLO LA CAJA DE ESE DÍA. Caía a `sync:caja`,
         que es siempre la de HOY y sin apertura ni préstamos: la pantalla pintaba
         «Base inicial $0 · Prestado hoy $0» como si fueran datos, y sin el aviso
         de datos guardados porque había red (DETALLES-CAJA-Y-CAPITAL #5). Ahora
         se usa la copia guardada de ese mismo día, avisando; si no hay, se dice
         que no cargó y se ofrece reintentar. `sync:caja` queda para sin red. */
      try {
        const cached = await leerDeCache(cacheKey)
        if (cached) { setCajaData(cached); setIsOffline(true); setLoading(false); hasLoadedOnceRef.current = true; return }
      } catch {}
      setError('No se pudo cargar la caja. Revisa la conexión y vuelve a intentar.')
    } finally {
      setLoading(false)
      hasLoadedOnceRef.current = true
    }
  }, [fechaSeleccionada])

  // ── LAS RUTAS, AL ABRIR «POR RUTA» ─────────────────────────────────────
  //
  // `rutasDisponibles` solo se cargaba dentro de `abrirReporte()`, o sea al
  // abrir el REPORTE — no al entrar en esta pestaña. Sin esa lista, la caja por
  // ruta se queda sin los NOMBRES, y una fila sin nombre no se pinta: la
  // pantalla salía «todavía no hay cobros ni préstamos» aunque hubiera capital.
  //
  // Explica también por qué «Esperado hoy» y el «4 de 5 cobros» aparecían solo
  // a veces: dependían de que antes se hubiera abierto el reporte.
  useEffect(() => {
    if (cajaTab !== 'porruta' || rutasDisponibles.length > 0) return
    let cancelado = false
    ;(async () => {
      try {
        const res = await fetch('/api/rutas')
        if (!res.ok || cancelado) return
        const rutas = await res.json()
        if (cancelado) return
        setRutasDisponibles((rutas || []).map((r) => ({
          id: r.id, nombre: r.nombre, cobrador: r.cobrador?.nombre,
          esperadoHoy: r.esperadoHoy, cobrosHoy: r.cobrosHoy, cobradosHoy: r.cobradosHoy,
        })))
      } catch {}
    })()
    return () => { cancelado = true }
  }, [cajaTab, rutasDisponibles.length])

  // Pestaña "Caja por ruta": carga el detalle del cobrador seleccionado.
  useEffect(() => {
    if (cajaTab !== 'porruta' || !cajaRutaCobradorId) {
      setCajaRutaData(null)
      return
    }
    let cancelado = false
    ;(async () => {
      setCajaRutaLoading(true)
      setCajaRutaError('')
      try {
        const qs = periodo.modo === 'hoy'
          ? `fecha=${periodo.fecha || fechaSeleccionada}`
          : `desde=${periodo.desde}&hasta=${periodo.hasta}`
        const res = await fetch(`/api/caja/cobrador/${cajaRutaCobradorId}?${qs}`)
        if (!res.ok) {
          const j = await res.json().catch(() => ({}))
          throw new Error(j.error || 'No se pudo cargar la caja del cobrador')
        }
        const data = await res.json()
        if (!cancelado) setCajaRutaData(data)
      } catch (e) {
        if (!cancelado) { setCajaRutaError(e.message); setCajaRutaData(null) }
      } finally {
        if (!cancelado) setCajaRutaLoading(false)
      }
    })()
    return () => { cancelado = true }
  }, [cajaTab, cajaRutaCobradorId, fechaSeleccionada, periodo.modo, periodo.fecha, periodo.desde, periodo.hasta])

  useEffect(() => {
    if (!authLoading) fetchData()
  }, [authLoading, fetchData])

  // Refresh silencioso cuando llega nueva sincronización global.
  useEffect(() => {
    if (authLoading || !lastSyncedAt) return
    fetchData({ soft: true })
  }, [authLoading, lastSyncedAt, fetchData])

  const handleFechaChange = (e) => {
    setFechaSeleccionada(e.target.value)
    setExito(false)
    setExitoAjuste(false)
    setModoAjusteCierre(false)
  }

  // Cambio del filtro de periodo (Hoy / 7d / 30d / Personalizado).
  const handlePeriodoChange = (nuevo) => {
    setPeriodo(nuevo)
    if (nuevo.modo === 'hoy' && nuevo.fecha) {
      setFechaSeleccionada(nuevo.fecha)
      setRangoData(null)
    }
  }

  // Carga del histórico acumulado cuando el periodo es un rango (7d/30d/personalizado).
  useEffect(() => {
    if (periodo.modo === 'hoy' || !periodo.desde || !periodo.hasta) { setRangoData(null); return }
    let cancelado = false
    ;(async () => {
      try {
        const qs = new URLSearchParams({ desde: periodo.desde, hasta: periodo.hasta })
        if (!esCobrador && filtroCobrador) qs.set('cobradorId', filtroCobrador)
        const res = await fetch(`/api/caja?${qs.toString()}`)
        const data = await res.json()
        if (!cancelado) setRangoData(data?.rango || null)
      } catch {
        if (!cancelado) setRangoData(null)
      }
    })()
    return () => { cancelado = true }
  }, [periodo.modo, periodo.desde, periodo.hasta, filtroCobrador, esCobrador])

  const registrarAjusteCaja = async (e) => {
    e.preventDefault()
    setErrorAjuste('')

    if (!ajusteTipo) {
      setErrorAjuste('Dinos qué pasó con esa plata')
      return
    }
    const montoNum = Number(ajusteMonto)
    if (!Number.isFinite(montoNum) || montoNum <= 0) {
      setErrorAjuste('Ingresa un monto válido mayor a 0')
      return
    }

    setGuardandoAjuste(true)
    try {
      const res = await fetch('/api/caja/ajustes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          movimiento: ajusteTipo.movimiento,
          direccion: ajusteTipo.direccion,
          monto: montoNum,
          descripcion: ajusteDescripcion,
          fecha: fechaSeleccionada,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setErrorAjuste(data.error || 'No se pudo registrar el ajuste')
        return
      }

      setShowAjusteCaja(false)
      setAjusteMonto('')
      setAjusteDescripcion('')
      setAjusteTipo(null)
      setExitoAjuste(true)
      await fetchData()
    } finally {
      setGuardandoAjuste(false)
    }
  }

  /* ⚠ «CERRAR EL DÍA» DEL DUEÑO NO HACÍA NADA. Las dos vistas llevaban al
     formulario del COBRADOR (`cf-cierre-del-dia`), que en la del dueño no
     existe: tocar y no moverse (DETALLES-CAJA-Y-CAPITAL #1). Va a la tarjeta que
     haya: la del cobrador, «Mi cierre del día» del dueño o, si el dueño no tiene
     cierre propio porque sus cobradores cierran, a «Cuadre». */
  const irACerrarElDia = () => {
    const destino = document.getElementById('cf-cierre-del-dia') || document.getElementById('cf-cierre-owner')
    if (destino) { destino.scrollIntoView({ behavior: 'smooth', block: 'start' }); return }
    setCajaTab('cuadre')
  }

  const registrarCierre = async (e) => {
    e.preventDefault()
    setGuardando(true)
    setErrorCaja('')
    try {
      /* ⚠ VACÍO = LA CIFRA QUE SE VE, no lo cobrado bruto (DETALLES-CAJA #4).
         Con el campo vacío se guardaba `recogida` —todo lo cobrado, Nequi
         incluido— mientras el botón y el deslizador enseñaban lo que tiene en la
         mano. Ahora: el cobrador, `enLaMano`; el dueño, lo suyo en billetes. */
      const totalRecogidoFinal = totalRecogido === ''
        ? (esOwner ? Math.round(efectivoOwnerDia) : recaudadoRegistrado)
        : Number(totalRecogido)

      if (!Number.isFinite(totalRecogidoFinal) || totalRecogidoFinal < 0) {
        setErrorCaja('Ingresa un valor válido para el cierre')
        return
      }

      /* LA FOTO DEL DÍA, ANTES DE GUARDAR. «Día cerrado» compara lo entregado con
         `enLaMano` —la cifra del botón «Usar»— tal como estaba al entregar; el
         `fetchData()` de abajo recarga la caja y ya no sería la misma pantalla.
         Al CORREGIR un cierre no hay pantalla: no es entregar. */
      const foto = modoAjusteCierre ? null : {
        entregado: totalRecogidoFinal, enLaMano, cobrado: cobradoEfectivoHoy, cobros: cantidadPagosDia,
        inflado: Math.round(stats.esperado || 0) > 0 ? Math.min(1, cobradoHoy / Math.round(stats.esperado)) : 0.5,
      }
      // Corregir la cifra de un cierre no es cerrar: dice «Guardando».
      const res = await conPantalla(modoAjusteCierre ? 'guardando' : 'cierre', () => fetch('/api/caja', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          totalRecogido: totalRecogidoFinal,
          fecha: fechaSeleccionada,
        }),
      }))
      const data = await res.json()
      if (!res.ok) { setErrorCaja(data.error ?? 'Error al registrar'); return }
      if (foto) setCajaEntregada(foto)
      setExito(true)
      setModoAjusteCierre(false)
      setTotalRecogido('')
      setHistorial(null) // invalida cache historial para que recargue con el nuevo cierre
      await fetchData()
    } finally {
      setGuardando(false)
    }
  }

  const reabrirCierre = async (cobradorId) => {
    setReabriendoCierre(true)
    setErrorCaja('')
    try {
      const res = await fetch('/api/caja/reabrir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fecha: fechaSeleccionada, ...(cobradorId ? { cobradorId } : {}) }),
      })
      const data = await res.json()
      if (!res.ok) { setErrorCaja(data.error ?? 'Error al reabrir la caja'); return }
      await fetchData()
    } finally {
      setReabriendoCierre(false)
    }
  }

  const aprobarReapertura = async (cierreId) => {
    setProcesandoSolicitud(cierreId)
    setErrorCaja('')
    try {
      const res = await fetch('/api/caja/reabrir/aprobar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cierreId }),
      })
      const data = await res.json()
      if (!res.ok) { setErrorCaja(data.error ?? 'Error al aprobar la reapertura'); return }
      await fetchData()
    } finally {
      setProcesandoSolicitud(null)
    }
  }

  const rechazarReapertura = async (cierreId) => {
    setProcesandoSolicitud(cierreId)
    setErrorCaja('')
    try {
      const res = await fetch('/api/caja/reabrir/rechazar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cierreId }),
      })
      const data = await res.json()
      if (!res.ok) { setErrorCaja(data.error ?? 'Error al rechazar la reapertura'); return }
      await fetchData()
    } finally {
      setProcesandoSolicitud(null)
    }
  }

  const toggleHistorial = async () => {
    const next = !historialAbierto
    setHistorialAbierto(next)
    if (next && historial === null && !historialCargando) {
      setHistorialCargando(true)
      try {
        const res = await fetch('/api/caja/historial-owner?limit=30')
        const data = await res.json()
        if (res.ok) setHistorial(data.cierres || [])
        else setHistorial([])
      } catch {
        setHistorial([])
      } finally {
        setHistorialCargando(false)
      }
    }
  }

  /* ── DESHACER EL CIERRE DE HOY ──
     «No hay ninguna opción de revocar ese cierre de caja, que es muy fácil
     equivocarse» — el dueño, 20 sep 2026. «Reabrir y ajustar» CORRIGE la cifra
     de un cierre que se queda; esto lo quita, como si no se hubiera pulsado.
     A dos toques: el primero lo arma cuatro segundos, el segundo lo hace. */
  const [deshacerArmado, setDeshacerArmado] = useState(false)
  const [deshaciendo, setDeshaciendo] = useState(false)
  useEffect(() => {
    if (!deshacerArmado) return undefined
    const t = setTimeout(() => setDeshacerArmado(false), 4000)
    return () => clearTimeout(t)
  }, [deshacerArmado])
  const deshacerCierreDeHoy = async () => {
    if (!deshacerArmado) { setDeshacerArmado(true); return }
    setDeshaciendo(true); setErrorCaja('')
    try {
      const res = await conPantalla('guardando', () => fetch('/api/caja', { method: 'DELETE' }))
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setErrorCaja(data.error ?? 'No se pudo deshacer el cierre'); return }
      setDeshacerArmado(false); setExito(false); setModoAjusteCierre(false); setTotalRecogido('')
      setHistorial(null)
      await fetchData()
    } finally {
      setDeshaciendo(false)
    }
  }

  const reabrirCierreOwner = () => {
    setModoAjusteCierre(true)
    setExito(false)
  }

  // Owner corrige el cierre de un cobrador (modal aparte)
  const [editCobrador, setEditCobrador] = useState(null) // { id, nombre, totalRecogido }
  const [editMonto, setEditMonto] = useState('')
  const [editError, setEditError] = useState('')
  const [editGuardando, setEditGuardando] = useState(false)

  const abrirEditCierreCobrador = (cobrador, cierre) => {
    setEditCobrador({ id: cobrador.id, nombre: cobrador.nombre })
    setEditMonto(String(Math.round(cierre?.totalRecogido || 0)))
    setEditError('')
  }

  const guardarEditCierreCobrador = async (e) => {
    e.preventDefault()
    if (!editCobrador) return
    const monto = Number(editMonto)
    if (!Number.isFinite(monto) || monto < 0) { setEditError('Ingresa un valor válido'); return }
    setEditGuardando(true)
    setEditError('')
    try {
      const res = await fetch('/api/caja', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          totalRecogido: monto,
          fecha: fechaSeleccionada,
          cobradorId: editCobrador.id,
        }),
      })
      const data = await res.json()
      if (!res.ok) { setEditError(data.error ?? 'Error al corregir'); return }
      setEditCobrador(null)
      setHistorial(null)
      await fetchData()
    } finally {
      setEditGuardando(false)
    }
  }

  /* ── DESHACER EL CIERRE DE UN COBRADOR ──
     Lo mismo que «Deshacer el cierre» del dueño, para la caja de un cobrador: se
     equivocó al entregar, o cerró sin querer. «Corregir cierre» cambia la cifra
     de un cierre que se queda; esto lo quita, y al cobrador se le vuelve a abrir
     la caja de hoy. A dos toques, y solo el día de hoy. */
  const [deshacerCobArmado, setDeshacerCobArmado] = useState(false)
  const [deshaciendoCob, setDeshaciendoCob] = useState(false)
  useEffect(() => {
    if (!deshacerCobArmado) return undefined
    const t = setTimeout(() => setDeshacerCobArmado(false), 4000)
    return () => clearTimeout(t)
  }, [deshacerCobArmado])
  useEffect(() => { if (!editCobrador) setDeshacerCobArmado(false) }, [editCobrador])
  const deshacerCierreCobrador = async () => {
    if (!editCobrador) return
    if (!deshacerCobArmado) { setDeshacerCobArmado(true); return }
    setDeshaciendoCob(true); setEditError('')
    try {
      const res = await conPantalla('guardando', () => fetch(`/api/caja?cobradorId=${encodeURIComponent(editCobrador.id)}`, { method: 'DELETE' }))
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setEditError(data.error ?? 'No se pudo deshacer el cierre'); return }
      setEditCobrador(null)
      setHistorial(null)
      await fetchData()
    } finally {
      setDeshaciendoCob(false)
    }
  }

  /* Mientras carga, o si no cargó, también va la cabecera: el armazón ya no
     pone la vieja en Caja. Sin pestañas ni período: todavía no hay caja. */
  const cabeceraSinCaja = (
    <CabeceraSeccion
      activo="caja"
      titulo="Caja"
      iniciales={iniciales(session?.user?.nombre || session?.user?.name || '')}
      profe={<PastillaProfe />}
      esOwner={esOwner}
      buscador={<Buscador />}
    />
  )

  if (loading) return (
    <div className="max-w-2xl mx-auto space-y-4">
      {cabeceraSinCaja}
      <SkeletonCard /><SkeletonCard />
    </div>
  )

  /* Sin datos de la caja NO se pinta la caja: debajo del aviso salían ceros
     —«Base inicial $0», «Prestado hoy $0»— que se leen como cifras de verdad
     (DETALLES-CAJA-Y-CAPITAL #5). Se dice que no cargó y se ofrece reintentar. */
  if (!cajaData && error) return (
    <div className="max-w-2xl mx-auto space-y-3">
      {cabeceraSinCaja}
      <div role="alert" className="bg-[var(--cf-red-pill-bg)] border border-[color-mix(in_srgb,var(--cf-red-dark)_30%,transparent)] text-[var(--cf-red-dark)] text-sm rounded-[12px] px-4 py-3">
        {error}
      </div>
      <Button onClick={() => fetchData()}>Reintentar</Button>
    </div>
  )

  const stats = cajaData?.stats?.dia || {}
  const cajaGeneral = cajaData?.stats?.cajaGeneral || {}
  const capitalOrganizacion = cajaData?.stats?.capitalOrganizacion || null
  const capitalRutas = cajaData?.stats?.capitalRutas || null
  const cierres = cajaData?.cierres || []
  const cobradores = cajaData?.cobradores || []
  const disponibleOperativo = stats.disponibleOperativo ?? ((stats.recogida || 0) - (stats.gastos || 0))
  const desembolsadoDia = stats.desembolsadoDia || 0
  const saldoRealCaja = stats.saldoRealCajaConAjustes ?? stats.saldoRealCaja ?? (disponibleOperativo - desembolsadoDia)
  const cobradoHoy = Math.round(stats.cobradoHoy ?? stats.recogida ?? 0)
  const prestadoHoy = Math.round(stats.prestadoHoy ?? desembolsadoDia)

  /* ══ EL FAJO NO CONTIENE NEQUI ═══════════════════════════════════════════
   *
   * Reportado por PRESTA MIL el 20 ago 2026 sobre la RUTA #9. Su cobrador
   * había cobrado $119.000, de los cuales $79.000 entraron por transferencia y
   * solo $40.000 en billetes. Esta pantalla le decía «Te queda en la mano
   * $119.000» y le ofrecía entregar $119.000 — $79.000 que nunca tuvo en el
   * bolsillo.
   *
   * ⚠ Y NO ES QUE FALTARA EL DATO: `recogidaEfectivo` y `recogidaDigital`
   *   existen desde que se arregló la tarjeta que ve el ADMINISTRADOR, con este
   *   comentario en `caja/route.js`: «una caja física no contiene Nequi […] el
   *   fajo de la noche no puede cuadrar nunca». Se arregló una vista y no la
   *   otra, y por eso las dos se contradecían: el administrador decía $66.000 y
   *   el cobrador $119.000 el mismo día.
   *
   * Lo prestado también se separa: un desembolso por Nequi tampoco sale del
   * fajo. */
  const cobradoEfectivoHoy = Math.round(stats.recogidaEfectivo ?? cobradoHoy)
  const cobradoDigitalHoy = Math.round(stats.recogidaDigital ?? 0)
  const prestadoEfectivoHoy = Math.round(stats.efectivoPrestadoDia ?? prestadoHoy)
  // Dos cifras que NO son lo mismo y en renovaciones se separan:
  //   valorPrestadoDia    = el valor de las cartulinas que hizo hoy
  //   efectivoEntregadoDia = la plata que de verdad salio de la caja
  // Si renueva una de $100 a quien debia $50, presto $100 pero solo entrego $50.
  const valorPrestadoDia = Math.round(stats.valorPrestadoDia ?? 0)
  const efectivoEntregadoDia = Math.round(stats.efectivoEntregadoDia ?? 0)
  const cantidadPrestamosDia = stats.cantidadPrestamosDia ?? 0
  // Las filas que componen «lo que prestaste». Suman EXACTAMENTE `prestadoHoy`:
  // salen de la misma función que la cifra (lib/dinero/desembolsado.js).
  const desembolsosDia = stats.desembolsosDia ?? []
  const gastosHoy = Math.round(stats.gastos || 0)
  /* ⚠ VA DESPUÉS DE `gastosHoy`, NO ANTES. Lo escribí arriba junto a las otras
     tres y `const` no se puede leer antes de su línea: la caja entera se caía
     con «Cannot access before initialization». Es la tercera vez que este mismo
     archivo me lo hace. */
  /* ── ⚠ Y LO QUE EL DUEÑO LE METIÓ O LE SACÓ HOY ───────────────────────────
     Comparadas las dos cajas de PRESTA MIL con los datos del 20 ago, tres de
     los diez cobradores no cuadraban con el administrador, y las tres
     diferencias eran esto al peso: un retiro de $373.000 y dos inyecciones de
     $101.000 y $109.000.

     El administrador ya lo contaba; esta pantalla no. Si al cobrador le meten
     $109.000 a media mañana, tiene $109.000 más que entregar y aquí no salía. */
  const movidoPorElDueno = Math.round(stats.movidoPorElDuenoEfectivo ?? 0)
  // La MISMA cuenta que guarda el cierre y coteja el cuadre (lib/dinero/en-la-mano.js):
  // cobradoEfectivoHoy − prestadoEfectivoHoy − gastosHoy + movidoPorElDueno.
  const enLaMano = enLaManoDelDia(stats)
  const baseInicialDia = Math.round(stats.baseInicialDia || 0)
  const disponibleHoy = Math.round(stats.disponibleHoy ?? saldoRealCaja)
  const diferenciaRecaudo = cobradoHoy - Math.round(stats.esperado || 0)
  // ── LO QUE DE VERDAD SE CORRIGIO, Y LO QUE NO CUADRA ──
  //
  // `ajustesOperativosDia` era el TAPON: se calculaba como exactamente lo que
  // faltaba para que la banda cerrara, asi que cerraba siempre. Ahora la linea
  // son las correcciones REALES del libro —las que alguien asento, con motivo—
  // y el descuadre se dice aparte en vez de esconderse dentro.
  // Que cifra se esta explicando ahora mismo. `null` = la hoja cerrada.
  const conc = stats.conciliacion || null
  const ajustesDelDia = conc
    ? Math.round(conc.libro.ajustes || 0)
    : Math.round(stats.ajustesManualDia ?? 0)

  // ── LAS LINEAS SALEN DEL MODULO, NO DE LA PAGINA ──
  //
  // La primera version las pintaba aqui a mano y el resultado NO sumaba el
  // saldo: «Prestado hoy» seguia leyendo `montoPrestado` crudo ($7.800.000)
  // mientras la conciliacion usaba el efectivo que de verdad salio
  // ($7.079.000). En pantalla faltaban $693.800 y el aviso solo confesaba
  // $200. Eso es la banda vieja con otra cara.
  //
  // `lineasDeLaBanda` las compone desde el MISMO libro que calcula el
  // descuadre: o suman, o la propia funcion dice que no.
  const banda = conc ? lineasDeLaBanda(conc) : null

  const descuadre = (() => {
    if (!conc) return null
    const d = conc.diferencias || {}
    const partes = []
    if (d.recaudo) partes.push(`${formatMoney(Math.abs(d.recaudo))} ${d.recaudo > 0 ? 'asentados de más' : 'cobrados que el libro no asentó'}`)
    if (d.gastos) partes.push(`${formatMoney(Math.abs(d.gastos))} de gastos que no cuadran`)
    if (d.desembolsos) partes.push(`${formatMoney(Math.abs(d.desembolsos))} de préstamos que no cuadran`)
    if (d.sinExplicar) partes.push(`${formatMoney(Math.abs(d.sinExplicar))} sin explicación`)
    // Y si las lineas no llegan al saldo se dice tambien: es lo que el usuario
    // ve con sus propios ojos al sumarlas.
    if (banda && !banda.cuadra) {
      partes.push(`las líneas suman ${formatMoney(banda.suma)} y el saldo dice ${formatMoney(banda.saldo)}`)
    }
    if (!partes.length) return null
    return { texto: `Hoy la cuenta no cierra: ${partes.join(' · ')}.`, diferencias: d }
  })()
  const segurosDia = stats.segurosCobradosDia || { monto: 0, cantidad: 0 }
  /* Del seguro de hoy, lo que se descontó de lo entregado (el negocio lo
     descuenta, lib/dinero/seguro.js) lo dice el LIBRO, por la marca de cada
     desembolso: así un día con préstamos de antes y de después de cambiar el
     ajuste sale bien. Ya va restado de «Lo que prestaste»; lo demás va aparte. */
  const seguroDescontadoHoy = Math.max(0, Math.round(conc?.libro?.segurosDescontados || 0))
  const seguroAparteHoy = Math.max(0, Math.round(segurosDia.monto - seguroDescontadoHoy))
  const saldoGeneralActual = cajaGeneral.saldoActual ?? 0
  const tasaRecaudo = stats.tasaRecaudo || 0
  const colorRecaudo = tasaRecaudo >= 80 ? 'var(--cf-green-dark)' : tasaRecaudo >= 50 ? 'var(--cf-gold)' : 'var(--cf-red-dark)'
  /* El campo que rellena es «dinero en caja que vas a entregar», y el aviso de
     encima dice «solo reportas cuánto dinero FÍSICO tienes». Ofrecer el total
     con transferencias contradecía su propio rótulo dos renglones más arriba. */
  const recaudadoRegistrado = enLaMano
  const pagosDelDia = cajaData?.pagosDia || []
  /* Lo que el dueño cobró en BILLETES hoy: lo que cabe en «efectivo en caja» de
     su cierre. Las transferencias no están en la caja (DETALLES-CAJA #4). */
  const efectivoOwnerDia = pagosDelDia
    .filter(p => p.cobradorId === ownerId && entraAlFajo(p.metodoPago, p.metodoPagoId ?? null, new Set()))
    .reduce((acc, p) => acc + (p.montoPagado || 0), 0)
  const resumenPagosDia = cajaData?.resumenPagosDia || {}
  const cantidadPagosDia = resumenPagosDia.cantidad ?? pagosDelDia.length
  const totalPagosDia = Math.round(resumenPagosDia.total ?? pagosDelDia.reduce((acc, pago) => acc + Number(pago.montoPagado || 0), 0))

  // ── Lo que necesita el extracto de T06-01 ──
  //
  // `fechaLarga`: «martes 28 de julio». Se formatea en el CLIENTE porque depende
  // de su zona; hecha en el servidor saldria el dia de UTC, y en Bogota eso se
  // equivoca en las cinco primeras horas de cada dia.
  //
  // Esta caja es la de UN DIA, y los chips de arriba lo cambian: sin la fecha
  // escrita, mirando «Ayer» no hay forma de saber que dia se esta cuadrando.
  const fechaLarga = new Date().toLocaleDateString('es-CO', {
    weekday: 'long', day: 'numeric', month: 'long',
  })

  // Los movimientos con el formato que pide la lamina: «Cobro · Steven Olmos» y
  // debajo «14:12 · Pepito · Ruta 2». La HORA y el QUIEN son el punto — el pie
  // de la lamina dice que hoy estan «escondidos tras un desplegable de
  // cobradores», y sin quien ni cuando un movimiento solo se puede creer, no
  // reclamar.
  // ── CUÁNTOS CABEN ────────────────────────────────────────────────────────
  // En el teléfono son TRES: la tarjeta ya lleva el saldo y su desglose, y una
  // lista larga empuja el «Cerrar el día» fuera de la pantalla.
  //
  // En 1440 la tabla es media pantalla y tres filas dejan un hueco enorme — el
  // pie de T06-05 dice justo eso: «la caja actual gasta todo el ancho en un $0 y
  // deja los movimientos en un desplegable». Se cortan en 25 y el pie declara
  // cuántos faltan, que es la regla del proyecto: todo truncado se dice.
  //
  // El corte se hace en `movimientosTodos` y cada vista toma lo suyo, así que
  // las dos leen exactamente los mismos datos.
  const movimientosTodos = pagosDelDia.slice(0, 25).map((p) => {
    const hora = p.fechaPago
      ? new Date(p.fechaPago).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
      : null
    const quien = p.cobradorNombre || p.registradoPor || null
    const donde = p.rutaNombre || null
    const cliente = p.clienteNombre || p.cliente?.nombre || 'Cliente'
    return {
      concepto: `Cobro · ${cliente}`,
      detalle: [hora, quien, donde].filter(Boolean).join(' · '),
      // ── LAS PIEZAS SUELTAS, PARA LA TABLA DE 1440 (T06-05) ──
      // La lámina pide los movimientos como tabla con hora · concepto · cliente
      // · cobrador. `detalle` las junta en una sola línea, que es lo correcto en
      // el teléfono y lo que impide hacer columnas sentado. Van las dos formas:
      // el móvil sigue leyendo `detalle` y el escritorio arma sus columnas.
      hora, cliente, cobrador: quien, ruta: donde,
      tipo: 'Cobro',
      monto: formatMoney(Math.round(Number(p.montoPagado || 0))),
      entra: true,
    }
  })
  // Lo que ve el teléfono: las tres primeras.
  const movimientosDelDia = movimientosTodos.slice(0, 3)

  // La caja agrupada por RUTA (T08-02). Se calcula de los MISMOS `pagosDia` que
  // alimentan el resto de la pestaña: una segunda fuente para la misma pregunta
  // es la forma de que un día no cuadren entre ellas.
  // `prestadoPorRuta` lo manda `/api/caja` contado préstamo a préstamo (es lo
  // ENTREGADO en mano, no el valor de la cartulina: en una renovación el monto
  // nuevo absorbe el saldo viejo, que nunca salió de la caja). El cuarto
  // argumento va detrás de `pais`, que esta pantalla no pasa.
  const filasPorRuta = agruparCajaPorRuta(
    pagosDelDia, rutasDisponibles, undefined, cajaData?.prestadoPorRuta || [],
    cajaData?.capitalPorRuta || null, cajaData?.gastosPorRuta || null,
    { esHoy: fechaSeleccionada === getColombiaDateStr() },
  )
  const totalesPorRuta = totalesCajaPorRuta(
    filasPorRuta, undefined, cajaData?.capitalPorRuta || null, cajaData?.gastosPorRuta || null,
  )
  const hoyColombia = getColombiaDateStr()
  const diasAtrasSeleccion = diasDesdeFechaColombia(hoyColombia, fechaSeleccionada)
  const esAyer = diasAtrasSeleccion === 1
  const fechaEditableCobrador = diasAtrasSeleccion === 0 || diasAtrasSeleccion === 1
  const fechaFueraRango = diasAtrasSeleccion < 0 || diasAtrasSeleccion > 1
  const puedeReportarGastoCobrador = fechaEditableCobrador && puedeReportarGastos

  const pagosDelDiaFiltrados = filtroCobrador
    ? pagosDelDia.filter((p) => (p.cobrador?.id ?? p.cobradorId) === filtroCobrador)
    : pagosDelDia
  const totalPagosFiltrados = filtroCobrador
    ? Math.round(pagosDelDiaFiltrados.reduce((acc, p) => acc + Number(p.montoPagado || 0), 0))
    : totalPagosDia
  const cantidadPagosFiltrados = filtroCobrador ? pagosDelDiaFiltrados.length : cantidadPagosDia

  const cobradoresParaFiltro = cajaData?.cobradores || []
  /* ── EL BOTÓN SE QUEDA; LO QUE CAMBIA ES A DÓNDE LLEVA ───────────────────
   *
   * «Hay reportes por todos lados. Hay reportes en caja, hay reportes en
   *  reportes, hay reportes en cómo va el negocio. Si la gente va a buscar un
   *  reporte específico, de pronto ni siquiera está en el apartado de
   *  reportes.»
   *
   * Esto bajaba un CSV por su cuenta, en paralelo al informe «El día» que hace
   * lo mismo desde la pantalla de informes. Dos formas de bajar lo mismo son,
   * tarde o temprano, dos cifras distintas.
   *
   * No se quita —la gente ya lo busca aquí—: abre el informe con ESTE día
   * puesto, donde además puede elegir PDF o Excel y ver antes lo que se lleva.
   * `atajoDesde: '/caja'` en el catálogo ya lo decía; faltaba el cable. */
  const verInformeDelDia = () => {
    const qs = new URLSearchParams({ periodo: 'hoy', fecha: fechaSeleccionada })
    if (filtroCobrador) qs.set('cobrador', filtroCobrador)
    router.push(`/reportes/dia?${qs.toString()}`)
  }

  const pagosDiaCard = (
    <Card>
      <div className="flex items-center justify-between mb-3 gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[var(--cf-ink-3)] uppercase tracking-wide">Pagos del día</p>
          <p className="text-[11px] text-[var(--cf-ink-3)]">{cantidadPagosFiltrados} registro{cantidadPagosFiltrados === 1 ? '' : 's'}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <p className="text-sm font-bold font-mono-display text-[var(--cf-green-dark)]">{formatMoney(totalPagosFiltrados)}</p>
          {!esCobrador && pagosDelDia.length > 0 && (
            <button
              type="button"
              onClick={verInformeDelDia}
              title="Ver el informe del día"
              aria-label="Ver el informe del día"
              className="w-8 h-8 flex items-center justify-center rounded-[8px] text-[var(--cf-ink-3)] hover:text-[var(--cf-ink)] hover:bg-[var(--cf-fill)] transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {!esCobrador && cobradoresParaFiltro.length > 1 && (
        <div className="mb-3">
          <select
            value={filtroCobrador}
            onChange={(e) => setFiltroCobrador(e.target.value)}
            className="w-full h-9 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-card)] px-2 text-xs text-[var(--cf-ink)] focus:outline-none focus:border-[var(--cf-ink-2)]"
          >
            <option value="">Todos los cobradores</option>
            {cobradoresParaFiltro.map((c) => (
              <option key={c.id} value={c.id}>{c.nombre}{c.inactivo ? ' (inactivo)' : ''}</option>
            ))}
          </select>
        </div>
      )}

      {pagosDelDiaFiltrados.length > 0 && (() => {
        const desglose = {}
        pagosDelDiaFiltrados.forEach(p => {
          /* Los MISMOS pagos que el total de arriba (`wherePagosDia` en
             /api/caja) y que «Por ruta». Contando solo «completo» y «parcial»
             se quedaba fuera la liquidación: «$552.967» arriba y $330.300
             abajo (DETALLES-CAJA #22). Lo que no es transferencia es efectivo,
             como en `agruparCajaPorRuta`. */
          if (p.tipo === 'recargo' || p.tipo === 'descuento') return
          if (p.metodoPago === 'transferencia') {
            const pl = p.plataforma || 'Transferencia'
            if (!desglose[pl]) desglose[pl] = { monto: 0, tipo: 'transferencia' }
            desglose[pl].monto += Number(p.montoPagado || 0)
          } else {
            if (!desglose['Efectivo']) desglose['Efectivo'] = { monto: 0, tipo: 'efectivo' }
            desglose['Efectivo'].monto += Number(p.montoPagado || 0)
          }
        })
        const items = Object.entries(desglose)
          .map(([label, v]) => ({ label, monto: Math.round(v.monto), tipo: v.tipo }))
          .sort((a, b) => b.monto - a.monto)
        return <DesgloseMetodoPago items={items} />
      })()}

      <ListadoPagos
        pagos={pagosDelDiaFiltrados}
        mostrarCliente
        mostrarCobrador={!esCobrador}
        mostrarLinkPrestamo
        emptyLabel="No hay pagos registrados en esta fecha."
        maxHeight="320px"
      />

    </Card>
  )

  // ── VISTA DEL COBRADOR ────────────────────────────────────────
  if (esCobrador) {
    const cierreHoy = cierres[0]
    const cierreDesembolsado = cierreHoy?.totalDesembolsado ?? desembolsadoDia
    // Lo que el sistema decía que tenía en la mano al cerrar (N1). Los cierres
    // de antes no lo guardaban: ahí no se enseña (su «saldo» restaba dos veces).
    const cierreEnLaMano = cierreHoy?.enLaManoSistema ?? null
    const mostrarFormularioCierre = fechaEditableCobrador && (!cierreHoy || modoAjusteCierre)

    return (
      <div className="max-w-xl mx-auto space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          {/* El titulo lo pone el armazon; aqui se queda solo la FECHA, que es
              el dato que cambia y por el que se abre esta pantalla. «Caja del
              dia» salia dos veces, una encima de otra. */}
          <div>
            <p className="text-[12px] text-[var(--cf-ink-2)]">{cajaData?.fechaDisplay || '—'}</p>
          </div>
          <input
            type="date"
            value={fechaSeleccionada}
            onChange={handleFechaChange}
            className="px-3 py-2 rounded-[12px] bg-[var(--cf-surface)] border border-[var(--cf-border)] text-sm text-[var(--cf-ink)]"
          />
        </div>

        {isOffline && (
          <div className="bg-[var(--cf-gold-tint)] border border-[color-mix(in_srgb,var(--cf-gold-dark)_30%,transparent)] text-[var(--cf-gold-dark)] text-xs rounded-[12px] px-4 py-2.5 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[var(--cf-gold)] animate-pulse shrink-0" />
            Datos guardados — sin conexión
          </div>
        )}
        {error && (
          <div className="bg-[var(--cf-red-pill-bg)] border border-[color-mix(in_srgb,var(--cf-red-dark)_30%,transparent)] text-[var(--cf-red-dark)] text-sm rounded-[12px] px-4 py-3">
            {error}
          </div>
        )}

        {/* Capital total de la organización (solo cobradores con permiso verCapital) */}
        {puedeVerCapital && capitalOrganizacion && (
          <Card>
            <div className="flex items-center justify-between mb-2">
              <div>
                <p className="text-xs font-semibold text-[var(--cf-ink-3)] uppercase tracking-wide">Capital total de la organización</p>
                <p className="text-[11px] text-[var(--cf-ink-3)]">Saldo en caja + cartera activa</p>
              </div>
            </div>
            <p className="text-2xl font-bold font-mono-display text-[var(--cf-ink-2)]">
              {formatMoney(capitalOrganizacion.total || 0)}
            </p>
            <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-[var(--cf-border)]">
              <div>
                <p className="text-[10px] text-[var(--cf-ink-3)] uppercase">En caja</p>
                <p className="text-sm font-bold font-mono-display text-[var(--cf-green-dark)]">{formatMoney(capitalOrganizacion.saldoCaja || 0)}</p>
              </div>
              <div>
                <p className="text-[10px] text-[var(--cf-ink-3)] uppercase">En calle (cartera)</p>
                <p className="text-sm font-bold font-mono-display text-[var(--cf-gold-dark)]">{formatMoney(capitalOrganizacion.carteraActiva || 0)}</p>
              </div>
            </div>
            {/* Capital puro colocado, sin intereses. La cifra de arriba incluye
                el interes que aun no ha cobrado; esta es la plata que realmente
                salio de su bolsillo y esta en la calle. */}
            {typeof capitalOrganizacion.capitalEnCalle === 'number' && (
              <div className="flex items-center justify-between mt-2 pt-2 border-t border-[var(--cf-border)]">
                <span className="text-[10px] text-[var(--cf-ink-3)] uppercase">De eso, tu capital en la calle (sin intereses)</span>
                <span className="text-sm font-bold font-mono-display text-[var(--cf-ink)]">{formatMoney(capitalOrganizacion.capitalEnCalle)}</span>
              </div>
            )}

            {/* ── «EN CAJA» EN NEGATIVO: FALTA EL CAPITAL INICIAL ──────────
                Medido en producción: **107 de 253 negocios** tienen el saldo
                negativo, y NO es un fallo de cuentas —los 253 cuadran al peso
                con la fórmula de `lib/capital.js`—. Es que:

                 · 98 de 107 nunca registraron su capital inicial
                 · 100 de 107 prestaron ANTES de meter plata al sistema
                 · **106 de 107** se explican enteros por la cartera viva: lo
                   que «falta» es menos de lo que tienen prestado

                La bolsa arranca en cero porque nadie declaró con cuánto empezó,
                y cada préstamo la baja. Sin esta nota el dueño ve un número
                rojo enorme sin ninguna explicación, y lo único que puede pensar
                es que el sistema perdió su plata.

                Se pinta SOLO cuando hay negativo: en el 58% que está bien no
                sobra un aviso. */}
            {(capitalOrganizacion.saldoCaja ?? 0) < 0 && (
              <div className="mt-3 pt-3 rounded-[12px] p-3" style={{
                background: 'var(--cf-gold-tint)',
                border: '1px solid var(--cf-gold-border)',
              }}>
                <p className="text-[12px] font-semibold mb-1" style={{ color: 'var(--cf-gold-dark)' }}>
                  Falta registrar con cuánto empezaste
                </p>
                <p className="text-[11px] leading-snug" style={{ color: 'var(--cf-ink-2)' }}>
                  «En caja» sale en negativo porque empezaste a prestar antes de decirle
                  al sistema con cuánta plata contabas: arranca en cero y cada préstamo
                  la baja. <strong style={{ color: 'var(--cf-ink)' }}>Tu plata no se perdió</strong> —
                  está en la calle{typeof capitalOrganizacion.capitalEnCalle === 'number'
                    ? `, son ${formatMoney(capitalOrganizacion.capitalEnCalle)}`
                    : ''}.
                </p>
                <p className="text-[11px] leading-snug mt-1.5" style={{ color: 'var(--cf-ink-3)' }}>
                  {/* Decía «Capital → Inyectar capital», y ese botón no existe: el
                      camino real es este, y es el que dice el video. */}
                  Regístralo en <strong>Capital → Registrar movimiento → Meto plata</strong> y la cifra queda al día.
                </p>

              </div>
            )}
          </Card>
        )}

        {/* Capital de SU(S) ruta(s) (cobrador con permiso verCapitalRuta) */}
        {puedeVerCapitalRuta && capitalRutas && (
          <Card>
            <div className="mb-2">
              <p className="text-xs font-semibold text-[var(--cf-ink-3)] uppercase tracking-wide">
                {capitalRutas.rutas.length > 1 ? 'Capital de mis rutas' : 'Capital de mi ruta'}
              </p>
              <p className="text-[11px] text-[var(--cf-ink-3)]">Dinero asignado a tu ruta para prestar</p>
            </div>
            <p className="text-2xl font-bold font-mono-display text-[var(--cf-ink-2)]">
              {formatMoney(capitalRutas.total || 0)}
            </p>
            {capitalRutas.rutas.length > 1 && (
              <div className="mt-3 pt-3 border-t border-[var(--cf-border)] space-y-1.5">
                {capitalRutas.rutas.map(r => (
                  <div key={r.id} className="flex items-center justify-between">
                    <span className="text-[12px] text-[var(--cf-ink-3)] truncate">{r.nombre}</span>
                    {/* Rojo si la ruta quedo en negativo, igual que en el detalle
                        de ruta y en Capital. Aqui era el unico sitio donde un
                        saldo negativo se pintaba del mismo color que uno sano.
                        Viene de `main`; solo cambian los tokens. */}
                    <span
                      className="text-sm font-bold font-mono-display"
                      style={{ color: (r.saldoCapital ?? 0) < 0 ? 'var(--cf-red-dark)' : 'var(--cf-ink)' }}
                    >
                      {formatMoney(r.saldoCapital)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}


        {/* `pagosDiaCard` se queda para el detalle —filtrar por cobrador y bajar
          el CSV— pero SOLO CUANDO HAY PAGOS. Vacia era una segunda tarjeta
          diciendo «0 registros» justo debajo de «Movimientos de hoy · 0». */}
      {cantidadPagosFiltrados > 0 && pagosDiaCard}

        {/* ══ SU DÍA, MIENTRAS VA ══
            Reportado por un cobrador de PRESTA MIL: «la caja que teníamos antes
            le mostraba cuánto lleva prestado, cuánto lleva cobrado, cuánto puso
            de gastos y cuánto llevaba cobrado de seguros… ahí solamente nos
            está mostrando cuánto lleva cobrado en el día».

            Tenía razón, y las cifras NO se habían perdido: estaban dentro del
            bloque de «Cierre registrado», que solo se pinta DESPUÉS de cerrar.
            Su captura era de las 8:29 de la mañana. Comprobado contra su ruta
            en producción: ese día llevaba $2.090.000 cobrados, $150.000
            prestados y $10.000 de gastos — los tres datos existían y solo se
            enseñaba uno.

            Y es el dato que necesita mientras camina: si no sabe cuánto prestó,
            no puede saber cuánto efectivo le queda encima.

            Va aquí —entre los pagos y «entregar caja»— porque es la cuenta que
            explica la cifra que va a entregar. Con el mismo reparto ENTRA/SALE
            del resto de la app: el signo lo dice el grupo, no cada renglón. */}
        {!cierreHoy && (
          <Card>
            <p className="text-xs font-semibold text-[var(--cf-ink-3)] uppercase tracking-wide mb-3">
              Tu día hasta ahora
            </p>
            <div className="space-y-2">
              {[
                { id: 'recaudo', label: 'Lo que cobraste', valor: cobradoHoy, signo: 1 },
                /* En gris y sin signo, igual que los seguros: ya está DENTRO de
                   lo cobrado. Pintarlo con signo haría que lo reste dos veces al
                   cuadrar de cabeza. Está aquí para que se vea por qué el fajo
                   no es lo mismo que lo cobrado. */
                ...(cobradoDigitalHoy > 0
                  ? [{ id: 'digital', label: 'De eso, por transferencia', valor: cobradoDigitalHoy, signo: 0 }]
                  : []),
                { id: 'desembolsos', label: 'Lo que prestaste', valor: prestadoHoy, signo: -1 },
                { id: 'gastos', label: 'Gastos', valor: gastosHoy, signo: -1 },
                /* El seguro va APARTE (decisión del dueño, 17 oct 2026, noche): no
                   entra a la deuda ni se resta de lo que se entrega, así que no
                   está en esta cuenta. En gris y sin signo, para saber cuánto
                   fue: PRESTA MIL lo separa como ganancia. */
                ...(seguroDescontadoHoy > 0
                  ? [{ id: 'segurosDescontados', label: 'Ya sin el seguro que descontaste', valor: seguroDescontadoHoy, signo: 0 }]
                  : []),
                ...(seguroAparteHoy > 0
                  ? [{ id: 'seguros', label: `Seguros de hoy, aparte${segurosDia.cantidad && !seguroDescontadoHoy ? ` · ${segurosDia.cantidad}` : ''}`, valor: seguroAparteHoy, signo: 0 }]
                  : []),
                /* Con su nombre y su signo: una cifra que cambia el total sin
                   aparecer en la lista es de donde salen las preguntas. */
                ...(movidoPorElDueno !== 0
                  ? [{
                      id: 'movidoDueno',
                      label: movidoPorElDueno > 0 ? 'Te entregaron para la ruta' : 'Te recogieron de la ruta',
                      valor: Math.abs(movidoPorElDueno),
                      signo: movidoPorElDueno > 0 ? 1 : -1,
                    }]
                  : []),
              ].map(({ id, label, valor, signo }) => {
                /* ── «LO QUE PRESTASTE» SE ABRE ────────────────────────
                   Reportado por el dueño de PRESTA MIL el 14 ago 2026:

                     «Hice tres renovaciones pero de esas tres una no iba […]
                      la de 600 que me quedó mal yo la corregí allá en el
                      cliente […] pero acá en caja quedó sumando 5.600, debería
                      sumar solamente 5.»

                   Reconstruido contra su base: la caja tenía razón al peso. Lo
                   que no tenía era forma de comprobarlo —un número solo, sin
                   nada detrás—, así que la única salida era escribir a soporte.

                   La lista sale de la MISMA función que la cifra, así que suma
                   exactamente lo de arriba. Si algún día no cuadra, es que
                   alguien las volvió a separar. */
                const abrible = id === 'desembolsos' && desembolsosDia.length > 0
                const fila = (
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-[var(--cf-ink-3)] min-w-0 truncate flex items-center gap-1.5">
                      {label}
                      {abrible && (
                        <svg
                          className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor"
                          strokeWidth={2.2} viewBox="0 0 24 24" aria-hidden
                          style={{ transform: verPrestados ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                        </svg>
                      )}
                    </span>
                    <span
                      className="font-mono-display font-medium shrink-0"
                      style={{
                        color: signo === 1 ? 'var(--cf-green-dark)'
                          : signo === -1 ? 'var(--cf-red-dark)'
                          : 'var(--cf-ink-3)',
                      }}
                    >
                      {signo === -1 && valor > 0 ? '−' : ''}{formatMoney(valor)}
                    </span>
                  </div>
                )
                if (!abrible) return <div key={id}>{fila}</div>
                return (
                  <div key={id}>
                    <button
                      type="button"
                      onClick={() => setVerPrestados((v) => !v)}
                      className="w-full text-left"
                      aria-expanded={verPrestados}
                    >
                      {fila}
                    </button>
                    {verPrestados && (
                      <div className="mt-2 mb-1 rounded-[12px] overflow-hidden" style={{ border: '1px solid var(--cf-border)' }}>
                        {desembolsosDia.map((d, i) => (
                          <div
                            key={d.prestamoId}
                            className="flex items-center justify-between gap-3 px-3 py-2"
                            style={{ borderTop: i === 0 ? 'none' : '1px solid var(--cf-border-soft)' }}
                          >
                            <div className="min-w-0">
                              {/* El nombre NO se recorta: es lo que identifica. */}
                              <p className="text-[13px] text-[var(--cf-ink)]" style={{ fontWeight: 500 }}>{d.cliente || 'Sin nombre'}</p>
                              {/* En una renovación la cartulina y lo entregado no
                                  son lo mismo, y esa es justo la resta que nadie
                                  puede hacer de cabeza. */}
                              {d.esRenovacion && (
                                <p className="text-[11px] text-[var(--cf-ink-3)]">
                                  {/* Financiar no es renovar: la misma deuda con
                                      más tiempo, sin entregar plata. */}
                                  {d.esFinanciacion
                                    ? `financió el saldo · ${formatMoney(d.montoPrestado)}`
                                    : `renovación · cartulina de ${formatMoney(d.montoPrestado)}`}
                                </p>
                              )}
                            </div>
                            <span className="font-mono-display text-[13px] shrink-0" style={{ color: 'var(--cf-ink)' }}>
                              {formatMoney(d.monto)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
              {/* «Los seguros ya van dentro de lo cobrado»: pintarlos como una
                  línea más haría que el cobrador los reste o los sume otra vez
                  al cuadrar de cabeza. Por eso van en gris y sin signo. */}
              {/* EL RESULTADO, GRANDE. Iba a 15px, igual que los renglones que lo
                  explican, y es LA cifra de esta tarjeta: lo que el cobrador
                  lleva encima. La caja del administrador ya la enseña a 26px;
                  aquí se leía como un renglón más de la suma (19 sep). */}
              <div className="flex items-baseline justify-between gap-x-3 gap-y-1 flex-wrap pt-3 mt-1" style={{ borderTop: '2px solid var(--cf-border-strong)' }}>
                <span className="text-[15px] font-bold text-[var(--cf-ink)]">Te queda en la mano</span>
                <span className="cf-fig font-bold text-[26px] whitespace-nowrap shrink-0" style={{ color: enLaMano < 0 ? 'var(--cf-red-dark)' : 'var(--cf-ink)', letterSpacing: '-.03em' }}>
                  {formatMoney(enLaMano)}
                </span>
              </div>
              {cobradoDigitalHoy > 0 && (
                <p className="text-[11px] leading-snug text-[var(--cf-ink-3)]">
                  Solo billetes. Los {formatMoney(cobradoDigitalHoy)} que entraron por
                  transferencia ya están en la cuenta.
                </p>
              )}
              <p className="text-[11px] leading-snug text-[var(--cf-ink-3)]">
                Sin contar lo que traías al empezar. Lo que tienes que entregar
                sale abajo, en «entregar caja del día».
              </p>
            </div>
          </Card>
        )}

        {/* La primera vez que cierra, el video antes de contar la plata (Adenda 6, D). */}
        {!cierreHoy && mostrarFormularioCierre && !modoAjusteCierre && <AvisoPrimeraVez nombre="cierreCobrador" />}

        {/* Cierre */}
        {cierreHoy && !modoAjusteCierre ? (
          <Card>
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-semibold text-[var(--cf-ink-3)] uppercase tracking-wide">Cierre registrado</p>
              <div className="flex items-center gap-1.5">
                {cierreHoy.editadoEn && <Badge variant="gray">Editado</Badge>}
                {cierreHoy.reabiertoEn
                  ? <Badge variant="yellow">Reabierta</Badge>
                  : cierreHoy.solicitudReaperturaEn
                    ? <Badge variant="yellow">Solicitud pendiente</Badge>
                    : <Badge variant="green">Cerrado</Badge>}
              </div>
            </div>
            {cierreHoy.reabiertoEn && (
              <div
                className="rounded-[12px] px-3 py-2.5 mb-2 flex items-start gap-2"
                style={{
                  background: 'var(--cf-green-pill-bg)',
                  border: '1px solid var(--cf-green-pill-border)',
                }}
              >
                <svg className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--cf-green-dark)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div>
                  <p className="text-[11px] font-semibold" style={{ color: 'var(--cf-green-dark)' }}>
                    Caja reabierta — puedes seguir cobrando
                  </p>
                  <p className="text-[10px] mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>
                    Reabierta por {cierreHoy.reabiertoPor?.nombre || '—'}
                  </p>
                </div>
              </div>
            )}
            {!cierreHoy.reabiertoEn && cierreHoy.solicitudReaperturaEn && (
              <div
                className="rounded-[12px] px-3 py-2.5 mb-2 flex items-start gap-2"
                style={{
                  background: 'var(--cf-gold-tint)',
                  border: '1px solid var(--cf-gold-border)',
                }}
              >
                <svg className="w-4 h-4 shrink-0 mt-0.5 animate-pulse" style={{ color: 'var(--cf-gold-dark)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <div>
                  <p className="text-[11px] font-semibold" style={{ color: 'var(--cf-gold-dark)' }}>
                    Solicitud de reapertura enviada
                  </p>
                  <p className="text-[10px] mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>
                    Esperando aprobación del administrador
                  </p>
                </div>
              </div>
            )}
            <div className="space-y-2">
              {[
                /* «Tocaba cobrar», no «Deberías tener»: es el esperado del día.
                   Con el nombre viejo, la «Diferencia» de abajo —que se pinta en
                   ROJO cuando es negativa— se leía como «te falta plata», y lo
                   que dice en realidad es que no le cobró a todo el mundo. Eso
                   es un día normal, no un descuadre. */
                { label: 'Tocaba cobrar', value: formatMoney(cierreHoy.totalEsperado), color: 'text-[var(--cf-ink)]' },
                { label: 'Entregaste', value: formatMoney(cierreHoy.totalRecogido), color: 'text-[var(--cf-ink)]' },
                { label: 'Gastos', value: formatMoney(cierreHoy.totalGastos || 0), color: 'text-[var(--cf-red-dark)]' },
                { label: 'Prestado hoy', value: `${cierreDesembolsado > 0 ? '-' : ''}${formatMoney(cierreDesembolsado)}`, color: 'text-[var(--cf-gold-dark)]' },
              ].map(({ label, value, color }) => (
                <div key={label} className="flex justify-between text-sm">
                  <span className="text-[var(--cf-ink-3)]">{label}</span>
                  <span className={`font-medium font-mono-display ${color}`}>{value}</span>
                </div>
              ))}
              {/* ⚠ DECÍA «Diferencia −$470.000» EN ROJO, y era `entregado − lo que
                  tocaba cobrar`. Dos mentiras en una línea: (1) en rojo y con ese
                  nombre se lee «al cobrador le faltan $470.000», cuando es que no
                  todos sus clientes pagaron —un día normal—; y (2) ni siquiera
                  era lo que quedó por cobrar, porque `entregado` son solo BILLETES:
                  los $78.400 que entraron por Nequi no contaban, y el inicio —con
                  razón— decía que faltaban $391.600. Cazado el 19 sep 2026 viendo
                  la caja con sesión de cobrador.
                  Ahora dice lo que es, con lo que ya está en esta pantalla: lo que
                  tocaba menos TODO lo cobrado (efectivo y transferencias). Sin
                  rojo: no cobrarle a todos no es un descuadre. El descuadre de
                  verdad lo mide el dueño al contar los billetes. */}
              {(() => {
                const porCobrar = Math.max(0, Math.round((cierreHoy.totalEsperado || 0) - cobradoHoy))
                return (
                  <div className="flex justify-between text-sm font-bold border-t border-[var(--cf-border)] pt-2 mt-2">
                    <span className="text-[var(--cf-ink-3)]">{porCobrar > 0 ? 'Quedó por cobrar' : 'Cobraste todo lo que tocaba'}</span>
                    <span className="font-mono-display" style={{ color: porCobrar > 0 ? 'var(--cf-ink)' : 'var(--cf-green-dark)' }}>
                      {porCobrar > 0 ? formatMoney(porCobrar) : formatMoney(cobradoHoy)}
                    </span>
                  </div>
                )
              })()}
              {cierreEnLaMano != null && (
                <div className="flex justify-between text-sm font-bold">
                  <span className="text-[var(--cf-ink-3)]">Tenías en la mano</span>
                  <span className="font-mono-display" style={{ color: cierreEnLaMano >= 0 ? 'var(--cf-ink-2)' : 'var(--cf-red-dark)' }}>
                    {formatMoney(cierreEnLaMano)}
                  </span>
                </div>
              )}
            </div>

            {!esAyer && !cierreHoy.reabiertoEn && !cierreHoy.solicitudReaperturaEn && (
              <div className="mt-3 pt-3 border-t border-[var(--cf-border)] space-y-2">
                <p className="text-[11px] leading-snug" style={{ color: 'var(--cf-gold-dark)' }}>
                  Ya entregaste la caja de hoy. Si necesitas seguir cobrando, reabre la caja.
                </p>
                <button
                  type="button"
                  onClick={() => reabrirCierre()}
                  disabled={reabriendoCierre}
                  className="text-xs font-semibold transition-colors disabled:opacity-50"
                  style={{ color: 'var(--cf-gold-dark)' }}
                >
                  {reabriendoCierre
                    ? 'Enviando...'
                    : (puedeReabrirCajaSinAprobacion ? 'Reabrir caja' : 'Solicitar reapertura de caja')}
                </button>
              </div>
            )}

            {/* Hoy, solo con la caja reabierta: sin reabrir, el servidor no deja
                corregir y el botón llevaba a un 409 (DETALLES-CAJA-Y-CAPITAL #17).
                Para eso está «Solicitar reapertura», justo encima. */}
            {fechaEditableCobrador && !modoAjusteCierre && (esAyer || !!cierreHoy?.reabiertoEn) && (
              <div className="mt-3 pt-3 border-t border-[var(--cf-border)] space-y-2">
                <p className="text-[11px] text-[var(--cf-gold)] leading-snug">
                  {esAyer
                    ? 'Puedes corregir el monto que entregaste ayer.'
                    : 'Puedes corregir el monto si te equivocaste.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setModoAjusteCierre(true)
                    setTotalRecogido(String(Math.round(cierreHoy.totalRecogido || recaudadoRegistrado)))
                  }}
                  className="text-xs font-semibold text-[var(--cf-gold)] hover:text-[var(--cf-gold-dark)] transition-colors"
                >
                  Corregir cierre de este día
                </button>
              </div>
            )}
          </Card>
        ) : mostrarFormularioCierre ? (
          <Card>
            <p className="text-xs font-semibold text-[var(--cf-ink-3)] uppercase tracking-wide mb-4">
              {modoAjusteCierre
                ? 'Corregir monto entregado'
                : (esAyer ? 'Cierre pendiente de ayer' : 'Entregar caja del día')}
            </p>
            {exito && (
              <div className="mb-4 flex items-center gap-2 bg-[var(--cf-green-pill-bg)] border border-[color-mix(in_srgb,var(--cf-green-dark)_30%,transparent)] text-[var(--cf-green-dark)] text-sm rounded-[12px] px-4 py-3">
                Cierre guardado exitosamente
              </div>
            )}
            {errorCaja && (
              <div className="mb-4 flex items-center gap-2 bg-[var(--cf-red-pill-bg)] border border-[color-mix(in_srgb,var(--cf-red-dark)_30%,transparent)] text-[var(--cf-red-dark)] text-sm rounded-[12px] px-4 py-3">
                {errorCaja}
              </div>
            )}
            {esAyer && (
              <p className="mb-3 text-[11px] text-[var(--cf-gold)] leading-snug">
                Estás reportando lo de ayer. Anota cuánto efectivo recogiste para que quede registrado.
              </p>
            )}
            <form id="cf-cierre-del-dia" onSubmit={registrarCierre} className="space-y-4">
              <div className="flex justify-between text-sm">
                {/* ⚠ ESTA CIFRA NO ES LO QUE TIENE QUE TENER EN LA MANO.

                    Es `stats.esperado`, o sea `esperadoDeCartera`: LO QUE TOCABA
                    COBRAR HOY. Se llamaba «Deberías tener en caja», y con un
                    cobrador que no presta nada las dos cosas casi coinciden, así
                    que el nombre pasaba desapercibido. En cuanto entrega plata
                    en la calle se separan:

                        Te queda en la mano   −$357.400   ← lo que de verdad tiene
                        Deberías tener en caja $177.500   ← lo que tocaba cobrar

                    Dos respuestas distintas a la misma pregunta, en la misma
                    pantalla y a cuatro renglones de distancia. Lo que tiene que
                    entregar es lo de arriba, y para eso está el botón «Usar».

                    No se toca ninguna cuenta: solo se llama a la cifra por lo
                    que es. Ver `lib/dinero/esperado.js`. */}
                <span className="text-[var(--cf-ink-3)]">{esAyer ? 'Tocaba cobrar (ayer)' : 'Lo que tocaba cobrar hoy'}</span>
                <span className="font-semibold font-mono-display text-[var(--cf-ink)]">{formatMoney(stats.esperado || 0)}</span>
              </div>
              <div className="rounded-[12px] px-3 py-2.5 space-y-2" style={{ background: 'var(--cf-gold-tint)', border: '1px solid color-mix(in srgb, var(--cf-gold-dark) 25%, transparent)' }}>
                <p className="text-[11px] text-[var(--cf-gold)] leading-snug">
                  Esto no cobra ni descuenta nada. Solo reportas cuánto dinero físico tienes para entregar.
                </p>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--cf-ink-2)]">Según los pagos registrados hoy</span>
                  <button
                    type="button"
                    onClick={() => setTotalRecogido(String(recaudadoRegistrado))}
                    className="text-[11px] font-semibold text-[var(--cf-gold)] hover:text-[var(--cf-gold-dark)] transition-colors"
                  >
                    Usar {formatMoney(recaudadoRegistrado)}
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <MoneyInput
                  label="Dinero en caja que vas a entregar al dueño"
                  placeholder="Ej: 250.000"
                  value={totalRecogido}
                  onChange={(e) => setTotalRecogido(e.target.value)}
                />
              </div>
              {/* Cuánto falta o sobra, no solo «no coincide» (DETALLES-CAJA #33):
                  Camilo escribió $60.000 contra $67.800 y la hoja no decía que
                  faltaban $7.800. */}
              {totalRecogido !== '' && Number(totalRecogido) !== recaudadoRegistrado && (
                <p className="text-[11px] text-[var(--cf-gold)]">
                  {Number(totalRecogido) < recaudadoRegistrado
                    ? `Faltan ${formatMoney(recaudadoRegistrado - Number(totalRecogido))} para lo que dice la app (${formatMoney(recaudadoRegistrado)}).`
                    : `Sobran ${formatMoney(Number(totalRecogido) - recaudadoRegistrado)} sobre lo que dice la app (${formatMoney(recaudadoRegistrado)}).`}
                  {' '}{tactil && !modoAjusteCierre ? 'Si es correcto, desliza para entregar.' : 'Si es correcto, confírmalo abajo.'}
                </p>
              )}
              {/* Aquí iba «Diferencia» en rojo contra lo que TOCABA COBRAR, la misma
                  resta que ya se quitó del resumen de arriba el 19 sep: no cobrarle
                  a todos no es un faltante (DETALLES-CAJA-Y-CAPITAL #12). Lo que se
                  compara es lo que lleva en la mano, y eso lo dice la línea de
                  encima («No coincide con lo cobrado en sistema»). */}
              {/* ENTREGAR LA CAJA ES PLATA QUE CAMBIA DE MANOS: en el teléfono se
                  desliza, como cobrar y prestar. Corregir un monto ya entregado,
                  o cerrar sin nada que entregar, sigue con el botón. */}
              {tactil && !modoAjusteCierre && (totalRecogido === '' ? recaudadoRegistrado : Number(totalRecogido)) > 0 ? (
                <DeslizarParaConfirmar
                  texto="Desliza para entregar"
                  cifra={formatMoney(totalRecogido === '' ? recaudadoRegistrado : Number(totalRecogido))}
                  confirmando={guardando}
                  onConfirmar={() => registrarCierre({ preventDefault() {} })}
                />
              ) : (
              <Button type="submit" loading={guardando} className="w-full">
                {modoAjusteCierre ? 'Guardar corrección' : 'Confirmar y entregar caja'}
              </Button>
              )}
            </form>
          </Card>
        ) : (
          <Card>
            <div className="text-center py-4">
              <p className="text-sm text-[var(--cf-ink-3)]">
                {fechaFueraRango
                  ? 'Esta fecha ya no está disponible para cierre desde perfil cobrador.'
                  : 'No se registró cierre este día'}
              </p>
            </div>
          </Card>
        )}

        {/* Gastos */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => {
              if (puedeReportarGastoCobrador) setShowGasto(true)
            }}
            disabled={!puedeReportarGastoCobrador}
            className="w-full flex items-center justify-center gap-2 h-11 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] text-sm font-medium text-[var(--cf-ink-3)] transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[var(--cf-fill)]"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Reportar gasto menor
          </button>
          {!puedeReportarGastoCobrador && (
            <p className="text-[11px] text-[var(--cf-ink-3)] leading-snug">
              {puedeReportarGastos
                ? 'Puedes reportar gastos solo para hoy o ayer desde este perfil.'
                : 'Este cobrador no tiene habilitado el permiso de gastos menores.'}
            </p>
          )}
        </div>

        <ReportarGasto
          open={showGasto}
          onClose={() => setShowGasto(false)}
          onSuccess={fetchData}
          fecha={fechaSeleccionada}
        />

        {cajaEntregada && (
          <CajaEntregada
            {...cajaEntregada}
            formatear={(n) => formatMoney(n)}
            onListo={() => setCajaEntregada(null)}
            onCorregir={() => {
              setCajaEntregada(null)
              setModoAjusteCierre(true)
              setTotalRecogido(String(Math.round(cajaEntregada.entregado)))
            }}
          />
        )}
      </div>
    )
  }

  // ── VISTA DEL OWNER ───────────────────────────────────────────
  const cobradoresCerrados = cobradores.filter(c => c.cerrado).length
  const cobradoresTotal = cobradores.length
  const pendientesConRecaudo = cobradores.filter(c => !c.cerrado && (c.recaudadoDia || 0) > 0).length
  const pendientesSinMovimiento = cobradores.filter(c => !c.cerrado && (c.recaudadoDia || 0) <= 0).length

  /* ══ LO QUE SE PUEDE HACER EN CAJA =======================================
   *
   * ⚠ LA PRIMERA VERSIÓN DE ESTO OFRECÍA AQUÍ «meter o sacar capital», Y ESTÁ
   * MAL: eso no se hace en Caja, se hace en Mi plata. Lo dijo el dueño con esas
   * palabras. Pero la gente SÍ va a escribirlo aquí —es la pantalla del dinero
   * del día—, así que la frase se reconoce y se LLEVA al sitio correcto, con la
   * etiqueta diciendo dónde está. Reconocer y llevar; no fingir que se hace
   * aquí, ni dejar el vacío que manda a preguntar por WhatsApp.
   *
   * Y el ajuste de caja tiene el problema de siempre: el botón dice «Ajuste» y
   * lo que la gente busca es «me sobró plata» o «me faltó plata». */
  const accionesCaja = [
    { id: 'caja-gasto', label: 'Anotar un gasto', pista: 'Gasolina, almuerzo, transporte',
      sinonimos: ['gasto', 'anotar un gasto', 'gastos', 'gasolina', 'almuerzo', 'transporte',
        'registrar un gasto', 'gaste'],
      disponible: puedeReportarGastos,
      ejecutar: () => { setShowGasto(true) } },
    { id: 'caja-ajuste', label: 'Cuadrar la caja del día', pista: 'Cuando sobra o falta plata',
      sinonimos: ['ajuste', 'cuadrar', 'me sobro plata', 'me falto plata', 'no me cuadra',
        'sobrante', 'faltante', 'corregir la caja'],
      disponible: esOwner,
      ejecutar: () => { setShowAjusteCaja(true); setErrorAjuste(''); setAjusteTipo(null) } },
    { id: 'caja-cuadre', label: 'Ver el cuadre de los cobradores', pista: 'Quién entregó y quién no',
      sinonimos: ['cuadre', 'cierre de caja', 'cerrar el dia', 'entregar la plata',
        'que entrego cada cobrador', 'cuadre de cobradores'],
      disponible: esOwner && cobradoresParaFiltro.length > 0,
      ejecutar: () => setCajaTab('cuadre') },
    { id: 'caja-cuentas', label: 'Ver el dinero por cuenta', pista: 'Nequi, efectivo, banco',
      sinonimos: ['cuentas', 'nequi', 'efectivo', 'banco', 'transferencias',
        'cuanto tengo en nequi', 'por cuenta'],
      disponible: esOwner,
      ejecutar: () => setCajaTab('cuentas') },
    { id: 'caja-porruta', label: 'Ver la caja de una ruta', pista: 'Lo de un cobrador y su recorrido',
      sinonimos: ['por ruta', 'caja de la ruta', 'lo de un cobrador', 'caja por cobrador'],
      ejecutar: () => setCajaTab('porruta') },
    { id: 'caja-reabrir', label: 'Reabrir un cierre ya hecho', pista: 'Volver a editar el día',
      sinonimos: ['reabrir', 'volver a abrir', 'me equivoque al cerrar', 'editar el cierre',
        'deshacer el cierre'],
      /* ⚠ Solo si HAY un cierre que reabrir. Sin él, `modoAjusteCierre` se
         encendía y no se veía nada: se ofrecía deshacer algo que no existe. */
      disponible: esOwner && cierres.some((c) => c.cobradorId === ownerId),
      llevarA: 'cf-cierre-owner',
      ejecutar: () => reabrirCierreOwner() },
    { id: 'caja-capital', label: 'Meter o sacar plata del fondo', pista: 'Está en Capital, te llevo',
      sinonimos: ['meter plata', 'sacar plata', 'meter capital', 'sacar capital', 'inyeccion',
        'retirar del fondo', 'capital'],
      disponible: puedeVerCapital,
      ejecutar: () => router.push('/capital') },
    { id: 'caja-resumen', label: 'Ver mi resumen del día', pista: 'Hoy y los últimos 7 días en una sola vista',
      sinonimos: ['resumen del dia', 'resumen semanal', 'ganancia hoy', 'wrapped', 'tarjeta resumen'],
      disponible: esOwner,
      ejecutar: () => window.dispatchEvent(new CustomEvent('cf:ver-resumen-del-dia', { detail: { vista: 'hoy' } })) },
  ]

  return (
    // ⚠ FALTABA EL ESCALÓN DE EN MEDIO. Iba de `max-w-2xl` (672px) directo a
    // `lg:max-w-5xl` (1024px), y `lg:` no entra hasta los 1024 de ventana:
    // entre medias la tarjeta se congelaba en 672 mientras la pantalla seguía
    // creciendo. Medido en el espejo: a 768 sobraban 130px a los lados y a 900
    // sobraban 262. Reportado con captura de una ventana estrecha en PC.
    // (Comentario con `//`: un `{/* */}` tras `return (` es error de sintaxis.)
    <div className="max-w-2xl md:max-w-3xl lg:max-w-5xl mx-auto space-y-4">
      {/* La cabecera de las secciones en el móvil (17 nov 2026): el buscador
          único —encuentra también las acciones de caja, que se registran abajo
          con `RegistrarAcciones`— y, como filtros, las pestañas y el período.
          SIN CIFRA en el chip: las dos cajas tienen que decir lo mismo al peso,
          y un número más es un sitio más donde pueden discrepar. */}
      <CabeceraSeccion
        activo="caja"
        titulo="Caja"
        iniciales={iniciales(session?.user?.nombre || session?.user?.name || '')}
        profe={<PastillaProfe />}
        esOwner={esOwner}
        buscador={<Buscador />}
        filtros={(
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <PestanasCaja
              activa={cajaTab}
              onCambiar={(p) => setCajaTab(p.id)}
              pestanas={[
                { id: 'cobros', etiqueta: 'Caja del día' },
                ...(!esSencillo ? [{ id: 'porruta', etiqueta: 'Por ruta' }] : []),
                ...(esOwner ? [{ id: 'cuentas', etiqueta: 'Cuentas' }] : []),
                ...(!esSencillo && esOwner && cobradoresParaFiltro.length > 0 ? [{ id: 'cuadre', etiqueta: 'Cuadre' }] : []),
              ]}
            />
            <FiltroPeriodo
              value={{ ...periodo, fecha: periodo.fecha || fechaSeleccionada }}
              onChange={handlePeriodoChange}
            />
          </div>
        )}
      />
      {/* LA CABECERA LA PONE `CajaDia`, no esta pagina.

          Al montar el bloque nuevo dejé la vieja encima y quedaron DOS: «Caja ·
          30 de jul de 2026 · Reporte» y debajo otra vez «Caja · jueves, 30 de
          julio · Reporte». Dos titulos iguales con la misma fecha escrita de dos
          maneras distintas, y dos botones que abren el mismo informe. */}

      {/* Banner explicativo (colapsable) */}
      {bannerCajaVisible && (
        <div className="rounded-[14px] px-3.5 py-3 flex items-start gap-2.5" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
          <span className="w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0" style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink-2)' }}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75" />
            </svg>
          </span>
          <p className="text-xs leading-relaxed flex-1" style={{ color: 'var(--cf-ink-2)' }}>
            {/* Hablaba de cobradores aunque el dueño cobre solo (DETALLES-CAJA-Y-CAPITAL #6). */}
            {cobradores.length > 0
              ? 'Aquí ves el efectivo que entró y salió hoy. Cada cobrador cierra su caja al terminar la ruta — tú ves el consolidado y puedes corregir cualquier diferencia.'
              : 'Aquí ves el efectivo que entró y salió hoy. Al terminar el día, ciérralo en «Mi cierre del día».'}
          </p>
          <button onClick={cerrarBannerCaja} className="shrink-0 w-6 h-6 flex items-center justify-center rounded-full transition-colors hover:bg-[var(--cf-fill)]" style={{ color: 'var(--cf-ink-3)' }} title="Cerrar">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}


      {/* Las pestañas pasan al componente del rediseño (T20). Tres cambios que
          se ven: el activo es una pastilla BLANCA con sombra y no un texto en
          dorado —sobre el carril gris, el blanco elevado dice «estás aquí» sin
          gastar el dorado, que en esta pantalla hace falta para el dinero—; la
          altura sube de ~26px a 36, que es lo que se puede tocar con el pulgar;
          y «Caja del dia» pasa a llevar tilde.

          Los ids de pestaña NO cambian: `cobros`, `porruta`, `cuentas` y
          `cuadre` siguen siendo los mismos que lee el resto del archivo y los
          que viajan en la URL (?tab=gastos). */}
      {/* ══ E01 · UNA FILA, NO TRES BARRAS ══
          Las pestañas son NAVEGACIÓN —qué sección de caja miras— y el periodo
          es un FILTRO. Son cosas distintas y estaban en dos carriles grises
          idénticos apilados, más el input de fecha: unos 150px de cromo antes
          de ver un solo peso.
          En pantalla ancha van en la misma línea, navegación a la izquierda y
          filtro a la derecha. En móvil el filtro baja debajo: las cuatro
          pestañas ya ocupan el ancho y apretarlo todo en 393px haría la
          pastilla ilegible. */}
      {/* En el móvil esta fila se esconde (la cabecera trae las pestañas y el
          período), pero SIGUE MONTADA: `RegistrarAcciones` es lo que le dice al
          buscador qué se puede hacer en caja. */}
      <div className="hidden lg:flex lg:flex-row lg:items-center gap-2.5 lg:gap-3">
      {/* Va encima de las pestañas: «cuentas» y «cuadre» SON pestañas, y quien
          no sabe que existen no las va a encontrar mirando la que está abierta. */}
      <RegistrarAcciones clave="caja" acciones={accionesCaja} />
      {/* Dos ejemplos, no tres: con tres la pista se parte en dos renglones y la
          caja crece 28px sobre la pantalla que el dueño abre cada mañana. Y los
          dos que quedan son los que NO tienen botón —«Registrar gasto» ya está
          ahí abajo, en dorado—. «Nequi» con mayúscula: es una marca. */}
      {!esSencillo && <QueNecesitas ejemplos={['me faltó plata', 'Nequi']} />}

        <div className="min-w-0 lg:flex-1">
          <PestanasCaja
            activa={cajaTab}
            onCambiar={(p) => setCajaTab(p.id)}
            pestanas={[
              { id: 'cobros', etiqueta: 'Caja del día' },
              ...(!esSencillo ? [{ id: 'porruta', etiqueta: 'Por ruta' }] : []),
              ...(esOwner ? [{ id: 'cuentas', etiqueta: 'Cuentas' }] : []),
              ...(!esSencillo && esOwner && cobradoresParaFiltro.length > 0 ? [{ id: 'cuadre', etiqueta: 'Cuadre' }] : []),
            ]}
          />
        </div>
        <div className="min-w-0 lg:w-auto lg:shrink-0">
          <FiltroPeriodo
            value={{ ...periodo, fecha: periodo.fecha || fechaSeleccionada }}
            onChange={handlePeriodoChange}
          />
        </div>
      </div>

      {isOffline && (
        <div className="bg-[var(--cf-gold-tint)] border border-[color-mix(in_srgb,var(--cf-gold-dark)_30%,transparent)] text-[var(--cf-gold-dark)] text-xs rounded-[12px] px-4 py-2.5 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[var(--cf-gold)] animate-pulse shrink-0" />
          Datos guardados — sin conexión
        </div>
      )}
      {error && (
        <div className="bg-[var(--cf-red-pill-bg)] border border-[color-mix(in_srgb,var(--cf-red-dark)_30%,transparent)] text-[var(--cf-red-dark)] text-sm rounded-[12px] px-4 py-3">
          {error}
        </div>
      )}
      {exitoAjuste && (
        <div className="bg-[var(--cf-green-pill-bg)] border border-[color-mix(in_srgb,var(--cf-green-dark)_30%,transparent)] text-[var(--cf-green-dark)] text-sm rounded-[12px] px-4 py-3">
          Ajuste de saldo general registrado correctamente.
        </div>
      )}

      {cajaTab === 'cuentas' && esOwner && (
        <DesglosePorCuenta />
      )}

      {cajaTab === 'porruta' && (
        <div className="space-y-4">
          {/* ══ EL SELECTOR, ENTRE EL TOTAL Y LAS RUTAS ═══════════════════════
              El dueño, 22 ago 2026:

                «En caja por ruta, el selector sale después de la lista de todas
                 las rutas. Un usuario que tenga diez rutas, como hay un caso,
                 tiene que bajar hasta el final para poder seleccionar la que
                 quiere ver.»

              ⚠ ESTABA ABAJO A PROPÓSITO, y el porqué sigue siendo válido: antes
              la pestaña empezaba con un `<select>` vacío y media pantalla en
              blanco hasta elegir a alguien — había que saber a quién buscar para
              ver algo. Por eso se puso la lista primero.

              Y del todo arriba tampoco: el total del día es el titular de esta
              pantalla, es a lo que se entra, y taparlo con un `<select>` habría
              sido cambiar un problema por otro.

              Así que va en medio, en el hueco `selector` de `CajaPorRuta`: el
              total sigue siendo lo primero y el selector se alcanza sin pasar
              por ninguna ruta. Ninguna de las dos razones se pierde.

              Por lo mismo se fue el `EmptyState` de «Selecciona un cobrador»:
              metía 120px para decir lo que el propio selector ya dice, y volvía
              a empujar la lista hacia abajo. */}
          <CajaPorRuta
            filas={filasPorRuta}
            totales={totalesPorRuta}
            cuando={fechaSeleccionada === getColombiaDateStr() ? 'hoy' : `el ${Number(fechaSeleccionada.slice(8, 10))} ${MESES_CORTOS[Number(fechaSeleccionada.slice(5, 7)) - 1]}`}
            aviso={periodo.modo !== 'hoy'
              ? `Por ruta enseña un solo día: el ${Number(fechaSeleccionada.slice(8, 10))} ${MESES_CORTOS[Number(fechaSeleccionada.slice(5, 7)) - 1]}. Para el período entero mira «Caja del día».`
              : null}
            onAbrirRuta={(f) => { window.location.href = `/rutas/${f.id}` }}
            selector={(
              <div className="space-y-4">
                {/* Dos cosas del campo, que ya venían de antes:
                    · 48px de alto y no 40. Un `select` de 40 en un teléfono se
                      falla con el pulgar, y este abre la caja de OTRA persona.
                    · La explicación va DEBAJO. Arriba obligaba a leer dos líneas
                      antes de llegar a lo único que hay que hacer aquí. */}
                <div style={{
                  background: 'var(--cf-card)', border: '1px solid var(--cf-border)',
                  borderRadius: 'var(--cf-r-card)', padding: '16px 18px',
                  display: 'flex', flexDirection: 'column', gap: 10,
                }}>
                  <span style={{
                    fontSize: 10, fontWeight: 700, letterSpacing: '.1em',
                    textTransform: 'uppercase', color: 'var(--cf-ink-3)',
                  }}>Caja por cobrador</span>

                  <select
                    value={cajaRutaCobradorId}
                    onChange={(e) => setCajaRutaCobradorId(e.target.value)}
                    style={{
                      width: '100%', height: 48, borderRadius: 14, padding: '0 12px',
                      background: 'var(--cf-fill)', border: '1px solid var(--cf-border-strong)',
                      font: 'inherit', fontSize: 15, fontWeight: 600, color: 'var(--cf-ink)',
                      outline: 'none', cursor: 'pointer',
                    }}
                  >
                    <option value="">— Elige un cobrador —</option>
                    {cobradoresParaFiltro.map((c) => (
                      <option key={c.id} value={c.id}>{c.nombre}{c.inactivo ? ' (inactivo)' : ''}</option>
                    ))}
                  </select>

                  <span style={{ fontSize: 12, lineHeight: 1.45, color: 'var(--cf-ink-3)' }}>
                    Su caja del día: lo que prestó, lo que cobró, los seguros, el efectivo
                    y el capital de cada ruta, con todos sus movimientos.
                  </span>
                </div>

                {/* ⚠ EL DETALLE VA PEGADO A SU SELECTOR, no al final de la
                    pantalla. Si se quedara debajo de la lista, elegir un
                    cobrador no cambiaría nada de lo que se ve y habría que bajar
                    a buscarlo — el mismo problema una pieza más abajo. */}
                {cajaRutaLoading && <SkeletonCard />}
                {cajaRutaError && (
                  <div className="bg-[var(--cf-red-pill-bg)] border border-[color-mix(in_srgb,var(--cf-red-dark)_30%,transparent)] text-[var(--cf-red-dark)] text-sm rounded-[12px] px-4 py-3">
                    {cajaRutaError}
                  </div>
                )}
                {!cajaRutaLoading && !cajaRutaError && cajaRutaData && (
                  <>
                    <div className="flex items-center justify-between gap-2 px-1">
                      <p className="text-sm font-bold text-[var(--cf-ink)]">Caja de {cajaRutaData.cobrador?.nombre}</p>
                      {cajaRutaData.esRango ? null : (cajaRutaData.cerrado ? <Badge variant="green">Cerrado</Badge> : <Badge variant="yellow">Pendiente cierre</Badge>)}
                    </div>
                    <CajaCobradorDetalle data={cajaRutaData} onExplicar={setCifraExplicada} />
                    <Link
                      href={`/caja/cobrador/${cajaRutaCobradorId}?${periodo.modo === 'hoy' ? `fecha=${periodo.fecha || fechaSeleccionada}` : `desde=${periodo.desde}&hasta=${periodo.hasta}`}`}
                      className="block text-center text-xs font-semibold text-[var(--cf-gold)] hover:text-[var(--cf-gold-dark)] py-2 rounded-[12px] border border-[var(--cf-border)]"
                    >
                      Abrir en pantalla completa
                    </Link>
                  </>
                )}
              </div>
            )}
          />
        </div>
      )}

      {/* Cuadre del día: verificación del efectivo de cada cobrador (solo owner) */}
      {cajaTab === 'cuadre' && (
        <CuadreDia fecha={periodo.modo === 'hoy' ? (periodo.fecha || fechaSeleccionada) : (periodo.hasta || fechaSeleccionada)} abrirCobradorId={searchParams.get('cobrador')} />
      )}

      {/* Histórico acumulado del rango (7d / 30d / personalizado) — MISMA hero card */}
      {cajaTab === 'cobros' && periodo.modo !== 'hoy' && (
        <div className="space-y-4">
          {!rangoData ? (
            <Card><p className="text-sm text-[var(--cf-ink-3)]">Cargando…</p></Card>
          ) : (
            <>
              {/* ── EL EXTRACTO, TAMBIÉN EN 7 Y 30 DÍAS (T06-01) ──
                  El extracto sustituyó a los cinco mosaicos de colores… pero
                  solo en «hoy»: el bloque de arriba está condicionado a
                  `periodo.modo === 'hoy'`, así que al pulsar «7 días» reaparecía
                  el diseño viejo entero —degradado, orbe y mosaicos—. Reportado
                  con captura: «me sale con el diseño viejo».

                  Se reusa `CajaDia` en vez de arreglar `CajaResumen`: si no,
                  quedan dos formas de leer la misma cuenta y hay que mantener
                  las dos a la par. `CajaResumen` se queda sin usuarios.

                  ⚠ SIN APERTURA. En un día, «con lo que amaneciste» es el saldo
                  con el que se empieza. En un rango de siete no significa nada
                  —¿el de cuál de los siete?—, así que la cuenta del período son
                  solo sus tres sumandos y su neto. Por eso este bloque construye
                  sus líneas a mano y no reusa `lineasDeLaBanda`, que siempre
                  antepone la apertura. */}
              <CajaDia
                alto="auto"
                sinMargen
                fecha={`${rangoData.cantidadPagos} ${rangoData.cantidadPagos === 1 ? 'pago' : 'pagos'} en el período`}
                lineas={[
                  { id: 'recaudo', rotulo: 'Lo que entró', signo: 1, monto: rangoData.cobrado, texto: formatMoney(rangoData.cobrado) },
                  { id: 'desembolsos', rotulo: 'Lo que prestaste', signo: -1, monto: rangoData.prestado, texto: formatMoney(rangoData.prestado) },
                  { id: 'gastos', rotulo: 'Gastos', signo: -1, monto: rangoData.gastos, texto: formatMoney(rangoData.gastos) },
                ]}
                onExplicar={setCifraExplicada}
                saldo={formatMoney(rangoData.efectivoNeto)}
                rotuloSaldo="Neto del período"
                notaSaldo="lo que entró menos lo que salió"
                rotuloMovimientos="Pagos del período"
                movimientos={[]}
                totalMovimientos={rangoData.cantidadPagos}
              />

              {/* Los seguros van APARTE, no como una línea más de la cuenta: no
                  entran a la deuda ni se restan de lo que se entrega, así que no
                  son plata de la caja del período (17 oct 2026). Como cuarto
                  mosaico daban a entender que sumaban o restaban. */}
              {rangoData.seguros?.monto > 0 && (
                <Card>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--cf-ink-3)]">Seguros</p>
                      <p className="text-[12px] text-[var(--cf-ink-3)] mt-0.5">
                        {rangoData.seguros.cantidad} {rangoData.seguros.cantidad === 1 ? 'préstamo' : 'préstamos'} con seguro
                      </p>
                    </div>
                    <span className="cf-fig text-[17px] shrink-0" style={{ color: 'var(--cf-ink-2)' }}>
                      {formatMoney(rangoData.seguros.monto)}
                    </span>
                  </div>
                </Card>
              )}

              {/* Desglose por método de pago del período */}
              <DesgloseMetodoPago items={rangoData.desgloseMetodoPago} />

              {/* Lista inteligente: resumen por día */}
              {rangoData.porDia?.length > 0 && (
                <Card>
                  <p className="text-xs font-semibold text-[var(--cf-ink-3)] uppercase tracking-wide mb-3">Cobrado por día</p>
                  <div className="space-y-1.5">
                    {rangoData.porDia.map((d) => (
                      <div key={d.fecha} className="flex items-center justify-between gap-2 py-2 border-b border-[var(--cf-border)] last:border-0">
                        <p className="text-xs text-[var(--cf-ink)]">{d.fecha}</p>
                        <span className="text-sm font-semibold font-mono-display text-[var(--cf-green-dark)] shrink-0">+{formatMoney(d.cobrado)}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-[var(--cf-ink-3)] mt-2">{rangoData.cantidadPagos} pago{rangoData.cantidadPagos === 1 ? '' : 's'} en el período.</p>
                </Card>
              )}
            </>
          )}
        </div>
      )}

      {/* ── T06-05 · LA CAJA DEL DÍA EN ESCRITORIO ──
          El pie de la lámina: «en 1440px la caja actual gasta todo el ancho en un
          "$0" y cinco mosaicos, y deja los movimientos en un desplegable. Aquí el
          saldo y su desglose comparten una sola banda, los movimientos son una
          tabla, y el cierre de cobradores vive a la derecha — que es lo que el
          dueño mira a las siete de la tarde».

          El dueño lo dijo así: «los primeros contenedores de caja están muy
          angostos con el resto de los elementos».

          ⚠ MISMAS CIFRAS QUE EL MÓVIL. No se recalcula NADA aquí: recibe las
          mismas variables ya formateadas que recibe `CajaDia`. Es la pantalla
          donde se cuadra el día; dos vistas con dos cuentas propias es la forma
          de que un día no cuadren entre ellas.

          Se pinta por CSS —`hidden lg:block`— como el resto de la app. */}
      {cajaTab === 'cobros' && periodo.modo === 'hoy' && (
        <div className="hidden lg:block">
          {/* ⚠ SIN LA FECHA: LA DICE LA PASTILLA DE ARRIBA (E01).
          Con el selector nuevo, «miércoles, 5 de agosto» salía TRES veces en la
          misma pantalla —la pastilla, este subtítulo y el de escritorio—. Es el
          mismo problema que ya se resolvió aquí con los dos títulos: cada cosa
          se dice una vez.
          Cuando el periodo NO es un día suelto sí hace falta, porque entonces la
          pastilla enseña el rango y no una fecha. */}
          <CajaEscritorio
            fecha={periodo.modo === 'hoy' ? null : fechaLarga}
            saldo={formatMoney(disponibleHoy)}
            baseInicial={formatMoney(baseInicialDia)}
            cobrado={formatMoney(cobradoHoy)}
            cobradoDigital={stats.recogidaDigital ? formatMoney(Math.round(stats.recogidaDigital)) : null}
            prestado={formatMoney(prestadoHoy)}
            gastos={formatMoney(gastosHoy)}
            ajustes={formatMoney(ajustesDelDia)}
            lineas={banda ? banda.lineas.map((l) => ({ ...l, texto: formatMoney(l.monto), ...(l.seguroDescontado > 0 ? { textoSeguro: formatMoney(l.seguroDescontado) } : {}) })) : null}
            // Los subtotales de «Entra» y «Sale» se calculan dentro, y tienen
            // que escribirse igual que los renglones que suman.
            formatear={(n) => formatMoney(Math.round(n || 0))}
            onExplicar={setCifraExplicada}
            movimientos={movimientosTodos}
            totalMovimientos={cantidadPagosDia}
            onVerMovimientos={() => { window.location.href = '/actividad' }}
            onGasto={puedeReportarGastos ? () => setShowGasto(true) : undefined}
            onCerrarDia={irACerrarElDia}
            onReporte={() => setShowReporte(true)}
          />
        </div>
      )}

      {cajaTab === 'cobros' && periodo.modo === 'hoy' && <>
      {/* ── EL EXTRACTO DE T06-01 ──
          Sustituye al bloque CajaResumen, que era la formula repartida en CINCO
          MOSAICOS de colores: el saldo arriba en grande y debajo un mosaico por
          sumando —cobrado en verde, prestado en ambar, gastos en rojo, base
          inicial en azul, ajustes en verde—.

          El pie de la lamina: «la formula deja de ser cinco mosaicos de colores y
          se lee como un extracto: cada linea con su signo y el saldo abajo, en
          grande. Verde suma, rojo resta — el color por fin significa algo».

          Y ahi esta el defecto de fondo, que no era la estetica:

            · EL SALDO IBA ARRIBA y los sumandos abajo, asi que la cifra aparecia
              ANTES que la cuenta que la produce. Un extracto se lee al reves: las
              lineas y luego el total.
            · LOS COLORES ERAN DE MARCA, no del signo. «Prestado» iba en ambar y
              «gastos» en rojo siendo las dos restas, y «base inicial» en azul
              siendo un punto de partida. Cinco colores para dos operaciones.

          Los chips de rango y las pestañas «Caja del dia / Por ruta / Cuentas» se
          quedan como estan: son de la pagina, y son mas de lo que la lamina
          dibuja. Por eso no se le pasan `rangos` al componente — pintaria una
          segunda fila de chips diciendo lo mismo.

          LO QUE NO SE TOCA: el cierre del dia, los ajustes, los gastos, la
          reapertura, el desglose por cuenta y los modales. Solo lo que se ve. */}
      {/* El extracto de móvil se apaga en PC: ahí manda la banda de T06-05, que
          dice lo mismo pero en una sola fila. Los dos a la vez serían el saldo
          repetido dos veces en la misma pantalla. */}
      <div className="lg:hidden">
      {/* ⚠ SIN LA FECHA: LA DICE LA PASTILLA DE ARRIBA (E01).
          Con el selector nuevo, «miércoles, 5 de agosto» salía TRES veces en la
          misma pantalla —la pastilla, este subtítulo y el de escritorio—. Es el
          mismo problema que ya se resolvió aquí con los dos títulos: cada cosa
          se dice una vez.
          Cuando el periodo NO es un día suelto sí hace falta, porque entonces la
          pastilla enseña el rango y no una fecha. */}
      <CajaDia
        alto="auto"
        sinMargen
        fecha={periodo.modo === 'hoy' ? null : fechaLarga}
        rotuloMovimientos={fechaSeleccionada === getColombiaDateStr() ? undefined : 'Movimientos del día'}
        baseInicial={formatMoney(baseInicialDia)}
        cobrado={formatMoney(cobradoHoy)}
        cobradoDigital={stats.recogidaDigital ? formatMoney(Math.round(stats.recogidaDigital)) : null}
        lineas={banda ? banda.lineas.map((l) => ({ ...l, texto: formatMoney(l.monto), ...(l.seguroDescontado > 0 ? { textoSeguro: formatMoney(l.seguroDescontado) } : {}) })) : null}
        descuadre={descuadre}
        ajustesManuales={(stats.ajustesManuales ?? []).map((a) => ({ ...a, texto: formatMoney(a.monto) }))}
        onDeshacerAjuste={async (a) => {
          if (!confirm(`¿Deshacer la corrección de ${formatMoney(a.monto)}?\n\n${a.descripcion || ''}`)) return
          const r = await fetch(`/api/caja/ajustes?id=${a.id}`, { method: 'DELETE' })
            .then((x) => x.json()).catch(() => ({ error: 'No se pudo' }))
          if (r.error) { alert(r.error); return }
          alert(r.mensaje ?? 'Deshecho')
          // Se recarga la caja entera: el saldo, la banda y el aviso cambian a la vez.
          fetchData({ soft: true })
        }}
        onExplicar={setCifraExplicada}
        prestado={formatMoney(prestadoHoy)}
        gastos={formatMoney(gastosHoy)}
        ajustes={formatMoney(ajustesDelDia)}
        saldo={formatMoney(disponibleHoy)}
        movimientos={movimientosDelDia}
        totalMovimientos={cantidadPagosDia}
        onVerMovimientos={() => { window.location.href = '/actividad' }}
        onGasto={puedeReportarGastos ? () => setShowGasto(true) : undefined}
        onCerrarDia={irACerrarElDia}
        onReporte={() => setShowReporte(true)}
        sinTitulo
      />
      </div>

      {cantidadPagosFiltrados > 0 && pagosDiaCard}

      {/* ESTO NO ES EL PATRIMONIO, y llamarlo así fue un error mío.

          Lo puse como «Tu patrimonio · todo el dinero del negocio: lo que tienes
          en caja más lo que está prestado». No es eso: `cajaGeneral.saldoActual`
          es EL SALDO DEL LIBRO DE CAPITAL —lo que se ha metido y sacado del
          negocio a mano—, y el patrimonio de verdad lo calcula
          `calcularPatrimonio({ saldoPorCobrar, cajaDisponible })`, que es otro
          número: en esta cuenta, $24,9M contra $16,5M.

          Dos pantallas diciendo «patrimonio» con la misma definición escrita y
          cifras distintas es peor que no enseñar ninguna: la próxima vez que no
          cuadren, el dueño no sabe cuál creer. Aquí se llama por su nombre, y el
          patrimonio se queda donde de verdad está, en el panel. */}
      <div style={{
        background: 'var(--cf-card)', border: '1px solid var(--cf-border)',
        borderRadius: 'var(--cf-r-card)', padding: '18px 20px',
        display: 'flex', flexDirection: 'column', gap: 14,
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{
            fontSize: 10, fontWeight: 700, letterSpacing: '.09em',
            textTransform: 'uppercase', color: 'var(--cf-ink-3)',
          }}>Saldo del capital</span>
          <span className="cf-fig" style={{
            fontSize: 24, color: saldoGeneralActual >= 0 ? 'var(--cf-ink)' : 'var(--cf-red-dark)',
          }}>{formatMoney(saldoGeneralActual)}</span>
          <span style={{ fontSize: 12, color: 'var(--cf-ink-3)', lineHeight: 1.45 }}>
            {/* Decía «lo que has metido y sacado a mano», y es TODO el fondo: con
                cobros, préstamos y gastos (DETALLES-CAJA-Y-CAPITAL #6). */}
            Todo lo que el negocio tiene hoy fuera de la calle: lo que metiste y
            sacaste, más lo cobrado, menos lo prestado y los gastos. Tu patrimonio
            completo —esto más lo que está en la calle— está en el panel.
          </span>
        </div>

        {/* ── EL NEGATIVO, EXPLICADO DONDE SE VE ───────────────────────────
            Medido en producción: **107 de 253 negocios** tienen este saldo en
            negativo y hasta ahora no había NINGUNA explicación. Ven una cifra
            roja de millones y lo único que pueden pensar es que el sistema les
            perdió la plata.

            No es un fallo de cuentas —los 253 cuadran al peso con la fórmula de
            `lib/capital.js`— sino que:
              · 98 de 107 nunca registraron su capital inicial
              · 100 de 107 prestaron ANTES de meter plata al sistema
              · **106 de 107** se explican enteros por la cartera viva: lo que
                «falta» es menos de lo que tienen prestado

            La bolsa arranca en cero y cada préstamo la baja. En ámbar, no en
            rojo: es un dato que falta, no una pérdida. */}
        {saldoGeneralActual < 0 && (
          <div style={{
            background: 'var(--cf-gold-tint)', border: '1px solid var(--cf-gold-border)',
            borderRadius: 12, padding: '11px 13px',
          }}>
            <p style={{ margin: 0, fontSize: 12, fontWeight: 700, color: 'var(--cf-gold-dark)' }}>
              Falta registrar con cuánto empezaste
            </p>
            <p style={{ margin: '4px 0 0', fontSize: 11.5, lineHeight: 1.45, color: 'var(--cf-ink-2)' }}>
              Sale en negativo porque empezaste a prestar antes de decirle al sistema
              con cuánta plata contabas: arranca en cero y cada préstamo resta.{' '}
              <strong style={{ color: 'var(--cf-ink)' }}>Tu plata no se perdió</strong>, está
              en la calle. Regístrala con <strong>Ajustar saldo</strong> y la cifra queda al día.
            </p>
          </div>
        )}

        <div style={{
          display: 'flex', alignItems: 'center', gap: 10,
          paddingTop: 13, borderTop: '1px solid var(--cf-hairline)',
        }}>
          <button
            type="button"
            onClick={() => { setShowAjusteCaja(true); setErrorAjuste(''); setAjusteTipo(null) }}
            style={{
              height: 40, padding: '0 15px', borderRadius: 12, flex: 'none', cursor: 'pointer',
              background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
              font: 'inherit', fontSize: 13.5, fontWeight: 700, color: 'var(--cf-ink)',
            }}
          >Ajustar saldo</button>
          <Link href="/capital#movimientos" style={{
            font: 'inherit', fontSize: 13, fontWeight: 700, color: 'var(--cf-gold-dark)',
            textDecoration: 'none', flex: 'none',
          }}>Ver movimientos</Link>
        </div>
      </div>

      {/* #8 · Ritual de Cierre de Día en 3 pasos + acceso directo al Resumen (solo dueño, hoy). */}
      {esOwner && periodo.modo === 'hoy' && diasAtrasSeleccion === 0 && (
        <RitualCierreDia
          cobradores={cobradores}
          gastosPendientes={(cajaData?.gastos || []).filter(g => g.estado === 'pendiente').length}
          gastosHoy={gastosHoy}
          cobradoHoy={cobradoHoy}
          cantidadPagosDia={cantidadPagosDia}
          cierreOwner={cierres.find(c => c.cobradorId === ownerId) || null}
          mostrarCierreOwner={cobradores.length === 0 || pagosDelDia.some(p => p.cobradorId === ownerId) || cierres.some(c => c.cobradorId === ownerId)}
          formatear={(n) => formatMoney(Math.round(n || 0))}
          onIrCuadre={() => setCajaTab('cuadre')}
          onIrGastos={() => router.push('/gastos')}
          onIrCierre={irACerrarElDia}
        />
      )}

      {/* Mi cierre del dia (owner): aparece si el owner no tiene cobradores
          o si el mismo registro pagos hoy (caso owner mixto). */}
      {esOwner && ownerId && (() => {
        const cierreOwner = cierres.find(c => c.cobradorId === ownerId) || null
        const ownerHaceCobros = pagosDelDia.some(p => p.cobradorId === ownerId)
        const ownerSinCobradores = cobradores.length === 0
        const debeMostrar = ownerSinCobradores || ownerHaceCobros || !!cierreOwner
        if (!debeMostrar) return null

        const recaudadoOwner = pagosDelDia
          .filter(p => p.cobradorId === ownerId)
          .reduce((acc, p) => acc + (p.montoPagado || 0), 0)
        // «Efectivo en caja» se propone solo con lo cobrado en billetes (#4).
        const efectivoOwner = efectivoOwnerDia
        const mostrarFormulario = !cierreOwner || modoAjusteCierre

        return (
          <>
          {/* La primera vez que cierra, el video antes de contar la plata (Adenda 6, D). */}
          {!cierreOwner && <AvisoPrimeraVez nombre="cierreDueno" style={{ marginBottom: 12 }} />}
          {/* `id` para que «Reabrir un cierre» traiga la vista hasta aquí:
             encender el modo y no moverse se lee como un botón roto. */}
          <Card id="cf-cierre-owner">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold text-[var(--cf-ink-3)] uppercase tracking-wide">
                Mi cierre del día
              </p>
              {cierreOwner && !modoAjusteCierre && (
                <Badge variant="green">Cerrado</Badge>
              )}
            </div>

            {cierreOwner && !modoAjusteCierre ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-[12px] bg-[var(--cf-card)] border border-[var(--cf-border)] p-3">
                    {/* ⚠ «RECAUDADO» Y «SALDO FINAL» NO ERAN ESO (DETALLES-CAJA #3).
                        La primera es lo que CONTASTE al cerrar, y la segunda le
                        restaba otra vez gastos y préstamos: «Saldo final −$672.000»
                        un día con la caja en $3.313.000. Ahora: lo contado, y lo
                        cobrado ese día para compararlo. */}
                    <p className="text-[10px] text-[var(--cf-ink-3)] uppercase tracking-wide">Contaste</p>
                    <p className="text-lg font-bold font-mono-display text-[var(--cf-ink)] mt-0.5">
                      {formatMoney(cierreOwner.totalRecogido)}
                    </p>
                  </div>
                  <div className="rounded-[12px] bg-[var(--cf-card)] border border-[var(--cf-border)] p-3">
                    <p className="text-[10px] text-[var(--cf-ink-3)] uppercase tracking-wide">Cobraste ese día</p>
                    <p className="text-lg font-bold font-mono-display mt-0.5" style={{ color: 'var(--cf-green-dark)' }}>
                      {formatMoney(Math.round(recaudadoOwner))}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div className="rounded-[8px] bg-[var(--cf-card)] border border-[var(--cf-border)] p-2">
                    <p className="text-[var(--cf-ink-3)] uppercase tracking-wide text-[10px]">Tocaba cobrar</p>
                    <p className="font-semibold font-mono-display text-[var(--cf-ink)]">{formatMoney(cierreOwner.totalEsperado)}</p>
                  </div>
                  <div className="rounded-[8px] bg-[var(--cf-card)] border border-[var(--cf-border)] p-2">
                    <p className="text-[var(--cf-ink-3)] uppercase tracking-wide text-[10px]">Gastos</p>
                    <p className="font-semibold font-mono-display text-[var(--cf-red-dark)]">{formatMoney(cierreOwner.totalGastos || 0)}</p>
                  </div>
                  <div className="rounded-[8px] bg-[var(--cf-card)] border border-[var(--cf-border)] p-2">
                    <p className="text-[var(--cf-ink-3)] uppercase tracking-wide text-[10px]">Prestado</p>
                    <p className="font-semibold font-mono-display text-[var(--cf-gold-dark)]">{formatMoney(cierreOwner.totalDesembolsado || 0)}</p>
                  </div>
                </div>
                <p className="text-[10px] text-[var(--cf-ink-3)] text-center">
                  Cerrado {fmtHora(cierreOwner.createdAt)}
                </p>
                {/* DOS SALIDAS DISTINTAS, DICHAS CON SU NOMBRE. «Reabrir y ajustar»
                    corrige la cifra de un cierre que se queda; «Deshacer el cierre»
                    lo quita entero. La segunda solo existe HOY: lo de ayer ya se
                    contó, eso se corrige, no se borra. */}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={reabrirCierreOwner}
                    className="flex-1 h-11 rounded-[12px] text-[13px] font-semibold border transition-colors"
                    style={{ borderColor: 'var(--cf-border-strong)', color: 'var(--cf-ink-2)', background: 'var(--cf-card)' }}
                  >
                    Reabrir y ajustar
                  </button>
                  {diasAtrasSeleccion === 0 && (
                    <button
                      type="button"
                      onClick={deshacerCierreDeHoy}
                      disabled={deshaciendo}
                      className="flex-1 h-11 rounded-[12px] text-[13px] font-semibold border transition-colors disabled:opacity-50"
                      style={deshacerArmado
                        ? { borderColor: 'var(--cf-red-dark)', color: 'var(--cf-card)', background: 'var(--cf-red-dark)' }
                        : { borderColor: 'var(--cf-border-strong)', color: 'var(--cf-red-dark)', background: 'var(--cf-card)' }}
                    >
                      {deshacerArmado ? 'Toca otra vez para deshacer' : 'Deshacer el cierre'}
                    </button>
                  )}
                </div>
                {errorCaja && <p className="text-xs text-[var(--cf-red-dark)] text-center">{errorCaja}</p>}
              </div>
            ) : (
              <form
                /* En el teléfono el día se cierra DESLIZANDO: el «Ir» del teclado
                   no puede cerrarlo por su cuenta. */
                onSubmit={(e) => { if (tactil && !cierreOwner) { e.preventDefault(); return } registrarCierre(e) }}
                className="space-y-3"
              >
                {!cierreOwner && (
                  <div className="rounded-[12px] bg-[var(--cf-card)] border border-[var(--cf-border)] p-3">
                    <p className="text-[10px] text-[var(--cf-ink-3)] uppercase tracking-wide">Recaudo del día</p>
                    <p className="text-2xl font-bold font-mono-display text-[var(--cf-ink)] mt-0.5">
                      {formatMoney(Math.round(recaudadoOwner))}
                    </p>
                    <p className="text-[10px] text-[var(--cf-ink-3)] mt-1">
                      {Math.round(efectivoOwner) !== Math.round(recaudadoOwner)
                        ? `Total de cobros registrados hoy. De eso, ${formatMoney(Math.round(efectivoOwner))} en efectivo; lo demás entró a la cuenta.`
                        : 'Total de cobros registrados hoy. Ajusta si el efectivo entregado es distinto.'}
                    </p>
                  </div>
                )}
                <div>
                  <label className="text-[13px] font-semibold text-[var(--cf-ink-2)] mb-1 block">
                    Total entregado (efectivo en caja)
                  </label>
                  <MoneyInput
                    value={totalRecogido}
                    onChange={(e) => setTotalRecogido(e.target.value)}
                    placeholder={String(Math.round(efectivoOwner))}
                  />
                </div>
                {errorCaja && (
                  <p className="text-xs text-[var(--cf-red-dark)]">{errorCaja}</p>
                )}
                {/* ── CERRAR EL DÍA SE DESLIZA, TAMBIÉN AQUÍ ──
                    El cobrador ya entregaba su caja deslizando; la del dueño era
                    un botón de un toque: «no hay ningún tipo de confirmación y se
                    va derecho». Mismo gesto en los dos sitios. Corregir la cifra
                    de un cierre ya hecho sigue con botón: no cierra nada. */}
                {tactil && !cierreOwner && (
                  <DeslizarParaConfirmar
                    texto="Desliza para cerrar el día"
                    cifra={formatMoney(totalRecogido === '' ? Math.round(efectivoOwner) : Number(totalRecogido))}
                    confirmando={guardando}
                    onConfirmar={() => registrarCierre({ preventDefault() {} })}
                  />
                )}
                <div className="flex gap-2" style={tactil && !cierreOwner ? { display: 'none' } : undefined}>
                  <button
                    type="submit"
                    disabled={guardando}
                    className="flex-1 py-2.5 rounded-[12px] text-sm font-semibold transition-colors disabled:opacity-50"
                    style={{ background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)' }}
                  >
                    {guardando ? 'Cerrando...' : (cierreOwner ? 'Guardar ajuste' : 'Cerrar día')}
                  </button>
                  {modoAjusteCierre && (
                    <button
                      type="button"
                      onClick={() => { setModoAjusteCierre(false); setTotalRecogido(''); setErrorCaja('') }}
                      className="px-4 py-2.5 rounded-[12px] text-sm font-semibold border"
                      style={{ borderColor: 'var(--cf-border)', color: 'var(--cf-ink-3)' }}
                    >
                      Cancelar
                    </button>
                  )}
                </div>
                {exito && (
                  <p className="text-xs text-[var(--cf-green-dark)] text-center">Cierre registrado.</p>
                )}
              </form>
            )}
          </Card>
          </>
        )
      })()}

      {/* Historial de cierres del owner (colapsable) */}
      {esOwner && ownerId && (
        <Card>
          <button
            type="button"
            onClick={toggleHistorial}
            className="w-full flex items-center justify-between text-left"
            aria-expanded={historialAbierto}
          >
            <span className="text-xs font-semibold text-[var(--cf-ink-3)] uppercase tracking-wide">
              Historial de cierres
            </span>
            <svg
              width="14" height="14" viewBox="0 0 20 20" fill="currentColor"
              aria-hidden="true"
              style={{
                color: 'var(--cf-ink-3)',
                transform: historialAbierto ? 'rotate(90deg)' : 'rotate(0deg)',
                transition: 'transform 150ms ease',
              }}
            >
              <path fillRule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clipRule="evenodd" />
            </svg>
          </button>
          {historialAbierto && (
            <div className="mt-3 space-y-1.5">
              {historialCargando && (
                <p className="text-xs text-[var(--cf-ink-3)] text-center py-2">Cargando...</p>
              )}
              {!historialCargando && historial && historial.length === 0 && (
                <p className="text-xs text-[var(--cf-ink-3)] text-center py-2">Aun no hay cierres registrados.</p>
              )}
              {!historialCargando && historial && historial.length > 0 && historial.map((c) => {
                const esActual = c.fecha?.slice(0, 10) === fechaSeleccionada
                return (
                  <button
                    key={c.id}
                    type="button"
                    // Por la misma puerta que las flechas: cambiaba el día cargado y
                    // no la fecha de arriba, ni la de Cuadre (DETALLES-CAJA-Y-CAPITAL #18).
                    onClick={() => handlePeriodoChange({ modo: 'hoy', fecha: c.fecha.slice(0, 10) })}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] border text-left transition-colors"
                    style={{
                      background: esActual ? 'color-mix(in srgb, var(--cf-gold) 10%, transparent)' : 'transparent',
                      borderColor: esActual ? 'color-mix(in srgb, var(--cf-gold) 40%, transparent)' : 'var(--cf-border)',
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-semibold text-[var(--cf-ink)] tabular-nums">
                        {fmtFecha(c.fecha)}
                      </span>
                      {/* Salía «−$470.000» suelto y en ROJO junto a la fecha. Es lo
                          entregado menos lo que TOCABA COBRAR ese día —clientes que
                          no pagaron—, no plata que le falte al cobrador: en rojo y
                          sin nombre se leía como un faltante. Con su nombre y sin
                          color; el faltante de verdad es el del cuadre. */}
                      {c.diferencia !== 0 && (
                        <span className="text-[10px] tabular-nums" style={{ color: 'var(--cf-ink-3)' }}>
                          {formatMoney(Math.abs(c.diferencia))} {c.diferencia < 0 ? 'menos de lo que tocaba' : 'más de lo que tocaba'}
                        </span>
                      )}
                    </div>
                    {/* Lo ENTREGADO. Era `saldoRealCaja`, que restaba otra vez lo
                        prestado y los gastos a algo que ya venía neto (N1/N2). */}
                    <span className="text-xs font-bold font-mono-display tabular-nums" style={{ color: 'var(--cf-green-dark)' }}>
                      {formatMoney(c.totalRecogido)}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </Card>
      )}

      {/* Cobradores: solo visible si hay al menos uno (cuando no hay, el owner ya
          ve "Mi cierre del dia" arriba y esta seccion no aporta nada). */}
      {cobradoresTotal > 0 && (
      <div className="rounded-[20px] overflow-hidden cf-card-shadow" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
        <div className="px-4 py-3 flex items-center justify-between" style={{ borderBottom: '1px solid var(--cf-border)' }}>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0" style={{ background: 'color-mix(in srgb, var(--cf-ink-2) 15%, transparent)', color: 'var(--cf-ink-2)' }}>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
              </svg>
            </div>
            <h2 className="text-[15px] font-semibold" style={{ color: 'var(--cf-ink-3)' }}>Cobradores</h2>
          </div>
          <span className="text-[11px] font-mono-display px-2 py-0.5 rounded-md" style={{
            background: cobradoresCerrados === cobradoresTotal
              ? 'color-mix(in srgb, var(--cf-green-dark) 12%, transparent)'
              : 'color-mix(in srgb, var(--cf-gold) 12%, transparent)',
            color: cobradoresCerrados === cobradoresTotal ? 'var(--cf-green-dark)' : 'var(--cf-gold)',
          }}>
            {cobradoresCerrados}/{cobradoresTotal} cerraron
          </span>
        </div>

        <div className="px-4 py-3">
        {cobradoresTotal > 0 && (pendientesConRecaudo > 0 || pendientesSinMovimiento > 0) && (
          <div className="mb-3 text-[11px] space-y-1">
            {pendientesConRecaudo > 0 && (
              <p className="text-[var(--cf-gold)]">
                {pendientesConRecaudo} cobrador{pendientesConRecaudo === 1 ? '' : 'es'} con cobrado registrado pendiente de cierre.
              </p>
            )}
            {pendientesSinMovimiento > 0 && (
              <p className="text-[var(--cf-ink-3)]">
                {pendientesSinMovimiento} cobrador{pendientesSinMovimiento === 1 ? '' : 'es'} sin pagos ni cierre hoy.
              </p>
            )}
          </div>
        )}

        {cobradoresTotal === 0 ? (
          <EmptyState
            pose="busca"
            titulo="No hay cobradores activos"
            hint="Agrega cobradores a tu equipo para ver su actividad."
            size={64}
          />
        ) : (
          <div className="space-y-2">
            {cobradores.map((c) => {
              const cierre = c.cierre
              const recaudadoDiaCobrador = Math.round(c.recaudadoDia || 0)
              const porCobrarCobrador = Math.max(0, Math.round((cierre?.totalEsperado || 0) - recaudadoDiaCobrador))
              const esperadoDiaCobrador = Math.round(c.esperadoDia || 0)
              const sugeridoCierre = Math.round(c.sugeridoCierre || 0)
              const cierreDesembolsado = Math.round(cierre?.totalDesembolsado || 0)
              // Lo que el sistema decía que tenía en la mano al cerrar (N1); null en los viejos.
              const cierreEnLaMano = cierre?.enLaManoSistema ?? null

              /* EL COTEO, sin entrar a cada ruta: «entre 10 rutas, 9 rutas […] se
                 quema tiempo uno» (PRESTA MIL, 9 oct 2026). Lo cobrado menos los
                 abonos de quien renovó hoy; no toca ninguna otra cifra. Ver
                 `lib/dinero/coteo.js`. */
              const filaCoteo = c.coteo ? (
                <div className="flex items-baseline justify-between gap-3 mt-2 px-1">
                  <span className="min-w-0">
                    <span className="block text-[12px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>Coteo</span>
                    <span className="block text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>
                      {c.coteo.abonosAlRenovar > 0
                        ? `Cobró ${formatMoney(c.coteo.cobrado)} − abonos al renovar ${formatMoney(c.coteo.abonosAlRenovar)}`
                        : 'Nadie abonó al renovar: es lo que cobró'}
                    </span>
                  </span>
                  <span className="text-[15px] font-bold font-mono-display shrink-0" style={{ color: 'var(--cf-ink)' }}>
                    {formatMoney(c.coteo.monto)}
                  </span>
                </div>
              ) : null

              const expandido = !!cobradorExpandido[c.id]
              const toggleExpand = () => setCobradorExpandido((prev) => ({ ...prev, [c.id]: !prev[c.id] }))

              // El detalle completo (prestado/cobrado/seguros/efectivo/capital + movimientos)
              // vive ahora en la pestaña "Caja por ruta". Aquí solo dejamos un acceso directo.
              const detalleCobrador = (
                <div className="border-t border-[var(--cf-border)] pt-3 mt-1">
                  <button
                    type="button"
                    onClick={() => { setCajaRutaCobradorId(c.id); setCajaTab('porruta') }}
                    className="w-full text-[12px] font-semibold text-[var(--cf-gold)] hover:text-[var(--cf-gold-dark)] flex items-center justify-center gap-1 py-2 rounded-[12px] border border-[var(--cf-border)]"
                  >
                    Ver caja por ruta de {c.nombre}
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>
              )

              return (
                <div key={c.id} className="bg-[var(--cf-card)] border border-[var(--cf-border)] rounded-[12px] p-3">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-sm font-semibold text-[var(--cf-ink)]">{c.nombre}</span>
                    {c.cerrado ? (
                      cierre?.reabiertoEn
                        ? <Badge variant="yellow">Reabierta</Badge>
                        : cierre?.solicitudReaperturaEn
                          ? <Badge variant="yellow">Solicitud pendiente</Badge>
                          : <Badge variant="green">Cerrado</Badge>
                    ) : (
                      <Badge variant="yellow">Pendiente cierre</Badge>
                    )}
                  </div>
                  {cierre?.reabiertoEn && (
                    <p className="text-[11px] mb-2" style={{ color: 'var(--cf-ink-3)' }}>
                      Reabierta por {cierre.reabiertoPor?.nombre || '—'}
                    </p>
                  )}
                  {!cierre?.reabiertoEn && cierre?.solicitudReaperturaEn && (
                    <div className="mb-2 p-2 rounded-[12px]" style={{ background: 'var(--cf-gold-tint)', border: '1px solid color-mix(in srgb, var(--cf-gold-dark) 30%, transparent)' }}>
                      <p className="text-[11px] mb-2" style={{ color: 'var(--cf-gold-dark)' }}>
                        {cierre.solicitudReaperturaPor?.nombre || c.nombre} solicita reabrir su caja para seguir cobrando
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => aprobarReapertura(cierre.id)}
                          disabled={procesandoSolicitud === cierre.id}
                          className="text-[11px] font-semibold px-2.5 py-1 rounded-full transition-colors disabled:opacity-50"
                          style={{ color: 'var(--cf-ink)', background: 'var(--cf-green-dark)' }}
                        >
                          Aprobar
                        </button>
                        <button
                          type="button"
                          onClick={() => rechazarReapertura(cierre.id)}
                          disabled={procesandoSolicitud === cierre.id}
                          className="text-[11px] font-semibold px-2.5 py-1 rounded-full transition-colors disabled:opacity-50"
                          style={{ color: 'var(--cf-ink-3)', background: 'var(--cf-fill)' }}
                        >
                          Rechazar
                        </button>
                      </div>
                    </div>
                  )}

                  {cierre ? (
                    <>
                      {/* Resumen siempre visible: 2 números grandes */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-[12px] bg-[var(--cf-card)] border border-[var(--cf-border)] p-2.5">
                          <p className="text-[10px] text-[var(--cf-ink-3)] uppercase tracking-wide">Entregado</p>
                          <p className="text-lg font-bold font-mono-display text-[var(--cf-ink)] mt-0.5">{formatMoney(cierre.totalRecogido)}</p>
                        </div>
                        <div className="rounded-[12px] bg-[var(--cf-card)] border border-[var(--cf-border)] p-2.5">
                          {/* Lo mismo que dice la caja del COBRADOR, que es la que manda:
                              lo que tocaba menos TODO lo cobrado, sin rojo. Era
                              «Diferencia −$112.300» en rojo (entregado − lo que tocaba)
                              con un faltante real de $5.000 (DETALLES-CAJA-Y-CAPITAL #12).
                              El faltante de verdad se ve en «Cuadre». */}
                          <p className="text-[10px] text-[var(--cf-ink-3)] uppercase tracking-wide">{porCobrarCobrador > 0 ? 'Quedó por cobrar' : 'Cobró todo'}</p>
                          <p className="text-lg font-bold font-mono-display mt-0.5" style={{ color: porCobrarCobrador > 0 ? 'var(--cf-ink)' : 'var(--cf-green-dark)' }}>
                            {formatMoney(porCobrarCobrador > 0 ? porCobrarCobrador : recaudadoDiaCobrador)}
                          </p>
                        </div>
                      </div>
                      {filaCoteo}

                      {expandido && (
                        <div className="space-y-3 mt-3">
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            <div className="rounded-[12px] bg-[var(--cf-card)] border border-[var(--cf-border)] p-2">
                              <p className="text-[10px] text-[var(--cf-ink-3)] uppercase tracking-wide">Tocaba cobrar</p>
                              <p className="text-sm font-semibold font-mono-display text-[var(--cf-ink)]">{formatMoney(cierre.totalEsperado)}</p>
                            </div>
                            <div className="rounded-[12px] bg-[var(--cf-card)] border border-[var(--cf-border)] p-2">
                              <p className="text-[10px] text-[var(--cf-ink-3)] uppercase tracking-wide">Gastos</p>
                              <p className="text-sm font-semibold font-mono-display text-[var(--cf-red-dark)]">{formatMoney(cierre.totalGastos || 0)}</p>
                            </div>
                            <div className="rounded-[12px] bg-[var(--cf-card)] border border-[var(--cf-border)] p-2">
                              <p className="text-[10px] text-[var(--cf-ink-3)] uppercase tracking-wide">Prestado hoy</p>
                              <p className="text-sm font-semibold font-mono-display text-[var(--cf-gold-dark)]">{cierreDesembolsado > 0 ? '-' : ''}{formatMoney(cierreDesembolsado)}</p>
                            </div>
                            {cierreEnLaMano != null && (
                              <div className="rounded-[12px] bg-[var(--cf-card)] border border-[var(--cf-border)] p-2">
                                <p className="text-[10px] text-[var(--cf-ink-3)] uppercase tracking-wide">Tenía en la mano</p>
                                <p className="text-sm font-semibold font-mono-display" style={{ color: cierreEnLaMano >= 0 ? 'var(--cf-ink-2)' : 'var(--cf-red-dark)' }}>
                                  {formatMoney(cierreEnLaMano)}
                                </p>
                              </div>
                            )}
                          </div>

                          <div className="text-xs text-[var(--cf-ink-3)] border-t border-[var(--cf-border)] pt-2">
                            Cobrado registrado en pagos: <span className="text-[var(--cf-green-dark)] font-semibold">{formatMoney(recaudadoDiaCobrador)}</span>
                            {/* ⚠ LO QUE FALTÓ ES CONTRA LO QUE TENÍA EN LA MANO, no contra
                                todo lo cobrado (DETALLES-CAJA-Y-CAPITAL #42). Decía
                                «diferencia vs cierre: +$32.000» comparando $92.000
                                —con los $24.200 de Nequi— contra los billetes que
                                entregó; lo que faltó fueron $7.800, como en el Cuadre.
                                Sin `enLaManoSistema` (cierres viejos) no se compara. */}
                            {/* La misma resta que la ruta y la insignia del Inicio
                                (`diferenciaDelCierre`): ya cuadrado, manda lo que contó
                                el dueño, no lo que dijo el cobrador. */}
                            {cierre && (() => {
                              const { tenia, entrego, dif } = diferenciaDelCierre(cierre)
                              if (tenia == null || dif == null) return null
                              return (
                                <span className="block mt-1" style={{ color: dif === 0 ? 'var(--cf-green-dark)' : 'var(--cf-gold-dark)' }}>
                                  Tenía en la mano {formatMoney(tenia)} · entregó {formatMoney(entrego)} ·{' '}
                                  {dif === 0 ? 'cuadró' : dif < 0 ? `faltaron ${formatMoney(-dif)}` : `sobraron ${formatMoney(dif)}`}
                                </span>
                              )
                            })()}
                          </div>

                          {detalleCobrador}
                        </div>
                      )}

                      <div className="flex items-center gap-2 mt-2">
                        <button
                          onClick={toggleExpand}
                          className="flex-1 text-[11px] text-[var(--cf-ink-3)] hover:text-[var(--cf-ink)] flex items-center justify-center gap-1 py-1"
                        >
                          {expandido ? 'Ocultar detalle' : 'Ver detalle'}
                          <svg className={`w-3 h-3 transition-transform ${expandido ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>
                        <button
                          onClick={() => abrirEditCierreCobrador(c, cierre)}
                          className="text-[11px] font-semibold text-[var(--cf-gold)] hover:text-[var(--cf-gold-dark)] py-1 px-2"
                        >
                          Corregir cierre
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-2">
                      {recaudadoDiaCobrador > 0 ? (
                        <>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="rounded-[12px] bg-[var(--cf-card)] border border-[var(--cf-border)] p-2.5">
                              <p className="text-[10px] text-[var(--cf-ink-3)] uppercase tracking-wide">Cobrado</p>
                              <p className="text-lg font-bold font-mono-display text-[var(--cf-green-dark)] mt-0.5">{formatMoney(recaudadoDiaCobrador)}</p>
                            </div>
                            <div className="rounded-[12px] bg-[var(--cf-card)] border border-[var(--cf-border)] p-2.5">
                              <p className="text-[10px] text-[var(--cf-ink-3)] uppercase tracking-wide">Sugerido cierre</p>
                              <p className="text-lg font-bold font-mono-display text-[var(--cf-gold)] mt-0.5">{formatMoney(sugeridoCierre)}</p>
                            </div>
                          </div>
                          {filaCoteo}

                          {expandido && (
                            <>
                              <div className="rounded-[12px] bg-[var(--cf-card)] border border-[var(--cf-border)] p-2 mt-2">
                                <p className="text-[10px] text-[var(--cf-ink-3)] uppercase tracking-wide">Esperado ruta</p>
                                <p className="text-sm font-semibold font-mono-display text-[var(--cf-ink)]">{formatMoney(esperadoDiaCobrador)}</p>
                              </div>
                              {detalleCobrador}
                            </>
                          )}

                          <p className="text-[11px] text-[var(--cf-gold)]">Falta confirmación manual del cobrador para cerrar caja.</p>

                          <button
                            onClick={toggleExpand}
                            className="w-full text-[11px] text-[var(--cf-ink-3)] hover:text-[var(--cf-ink)] flex items-center justify-center gap-1 py-1"
                          >
                            {expandido ? 'Ocultar detalle' : 'Ver detalle'}
                            <svg className={`w-3 h-3 transition-transform ${expandido ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                            </svg>
                          </button>
                        </>
                      ) : (
                        <EmptyState
                          pose="vacia"
                          titulo="Sin pagos registrados"
                          hint="Los pagos aparecerán aquí cuando tus cobradores cobren."
                          size={64}
                        />
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
        </div>
      </div>
      )}

      </>}

      <ReportarGasto
        open={showGasto}
        onClose={() => setShowGasto(false)}
        onSuccess={fetchData}
        fecha={fechaSeleccionada}
      />

      <Modal
        open={showAjusteCaja}
        onClose={() => {
          setShowAjusteCaja(false)
          setErrorAjuste('')
          setAjusteTipo(null)
        }}
        title="Movimiento de plata"
      >
        <form onSubmit={registrarAjusteCaja} className="space-y-4">
          <p className="text-xs text-[var(--cf-ink-3)] leading-snug">
            Plata que entra o sale del negocio sin ser un cobro ni un préstamo. También
            sirve para corregir la caja cuando no cuadra.
          </p>

          <p className="text-[11px] text-[var(--cf-ink-2)] leading-snug">
            Este movimiento se registrará con fecha: <span className="text-[var(--cf-ink)] font-medium">{fmtFecha(fechaSeleccionada)}</span>
          </p>

          {fechaSeleccionada !== hoyColombia && (
            <p className="text-[11px] text-[var(--cf-gold)] leading-snug">
              Este movimiento impacta el saldo general acumulado desde el momento en que se registra.
            </p>
          )}

          <div>
            <label className="text-[13px] font-semibold block text-[var(--cf-ink-2)] mb-1.5">
              ¿Qué pasó con esa plata?
            </label>
            {/* Cuatro palabras en vez de «Ingreso / Egreso». Ver
                MOVIMIENTOS_MANUALES: sin esto no había forma de decir «saqué
                plata del negocio», y Oswaldo acabó registrándolo como gasto. */}
            <div className="grid grid-cols-2 gap-2">
              {MOVIMIENTOS_MANUALES.map((m) => {
                const puesto = ajusteTipo?.id === m.id
                const color = m.entra ? 'green' : 'red'
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setAjusteTipo(m)}
                    className="rounded-[12px] border px-3 py-2 text-left transition-all"
                    style={{
                      background: puesto ? `var(--cf-${color}-pill-bg)` : 'var(--cf-card)',
                      borderColor: puesto
                        ? `color-mix(in srgb, var(--cf-${color}-dark) 35%, transparent)`
                        : 'var(--cf-border)',
                    }}
                  >
                    <span className="block text-sm font-semibold"
                      style={{ color: puesto ? `var(--cf-${color}-dark)` : 'var(--cf-ink)' }}>
                      {m.rotulo}
                    </span>
                    <span className="block text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>
                      {m.pista}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <MoneyInput
            label="Monto (COP)"
            placeholder="Ej: 85.000"
            value={ajusteMonto}
            onChange={(e) => setAjusteMonto(e.target.value)}
          />

          <div>
            <label className="text-[13px] font-semibold block text-[var(--cf-ink-2)] mb-1.5">
              Descripción
            </label>
            <textarea
              rows={2}
              placeholder="Ej: Ajuste por sobrante de cierre anterior"
              value={ajusteDescripcion}
              onChange={(e) => setAjusteDescripcion(e.target.value)}
              className="w-full rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-card)] px-3 py-2.5 text-sm text-[var(--cf-ink)] placeholder-[var(--cf-ink-3)] focus:outline-none focus:border-[var(--cf-gold)] focus:ring-1 focus:ring-[color-mix(in_srgb,var(--cf-gold)_30%,transparent)] transition-all resize-none"
            />
          </div>

          {errorAjuste && (
            <p className="text-sm text-[var(--cf-red-dark)]">{errorAjuste}</p>
          )}

          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setShowAjusteCaja(false)
                setErrorAjuste('')
                setAjusteTipo(null)
              }}
              className="flex-1"
            >
              Cancelar
            </Button>
            <Button type="submit" loading={guardandoAjuste} className="flex-1">
              Guardar movimiento
            </Button>
          </div>
        </form>
      </Modal>

      {/* Owner: corregir cierre de un cobrador */}
      <Modal
        open={!!editCobrador}
        onClose={() => { setEditCobrador(null); setEditError('') }}
        title={`Corregir cierre — ${editCobrador?.nombre ?? ''}`}
      >
        <form onSubmit={guardarEditCierreCobrador} className="space-y-4">
          <p className="text-xs text-[var(--cf-ink-3)] leading-snug">
            Corrige el total entregado por el cobrador para el día {fmtFecha(fechaSeleccionada)}. Queda registrado quién hizo la corrección.
          </p>
          <MoneyInput
            label="Total entregado"
            value={editMonto}
            onChange={(e) => setEditMonto(e.target.value)}
          />
          {editError && <p className="text-sm text-[var(--cf-red-dark)]">{editError}</p>}
          <div className="flex gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => { setEditCobrador(null); setEditError('') }} className="flex-1">
              Cancelar
            </Button>
            <Button type="submit" loading={editGuardando} className="flex-1">
              Guardar corrección
            </Button>
          </div>

          {/* La otra salida, aparte y debajo: no es corregir, es quitar el cierre.
              Solo HOY — lo de ayer ya se contó, eso se corrige, no se borra. */}
          {diasAtrasSeleccion === 0 && (
            <div className="pt-3 mt-1 border-t border-[var(--cf-border)] space-y-2">
              <p className="text-xs text-[var(--cf-ink-3)] leading-snug">
                ¿Cerró sin querer? Deshacerlo quita el cierre de hoy y le vuelve a abrir la caja a {editCobrador?.nombre?.split(' ')[0] ?? 'el cobrador'}. Queda anotado en Más → Historial.
              </p>
              <button
                type="button"
                onClick={deshacerCierreCobrador}
                disabled={deshaciendoCob}
                className="w-full h-11 rounded-[12px] text-[13px] font-semibold border transition-colors disabled:opacity-50"
                style={deshacerCobArmado
                  ? { borderColor: 'var(--cf-red-dark)', color: 'var(--cf-card)', background: 'var(--cf-red-dark)' }
                  : { borderColor: 'var(--cf-border-strong)', color: 'var(--cf-red-dark)', background: 'var(--cf-card)' }}
              >
                {deshacerCobArmado ? 'Toca otra vez para deshacer' : 'Deshacer el cierre'}
              </button>
            </div>
          )}
        </form>
      </Modal>

      <ReporteDia
        open={showReporte}
        onClose={() => setShowReporte(false)}
        rutasDisponibles={rutasDisponibles}
        fechaInicial={fechaSeleccionada}
      />

      <Modal open={showUpgradeReporte} onClose={() => setShowUpgradeReporte(false)} title="Reporte del día">
        <div className="text-center py-4">
          <div className="w-12 h-12 rounded-[12px] mx-auto mb-3 flex items-center justify-center"
            style={{ background: 'color-mix(in srgb, var(--cf-gold) 15%, transparent)' }}>
            <svg className="w-6 h-6" style={{ color: 'var(--cf-gold)' }} fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
            </svg>
          </div>
          <p className="text-sm mb-1" style={{ color: 'var(--cf-ink)' }}>
            Esta funcion esta disponible desde el plan <strong>Crecimiento</strong>
          </p>
          <p className="text-xs mb-4" style={{ color: 'var(--cf-ink-2)' }}>
            Genera reportes diarios con pagos, pendientes y gastos para imprimir o compartir por WhatsApp.
          </p>
          <a href="/configuracion/plan"
            className="inline-block px-4 py-2 rounded-[12px] text-sm font-semibold transition-colors"
            style={{ background: 'var(--cf-gold)', color: '#fff' }}>
            Ver planes
          </a>
        </div>
      </Modal>

      {/* ── DE DÓNDE SALE CADA CIFRA ──────────────────────────────────────
          Se toca un renglón de la cuenta y se abre: la pregunta que contesta,
          qué entra y qué no, y los movimientos concretos.

          Va aquí, al final del árbol, no dentro de la tarjeta de la caja: es
          una hoja que tapa la pantalla, y montarla dentro de un contenedor con
          `overflow` la recorta. */}
      <DeDondeSale
        cifra={cifraExplicada}
        fecha={fechaSeleccionada}

        onCerrar={() => setCifraExplicada(null)}
        onIr={(ruta) => { setCifraExplicada(null); router.push(ruta) }}
      />
    </div>
  )
}
