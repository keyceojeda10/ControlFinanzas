'use client'
import { useState, useEffect, useCallback, useRef } from 'react'
import { useCountry } from '@/hooks/useCountry'
import { AntesDespues } from '@/components/cf/primitivos'
import MoneyInput from '@/components/ui/MoneyInput'
import { porQueNegativa, esAlarma } from '@/lib/dinero/ruta-negativa'
import { RegistrarAcciones } from '@/components/acciones/AccionesProvider'
import QueNecesitas from '@/components/acciones/QueNecesitas'
import { CabeceraDetalle } from '@/components/armazon/CabeceraInicio'
import { PastillaProfe } from '@/components/tutoriales/PiezasProfe'
import { cuandoMovimientoDeGasto } from '@/lib/gastos'
import { filasDeMovimientos } from '@/lib/adaptadores/movimientos-capital'

const TIPO_LABELS = {
  capital_inicial: 'Capital inicial',
  // Un solo nombre para lo mismo: era «Inyeccion» en la lista y «Dinero agregado»
  // en el filtro (DETALLES-CAJA-Y-CAPITAL #7). El botón que lo hace dice «Meto plata».
  inyeccion: 'Metiste plata',
  retiro: 'Retiro',
  desembolso: 'Prestado',
  recaudo: 'Cobrado',
  gasto: 'Gasto',
  ajuste: 'Ajuste',
  traslado: 'Entre cuentas',
}

const TIPO_COLORS = {
  capital_inicial: 'var(--cf-green-dark)',
  inyeccion: 'var(--cf-green-dark)',
  retiro: 'var(--cf-red-dark)',
  desembolso: 'var(--cf-gold-dark)',
  recaudo: 'var(--cf-ink-2)',
  gasto: 'var(--cf-red-dark)',
  ajuste: 'var(--cf-ink-2)',
  traslado: 'var(--cf-ink-2)',
}

function esIngreso(tipo) {
  return ['capital_inicial', 'inyeccion', 'recaudo'].includes(tipo)
}

function esMovimientoIngreso(movimiento) {
  if (movimiento?.tipo === 'ajuste') {
    return (movimiento?.saldoNuevo ?? 0) >= (movimiento?.saldoAnterior ?? 0)
  }
  return esIngreso(movimiento?.tipo)
}

const TIPOS_MANUALES = ['capital_inicial', 'inyeccion', 'retiro', 'ajuste']

function fechaCorta(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('es-CO', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
    timeZone: 'America/Bogota',
  })
}

/* `aviso`: lo que la página pone debajo de la cabecera (la explicación del fondo).
   La cabecera negra del teléfono la pinta ESTA pieza porque la cifra de la banda
   —toda tu plata— sale de sus datos (19 nov 2026). */
const CABECERA_CAPITAL = { titulo: 'Capital', subtitulo: 'Tu fondo para prestar' }

export default function CapitalTab({ aviso = null }) {
  const { formatMoney } = useCountry()
  const [resumen, setResumen] = useState(null)

  const [movimientos, setMovimientos] = useState([])
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [filtroTipo, setFiltroTipo] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadingMov, setLoadingMov] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [modalTipo, setModalTipo] = useState('inyeccion')
  const [modalDireccion, setModalDireccion] = useState('ingreso')
  const [modalMonto, setModalMonto] = useState('')
  const [modalDesc, setModalDesc] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [eliminando, setEliminando] = useState(null)
  const [aplicandoSugerido, setAplicandoSugerido] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [capitalEstricto, setCapitalEstricto] = useState(false)
  const [togglingEstricto, setTogglingEstricto] = useState(false)
  const [confirmEstricto, setConfirmEstricto] = useState(null)
  const [porRuta, setPorRuta] = useState([])
  // Orden manual de rutas directo en Capital por ruta (sincronizado con Rutas via /api/rutas/reordenar)
  const [ordenandoRutas, setOrdenandoRutas] = useState(false)
  const [dragRutaIdx, setDragRutaIdx] = useState(null)
  const [dragRutaOverIdx, setDragRutaOverIdx] = useState(null)
  const [ordenRutaEstado, setOrdenRutaEstado] = useState('') // '' | 'guardando' | 'guardado' | 'error'
  const saveOrdenRutaTimer = useRef(null)
  const pendingRutaIdsRef = useRef(null)
  const listaRutasCapRef = useRef(null)
  const tCapStart = useRef(null)
  const tCapNode = useRef(null)
  const tCapClone = useRef(null)
  const tCapIndex = useRef(null)
  const tCapOver = useRef(null)
  const [modalRutaId, setModalRutaId] = useState('') // '' = general (sin ruta)
  const [modalAbsorber, setModalAbsorber] = useState(false) // descontar prestamos activos al inyectar a ruta
  const [editMov, setEditMov] = useState(null)   // movimiento en edicion { id, monto, descripcion, tipo }
  const [editMonto, setEditMonto] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState('')

  const fetchResumen = useCallback(() => {
    fetch('/api/capital/resumen')
      .then(r => r.json())
      .then(d => setResumen(d))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const fetchConfig = useCallback(() => {
    fetch('/api/capital')
      .then(r => r.json())
      .then(d => {
        setCapitalEstricto(!!d?.config?.capitalEstricto)
        setPorRuta(Array.isArray(d?.porRuta) ? d.porRuta : [])
      })
      .catch(() => {})
  }, [])

  const fetchMovimientos = useCallback(() => {
    setLoadingMov(true)
    const params = new URLSearchParams({ page, limit: 15 })
    if (filtroTipo) params.set('tipo', filtroTipo)
    fetch(`/api/capital/movimientos?${params}`)
      .then(r => r.json())
      .then(d => {
        setMovimientos(d.movimientos || [])
        setTotalPages(d.totalPages || 1)
      })
      .catch(() => {})
      .finally(() => setLoadingMov(false))
  }, [page, filtroTipo])

  useEffect(() => { fetchResumen() }, [fetchResumen])
  useEffect(() => { fetchMovimientos() }, [fetchMovimientos])
  /* «Ver movimientos» de la Caja llega con `#movimientos`: la lista se pinta
     después de cargar, así que el navegador no encuentra dónde bajar al abrir.
     Se baja cuando ya está (DETALLES-CAJA-Y-CAPITAL #9). */
  const bajoAMovimientosRef = useRef(false)
  useEffect(() => {
    if (bajoAMovimientosRef.current || typeof window === 'undefined' || window.location.hash !== '#movimientos') return
    if (!movimientos.length) return
    bajoAMovimientosRef.current = true
    document.getElementById('movimientos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [movimientos])
  useEffect(() => { fetchConfig() }, [fetchConfig])

  const persistirOrdenRutas = useCallback(async (rutaIds) => {
    if (!Array.isArray(rutaIds) || !rutaIds.length) return
    pendingRutaIdsRef.current = null
    setOrdenRutaEstado('guardando')
    try {
      const res = await fetch('/api/rutas/reordenar', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rutaIds }),
      })
      if (!res.ok) throw new Error('fallo')
      setOrdenRutaEstado('guardado')
      setTimeout(() => setOrdenRutaEstado((e) => (e === 'guardado' ? '' : e)), 1500)
    } catch {
      setOrdenRutaEstado('error')
    }
  }, [])

  const programarGuardarOrdenRutas = useCallback((listaCompleta) => {
    const rutaIds = listaCompleta.filter((r) => r.activo !== false).map((r) => r.rutaId)
    if (!rutaIds.length) return
    pendingRutaIdsRef.current = rutaIds
    if (saveOrdenRutaTimer.current) clearTimeout(saveOrdenRutaTimer.current)
    setOrdenRutaEstado('guardando')
    saveOrdenRutaTimer.current = setTimeout(() => {
      persistirOrdenRutas(rutaIds)
    }, 550)
  }, [persistirOrdenRutas])

  const aplicarNuevoOrdenCapital = useCallback((desde, hasta) => {
    if (desde === null || hasta === null || desde === hasta) return
    setPorRuta((prev) => {
      const visibles = prev.filter((r) => r.capitalHabilitado)
      if (desde < 0 || hasta < 0 || desde >= visibles.length || hasta >= visibles.length) return prev
      const reordenadas = [...visibles]
      const [movida] = reordenadas.splice(desde, 1)
      reordenadas.splice(hasta, 0, movida)
      let cursor = 0
      const siguiente = prev.map((r) => (r.capitalHabilitado ? reordenadas[cursor++] : r))
      programarGuardarOrdenRutas(siguiente)
      return siguiente
    })
  }, [programarGuardarOrdenRutas])

  const terminarOrdenarRutas = useCallback(() => {
    if (saveOrdenRutaTimer.current) {
      clearTimeout(saveOrdenRutaTimer.current)
      saveOrdenRutaTimer.current = null
    }
    if (pendingRutaIdsRef.current) {
      persistirOrdenRutas(pendingRutaIdsRef.current)
    }
    setOrdenandoRutas(false)
    setDragRutaIdx(null)
    setDragRutaOverIdx(null)
  }, [persistirOrdenRutas])

  const onCapTouchStart = (e, i) => {
    const touch = e.touches[0]
    tCapStart.current = { y: touch.clientY, started: false, offsetY: null }
    tCapIndex.current = i
    tCapNode.current = e.currentTarget
  }
  const onCapTouchMove = (e) => {
    if (tCapIndex.current === null || !tCapStart.current) return
    const touch = e.touches[0]
    const dy = Math.abs(touch.clientY - tCapStart.current.y)
    if (!tCapStart.current.started && dy < 8) return
    e.preventDefault()
    if (!tCapStart.current.started) {
      tCapStart.current.started = true
      setDragRutaIdx(tCapIndex.current)
      const node = tCapNode.current
      if (node) {
        const rect = node.getBoundingClientRect()
        const clone = node.cloneNode(true)
        clone.style.position = 'fixed'
        clone.style.left = `${rect.left}px`
        clone.style.width = `${rect.width}px`
        clone.style.top = `${rect.top}px`
        clone.style.zIndex = '9999'
        clone.style.opacity = '0.95'
        clone.style.pointerEvents = 'none'
        clone.style.boxShadow = '0 10px 30px rgba(0,0,0,0.22)'
        clone.style.borderRadius = '12px'
        document.body.appendChild(clone)
        tCapClone.current = clone
        tCapStart.current.offsetY = touch.clientY - rect.top
      }
    }
    if (tCapClone.current && tCapStart.current.offsetY !== null) {
      tCapClone.current.style.top = `${touch.clientY - tCapStart.current.offsetY}px`
    }
    const items = listaRutasCapRef.current?.querySelectorAll('[data-cap-idx]')
    if (!items) return
    for (const el of items) {
      const rect = el.getBoundingClientRect()
      if (touch.clientY >= rect.top && touch.clientY <= rect.bottom) {
        const idx = Number(el.getAttribute('data-cap-idx'))
        if (idx !== tCapOver.current) {
          tCapOver.current = idx
          setDragRutaOverIdx(idx)
        }
        break
      }
    }
  }
  const onCapTouchEnd = () => {
    if (tCapClone.current) {
      tCapClone.current.remove()
      tCapClone.current = null
    }
    if (tCapStart.current?.started && tCapIndex.current !== null && tCapOver.current !== null && tCapIndex.current !== tCapOver.current) {
      aplicarNuevoOrdenCapital(tCapIndex.current, tCapOver.current)
    }
    tCapStart.current = null
    tCapNode.current = null
    tCapIndex.current = null
    tCapOver.current = null
    setDragRutaIdx(null)
    setDragRutaOverIdx(null)
  }

  const aplicarToggleEstricto = async (nuevoValor) => {
    setTogglingEstricto(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/capital', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ capitalEstricto: nuevoValor }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'No se pudo actualizar la configuración')
      setCapitalEstricto(!!data?.config?.capitalEstricto)
      setFeedback({
        tipo: 'ok',
        mensaje: nuevoValor
          ? 'Modo estricto activado. Ahora los préstamos requieren capital disponible.'
          : 'Modo estricto desactivado. Los préstamos ya no validan tu capital.',
      })
    } catch (err) {
      setFeedback({ tipo: 'error', mensaje: err.message })
    } finally {
      setTogglingEstricto(false)
      setConfirmEstricto(null)
    }
  }

  const handleEliminar = async (m) => {
    const label = TIPO_LABELS[m.tipo] || m.tipo
    const msg = m.tipo === 'traslado'
      ? `¿Deshacer el paso de ${formatMoney(m.monto)} (${m.descripcion})? Las dos cuentas vuelven como estaban.`
      : `Eliminar ${label.toLowerCase()} de ${formatMoney(m.monto)}? Se revertirá el efecto en el saldo.`
    if (!confirm(msg)) return
    setEliminando(m.id)
    try {
      const res = await fetch(`/api/capital/movimientos/${m.id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { alert(data.error || 'No se pudo eliminar el movimiento'); return }
      fetchResumen()
      fetchMovimientos()
    } finally {
      setEliminando(null)
    }
  }

  const abrirEditar = (m) => {
    setEditMov(m)
    setEditMonto(String(Math.round(m.monto || 0)))
    setEditDesc(m.descripcion || '')
    setEditError('')
  }

  const guardarEditar = async (e) => {
    e.preventDefault()
    if (!editMov) return
    const monto = Number(editMonto)
    if (!Number.isFinite(monto) || monto <= 0) { setEditError('Ingresa un monto válido'); return }
    setEditSaving(true)
    setEditError('')
    try {
      const res = await fetch(`/api/capital/movimientos/${editMov.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monto, descripcion: editDesc }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setEditError(data.error || 'No se pudo editar'); return }
      setEditMov(null)
      fetchResumen()
      fetchConfig()
      fetchMovimientos()
    } finally {
      setEditSaving(false)
    }
  }

  /* ⚠ CERRAR LA DEJA LIMPIA, también al cancelar (DETALLES-CAJA #25). Las
     cinco operaciones son la MISMA ventana: con «Cancelar» solo se cerraba, y
     «Cuadrar el saldo» abría con los $500.000 escritos en «Meto plata» y el
     botón «Cuadrar en $500.000» listo para tocar. */
  const cerrarModal = () => {
    setShowModal(false)
    setModalMonto('')
    setModalDesc('')
    setModalDireccion('ingreso')
    setModalRutaId('')
    setModalAbsorber(false)
    setError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      const res = await fetch('/api/capital', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: modalTipo,
          direccion: modalTipo === 'ajuste' ? modalDireccion : undefined,
          monto: Number(modalMonto),
          descripcion: modalDesc,
          ...(modalRutaId && { rutaId: modalRutaId }),
          ...(modalRutaId && modalTipo === 'inyeccion' && modalAbsorber && { absorberActivos: true }),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error al registrar')
      cerrarModal()
      fetchResumen()
      fetchConfig()
      setPage(1)
      fetchMovimientos()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const aplicarCapitalSugerido = async () => {
    const montoSugerido = Math.round(Number(resumen?.sugerido?.saldo || 0))
    if (!Number.isFinite(montoSugerido) || montoSugerido <= 0) {
      setFeedback({ tipo: 'error', mensaje: 'El capital sugerido debe ser mayor a 0 para poder aplicarlo.' })
      return
    }
    setAplicandoSugerido(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/capital', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo: 'capital_inicial', monto: montoSugerido, descripcion: 'Capital inicial aplicado desde capital sugerido' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'No se pudo aplicar el capital sugerido')
      setFeedback({ tipo: 'ok', mensaje: `Capital sugerido aplicado: ${formatMoney(montoSugerido)}.` })
      fetchResumen()
      setPage(1)
      fetchMovimientos()
    } catch (err) {
      setFeedback({ tipo: 'error', mensaje: err.message || 'No se pudo aplicar el capital sugerido' })
    } finally {
      setAplicandoSugerido(false)
    }
  }

  const abrirMovimientoRuta = (rutaId, tipo) => {
    setModalTipo(tipo)
    setModalRutaId(rutaId)
    setModalDireccion('ingreso')
    setError('')
    setShowModal(true)
  }

  if (loading) return (
    <>
      <CabeceraDetalle {...CABECERA_CAPITAL} profe={<PastillaProfe />} />
      <div className="space-y-3 pt-4 lg:pt-0">{[...Array(3)].map((_, i) => <div key={i} className="animate-pulse bg-[var(--cf-fill)] rounded-[16px] h-20" />)}</div>
    </>
  )

  const noConfigurado = resumen && !resumen.configurado
  const sugerido = resumen?.sugerido
  const saldoCapital = Math.round(Number(resumen?.saldo || 0))
  /* Solo con una cifra que se pueda aplicar. Con la caja en $0 enseñaba
     «Capital sugerido −$2.100.000 · Calidad alta» con el botón apagado: un
     número negativo con sello de calidad que no se puede usar (soporte de
     Oscar Oyola, 14 oct 2026, justo después de cuadrarle la caja). */
  const mostrarSugerido = Boolean(sugerido) && saldoCapital === 0 && Number(sugerido?.saldo) > 0
  const calidadSugerida = sugerido?.calidad || 'baja'
  const colorCalidad = calidadSugerida === 'alta' ? 'var(--cf-green-dark)' : calidadSugerida === 'media' ? 'var(--cf-gold)' : 'var(--cf-red-dark)'

  // ── «TODA TU PLATA» (T30-01) ──
  // El pie de la lámina lo llama «el error de fondo»: la pantalla enseñaba solo
  // lo que hay en caja, y el prestamista concluía que su negocio valía eso.
  // Su plata es la suma de las dos: lo que tiene listo MÁS lo que está en la
  // calle cobrándose. `capitalEnCalle` ya venía del endpoint
  // (`/api/capital/resumen`), solo que no se pintaba en ninguna parte.
  const enCalle = Math.round(Number(resumen?.cartera?.capitalEnCalle || 0))
  const todaLaPlata = saldoCapital + enCalle
  const pctListo = todaLaPlata > 0 ? Math.max(2, Math.round((saldoCapital / todaLaPlata) * 100)) : 0

  /* ══ LO QUE SE PUEDE HACER AQUÍ ═══════════════════════════════════════════
   *
   * Esta pantalla se llama «Mi plata» en el menú, y ahí empieza el problema:
   * quien busca «capital» no la encuentra por su nombre.
   *
   * ⚠ Y «SACAR PLATA» NO TIENE BOTÓN PROPIO. Hay que pulsar «Registrar
   * movimiento» —que dice inyección— y elegir «Saco plata» YA DENTRO del
   * modal. Medido en producción: 126 negocios mueven capital, y solo 5,5 veces
   * cada uno en dos meses. Es el perfil exacto de lo que se olvida y se acaba
   * preguntando por WhatsApp.
   *
   * Los sinónimos son lo que hace que esto sirva: no son los nombres de los
   * botones, son las palabras con las que la gente lo pide. */
  const accionesCapital = [
    { id: 'capital-meter', label: 'Meter plata al fondo', pista: 'Registrar una inyección',
      sinonimos: ['meter plata', 'meter capital', 'poner plata', 'inyeccion', 'inyectar',
        'agregar capital', 'aumentar el fondo', 'entro plata'],
      ejecutar: () => { setModalTipo('inyeccion'); setShowModal(true) } },
    { id: 'capital-sacar', label: 'Sacar plata del fondo', pista: 'Registrar un retiro',
      sinonimos: ['sacar plata', 'sacar capital', 'retirar', 'retiro', 'saque plata',
        'sacar dinero', 'me lleve plata'],
      ejecutar: () => { setModalTipo('retiro'); setShowModal(true) } },
    { id: 'capital-cuadrar', label: 'Cuadrar el saldo', pista: 'Cuando el real no coincide',
      sinonimos: ['cuadrar', 'ajustar el saldo', 'no me cuadra', 'corregir el saldo',
        'ajuste', 'esta mal el saldo'],
      ejecutar: () => { setModalTipo('ajuste'); setShowModal(true) } },
    { id: 'capital-inicial', label: 'Registrar el capital inicial', pista: 'Con cuánto arrancaste',
      sinonimos: ['capital inicial', 'con cuanto empece', 'lo que puse al principio',
        'configurar el capital'],
      disponible: !resumen?.configurado,
      ejecutar: () => { setModalTipo('capital_inicial'); setShowModal(true) } },
    { id: 'capital-estricto', label: 'Modo estricto del capital', pista: 'No prestar sin fondo',
      sinonimos: ['modo estricto', 'que no me deje prestar', 'bloquear si no hay plata'],
      disponible: Boolean(resumen?.configurado),
      /* ⚠ `capitalEstricto`, NO `resumen.modoEstricto`: ese campo no existe en
         el resumen y valdría `undefined` siempre, así que el interruptor
         ofrecería «activar» aunque ya estuviera activo. Un campo que no existe
         no da error; devuelve `undefined` y se lee como «apagado». */
      ejecutar: () => setConfirmEstricto(capitalEstricto ? 'desactivar' : 'activar') },
    { id: 'capital-ordenar-rutas', label: 'Ordenar rutas en capital', pista: 'Cambiar el orden de Capital por ruta',
      sinonimos: ['ordenar rutas', 'reordenar rutas', 'orden capital por ruta', 'mover ruta'],
      disponible: porRuta.filter((r) => r.capitalHabilitado).length > 1,
      ejecutar: () => {
        setOrdenandoRutas(true)
        setTimeout(() => document.getElementById('capital-por-ruta')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
      } },
  ]

  return (
    <div className="space-y-5">
      {/* ── TODA TU PLATA (T30-01) ──
          En el teléfono va DENTRO de la banda negra (`CabeceraDetalle`, 19 nov
          2026); en el PC sigue siendo esta tarjeta. La misma cifra, las mismas
          palabras: una sola cuenta, `todaLaPlata`. */}
      <CabeceraDetalle {...CABECERA_CAPITAL} profe={<PastillaProfe />}
        enLaBanda={todaLaPlata > 0 ? (
        <div style={{ color: '#F3F3F6', paddingTop: 18 }}>
          <span className="text-[10px] font-bold uppercase tracking-[.09em]" style={{ opacity: .65 }}>
            Toda tu plata
          </span>
          <p className="cf-fig mt-1 mb-3" style={{ fontSize: 30, letterSpacing: '-.03em' }}>
            {formatMoney(todaLaPlata)}
          </p>
          {/* La barra parte el total en sus dos mitades: sin ella, dos cifras
              sueltas no dicen cuál pesa más. */}
          <div className="h-[7px] rounded-full overflow-hidden flex" style={{ background: 'rgba(255,255,255,.14)' }}>
            <span style={{ width: `${pctListo}%`, background: '#2FBE6A' }} />
            <span style={{ flex: 1, background: '#F5B824' }} />
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] flex items-center gap-2" style={{ opacity: .8 }}>
                <span className="w-2 h-2 rounded-full" style={{ background: '#2FBE6A' }} />
                Lista para prestar
              </span>
              <span className="cf-fig text-[14px] font-bold" style={saldoCapital < 0 ? { color: '#FF8A80' } : undefined}>{formatMoney(saldoCapital)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] flex items-center gap-2" style={{ opacity: .8 }}>
                <span className="w-2 h-2 rounded-full" style={{ background: '#F5B824' }} />
                En la calle, cobrándose
              </span>
              <span className="cf-fig text-[14px] font-bold" style={{ color: '#F5B824' }}>
                {formatMoney(enCalle)}
              </span>
            </div>
          </div>
          {/* El aviso vivía en «Saldo del capital», que ahora solo sale cuando
              este bloque no está (18 nov 2026): aquí no se puede perder. */}
          {saldoCapital < 0 && (
            <p className="text-[13px] mt-3 font-semibold" style={{ color: '#FF8A80' }}>
              Capital en negativo: prestaste más de lo que tenías registrado.
            </p>
          )}
        </div>
        ) : null}
      />
      {aviso}
      {todaLaPlata > 0 && (
        <div className="hidden lg:block">
        <div className="p-4" style={{ background: '#15161A', color: '#F3F3F6', border: '1px solid rgba(255,255,255,.09)', borderRadius: 'var(--cf-r-hero)' }}>
          <span className="text-[10px] font-bold uppercase tracking-[.09em]" style={{ opacity: .65 }}>
            Toda tu plata
          </span>
          <p className="cf-fig mt-1 mb-3" style={{ fontSize: 30, letterSpacing: '-.03em' }}>
            {formatMoney(todaLaPlata)}
          </p>
          {/* La barra parte el total en sus dos mitades: sin ella, dos cifras
              sueltas no dicen cuál pesa más. */}
          <div className="h-[7px] rounded-full overflow-hidden flex" style={{ background: 'rgba(255,255,255,.14)' }}>
            <span style={{ width: `${pctListo}%`, background: '#2FBE6A' }} />
            <span style={{ flex: 1, background: '#F5B824' }} />
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] flex items-center gap-2" style={{ opacity: .8 }}>
                <span className="w-2 h-2 rounded-full" style={{ background: '#2FBE6A' }} />
                Lista para prestar
              </span>
              <span className="cf-fig text-[14px] font-bold" style={saldoCapital < 0 ? { color: '#FF8A80' } : undefined}>{formatMoney(saldoCapital)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] flex items-center gap-2" style={{ opacity: .8 }}>
                <span className="w-2 h-2 rounded-full" style={{ background: '#F5B824' }} />
                En la calle, cobrándose
              </span>
              <span className="cf-fig text-[14px] font-bold" style={{ color: '#F5B824' }}>
                {formatMoney(enCalle)}
              </span>
            </div>
          </div>
          {/* El aviso vivía en «Saldo del capital», que ahora solo sale cuando
              este bloque no está (18 nov 2026): aquí no se puede perder. */}
          {saldoCapital < 0 && (
            <p className="text-[13px] mt-3 font-semibold" style={{ color: '#FF8A80' }}>
              Capital en negativo: prestaste más de lo que tenías registrado.
            </p>
          )}
        </div>
        </div>
      )}

      {/* ── T31-01 · LAS DOS ENTRADAS, SEPARADAS ──
          «Registrar movimiento» es lo de cada semana y va en dorado. «Cuadrar
          el saldo» —el antiguo «ajuste manual»— sale del desplegable y tiene su
          propia entrada, en gris y con su explicacion: reescribe el saldo sin
          que haya entrado ni salido plata, y eso no es un movimiento mas. */}
      {/* La caja va ARRIBA de los botones: quien no encuentra «sacar plata» no
          la va a encontrar mirando más abajo. */}
      <RegistrarAcciones clave="capital" acciones={accionesCapital} />
      <QueNecesitas ejemplos={['sacar plata', 'cuadrar el saldo', 'capital inicial']} />

      {/* A todo el ancho y a 52 px (18 nov 2026): eran dos botones pequeños
          arrinconados a la derecha, en la pantalla de la plata. */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => { setModalTipo('ajuste'); setShowModal(true) }}
          title="Corrige el saldo cuando el real no coincide con el de la app. Queda registrado quién lo hizo y por qué."
          className="h-[52px] px-3 text-[15px] font-semibold rounded-[14px] transition-colors"
          style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)', color: 'var(--cf-ink)' }}
        >
          Cuadrar el saldo
        </button>
        <button
          onClick={() => { setModalTipo('inyeccion'); setShowModal(true) }}
          className="h-[52px] px-3 bg-[var(--cf-gold)] text-[var(--cf-gold-ink)] text-[15px] font-bold rounded-[14px] hover:opacity-90 transition-opacity"
        >
          Registrar movimiento
        </button>
      </div>

      {feedback && (
        <div
          className="rounded-[12px] px-4 py-3 text-sm border"
          style={feedback.tipo === 'ok'
            ? { color: 'var(--cf-green-dark)', borderColor: 'var(--cf-green)', background: 'var(--cf-green-pill-bg)' }
            : { color: 'var(--cf-red-dark)', borderColor: 'var(--cf-red-border)', background: 'var(--cf-red-pill-bg)' }}
        >
          {feedback.mensaje}
        </div>
      )}

      {noConfigurado && (
        <div className="bg-[var(--cf-surface)] border border-[var(--cf-border-strong)] rounded-[16px] px-5 py-5 text-center">
          <p className="text-[var(--cf-ink)] font-medium mb-2">Configura tu capital inicial</p>
          <p className="text-sm text-[var(--cf-ink-3)] mb-2">Registra con cuanto capital empiezas para que el sistema lleve el control automáticamente.</p>
          {mostrarSugerido && (
            <p className="text-sm text-[var(--cf-green-dark)] mb-4">
              Sugerencia por historial: <span className="font-semibold font-mono-display">{formatMoney(sugerido.saldo)}</span>
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            {mostrarSugerido && (
              <button
                onClick={aplicarCapitalSugerido}
                disabled={aplicandoSugerido || Number(sugerido?.saldo || 0) <= 0}
                className="px-5 py-2.5 bg-[var(--cf-green-dark)] text-[#0a1f14] text-sm font-semibold rounded-[10px] disabled:opacity-50 transition-colors"
              >
                {aplicandoSugerido ? 'Aplicando...' : 'Aplicar capital sugerido'}
              </button>
            )}
            <button
              onClick={() => { setModalTipo('capital_inicial'); setShowModal(true) }}
              className="px-5 py-2.5 bg-[var(--cf-gold)] text-[var(--cf-ink)] text-sm font-semibold rounded-[10px] hover:bg-[var(--cf-gold-dark)] transition-colors"
            >
              Registrar capital inicial
            </button>
          </div>
        </div>
      )}

      {/* ⚠ SOLO CUANDO NO ESTÁ «TODA TU PLATA» (18 nov 2026). Era la MISMA cifra
          que su «Lista para prestar» (`saldoCapital` = `resumen.saldo`), otra vez
          y en grande, justo debajo. Se queda para cuando aquel bloque no sale
          —sin plata ni préstamos, o con el total en cero o negativo—: entonces
          es la única que dice el saldo. */}
      {resumen?.configurado && todaLaPlata <= 0 && (() => {
        const heroColor = resumen.saldo >= 0 ? 'var(--cf-ink-2)' : 'var(--cf-red-dark)'
        return (
          <div
            className="cf-hero-card relative rounded-[20px] overflow-hidden"
            /* PLANA: tenía sombra, halo y trama de puntos del diseño anterior. */
            style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
          >
            <div className="relative px-5 py-5 sm:px-6 sm:py-6">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-1.5 h-1.5 rounded-full" style={{ background: heroColor, boxShadow: `0 0 5px ${heroColor}` }} />
                <p className="text-[11px] font-semibold uppercase tracking-[0.15em]" style={{ color: 'var(--cf-ink-2)' }}>Saldo del capital</p>
              </div>
              <p
                className="font-mono-display font-bold leading-none tracking-tight"
                style={{
                  color: resumen.saldo >= 0 ? 'var(--cf-green-dark)' : 'var(--cf-red-dark)',
                  fontSize: 'clamp(36px, 10vw, 52px)',
                  textShadow: 'none',
                }}
              >
                {formatMoney(resumen.saldo)}
              </p>
              {resumen.saldo < 0 && (
                <p className="text-[12px] mt-2 inline-flex items-center gap-1 px-2 py-1 rounded-full font-medium" style={{ background: 'rgba(239, 68, 68, 0.12)', color: 'var(--cf-red-dark)' }}>
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" /></svg>
                  Capital en negativo
                </p>
              )}
            </div>
          </div>
        )
      })()}

      {resumen?.configurado && resumen.cartera && (
        /* ── EN LA CALLE, ESTILO «MI CUENTA» (18 nov 2026) ──
           Antes repetía «Capital prestado», que es el «En la calle» del bloque de
           arriba (la misma `capitalEnCalle`). Queda solo lo que aquel no dice:
           cuántos préstamos son y cuánto falta por cobrar CON intereses. Cuando
           el bloque de arriba no sale, el capital prestado vuelve aquí. */
        <div className="rounded-[16px] overflow-hidden" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
          <p className="px-4 pt-4 pb-1 text-[15px] font-semibold" style={{ color: 'var(--cf-ink-3)' }}>En la calle</p>
          {[
            todaLaPlata <= 0 && { etiqueta: 'Capital prestado', valor: formatMoney(resumen.cartera.capitalEnCalle) },
            { etiqueta: 'Préstamos activos', valor: String(resumen.cartera.prestamosActivos ?? 0) },
            { etiqueta: 'Por cobrar, con intereses', valor: formatMoney(resumen.cartera.total) },
          ].filter(Boolean).map((f, i) => (
            <div key={f.etiqueta} className="flex items-baseline justify-between gap-3 px-4 py-3.5"
              style={{ borderTop: i === 0 ? 0 : '1px solid var(--cf-border)' }}>
              <span className="text-[16px]" style={{ color: 'var(--cf-ink-2)' }}>{f.etiqueta}</span>
              <span className="cf-fig text-[16px] font-semibold" style={{ color: 'var(--cf-ink)' }}>{f.valor}</span>
            </div>
          ))}
          {resumen.cartera.sinRuta > 0 && (
            <p className="px-4 pb-4 pt-1 text-[13px] leading-snug" style={{ color: 'var(--cf-gold-dark)' }}>
              {formatMoney(resumen.cartera.sinRuta)} en {resumen.cartera.prestamosSinRuta} préstamo{resumen.cartera.prestamosSinRuta !== 1 ? 's' : ''} de clientes sin ruta asignada
            </p>
          )}
        </div>
      )}

      {/* ── LA PLATA QUE SALIÓ Y NO VOLVIÓ ──────────────────────────────────
          «No entendí lo del préstamo de Frank» — Crediya, 25 ago 2026, después
          de hacer la resta a mano y ver que le faltaban $597.461.

          Cuando se borra un préstamo desembolsado en un día YA CERRADO, el
          capital no vuelve a la caja a propósito: devolverlo hoy rompería el
          cuadre de aquel día. Pero desaparecía del total sin una sola línea que
          lo dijera, y de ahí salen las preguntas. Ahora sale con su nombre, su
          importe y el porqué. */}
      {(resumen?.capitalNoDevuelto?.monto ?? 0) > 0 && (
        /* ⚠ NEUTRO, NO ROJO. El rojo dice «algo está mal» y aquí no lo está:
           es plata que salió de verdad hace meses y el sistema hace bien en no
           devolverla sola. Lo que faltaba era CONTARLO, no dar una alarma. */
        <div className="rounded-[16px] px-5 py-4"
          style={{
            background: 'var(--cf-card)',
            border: '1px solid var(--cf-border-strong)',
          }}
        >
          <div className="flex items-start gap-2.5">
            <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="var(--cf-ink-3)" strokeWidth={1.9}
              viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm font-semibold" style={{ color: 'var(--cf-ink)' }}>
                  Salió y no volvió
                </p>
                <p className="text-base font-bold font-mono-display" style={{ color: 'var(--cf-ink)' }}>
                  {formatMoney(resumen.capitalNoDevuelto.monto)}
                </p>
              </div>
              <p className="text-xs mt-1" style={{ color: 'var(--cf-ink-3)' }}>
                Préstamos que borraste después del día en que los entregaste. Esa plata
                no vuelve sola a la caja: hacerlo hoy dañaría el cuadre de aquel día.
                {/* 14 dic 2026: en Prestamos juan 19 de 20 eran copias borradas y
                    creadas otra vez; decir «salió de verdad» era falso para ellas. */}
                {' '}Si borraste alguno para crearlo de nuevo,
                esa plata se está contando dos veces: escríbenos a soporte y lo arreglamos.
              </p>
              <div className="mt-2.5 space-y-1">
                {resumen.capitalNoDevuelto.casos.map((c, i) => (
                  <div key={i} className="flex items-baseline justify-between gap-3">
                    {/* Nunca recortado: es lo que identifica al cliente. */}
                    <span className="text-[12px] min-w-0" style={{ color: 'var(--cf-ink-2)', overflowWrap: 'anywhere' }}>{c.nombre}</span>
                    <span className="text-[12px] font-semibold font-mono-display shrink-0" style={{ color: 'var(--cf-ink-2)' }}>
                      {formatMoney(c.monto)}
                    </span>
                  </div>
                ))}
                {(resumen.capitalNoDevuelto.mas ?? 0) > 0 && (
                  <p className="text-[12px] pt-0.5" style={{ color: 'var(--cf-ink-3)' }}>
                    y {resumen.capitalNoDevuelto.mas} préstamo{resumen.capitalNoDevuelto.mas === 1 ? '' : 's'} más
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {resumen?.configurado && (
        <div className="bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-[16px] px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-[var(--cf-ink)]">Modo estricto</p>
              <p className="text-xs text-[var(--cf-ink-3)] mt-1">
                {capitalEstricto
                  ? 'Activado: no podrás crear préstamos si no tienes capital suficiente.'
                  : 'Desactivado: puedes crear préstamos aunque no tengas capital (saldo puede quedar negativo).'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmEstricto(capitalEstricto ? 'desactivar' : 'activar')}
              disabled={togglingEstricto}
              className={`px-3 py-1.5 text-xs font-semibold rounded-[10px] transition-colors ${
                capitalEstricto
                  ? 'bg-[var(--cf-green-pill-bg)] text-[var(--cf-green-dark)] border border-[var(--cf-green)]'
                  : 'bg-[var(--cf-fill)] text-[var(--cf-ink-3)] border border-[var(--cf-border)]'
              }`}
            >
              {capitalEstricto ? 'Activo' : 'Inactivo'}
            </button>
          </div>
        </div>
      )}

      {confirmEstricto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <div className="bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-[16px] w-full max-w-md p-5">
            <h3 className="text-base font-semibold text-[var(--cf-ink)] mb-2">
              {confirmEstricto === 'activar' ? 'Activar modo estricto' : 'Desactivar modo estricto'}
            </h3>
            {confirmEstricto === 'activar' ? (
              <div className="text-sm text-[var(--cf-ink)] space-y-2">
                <p>Al activar este modo:</p>
                <ul className="list-disc pl-5 space-y-1 text-[var(--cf-ink-2)]">
                  <li>No podrás crear préstamos si no tienes capital suficiente.</li>
                  <li>Cuando falte capital, se abrirá un aviso para inyectar el faltante.</li>
                  <li>Tu saldo de capital nunca quedará en negativo.</li>
                </ul>
              </div>
            ) : (
              <div className="text-sm text-[var(--cf-ink)] space-y-2">
                <p>Al desactivar este modo:</p>
                <ul className="list-disc pl-5 space-y-1 text-[var(--cf-ink-2)]">
                  <li>Podrás crear préstamos aunque no tengas capital registrado.</li>
                  <li>Tu saldo de capital puede quedar en negativo sin advertencia.</li>
                </ul>
              </div>
            )}
            <div className="flex gap-2 mt-5">
              <button type="button" onClick={() => setConfirmEstricto(null)} disabled={togglingEstricto}
                className="flex-1 px-4 py-2 bg-[var(--cf-fill)] text-[var(--cf-ink)] text-sm font-semibold rounded-[10px]">
                Cancelar
              </button>
              <button type="button" onClick={() => aplicarToggleEstricto(confirmEstricto === 'activar')} disabled={togglingEstricto}
                className={`flex-1 px-4 py-2 text-sm font-semibold rounded-[10px] disabled:opacity-50 ${
                  confirmEstricto === 'activar'
                    ? 'bg-[var(--cf-green-dark)] text-[#0a1f14]'
                    : 'bg-[var(--cf-red-dark)] text-[var(--cf-ink)]'
                }`}>
                {togglingEstricto ? 'Aplicando...' : (confirmEstricto === 'activar' ? 'Activar' : 'Desactivar')}
              </button>
            </div>
          </div>
        </div>
      )}

      {mostrarSugerido && (
        <div className="bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-[16px] px-5 py-4">
          <div className="flex items-center justify-between gap-3 mb-2">
            <p className="text-[11px] text-[var(--cf-ink-3)] uppercase tracking-wide">Capital sugerido</p>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full" style={{ background: `color-mix(in srgb, ${colorCalidad} 13%, transparent)`, color: colorCalidad }}>
              Calidad {calidadSugerida}
            </span>
          </div>
          <p className="text-2xl font-bold font-mono-display text-[var(--cf-gold)]">{formatMoney(sugerido.saldo)}</p>
          <p className="text-[11px] text-[var(--cf-ink-3)] mt-1">Tu saldo está en cero. Puedes aplicarlo como capital inicial con un clic.</p>
          <button type="button" onClick={aplicarCapitalSugerido}
            disabled={aplicandoSugerido || Number(sugerido?.saldo || 0) <= 0}
            className="mt-3 px-4 py-2 bg-[var(--cf-green-dark)] text-[#0a1f14] text-sm font-semibold rounded-[10px] disabled:opacity-50 transition-colors">
            {aplicandoSugerido ? 'Aplicando...' : 'Aplicar como saldo del capital'}
          </button>
        </div>
      )}

      {resumen?.mes && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Prestado', value: formatMoney(resumen.mes.desembolsado), sub: `${resumen.mes.prestamosOtorgados} préstamos`, color: 'var(--cf-gold-dark)',
              icon: <svg className="w-full h-full" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 8.25H7.5a2.25 2.25 0 00-2.25 2.25v9a2.25 2.25 0 002.25 2.25h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25H15M9 12l3 3m0 0l3-3m-3 3V2.25" /></svg> },
            { label: 'Cobrado', value: formatMoney(resumen.mes.recaudado), sub: `${resumen.mes.pagosRecibidos} pagos`, color: 'var(--cf-green-dark)',
              icon: <svg className="w-full h-full" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 8.25H7.5a2.25 2.25 0 00-2.25 2.25v9a2.25 2.25 0 002.25 2.25h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25H15m-6 6l3-3m0 0l3 3m-3-3v6.75" /></svg> },
            { label: 'Gastos', value: formatMoney(resumen.mes.gastos), sub: 'del mes', color: 'var(--cf-red-dark)',
              icon: <svg className="w-full h-full" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25M6.75 12h.008v.008H6.75V12z" /></svg> },
          ].map((s, i) => (
            <div key={i} className="rounded-[16px] px-4 py-3 kpi-lift"
              style={{ background: `var(--cf-card)`, border: `1px solid color-mix(in srgb, ${s.color} 22%, transparent)` }}>
              <div className="flex items-center gap-1.5 mb-1">
                <div className="w-5 h-5 rounded-[6px] flex items-center justify-center" style={{ background: `color-mix(in srgb, ${s.color} 18%, transparent)`, color: s.color }}>
                  <span className="w-3 h-3">{s.icon}</span>
                </div>
                <p className="text-[10px] font-extrabold uppercase tracking-[.07em]" style={{ color: s.color }}>{s.label}</p>
              </div>
              <p className="text-[16px] font-bold font-mono-display leading-tight" style={{ color: 'var(--cf-ink)' }}>{s.value}</p>
              <p className="text-[10px] mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>{s.sub}</p>
            </div>
          ))}
          {/* ⚠ SE LLAMABA «BALANCE NETO» Y SALÍA EN ROJO AL PRESTAR MÁS DE LO COBRADO.
              La cuenta es legítima —cobrado − prestado − gastos es lo que se movió
              la caja en el mes—, pero con ese nombre y ese color un mes de muchos
              préstamos, que es un mes BUENO, se leía como una pérdida. DESIGN.md,
              números · 5: «si una fórmula puede dar rojo en un caso bueno, está
              mal… prestar no es gastar». La FÓRMULA no se toca (19 sep 2026): cambia
              el nombre, se va el color y el pie dice qué significa. La ganancia del
              mes vive en el inicio, y es interés cobrado − gastos. */}
          {(() => {
            const flujo = resumen.mes.flujoNeto ?? 0
            return (
              <div className="rounded-[16px] px-4 py-3 kpi-lift"
                style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
                <div className="flex items-center gap-1.5 mb-1">
                  <div className="w-5 h-5 rounded-[6px] flex items-center justify-center" style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink-2)' }}>
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
                    </svg>
                  </div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[.07em]" style={{ color: 'var(--cf-ink-2)' }}>La caja este mes</p>
                </div>
                <p className="text-[16px] font-bold font-mono-display leading-tight" style={{ color: 'var(--cf-ink)' }}>
                  {flujo >= 0 ? '+' : '−'}{formatMoney(Math.abs(flujo))}
                </p>
                <p className="text-[10px] mt-0.5 leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
                  {flujo >= 0 ? 'Entró más de lo que salió.' : 'Salió más de lo que entró: prestaste más de lo que cobraste.'} No es tu ganancia.
                </p>
              </div>
            )
          })()}
        </div>
      )}

      {/* Capital por ruta — sub-bolsas individuales (solo rutas con capital habilitado) */}
      {(() => {
        const rutasConCapital = porRuta.filter((r) => r.capitalHabilitado)
        if (rutasConCapital.length === 0) return null
        return (
        <div id="capital-por-ruta" className="bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-[16px] px-4 py-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--cf-ink-3)] uppercase tracking-wide">Capital por ruta</p>
              {ordenandoRutas && (
                <p className="text-[11px] mt-0.5" style={{ color: ordenRutaEstado === 'error' ? 'var(--cf-red-dark)' : 'var(--cf-ink-3)' }}>
                  {ordenRutaEstado === 'guardando'
                    ? 'Guardando orden...'
                    : ordenRutaEstado === 'guardado'
                      ? 'Orden guardado en toda la app'
                      : ordenRutaEstado === 'error'
                        ? 'Error al guardar el orden'
                        : 'Arrastra o usa las flechas · se aplica también en Rutas y Caja'}
                </p>
              )}
            </div>
            {rutasConCapital.length > 1 && (
              ordenandoRutas ? (
                <button
                  type="button"
                  onClick={terminarOrdenarRutas}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-xs font-bold shrink-0 transition-colors"
                  style={{ background: 'var(--cf-ink)', color: 'var(--cf-surface)' }}
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.4} viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  Listo
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setOrdenandoRutas(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] text-xs font-semibold shrink-0 transition-colors"
                  style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)', color: 'var(--cf-ink-2)' }}
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 7.5L7.5 3m0 0L12 7.5M7.5 3v13.5m13.5 0L16.5 21m0 0L12 16.5m4.5 4.5V7.5" />
                  </svg>
                  Ordenar
                </button>
              )
            )}
          </div>

          {ordenandoRutas ? (
            <div className="space-y-2" ref={listaRutasCapRef}>
              {rutasConCapital.map((r, i) => (
                <div
                  key={r.rutaId}
                  data-cap-idx={i}
                  draggable
                  onDragStart={() => setDragRutaIdx(i)}
                  onDragOver={(e) => { e.preventDefault(); setDragRutaOverIdx(i) }}
                  onDrop={() => {
                    if (dragRutaIdx !== null && dragRutaIdx !== i) aplicarNuevoOrdenCapital(dragRutaIdx, i)
                    setDragRutaIdx(null)
                    setDragRutaOverIdx(null)
                  }}
                  onDragEnd={() => { setDragRutaIdx(null); setDragRutaOverIdx(null) }}
                  onTouchStart={(e) => onCapTouchStart(e, i)}
                  onTouchMove={onCapTouchMove}
                  onTouchEnd={onCapTouchEnd}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-[12px] border transition-all"
                  style={{
                    background: 'var(--cf-card)',
                    borderColor: dragRutaOverIdx === i ? 'var(--cf-gold)' : 'var(--cf-border-strong)',
                    opacity: dragRutaIdx === i ? 0.45 : 1,
                    cursor: 'grab',
                    touchAction: 'none',
                  }}
                >
                  <svg className="w-5 h-5 shrink-0" style={{ color: 'var(--cf-ink-3)' }} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="9" cy="6" r="1.5" /><circle cx="15" cy="6" r="1.5" />
                    <circle cx="9" cy="12" r="1.5" /><circle cx="15" cy="12" r="1.5" />
                    <circle cx="9" cy="18" r="1.5" /><circle cx="15" cy="18" r="1.5" />
                  </svg>
                  <span
                    className="cf-fig w-6 h-6 rounded-[8px] flex items-center justify-center text-[11px] font-bold shrink-0"
                    style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink-2)' }}
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold leading-snug" style={{ color: 'var(--cf-ink)' }}>{r.nombre}</p>
                    <p className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>
                      {r.cobrador ? `${r.cobrador} · ` : ''}<span className="cf-fig font-medium">{formatMoney(r.saldoCapital)}</span>
                    </p>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => aplicarNuevoOrdenCapital(i, i - 1)}
                      disabled={i === 0}
                      className="w-7 h-7 flex items-center justify-center rounded-[8px] disabled:opacity-30 transition-opacity"
                      style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink)' }}
                      aria-label={`Subir ${r.nombre}`}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" /></svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => aplicarNuevoOrdenCapital(i, i + 1)}
                      disabled={i === rutasConCapital.length - 1}
                      className="w-7 h-7 flex items-center justify-center rounded-[8px] disabled:opacity-30 transition-opacity"
                      style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink)' }}
                      aria-label={`Bajar ${r.nombre}`}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
          <div className="space-y-2.5">
            {rutasConCapital.map((r) => (
              <div key={r.rutaId} className="rounded-[12px] border border-[var(--cf-border)] p-3" style={{ background: 'var(--cf-card)' }}>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate" style={{ color: 'var(--cf-ink)' }}>{r.nombre}</p>
                    {r.cobrador && <p className="text-[10px] truncate" style={{ color: 'var(--cf-ink-3)' }}>{r.cobrador}</p>}
                  </div>
                  {/* ⚠ EL ROJO ES PARA LO QUE VA MAL, y un negativo casi nunca
                      lo está. Medido sobre las 28 rutas en negativo: 14 es el
                      ajuste de arranque, 12 nunca recibieron capital y SOLO 3
                      son sobregiro de verdad. Pintar las 28 igual es lo que
                      hace que el dueño no distinga las 3 que sí importan. */}
                  <p className="text-base font-bold font-mono-display shrink-0"
                     style={{ color: r.saldoCapital >= 0 ? 'var(--cf-ink-2)'
                       : esAlarma(r) ? 'var(--cf-red-dark)' : 'var(--cf-ink-3)' }}>
                    {formatMoney(r.saldoCapital)}
                  </p>
                </div>

                {/* POR QUÉ ESTÁ EN NEGATIVO.
                    Antes salía la cifra en rojo y nada más: el dueño lee que le
                    falta plata, y no falta —el libro cuadra—. Sin la causa no
                    puede hacer nada con el número; con ella, dos de los tres
                    casos se arreglan registrando un dato. */}
                {(() => {
                  const porQue = porQueNegativa(r)
                  if (!porQue) return null
                  const alarma = porQue.causa === 'sobregiro'
                  return (
                    <div className="mt-2 rounded-[10px] px-2.5 py-2" style={{
                      background: alarma ? 'var(--cf-red-bg)' : 'var(--cf-fill)',
                      border: `1px solid ${alarma ? 'var(--cf-red-border)' : 'var(--cf-border)'}`,
                    }}>
                      <p className="text-[11px] font-bold" style={{
                        color: alarma ? 'var(--cf-red-dark)' : 'var(--cf-ink-2)',
                      }}>{porQue.titulo}</p>
                      <p className="text-[11px] leading-snug mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>
                        {porQue.detalle}
                        {porQue.sinEso != null && (
                          <> Sin ese descuento tendría <span className="font-semibold cf-fig"
                            style={{ color: 'var(--cf-ink-2)' }}>{formatMoney(porQue.sinEso)}</span>.</>
                        )}
                      </p>
                    </div>
                  )
                })()}
                <div className="grid grid-cols-3 gap-2 mt-2 text-[10px]" style={{ color: 'var(--cf-ink-3)' }}>
                  <span>Agregado: <span className="font-semibold" style={{ color: 'var(--cf-green-dark)' }}>{formatMoney(r.inyectado)}</span></span>
                  <span>Prestado: <span className="font-semibold" style={{ color: 'var(--cf-gold-dark)' }}>{formatMoney(r.prestado)}</span></span>
                  <span>Cobrado: <span className="font-semibold" style={{ color: 'var(--cf-ink-2)' }}>{formatMoney(r.recaudado)}</span></span>
                </div>
                {/* Solo cuando NO suman, y con lo que falta en cifras. Salía
                    siempre: Zona Norte, con $1.000.000 agregado y nada más, decía
                    «No suman el saldo» sumando exacto (19 oct 2026). */}
                {(() => {
                  const suma = Math.round((r.inyectado || 0) - (r.prestado || 0) + (r.recaudado || 0))
                  if (suma === Math.round(r.saldoCapital || 0)) return null
                  const otros = [['retiros', r.retirado], ['gastos', r.gastos], ['reservas', r.arranqueAbsorbido]]
                    .filter(([, v]) => Math.round(v || 0) > 0)
                    .map(([n, v]) => `${n} ${formatMoney(v)}`)
                  return (
                    <p className="text-[10px] mt-1" style={{ color: 'var(--cf-ink-3)' }}>
                      {otros.length ? `Para llegar al saldo faltan: ${otros.join(', ')}.` : 'Para llegar al saldo faltan otros ajustes de la ruta.'}
                    </p>
                  )
                })()}
                <div className="flex gap-2 mt-2.5">
                  <button type="button" onClick={() => abrirMovimientoRuta(r.rutaId, 'inyeccion')}
                    className="flex-1 py-1.5 rounded-[8px] text-xs font-semibold transition-colors"
                    style={{ background: 'var(--cf-green-pill-bg)', color: 'var(--cf-green-dark)', border: '1px solid var(--cf-green)' }}>
                    Agregar dinero
                  </button>
                  <button type="button" onClick={() => abrirMovimientoRuta(r.rutaId, 'retiro')}
                    className="flex-1 py-1.5 rounded-[8px] text-xs font-semibold transition-colors"
                    style={{ background: 'var(--cf-red-pill-bg)', color: 'var(--cf-red-dark)', border: '1px solid var(--cf-red-border)' }}>
                    Retirar dinero
                  </button>
                </div>
              </div>
            ))}
          </div>
          )}
        </div>
        )
      })()}

      <div id="movimientos" className="bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-[16px] px-4 py-4">
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-semibold text-[var(--cf-ink-3)] uppercase tracking-wide">Movimientos</p>
          <select value={filtroTipo} onChange={(e) => { setFiltroTipo(e.target.value); setPage(1) }}
            className="text-xs bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[var(--cf-ink-3)] rounded-lg px-2 py-1">
            <option value="">Todos</option>
            <option value="capital_inicial">Capital inicial</option>
            <option value="inyeccion">Metiste plata</option>
            <option value="retiro">Retiros</option>
            <option value="desembolso">Prestados</option>
            <option value="recaudo">Cobrados</option>
            <option value="gasto">Gastos</option>
            <option value="ajuste">Ajustes</option>
            <option value="traslado">Entre cuentas</option>
          </select>
        </div>

        {loadingMov ? (
          <div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="animate-pulse bg-[var(--cf-fill)] rounded-[10px] h-14" />)}</div>
        ) : movimientos.length === 0 ? (
          <p className="text-sm text-[var(--cf-ink-3)] text-center py-6">No hay movimientos registrados</p>
        ) : (
          <div className="space-y-0 divide-y divide-[var(--cf-border)]">
            {filasDeMovimientos(movimientos).map((m) => (
              <div key={m.id} className="flex items-center justify-between py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                      style={{ background: `color-mix(in srgb, ${TIPO_COLORS[m.tipo]} 12%, transparent)`, color: TIPO_COLORS[m.tipo] }}>
                      {TIPO_LABELS[m.tipo] || m.tipo}
                    </span>
                  </div>
                  {m.descripcion && <p className="text-xs text-[var(--cf-ink-3)] mt-0.5 truncate">{m.descripcion}</p>}
                  {/* Un gasto lleva la fecha del gasto, al mediodía: su hora sale
                      de cuándo se anotó, no «12:00 p. m.» (#26). */}
                  <p className="text-[10px] text-[var(--cf-ink-3)] mt-0.5">{cuandoMovimientoDeGasto(m) ?? fechaCorta(m.createdAt)}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0 ml-3">
                  <div className="text-right">
                    {/* La pareja de una puesta en cero va en una sola fila, sin
                        signo: no cambia el capital del negocio (#45). */}
                    {/* Entre cuentas tampoco lleva signo: la plata cambia de cuenta,
                        no de dueño. */}
                    <p className={`text-sm font-bold ${m.enCero || m.entreCuentas ? 'text-[var(--cf-ink-3)]' : esMovimientoIngreso(m) ? 'text-[var(--cf-green-dark)]' : 'text-[var(--cf-red-dark)]'}`}>
                      {m.enCero ? formatMoney(0) : m.entreCuentas ? formatMoney(m.monto) : `${esMovimientoIngreso(m) ? '+' : '-'}${formatMoney(m.monto)}`}
                    </p>
                    <p className="text-[10px] text-[var(--cf-ink-3)]">Saldo: {formatMoney(m.saldoNuevo)}</p>
                  </div>
                  {(TIPOS_MANUALES.includes(m.tipo) || m.entreCuentas) && !m.enCero && (
                    <>
                      {!m.entreCuentas && <button type="button" onClick={() => abrirEditar(m)} title="Editar movimiento"
                        className="w-7 h-7 flex items-center justify-center rounded-[8px] text-[var(--cf-gold)] hover:bg-[var(--cf-fill)] transition-colors">
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                        </svg>
                      </button>}
                      <button type="button" onClick={() => handleEliminar(m)} disabled={eliminando === m.id} title={m.entreCuentas ? 'Deshacer el paso entre cuentas' : 'Eliminar movimiento'}
                        className="w-7 h-7 flex items-center justify-center rounded-[8px] text-[var(--cf-red-dark)] hover:bg-[var(--cf-red-pill-bg)] disabled:opacity-50 transition-colors">
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 mt-4 pt-3 border-t border-[var(--cf-border)]">
            <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}
              className="text-xs text-[var(--cf-ink-3)] hover:text-[var(--cf-ink)] disabled:opacity-30 disabled:cursor-not-allowed">
              Anterior
            </button>
            <span className="text-xs text-[var(--cf-ink-3)]">{page} / {totalPages}</span>
            <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}
              className="text-xs text-[var(--cf-ink-3)] hover:text-[var(--cf-ink)] disabled:opacity-30 disabled:cursor-not-allowed">
              Siguiente
            </button>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div className="bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-[16px] w-full max-w-md p-5">
            <h2 className="text-lg font-bold text-[var(--cf-ink)]">
              {modalTipo === 'ajuste' ? 'Cuadrar el saldo'
                : modalTipo === 'capital_inicial' ? 'Registrar capital inicial'
                : 'Mover plata de tu fondo'}
            </h2>
            {/* CUANTO HAY AHORA, arriba del todo. Es contra esa cifra contra la
                que se decide cuanto meter o sacar. */}
            <p className="text-xs mb-4 mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>
              Tienes {formatMoney(saldoCapital)} listos para prestar
            </p>
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* ── T31-01 · DOS TARJETAS, NO UN DESPLEGABLE ──
                  Era un `<select>` del SISTEMA OPERATIVO con cuatro cosas
                  distintas dentro. Se veia como Windows, no como la app, y
                  ponia al mismo nivel «meter plata» —que se hace cada semana—
                  con «ajuste manual», que reescribe el saldo.

                  «Capital inicial» sale de aqui: se usa UNA VEZ en la vida y ya
                  tiene su camino en el arranque, en la tarjeta de capital
                  sugerido de mas arriba.

                  «Ajuste manual» tambien sale, y tiene su propia entrada en la
                  columna de la derecha, con la advertencia de que queda
                  registrado. Mezclarlo con «agregar dinero» es como se pierde
                  la trazabilidad de una caja. */}
              {modalTipo !== 'capital_inicial' && modalTipo !== 'ajuste' && (
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: 'inyeccion', titulo: 'Meto plata', ayuda: 'Pones dinero tuyo en el fondo para prestar', signo: 'M12 5v14M5 12h14' },
                    { id: 'retiro',    titulo: 'Saco plata', ayuda: 'Retiras dinero del fondo para ti',           signo: 'M5 12h14' },
                  ].map((op) => {
                    const activa = modalTipo === op.id
                    return (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => setModalTipo(op.id)}
                        className="text-left rounded-[14px] p-3.5 transition-all"
                        style={{
                          background: 'var(--cf-card)',
                          border: activa ? '1.5px solid var(--cf-gold)' : '1px solid var(--cf-border)',
                          boxShadow: activa ? '0 0 0 3px var(--cf-gold-focus)' : 'none',
                        }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 6 }}>
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                            width: 26, height: 26, borderRadius: 999, flex: 'none',
                            background: activa ? 'var(--cf-gold)' : 'var(--cf-fill)',
                          }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none"
                              stroke={activa ? 'var(--cf-gold-ink)' : 'var(--cf-ink-3)'}
                              strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                              <path d={op.signo} />
                            </svg>
                          </span>
                          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--cf-ink)' }}>{op.titulo}</span>
                        </span>
                        <span style={{ display: 'block', fontSize: 12, lineHeight: 1.45, color: 'var(--cf-ink-3)' }}>
                          {op.ayuda}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Cuando se entra por «cuadrar el saldo», se dice que se esta
                  haciendo y que queda anotado. No es un movimiento mas. */}
              {modalTipo === 'ajuste' && (
                <div className="rounded-[14px] p-3.5" style={{
                  background: 'var(--cf-gold-tint)',
                  border: '1px solid var(--cf-gold-border)',
                }}>
                  <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--cf-gold-text)', margin: 0 }}>
                    Estás cuadrando el saldo
                  </p>
                  <p style={{ fontSize: 12, lineHeight: 1.45, color: 'var(--cf-ink-2)', margin: '4px 0 0' }}>
                    Esto reescribe el saldo sin que haya entrado ni salido plata.
                    Queda registrado quién lo hizo y por qué.
                  </p>
                </div>
              )}
              {/* ⚠ METER PLATA SE PUEDE EN CUALQUIER RUTA (DETALLES-RUTAS #10, decisión
                  de Carlos). Este es el único sitio para meter o sacar plata de una
                  ruta, pero solo listaba las que ya tenían capital propio: a una ruta
                  que ya existía no había forma de activárselo. Al meterle plata, el
                  servidor la marca con capital propio (`/api/capital`). Sacar o
                  cuadrar sigue siendo solo en las que ya lo llevan. */}
              {(() => {
                const elegibles = porRuta.filter((r) => r.activo !== false
                  && (modalTipo === 'inyeccion' || r.capitalHabilitado))
                if (!elegibles.length || modalTipo === 'capital_inicial') return null
                const elegida = porRuta.find((r) => r.rutaId === modalRutaId)
                return (
                  <div>
                    <label className="text-xs text-[var(--cf-ink-3)] mb-1 block">Ruta (opcional)</label>
                    <select value={modalRutaId} onChange={(e) => setModalRutaId(e.target.value)}
                      className="w-full bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[var(--cf-ink)] rounded-[10px] px-3 py-2.5 text-sm">
                      <option value="">General (sin ruta)</option>
                      {elegibles.map((r) => (
                        <option key={r.rutaId} value={r.rutaId}>
                          {r.capitalHabilitado ? r.nombre : `${r.nombre} · activa su capital`}
                        </option>
                      ))}
                    </select>
                    {elegida && !elegida.capitalHabilitado && (
                      <p className="text-xs mt-1.5 leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
                        Con esta entrada, {elegida.nombre} empieza a llevar su propia plata, desde cero: lo que cobre y preste se suma y se resta aquí.
                      </p>
                    )}
                  </div>
                )
              })()}
              {modalTipo === 'ajuste' && (
                <div>
                  <label className="text-xs text-[var(--cf-ink-3)] mb-1 block">Dirección del ajuste</label>
                  <div className="grid grid-cols-2 gap-2">
                    {['ingreso', 'egreso'].map(dir => (
                      <button key={dir} type="button" onClick={() => setModalDireccion(dir)}
                        className={['h-10 rounded-[10px] border text-sm font-semibold transition-all',
                          modalDireccion === dir
                            ? dir === 'ingreso'
                              ? 'bg-[var(--cf-green-pill-bg)] border-[var(--cf-green)] text-[var(--cf-green-dark)]'
                              : 'bg-[var(--cf-red-pill-bg)] border-[var(--cf-red-border)] text-[var(--cf-red-dark)]'
                            : 'bg-[var(--cf-surface)] border-[var(--cf-border)] text-[var(--cf-ink-3)]',
                        ].join(' ')}>
                        {dir === 'ingreso' ? 'Entrada' : 'Salida'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <label className="text-xs text-[var(--cf-ink-3)] mb-1 block">Cuánto</label>
                <MoneyInput value={modalMonto} onChange={(e) => setModalMonto(e.target.value)} placeholder="0" />
              </div>

              {/* ── EN QUE QUEDA EL SALDO ──
                  El modal no lo decia. Se metian tres millones y habia que
                  cerrarlo y mirar la cifra de arriba para saber en cuanto
                  quedaba el fondo — con lo cual el movimiento se hacia a ciegas.
                  `AntesDespues` es el mismo bloque que usa renovar. */}
              {(() => {
                const m = Math.round(Number(String(modalMonto).replace(/[^0-9]/g, '')) || 0)
                if (!(m > 0)) return null
                // `esIngreso` incluye el capital inicial, que el servidor SUMA: la
                // lista a mano lo dejaba fuera y el «antes → después» lo pintaba
                // bajando (DETALLES-CAJA-Y-CAPITAL #8).
                const sube = esIngreso(modalTipo) || (modalTipo === 'ajuste' && modalDireccion === 'ingreso')
                const despues = sube ? saldoCapital + m : saldoCapital - m
                return (
                  <AntesDespues
                    etiqueta="Antes → después"
                    concepto="Listo para prestar"
                    antes={formatMoney(saldoCapital)}
                    despues={formatMoney(despues)}
                    tono={despues < 0 ? 'empeora' : sube ? 'mejora' : 'neutro'}
                    resumen={despues < 0
                      ? `Te quedarías en negativo por ${formatMoney(Math.abs(despues))}.`
                      : null}
                  />
                )
              })()}
              {/* Absorber: solo al inyectar a una ruta que ya tiene prestamos activos */}
              {modalRutaId && modalTipo === 'inyeccion' && (() => {
                const r = porRuta.find(x => x.rutaId === modalRutaId)
                // Si la ruta ya absorbio sus prestamos previos una vez, no volver a ofrecer.
                // La que empieza hoy su capital arranca en cero: se ofrece aunque tenga
                // reservas de antes (`ultimasPuestasEnCero`, DETALLES-RUTAS #10).
                if (!r || (r.capitalHabilitado && (r.arranqueAbsorbido || 0) > 0)) return null
                return (
                  <div className="rounded-[10px] border border-[var(--cf-border)] p-3" style={{ background: 'var(--cf-surface)' }}>
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input type="checkbox" checked={modalAbsorber} onChange={(e) => setModalAbsorber(e.target.checked)} className="mt-0.5 accent-[#6366f1]" />
                      <span className="text-xs text-[var(--cf-ink-2)]">
                        Si esta ruta ya tiene préstamos activos de antes, descontar lo que falta por cobrar (con intereses) de esta inyección. El sistema calcula el monto exacto.
                      </span>
                    </label>
                  </div>
                )
              })()}
              <div>
                <label className="text-xs text-[var(--cf-ink-3)] mb-1 block">Descripción (opcional)</label>
                <input type="text" value={modalDesc} onChange={(e) => setModalDesc(e.target.value)}
                  placeholder="Ej: Capital para iniciar el mes"
                  className="w-full bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[var(--cf-ink)] rounded-[10px] px-3 py-2.5 text-sm" />
              </div>
              {error && <p className="text-sm text-[var(--cf-red-dark)]">{error}</p>}
              <div className="flex gap-3">
                <button type="button" onClick={cerrarModal}
                  className="flex-1 px-4 py-2.5 border border-[var(--cf-border)] text-[var(--cf-ink-3)] rounded-[10px] text-sm hover:bg-[var(--cf-fill)] transition-colors">
                  Cancelar
                </button>
                <button type="submit" disabled={saving}
                  className="flex-1 px-4 py-2.5 bg-[var(--cf-gold)] text-[var(--cf-ink)] font-semibold rounded-[10px] text-sm hover:bg-[var(--cf-gold-dark)] disabled:opacity-50 transition-colors">
                  {saving ? 'Guardando…' : (() => {
                    const m = Math.round(Number(String(modalMonto).replace(/[^0-9]/g, '')) || 0)
                    if (!(m > 0)) return 'Registrar'
                    const verbo = modalTipo === 'ajuste' ? 'Cuadrar en'
                      : modalTipo === 'retiro' ? 'Sacar'
                      : 'Meter'
                    return `${verbo} ${formatMoney(m)}`
                  })()}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: editar movimiento manual (corregir monto mal escrito) */}
      {editMov && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div className="bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-[16px] w-full max-w-md p-5">
            <h2 className="text-lg font-bold text-[var(--cf-ink)] mb-1">Editar movimiento</h2>
            <p className="text-xs text-[var(--cf-ink-3)] mb-4">
              Corrige el monto de este {TIPO_LABELS[editMov.tipo]?.toLowerCase() || 'movimiento'}. Se recalculará el saldo.
            </p>
            <form onSubmit={guardarEditar} className="space-y-4">
              <div>
                <label className="text-xs text-[var(--cf-ink-3)] mb-1 block">Monto</label>
                <MoneyInput value={editMonto} onChange={(e) => setEditMonto(e.target.value)} placeholder="0" />
              </div>
              <div>
                <label className="text-xs text-[var(--cf-ink-3)] mb-1 block">Descripción (opcional)</label>
                <input type="text" value={editDesc} onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[var(--cf-ink)] rounded-[10px] px-3 py-2.5 text-sm" />
              </div>
              {editError && <p className="text-sm text-[var(--cf-red-dark)]">{editError}</p>}
              <div className="flex gap-3">
                <button type="button" onClick={() => { setEditMov(null); setEditError('') }}
                  className="flex-1 px-4 py-2.5 border border-[var(--cf-border)] text-[var(--cf-ink-3)] rounded-[10px] text-sm hover:bg-[var(--cf-fill)] transition-colors">
                  Cancelar
                </button>
                <button type="submit" disabled={editSaving}
                  className="flex-1 px-4 py-2.5 bg-[var(--cf-gold)] text-[var(--cf-ink)] font-semibold rounded-[10px] text-sm hover:bg-[var(--cf-gold-dark)] disabled:opacity-50 transition-colors">
                  {editSaving ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
