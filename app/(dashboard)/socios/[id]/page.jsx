'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { useCabecera } from '@/components/armazon/Armazon'
import HojaInferior from '@/components/cf/HojaInferior'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import MoneyInput from '@/components/ui/MoneyInput'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { SkeletonCard } from '@/components/ui/Skeleton'
import EmptyState from '@/components/ui/EmptyState'
import { CuentaSocio } from '@/components/pantallas/Socios'
import { formatMoney, telefonoParaWhatsApp } from '@/lib/i18n'
import { useCountry } from '@/hooks/useCountry'
import { RegistrarAcciones } from '@/components/acciones/AccionesProvider'
import QueNecesitas from '@/components/acciones/QueNecesitas'
import { formatearTasa } from '@/lib/adaptadores/prestamos'
import { TIPOS_MOVIMIENTO_SOCIO } from '@/lib/dinero/socios-cuenta'
import { generarPngEstadoCuentaSocio } from '@/lib/socio-dibujo'

const ATAJOS_PCT = [20, 30, 50, 100]

export default function SocioDetallePage() {
  const { id } = useParams()
  const router = useRouter()
  const { esOwner, session, loading: authLoading } = useAuth()
  const { country } = useCountry()
  const fmt = (v) => formatMoney(v, country)

  const [socio, setSocio] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [confirmEliminarSocio, setConfirmEliminarSocio] = useState(false)
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [generandoPng, setGenerandoPng] = useState(false)
  const [avisoPng, setAvisoPng] = useState('')

  const acciones = useMemo(() => (
    <button
      type="button"
      onClick={() => setMenuAbierto(true)}
      aria-label="Más acciones"
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: 34, height: 34, borderRadius: 999, flex: 'none',
        background: 'transparent', border: 0, cursor: 'pointer',
        color: 'inherit',
      }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" />
      </svg>
    </button>
  ), [])
  useCabecera({ titulo: socio?.nombre || 'Socio', acciones })
  const [loadingEliminar, setLoadingEliminar] = useState(false)

  // Modal de movimiento: 'pago' (ganancia) | 'aporte' (capital) | 'retiro' (devolver capital)
  const [modalAporte, setModalAporte] = useState(false)
  const [tipoAporte, setTipoAporte] = useState('pago')
  const [montoAporte, setMontoAporte] = useState('')
  const [notaAporte, setNotaAporte] = useState('')
  const [fechaAporte, setFechaAporte] = useState('')
  const [loadingAporte, setLoadingAporte] = useState(false)

  const [editando, setEditando] = useState(false)
  const [formEdit, setFormEdit] = useState({})
  const [loadingEdit, setLoadingEdit] = useState(false)

  const [confirmEliminar, setConfirmEliminar] = useState(null)
  const [anioLiquidacion, setAnioLiquidacion] = useState(new Date().getFullYear())

  const cargar = useCallback(async () => {
    try {
      setLoading(true)
      setError('')
      const res = await fetch(`/api/socios/${id}`, { cache: 'no-store' })
      if (!res.ok) throw new Error('Error al cargar socio')
      setSocio(await res.json())
    } catch {
      setError('No se pudo cargar el socio.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { cargar() }, [cargar])

  const abrirEdicion = () => {
    if (!socio) return
    setFormEdit({
      nombre: socio.nombre,
      cedula: socio.cedula || '',
      telefono: socio.telefono || '',
      notas: socio.notas || '',
      porcentajeDefault: socio.porcentajeDefault != null ? String(socio.porcentajeDefault) : '',
    })
    setMenuAbierto(false)
    setEditando(true)
  }

  const abrirModalMovimiento = (tipo, montoSugerido = '') => {
    setTipoAporte(tipo)
    setMontoAporte(montoSugerido ? String(Math.round(montoSugerido)) : '')
    setNotaAporte('')
    setFechaAporte('')
    setModalAporte(true)
  }

  const registrarAporte = async () => {
    if (!montoAporte || Number(montoAporte) <= 0) return
    setLoadingAporte(true)
    try {
      const res = await fetch(`/api/socios/${id}/aportes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monto: Number(montoAporte),
          nota: notaAporte,
          tipo: tipoAporte,
          ...(fechaAporte && { fecha: fechaAporte }),
        }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d.error || 'Error')
      }
      setModalAporte(false)
      setMontoAporte('')
      setNotaAporte('')
      setFechaAporte('')
      cargar()
    } catch (e) {
      alert(e.message)
    } finally {
      setLoadingAporte(false)
    }
  }

  const eliminarAporte = async (aporteId) => {
    try {
      const res = await fetch(`/api/socios/${id}/aportes?aporteId=${aporteId}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Error al eliminar')
      setConfirmEliminar(null)
      cargar()
    } catch (e) {
      alert(e.message)
    }
  }

  const guardarEdicion = async () => {
    setLoadingEdit(true)
    try {
      const res = await fetch(`/api/socios/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formEdit,
          porcentajeDefault: formEdit.porcentajeDefault === '' ? null : Number(formEdit.porcentajeDefault),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Error al guardar')
      setEditando(false)
      cargar()
    } catch (e) {
      alert(e.message)
    } finally {
      setLoadingEdit(false)
    }
  }

  const eliminarSocio = async () => {
    setLoadingEliminar(true)
    try {
      const res = await fetch(`/api/socios/${id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Error al eliminar')
      router.push('/socios')
    } catch (e) {
      alert(e.message)
      setConfirmEliminarSocio(false)
    } finally {
      setLoadingEliminar(false)
    }
  }

  const toggleActivo = async () => {
    try {
      const res = await fetch(`/api/socios/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activo: !socio.activo }),
      })
      if (!res.ok) throw new Error('Error')
      cargar()
    } catch (e) {
      alert(e.message)
    }
  }

  if (authLoading) return null

  if (!esOwner) {
    return <div className="p-4 text-center" style={{ color: 'var(--cf-ink-3)' }}>No tienes acceso.</div>
  }

  if (loading) {
    return <div className="space-y-3 pb-28"><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
  }

  if (error || !socio) {
    return (
      <div className="pb-28">
        <div
          className="cf-card-shadow rounded-[20px] p-6 text-center"
          style={{ background: 'color-mix(in srgb, var(--cf-red-dark) 8%, var(--cf-card))', border: '1px solid color-mix(in srgb, var(--cf-red-dark) 30%, transparent)' }}
        >
          <p className="font-semibold mb-2" style={{ color: 'var(--cf-red-dark)' }}>{error || 'Socio no encontrado'}</p>
          <div className="flex items-center justify-center gap-4 mt-3">
            <button onClick={cargar} className="text-sm underline" style={{ color: 'var(--cf-red-dark)' }}>Reintentar</button>
            <button onClick={() => router.back()} className="text-sm underline opacity-70" style={{ color: 'var(--cf-ink-3)' }}>Volver</button>
          </div>
        </div>
      </div>
    )
  }

  const capitalInvertido = socio.capitalInvertido ?? Math.max(0, (socio.capitalAportado ?? socio.totalAportes ?? 0) - (socio.totalRetiros || 0))
  const haGanado = socio.haGanado ?? (socio.utilidadesAsignadas > 0 ? socio.utilidadesAsignadas : (socio.interesesCobrados || 0))
  const yaPagado = socio.totalPagosGanancia ?? 0
  const leDebes = socio.leDebes ?? Math.max(0, haGanado - yaPagado)
  const capitalEnCalle = socio.capitalEnCalle ?? 0
  const enMora = socio.capitalEnMora ?? 0

  const prestamosConInteresAnio = socio.prestamos
    .map((p) => ({ ...p, interesAnio: p.interesesPorAnio?.[anioLiquidacion] || 0 }))
    .filter((p) => p.interesAnio > 0)
  const interesesAnio = prestamosConInteresAnio.reduce((acc, p) => acc + p.interesAnio, 0)
  const aportesAnio = (socio.aportes || []).filter(a => a.tipo === 'aporte' && new Date(a.fecha).getFullYear() === anioLiquidacion).reduce((a, b) => a + b.monto, 0)
  const pagosAnio = (socio.aportes || []).filter(a => a.tipo === 'pago' && new Date(a.fecha).getFullYear() === anioLiquidacion).reduce((a, b) => a + b.monto, 0)
  const retirosAnio = (socio.aportes || []).filter(a => a.tipo === 'retiro' && new Date(a.fecha).getFullYear() === anioLiquidacion).reduce((a, b) => a + b.monto, 0)
  const baseRoi = capitalInvertido > 0 ? capitalInvertido : aportesAnio
  const roiAnio = baseRoi > 0 ? Math.round((interesesAnio / baseRoi) * 100) : 0

  const movimientos = (socio.aportes ?? []).map((a) => {
    const meta = TIPOS_MOVIMIENTO_SOCIO[a.tipo] ?? TIPOS_MOVIMIENTO_SOCIO.aporte
    return {
      id: a.id,
      tipo: meta.tono,
      concepto: meta.concepto,
      detalle: [
        new Date(a.fecha).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }),
        a.nota,
      ].filter(Boolean).join(' · '),
      monto: `${meta.signo}${fmt(a.monto)}`,
    }
  })

  const compartirEstadoPng = async () => {
    if (generandoPng) return
    setGenerandoPng(true)
    setAvisoPng('')
    try {
      const { blob, nombreArchivo } = await generarPngEstadoCuentaSocio({
        nombre: socio.nombre,
        negocio: session?.user?.organizationName || '',
        capitalInvertido,
        haGanado,
        totalPagosGanancia: yaPagado,
        leDebes,
        capitalEnCalle,
        prestamosActivos: socio.prestamos.filter((p) => p.estado === 'activo').length,
        participacionPct: socio.participacionPct,
        formatear: fmt,
      })
      if (!blob) return
      const file = new File([blob], nombreArchivo, { type: 'image/png' })
      if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `Estado de cuenta · ${socio.nombre}` })
      } else {
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = nombreArchivo
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        setTimeout(() => URL.revokeObjectURL(url), 1500)
        setAvisoPng('Imagen descargada')
        setTimeout(() => setAvisoPng(''), 2500)
      }
    } catch { /* canceló compartir */ } finally {
      setGenerandoPng(false)
    }
  }

  const mandarCuentaWhatsApp = () => {
    const t = [
      `Hola ${socio.nombre}, tu estado de cuenta al día de hoy:`,
      `• Capital invertido: *${fmt(capitalInvertido)}*`,
      `• Ganancias acumuladas: *${fmt(haGanado)}*`,
      `• Ganancias ya entregadas: ${fmt(yaPagado)}`,
      leDebes > 0 ? `• *Pendiente por entregarte: ${fmt(leDebes)}*` : '• Estás *al día* en ganancias.',
      socio.prestamos.length > 0 ? `• En la calle: ${fmt(capitalEnCalle)} (${socio.prestamos.length} ${socio.prestamos.length === 1 ? 'préstamo' : 'préstamos'}).` : null,
    ].filter(Boolean).join('\n')
    const num = telefonoParaWhatsApp(socio.telefono)
    window.open(num
      ? `https://wa.me/${num}?text=${encodeURIComponent(t)}`
      : `https://wa.me/?text=${encodeURIComponent(t)}`, '_blank', 'noopener,noreferrer')
  }

  const accionesSocio = [
    { id: 'socio-pago', label: 'Pagarle ganancia al socio', pista: 'Sin bajar su capital invertido',
      sinonimos: ['pagarle', 'pagar ganancia', 'le pague', 'entregar intereses', 'liquidar'],
      ejecutar: () => abrirModalMovimiento('pago', leDebes > 0 ? leDebes : '') },
    { id: 'socio-aporte', label: 'Registrar que puso plata', pista: 'Un aporte al capital',
      sinonimos: ['aporte', 'metio plata', 'puso plata', 'agrego capital', 'aporto', 'entrego plata', 'nuevo aporte'],
      ejecutar: () => abrirModalMovimiento('aporte') },
    { id: 'socio-retiro', label: 'Registrar que le devolví plata', pista: 'Retiro de su capital invertido',
      sinonimos: ['retiro', 'le devolvi', 'saco plata', 'le entregue', 'devolucion', 'le di plata'],
      ejecutar: () => abrirModalMovimiento('retiro') },
    { id: 'socio-editar', label: 'Editar los datos del socio', pista: 'Nombre, teléfono, porcentaje',
      sinonimos: ['editar', 'corregir', 'cambiar el nombre', 'cambiar el porcentaje', 'cambiar el telefono'],
      ejecutar: abrirEdicion },
    { id: 'socio-eliminar', label: 'Eliminar el socio', pista: 'No se puede deshacer',
      sinonimos: ['eliminar', 'borrar socio', 'quitar socio', 'se salio'],
      ejecutar: () => { setMenuAbierto(false); setConfirmEliminarSocio(true) } },
  ]

  return (
    <div className="max-w-2xl mx-auto">
      <CuentaSocio
        leDebesEtiqueta={leDebes > 0 ? 'Le debes en ganancias' : 'Al día en ganancias'}
        leDebes={fmt(leDebes)}
        subHero={(
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginTop: -4 }}>
            <span className="cf-num" style={{ fontSize: 13, color: '#A3A8B2' }}>
              Su capital hoy: <strong style={{ color: '#FFFFFF' }}>{fmt(capitalInvertido)}</strong>
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              {socio.participacionPct != null && socio.participacionPct > 0 && (
                <span className="cf-num" style={{
                  padding: '2px 9px', borderRadius: 999, fontSize: 11, fontWeight: 700,
                  background: 'rgba(245,197,24,0.16)', color: '#F5C518',
                }}>
                  {String(socio.participacionPct).replace('.', ',')}% capital
                </span>
              )}
              {socio.porcentajeDefault != null && (
                <span className="cf-num" style={{
                  padding: '2px 9px', borderRadius: 999, fontSize: 11, fontWeight: 700,
                  background: 'rgba(47,190,106,0.16)', color: '#2FBE6A',
                }}>
                  {socio.porcentajeDefault}% en préstamos
                </span>
              )}
            </span>
          </div>
        )}
        puso={fmt(socio.capitalAportado ?? socio.totalAportes)}
        haGanado={fmt(haGanado)}
        leHasDado={fmt(yaPagado)}
        prestamos={socio.prestamos.length}
        montoEnCalle={fmt(capitalEnCalle)}
        montoEnMora={fmt(enMora)}
        movimientos={movimientos}
        accionesRapidas={(
          <div data-acciones-socio="1" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
            <button
              type="button"
              onClick={() => abrirModalMovimiento('pago', leDebes > 0 ? leDebes : '')}
              style={{
                height: 44, borderRadius: 12, border: 0, cursor: 'pointer',
                background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)',
                font: 'inherit', fontSize: 13, fontWeight: 800,
              }}
            >
              Pagarle
            </button>
            <button
              type="button"
              onClick={() => abrirModalMovimiento('aporte')}
              style={{
                height: 44, borderRadius: 12, cursor: 'pointer',
                background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
                color: 'var(--cf-ink)', font: 'inherit', fontSize: 13, fontWeight: 700,
              }}
            >
              Aporte
            </button>
            <button
              type="button"
              onClick={compartirEstadoPng}
              disabled={generandoPng}
              style={{
                height: 44, borderRadius: 12, cursor: generandoPng ? 'wait' : 'pointer',
                background: '#141519', color: '#F5C518',
                border: '1px solid rgba(245,197,24,0.34)',
                font: 'inherit', fontSize: 13, fontWeight: 800,
                opacity: generandoPng ? 0.7 : 1,
              }}
            >
              {generandoPng ? 'Creando…' : (avisoPng || 'Cuenta PNG')}
            </button>
          </div>
        )}
        onBorrarMovimiento={(m) => setConfirmEliminar(m.id)}
        onVerPrestamos={() => router.push(`/prestamos?socio=${socio.id}`)}
        onMandarCuenta={mandarCuentaWhatsApp}
        onPagar={() => abrirModalMovimiento('pago', leDebes > 0 ? leDebes : '')}
      >
      <div className="space-y-4">
        {/* Liquidación anual */}
        <div
          className="cf-card-shadow rounded-[20px] p-4"
          style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
        >
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[14px] font-semibold" style={{ color: 'var(--cf-ink)' }}>
              Liquidación {anioLiquidacion}
            </h2>
            <div className="flex gap-1">
              <button
                type="button"
                aria-label="Año anterior"
                onClick={() => setAnioLiquidacion((a) => a - 1)}
                className="w-8 h-8 rounded-[8px] flex items-center justify-center"
                style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink-2)' }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                aria-label="Año siguiente"
                onClick={() => setAnioLiquidacion((a) => a + 1)}
                className="w-8 h-8 rounded-[8px] flex items-center justify-center"
                style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink-2)' }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </button>
            </div>
          </div>

          {prestamosConInteresAnio.length === 0 && !aportesAnio && !pagosAnio && !retirosAnio ? (
            <p className="text-[13px]" style={{ color: 'var(--cf-ink-3)' }}>Sin movimientos en {anioLiquidacion}</p>
          ) : (
            <>
              {prestamosConInteresAnio.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2.5 gap-3" style={{ borderBottom: '1px solid var(--cf-border)' }}>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink)', overflowWrap: 'anywhere' }}>
                      {p.clienteNombre}
                    </p>
                    <p className="text-[12px] cf-num" style={{ color: 'var(--cf-ink-3)' }}>
                      {fmt(p.montoPrestado)} al {formatearTasa(p.tasaInteres)}%
                      {p.socioPorcentaje != null ? ` · ${p.socioPorcentaje}% para socio` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[13px] font-bold cf-num" style={{ color: 'var(--cf-green-dark)' }}>
                      {fmt(p.interesAnio)}
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>
                      {p.estado === 'activo' ? 'Activo' : 'Completado'}
                    </p>
                  </div>
                </div>
              ))}

              {(aportesAnio > 0 || pagosAnio > 0 || retirosAnio > 0) && (
                <div className="pt-2.5 mt-1 space-y-1.5" style={{ borderTop: '1px dashed var(--cf-border)' }}>
                  {aportesAnio > 0 && (
                    <div className="flex justify-between text-[12px]">
                      <span style={{ color: 'var(--cf-ink-3)' }}>Aportes en {anioLiquidacion}</span>
                      <span className="font-semibold cf-num" style={{ color: 'var(--cf-ink)' }}>+{fmt(aportesAnio)}</span>
                    </div>
                  )}
                  {pagosAnio > 0 && (
                    <div className="flex justify-between text-[12px]">
                      <span style={{ color: 'var(--cf-ink-3)' }}>Ganancias pagadas en {anioLiquidacion}</span>
                      <span className="font-semibold cf-num" style={{ color: 'var(--cf-gold-dark)' }}>−{fmt(pagosAnio)}</span>
                    </div>
                  )}
                  {retirosAnio > 0 && (
                    <div className="flex justify-between text-[12px]">
                      <span style={{ color: 'var(--cf-ink-3)' }}>Retiros de capital en {anioLiquidacion}</span>
                      <span className="font-semibold cf-num" style={{ color: 'var(--cf-red-dark)' }}>−{fmt(retirosAnio)}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="pt-3 mt-1 space-y-1">
                <div className="flex items-center justify-between">
                  <p className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink)' }}>Intereses {anioLiquidacion}</p>
                  <p className="text-[16px] font-bold cf-num" style={{ color: 'var(--cf-green-dark)' }}>{fmt(interesesAnio)}</p>
                </div>
                <div className="flex items-center justify-between">
                  <p className="text-[12px]" style={{ color: 'var(--cf-ink-3)' }}>Rendimiento (ROI)</p>
                  <p className="text-[13px] font-semibold cf-num" style={{ color: roiAnio > 0 ? 'var(--cf-green-dark)' : 'var(--cf-ink-3)' }}>{roiAnio}%</p>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Préstamos del socio */}
        <div
          className="cf-card-shadow rounded-[20px] p-4"
          style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
        >
          <h2 className="text-[14px] font-semibold mb-3" style={{ color: 'var(--cf-ink)' }}>
            Préstamos ({socio.prestamos.length})
          </h2>
          {socio.prestamos.length === 0 ? (
            <EmptyState
              pose="busca"
              titulo="Sin préstamos asociados"
              hint="Al crear un préstamo puedes asignarle un porcentaje de los intereses a este socio."
              size={64}
            />
          ) : (
            <div className="space-y-2.5">
              {socio.prestamos.map((p) => {
                const pctSocio = p.socioPorcentaje ?? 100
                return (
                  <div
                    key={p.id}
                    className="rounded-[14px] p-3"
                    style={{ background: 'var(--cf-surface)', border: '1px solid var(--cf-border)' }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold" style={{ color: 'var(--cf-ink)', overflowWrap: 'anywhere' }}>
                          {p.clienteNombre}
                        </p>
                        <span
                          className="inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-bold cf-num"
                          style={{
                            background: 'color-mix(in srgb, var(--cf-gold) 16%, transparent)',
                            color: 'var(--cf-gold-dark)',
                          }}
                        >
                          {pctSocio}% de intereses
                        </span>
                      </div>
                      <span
                        className="text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0"
                        style={{
                          background: p.estado === 'activo'
                            ? 'color-mix(in srgb, var(--cf-green-dark) 12%, transparent)'
                            : 'color-mix(in srgb, var(--cf-ink-3) 12%, transparent)',
                          color: p.estado === 'activo' ? 'var(--cf-green-dark)' : 'var(--cf-ink-3)',
                        }}
                      >
                        {p.estado === 'activo' ? 'Activo' : 'Completado'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 mt-3 pt-2.5" style={{ borderTop: '1px solid var(--cf-border)' }}>
                      <div>
                        <p className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>Capital</p>
                        <p className="text-[13px] font-semibold cf-num" style={{ color: 'var(--cf-ink)' }}>{fmt(p.montoPrestado)}</p>
                      </div>
                      <div>
                        <p className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>Cobrado</p>
                        <p className="text-[13px] font-semibold cf-num" style={{ color: 'var(--cf-ink)' }}>{fmt(p.totalPagado)}</p>
                      </div>
                      <div>
                        <p className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>Su parte</p>
                        <p className="text-[13px] font-bold cf-num" style={{ color: 'var(--cf-green-dark)' }}>
                          {fmt(p.interesSocio ?? p.interesesCobrados)}
                        </p>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {socio.notas && (
          <div
            className="cf-card-shadow rounded-[20px] p-4"
            style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
          >
            <h2 className="text-[14px] font-semibold mb-2" style={{ color: 'var(--cf-ink)' }}>Notas</h2>
            <p className="text-[13px] whitespace-pre-wrap" style={{ color: 'var(--cf-ink-2)' }}>{socio.notas}</p>
          </div>
        )}

        <div style={{ paddingTop: 2 }}>
          <RegistrarAcciones clave="socio" acciones={accionesSocio} />
          <QueNecesitas ejemplos={['metio plata', 'le devolvi', 'editar']} />
        </div>
      </div>
      </CuentaSocio>

      {/* Modal registrar movimiento (3 tipos claros: Pago ganancia · Aporte · Retiro capital) */}
      <Modal
        open={modalAporte}
        onClose={() => setModalAporte(false)}
        title={
          tipoAporte === 'pago'
            ? 'Pagar ganancia al socio'
            : tipoAporte === 'retiro'
              ? 'Devolver capital al socio'
              : 'Registrar aporte de capital'
        }
      >
        <div className="space-y-4">
          {/* Selector de 3 tipos */}
          <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Tipo de movimiento">
            {[
              { id: 'pago', label: 'Pagar ganancia' },
              { id: 'aporte', label: 'Puso plata' },
              { id: 'retiro', label: 'Retiro capital' },
            ].map((op) => {
              const activa = tipoAporte === op.id
              return (
                <button
                  key={op.id}
                  type="button"
                  role="tab"
                  aria-selected={activa}
                  onClick={() => setTipoAporte(op.id)}
                  style={{
                    height: 38, borderRadius: 10, cursor: 'pointer',
                    font: 'inherit', fontSize: 12, fontWeight: 700,
                    background: activa ? '#141519' : 'var(--cf-surface)',
                    color: activa ? '#F5C518' : 'var(--cf-ink-2)',
                    border: activa ? '1px solid #141519' : '1px solid var(--cf-border)',
                  }}
                >
                  {op.label}
                </button>
              )
            })}
          </div>

          {tipoAporte === 'pago' && (
            <div className="rounded-[12px] px-3 py-2.5 text-[12px] space-y-2" style={{ background: 'color-mix(in srgb, var(--cf-green-dark) 10%, transparent)', color: 'var(--cf-ink-2)' }}>
              <p>Sale de caja como pago de ganancias y baja <strong>«Le debes»</strong>, sin reducir su capital invertido ({fmt(capitalInvertido)}).</p>
              {leDebes > 0 && (
                <button
                  type="button"
                  onClick={() => setMontoAporte(String(Math.round(leDebes)))}
                  className="text-[12px] font-bold underline"
                  style={{ color: 'var(--cf-green-dark)' }}
                >
                  Usar todo lo que le debes ({fmt(leDebes)})
                </button>
              )}
            </div>
          )}

          {tipoAporte === 'retiro' && (
            <p className="text-[12px] px-3 py-2 rounded-[12px]" style={{ background: 'color-mix(in srgb, var(--cf-gold-dark) 10%, transparent)', color: 'var(--cf-gold-dark)' }}>
              Devuelve parte de su capital invertido (disponible: {fmt(capitalInvertido)}) y sale de la caja del negocio.
            </p>
          )}

          <MoneyInput
            label={
              tipoAporte === 'pago'
                ? 'Monto de ganancia a entregar'
                : tipoAporte === 'retiro'
                  ? 'Capital a devolver'
                  : 'Monto del aporte'
            }
            value={montoAporte}
            onChange={(e) => setMontoAporte(e.target.value)}
          />
          <Input
            label="Fecha"
            type="date"
            value={fechaAporte}
            onChange={(e) => setFechaAporte(e.target.value)}
          />
          <Input
            label="Nota (opcional)"
            value={notaAporte}
            onChange={(e) => setNotaAporte(e.target.value)}
            placeholder={
              tipoAporte === 'pago'
                ? 'Ej: Transferencia Nequi ganancias de diciembre'
                : tipoAporte === 'retiro'
                  ? 'Ej: Devolución parcial de capital'
                  : 'Ej: Aporte adicional de capital'
            }
          />
          <div className="flex gap-3 pt-2">
            <Button variant="secondary" onClick={() => setModalAporte(false)} className="flex-1">Cancelar</Button>
            <Button onClick={registrarAporte} loading={loadingAporte} className="flex-1">
              {tipoAporte === 'pago' ? 'Registrar pago' : tipoAporte === 'retiro' ? 'Registrar retiro' : 'Registrar aporte'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal editar socio (incluye % habitual) */}
      <Modal open={editando} onClose={() => setEditando(false)} title="Editar socio">
        <div className="space-y-4">
          <Input label="Nombre" value={formEdit.nombre || ''} onChange={(e) => setFormEdit((f) => ({ ...f, nombre: e.target.value }))} />
          <Input label="Cédula" value={formEdit.cedula || ''} onChange={(e) => setFormEdit((f) => ({ ...f, cedula: e.target.value }))} />
          <Input label="Teléfono" value={formEdit.telefono || ''} onChange={(e) => setFormEdit((f) => ({ ...f, telefono: e.target.value }))} />

          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
              % habitual de intereses por préstamo (opcional)
            </label>
            <div className="flex items-center gap-1.5">
              {ATAJOS_PCT.map((v) => {
                const activa = formEdit.porcentajeDefault !== '' && Math.abs(Number(formEdit.porcentajeDefault) - v) < 0.05
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setFormEdit((f) => ({ ...f, porcentajeDefault: String(v) }))}
                    style={{
                      flex: 1, height: 36, borderRadius: 10, cursor: 'pointer',
                      font: 'inherit', fontSize: 12, fontWeight: 700,
                      background: activa ? '#141519' : 'var(--cf-surface)',
                      color: activa ? '#F5C518' : 'var(--cf-ink-2)',
                      border: activa ? '1px solid #141519' : '1px solid var(--cf-border)',
                    }}
                  >
                    {v}%
                  </button>
                )
              })}
              <input
                type="number"
                min="1"
                max="100"
                step="any"
                value={formEdit.porcentajeDefault || ''}
                onChange={(e) => setFormEdit((f) => ({ ...f, porcentajeDefault: e.target.value }))}
                placeholder="%"
                className="w-16 h-9 px-2 rounded-[10px] text-center text-xs font-bold cf-num"
                style={{ background: 'var(--cf-surface)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink)' }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>Notas</label>
            <textarea
              value={formEdit.notas || ''}
              onChange={(e) => setFormEdit((f) => ({ ...f, notas: e.target.value }))}
              rows={3}
              className="px-3 py-2 rounded-[12px] text-sm resize-none"
              style={{ background: 'var(--cf-surface)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink)' }}
            />
          </div>
          <div className="flex gap-3 pt-2">
            <Button variant="secondary" onClick={() => setEditando(false)} className="flex-1">Cancelar</Button>
            <Button onClick={guardarEdicion} loading={loadingEdit} className="flex-1">Guardar</Button>
          </div>
        </div>
      </Modal>

      {/* Menú «⋯»: Editar, Desactivar y Eliminar juntos en su sitio */}
      <HojaInferior
        abierta={menuAbierto}
        onCerrar={() => setMenuAbierto(false)}
        titulo={socio.nombre}
        subtitulo="¿Qué quieres hacer con este socio?"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '4px 0 8px' }}>
          <button
            type="button"
            onClick={abrirEdicion}
            style={{
              display: 'flex', alignItems: 'center', width: '100%',
              height: 52, padding: '0 16px', borderRadius: 14, border: '1px solid var(--cf-border)', cursor: 'pointer',
              fontSize: 15, fontWeight: 600, textAlign: 'left',
              background: 'var(--cf-card)', color: 'var(--cf-ink)',
            }}
          >
            Editar datos y % habitual
          </button>
          <button
            type="button"
            onClick={() => { setMenuAbierto(false); toggleActivo() }}
            style={{
              display: 'flex', alignItems: 'center', width: '100%',
              height: 52, padding: '0 16px', borderRadius: 14, border: 0, cursor: 'pointer',
              fontSize: 15, fontWeight: 600, textAlign: 'left',
              background: socio.activo
                ? 'color-mix(in srgb, var(--cf-gold-dark) 10%, transparent)'
                : 'color-mix(in srgb, var(--cf-green-dark) 10%, transparent)',
              color: socio.activo ? 'var(--cf-gold-dark)' : 'var(--cf-green-dark)',
            }}
          >
            {socio.activo ? 'Desactivar socio' : 'Reactivar socio'}
          </button>
          <button
            type="button"
            onClick={() => { setMenuAbierto(false); setConfirmEliminarSocio(true) }}
            style={{
              display: 'flex', alignItems: 'center', width: '100%',
              height: 52, padding: '0 16px', borderRadius: 14, border: 0, cursor: 'pointer',
              fontSize: 15, fontWeight: 600, textAlign: 'left',
              background: 'color-mix(in srgb, var(--cf-red-dark) 10%, transparent)',
              color: 'var(--cf-red-dark)',
            }}
          >
            Eliminar socio
          </button>
        </div>
      </HojaInferior>

      <ConfirmModal
        open={!!confirmEliminar}
        onClose={() => setConfirmEliminar(null)}
        title="Eliminar movimiento"
        message="Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        color="danger"
        onConfirm={() => eliminarAporte(confirmEliminar)}
      />

      <ConfirmModal
        open={confirmEliminarSocio}
        onClose={() => setConfirmEliminarSocio(false)}
        title="Eliminar socio"
        message={`Se eliminará a ${socio.nombre} y todos sus movimientos. Los préstamos asociados quedarán sin socio. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        color="danger"
        loading={loadingEliminar}
        onConfirm={eliminarSocio}
      />
    </div>
  )
}
