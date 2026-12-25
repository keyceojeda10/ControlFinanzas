'use client'

// app/(dashboard)/socios/page.jsx — Lista de socios + Reparto de ganancia del mes.
//
// Conecta los dos extremos del módulo:
//   1. Capital invertido real por socio (`capitalAportado - totalRetiros`, sin
//      mezclar utilidades repartidas ni pagos de ganancia).
//   2. Reparto de ganancia neta del mes (`GET/POST /api/socios/repartir`) en la
//      tarjeta dorada + hoja interactiva `HojaRepartir` (cuadra al peso, no saca
//      plata de caja).
//   3. Cifras reales por socio: «Ya le pagaste» y «Le debes».

import { useState, useEffect, useCallback, useMemo } from 'react'
import { useCabecera } from '@/components/armazon/Armazon'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { useCountry } from '@/hooks/useCountry'
import { formatMoney } from '@/lib/i18n'
import { rotulo } from '@/lib/dinero/definiciones'
import { ListaSocios } from '@/components/pantallas/SociosReparto'
import { PilaEsqueletos } from '@/components/cf/primitivos2'
import { EstadoVacio } from '@/components/cf/primitivos'
import { Modal } from '@/components/ui/Modal'
import MoneyInput from '@/components/ui/MoneyInput'
import {
  loQuePusieron,
  cuentaDelSocio,
  cabeceraSocios,
  tuParte,
  repartoDe,
  loQueQuedaDebiendo,
} from '@/lib/adaptadores/socios'
import { RegistrarAcciones } from '@/components/acciones/AccionesProvider'
import QueNecesitas from '@/components/acciones/QueNecesitas'

function nombreMesPeriodo(periodo) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(periodo || ''))
  if (!m) return 'Este mes'
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 15))
  const txt = d.toLocaleDateString('es-CO', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  return txt.charAt(0).toUpperCase() + txt.slice(1)
}

export default function SociosPage() {
  const { esOwner, loading: authLoading } = useAuth()
  const { country } = useCountry()
  const router = useRouter()
  const [socios, setSocios] = useState([])
  const [enCalle, setEnCalle] = useState(null)
  const [repartoInfo, setRepartoInfo] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  // Hoja «Repartir la ganancia»
  const [repartirAbierto, setRepartirAbierto] = useState(false)
  const [montoRepartir, setMontoRepartir] = useState('')
  const [fondoPct, setFondoPct] = useState('0')
  const [editandoMonto, setEditandoMonto] = useState(false)
  const [confirmandoReparto, setConfirmandoReparto] = useState(false)
  const [errorReparto, setErrorReparto] = useState('')

  const fmt = useCallback((v) => formatMoney(v, country), [country])

  const cargar = useCallback(async () => {
    try {
      setCargando(true)
      setError('')
      const [resSocios, resReparto] = await Promise.all([
        fetch('/api/socios', { cache: 'no-store' }),
        fetch('/api/socios/repartir', { cache: 'no-store' }).catch(() => null),
      ])
      if (!resSocios.ok) throw new Error('no')
      const lista = await resSocios.json()
      setSocios(Array.isArray(lista) ? lista : [])

      if (resReparto && resReparto.ok) {
        const rep = await resReparto.json().catch(() => null)
        setRepartoInfo(rep)
      }

      fetch('/api/capital/resumen', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => setEnCalle(d?.cartera?.capitalEnCalle ?? null))
        .catch(() => {})
    } catch {
      setError('No se pudieron cargar los socios.')
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  useCabecera({
    titulo: 'Socios',
    subtitulo: socios.length === 0
      ? 'ninguno todavía'
      : `${socios.length} socio${socios.length === 1 ? '' : 's'}`,
  })

  const paraAdaptador = useMemo(() => (
    socios.map((s) => ({
      ...s,
      puesto: s.capitalInvertido ?? Math.max(0, (s.capitalAportado ?? s.totalAportes ?? 0) - (s.totalRetiros ?? 0)),
      pagado: s.totalPagosGanancia ?? 0,
      repartido: s.haGanado ?? ((s.utilidadesAsignadas ?? 0) > 0 ? s.utilidadesAsignadas : (s.interesesCobrados ?? 0)),
    })).sort((a, b) => b.puesto - a.puesto)
  ), [socios])

  const activosParaReparto = useMemo(
    () => paraAdaptador.filter((s) => s.activo !== false),
    [paraAdaptador],
  )

  const puesto = useMemo(() => loQuePusieron(activosParaReparto, fmt), [activosParaReparto, fmt])
  const porId = useMemo(() => Object.fromEntries(puesto.socios.map((s) => [s.id, s])), [puesto])

  const utilidadMes = Math.round(repartoInfo?.sugerido?.utilidadNeta ?? 0)
  const yaRepartidoMes = Math.round(repartoInfo?.yaRepartidoEnElPeriodo ?? 0)
  const pendienteMes = Math.max(0, utilidadMes - yaRepartidoMes)
  const totalLesDebesActual = useMemo(
    () => paraAdaptador.reduce((acc, s) => acc + Math.max(0, Number(s.leDebes ?? Math.max(0, s.repartido - s.pagado)) || 0), 0),
    [paraAdaptador],
  )

  const abrirHojaRepartir = () => {
    setMontoRepartir(String(pendienteMes > 0 ? pendienteMes : utilidadMes))
    setFondoPct('0')
    setEditandoMonto(false)
    setErrorReparto('')
    setRepartirAbierto(true)
  }

  const confirmarReparto = async () => {
    const montoNum = Math.round(Number(montoRepartir) || 0)
    if (montoNum <= 0) {
      setErrorReparto('Escribe un monto mayor a 0 para repartir.')
      return
    }
    setConfirmandoReparto(true)
    setErrorReparto('')
    try {
      const res = await fetch('/api/socios/repartir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monto: montoNum,
          fondoPerdidasPct: Math.max(0, Math.min(99, Number(fondoPct) || 0)),
        }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(d.error || 'No se pudo repartir la ganancia')
      setRepartirAbierto(false)
      cargar()
    } catch (e) {
      setErrorReparto(e.message)
    } finally {
      setConfirmandoReparto(false)
    }
  }

  if (authLoading || cargando) return <PilaEsqueletos cuantos={3} alto={116} />

  if (!esOwner) {
    return (
      <p style={{ padding: 16, textAlign: 'center', color: 'var(--cf-ink-3)', fontSize: 14 }}>
        No tienes acceso a esta sección.
      </p>
    )
  }

  if (error) {
    return (
      <EstadoVacio
        titulo="No se pudieron cargar los socios"
        explicacion="Puede ser la conexión. Vuelve a intentarlo."
        accion={<button type="button" onClick={cargar} style={BOTON}>Reintentar</button>}
      />
    )
  }

  if (socios.length === 0) {
    return (
      <EstadoVacio
        titulo="Todavía no hay socios"
        explicacion="Un socio pone capital en tu negocio o gana un porcentaje de los préstamos que le asignes. Al registrarlo verás cuánto puso y cuánto le debes."
        accion={
          <button type="button" onClick={() => router.push('/socios/nuevo')} style={BOTON}>
            Registrar el primero
          </button>
        }
      />
    )
  }

  const accionesSocios = [
    { id: 'soc-nuevo', label: 'Agregar un socio', pista: 'Quién más pone plata',
      sinonimos: ['nuevo socio', 'agregar socio', 'crear socio', 'meter un socio', 'alguien mas puso plata'],
      ejecutar: () => router.push('/socios/nuevo') },
  ]

  const montoBrutoNum = Math.max(0, Math.round(Number(montoRepartir) || 0))
  const pctReserva = Math.max(0, Math.min(99, Number(fondoPct) || 0))
  const montoReserva = Math.round(montoBrutoNum * (pctReserva / 100))
  const montoNetoARepartir = Math.max(0, montoBrutoNum - montoReserva)
  const calculoReparto = repartoDe(montoNetoARepartir, puesto.socios, fmt)

  const interesesMes = Math.round(repartoInfo?.sugerido?.interesesMes ?? 0)
  const gastosMes = Math.round(repartoInfo?.sugerido?.gastosMes ?? 0)
  const periodoLabel = nombreMesPeriodo(repartoInfo?.periodo)

  const pendienteCard = puesto.numeros.total > 0 && pendienteMes > 0 ? {
    etiqueta: `${rotulo('gananciaMes')} por repartir`,
    monto: fmt(pendienteMes),
    desde: periodoLabel,
    nota: `Interés cobrado (${fmt(interesesMes)}) menos gastos aprobados (${fmt(gastosMes)})${yaRepartidoMes > 0 ? ` · Ya repartiste ${fmt(yaRepartidoMes)}` : ''}.`,
    accion: 'Repartir utilidades',
  } : null

  return (
    <div className="max-w-2xl mx-auto">
      <ListaSocios
        cabecera={cabeceraSocios(socios)}
        puesto={puesto}
        tuParte={enCalle === null ? null : tuParte(
          { capitalEnCalle: enCalle, puestoPorSocios: puesto.numeros.total },
          fmt,
        )}
        pendiente={pendienteCard}
        onRepartir={abrirHojaRepartir}
        sociosTitulo="Cada socio"
        socios={paraAdaptador.map((s) => {
          const base = cuentaDelSocio(
            { ...s, porcentaje: porId[s.id]?.porcentaje },
            fmt,
          )
          return {
            ...base,
            inactivo: s.activo === false,
            dadoEtiqueta: 'Ya le pagaste',
            detalle: [
              s.puesto > 0 ? `Capital ${fmt(s.puesto)}` : 'Sin aporte aún',
              porId[s.id]?.porcentaje,
              s.porcentajeDefault != null ? `${s.porcentajeDefault}% en préstamos` : null,
            ].filter(Boolean).join(' · '),
          }
        })}
        onSocio={(s) => router.push(`/socios/${s.id}`)}
        onNuevo={() => router.push('/socios/nuevo')}
        antesDeLaLista={
          <div style={{ padding: '2px 0 0' }}>
            <RegistrarAcciones clave="socios" acciones={accionesSocios} />
            <QueNecesitas ejemplos={['agregar un socio', 'repartir ganancia']} />
          </div>
        }
      />

      {/* Hoja interactiva para repartir las utilidades del mes */}
      <Modal
        open={repartirAbierto}
        onClose={() => setRepartirAbierto(false)}
        title={`Reparto · ${periodoLabel}`}
      >
        <div className="space-y-3 pb-2">
          <div style={{
            background: '#141519', color: '#FFFFFF', borderRadius: 18,
            padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 8,
            border: '1px solid rgba(245,197,24,0.32)',
          }}>
            <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.09em', textTransform: 'uppercase', color: '#A3A8B2' }}>
              Vas a repartir
            </span>
            <span className="cf-fig" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1, color: '#F5C518' }}>
              {calculoReparto.total}
            </span>
            <span className="cf-num" style={{ fontSize: 12, lineHeight: 1.45, color: 'rgba(255,255,255,0.72)' }}>
              Intereses cobrados ({fmt(interesesMes)}) menos gastos aprobados ({fmt(gastosMes)}).
              {yaRepartidoMes > 0 ? ` Ya repartiste ${fmt(yaRepartidoMes)} este mes.` : ''}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setEditandoMonto((v) => !v)}
            className="w-full text-left px-3.5 py-2.5 rounded-[12px] flex items-center justify-between text-[13px] font-semibold"
            style={{ background: 'var(--cf-surface)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink-2)' }}
          >
            <span>{editandoMonto ? 'Ocultar ajuste de monto y reserva' : 'Ajustar monto o reservar fondo de pérdidas'}</span>
            <span className="cf-num text-[12px]" style={{ color: 'var(--cf-gold-dark)' }}>
              {pctReserva > 0 ? `${pctReserva}% reserva` : 'Editar'}
            </span>
          </button>

          {editandoMonto && (
            <div className="rounded-[14px] p-3 space-y-3" style={{ background: 'var(--cf-surface)', border: '1px solid var(--cf-border)' }}>
              <MoneyInput
                label="Monto total a repartir"
                value={montoRepartir}
                onChange={(e) => setMontoRepartir(e.target.value)}
              />
              <div className="flex items-center justify-between gap-3">
                <label className="text-[12px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
                  Reservar fondo de pérdidas (%)
                </label>
                <input
                  type="number"
                  min="0"
                  max="99"
                  value={fondoPct}
                  onChange={(e) => setFondoPct(e.target.value)}
                  className="w-20 h-9 px-2 rounded-[10px] text-center text-sm font-bold cf-num"
                  style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink)' }}
                />
              </div>
              {montoReserva > 0 && (
                <p className="text-[12px]" style={{ color: 'var(--cf-ink-3)' }}>
                  Quedan <strong className="cf-num">{fmt(montoReserva)}</strong> en reserva y se reparten <strong className="cf-num">{fmt(montoNetoARepartir)}</strong>.
                </p>
              )}
            </div>
          )}

          {/* Desglose por socio exacto al peso */}
          <div className="rounded-[16px] overflow-hidden" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
            {calculoReparto.filas.map((f, i) => (
              <div key={f.id} className="flex items-center justify-between gap-3 px-4 py-3" style={{ borderTop: i === 0 ? 'none' : '1px solid var(--cf-hairline)' }}>
                <div className="min-w-0">
                  <p className="text-[14px] font-bold" style={{ color: 'var(--cf-ink)', overflowWrap: 'anywhere' }}>{f.nombre}</p>
                  <p className="text-[12px] cf-num" style={{ color: 'var(--cf-ink-3)' }}>{f.detalle}</p>
                </div>
                <span className="cf-fig text-[16px] font-bold shrink-0" style={{ color: 'var(--cf-green-dark)' }}>{f.montoTexto}</span>
              </div>
            ))}
            <div className="flex items-center justify-between gap-3 px-4 py-2.5" style={{ borderTop: '1px solid var(--cf-border)', background: 'var(--cf-surface)' }}>
              <span className="text-[13px] font-bold" style={{ color: 'var(--cf-ink)' }}>Suman (al peso)</span>
              <span className="cf-fig text-[15px] font-bold" style={{ color: 'var(--cf-ink)' }}>{calculoReparto.suman}</span>
            </div>
          </div>

          {(() => {
            const ad = loQueQuedaDebiendo({ antes: totalLesDebesActual, reparto: montoNetoARepartir }, fmt)
            if (!ad) return null
            return (
              <div style={{
                background: '#141519', color: '#FFFFFF', borderRadius: 16,
                padding: '13px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
              }}>
                <div>
                  <span style={{ display: 'block', fontSize: 11, color: '#A3A8B2' }}>Les debías</span>
                  <span className="cf-fig" style={{ fontSize: 16, color: '#8A8E98', textDecoration: 'line-through' }}>{ad.antes}</span>
                </div>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F5C518" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M14 7l5 5-5 5" />
                </svg>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ display: 'block', fontSize: 11, color: '#A3A8B2' }}>Ahora les debes</span>
                  <span className="cf-fig" style={{ fontSize: 18, fontWeight: 700, color: '#FFFFFF' }}>{ad.despues}</span>
                </div>
              </div>
            )
          })()}

          <p className="text-[12px] leading-relaxed px-3.5 py-2.5 rounded-[12px]" style={{ background: 'var(--cf-surface)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink-2)' }}>
            <strong>Repartir no saca plata de tu caja:</strong> queda anotado que se lo debes. Cuando le transfieras o entregues el efectivo, registras «Pagar ganancia» en su ficha.
          </p>

          {errorReparto && (
            <div className="rounded-[12px] px-3 py-2 text-xs font-semibold" style={{ background: 'color-mix(in srgb, var(--cf-red-dark) 10%, transparent)', color: 'var(--cf-red-dark)' }}>
              {errorReparto}
            </div>
          )}

          <button
            type="button"
            onClick={confirmarReparto}
            disabled={confirmandoReparto || montoNetoARepartir <= 0}
            style={{
              width: '100%', height: 50, borderRadius: 14, border: 0, cursor: confirmandoReparto ? 'wait' : 'pointer',
              background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)', font: 'inherit', fontSize: 15, fontWeight: 800,
              opacity: confirmandoReparto || montoNetoARepartir <= 0 ? 0.6 : 1,
            }}
          >
            {confirmandoReparto ? 'Repartiendo…' : `Repartir ${calculoReparto.total}`}
          </button>
        </div>
      </Modal>
    </div>
  )
}

const BOTON = {
  height: 46, padding: '0 20px', borderRadius: 14, border: 'none', cursor: 'pointer',
  background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)',
  font: 'inherit', fontSize: 15, fontWeight: 700,
}
