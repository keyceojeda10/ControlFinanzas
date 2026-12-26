'use client'

import PreguntaMontoRaro from '@/components/cf/PreguntaMontoRaro'
import { camposDePregunta } from '@/lib/dinero/monto-raro'
import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import { useAuth } from '@/hooks/useAuth'
import { formatMoney } from '@/lib/i18n'
import { Modal } from '@/components/ui/Modal'
import { obtenerCoordsRapido, calentarCoords, completarUbicacionDelPago } from '@/lib/geo'
import { useProcesando } from '@/components/cf/Procesando'
import { entraAlFajo } from '@/lib/dinero/cuentas'
import { StaggeredList } from '@/components/ui/StaggeredList'
import MonedaCF from '@/components/ui/MonedaCF'
import MetodoPagoSelector from '@/components/pagos/MetodoPagoSelector'
import AtajosCobro from '@/components/pantallas/AtajosCobro'
import { tituloFrecuencia } from '@/lib/frecuencia'
import { obtenerRutasOffline, guardarEnCache, leerDeCache, guardarPagoPendiente, obtenerPagosPendientes } from '@/lib/offline'
import { nuevaClaveCobro } from '@/lib/pagos-sin-senal'
import CobrarHoy from '@/components/pantallas/CobrarHoy'
import HoyNoSeCobra from '@/components/cf/HoyNoSeCobra'
import { useModoSencillo } from '@/components/providers/ModoSencilloProvider'
import { CabeceraSeccion, Buscador } from '@/components/armazon/CabeceraInicio'
import { PastillaProfe, AvisoPrimeraVez } from '@/components/tutoriales/PiezasProfe'
import { iniciales } from '@/lib/armazon'
import { BarraFiltros } from '@/components/pantallas/ListaClientes'
import HojaWhatsApp from '@/components/whatsapp/HojaWhatsApp'
import {
  adaptarCobrosHoy, ORDENES, RANGOS_ATRASO, conteosAtraso, resumenSeleccion, inicialesDe, alDiaTrasCobro, cobroRapidoElegible,
} from '@/lib/adaptadores/cobros'
import { despertarAudio, sonidoCobrado, vibrar } from '@/lib/celebrar'
import HojaFiltros from '@/components/pantallas/HojaFiltros'
import { useSitioDeLaLista } from '@/hooks/useSitioDeLaLista'

// El mismo id que le pone la ruta a su carril: es LA MISMA tarjeta.
const ANCLA_CLIENTE = (id) => `cliente-${id}`

export default function CobrosHoyPage() {
  // `orgNombre` y `ocultarSaldoWA` son para la hoja de WhatsApp: la firma del
  // mensaje y la preferencia de no mandar el saldo por chat.
  const { session, user, country, esOwner, orgNombre, ocultarSaldoWA, organizationId, loading: authLoading } = useAuth()
  const { esSencillo } = useModoSencillo()
  const [data, setData]           = useState(null)
  const [loading, setLoading]     = useState(true)
  // A quién se le va a escribir. La hoja de plantillas se monta abajo.
  const [waCliente, setWaCliente] = useState(null)
  const [error, setError]         = useState('')

  const [modalPago, setModalPago]         = useState(null)
  const { procesando, conPantalla } = useProcesando()
  // El GPS arranca al abrir la hoja de cobro, no al confirmar (ver lib/geo.js).
  useEffect(() => { if (modalPago) calentarCoords() }, [modalPago])
  const [pagando, setPagando]             = useState(null)
  const [pagoOk, setPagoOk]               = useState(null)
  const [ultimoCobroDelta, setUltimoCobroDelta] = useState(null)
  const deltaTimerRef = useRef(null)
  const [undoPago, setUndoPago]           = useState(null)
  // «Cobro deshecho · nombre · monto», unos segundos: confirma que se deshizo.
  const [deshecho, setDeshecho]           = useState(null)
  /* ── DESHACER EL COBRO SIN CARRERA CONTRA EL RELOJ ────────────────────────
     El toast de arriba dura 10 segundos. PRESTA MIL lo echó de menos al rato
     de cobrar: «la vez pasada, ahí donde se coloca el abono, aparecía un
     potecito». Ver el porqué largo en `components/cf/ParadaDeCobro.jsx`. */
  const [confirmDeshacer, setConfirmDeshacer] = useState(null) // { pagoId, nombre, monto }
  const [deshaciendo, setDeshaciendo]     = useState(false)
  const [confirmDuplicado, setConfirmDuplicado] = useState(null)
  const [montoRaro, setMontoRaro] = useState(null)
  const undoTimerRef = useRef(null)
  const [metaCumplida, setMetaCumplida] = useState(false)
  const [rutasColapsadas, setRutasColapsadas] = useState({})
  // El método elegido en la hoja de cobro: se elige ARRIBA y vale para las tres
  // salidas (cuota, otro monto, no pagó), como en la ruta.
  const [metodoRapido, setMetodoRapido] = useState({ metodoPago: 'efectivo', metodoPagoId: null })
  const [subiendoFoto, setSubiendoFoto] = useState(false)
  const [fotoSubida, setFotoSubida] = useState(false)
  const fotoInputRef = useRef(null)
  const [metodosPago, setMetodosPago] = useState([])

  // ── Lo que pide T02-02 y la pantalla no tenia ──
  //
  // `orden`: los tres chips (orden de ruta / mas atrasados / cerca de mi).
  // `coords`: sin ellas «Cerca de mi» se deshabilita en vez de fingir una
  //   ordenacion por distancia — mandar al cobrador a caminar mal cuesta
  //   gasolina y tiempo de verdad, no solo una lista fea.
  // `sinSubir`: los cobros que estan en la cola offline. Es el unico dato de
  //   esta pantalla que el cobrador no puede resolver caminando: si se queda sin
  //   bateria con dos cobros sin subir, esos cobros no existen.
  const [orden, setOrden] = useState('ruta')
  // ── LOS FILTROS DE T03-02 ──
  // Hasta ahora esta pantalla solo ordenaba, con tres chips. La lamina añade
  // rangos de atraso CON CONTEO, ruta, y dos interruptores. Viven aca y no en
  // la URL porque son de la jornada: se rearman cada mañana, no se comparten.
  const [hojaFiltros, setHojaFiltros] = useState(false)
  const [filtros, setFiltros] = useState({ atraso: '', rutaId: '', ocultarCobrados: false })
  const cambiar = (k, v) => setFiltros((f) => ({ ...f, [k]: v }))
  const [coords, setCoords] = useState(null)
  const [sinSubir, setSinSubir] = useState(0)

  useEffect(() => {
    let vivo = true
    obtenerCoordsRapido().then((c) => { if (vivo && c) setCoords(c) }).catch(() => {})
    // `obtenerPagosPendientes` es la que existe: devuelve la cola, no el conteo.
    obtenerPagosPendientes().then((p) => { if (vivo) setSinSubir((p || []).length) }).catch(() => {})
    return () => { vivo = false }
  }, [])

  const construirCobrosOffline = useCallback(async () => {
    const rutas = await obtenerRutasOffline()
    if (!rutas?.length) return null
    const clientes = []
    let esperado = 0, recaudado = 0
    for (const r of rutas) {
      for (const c of (r.clientes || [])) {
        if (!c.prestamos?.length && !c.cuota) continue
        const pagado = c.pagadoHoy || false
        const cuota = c.cuota || c.cuotaDiaria || 0
        clientes.push({
          id: c.id, nombre: c.nombre, cedula: c.cedula, telefono: c.telefono,
          direccion: c.direccion, estado: c.estado, pagadoHoy: pagado,
          cuota, diasMora: c.diasMora || 0, rutaNombre: r.nombre, rutaId: r.id,
          cobroPendienteHoy: c.cobroPendienteHoy ?? !pagado,
          prestamos: c.prestamos || [],
          offline: true,
        })
        esperado += cuota
        if (pagado) recaudado += cuota
      }
    }
    const pendientes = clientes.filter(c => c.cobroPendienteHoy).length
    const pagados = clientes.filter(c => c.pagadoHoy).length
    return {
      clientes,
      resumen: { total: clientes.length, pendientes, pagados, esperadoHoy: esperado, recaudadoHoy: recaudado },
      offline: true,
    }
  }, [])

  const fetchCobros = useCallback(async ({ usarCache = true } = {}) => {
    const enCamino = navigator.onLine
      ? fetch(`/api/cobros-hoy?t=${Date.now()}`, { cache: 'no-store' })
          .then((r) => r.json())
          .catch(() => null)
      : null
    if (usarCache) {
      try {
        const cached = await leerDeCache('cobros-hoy')
        if (cached) { setData(cached); setLoading(false) }
      } catch {}
    }
    try {
      const d = enCamino ? await enCamino : null
      if (!d) throw new Error('sin red')
      if (d.error) {
        const offline = await construirCobrosOffline()
        if (offline) { setData(offline); setError('') }
        else setError(d.error)
      } else {
        setData(d); setError('')
        guardarEnCache('cobros-hoy', d).catch(() => {})
      }
    } catch {
      const offline = await construirCobrosOffline()
      if (offline) { setData(offline); setError('') }
      else setError('No se pudo cargar los cobros de hoy.')
    } finally {
      setLoading(false)
    }
  }, [construirCobrosOffline])

  useEffect(() => { fetchCobros() }, [fetchCobros])

  useEffect(() => {
    fetch('/api/metodos-pago').then(r => r.ok ? r.json() : []).then(setMetodosPago).catch(() => {})
  }, [])

  // Refrescar cuando el usuario vuelve a la app despues de tenerla en
  // segundo plano (ej. revisar WhatsApp). Sin esto, los cobradores ven
  // estados de pago desactualizados en campo.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') fetchCobros() }
    const onFocus = () => fetchCobros()
    const onOnline = () => fetchCobros()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onOnline)
    }
  }, [fetchCobros])

  // Detectar meta cumplida
  useEffect(() => {
    if (!data?.resumen) return
    const { recaudadoHoy, esperadoHoy, faltaHoy } = data.resumen
    // Cumplida cuando no le falta nada a nadie (#63), no cuando lo cobrado pasa
    // la meta: el pago grande de uno la daba por cumplida con 8 sin cobrar.
    const cumplida = faltaHoy != null ? faltaHoy <= 0 : recaudadoHoy >= esperadoHoy
    if (esperadoHoy > 0 && cumplida && !metaCumplida) {
      setMetaCumplida(true)
    }
  }, [data, metaCumplida])

  /* ── LA HOJA DE COBRO ES LA DE LA RUTA (DETALLES-RUTAS #74, #75, #77) ──
     Aquí había un modal propio: «Cobrar otro monto» no dejaba pasar de una
     cuota y callaba (Wilmer, 6 días de atraso, no se podía poner al día), tras
     un abono pedía la cuota entera con «Tiene cuotas atrasadas» (Yaneth debía
     $12.000 y la hoja decía $32.000), y con dos préstamos decía «Préstamo 1» y
     «Préstamo 2». La ruta ya tenía la buena (AtajosCobro): con las cifras del
     servidor ofrece lo que le falta hoy, ponerse al día y todo. El cobro sigue
     pasando por `ejecutarPago`, con su cola sin señal y sus duplicados. */
  const abrirPago = (cliente) => {
    if (pagando) return
    const activos = cliente.prestamosActivos ?? []
    if (activos.length === 0) return
    setModalPago({ id: cliente.id, nombre: cliente.nombre, rutaId: cliente.rutaId ?? null, prestamosActivos: activos, faltaHoy: cliente.faltaHoy })
  }

  /* `?empezar=1`: llega del aviso «Hoy le toca cobrar» (components/cf/AvisoCobrarHoy.jsx)
     y abre el primer cobro pendiente, lo mismo que «Empezar ruta». Una vez:
     al cerrar la hoja no vuelve a abrirse sola.
     ⚠ Va ANTES de cualquier `return` de la pantalla: un hook después de un
     return la tumba (ya pasó con el recibo). */
  const empezarAlCargar = useRef(typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('empezar') === '1')
  useEffect(() => {
    const lista = data?.clientes ?? []
    if (!empezarAlCargar.current || lista.length === 0) return
    const primero = lista.find((x) => x.cobroPendienteHoy)
    empezarAlCargar.current = false
    if (primero) abrirPago(primero)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  /* «No pagó hoy»: deja constancia de la visita, como en la ruta. */
  const registrarNoPago = async (prestamoId, motivo) => {
    const cliente = modalPago
    setModalPago(null)
    const hoy = new Date()
    try {
      const res = await fetch('/api/visitas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clienteId: cliente?.id,
          prestamoId,
          rutaId: cliente?.rutaId ?? null,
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
      fetchCobros()
    } catch {
      alert('Sin conexión: la visita no quedó anotada. Vuelve a intentarlo.')
    }
  }

  const ejecutarPago = async (metodoPago, { confirmarDuplicado = false, montoCustom = null, metodoPagoId = null, plataforma = null, destino = null, respuestaMonto = null } = {}) => {
    try { sessionStorage.setItem('cf-ultimo-metodo-pago', metodoPago) } catch {}
    // `destino` para el reintento del duplicado: el modal ya está cerrado (#35).
    const objetivo = destino ?? modalPago
    if (!objetivo || pagando) return
    const { id: clienteId, nombre, cuota, cuotaOriginal, prestamoActivo } = objetivo
    const montoFinal = montoCustom ?? cuota
    /* La cuota exacta es una cuota COMPLETA; cualquier otra cifra —menos o
       más— es un abono por esa cifra, que el servidor reparte. La misma regla
       que la ruta (`ejecutarPagoRapido`). */
    const tipoPago = montoFinal === (cuotaOriginal ?? cuota) ? 'completo' : 'parcial'
    setModalPago(null)
    setPagando(clienteId)
    // El cobro ya no espera al GPS aquí fuera: la lectura va DENTRO de la
    // pantalla de «estoy en eso», que sale en el acto tras el gesto.
    let coords = null
    // La misma clave en línea y en la cola: un deslizar = un pago (#60).
    const claveCobro = nuevaClaveCobro()
    const enFajo = entraAlFajo(metodoPago, metodoPagoId,
      new Set(metodosPago.filter((x) => x.esDelCobrador).map((x) => x.id)))

    setData(prev => prev ? {
      ...prev,
      clientes: prev.clientes.map(c =>
        // Hecho solo si cubre lo que la parada le pedía hoy (#69).
        c.id === clienteId ? (() => {
          const pide = Math.max(0, (Number(c.pideHoy ?? (c.cobroPendienteHoy ? c.cuota : 0)) || 0) - montoFinal)
          // Y baja «para ponerse al día»: sin señal no hay recarga (DETALLES-COBRADORES #10).
          return { ...c, pagoHoy: true, montoCobradoHoy: (Number(c.montoCobradoHoy) || 0) + montoFinal, pideHoy: pide, cobroPendienteHoy: pide > 0, ...alDiaTrasCobro(c, montoFinal, prestamoActivo) }
        })() : c
      ),
      resumen: {
        ...prev.resumen,
        // Sale de pendientes cuando la visita queda hecha (#69), no por el tipo del pago.
        ...(() => {
          const cli = prev.clientes.find((x) => x.id === clienteId)
          const quedaHecha = Boolean(cli?.cobroPendienteHoy)
            && (Number(cli.pideHoy ?? cli.cuota) || 0) - montoFinal <= 0
          return {
            pendientes: quedaHecha ? Math.max(0, prev.resumen.pendientes - 1) : prev.resumen.pendientes,
            pagados: quedaHecha ? prev.resumen.pagados + 1 : prev.resumen.pagados,
          }
        })(),
        recaudadoHoy: prev.resumen.recaudadoHoy + montoFinal,
        // Lo que este cliente cubre de lo que falta; la cifra exacta llega con
        // la recarga de después del cobro.
        ...(prev.resumen.faltaHoy != null ? {
          faltaHoy: Math.max(0, prev.resumen.faltaHoy - Math.min(montoFinal, objetivo.faltaHoy ?? montoFinal)),
        } : {}),
      }
    } : prev)

    try {
      const url = `/api/prestamos/${prestamoActivo}/pagos${confirmarDuplicado ? '?confirmarDuplicado=1' : ''}`
      const res = await conPantalla(enFajo ? 'cobro' : 'cobroEnCuenta', async () => {
        coords = await obtenerCoordsRapido().catch(() => null)
        return fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ claveCobro, montoPagado: montoFinal, ...camposDePregunta(respuestaMonto), tipo: tipoPago, diasAbonados: tipoPago === 'completo' ? 1 : 0, metodoPago, ...(metodoPagoId ? { metodoPagoId } : {}), ...(coords ?? {}) }),
        })
      })

      if (res.ok) {
        const d = await res.json()
        // El id EXACTO del pago recién hecho, como la ficha del préstamo; la
        // lista de pagos va por fecha y no garantiza que sea el primero.
        const pagoId = d.saldoAntesDelPagoId ?? d.pagos?.[0]?.id
        if (!coords) completarUbicacionDelPago(pagoId)
        setPagoOk(clienteId)
        setTimeout(() => setPagoOk(null), 1200)
        sonidoCobrado()
        vibrar(16)
        if (deltaTimerRef.current) clearTimeout(deltaTimerRef.current)
        setUltimoCobroDelta(`+${formatMoney(montoFinal, country)}`)
        deltaTimerRef.current = setTimeout(() => setUltimoCobroDelta(null), 2600)
        fetchCobros({ usarCache: false })
        if (pagoId) {
          if (undoTimerRef.current) clearTimeout(undoTimerRef.current)
          setUndoPago({ pagoId, prestamoId: prestamoActivo, clienteId, clienteNombre: nombre, monto: montoFinal })
          setFotoSubida(false)
          undoTimerRef.current = setTimeout(() => setUndoPago(null), 10000)
        }
      } else if (res.status === 409) {
        const d = await res.json().catch(() => ({}))
        if (d?.montoRaro) {
          // ¿$30 o $30.000? Se revierte lo optimista y se pregunta; nada se guardó.
          fetchCobros()
          setMontoRaro({
            ...d.montoRaro, nombre,
            reintentar: (monto, respuesta) => ejecutarPago(metodoPago, { montoCustom: monto, metodoPagoId, plataforma, destino: objetivo, respuestaMonto: respuesta }),
            // El cliente entero: `objetivo` es recortado y la hoja no sabría pintarse.
            cambiar: () => setModalPago(modalPago ?? objetivo),
          })
        } else if (d?.duplicado && !confirmarDuplicado) {
          fetchCobros()
          setConfirmDuplicado({ clienteId, nombre, cuota, cuotaOriginal, prestamoActivo, metodoPago, metodoPagoId, montoCustom, faltaHoy: objetivo.faltaHoy })
        } else {
          alert(d?.error || 'No se pudo registrar el pago')
          fetchCobros()
        }
      } else {
        const d = await res.json().catch(() => ({}))
        alert(d?.error || 'No se pudo registrar el pago')
        fetchCobros()
      }
    } catch {
      // Esta pantalla es la pestana principal del cobrador y era la unica de
      // las tres rutas de cobro que NO encolaba offline: mostraba un alert y
      // fetchCobros() revertia el pago que ya se habia cobrado en la puerta.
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
          clienteNombre: nombre,
          ...(coords ?? {}),
        })
        window.dispatchEvent(new Event('paymentQueued'))
        sonidoCobrado()
        vibrar(16)
        if (deltaTimerRef.current) clearTimeout(deltaTimerRef.current)
        setUltimoCobroDelta(`+${formatMoney(montoFinal, country)}`)
        deltaTimerRef.current = setTimeout(() => setUltimoCobroDelta(null), 2600)
        setPagoOk(clienteId)
        setTimeout(() => setPagoOk(null), 1200)
      } catch (e) {
        // El texto del error solo se ve tal cual si es el de «estás en vista»
        // (soloLectura): cualquier otro fallo real de IndexedDB (por ejemplo
        // un QuotaExceededError en un Android barato) sigue con este genérico.
        alert(e?.soloLectura ? e.message : 'No se pudo guardar el pago. Intenta de nuevo.')
        fetchCobros()
      }
    } finally {
      setPagando(null)
    }
  }

  const subirFotoQuick = async (file) => {
    if (!undoPago?.pagoId || subiendoFoto) return
    setSubiendoFoto(true)
    try {
      const fd = new FormData()
      fd.append('foto', file)
      const res = await fetch(`/api/pagos/${undoPago.pagoId}/foto`, { method: 'POST', body: fd })
      if (res.ok) setFotoSubida(true)
    } catch {} finally {
      setSubiendoFoto(false)
    }
  }

  const deshacerPago = async () => {
    if (!undoPago) return
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current)
    setUndoPago(null)
    /* Se mira la respuesta: si el servidor no lo deja (otro día, caja cerrada,
       sin permiso), el cobro SIGUE registrado y hay que decirlo. Callado, el
       cobrador creía haberlo deshecho (DETALLES-PRESTAMOS #36). */
    try {
      const res = await fetch(`/api/pagos/${undoPago.pagoId}`, { method: 'DELETE' })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        alert(`No se deshizo: el cobro sigue registrado. ${d.error || ''}`.trim())
      } else {
        setDeshecho({ nombre: undoPago.clienteNombre, monto: undoPago.monto })
        setTimeout(() => setDeshecho(null), 4000)
      }
    } catch {
      alert('No se deshizo: el cobro sigue registrado. Revisa la conexión.')
    }
    fetchCobros()
  }

  /* ── VOLVER AL CLIENTE DONDE IBA COBRANDO ──────────────────────────────
     Esta pantalla no guardaba el sitio POR NINGÚN CAMINO: se entraba a una
     ficha, se volvía, y la lista aparecía arriba del todo. Es la pantalla del
     día del cobrador, así que le pasaba en cada cliente.

     Va aquí arriba y no junto a `clientes` a propósito: abajo hay un `return`
     de esqueleto, y un hook después de un `return` cambia de número entre
     pintadas. Por eso `listo` se calcula sobre `data` en vez de sobre la lista
     ya derivada. */
  const guardarSitio = useSitioDeLaLista({
    clave: 'cobros-hoy',
    listo: !authLoading && !loading && (data?.clientes?.length ?? 0) > 0,
    ancla: ANCLA_CLIENTE,
  })

  /* ── LA CABECERA DE LAS LISTAS, EN EL MÓVIL (17 nov 2026) ──
      Aquí no hay buscador de lista: va el ÚNICO de la app. Y los filtros son
      los de esta pantalla —todos o solo los que faltan, que es el mismo
      interruptor «Ocultar los ya cobrados» de la hoja— y la hoja de
      «Filtrar y ordenar», con cuántos hay puestos. */
  const cabecera = (
    <CabeceraSeccion
      activo="cobrar"
      titulo="Cobrar hoy"
      // Solo el número: con «por cobrar» el chip se montaba sobre el profe a 412px.
      cifra={data?.resumen ? data.resumen.pendientes : null}
      // De la sesión, como en las otras listas: el usuario guardado en el teléfono no trae el nombre.
      iniciales={iniciales(session?.user?.nombre || session?.user?.name || user?.nombre || '')}
      profe={<PastillaProfe />}
      esOwner={esOwner}
      buscador={<Buscador />}
      filtros={(
        <BarraFiltros
          activo={filtros.ocultarCobrados ? 'faltan' : 'todos'}
          onCambiar={(v) => cambiar('ocultarCobrados', v === 'faltan')}
          onMasFiltros={() => setHojaFiltros(true)}
          hayMasFiltros={!!(filtros.atraso || filtros.rutaId)}
          filtros={[
            { id: 'todos', nombre: 'Todos', conteo: data?.resumen?.total },
            { id: 'faltan', nombre: 'Sin cobrar', conteo: data?.resumen?.pendientes },
          ]}
        />
      )}
    />
  )

  if (authLoading || loading) return (
    <>
      {/* Cargando también lleva la cabecera: el armazón ya no pone la vieja aquí. */}
      {cabecera}
      <div className="max-w-2xl lg:max-w-[1180px] mx-auto space-y-3 px-1">
        <div className="rounded-[20px] h-28 animate-pulse" style={{ background: 'var(--cf-card)' }} />
        <div className="rounded-[16px] h-16 animate-pulse" style={{ background: 'var(--cf-card)' }} />
        {[...Array(4)].map((_, i) => (
          <div key={i} className="rounded-[16px] h-[76px] animate-pulse" style={{ background: 'var(--cf-card)' }} />
        ))}
      </div>
    </>
  )

  // El muro "solo para cobradores" se quito: el dueño que cobra solo (95% de
  // las organizaciones) tambien necesita saber a quien le toca hoy, y el
  // dashboard no responde eso. La API ya distingue por rol que clientes trae.

  const clientes = data?.clientes ?? []
  const resumen = data?.resumen ?? {}
  const pendientes = clientes.filter(c => c.cobroPendienteHoy)
  const pagados = clientes.filter(c => !c.cobroPendienteHoy && c.pagoHoy)

  const rutasPendientes = (() => {
    const map = {}
    pendientes.forEach(c => {
      const ruta = c.rutaNombre || 'Sin ruta'
      if (!map[ruta]) map[ruta] = []
      map[ruta].push(c)
    })
    return Object.entries(map).sort((a, b) => a[0].localeCompare(b[0]))
  })()

  // Lo que la hoja necesita saber, todo derivado — nada de estado paralelo.
  const conteos = conteosAtraso(data?.clientes, filtros)
  const seleccion = resumenSeleccion(data?.clientes, filtros, user?.country)
  // Las rutas que tienen a alguien HOY, con cuantos. El grupo de ruta solo se
  // enseña si hay mas de una: con una sola es un filtro que no filtra.
  const rutasDeHoy = Object.values((data?.clientes ?? []).reduce((m, c) => {
    const id = c.rutaId ?? ''
    if (!id) return m
    m[id] = m[id] ?? { id, nombre: c.rutaNombre || 'Sin ruta', n: 0 }
    m[id].n += 1
    return m
  }, {}))

  return (
    // SIN `px-1` NI `space-y-4`: los pone la pantalla nueva. Con ellos, la fila
    // medía 302px desde x44 —20 del layout + 4 de acá + 20 de la pantalla— y los
    // nombres se truncaban a «Ana Milena G...». La lámina la pone a 350 desde x20.
    <div className="max-w-2xl lg:max-w-5xl mx-auto">
      {cabecera}
      {procesando}
      <AvisoPrimeraVez nombre="cobro" style={{ marginTop: 8, marginBottom: 12 }} />

      {/* ── LA PANTALLA NUEVA, T02-02 «el arreglo del muro» ──
          Sustituye al hero dorado con degradado, a las listas agrupadas a mano y
          a la lista aparte de cobrados: 246 lineas de presentacion que ahora
          viven en components/pantallas/CobrarHoy.jsx contra su lamina.

          LO QUE NO SE TOCA: el modal de cobro, la cola offline, la subida de
          foto, el deshacer y el aviso de duplicado. Eso es la funcionalidad de
          la pantalla y sigue igual — solo cambia lo que se ve.

          El cambio de fondo: los cobrados ya NO van en una lista aparte al final.
          Se quedan tachados EN SU SITIO, que es lo que pide la lamina: el
          cobrador recorre la calle en orden, y si el cobrado desaparece de la
          lista pierde la referencia de donde iba. */}
      {/* ── LA HOJA DE «FILTRAR Y ORDENAR» (T03-02) ──
          Reusa `HojaFiltros`, la misma de prestamos y clientes, con dos cosas
          que la lamina pide y no tenia: los conteos al lado de cada rango y un
          boton que dice cuanta plata queda seleccionada.

          Los conteos se calculan IGNORANDO el propio rango: si se contaran
          sobre la lista ya filtrada, al entrar en «+30d» los otros tres dirian
          0 y pareceria que no hay nadie en ellos. */}
      <HojaFiltros
        abierta={hojaFiltros}
        onCerrar={() => setHojaFiltros(false)}
        titulo="Filtrar y ordenar"
        accion={seleccion.texto}
        onLimpiar={() => { setFiltros({ atraso: '', rutaId: '', ocultarCobrados: false }); setOrden('ruta') }}
        grupos={[
          {
            id: 'orden', tipo: 'orden', titulo: 'Ordenar por', valor: orden,
            onCambiar: setOrden,
            // «Cerca de mi» sin GPS no se ofrece: fingir una ordenacion por
            // distancia manda al cobrador a caminar mal, y eso cuesta gasolina.
            opciones: ORDENES
              .filter((o) => o.id !== 'cerca' || !!coords)
              .map((o) => ({ valor: o.id, nombre: o.nombre })),
          },
          {
            id: 'atraso', titulo: 'Atraso', valor: filtros.atraso,
            onCambiar: (v) => cambiar('atraso', v),
            opciones: RANGOS_ATRASO.map((r) => ({
              valor: r.id, nombre: r.nombre, conteo: conteos[r.id],
            })),
          },
          ...(rutasDeHoy.length > 1 ? [{
            id: 'ruta', titulo: 'Ruta', valor: filtros.rutaId,
            onCambiar: (v) => cambiar('rutaId', v),
            // «Todas» cuenta CLIENTES, no rutas. Decía 2 —las rutas que hay— al lado de
              // un «Todos · 6» que son clientes: el mismo sitio contando dos cosas.
              opciones: [{ valor: '', nombre: 'Todas', conteo: rutasDeHoy.reduce((n, r) => n + r.n, 0) },
              ...rutasDeHoy.map((r) => ({ valor: r.id, nombre: r.nombre, conteo: r.n }))],
          }] : []),
          {
            id: 'interruptores', tipo: 'interruptores',
            onCambiar: (k, v) => cambiar(k, v),
            opciones: [
              { valor: 'ocultarCobrados', nombre: 'Ocultar los ya cobrados', activo: filtros.ocultarCobrados },
            ],
          },
        ]}
      />

      {/* ── «HOY NO SE COBRA» ──
          Arriba de la lista: si hoy está marcado lo dice (con «Deshacer» para el dueño) y
          en un día normal le deja al dueño «No cobro hoy». Tras cada cambio recarga la
          lista (`fetchCobros`): el servidor ya deja fuera de «lo de hoy» los días marcados.
          Nunca rompe esta pantalla: sin respuesta del servidor no pinta nada.
          ⚠ `country` de useAuth, NO `user?.country`: useAuth no devuelve `user`, llegaba
          undefined y el componente caía en Colombia (un negocio de Panamá veía «Hoy es
          festivo» el 8 de diciembre). */}
      {!esSencillo && (
        <HoyNoSeCobra
          esOwner={esOwner}
          pais={country}
          diasSinCobro={data?.diasSinCobro}
          onCambio={fetchCobros}
        />
      )}

      {pendientes.length > 0 && (
        <div className="mt-3 mb-3">
          <Link
            href="/whatsapp"
            data-atajo-centro-wa="1"
            className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-opacity hover:opacity-95"
            style={{
              borderRadius: 14,
              background: '#141519',
              color: '#FFFFFF',
              border: '1px solid rgba(245,197,24,0.32)',
              textDecoration: 'none',
            }}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span
                aria-hidden="true"
                className="w-8 h-8 shrink-0 flex items-center justify-center"
                style={{ borderRadius: 10, background: 'rgba(245,197,24,0.16)', color: '#F5C518' }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 2L11 13" />
                  <path d="M22 2l-7 20-4-9-9-4 20-7z" />
                </svg>
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-bold leading-tight" style={{ color: '#FFFFFF' }}>
                  Centro de WhatsApp
                </span>
                <span className="block text-[11px] leading-tight mt-0.5" style={{ color: '#B4B8C4' }}>
                  Enviar recordatorios y avisos de mora en 1 toque
                </span>
              </span>
            </span>
            <span
              className="shrink-0 px-2.5 py-1 text-[11px] font-extrabold"
              style={{ borderRadius: 999, background: '#F5C518', color: '#141519' }}
            >
              Abrir
            </span>
          </Link>
        </div>
      )}

      <CobrarHoy
        {...adaptarCobrosHoy(data, { pais: user?.country, orden, filtros, coords })}
        sinMargen
        orden={orden}
        onOrden={setOrden}
        onFiltros={() => setHojaFiltros(true)}
        // En el móvil el botón de filtros vive en la cabecera nueva.
        filtrosEnCabecera
        // La lista de mañana se contesta en Préstamos, con la ventana puesta.
        onManana={() => { window.location.href = '/prestamos?estado=venceManana' }}
        nFiltros={(filtros.atraso ? 1 : 0) + (filtros.rutaId ? 1 : 0) + (filtros.ocultarCobrados ? 1 : 0)}
        hayGps={!!coords}
        sinSubir={sinSubir}
        onCobrar={(fila) => {
          const c = clientes.find((x) => x.id === fila.id)
          if (c) abrirPago(c)
        }}
        onCobroRapido={(fila) => {
          if (pagando) return
          const c = clientes.find((x) => x.id === fila.id)
          const elegible = cobroRapidoElegible(c)
          if (!elegible) { if (c) abrirPago(c); return }
          despertarAudio()
          ejecutarPago('efectivo', {
            destino: {
              id: c.id,
              nombre: c.nombre,
              cuota: elegible.cuota,
              cuotaOriginal: elegible.cuota,
              prestamoActivo: elegible.prestamo.id,
              faltaHoy: c.faltaHoy,
            },
          })
        }}
        cobrandoId={pagando}
        deltaTexto={ultimoCobroDelta}
        onIrACaja={() => { window.location.href = '/caja' }}
        onEmpezar={() => {
          const primero = clientes.find((x) => x.cobroPendienteHoy)
          if (primero) abrirPago(primero)
        }}
        onMapa={esSencillo ? undefined : (fila) => {
          /* ── SIN FILA: LA RUTA ENTERA ──────────────────────────────────
             Es el botón redondo de al lado de «Empezar ruta», y lo que se
             espera de él es ver por dónde hay que caminar hoy. Antes decía
             llevar «al mapa de rutas» y no llevaba a ninguna parte: ni había
             tal rama, ni llegaba a ejecutarse —el `onClick` le pasaba el
             evento del clic como fila—.

             Se arma una ruta de Google Maps con las paradas PENDIENTES que
             tienen coordenadas, en el orden en que hay que hacerlas. Google
             admite hasta nueve puntos intermedios; por encima de eso se
             mandan los primeros, que es por donde se empieza igualmente.

             Sin ninguna coordenada no se abre nada y se dice por qué:
             mandarlo a un mapa vacío es el mismo fallo de «acabar en la lista
             de rutas sin saber por qué». */
          if (!fila) {
            const conCoords = clientes
              .filter((x) => x.cobroPendienteHoy && x.latitud != null && x.longitud != null)
            if (conCoords.length === 0) {
              alert('Ninguno de los cobros de hoy tiene la ubicación guardada, así que no hay ruta que dibujar.\n\nSe le pone entrando a la ficha del cliente, en «Fijar en la ubicación actual».')
              return
            }
            const puntos = conCoords.slice(0, 10).map((x) => `${x.latitud},${x.longitud}`)
            const destino = puntos.pop()
            const escalas = puntos.length ? `&waypoints=${puntos.join('|')}` : ''
            window.open(
              `https://www.google.com/maps/dir/?api=1&destination=${destino}${escalas}&travelmode=driving`,
              '_blank', 'noopener,noreferrer',
            )
            return
          }
          const c = clientes.find((x) => x.id === fila.id)
          const destino = c?.latitud && c?.longitud
            ? `${c.latitud},${c.longitud}`
            : [c?.direccion, c?.referencia].filter(Boolean).join(' ')
          if (destino) {
            window.open(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}`, '_blank')
          } else if (c) {
            // ⚠ SIN DIRECCIÓN NO SE MANDA A OTRA PANTALLA.
            // Caía en `/rutas`, que no tiene nada que ver con el botón: el
            // cobrador pulsaba «Mapa» y se encontraba en la lista de rutas, sin
            // saber por qué. Reportado: «mandan a otras opciones del sistema
            // completamente diferentes».
            // Se dice lo que pasa y se ofrece lo único que lo arregla: ponerle
            // la dirección, que es un dato del cliente.
            if (confirm(`${c.nombre} no tiene dirección ni ubicación guardada, así que no hay a dónde llevarte.

¿Quieres abrir su ficha para ponérsela?`)) {
              guardarSitio(c.id)
              window.location.href = `/clientes/${c.id}`
            }
          }
        }}
        onLlamar={(fila) => {
          // Se llama antes de subir la loma. Estaba en la tarjeta vieja de la
          // ruta y se perdió al unificarlas; vuelve a las dos.
          const c = clientes.find((x) => x.id === fila?.id)
          if (c?.telefono) window.location.href = `tel:${c.telefono}`
        }}
        onWhatsApp={(fila) => {
          // ⚠ ABRE LA HOJA DE PLANTILLAS, no un `wa.me` pelado.
          // Antes se abría WhatsApp con el chat VACÍO: el cobrador tenía que
          // escribir el mensaje a mano delante de alguien que le debe plata.
          // Reportado: «el WhatsApp no manda ni siquiera a las plantillas».
          // La misma hoja que la ficha del cliente, con sus cuatro familias.
          const c = clientes.find((x) => x.id === fila.id)
          if (c) setWaCliente(c)
        }}
        /* Los dos caminos a la ficha guardan el sitio antes de saltar. Van
           por `window.location` —recarga entera— y aun así funciona: el sitio
           viaja en `sessionStorage`, que sobrevive a la recarga. */
        onMas={(fila) => { guardarSitio(fila.id); window.location.href = `/clientes/${fila.id}` }}
        onAbrirCliente={(fila) => { guardarSitio(fila.id); window.location.href = `/clientes/${fila.id}` }}
        onDeshacerCobro={esOwner
          ? (fila) => setConfirmDeshacer({ pagoId: fila.pagoHoyId, nombre: fila.nombre, monto: fila.montoCobrado })
          : undefined}
        ancla={ANCLA_CLIENTE}
      />


      {/* ── La hoja de plantillas, la misma que la ficha del cliente ──
          Se le pasa el préstamo con más saldo: es el que decide qué mensaje
          toca —cuánto debe y cuántos días lleva de atraso—. Con varios activos,
          escribir sobre el más pequeño diría lo que no es. */}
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

      {/* ── La hoja de cobro, la misma de la ruta (ver `abrirPago`) ── */}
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
              // Lo que el modal viejo avisaba y no se puede perder al cambiarlo.
              avisos: [
                pr.esBalloon ? 'Es la última cuota: trae el capital completo más el interés del período.' : null,
                pr.cuotaExtraHoy && Number(pr.montoCuotaExtra) > 0 ? `Hoy lleva una cuota extra de ${formatMoney(pr.montoCuotaExtra)} a capital, ya incluida en la cuota.` : null,
                pr.cuotaNumero && ['lineal', 'lineal_dinamico', 'solo_interes', 'saldo'].includes(pr.modoInteres) ? `Cuota número ${pr.cuotaNumero}` : null,
              ].filter(Boolean),
            }))}
            selectorMetodo={
              <MetodoPagoSelector
                metodosPago={metodosPago}
                compact
                // Aquí SOLO elige: cobra el botón de abajo, cuando se sabe QUÉ se cobra.
                onSelect={({ metodoPago: mp, metodoPagoId: mpId }) => setMetodoRapido({ metodoPago: mp, metodoPagoId: mpId })}
              />
            }
            onCobrarCuota={(pr) => ejecutarPago(metodoRapido.metodoPago, {
              metodoPagoId: metodoRapido.metodoPagoId,
              // El préstamo va EXPLÍCITO: el estado no ha llegado cuando la función lee.
              destino: { id: modalPago.id, nombre: modalPago.nombre, cuota: pr.cuota, cuotaOriginal: pr.cuota, prestamoActivo: pr.id, faltaHoy: modalPago.faltaHoy },
            })}
            onOtroMonto={(pr, cuanto) => ejecutarPago(metodoRapido.metodoPago, {
              metodoPagoId: metodoRapido.metodoPagoId,
              // `cuotaOriginal` distinta: se registra como abono, no como cuota completa.
              destino: { id: modalPago.id, nombre: modalPago.nombre, cuota: cuanto, cuotaOriginal: pr.cuota, prestamoActivo: pr.id, faltaHoy: modalPago.faltaHoy },
            })}
            onNoPago={(pr, motivo) => registrarNoPago(pr.id, motivo)}
          />
        )}
      </Modal>

      {/* ── Modal: confirmar pago duplicado ── */}
      {/* En la raíz: dentro de un Modal cerrado no pintaría nada. */}
      <PreguntaMontoRaro pregunta={montoRaro} formatMoney={formatMoney}
        onResponder={(monto, respuesta) => { const m = montoRaro; setMontoRaro(null); m.reintentar(monto, respuesta) }}
        onCambiar={() => { const m = montoRaro; setMontoRaro(null); m?.cambiar() }} />
      <Modal
        open={!!confirmDuplicado}
        onClose={() => { setConfirmDuplicado(null); fetchCobros() }}
        title="Pago duplicado"
      >
        {confirmDuplicado && (
          <div className="space-y-4">
            <p className="text-sm" style={{ color: 'var(--cf-ink-2)' }}>
              <span className="font-medium" style={{ color: 'var(--cf-ink)' }}>{confirmDuplicado.nombre}</span> ya recibió un pago por{' '}
              <span className="font-bold font-mono-display" style={{ color: 'var(--cf-gold-dark)' }}>{formatMoney(confirmDuplicado.montoCustom ?? confirmDuplicado.cuota)}</span> hace menos de 1 minuto.
            </p>
            <p className="text-sm" style={{ color: 'var(--cf-ink-3)' }}>¿Registrar este pago de todos modos?</p>
            <div className="flex gap-3">
              <button
                /* Registra el MISMO cobro, con su monto. Antes abría el modal y
                   llamaba a `ejecutarPago` en el mismo toque, que leía el modal
                   del render anterior (cerrado) y salía sin pagar: «Sí,
                   registrar igual» solo reabría el modal (DETALLES-PRESTAMOS #35). */
                onClick={() => { const d = confirmDuplicado; setConfirmDuplicado(null); ejecutarPago(d.metodoPago, { confirmarDuplicado: true, metodoPagoId: d.metodoPagoId, montoCustom: d.montoCustom, destino: { id: d.clienteId, nombre: d.nombre, cuota: d.cuota, cuotaOriginal: d.cuotaOriginal, prestamoActivo: d.prestamoActivo, faltaHoy: d.faltaHoy } }) }}
                className="flex-1 py-2.5 rounded-[12px] text-sm font-semibold transition-all"
                style={{ background: 'var(--cf-gold-dark)', color: 'var(--cf-gold-ink)' }}
              >
                Si, registrar igual
              </button>
              <button
                onClick={() => { setConfirmDuplicado(null); fetchCobros() }}
                className="flex-1 py-2.5 rounded-[12px] text-sm font-medium transition-all"
                style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink-2)', border: '1px solid var(--cf-border)' }}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Modal: deshacer el cobro de hoy de una parada ── */}
      <Modal
        open={!!confirmDeshacer}
        onClose={() => setConfirmDeshacer(null)}
        title="Deshacer el cobro"
      >
        {confirmDeshacer && (
          <div className="space-y-4">
            <p className="text-sm" style={{ color: 'var(--cf-ink-2)' }}>
              Se borra el cobro de{' '}
              <span className="font-bold font-mono-display" style={{ color: 'var(--cf-gold-dark)' }}>{confirmDeshacer.monto}</span> de{' '}
              <span className="font-medium" style={{ color: 'var(--cf-ink)' }}>{confirmDeshacer.nombre}</span>.
            </p>
            <p className="text-sm" style={{ color: 'var(--cf-ink-3)' }}>
              La deuda vuelve como estaba y la caja de hoy deja de contarlo.
            </p>
            {/* El lleno es «Cancelar» y el rojo va de contorno: borrar plata se
                puede, pero hay que quererlo (T13-03). */}
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmDeshacer(null)}
                className="flex-1 py-2.5 rounded-[12px] text-sm font-semibold transition-all"
                style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink)', border: '1px solid var(--cf-border)' }}
              >
                Cancelar
              </button>
              <button
                disabled={deshaciendo}
                onClick={async () => {
                  if (deshaciendo) return
                  setDeshaciendo(true)
                  try {
                    const res = await fetch(`/api/pagos/${confirmDeshacer.pagoId}`, { method: 'DELETE' })
                    if (!res.ok) {
                      const d = await res.json().catch(() => ({}))
                      alert(d.error || 'No se pudo deshacer el cobro.')
                      return
                    }
                    setConfirmDeshacer(null)
                    fetchCobros()
                  } catch {
                    alert('No se pudo deshacer el cobro. Revisa la conexión.')
                  } finally { setDeshaciendo(false) }
                }}
                className="flex-1 py-2.5 rounded-[12px] text-sm font-semibold transition-all disabled:opacity-50"
                style={{ background: 'transparent', color: 'var(--cf-red-dark)', border: '1px solid var(--cf-red-dark)' }}
              >
                {deshaciendo ? 'Deshaciendo…' : 'Deshacer el cobro'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Toast: deshacer pago ── */}
      <input
        ref={fotoInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) subirFotoQuick(f)
          e.target.value = ''
        }}
      />
      {undoPago && (
        <div className="fixed bottom-24 left-3 right-3 sm:left-auto sm:right-4 sm:bottom-6 sm:w-[368px] z-50 animate-slide-up">
          {/* ⚠ CON LOS COLORES DEL TEMA, como el de la ruta. El fondo iba fijo
              casi negro y el texto en `--cf-ink`, que en tema claro también es
              oscuro: no se leía nada (Carlos, 21 oct 2026). */}
          <div
            className="flex flex-col gap-2.5 p-3 rounded-[16px] border"
            style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-green)', boxShadow: '0 12px 32px rgba(20,20,28,0.22)' }}
          >
            <div className="flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5" style={{ background: 'var(--cf-green-pill-bg)' }}>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: 'var(--cf-green-dark)' }}>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.6} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <div className="flex-1 min-w-0 leading-snug">
                {/* El nombre ENTERO: es lo que dice qué cobro se deshace. */}
                <span className="block text-xs cf-num" style={{ color: 'var(--cf-ink-3)' }}>
                  Pago registrado{undoPago.monto ? ` · ${formatMoney(undoPago.monto, country)}` : ''}
                </span>
                <span className="block text-[15px] font-bold" style={{ color: 'var(--cf-ink)', overflowWrap: 'anywhere' }}>
                  {undoPago.clienteNombre}
                </span>
              </div>
              <button
                type="button"
                onClick={() => { if (undoTimerRef.current) clearTimeout(undoTimerRef.current); setUndoPago(null) }}
                aria-label="Cerrar"
                className="shrink-0 w-8 h-8 rounded-[10px] flex items-center justify-center transition-colors"
                style={{ color: 'var(--cf-ink-3)' }}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--cf-hairline)' }}>
              {undoPago.clienteId && (
                <button
                  type="button"
                  onClick={() => {
                    const cli = clientes.find((x) => x.id === undoPago.clienteId)
                    if (cli) setWaCliente(cli)
                  }}
                  aria-label="Enviar recibo por WhatsApp"
                  title="Enviar recibo por WhatsApp"
                  className="flex-1 h-9 px-3 rounded-[10px] inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors"
                  style={{
                    background: 'var(--cf-green-pill-bg)',
                    border: '1px solid var(--cf-green-pill-border)',
                    color: 'var(--cf-green-dark)',
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                  </svg>
                  Recibo WhatsApp
                </button>
              )}
              <button
                type="button"
                onClick={() => fotoInputRef.current?.click()}
                disabled={subiendoFoto || fotoSubida}
                className="shrink-0 h-9 px-3 rounded-[10px] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors disabled:opacity-50"
                style={{
                  background: 'var(--cf-fill)',
                  color: fotoSubida ? 'var(--cf-green-dark)' : 'var(--cf-ink-2)',
                }}
                title={fotoSubida ? 'Foto guardada' : 'Adjuntar foto'}
              >
                {subiendoFoto ? (
                  <svg className="w-4 h-4 animate-spin" fill="currentColor" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" fill="none" strokeWidth={3} />
                    <path className="opacity-75" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                ) : fotoSubida ? (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                )}
                {fotoSubida ? 'Lista' : 'Foto'}
              </button>
              <button
                type="button"
                onClick={deshacerPago}
                className="shrink-0 h-9 px-3 rounded-[10px] text-xs font-bold transition-colors"
                style={{
                  background: 'var(--cf-gold-bg)',
                  border: '1px solid var(--cf-gold-border)',
                  color: 'var(--cf-gold-text-2)',
                }}
              >
                Deshacer
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ⚠ DESHACER TIENE QUE DECIR QUE SE DESHIZO. El aviso se iba sin más, y
          en un cliente con otro abono del día la tarjeta casi no cambia: Carlos
          deshizo dos cobros de $4.000 a Carmencita (que ya había abonado
          $40.000) y creyó que no se habían deshecho (21 oct 2026). */}
      {deshecho && (
        <div className="fixed bottom-24 left-3 right-3 sm:left-auto sm:right-4 sm:bottom-6 sm:w-auto z-50 animate-slide-up" role="status">
          <div className="flex items-center gap-3 px-4 py-3 rounded-[12px] border sm:min-w-[320px]"
            style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)', boxShadow: '0 8px 32px rgba(0,0,0,0.25)' }}>
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" style={{ color: 'var(--cf-ink-2)' }}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3" />
            </svg>
            <span className="flex-1 min-w-0 leading-snug">
              <span className="block text-xs" style={{ color: 'var(--cf-ink-2)' }}>Cobro deshecho{deshecho.monto ? ` · ${formatMoney(deshecho.monto)}` : ''}</span>
              <span className="block text-sm font-semibold" style={{ color: 'var(--cf-ink)', overflowWrap: 'anywhere' }}>{deshecho.nombre}</span>
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

function ClienteCard({ cliente, pagando, pagoOk, onCobrar, showRuta = true }) {
  const pagado = !cliente.cobroPendienteHoy && cliente.pagoHoy
  const enMora = cliente.diasMora > 0

  const borderColor = pagoOk
    ? 'color-mix(in srgb, var(--cf-green-dark) 40%, var(--cf-border))'
    : enMora && !pagado
      ? 'color-mix(in srgb, var(--cf-red-dark) 25%, var(--cf-border))'
      : pagado
        ? 'color-mix(in srgb, var(--cf-green-dark) 20%, var(--cf-border))'
        : 'var(--cf-border)'

  const bgColor = pagoOk
    ? 'color-mix(in srgb, var(--cf-green-dark) 8%, var(--cf-card))'
    : enMora && !pagado
      ? 'color-mix(in srgb, var(--cf-red-dark) 4%, var(--cf-card))'
      : 'var(--cf-card)'

  return (
    <div
      className="rounded-[16px] px-4 py-3.5 flex items-center gap-3 transition-all"
      style={{ background: bgColor, border: `1px solid ${borderColor}` }}
    >
      {/* Avatar */}
      <div
        className="w-11 h-11 rounded-[12px] flex items-center justify-center shrink-0 text-sm font-bold"
        style={{
          background: pagado
            ? 'color-mix(in srgb, var(--cf-green-dark) 15%, transparent)'
            : enMora
              ? 'color-mix(in srgb, var(--cf-red-dark) 12%, transparent)'
              : 'color-mix(in srgb, var(--cf-gold) 12%, transparent)',
          color: pagado ? 'var(--cf-green-dark)' : enMora ? 'var(--cf-red-dark)' : 'var(--cf-gold)',
        }}
      >
        {pagado
          ? <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
          : cliente.nombre.charAt(0).toUpperCase()
        }
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <Link href={`/clientes/${cliente.id}`} className="text-[15px] font-semibold truncate block" style={{ color: 'var(--cf-ink)' }}>{cliente.nombre}</Link>
        {cliente.direccion && (
          <p className="text-[10px] truncate mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>{cliente.direccion}</p>
        )}
        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
          {enMora && !pagado && (
            <>
              <span
                className="text-[10px] font-bold px-2 py-0.5 rounded-md"
                style={{ background: 'color-mix(in srgb, var(--cf-red-dark) 15%, transparent)', color: 'var(--cf-red-dark)' }}
              >
                {cliente.diasMora}d atraso
              </span>
              {cliente.montoParaPonerseAlDia > cliente.cuota && (
                <span className="text-[10px]" style={{ color: 'var(--cf-gold-dark)' }}>
                  Al día: {formatMoney(cliente.montoParaPonerseAlDia)}
                </span>
              )}
            </>
          )}
          {cliente.cuotaExtraHoy && (
            <span
              className="text-[10px] font-bold px-2 py-0.5 rounded-md"
              style={{ background: 'color-mix(in srgb, var(--cf-ink-2) 15%, transparent)', color: 'var(--cf-ink-2)' }}
            >
              +Extra {formatMoney(cliente.montoCuotaExtra)}
            </span>
          )}
          {showRuta && cliente.rutaNombre && (
            <span className="text-[10px]" style={{ color: 'var(--cf-ink-3)' }}>{cliente.rutaNombre}</span>
          )}
          {pagado && (
            <span className="text-[10px] font-medium" style={{ color: 'var(--cf-green-dark)' }}>Pagó hoy</span>
          )}
        </div>
      </div>

      {/* Acción */}
      {pagado ? (
        <div className="shrink-0 text-right">
          <p className="text-sm font-bold font-mono-display" style={{ color: 'var(--cf-green-dark)' }}>{formatMoney(cliente.cuota)}</p>
          <Link href={`/clientes/${cliente.id}`} className="text-[10px]" style={{ color: 'var(--cf-ink-3)' }}>Ver detalle</Link>
        </div>
      ) : (
        <button
          onClick={onCobrar}
          disabled={pagando}
          className="shrink-0 px-4 h-11 rounded-[12px] font-bold text-sm font-mono-display transition-all active:scale-95 disabled:opacity-60"
          style={{
            background: pagando ? 'var(--cf-fill)' : enMora ? 'var(--cf-red-dark)' : 'var(--cf-green-dark)',
            color: '#fff',
            minWidth: '90px',
          }}
        >
          {pagando
            ? <svg className="w-4 h-4 animate-spin mx-auto" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
            : formatMoney(cliente.cuota)
          }
        </button>
      )}
    </div>
  )
}
