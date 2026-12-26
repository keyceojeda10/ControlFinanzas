'use client'
// app/(dashboard)/prestamos/nuevo/page.jsx - Formulario de nuevo préstamo

import { conPantalla } from '@/components/cf/Procesando'
import { useState, useEffect, useMemo, useRef, useCallback, Suspense } from 'react'
import { documentoParaMostrar } from '@/lib/documento'
import { vistaAbonoPrevio } from '@/lib/prestamos/vista-abono-previo'
import { useRouter, useSearchParams }              from 'next/navigation'
import Link                                        from 'next/link'
import { useAuth }                                 from '@/hooks/useAuth'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { enviarConfirmandoPerdidos } from '@/lib/confirmar-perdidos'
import { Button }                                  from '@/components/ui/Button'
import { Input }                                   from '@/components/ui/Input'
import MoneyInput                                  from '@/components/ui/MoneyInput'
import { calcularPrestamo, devengosPendientes, periodoEnCursoAbierto } from '@/lib/calculos'
import { fechaDePeriodo, primerCobroElegido, primerCorteMesCompleto } from '@/lib/dinero/calendario'
import { abonoSinResolver } from '@/lib/dinero/monto-raro'
import PreguntaAbonoRaro from '@/components/prestamos/PreguntaAbonoRaro'
import EleccionInteresPorMes from '@/components/prestamos/EleccionInteresPorMes'
import { useCabecera } from '@/components/armazon/Armazon'
import { usePantallaAncha } from '@/hooks/usePantallaAncha'
import { formatMoney, soloDecimal } from '@/lib/i18n'
import { avisoGloboDeUnCobro } from '@/lib/prestamos/aviso-globo'
import { NOTA_MAX } from '@/lib/prestamos/nota'
import { MODOS_CUOTA_PAREJA } from '@/lib/dinero/interes-en-pesos'
import { useCuotaEnPesos } from '@/hooks/useCuotaEnPesos'
import { SelectorPorcentajePesos, CampoCuotaEnPesos, rotuloCuotaEnPesos } from '@/components/prestamos/InteresEnPesos'
import { formatearTasa } from '@/lib/adaptadores/prestamos'
import { GrupoSegmentado } from '@/components/cf/primitivos2'
import { EtiquetaClavo } from '@/components/cf/primitivos'
import { EnlaceProfe, AvisoPrimeraVez } from '@/components/tutoriales/PiezasProfe'
import AvisoUltimaCuota                            from '@/components/prestamos/AvisoUltimaCuota'
import ModoInteresSelector, { AvisoPorCobro, avisoDelPorcentaje, fraseDelModo } from '@/components/prestamos/ModoInteresSelector'
import TablaAmortizacion                           from '@/components/prestamos/TablaAmortizacion'
import CuotasExtraEditor                           from '@/components/prestamos/CuotasExtraEditor'
import Stepper                                     from '@/components/ui/Stepper'
import DiasSinCobroSelector                        from '@/components/ui/DiasSinCobroSelector'
import { Toggle }                                  from '@/components/ui/Toggle'
import MetodoPagoSelector                          from '@/components/pagos/MetodoPagoSelector'
import PasarEntreCuentas                           from '@/components/caja/PasarEntreCuentas'
import CuadrarCuentas                             from '@/components/caja/CuadrarCuentas'
import { guardarPrestamoPendiente, obtenerClientesOffline } from '@/lib/offline'
import DeslizarParaConfirmar                       from '@/components/cf/DeslizarParaConfirmar'
import PrestamoEntregado                           from '@/components/cf/PrestamoEntregado'
import { useModoSencillo }                         from '@/components/providers/ModoSencilloProvider'
import SelectorSocioPrestamo                       from '@/components/socios/SelectorSocioPrestamo'
import { useTactil }                               from '@/lib/tactil'
import { planDelPrestamo, totalTraeGanancia, cargarCarteraActiva } from '@/lib/prestamo-entregado'
import { MODOS_EN_ORDEN, etiquetaModo, sufijoTasa } from '@/lib/dinero/modos'
import ReporteCliente from '@/components/clientes/ReporteCliente'
import { avisoDeCuenta } from '@/lib/dinero/aviso-de-cuenta'
import HojaPlataDeHoy from '@/components/prestamos/HojaPlataDeHoy'

const getColombiaDate = () => new Date(Date.now() - 5 * 60 * 60 * 1000)
const hoyISO = () => getColombiaDate().toISOString().slice(0, 10)

/**
 * «4 ago» para el calendario del panel.
 *
 * ⚠ `timeZone: 'UTC'` NO ES OPCIONAL. `lib/dinero/calendario.js` calcula las
 * fechas de cobro entera y deliberadamente en UTC («producción corre en UTC y
 * el desarrollo en Bogotá, así que un error con métodos locales es invisible
 * aquí y real allí»). Formatearlas con la zona del navegador las corre un día
 * para cualquiera al oeste de UTC-5 — Costa Rica, sin ir más lejos, que es
 * UTC-6 y sí tenemos ahí.
 */
/**
 * Las columnas del calendario del panel: # · fecha · cuota · saldo.
 *
 * ⚠ UNA SOLA CONSTANTE PARA LA CABECERA Y PARA LAS FILAS. Las escribí por
 * separado y quedaron en 52px y 46px: las columnas salían corridas y en el JSX
 * las dos rejillas se leen idénticas. Es la segunda vez que me pasa en este
 * rediseño —la otra fue la lista de clientes, con 8 columnas arriba y 7
 * abajo—, y las dos veces solo se vio midiendo el DOM.
 */
const COLUMNAS_CALENDARIO = '18px 52px 1fr 1fr'

const fechaCorta = (d) => {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('es-CO', {
    day: 'numeric', month: 'short', timeZone: 'UTC',
  })
    // `es-CO` devuelve «13 de ago.» — con «de» y con punto. En una columna de
    // 52px eso no cabe, y la lámina la escribe «4 ago».
    .replace(' de ', ' ')
    .replace('.', '')
}

const DIAS_POR_PERIODO = { diario: 1, semanal: 7, quincenal: 15, mensual: 30 }

// Cómo se llaman las cuotas según cada cuánto se cobra. Estaba escrito con un
// ternario de cuatro ramas en tres sitios distintos.
const UNIDAD_PLAZO = { diario: 'días', semanal: 'semanas', quincenal: 'quincenas', mensual: 'meses' }
const UNIDAD_CUOTA = { diario: 'diaria', semanal: 'semanal', quincenal: 'quincenal', mensual: 'mensual' }

/**
 * Las opciones de segundo nivel —el día de la semana dentro de «semanal»—.
 *
 * ⚠ EL FONDO INACTIVO ES `--cf-card`, NO `--cf-surface`. En tema claro los dos
 * son blancos, y en cuanto el formulario pasó a descansar sobre una hoja
 * blanca, todo lo que iba sobre `--cf-surface` se quedó sin nada que lo
 * separara del fondo: «en PC ni siquiera los veo». El borde es lo que los
 * dibuja, así que tiene que estar siempre.
 */
function estiloOpcionMenor(activo) {
  return activo
    ? { background: 'color-mix(in srgb, var(--cf-gold) 14%, transparent)', borderColor: 'var(--cf-gold)', color: 'var(--cf-gold-dark, var(--cf-gold))' }
    : { background: 'var(--cf-card)', borderColor: 'var(--cf-border)', color: 'var(--cf-ink-2)' }
}

// Modo de interes preferido del prestamista (lo elige una vez con el asistente y
// queda por defecto). Guardado en el dispositivo para no repetir el test en cada
// prestamo; se puede rehacer cuando quiera.
const KEY_MODO_PREFERIDO = 'cf-modo-interes-preferido'
const MODOS_VALIDOS = ['fijo', 'unico', 'solo_interes', 'saldo', 'manual', 'lineal', 'lineal_dinamico']
const leerModoPreferido = () => {
  if (typeof window === 'undefined') return null
  try { const v = localStorage.getItem(KEY_MODO_PREFERIDO); return MODOS_VALIDOS.includes(v) ? v : null } catch { return null }
}
const guardarModoPreferido = (m) => { try { localStorage.setItem(KEY_MODO_PREFERIDO, m) } catch {} }

// Card de seccion premium (definida fuera para evitar perdida de focus)
const SectionCard = ({ icon, title, color = 'var(--cf-gold)', children, accent }) => (
  <div
    className="rounded-[20px] p-4"
    /* PLANA. Llevaba un degradado del color de la sección y el dueño (20 sep
       2026): «sigo viendo ese degradé; no es que se vea mal, pero es que ya no se
       usa». El color se queda donde informa: en el icono. */
    style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
  >
    <div className="flex items-center justify-between gap-2 mb-3">
      <div className="flex items-center gap-2">
        <div className="w-6 h-6 rounded-[6px] flex items-center justify-center"
          style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
        >
          <span className="w-3.5 h-3.5">{icon}</span>
        </div>
        <p className="text-[15px] font-semibold" style={{ color: 'var(--cf-ink-3)' }}>
          {title}
        </p>
      </div>
      {accent}
    </div>
    <div className="space-y-3">{children}</div>
  </div>
)

/* ── EL RENGLÓN QUE SE EDITA ──
   El dueño, 20 sep 2026: «que sea evidente que se puede editar cada slot… números
   más grandes, más detallados y mejor distribuidos». El lápiz era un icono de
   12px al 40 % de opacidad: no se leía como un botón. Ahora es una pastilla con
   su fondo, el renglón entero se toca (48px de alto), y la cifra va a 16px. */
function EditableRow({ label, value, editor, valueColor }) {
  const [editing, setEditing] = useState(false)
  return (
    <div className="border-b" style={{ borderColor: 'var(--cf-hairline)' }}>
      {editing ? (
        <div className="space-y-2 py-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[14px] font-semibold" style={{ color: 'var(--cf-ink)' }}>{label}</span>
            <button type="button" onClick={() => setEditing(false)}
              className="h-8 px-3.5 rounded-full text-[13px] font-bold"
              style={{ color: 'var(--cf-card)', background: 'var(--cf-ink)' }}>Listo</button>
          </div>
          {editor}
        </div>
      ) : (
        <button type="button" onClick={() => setEditing(true)} aria-label={`Cambiar ${label}`}
          className="flex justify-between items-center gap-3 w-full text-left min-h-[48px] py-2">
          <span className="text-[14px]" style={{ color: 'var(--cf-ink-3)' }}>{label}</span>
          <span className="flex items-center gap-2.5 min-w-0">
            <span className="font-semibold text-[16px] text-right" style={{ color: valueColor || 'var(--cf-ink)' }}>{value}</span>
            <span aria-hidden="true" className="inline-flex items-center justify-center w-7 h-7 rounded-full shrink-0"
              style={{ background: 'var(--cf-fill)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink-2)' }}>
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487z" /></svg>
            </span>
          </span>
        </button>
      )}
    </div>
  )
}

/** Una cifra calculada del resumen: rótulo pequeño y cifra grande. No se edita. */
/* Lo abonado antes, lo que queda, el próximo cobro y si queda al día: lo que el
   prestamista coteja contra su cuaderno antes de crear el préstamo. */
function ResumenDelAbono({ vista }) {
  if (!vista) return null
  const fecha = vista.proximo
    ? vista.proximo.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    : null
  const renglon = (rot, val, color = 'var(--cf-ink)') => (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[14px]" style={{ color: 'var(--cf-ink-3)' }}>{rot}</span>
      <span className="text-[16px] font-semibold text-right font-mono-display" style={{ color }}>{val}</span>
    </div>
  )
  return (
    <div className="rounded-[14px] px-4 py-3 space-y-2" style={{ background: 'var(--cf-fill)' }}>
      {renglon('Ya te pagó antes', formatMoney(vista.abonado), 'var(--cf-green-dark)')}
      {renglon('Le queda por pagar', formatMoney(vista.queda))}
      {fecha && renglon('Próximo cobro', fecha)}
      {vista.queda === 0 ? (
        <p className="text-[13px]" style={{ color: 'var(--cf-ink-2)' }}>Con lo que ya pagó, el préstamo queda saldado.</p>
      ) : vista.alDia === true ? (
        <p className="text-[13px]" style={{ color: 'var(--cf-green-dark)' }}>Con lo que ya pagó, queda al día.</p>
      ) : vista.alDia === false ? (
        <p className="text-[13px]" style={{ color: 'var(--cf-red-dark)' }}>
          Con lo que ya pagó y la fecha de inicio, queda atrasado {vista.diasMora} {vista.diasMora === 1 ? 'día' : 'días'}.
          Si no es así, revisa la fecha de inicio o lo abonado.
        </p>
      ) : null}
    </div>
  )
}

function CifraResumen({ rotulo, valor, tam = 22, color = 'var(--cf-ink)', pie }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-bold uppercase tracking-[.08em]" style={{ color: 'var(--cf-ink-3)' }}>{rotulo}</p>
      <p className="cf-fig mt-1" style={{ fontSize: tam, lineHeight: 1, letterSpacing: '-.025em', color, whiteSpace: 'nowrap' }}>{valor}</p>
      {pie && <p className="text-[12px] mt-1.5" style={{ color: 'var(--cf-ink-3)' }}>{pie}</p>}
    </div>
  )
}

// Wrapper con Suspense requerido por useSearchParams en Next.js build
/* El período de un abierto, en palabras, y cuántos caben en un mes (para decir
   cuánto suma al mes un interés que se cobra cada semana o cada día). */
const PERIODO_ABIERTO = { diario: 'día', semanal: 'semana', quincenal: 'quincena', mensual: 'mes' }

/* ══ UNA FECHA QUE EMPIEZA VACÍA, Y SE NOTA (10 nov 2026) ═══════════════════
   En iPhone un campo de fecha vacío es un cuadro gris sin nada escrito: Créditos
   pete no encontró «Capital abonado el» y el error le salió al final. Vacío, el
   campo dice qué hacer (y en rojo si falta); el «dd/mm/aaaa» del navegador se
   esconde para que no se monte encima. Con fecha, es el campo de siempre. */
function FechaConAviso({ value, onChange, min, max, aviso, falta = false }) {
  const vacio = !value
  return (
    <div className="relative">
      {/* `Input` usa el `style` que llega EN VEZ del suyo: va completo. */}
      <Input type="date" value={value} min={min} max={max}
        onChange={(e) => onChange(e.target.value)}
        style={vacio
          ? { background: 'var(--cf-fill)', borderColor: falta ? 'var(--cf-red-dark)' : 'var(--cf-border)', color: 'transparent' }
          : undefined} />
      {vacio && (
        <span className="absolute left-3 top-0 h-14 flex items-center text-[13px] pointer-events-none"
          style={{ color: falta ? 'var(--cf-red-dark)' : 'var(--cf-ink-3)' }}>
          {aviso}
        </span>
      )}
    </div>
  )
}
const POR_MES = { diario: 30, semanal: 52 / 12, quincenal: 2, mensual: 1 }

/* Un globo de UN solo cobro vence todo ese día (lib/prestamos/aviso-globo.js).
   Fuera de NuevoPrestamo: definido dentro se volvería a montar en cada render. */
function AvisoGlobo({ calculo, modoInteres, sinPlazo, frecuencia }) {
  const texto = avisoGloboDeUnCobro({ modoInteres, sinPlazo, numPeriodos: calculo?.numPeriodos, totalAPagar: calculo?.totalAPagar, frecuencia }, (n) => formatMoney(n))
  if (!texto) return null
  return (
    <p className="text-[12px] leading-snug px-1 py-1.5" role="note" style={{ color: 'var(--cf-red-dark)' }}>{texto}</p>
  )
}

/* ══ ¿ESTE REEMPLAZA AL QUE BORRASTE? (14 dic 2026) ══════════════════════════
   Borrar un préstamo de un día cerrado no devuelve su plata a la caja; crearlo
   otra vez la sacaba DOS veces (Prestamos juan: 19 casos, $24.096.600). Si el
   cliente tiene uno borrado hace poco con la plata todavía contada, se pregunta
   antes de guardar. Ver lib/dinero/reemplazo-borrado.js. */
function PreguntaReemplazo({ borrado, nombre, reemplaza, onResponder }) {
  if (!borrado) return null
  const dias = borrado.dias
  const cuando = dias <= 0 ? 'Hoy' : dias === 1 ? 'Ayer' : `Hace ${dias} días`
  const boton = (activo) => ({
    background: activo ? 'var(--cf-ink)' : 'var(--cf-card)',
    color: activo ? 'var(--cf-card)' : 'var(--cf-ink)',
    border: '1px solid var(--cf-border)',
  })
  return (
    <div className="mt-4 rounded-[12px] px-4 py-3 space-y-2"
      style={{ background: 'var(--cf-gold-bg)', border: '1px solid var(--cf-gold-border)' }}>
      <p className="text-sm font-semibold" style={{ color: 'var(--cf-ink)' }}>
        {cuando} borraste un préstamo de {nombre} por {formatMoney(borrado.salio)}. ¿Este lo reemplaza?
      </p>
      <p className="text-[12px] leading-snug" style={{ color: 'var(--cf-ink-2)' }}>
        Esa plata salió el día del préstamo borrado y sigue contada. Si este es el mismo préstamo, la app no la saca otra vez
        {borrado.cobrado > 0 ? `; de aquel ya te había pagado ${formatMoney(borrado.cobrado)}: ponlos en «Ya había pagado algo antes».` : '.'}
      </p>
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" onClick={() => onResponder(true)} className="rounded-[10px] px-3 py-2 text-[13px] font-semibold" style={boton(reemplaza === true)}>
          Sí, es el mismo préstamo
        </button>
        <button type="button" onClick={() => onResponder(false)} className="rounded-[10px] px-3 py-2 text-[13px] font-semibold" style={boton(reemplaza === false)}>
          No, es un préstamo nuevo
        </button>
      </div>
    </div>
  )
}

export default function NuevoPrestamoPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center h-40">
        <svg className="animate-spin w-6 h-6 text-[var(--cf-gold)]" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      </div>
    }>
      <NuevoPrestamo />
    </Suspense>
  )
}

function NuevoPrestamo() {
  const router       = useRouter()
  const searchParams = useSearchParams()
  const { puedeCrearPrestamos, esOwner, esCobrador, puedePrestarConPrestamoActivo, organizationId, loading: authLoading } = useAuth()
  const { esSencillo } = useModoSencillo()

  const clienteIdParam = searchParams.get('clienteId') ?? ''
  // El préstamo de otro día que este reemplaza (lib/dinero/corregir-prestamo.js).
  const corrigeParam = searchParams.get('corrige') ?? ''

  const [clienteId,    setClienteId]    = useState(clienteIdParam)
  const [clientes,     setClientes]     = useState([])
  /* 'cargando' | 'listo' | 'fallo'. ⚠ Sin esto, mientras la lista llegaba —o si
     no llegaba, sin señal— la pantalla decía «Todavía no tienes clientes» y
     ofrecía «Crear mi primer cliente» a quien tiene cientos (19 nov 2026). */
  const [estadoClientes, setEstadoClientes] = useState('cargando')
  const [reintentoClientes, setReintentoClientes] = useState(0)
  const [clienteNombre, setClienteNombre] = useState('')
  // ── LO QUE VIENE DEL SIMULADOR ──
  //
  // El simulador era un callejon sin salida: se ajustaba el monto, el interes,
  // el plazo y el modo, se le enseñaba la cuota al cliente… y cuando aceptaba
  // habia que teclear los mismos cuatro datos otra vez aqui. Nadie simula por
  // deporte: simula porque tiene un cliente enfrente.
  //
  // Se leen UNA VEZ, al arrancar el estado, y no en un efecto: asi el
  // formulario nace con los datos puestos en vez de parpadear vacio y luego
  // llenarse, y escribir encima no se pisa con lo que traia la URL.
  const deLaUrl = (clave, porDefecto) => {
    const v = searchParams.get(clave)
    return v != null && v !== '' ? v : porDefecto
  }
  const [monto,        setMonto]        = useState(() => deLaUrl('monto', ''))
  const [confirmarSalir, setConfirmarSalir] = useState(false)
  /* ⚠ EL CLIENTE TIENE UN PRÉSTAMO EN PERDIDOS (decisión del dueño, 17 oct
     2026). Lo que debe en perdidos, de la lista que ya está cargada: sale en
     rojo al elegirlo, al cobrador no le deja seguir y al dueño se le pide
     confirmar al guardar (DETALLES-PRESTAMOS #17). */
  function perdidosDe(c) {
    if (!c?.tieneClavo) return null
    const vivos = (c.prestamos || []).filter((x) => x.esClavo && (x.estado ?? 'activo') === 'activo')
    return { saldo: Math.round(vivos.reduce((a, x) => a + Math.max(0, Number(x.saldoPendiente) || 0), 0)), cantidad: vivos.length || 1 }
  }
  const perdidosDelElegido = perdidosDe(clientes.find((c) => c.id === clienteId))

  /* ⚠ OTRA CARTULINA A QUIEN YA DEBE (27 oct 2026). Con el permiso
     «Prestarle a quien ya debe» apagado, el cobrador pide permiso aquí y el
     dueño lo aprueba desde «Esperan tu decisión». Se dice al elegir el
     cliente, antes de llenar nada; el servidor lo frena igual
     (lib/dinero/permiso-prestamo.js). Sin señal se decide con lo que sabe el
     teléfono: sin servidor no hay a quién pedirle el permiso. */
  const [permisoPrestar, setPermisoPrestar] = useState(null)
  const [pidiendoPermiso, setPidiendoPermiso] = useState(false)
  const consultarPermiso = useCallback(async (id) => {
    if (!id || !esCobrador) { setPermisoPrestar(null); return }
    try {
      const r = await fetch(`/api/prestamos/permiso?clienteId=${encodeURIComponent(id)}`, { cache: 'no-store' })
      if (!r.ok) throw new Error()
      setPermisoPrestar(await r.json())
    } catch {
      const c = clientes.find((x) => x.id === id)
      const clavo = perdidosDe(c)
      const vivos = (c?.prestamos || []).filter((x) => ['activo', 'pendiente_aprobacion'].includes(x.estado ?? 'activo'))
      setPermisoPrestar(clavo
        ? { necesita: true, motivo: 'clavo', ...clavo, estado: null, sinSenal: true }
        : !puedePrestarConPrestamoActivo && vivos.length > 0
          ? { necesita: true, motivo: 'debe', cantidad: vivos.length, saldo: Math.round(vivos.reduce((a, x) => a + Math.max(0, Number(x.saldoPendiente) || 0), 0)), estado: null, sinSenal: true }
          : null)
    }
  }, [esCobrador, puedePrestarConPrestamoActivo, clientes])
  useEffect(() => { consultarPermiso(clienteId) }, [clienteId, consultarPermiso])
  // Mientras espera al dueño, se vuelve a mirar solo: el aviso de la campana
  // puede no llegarle, y así el botón se enciende sin salir de la pantalla.
  useEffect(() => {
    if (permisoPrestar?.estado !== 'pendiente') return
    const t = setInterval(() => consultarPermiso(clienteId), 15000)
    return () => clearInterval(t)
  }, [permisoPrestar?.estado, clienteId, consultarPermiso])
  const faltaPermiso = !!permisoPrestar?.necesita && permisoPrestar.estado !== 'aprobado'
  async function pedirPermiso() {
    setPidiendoPermiso(true)
    try {
      const r = await fetch('/api/prestamos/permiso', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clienteId, ...(Number(monto) > 0 && { monto: Number(monto) }) }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error || 'No se pudo pedir el permiso.'); return }
      setPermisoPrestar(d)
    } catch {
      setError('Sin conexión. Pide el permiso cuando vuelva la señal.')
    } finally { setPidiendoPermiso(false) }
  }
  // Declaración de función (se eleva): la usa `useCabecera`, más arriba en el
  // orden de lectura que cualquier `const` de aquí abajo.
  function salirDeCrear() {
    if (clienteId || Number(monto) > 0) { setConfirmarSalir(true); return }
    router.back()
  }
  const [tasa,         setTasa]         = useState(() => deLaUrl('tasa', '20'))
  // plazo se ingresa en la unidad de la frecuencia (dias, semanas, quincenas o meses)
  const [plazoUnidades, setPlazoUnidades] = useState(() => deLaUrl('plazo', '30'))
  const [frecuencia,   setFrecuencia]   = useState(() => deLaUrl('frecuencia', 'diario'))
  // Dia ancla opcional: fija el dia de cobro sin importar cuando empieza el prestamo
  // - semanal/quincenal: 0=dom..6=sab (string '' = sin ancla)
  // - mensual: 1..31 (string '' = sin ancla)
  const [diaCobroSemana, setDiaCobroSemana] = useState('')
  const [diaCobroMes, setDiaCobroMes]       = useState('')
  const [diaCobroMes2, setDiaCobroMes2]     = useState('')
  const [modoDiaCobro, setModoDiaCobro]     = useState('semana') // 'semana' | 'mes'
  // Quincenal con día de la semana: el primer cobro que eligió ('' = el de siempre).
  const [primerCobroSemana, setPrimerCobroSemana] = useState('')
  /* Quincenal por días del mes: '' = el primer corte del calendario; si no, el ISO del siguiente. */
  const [primerCobroQuincenaMes, setPrimerCobroQuincenaMes] = useState('')
  // Dias totales derivados de plazoUnidades × diasPorPeriodo
  const plazo = String((Number(plazoUnidades) || 0) * (DIAS_POR_PERIODO[frecuencia] || 1))
  const [fechaInicio,  setFechaInicio]  = useState(hoyISO())
  const [loading,      setLoading]      = useState(false)
  // El préstamo recién creado, tal como lo devuelve el servidor: con él se pinta
  // «Préstamo entregado» antes de ir a la ficha (ver `alCrear`).
  const [entregado,    setEntregado]    = useState(null)
  const tactil = useTactil()
  const [error,        setError]        = useState('')
  const [buscadorCliente, setBuscadorCliente] = useState('')
  const [filtroCliente, setFiltroCliente] = useState('recientes') // 'recientes' | 'libres' | 'todos'
  const [modalInyeccion, setModalInyeccion] = useState(null) // { faltante, saldoActual, montoInyeccion, descripcion }
  const [inyectando, setInyectando] = useState(false)

  // Modo: 'prestamo' (con interés) o 'mercancia' (cuota fija)
  const [modo, setModo] = useState('prestamo')
  const [numCuotas, setNumCuotas] = useState('10')
  // Mercancia: precio de venta total (lo que le deja la mercancia al cliente).
  // La ganancia = precioVenta - valor del articulo (monto). La cuota = precioVenta / numCuotas.
  const [precioVenta, setPrecioVenta] = useState('')
  // Mercancia: nombre del producto (gorra, reloj...) para dar referencia. Opcional.
  const [nombreProducto, setNombreProducto] = useState('')
  // Lo pactado que no cabe en los números (lib/prestamos/nota.js).
  const [nota, setNota] = useState('')
  // Préstamo en curso (migración)
  const [esEnCurso, setEsEnCurso] = useState(false)
  /* A qué se abonó ese pago previo. Solo se pregunta en el préstamo abierto,
     que es donde la respuesta hace lo que dice — ver lib/dinero/abono-previo.js. */
  const [tipoAbonoPrevio, setTipoAbonoPrevio] = useState('completo')
  const [yaAbonado, setYaAbonado] = useState('')
  // «Ambos» (abierto): cuánto del abono fue interés; el resto es capital, con su fecha.
  const [abonoDeInteres, setAbonoDeInteres] = useState('')
  const [fechaAbonoCapital, setFechaAbonoCapital] = useState('')
  // Primer cobro elegido (abierto quincenal «Mes completo»). Vacío = el del calendario.
  const [primerCobroElegidoAb, setPrimerCobroElegidoAb] = useState('')
  const [abonoConfirmado, setAbonoConfirmado] = useState(null)
  // Cobro de seguro (opcional)
  const [seguro, setSeguro] = useState(false)
  const [montoSeguro, setMontoSeguro] = useState('')
  /* El seguro se guarda aparte: no entra a la deuda NI se descuenta de lo que se
     entrega (decisión del dueño, 17 oct 2026, noche: se revirtió el descuento
     del #51 porque PRESTA MIL lo separa como ganancia y dejó de cuadrar). */
  const seguroAparte = seguro && Number(montoSeguro) > 0 ? Math.round(Number(montoSeguro)) : 0
  /* ⚠ SALVO EL NEGOCIO QUE LO DESCUENTA (30 nov 2026, Inversiones fénix: «se
     entregaron 190»). Lo dice Configuración; el servidor decide con lo mismo
     (lib/dinero/seguro.js) y aquí solo se dice cuánto sale de la mano. */
  const [seguroSeDescuenta, setSeguroSeDescuenta] = useState(false)
  const seguroDescontado = seguroSeDescuenta ? seguroAparte : 0
  const entregaEnMano = Math.max(0, (Number(monto) || 0) - seguroDescontado)
  const [socioId, setSocioId] = useState('')
  const [socioPorcentaje, setSocioPorcentaje] = useState('')
  const [listaSocios, setListaSocios] = useState([])
  // Cuenta de la que sale el desembolso (efectivo por defecto). Alimenta el
  // desglose "dinero por cuenta". No afecta el calculo del prestamo.
  const [metodosPago, setMetodosPago] = useState([])
  const [cuentaDesembolso, setCuentaDesembolso] = useState({ metodoPago: 'efectivo', metodoPagoId: null, plataforma: null })
  /* ── «ANTES DE ESTE PRÉSTAMO, ¿CUÁNTA PLATA TENÍAS?» (4 dic 2026) ──
     Al dueño que nunca dijo su plata se le pregunta al entregar el primer
     préstamo nuevo, y el servidor la asienta en la misma transacción (plan
     2026-12-04-capital-correcto). `plataDicha`: null = no se ha preguntado,
     arreglo = lo que dijo (viaja también en el reintento con inyección),
     'no' = «Ahora no». «Ahora no» se recuerda en el aparato: la hoja no sale en
     cada préstamo; el Inicio sigue preguntando. */
  const [yaDijoLaPlata, setYaDijoLaPlata] = useState(undefined)
  const [saldosDeLaPlata, setSaldosDeLaPlata] = useState([])
  const [ahoraNoLaPlata, setAhoraNoLaPlata] = useState(false)
  const [hojaPlata, setHojaPlata] = useState(false)
  const plataDicha = useRef(null)
  const claveAhoraNo = `cf-plata-ahora-no:${organizationId}`
  useEffect(() => {
    if (!esOwner || !organizationId) return
    try { setAhoraNoLaPlata(localStorage.getItem(claveAhoraNo) === '1') } catch {}
    let vivo = true
    fetch('/api/capital/plata-de-hoy')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!vivo || !d) return
        // Ya prestó algo nuevo sin decirla: la hoja no es para él (solo el primero).
        if (typeof d.yaLaDijo === 'boolean') setYaDijoLaPlata(d.yaLaDijo || d.yaPrestoNuevo === true)
        if (Array.isArray(d.cuentas)) setSaldosDeLaPlata(d.cuentas)
      })
      .catch(() => {})
    return () => { vivo = false }
  }, [esOwner, organizationId, claveAhoraNo])
  // Modo de interes: 'fijo' (clasico, default) | 'unico' | 'saldo' | 'manual'.
  const [modoInteres, setModoInteres] = useState(() => deLaUrl('modo', 'fijo'))
  const [modoPreferido, setModoPreferido] = useState(null)
  const [interesAdelantado, setInteresAdelantado] = useState(false)
  /* ⚠ PRÉSTAMO ABIERTO: sin plazo ni fecha de vencimiento. Solo en Globo.
     «Presto $690.000 al 10% mensual, el cliente paga solo los intereses y el
      capital queda pendiente. Probé GLOBO pero me exige un plazo y una fecha
      final, y mi modelo no funciona así.» — un cliente, 18 ago 2026. Y no era
     raro: 25 negocios lo estaban forzando estirando el plazo hasta tres años. */
  const [sinPlazo, setSinPlazo] = useState(false)
  /* La bandera solo vale en Globo. Se deriva en vez de guardarse para que
     cambiar de modo no deje un préstamo «abierto» de otro tipo por olvido. */
  const esAbierto = modoInteres === 'solo_interes' && sinPlazo
  /* Decreciente quincenal con el interés que baja cada mes: el % es al mes y cada
     quincena cobra la mitad (180, 180, 168, 168…). Ver `calcularPrestamo`. */
  const [interesPorMes, setInteresPorMes] = useState(() => deLaUrl('interesPorMes', '') === '1')
  /* ABIERTO «MES COMPLETO» (10 nov 2026). Viene marcado como lo tenga el
     negocio en Configuración → «Cómo prestas por defecto», salvo que la URL
     diga otra cosa o la persona ya lo haya tocado aquí. */
  const [interesMesCompleto, setInteresMesCompleto] = useState(() => deLaUrl('mesCompleto', '') === '1')
  const mesCompletoTocado = useRef(searchParams.get('mesCompleto') != null)
  /* ══ «EL PORCENTAJE ES AL MES» EN EL ABIERTO QUINCENAL (10 nov 2026) ════════
     Créditos pete piensa el % AL MES también en quincenal («12 %» = 6 % cada
     quincena), y el abierto lo cobra POR QUINCENA: le salían 300.000 donde él
     cobra 150.000. Se resuelve AQUÍ, al escribirlo: `tasa` sigue siendo la del
     período —lo que guarda el servidor y lo que leen todas las cuentas— y el
     campo enseña y recibe el doble. Cambiar entre «por quincena» y «al mes» NO
     mueve plata: 6 por quincena se lee 12 al mes. La preferencia se recuerda en
     el teléfono y se lee DESPUÉS de montar (leerla al arrancar daría un #418). */
  const [pctAlMes, setPctAlMes] = useState(false)
  useEffect(() => {
    try { if (localStorage.getItem('cf-abierto-quincenal-pct') === 'mes') setPctAlMes(true) } catch {}
  }, [])
  const elegirPctAlMes = (v) => {
    setPctAlMes(v)
    try { localStorage.setItem('cf-abierto-quincenal-pct', v ? 'mes' : 'quincena') } catch {}
  }
  const tasaTexto = (x) => String(Math.round(Number(x) * 1000) / 1000)
  const [tasaMesTexto, setTasaMesTexto] = useState('')
  // ⚠ DESPUÉS de `pctAlMes` y de `esAbierto`: leer un `const` antes de declararlo deja la pantalla en blanco.
  const pctAlMesActivo = esAbierto && frecuencia === 'quincenal' && pctAlMes
  // Lo que enseña el campo «al mes» sigue a `tasa` cuando cambia por otro lado
  // (atajos, repetir el anterior) sin pisar lo que se está escribiendo («7.»).
  useEffect(() => {
    if (!pctAlMesActivo) return
    const t = Number(String(tasa).replace(',', '.'))
    setTasaMesTexto((txt) => {
      if (tasa === '') return ''
      return Number(txt) / 2 === t ? txt : tasaTexto(t * 2)
    })
  }, [tasa, pctAlMesActivo])
  const elegirMesCompleto = (v) => { mesCompletoTocado.current = true; setInteresMesCompleto(v) }
  /* ══ «CÓMO PRESTAS POR DEFECTO» LLEGA AL FORMULARIO (19 nov 2026) ═════════
     Configuración → Cómo prestas decía «estos valores llenan el formulario» y
     solo llegaba el «mes completo». Medido el 10 nov: donde un negocio guardó
     algo distinto, casi todos sus préstamos lo usan (250 de 252 «De una vez»;
     frecuencias 19/19, 9/9, 6/6, 62/68): lo tecleaban a mano cada vez.

     Quién manda, de más a menos: la DIRECCIÓN (el simulador, «prestarle $X»),
     lo que la persona hace aquí (atajos, «repetir el anterior»), el modo «usar
     siempre» de ESTE teléfono, lo del NEGOCIO y, si no hay nada, lo de siempre.
     Solo se llena lo que nadie tocó: si el campo ya no tiene su valor de
     arranque, se respeta. Sin señal vale lo último que se trajo. Corregir un
     préstamo o venir de una cartulina trae sus propias cifras: no se toca. */
  const defaultsNegocio = useRef({ tasa: null })
  // Lo que hay AHORA en cada campo: la respuesta llega cuando ya se pudo tocar.
  const actual = useRef({})
  actual.current = { frecuencia, tasa, plazo: plazoUnidades, modo: modoInteres }
  useEffect(() => {
    if (corrigeParam || searchParams.get('fromCartulina')) return undefined
    let vivo = true
    const enUrl = (k) => searchParams.get(k) != null && searchParams.get(k) !== ''
    const aplicar = (org) => {
      if (!org || !vivo) return
      if (org.tasaDefault != null) defaultsNegocio.current.tasa = String(org.tasaDefault)
      const freq = org.frecuenciaDefault
      const a = actual.current
      if (freq && freq !== 'diario' && !enUrl('frecuencia') && a.frecuencia === 'diario') {
        setFrecuencia(freq)
        setModoDiaCobro(freq === 'mensual' ? 'mes' : 'semana')
        if (!enUrl('plazo') && a.plazo === '30') setPlazoUnidades(defaultPlazoPorFrecuencia(freq))
      }
      if (org.tasaDefault != null && !enUrl('tasa') && a.tasa === '20') setTasa(String(org.tasaDefault))
      if (org.modoInteresDefault && !enUrl('modo') && !leerModoPreferido() && a.modo === 'fijo') {
        setModoInteres(org.modoInteresDefault)
      }
      if (org.interesMesCompletoDefault && !mesCompletoTocado.current) setInteresMesCompleto(true)
    }
    try { aplicar(JSON.parse(localStorage.getItem('cf-como-prestas') || 'null')) } catch {}
    fetch('/api/configuracion/organizacion', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const org = d?.org ?? d
        if (!org || org.error) return
        if (vivo) setSeguroSeDescuenta(!!org.seguroSeDescuenta)
        const guardar = {
          frecuenciaDefault: org.frecuenciaDefault ?? null, tasaDefault: org.tasaDefault ?? null,
          modoInteresDefault: org.modoInteresDefault ?? null, interesMesCompletoDefault: !!org.interesMesCompletoDefault,
        }
        try { localStorage.setItem('cf-como-prestas', JSON.stringify(guardar)) } catch {}
        aplicar(guardar)
      })
      .catch(() => {})
    return () => { vivo = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const interesPorMesActivo = interesPorMes && modoInteres === 'lineal' && frecuencia === 'quincenal' && modo !== 'mercancia'
  const sufijoDeLaTasa = interesPorMesActivo ? 'al mes' : sufijoTasa(modoInteres)
  const [capitalExtra, setCapitalExtra] = useState([])

  /* ── EL INTERÉS EN PESOS (préstamo sin vencimiento) ─────────────────────
     «paga 170.000 de interés mensual […] yo no quiero ponerme a buscar el
      número, 11,333 %» — Hector Cano, 9 oct 2026. Escribe el interés en pesos
     y la tasa sale de dividir, con todos sus decimales, para que la cuota dé
     al peso. Ver `lib/dinero/interes-en-pesos.js`. Solo en el abierto: ahí el
     interés de cada período es monto × tasa y no hay otra lectura posible. */
  // Los efectos van después de `calculo`: buscan la tasa con el mismo cálculo.

  /* ⚠ SI DEJA DE SER ABIERTO, LA RESPUESTA SE OLVIDA. El API rechaza cualquier
     tipo que no sea 'completo' fuera del abierto, así que dejarla puesta al
     cambiar de modo daría un 400 al guardar sobre una opción que ya no se ve.
     Es el mismo patrón del interruptor que se queda encendido sin hacer nada. */
  useEffect(() => {
    if (!esAbierto) setTipoAbonoPrevio('completo')
  }, [esAbierto])
  // ── «TE QUEDAN $3.2M DISPONIBLES EN CAJA» (T16-00) ──
  // La lámina lo pone debajo del monto, y es la pregunta que el prestamista se
  // hace justo ahí: si presta esto, ¿con qué se queda?
  //
  // Solo para el dueño: `/api/capital` devuelve 403 a un cobrador, y el
  // capital del negocio no es dato suyo.
  const [saldoCaja, setSaldoCaja] = useState(null)
  useEffect(() => {
    if (!esOwner) return
    fetch('/api/capital')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.capital?.saldo != null) setSaldoCaja(Number(d.capital.saldo)) })
      .catch(() => {})
  }, [esOwner])

  /* ── CUÁNTO HAY EN LA CUENTA DE LA QUE SALE (22 oct 2026) ──
     Préstamos Quintero Esteves: prestar $500.000 por Nequi con $400.000 en
     Nequi dejaba la cuenta en −$100.000 sin decir nada. Ahora el formulario
     dice cuánto hay y, si no alcanza, ofrece pasar lo que falta desde otra
     cuenta ahí mismo. No bloquea: puede haber plata que la app no ve. Mismo
     dato que Caja → Cuentas («Todo»), solo para el dueño. */
  const [saldosCuentas, setSaldosCuentas] = useState(null)
  const [pasarAbierto, setPasarAbierto] = useState(null) // { hacia, monto }
  const [cuadrarAbierto, setCuadrarAbierto] = useState(false)
  const [pasoHecho, setPasoHecho] = useState('')
  // Mientras se relee el saldo tras un paso, el botón no se ofrece: con el
  // saldo viejo en pantalla, dos toques pasaban la plata dos veces.
  const [releyendoSaldos, setReleyendoSaldos] = useState(false)
  const cargarSaldosCuentas = useCallback(() => {
    if (!esOwner) return Promise.resolve()
    return fetch('/api/caja/cuentas?periodo=todo', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (Array.isArray(d?.cuentas)) setSaldosCuentas(d.cuentas) })
      .catch(() => {})
  }, [esOwner])
  useEffect(() => { cargarSaldosCuentas() }, [cargarSaldosCuentas])
  const [cuotaManual, setCuotaManual] = useState('')
  const cuotaManualActiva = modoInteres === 'manual'
  const saldoCuotaPersonalizada = modoInteres === 'saldo' && cuotaManual !== '' && Number(cuotaManual) > 0
  // Dias sin cobro especificos para este cliente (se actualizan en su ficha
  // al crear el prestamo). Permite que en frecuencia diaria se elijan dias
  // de la semana en que NO se cobra (ej. domingo).
  const [diasSinCobroCliente, setDiasSinCobroCliente] = useState([])
  const [diasSinCobroEditado, setDiasSinCobroEditado] = useState(false)

  // Firma digital del cliente (capturada en paso 2)
  const [firmaBase64, setFirmaBase64] = useState(null)
  const [firmaStrokes, setFirmaStrokes] = useState(false)
  const firmaCanvasRef = useRef(null)
  const firmaDrawing = useRef(false)
  const firmaLastPt = useRef(null)
  const lastValidCalculo = useRef(null)

  const setupFirmaCanvas = useCallback(() => {
    const canvas = firmaCanvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const dpr = window.devicePixelRatio || 1
    canvas.width = rect.width * dpr
    canvas.height = rect.height * dpr
    const ctx = canvas.getContext('2d')
    ctx.scale(dpr, dpr)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 2.5
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = '#15161A'
  }, [])

  const firmaGetPoint = (e) => {
    const canvas = firmaCanvasRef.current
    const rect = canvas.getBoundingClientRect()
    const touch = e.touches?.[0]
    return {
      x: (touch?.clientX ?? e.clientX) - rect.left,
      y: (touch?.clientY ?? e.clientY) - rect.top,
    }
  }
  const firmaStart = (e) => { e.preventDefault(); firmaDrawing.current = true; firmaLastPt.current = firmaGetPoint(e) }
  const firmaDraw = (e) => {
    if (!firmaDrawing.current) return
    e.preventDefault()
    const ctx = firmaCanvasRef.current?.getContext('2d')
    if (!ctx) return
    const pt = firmaGetPoint(e)
    ctx.beginPath()
    ctx.moveTo(firmaLastPt.current.x, firmaLastPt.current.y)
    ctx.lineTo(pt.x, pt.y)
    ctx.stroke()
    firmaLastPt.current = pt
    if (!firmaStrokes) setFirmaStrokes(true)
  }
  const firmaEnd = () => { firmaDrawing.current = false; firmaLastPt.current = null }
  const firmaLimpiar = () => {
    const canvas = firmaCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    setFirmaStrokes(false)
    setFirmaBase64(null)
  }

  // Wizard: 3 pasos. 0 = Cliente, 1 = Plan (sub-pasos internos), 2 = Confirmar y firma.
  const [paso, setPaso] = useState(0)
  /* Lo plegado de las condiciones (4 dic 2026): los modos de interés y las
     opciones que casi nadie usa. «Más opciones» se abre sola si algo trae valor:
     escondido y puesto es como no saber que está. */
  const [verModos, setVerModos] = useState(false)
  const [verMasOpciones, setVerMasOpciones] = useState(null)   // null = sola: abierta si algo trae valor
  const opcionesPuestas = [
    diasSinCobroEditado && diasSinCobroCliente.length > 0 && 'Días sin cobro',
    seguro && 'Seguro',
    capitalExtra.length > 0 && 'Cuotas extra',
    socioId && 'Socio',
    nota.trim() && 'Nota',
  ].filter(Boolean)
  const masOpcionesAbiertas = verMasOpciones ?? opcionesPuestas.length > 0

  /* ══ T16-00 · EN PC NO HAY QUE HACER WIZARD ═══════════════════════════════
   *
   * Medido a 1440px antes de tocar nada: el primer paso enseñaba TRES CLIENTES
   * ocupando media pantalla, con dos tercios vacíos, y había que pulsar
   * «Continuar» dos veces para llegar a escribir el monto. Al lado, el panel de
   * la cuenta prometía «aquí verás la cuota» sin nada que enseñar todavía.
   *
   * En una pantalla ancha, elegir cliente y poner las condiciones caben juntos:
   * son los DATOS del préstamo. Confirmar sigue aparte porque es otro acto —se
   * firma— y porque ahí es donde se mira la tabla entera.
   *
   * ⚠ 1280px es `xl` de Tailwind, el mismo punto donde aparece la columna de la
   *   cuenta. Si se cambia uno hay que cambiar el otro, o el formulario se
   *   junta sin tener dónde enseñar el resultado.
   *
   * ⚠ VA POR `usePantallaAncha`, EL HOOK QUE YA HABÍA. Escribí el `matchMedia`
   *   a mano sin ver que estaba tres líneas más abajo, ya importado en este
   *   mismo archivo. Su efecto resuelve lo de siempre: leerlo al pintar hace
   *   que el servidor diga una cosa y el navegador otra, y React tira el árbol
   *   entero. El primer render dice «teléfono», que es el que no pierde nada. */
  const unaPantalla = usePantallaAncha(1280)

  // Sub-pasos del wizard de datos (paso 1)

  /* Los índices de `paso` NO cambian en PC: siguen siendo 0 · 1 · 2, y lo que
     se hace es SALTARSE el 1 —su contenido ya está pintado dentro del 0—. Así
     ningún `paso === 2` de los que hay repartidos por el archivo cambia de
     significado, que es de donde salen los fallos silenciosos. */
  const PASOS = [
    { label: 'Cliente' },
    { label: 'Condiciones' },
    { label: 'Confirmar' },
  ]
  const PASOS_PC = [
    { label: 'Datos' },
    { label: 'Confirmar' },
  ]
  /* Cliente y condiciones, en la misma pantalla. `verCondiciones` es lo único
     que se ensancha: el bloque de condiciones se pinta también en el paso 0. */
  const verCondiciones = paso === 1 || (unaPantalla && paso === 0)

  /* ── LA CABECERA ────────────────────────────────────────────────────────────
   *
   * ⚠⚠ VA AQUÍ Y NO MÁS ABAJO, Y ES LA TERCERA VEZ QUE LO APRENDO.
   *
   * Estaba después de `if (authLoading) return null` (línea ~718). Con la sesión
   * cargando, el componente salía ANTES de llamar a este hook; cuando terminaba
   * de cargar, lo llamaba. Dos renders con distinto número de hooks es el React
   * error #310, y la pantalla entera se caía:
   *
   *     «No podemos conectarnos ahora mismo» — en la pantalla con la que se
   *     crea un préstamo, la que más se usa para mover plata.
   *
   * Llegó a producción porque `next build` NO lo ve, las 2.849 pruebas tampoco
   * —ninguna monta esta pantalla— y en desarrollo la sesión suele estar ya
   * caliente, así que no se dispara. Solo aparece cargando la página de verdad.
   *
   * Y tiene que ir DESPUÉS de `paso` y `PASOS`, que es lo que lee: subirlo más
   * arriba lo rompe por la otra punta (leer una `const` antes de declararla).
   * El sitio correcto es este hueco entre las dos cosas.
   */
  /* ¿Cabe el campo grande con los atajos dentro? Va AQUÍ ARRIBA, con los demás
     hooks y antes de cualquier `return`, por lo mismo que `useCabecera`. */
  const pantallaAncha = usePantallaAncha()

  useCabecera({
    // El título dice EN QUÉ PASO SE ESTÁ, no «Nuevo préstamo»: la espina ya
    // cuenta cuántos van, y el nombre del paso es lo que le falta al que teclea.
    //
    // ⚠ EN PC LOS PASOS SON OTROS. Con `PASOS[paso]` la cabecera decía
    // «Cliente» mientras la espina, dos dedos más abajo, decía «Datos» y el
    // formulario entero estaba en pantalla: dos nombres para lo mismo.
    titulo: (unaPantalla ? (paso === 0 ? PASOS_PC[0] : PASOS_PC[1]) : PASOS[paso])?.label ?? 'Nuevo préstamo',
    paso: unaPantalla ? (paso === 0 ? 1 : 2) : paso + 1,
    total: unaPantalla ? PASOS_PC.length : PASOS.length,
    /* ⚠ LA ✕ PREGUNTA SI YA HAY ALGO ESCRITO. Salía sin más y se perdía todo,
       firma incluida: la ruta es de tarea y su propia cabecera lo advierte
       (DETALLES-PRESTAMOS #56). */
    onCerrar: salirDeCrear,
  })

  // Pre-llenar desde cartulina si venimos de importar
  useEffect(() => {
    if (!searchParams.get('fromCartulina')) return
    try {
      const raw = sessionStorage.getItem('cf-cartulina-prestamo')
      if (!raw) return
      const datos = JSON.parse(raw)
      if (datos.montoPrestado)  setMonto(String(datos.montoPrestado))
      if (datos.tasaInteres)    setTasa(String(datos.tasaInteres))
      if (datos.frecuencia && ['diario','semanal','quincenal','mensual'].includes(datos.frecuencia)) {
        setFrecuencia(datos.frecuencia)
        setModoDiaCobro(datos.frecuencia === 'mensual' ? 'mes' : 'semana')
        const dias = datos.diasPlazo || 0
        const porPeriodo = DIAS_POR_PERIODO[datos.frecuencia] || 1
        if (dias > 0) setPlazoUnidades(String(Math.round(dias / porPeriodo)))
      } else if (datos.diasPlazo) {
        setPlazoUnidades(String(datos.diasPlazo))
      }
      if (datos.fechaInicio)    setFechaInicio(datos.fechaInicio)
      if (datos.esEnCurso)      setEsEnCurso(true)
      if (datos.yaAbonado)      setYaAbonado(String(datos.yaAbonado))
      // Limpiar después de consumir
      sessionStorage.removeItem('cf-cartulina-prestamo')
      /* Avanzar directo a las condiciones si ya tenemos cliente.
         ⚠ EN PC NO HAY PASO 1: sus condiciones se pintan dentro del 0. Saltar
         al 1 dejaba una pantalla sin el bloque de cliente y con el contador
         diciendo «Confirmar».
         ⚠ Y se lee `matchMedia` A MANO, no `unaPantalla`: este efecto corre en
         el mismo montaje que el que lo calcula, así que todavía valdría
         `false` y el salto se haría igual. */
      const cabenJuntos = typeof window !== 'undefined' && window.matchMedia('(min-width: 1280px)').matches
      if (datos.clienteId && clienteIdParam) setPaso(cabenJuntos ? 0 : 1)
    } catch {}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!esOwner) return
    fetch('/api/socios').then(r => r.ok ? r.json() : []).then(d => setListaSocios(d || [])).catch(() => {})
  }, [esOwner])

  // Metodos de pago (cuentas de transferencia) para elegir de donde sale el desembolso.
  useEffect(() => {
    fetch('/api/metodos-pago').then(r => r.ok ? r.json() : []).then(d => setMetodosPago(Array.isArray(d) ? d : [])).catch(() => {})
  }, [])

  // Modo de interes preferido (elegido con el asistente): pre-seleccionarlo al
  // montar para no repetir el test en cada prestamo. Se lee del dispositivo.
  useEffect(() => {
    const pref = leerModoPreferido()
    // La dirección manda (el simulador ya eligió el modo): el «usar siempre» de
    // este teléfono lo pisaba al montar.
    if (pref) { setModoPreferido(pref); if (!searchParams.get('modo')) setModoInteres(pref) }
  }, [])

  // Ultimo prestamo del cliente para "Repetir condiciones".
  const [ultimoPrestamo, setUltimoPrestamo] = useState(null)
  useEffect(() => {
    if (!clienteId) { setUltimoPrestamo(null); return }
    let cancelado = false
    fetch(`/api/prestamos/ultimo-cliente?clienteId=${encodeURIComponent(clienteId)}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (!cancelado) setUltimoPrestamo(d?.ultimo || null) })
      .catch(() => {})
    return () => { cancelado = true }
  }, [clienteId])

  // ¿El cliente tiene un préstamo borrado hace poco con la plata contada? (PreguntaReemplazo)
  const [borradoReciente, setBorradoReciente] = useState(null)
  const [reemplaza, setReemplaza] = useState(null)
  useEffect(() => {
    setBorradoReciente(null); setReemplaza(null)
    if (!clienteId || corrigeParam) return
    let cancelado = false
    fetch(`/api/prestamos/borrado-reciente?clienteId=${encodeURIComponent(clienteId)}`, { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (cancelado) return
        const b = d?.borrado
        setBorradoReciente(b ? { ...b, dias: Math.floor((Date.now() - new Date(b.borradoEl).getTime()) / 86400000) } : null)
      })
      .catch(() => {})
    return () => { cancelado = true }
  }, [clienteId, corrigeParam])

  // Cargar dias sin cobro actuales del cliente al seleccionarlo.
  useEffect(() => {
    if (!clienteId) { setDiasSinCobroCliente([]); setDiasSinCobroEditado(false); return }
    const c = clientes.find(x => x.id === clienteId)
    if (!c) return
    try {
      const arr = c.diasSinCobro ? JSON.parse(c.diasSinCobro) : []
      setDiasSinCobroCliente(Array.isArray(arr) ? arr : [])
      setDiasSinCobroEditado(false)
    } catch {
      setDiasSinCobroCliente([])
    }
  }, [clienteId, clientes])

  const repetirCondicionesUltimo = () => {
    if (!ultimoPrestamo) return
    const u = ultimoPrestamo
    setMonto(String(Math.round(u.montoPrestado)))
    setTasa(String(u.tasaInteres))
    const freq = u.frecuencia || 'diario'
    setFrecuencia(freq)
    // Quincenal por días del mes también se repite (perdía el «segundo cobro»).
    setModoDiaCobro(freq === 'mensual' || (freq === 'quincenal' && (u.diaCobroMes != null || u.diaCobroMes2 != null)) ? 'mes' : 'semana')
    setDiaCobroSemana('')
    setDiaCobroMes('')
    setDiaCobroMes2('')
    const diasPorPer = DIAS_POR_PERIODO[freq] || 1
    setPlazoUnidades(String(Math.max(1, Math.round((u.diasPlazo || 0) / diasPorPer))))
    if (u.diaCobroSemana != null) setDiaCobroSemana(String(u.diaCobroSemana))
    if (u.diaCobroMes != null) setDiaCobroMes(String(u.diaCobroMes))
    if (u.diaCobroMes2 != null) setDiaCobroMes2(String(u.diaCobroMes2))
    /* El MODO también: la tasa del anterior en otro modo da otro total —un Globo
       al 10 % por cobro repetido como Clásico— (DETALLES-PRESTAMOS #52). */
    if (u.modoInteres) setModoInteres(u.modoInteres)
    setSinPlazo(Boolean(u.sinPlazo && u.modoInteres === 'solo_interes'))
    setInteresAdelantado(Boolean(u.interesAdelantado))
    setInteresPorMes(Boolean(u.interesPorMes))
    if (u.interesMesCompleto != null) elegirMesCompleto(Boolean(u.interesMesCompleto))
  }

  /* ══ CORREGIR UN PRÉSTAMO DE OTRO DÍA (15 nov 2026) ═══════════════════════
     Se llega desde «¿Eliminar este préstamo?» → «Corregir el préstamo». El
     formulario nace con los datos del viejo y lo ya cobrado como «Ya había
     pagado algo antes»; al guardar, el servidor borra el viejo sin tocar sus
     asientos y este nace sin mover la bolsa. Lo ya cobrado no se puede cambiar
     aquí: es plata que ya entró, y el servidor lo exige igual. */
  const [correccion, setCorreccion] = useState(null)
  useEffect(() => {
    if (!corrigeParam) return
    let vivo = true
    fetch(`/api/prestamos/${encodeURIComponent(corrigeParam)}/corregir`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!vivo) return
        if (!d?.puede) { setError(d?.motivo || 'Este préstamo no se puede corregir.'); return }
        const u = d.prestamo
        setCorreccion(d)
        setMonto(String(Math.round(u.montoPrestado)))
        setTasa(String(u.tasaInteres))
        const freq = u.frecuencia || 'diario'
        setFrecuencia(freq)
        setModoDiaCobro(freq === 'mensual' || (freq === 'quincenal' && (u.diaCobroMes != null || u.diaCobroMes2 != null)) ? 'mes' : 'semana')
        setDiaCobroSemana(u.diaCobroSemana != null ? String(u.diaCobroSemana) : '')
        setDiaCobroMes(u.diaCobroMes != null ? String(u.diaCobroMes) : '')
        setDiaCobroMes2(u.diaCobroMes2 != null ? String(u.diaCobroMes2) : '')
        const diasPorPer = DIAS_POR_PERIODO[freq] || 1
        setPlazoUnidades(String(Math.max(1, Math.round((u.diasPlazo || 0) / diasPorPer))))
        if (u.modoInteres) setModoInteres(u.modoInteres)
        if (u.modoInteres === 'manual' && u.cuotaDiaria) setCuotaManual(String(Math.round(u.cuotaDiaria)))
        setSinPlazo(Boolean(u.sinPlazo && u.modoInteres === 'solo_interes'))
        setInteresAdelantado(Boolean(u.interesAdelantado))
        setInteresPorMes(Boolean(u.interesPorMes))
        if (u.interesMesCompleto != null) elegirMesCompleto(Boolean(u.interesMesCompleto))
        if (u.nombreProducto) setNombreProducto(u.nombreProducto)
        if (u.nota) setNota(u.nota)
        if (u.seguro) { setSeguro(true); if (u.montoSeguro) setMontoSeguro(String(Math.round(u.montoSeguro))) }
        if (u.socioId) setSocioId(u.socioId)
        if (u.socioPorcentaje != null) setSocioPorcentaje(String(u.socioPorcentaje))
        setFechaInicio(u.fechaInicio)
        if (d.cobrado > 0) {
          setEsEnCurso(true)
          setYaAbonado(String(d.cobrado))
          const deCapital = d.cobrado - (d.deInteres || 0)
          if (u.sinPlazo) {
            if (d.deInteres > 0 && deCapital > 0) {
              setTipoAbonoPrevio('separado'); setAbonoDeInteres(String(d.deInteres))
              if (d.fechaAbonoCapital) setFechaAbonoCapital(d.fechaAbonoCapital)
            } else if (d.deInteres > 0) setTipoAbonoPrevio('intereses')
          }
        }
      })
      .catch(() => { if (vivo) setError('No se pudo cargar el préstamo a corregir. Revisa la señal.') })
    return () => { vivo = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [corrigeParam])

  // Guard de permiso
  useEffect(() => {
    if (!authLoading && !puedeCrearPrestamos) router.replace('/prestamos')
  }, [authLoading, puedeCrearPrestamos, router])

  // Cargar clientes para el selector — online + offline (cache/pendientes)
  useEffect(() => {
    const cargar = async () => {
      let lista = []
      let respondio = false
      setEstadoClientes('cargando')
      if (navigator.onLine) {
        try {
          const r = await fetch('/api/clientes')
          const d = await r.json()
          // Solo una lista de verdad cuenta como respuesta: un error del
          // servidor ({ error }) no es «no tienes clientes».
          if (r.ok && Array.isArray(d)) { lista = d; respondio = true }
        } catch {}
      }
      if (lista.length === 0) {
        // Fallback: leer cache offline (incluye pendientes inyectados optimistamente)
        try { lista = await obtenerClientesOffline() } catch {}
      }
      if (clienteIdParam) {
        const c = lista.find((x) => x.id === clienteIdParam)
        if (c) {
          setClienteNombre(c.nombre)
        } else if (navigator.onLine) {
          try {
            const r2 = await fetch(`/api/clientes/${clienteIdParam}`)
            if (r2.ok) {
              const cl = await r2.json()
              if (cl?.id) {
                const mini = { id: cl.id, nombre: cl.nombre, cedula: cl.cedula, telefono: cl.telefono, rutaId: cl.rutaId, montoMaximoPrestamo: cl.montoMaximoPrestamo ?? 0 }
                lista = [mini, ...lista]
                setClienteNombre(cl.nombre)
              }
            }
          } catch {}
        }
      }
      setClientes(lista)
      setEstadoClientes(respondio || lista.length > 0 ? 'listo' : 'fallo')
    }
    cargar()
  }, [clienteIdParam, reintentoClientes])

  /* ⚠ «PRESTARLE A MARTA» NO VUELVE A PREGUNTAR POR MARTA (4 dic 2026).
     Recién creado el cliente, el botón traía aquí con el cliente puesto y la
     pantalla preguntaba «¿Continuamos con este cliente?»: un paso más, justo
     en el primer préstamo. Se salta a las condiciones SOLO si no hay nada que
     ver en el paso del cliente: sin préstamos activos (si ya debe, el reporte
     de cómo paga importa), sin clavo y, al cobrador, sin permiso que pedir. Una vez:
     «Atrás» sigue llevando al cliente para cambiarlo. */
  const yaSaltoElCliente = useRef(false)
  const [seSaltoElCliente, setSeSaltoElCliente] = useState(false)
  useEffect(() => {
    if (yaSaltoElCliente.current || !clienteIdParam || searchParams.get('fromCartulina')) return
    if (unaPantalla || paso !== 0 || clienteId !== clienteIdParam || estadoClientes !== 'listo') return
    const c = clientes.find((x) => x.id === clienteIdParam)
    if (!c) return
    if ((c.prestamos || []).length > 0 || perdidosDe(c)) { yaSaltoElCliente.current = true; return }
    if (esCobrador && (permisoPrestar === null || permisoPrestar?.necesita)) {
      if (permisoPrestar?.necesita) yaSaltoElCliente.current = true
      return
    }
    yaSaltoElCliente.current = true
    setSeSaltoElCliente(true)
    setPaso(1)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteIdParam, clienteId, clientes, estadoClientes, permisoPrestar, unaPantalla, paso, esCobrador])

  // Default plazo por frecuencia (en unidades de esa frecuencia)
  const defaultPlazoPorFrecuencia = (freq) => {
    if (freq === 'diario')    return '30'  // 30 dias
    if (freq === 'semanal')   return '8'   // 8 semanas
    if (freq === 'quincenal') return '4'   // 4 quincenas
    if (freq === 'mensual')   return '2'   // 2 meses
    return '30'
  }

  // Cuando cambia el modo, ajustar defaults
  const handleModoChange = (nuevoModo) => {
    setModo(nuevoModo)
    if (nuevoModo === 'mercancia') {
      setTasa('0')
      setNumCuotas('10')
      setPlazoUnidades('10')
    } else {
      // La tasa del negocio (Cómo prestas por defecto), no un 20 fijo.
      setTasa(defaultsNegocio.current.tasa ?? '20')
      setPlazoUnidades(defaultPlazoPorFrecuencia(frecuencia))
    }
  }

  // Cuando cambia frecuencia en modo prestamo, resetear plazo al default de esa frecuencia
  const handleFrecuenciaChange = (nuevaFreq) => {
    setFrecuencia(nuevaFreq)
    setDiaCobroSemana('')
    setDiaCobroMes('')
    setDiaCobroMes2('')
    setModoDiaCobro(nuevaFreq === 'mensual' ? 'mes' : 'semana')
    if (modo === 'prestamo') {
      setPlazoUnidades(defaultPlazoPorFrecuencia(nuevaFreq))
    }
  }

  // En modo mercancia, numCuotas y plazoUnidades son lo mismo
  useEffect(() => {
    if (modo === 'mercancia') {
      setPlazoUnidades(numCuotas)
    }
  }, [numCuotas, modo])
  /* ⚠ Y AL REVÉS. Solo se sincronizaba en un sentido, y en mercancía quedan a la
     vista otros tres sitios que cambian el plazo («Cuántas cuotas» y los dos
     «Plazo» del resumen). La cuota salía de `numCuotas` y el número de cuotas
     guardado del plazo: 10 cuotas de $12.000 pasaban a 12 y el total a $144.000
     sobre un precio de $120.000 (DETALLES-PRESTAMOS #54). Comparar como texto
     evita el ida y vuelta: el segundo efecto no cambia nada. */
  useEffect(() => {
    if (modo === 'mercancia' && plazoUnidades !== '' && String(plazoUnidades) !== String(numCuotas)) {
      setNumCuotas(String(plazoUnidades))
    }
  }, [plazoUnidades, modo]) // eslint-disable-line react-hooks/exhaustive-deps

  /* LOS DOS PRIMEROS COBROS DEL QUINCENAL, EN CRISTIANO.
   *
   * `fechaDePeriodo` cuenta las apariciones REALES de los dias de cobro desde
   * la entrega, y es la MISMA que pone las fechas en la tabla y la que contesta
   * «proximo cobro». Repetir la cuenta aqui seria abrir un calendario nuevo, y
   * de ahi salio el fallo del quincenal corrido: el prestamo decia una fecha en
   * su tabla y otra en la pantalla.
   *
   * Las fechas se leen en UTC porque asi se guardan (T05:00Z = medianoche en
   * Bogota); con la zona del navegador un cobro del dia 1 se lee dia 31. */
  /* EL PRIMER COBRO EN QUINCENAL POR DÍAS DEL MES (13 nov 2026). «Hoy es 13 de
   * noviembre […] su primer cuota queda para el 30 de noviembre» y el sistema
   * se lo ponía el 15, a dos días. Se le dan a elegir los dos primeros cortes
   * del calendario: el que viene, o saltárselo. Salen de `fechaDePeriodo` y el
   * servidor valida la elegida contra lo mismo. El abierto «Mes completo»
   * tiene su propio selector, y el día de la semana el suyo. */
  const cortesQuincenaMes = useMemo(() => {
    if (frecuencia !== 'quincenal' || modoDiaCobro !== 'mes' || esAbierto) return null
    const d1 = Number(diaCobroMes), d2 = Number(diaCobroMes2)
    if (diaCobroMes === '' || diaCobroMes2 === '' || !Number.isInteger(d1) || !Number.isInteger(d2)) return null
    const inicio = new Date(`${fechaInicio}T05:00:00.000Z`)
    if (Number.isNaN(inicio.getTime())) return null
    const args = { fechaInicio: inicio, freq: 'quincenal', diasPeriodo: 15, diaCobroMes: Math.min(d1, d2), diaCobroMes2: Math.max(d1, d2) }
    try {
      const opciones = [1, 2].map((n) => {
        const f = fechaDePeriodo(n, args)
        const dias = Math.round((f - inicio) / 86400000)
        return {
          iso: f.toISOString().slice(0, 10),
          corto: f.toLocaleDateString('es-CO', { timeZone: 'UTC', day: 'numeric', month: 'short' }),
          falta: dias === 1 ? 'mañana' : `en ${dias} días`,
        }
      })
      const saltado = primerCobroQuincenaMes === opciones[1].iso
      return { opciones, saltado, elegido: saltado ? opciones[1].iso : opciones[0].iso }
    } catch { return null }
  }, [frecuencia, modoDiaCobro, esAbierto, diaCobroMes, diaCobroMes2, fechaInicio, primerCobroQuincenaMes])

  const dosPrimerosCobros = useMemo(() => {
    if (frecuencia !== 'quincenal' || modoDiaCobro !== 'mes') return null
    /* ⚠ VALE CUALQUIERA DE LOS DOS CAMPOS. Antes se exigía el primero, así que
       quien rellenaba solo «Segundo cobro» no veía ninguna fecha — y encima el
       préstamo se guardaba torcido. Ahora se ve siempre, y eso enseña algo que
       antes se descubría tarde: con UN solo día, un quincenal cobra una vez al
       mes. Verlo escrito es lo que evita crearlo mal. */
    const puestos = [Number(diaCobroMes), Number(diaCobroMes2)]
      .filter((d) => Number.isInteger(d) && d >= 1 && d <= 31)
      .sort((a, b) => a - b)
    if (!puestos.length) return null
    const d1 = puestos[0]
    const d2 = puestos[1] ?? NaN
    const inicio = new Date(`${fechaInicio}T05:00:00.000Z`)
    if (Number.isNaN(inicio.getTime())) return null
    const escribir = (f) => f && f.toLocaleDateString('es-CO', {
      timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long',
    })
    const args = {
      fechaInicio: inicio, freq: 'quincenal', diasPeriodo: 15,
      ...(esAbierto && interesMesCompleto && primerCobroElegidoAb && { primerCobro: new Date(`${primerCobroElegidoAb}T05:00:00.000Z`) }),
      ...(cortesQuincenaMes?.saltado && { primerCobro: new Date(`${cortesQuincenaMes.elegido}T05:00:00.000Z`) }),
      diaCobroMes: d1,
      ...(Number.isInteger(d2) && d2 >= 1 && d2 <= 31 ? { diaCobroMes2: d2 } : {}),
    }
    try {
      return [escribir(fechaDePeriodo(1, args)), escribir(fechaDePeriodo(2, args))]
    } catch { return null }
  }, [frecuencia, modoDiaCobro, diaCobroMes, diaCobroMes2, fechaInicio, esAbierto, interesMesCompleto, primerCobroElegidoAb, cortesQuincenaMes])

  /* UN SÁBADO SÍ Y OTRO NO (6 nov 2026): «a los albañiles les pagan un sábado sí y
   * un sábado no». Quincenal con día de la semana son 14 días exactos desde el
   * primer cobro, así que se pregunta cuál es y se enseñan las fechas. Salen de
   * `fechaDePeriodo`, la misma que usa todo el sistema, y el servidor valida la
   * elegida con `primerCobroElegido`. */
  const cobroSemanaPorMedio = useMemo(() => {
    if (frecuencia !== 'quincenal' || modoDiaCobro !== 'semana' || diaCobroSemana === '') return null
    const dia = Number(diaCobroSemana)
    const inicio = new Date(`${fechaInicio}T05:00:00.000Z`)
    if (!Number.isInteger(dia) || Number.isNaN(inicio.getTime())) return null
    const aIso = (f) => f.toISOString().slice(0, 10)
    const corto = (f) => f.toLocaleDateString('es-CO', { timeZone: 'UTC', day: 'numeric', month: 'short' })
    const primera = new Date(inicio)
    do { primera.setUTCDate(primera.getUTCDate() + 1) } while (primera.getUTCDay() !== dia)
    const opciones = [0, 7, 14].map((k) => {
      const f = new Date(primera.getTime() + k * 86400000)
      return { iso: aIso(f), corto: corto(f) }
    })
    const elegido = opciones.some((o) => o.iso === primerCobroSemana)
      ? primerCobroSemana
      : aIso(primerCobroElegido(inicio, dia, null))
    const total = Math.ceil(Number(plazo) / 15) || 4
    const fechas = Array.from({ length: Math.min(6, Math.max(1, total)) }, (_, i) => corto(fechaDePeriodo(i + 1, {
      freq: 'quincenal', diaCobroSemana: dia, primerCobro: new Date(`${elegido}T05:00:00.000Z`),
    })))
    const nombre = primera.toLocaleDateString('es-CO', { timeZone: 'UTC', weekday: 'long' })
    return { opciones, elegido, fechas, nombre, masDeSeis: total > 6 }
  }, [frecuencia, modoDiaCobro, diaCobroSemana, fechaInicio, primerCobroSemana, plazo])

  // Cálculo en tiempo real — usa el ultimo resultado valido como fallback
  // para que el panel de resumen no desaparezca al editar campos (ej: borrar
  // temporalmente el monto o plazo antes de escribir el nuevo valor).
  /* El cálculo como función de la TASA, con todo lo demás de la pantalla. Lo
     usan la previsualización y el buscador de la cuota en pesos: si cada uno
     armara sus propios datos, la tasa encontrada daría otra cuota al guardar. */
  const calcularConTasa = useCallback((t) => {
    const m = Number(monto)
    const p = Number(plazo)
    // En mercancia el cobrador pone el PRECIO DE VENTA total; la cuota sale de
    // repartirlo en numCuotas y la ganancia = precioVenta - valor del articulo.
    // Internamente se trata como manual (cuota fija) para no tocar el resto del
    // sistema. En modo prestamo manual la cuota la fija el cobrador directo.
    let cm = 0
    if (modo === 'mercancia') {
      const pv = Number(precioVenta)
      const nc = Number(numCuotas)
      cm = pv > 0 && nc > 0 ? Math.round(pv / nc) : 0
    } else if (cuotaManualActiva) {
      cm = Number(cuotaManual)
    } else if (modoInteres === 'saldo' && Number(cuotaManual) > 0) {
      cm = Number(cuotaManual)
    }
    return calcularPrestamo({
      montoPrestado: m,
      tasaInteres: t,
      diasPlazo: p,
      fechaInicio,
      frecuencia,
      modoInteres: modo === 'mercancia' ? 'manual' : modoInteres,
      ...(cm > 0 && { cuotaManual: cm }),
      interesAdelantado: modoInteres === 'solo_interes' && interesAdelantado && !esAbierto,
      ...(esAbierto && { sinPlazo: true }),
      ...(interesPorMesActivo && { interesPorMes: true }),
      ...(capitalExtra.length > 0 && { capitalExtra }),
      /* ⚠ LA MISMA CONDICIÓN QUE AL GUARDAR. Esta previsualización llevaba
         `modoDiaCobro === 'mes'`, que es el interruptor de QUINCENAL: en mensual
         el día de corte nunca entraba aquí, aunque las dos vías de guardado sí
         lo mandan. O sea que el prestamista escribía «30», veía una tabla con
         otras fechas, confirmaba, y el préstamo nacía con un calendario que no
         era el que había revisado. */
      ...((frecuencia === 'mensual' || (frecuencia === 'quincenal' && modoDiaCobro === 'mes')) && diaCobroMes !== '' && { diaCobroMes: Number(diaCobroMes) }),
      ...(frecuencia === 'quincenal' && modoDiaCobro === 'mes' && diaCobroMes2 !== '' && { diaCobroMes2: Number(diaCobroMes2) }),
      /* La misma fecha que se manda al guardar: la tabla que revisa es la que nace. */
      ...(cortesQuincenaMes?.saltado && { primerCobro: new Date(`${cortesQuincenaMes.elegido}T05:00:00.000Z`) }),
    })
  }, [monto, plazo, fechaInicio, frecuencia, modo, modoInteres, interesPorMesActivo, cuotaManualActiva, cuotaManual, precioVenta, numCuotas, interesAdelantado, esAbierto, capitalExtra, modoDiaCobro, diaCobroMes, diaCobroMes2, cortesQuincenaMes])

  const calculo = useMemo(() => {
    if (!Number(monto) || (tasa === '' || tasa == null) || !Number(plazo) || !fechaInicio) return lastValidCalculo.current
    const resultado = calcularConTasa(Number(tasa))
    lastValidCalculo.current = resultado
    return resultado
  }, [monto, tasa, plazo, fechaInicio, calcularConTasa])

  // ¿$80 o $80.000? Sin responder no se sigue: el préstamo nacería debiendo de más.
  const abonoPorResolver = esEnCurso && abonoSinResolver({
    abono: yaAbonado, montoPrestado: monto, totalAPagar: calculo?.totalAPagar, confirmado: abonoConfirmado,
  })

  /* ── LA CUOTA EN PESOS ──────────────────────────────────────────────────
     «que la persona pudiera escoger el monto que le paga la cuota y que el
      sistema automáticamente calcule el porcentaje» (el dueño, 10 oct 2026).
     En $ se escribe la CUOTA y la tasa se busca con el mismo cálculo de la
     pantalla (`tasaParaCuota`). Si cambian el modo, el plazo o la frecuencia,
     la cuota escrita se queda y la tasa se vuelve a buscar: así no importa
     que cada modo lea el porcentaje distinto. En el abierto, la cuota ES el
     interés de cada período y la tasa sale de dividir (`tasaParaInteres`).
     Fuera de los modos de cuota pareja no hay una cuota que fijar: lineal
     cambia en cada cobro, y en «cuota que pones tú» ya la escribe él. */
  const puedeEnPesos = modo !== 'mercancia' && (esAbierto
    || (MODOS_CUOTA_PAREJA.includes(modoInteres) && !saldoCuotaPersonalizada))
  const pesos = useCuotaEnPesos({
    calcular: calcularConTasa, monto, modo: modoInteres, abierto: esAbierto, tasa, setTasa,
    habilitado: puedeEnPesos, listo: Number(plazo) > 0 && !!fechaInicio, cuotaActual: calculo?.cuotaDiaria,
  })

  const qCliente = buscadorCliente.trim().toLowerCase()
  const clientesFiltrados = clientes.filter((c) =>
    (c.nombre || '').toLowerCase().includes(qCliente) ||
    (c.cedula || '').toLowerCase().includes(qCliente) ||
    (c.telefono || '').toLowerCase().includes(qCliente) ||
    (c.rutaNombre || '').toLowerCase().includes(qCliente)
  )

  /* ⚠ UN SOLO CUERPO PARA CREAR EL PRÉSTAMO, CON SEÑAL Y SIN ELLA (10 nov 2026).
     Se armaba dos veces a mano, y cada opción nueva se añadía solo a la vía con
     señal: sin conexión se perdían `sinPlazo` (el abierto se creaba como Globo
     con plazo), `interesPorMes`, `interesAdelantado` y `capitalExtra`, sin un
     aviso. Lo único propio de la vía con señal es la inyección de capital y la
     confirmación del cliente en perdidos, que se piden en ese momento. */
  const cuerpoDelPrestamo = () => ({
    clienteId,
    montoPrestado: Number(monto),
    tasaInteres: Number(tasa),
    diasPlazo: Number(plazo),
    fechaInicio,
    frecuencia,
    ...((frecuencia === 'semanal' || (frecuencia === 'quincenal' && modoDiaCobro === 'semana')) && diaCobroSemana !== '' && { diaCobroSemana: Number(diaCobroSemana) }),
    ...(cobroSemanaPorMedio && { primerCobro: cobroSemanaPorMedio.elegido }),
    ...((frecuencia === 'mensual' || (frecuencia === 'quincenal' && modoDiaCobro === 'mes')) && diaCobroMes !== '' && { diaCobroMes: Number(diaCobroMes) }),
    ...(frecuencia === 'quincenal' && modoDiaCobro === 'mes' && diaCobroMes2 !== '' && { diaCobroMes2: Number(diaCobroMes2) }),
    ...(cortesQuincenaMes?.saltado && { primerCobro: cortesQuincenaMes.elegido }),
    ...(esEnCurso && Number(yaAbonado) > 0 && { yaAbonado: Number(yaAbonado) }),
    // «Ya venía de antes»: el desembolso lleva la marca del cuaderno (`prestamosMigrados`).
    ...(esEnCurso && { yaEstabaEnLaCalle: true }),
    ...(esEnCurso && Number(yaAbonado) > 0 && esAbierto && { tipoAbonoPrevio }),
    ...(esEnCurso && Number(yaAbonado) > 0 && esAbierto && tipoAbonoPrevio === 'separado' && {
      abonoPrevioInteres: Math.min(Number(abonoDeInteres) || 0, Number(yaAbonado) || 0),
      abonoPrevioCapital: Math.max(0, (Number(yaAbonado) || 0) - (Number(abonoDeInteres) || 0)),
      fechaAbonoCapital,
    }),
    ...(calculo?.cuotaDiaria > 0 && (cuotaManualActiva || modo === 'mercancia') && { cuotaManual: calculo.cuotaDiaria }),
    ...(modoInteres === 'saldo' && Number(cuotaManual) > 0 && { cuotaManual: Number(cuotaManual) }),
    modoInteres: modo === 'mercancia' ? 'manual' : modoInteres,
    ...(modo === 'mercancia' && nombreProducto.trim() && { nombreProducto: nombreProducto.trim() }),
    ...(seguro && Number(montoSeguro) > 0 && { seguro: true, montoSeguro: Number(montoSeguro) }),
    ...(modoInteres === 'solo_interes' && interesAdelantado && !esAbierto && { interesAdelantado: true }),
    ...(esAbierto && { sinPlazo: true }),
    ...(esAbierto && interesMesCompleto && { interesMesCompleto: true }),
    // «Al mes» en el abierto quincenal es la regla del mes: interés sobre el capital al empezar el mes.
    ...((interesPorMesActivo || pctAlMesActivo) && { interesPorMes: true }),
    ...(esAbierto && frecuencia === 'quincenal' && interesMesCompleto && primerCobroElegidoAb && { primerCobro: primerCobroElegidoAb }),
    ...(capitalExtra.length > 0 && { capitalExtra }),
    ...(socioId && { socioId, ...(socioPorcentaje !== '' && { socioPorcentaje: Number(socioPorcentaje) }) }),
    metodoPago: cuentaDesembolso.metodoPago,
    ...(cuentaDesembolso.metodoPago === 'transferencia' && cuentaDesembolso.metodoPagoId && { metodoPagoId: cuentaDesembolso.metodoPagoId }),
    ...(correccion && { corrigeA: corrigeParam }),
    ...(!correccion && borradoReciente && reemplaza === true && { reemplazaBorrado: borradoReciente.id }),
    ...(nota.trim() && { nota: nota.trim() }),
  })

  /* ══ EL PRÉSTAMO QUE YA VENÍA, EN EL RESUMEN (inducción del 18 nov 2026) ══
     «Ese abono no sale en el resumen del préstamo por ninguna parte», ni la
     próxima fecha ni si queda al día. Se arma con el MISMO cuerpo que se manda
     al crear y se le pregunta a las funciones de la ficha (lib/prestamos/
     vista-abono-previo.js). Es una función y no una constante: así se llama al
     pintar, cuando todo lo que lee ya está declarado. */
  const vistaDelAbono = () => (esEnCurso && Number(yaAbonado) > 0 && calculo?.totalAPagar > 0
    ? vistaAbonoPrevio({
        ...cuerpoDelPrestamo(),
        abonado: Number(yaAbonado),
        totalAPagar: calculo.totalAPagar,
        cuotaDiaria: calculo.cuotaDiaria,
        diasExcluidos: Array.isArray(diasSinCobroCliente) ? diasSinCobroCliente : [],
      })
    : null)

  const crearPrestamoRequest = async (inyeccionPrevia = null) => {
    // Cliente en perdidos: el dueño confirma; al cobrador el servidor no lo deja (#17).
    const res = await enviarConfirmandoPerdidos((confirmado) => fetch('/api/prestamos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(confirmado ? { confirmarClienteEnPerdidos: true } : {}),
        ...cuerpoDelPrestamo(),
        ...(inyeccionPrevia && { inyeccionPrevia }),
        ...(Array.isArray(plataDicha.current) && { plataDeHoy: { cuentas: plataDicha.current } }),
      }),
    }))
    const data = await res.json()
    return { ok: res.ok, data }
  }

  const clienteSeleccionado = clientes.find(c => c.id === clienteId) ?? null

  /* Los atajos del monto se pintan DENTRO del campo cuando hay sitio y debajo
     cuando no, así que se declaran una vez y se colocan en los dos sitios. Si se
     escriben dos veces, un día se cambia uno y el otro se queda como estaba. */
  const atajosDeMonto = [50000, 100000, 200000, 500000, 1000000].map((v) => (
    <button key={v} type="button" onClick={() => setMonto(String(v))}
      className="px-2.5 h-7 rounded-lg text-[11px] font-semibold transition-all shrink-0"
      style={String(monto) === String(v)
        ? { background: 'color-mix(in srgb, var(--cf-gold) 15%, transparent)', border: '1px solid var(--cf-gold)', color: 'var(--cf-gold)' }
        : { background: 'var(--cf-fill)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink-3)' }}
    >{v >= 1000000 ? `${v / 1000000}M` : `${v / 1000}k`}</button>
  ))

  // Sobre saldo con una cuota que no cubre ni el interes del primer periodo: el
  // prestamo no amortiza nunca (el capital se queda quieto y todo se apila en la
  // ultima cuota). No se deja avanzar hasta corregirla.
  const cuotaInsuficiente = !!calculo?.cuotaInsuficiente

  // ── EL AVISO ESPERA A QUE TERMINE DE ESCRIBIR ──
  //
  // `cuotaInsuficiente` es cierto desde la PRIMERA tecla: quien va a escribir
  // «300.000» pasa por «3», «30», «300»… y con todos ellos la cuota no cubre el
  // interes. Asi que el recuadro rojo «Con esa cuota la deuda nunca baja» salta
  // mientras teclea, en un prestamo que va a quedar perfectamente bien.
  //
  // Lo grabo un dueño en video y me hizo diagnosticar mal: vi el aviso con
  // «$ 3» en el campo y lo di por un fallo de calculo. No lo era —el aviso es
  // correcto para esa cifra— pero acusa a quien todavia no ha terminado.
  //
  // ⚠ SOLO SE RETRASA EL AVISO, NO EL BLOQUEO. `puedeAvanzarPaso` sigue leyendo
  // `cuotaInsuficiente` sin retardo: si de verdad la cuota no alcanza, el boton
  // no se habilita ni por un instante. Lo que espera es el rojo en pantalla.
  const [avisoCuotaVisible, setAvisoCuotaVisible] = useState(false)
  /* ── EL PIE NO REPITE LO QUE YA ESTÁ A LA VISTA (inducción del 18 nov 2026) ──
     En «Condiciones» el pie fijo enseña cuota y total, y debajo del formulario
     está el resumen con las mismas dos cifras: salían dos veces, y el pie tapaba
     el renglón «Plazo». Con el resumen en pantalla, el pie solo lleva botones. */
  const refResumen = useRef(null)
  const [resumenALaVista, setResumenALaVista] = useState(false)
  useEffect(() => {
    const el = refResumen.current
    if (!el || typeof IntersectionObserver === 'undefined') { setResumenALaVista(false); return }
    const io = new IntersectionObserver(([e]) => setResumenALaVista(e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [paso, !!calculo])
  useEffect(() => {
    if (!cuotaInsuficiente) { setAvisoCuotaVisible(false); return }
    const t = setTimeout(() => setAvisoCuotaVisible(true), 900)
    return () => clearTimeout(t)
  }, [cuotaInsuficiente, cuotaManual])


  // ── UNA SOLA COMPROBACION, NO CINCO ──
  //
  // Habia dos funciones: una por sub-paso y otra por paso. Con las condiciones
  // en una pantalla, la del paso ya cubre casi todo —monto, plazo, fecha y que
  // el calculo salga— y solo faltaba subir lo especifico de mercancia, que
  // vivia en la del sub-paso 0.
  /* Lo que hace falta para que las condiciones estén bien puestas. Estaba
     escrito dentro del `if (paso === 1)` de abajo, y en PC hace falta también
     en el 0: copiarlo habría sido tener dos verdades que se separan al primer
     cambio.

     ⚠ Va ANTES de `puedeAvanzarPaso`, que la llama. Las dos son `const`, así
     que solo se leen al pintar y el orden no rompe nada hoy; escrito al revés
     sí rompería el día que alguien la llame desde arriba. */
  const faltaFechaDelCapital = esEnCurso && esAbierto && tipoAbonoPrevio === 'separado'
    && (Number(yaAbonado) || 0) - (Number(abonoDeInteres) || 0) > 0 && !fechaAbonoCapital
  /* «Ambos» con «De eso, de interés» vacío (Federico, Créditos pete, 10 nov 2026):
     el vacío valía 0, los $245.000 se guardaron todos a capital y el préstamo salió
     «vencido, 11 días» con el interés del 30 sin pagar. Si todo fue a capital, es
     «Capital»; «Ambos» pide las dos partes. */
  const faltaInteresDeAmbos = esEnCurso && esAbierto && tipoAbonoPrevio === 'separado'
    && (Number(yaAbonado) || 0) > 0 && !((Number(abonoDeInteres) || 0) > 0)
  const condicionesListas = () => {
    if (clienteSeleccionado?.montoMaximoPrestamo > 0 && Number(monto) > clienteSeleccionado.montoMaximoPrestamo) return false
    // Mercancia: se vende mas caro de lo que costo, y en un numero de cuotas.
    // Sin esto se podia «vender» con perdida y el calculo salia en negativo.
    if (modo === 'mercancia') {
      return Number(monto) > 0 && Number(precioVenta) > Number(monto) && Number(numCuotas) > 0 && !!calculo
    }
    /* En un abierto no hay plazo que pedir: exigirlo dejaba el botón apagado
       para siempre en el único modo que no lo necesita. */
    /* «Me sale que coloque la fecha… no la encuentro» (Créditos pete, 10 nov 2026):
       con «Ambos» y capital, la fecha del abono a capital es obligatoria, y el
       error salía al final, en «Revisar», donde el campo ya no se ve. Se frena aquí. */
    if (faltaFechaDelCapital) return false
    if (faltaInteresDeAmbos) return false
    return Number(monto) > 0 && Number(tasa) >= 0 && (esAbierto || Number(plazoUnidades) > 0) && !!fechaInicio && !!calculo
  }

  const puedeAvanzarPaso = () => {
    // Con un cliente en perdidos (#17) el cobrador sigue solo con permiso
    // (`faltaPermiso`, abajo); cualquier otro rol que no sea el dueño, no.
    if (!esOwner && !esCobrador && perdidosDelElegido) return false
    if (cuotaInsuficiente) return false
    // Ni con cliente que ya debe y sin el permiso del dueño.
    if (faltaPermiso) return false
    if (abonoPorResolver) return false
    // Una cuota en pesos que no devuelve el capital: la de abajo es la anterior.
    if (pesos.imposible) return false
    /* ⚠ EN PC EL PASO 0 LLEVA LAS DOS COSAS. Con el `return !!clienteId` de
       antes, «Revisar préstamo» se habilitaba con solo elegir cliente y saltaba
       a la firma con el monto vacío. Se comprueban las dos, no una. */
    if (paso === 0) return unaPantalla ? (!!clienteId && condicionesListas()) : !!clienteId
    if (paso === 1) return condicionesListas()
    if (paso === 2) return !!calculo
    return true
  }
  /* En PC el 1 no existe: su contenido vive dentro del 0. Saltárselo aquí, y no
     esconder el botón, es lo que evita que «Atrás» devuelva a una pantalla en
     blanco. */
  const irAlSiguientePaso = () => {
    if (!puedeAvanzarPaso()) return
    setPaso(p => (unaPantalla && p === 0 ? 2 : Math.min(PASOS.length - 1, p + 1)))
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const irAlPasoAnterior = () => {
    setPaso(p => (unaPantalla && p === 2 ? 0 : Math.max(0, p - 1)))
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  useEffect(() => {
    if (paso === 2) setTimeout(setupFirmaCanvas, 80)
  }, [paso, setupFirmaCanvas])

  const pideLaPlata = esOwner && yaDijoLaPlata === false && !esEnCurso && !correccion && !ahoraNoLaPlata && (typeof navigator === 'undefined' || navigator.onLine)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!clienteId)  { setError('Selecciona un cliente'); return }
    if (!monto)      { setError('Ingresa el monto'); return }
    if (!calculo)    { setError('Verifica los datos del préstamo'); return }
    if (esEnCurso && Number(yaAbonado) > calculo.totalAPagar) {
      setError('El abono no puede ser mayor al total a pagar'); return
    }
    if (abonoPorResolver) { setError('Revisa el monto ya abonado'); return }
    if (!correccion && borradoReciente && reemplaza === null) {
      setError('Antes de guardar: ¿este préstamo reemplaza al que borraste? Respóndelo arriba.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (pideLaPlata && plataDicha.current === null) { setHojaPlata(true); return }

    setLoading(true)
    setError('')

    // El mismo cuerpo que con señal (ver `cuerpoDelPrestamo`).
    const payloadOffline = cuerpoDelPrestamo()

    // Offline: encolar sin intentar fetch (evita esperar timeout)
    // Volvemos a /prestamos (que ya está cacheado) en vez de al detalle por
    // tempId — esa URL no está en cache del SW y mostraría "Sin conexion".
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      /* Corregir borra el préstamo viejo en el servidor: sin señal no se
         encola, o quedarían los dos. */
      if (correccion) {
        setError('Para corregir el préstamo necesitas señal. Inténtalo cuando vuelva.')
        setLoading(false)
        return
      }
      try {
        await guardarPrestamoPendiente(payloadOffline)
        try { sessionStorage.setItem('cf-toast', 'Préstamo guardado. Se sincronizará al volver online.') } catch {}
        router.push('/prestamos')
        return
      } catch (err) {
        // Solo el error de «estás en vista» se enseña tal cual; cualquier
        // otro (IndexedDB real fallando) sigue con el genérico de siempre.
        setError(err?.soloLectura ? err.message : 'No se pudo guardar offline.')
        setLoading(false)
        return
      }
    }

    try {
      // Crear un préstamo son hasta CUATRO viajes seguidos —crear, subir la firma,
      // guardar los días sin cobro y leer el préstamo para la pantalla de
      // entrega—: unos dos segundos desde Colombia sin nada en pantalla. La
      // pantalla de «estoy en eso» los cubre enteros.
      await conPantalla('prestamo', async () => {
      const { ok, data } = await crearPrestamoRequest()
      if (!ok) {
        if (data?.capitalInsuficiente) {
          setModalInyeccion({
            faltante: Number(data.faltante) || 0,
            saldoActual: Number(data.saldoActual) || 0,
            montoInyeccion: String(Number(data.faltante) || 0),
            descripcion: '',
          })
          return
        }
        // El permiso se gastó o se lo quitaron mientras llenaba: el aviso de
        // arriba vuelve a decir en qué va.
        if (data?.necesitaPermiso) consultarPermiso(clienteId)
        setError(data?.error ?? 'Error al crear el préstamo')
        return
      }
      // Subir firma si el cliente firmo en el canvas
      const firmaData = firmaStrokes ? firmaCanvasRef.current?.toDataURL('image/png') : null
      if (firmaData && data.id) {
        try {
          await fetch(`/api/prestamos/${data.id}/firma`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ firma: firmaData }),
          })
        } catch {}
      }
      // Si el usuario edito los dias sin cobro del cliente desde aqui,
      // sincronizar la ficha del cliente.
      if (diasSinCobroEditado) {
        try {
          await fetch(`/api/clientes/${clienteId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ diasSinCobro: diasSinCobroCliente }),
          })
        } catch {}
      }
      if (data.pendienteAprobacion) {
        try { sessionStorage.setItem('cf-toast', 'Solicitud enviada. El administrador debe aprobar el préstamo.') } catch {}
      }
      await alCrear(data)
      })
    } catch {
      if (!navigator.onLine) {
        try {
          await guardarPrestamoPendiente(payloadOffline)
          try { sessionStorage.setItem('cf-toast', 'Préstamo guardado. Se sincronizará al volver online.') } catch {}
          router.push('/prestamos')
          return
        } catch (err) {
          setError(err?.soloLectura ? err.message : 'Error de conexión. Intenta de nuevo.')
          return
        }
      }
      setError('Error de conexión. Intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  /* ══ PRÉSTAMO ENTREGADO ════════════════════════════════════════════════════
   *
   * Los DOS caminos que crean un préstamo —el normal y el que primero inyecta
   * capital— terminan aquí. Antes cada uno hacía su `router.push` a la ficha con
   * `?nuevo=1` (que abre el WhatsApp de «Crédito aprobado»); ahora pasan por la
   * pantalla aprobada el 19 sep y ese mismo WhatsApp es su botón verde.
   *
   * Las cifras salen del préstamo que devuelve el SERVIDOR (fechas, cuotas y
   * saldo ya calculados con su calendario), no del formulario. Si esa lectura
   * falla, se va a la ficha como siempre: la pantalla es un extra, el préstamo
   * ya está creado. Pendiente de aprobación no la ve: aún no se entregó nada. */
  const alCrear = async (data) => {
    if (data.pendienteAprobacion) { router.push(`/prestamos/${data.id}`); return }
    try {
      const r = await fetch(`/api/prestamos/${data.id}`, { cache: 'no-store' })
      if (!r.ok) throw new Error('sin préstamo')
      setEntregado(await r.json())
    } catch {
      router.push(`/prestamos/${data.id}?nuevo=1`)
    }
  }

  const confirmarInyeccionYCrear = async () => {
    if (!modalInyeccion) return
    const monto = Number(modalInyeccion.montoInyeccion)
    if (!Number.isFinite(monto) || monto <= 0) {
      setError('El monto de la inyección debe ser mayor a 0')
      return
    }
    setInyectando(true)
    setError('')
    try {
      await conPantalla('prestamo', async () => {
        const { ok, data } = await crearPrestamoRequest({
          monto,
          descripcion: modalInyeccion.descripcion?.trim() || null,
        })
        if (!ok) {
          setError(data?.error ?? 'Error al crear el préstamo con inyección')
          return
        }
        setModalInyeccion(null)
        await alCrear(data)
      })
    } catch {
      setError('Error de conexión. Intenta de nuevo.')
    } finally {
      setInyectando(false)
    }
  }

  if (authLoading) return null
  if (!puedeCrearPrestamos) return null

  // ── Helpers de UI ─────────────────────────────────────────────
  const FRECUENCIAS = [
    { key: 'diario',    label: 'Diario' },
    { key: 'semanal',   label: 'Semanal' },
    { key: 'quincenal', label: 'Quincenal' },
    { key: 'mensual',   label: 'Mensual' },
  ]

  const DIAS_SEMANA = [
    { v: '1', l: 'Lun' }, { v: '2', l: 'Mar' }, { v: '3', l: 'Mié' },
    { v: '4', l: 'Jue' }, { v: '5', l: 'Vie' }, { v: '6', l: 'Sáb' }, { v: '0', l: 'Dom' },
  ]

  const completedIndices = paso > 0 ? [0] : []

  // El `pb` de abajo reserva el hueco de la franja de acción, que es `fixed` y
  // no ocupa sitio en el flujo. Eran `pb-44`(176) de cuando la cuota flotaba en
  // su propia caja aparte; ahora la franja es UNA pieza y mide ~134 con la
  // cuota dentro. Se deja holgura: el último campo pegado al filete se lee como
  // si estuviera cortado.
  /* La cabecera se llama ARRIBA, antes de los `return null` de permisos: aquí
     abajo provocaba el React error #310 y tumbaba la pantalla entera. El porqué,
     donde se llama. */

  return (
    /* En móvil sigue siendo la columna de 672px de siempre. En escritorio se
       ensancha para que quepan las dos columnas de T16-00; el formulario NO
       crece, se queda en sus 672px, y lo que aparece al lado es la cuenta. */
    <div className="max-w-2xl xl:max-w-[1076px] mx-auto pb-40 lg:pb-36">
      {/* Stepper */}
      {/* Sin contador: el de dentro del paso 2 («Paso 1 de 5») es el que avanza
          al pulsar «Continuar». Con los dos, la pantalla decia «PASO 2 DE 3» y
          «Paso 1 de 5» a la vez. */}
      {/* ⚠ EL CONTADOR TAMBIÉN CAMBIA. En PC son DOS pasos, no tres: decir
          «paso 1 de 3» y no tener nunca un paso 2 al que ir es prometer una
          pantalla que no existe. `paso` sigue valiendo 0·1·2 por dentro; aquí
          se traduce, que es el único sitio donde el número se lee. */}
      {/* ⚠ EN EL TELÉFONO NO (19 nov 2026): la cabecera ya trae la barra de pasos y
          el nombre del paso, y esta fila repetía «Cliente» debajo de «Cliente».
          Para volver está «Atrás» abajo. En el PC sigue: allí no hay cabecera. */}
      <div className="hidden lg:block">
      <Stepper
        steps={unaPantalla ? PASOS_PC : PASOS}
        activeIndex={unaPantalla ? (paso === 0 ? 0 : 1) : paso}
        completedIndices={completedIndices}   /* siempre es [0] o [], vale igual en los dos */
        contador={false}
        onChange={(idx) => {
          const destino = unaPantalla ? (idx === 0 ? 0 : 2) : idx
          if (destino <= paso) setPaso(destino)
        }}
      />
      </div>

      {/* ══ T16-00 · LAS DOS COLUMNAS ══
          La lámina de escritorio: el formulario a la izquierda y la cuenta a la
          derecha, recalculándose al escribir. «Subir el interés de 20 a 25 mueve
          la cuota, la ganancia y las ocho filas mientras se decide — que es
          exactamente lo que el dueño hace hoy con una calculadora al lado.»

          Antes esto era un `aside` con `position: fixed` colgado del borde
          derecho. Era un atajo mío para no tocar los tres pasos, y se notaba:
          flotaba sin relación con nada y SE MONTABA ENCIMA de la pastilla
          «Repetir anterior», que salía cortada a media palabra. Ahora es una
          columna de verdad, así que ni tapa ni la tapan.

          `items-start` + `sticky` en el panel: la columna izquierda mide 2.654px
          y la derecha 600, y sin eso el panel se estira hasta abajo y la cuenta
          queda fuera de la vista justo cuando se está tecleando el monto. */}
      <div className="xl:grid xl:grid-cols-[minmax(0,672px)_380px] xl:gap-6 xl:items-start">
        {/* ── EL FORMULARIO VA SOBRE PAPEL ──
            Los campos flotaban sueltos sobre el fondo de la app, sin nada
            detrás: «las cajitas no tienen fondo, entonces se ve un poco
            extraño». En la lámina todo el formulario descansa sobre una hoja
            blanca, y es lo que le da el peso a la columna frente al panel de la
            derecha, que también es una hoja.

            Solo desde `xl`: en el teléfono la pantalla YA es la hoja, y meter
            una tarjeta dentro de otra añade un borde que no separa nada. */}
        <div className="min-w-0 xl:rounded-[16px] xl:p-6 xl:border xl:bg-[var(--cf-card)] xl:border-[var(--cf-border)]">

      {correccion && (
        <div className="mt-4 rounded-[12px] px-4 py-3 space-y-1"
          style={{ background: 'var(--cf-gold-bg)', border: '1px solid var(--cf-gold-border)' }}>
          <p className="text-sm font-semibold" style={{ color: 'var(--cf-ink)' }}>
            Corrigiendo el préstamo de {correccion.prestamo?.cliente?.nombre}
          </p>
          <p className="text-[12px] leading-snug" style={{ color: 'var(--cf-ink-2)' }}>
            Cambia lo que esté mal y guarda. Este reemplaza al anterior y la plata no se cuenta dos veces
            {correccion.cobrado > 0 ? `: los ${formatMoney(correccion.cobrado)} que ya te pagó siguen contados.` : '.'}
          </p>
        </div>
      )}

      {!correccion && (
        <PreguntaReemplazo borrado={borradoReciente} reemplaza={reemplaza}
          nombre={clientes.find(c => c.id === clienteId)?.nombre || 'este cliente'}
          onResponder={(v) => { setReemplaza(v); setError('') }} />
      )}

      {error && (
        <div className="mt-6 rounded-[12px] px-4 py-3 text-sm"
          style={{ background: 'var(--cf-red-pill-bg)', color: 'var(--cf-red-dark)', border: '1px solid color-mix(in srgb, var(--cf-red-dark) 30%, transparent)' }}
        >
          {error}
        </div>
      )}

      {/* El primer préstamo del negocio: el video antes de prestar (Adenda 6, D). */}
      {/* Si se saltó el paso del cliente, el video va en la primera pantalla que se ve. */}
      {(paso === 0 || (paso === 1 && seSaltoElCliente)) && <AvisoPrimeraVez nombre="prestamo" style={{ marginBottom: 16 }} />}

      {/* PASO 1 — Cliente */}
      {paso === 0 && (() => {
        const buscando = buscadorCliente.trim().length > 0
        // Recientes: los 6 últimos creados por fecha de creación.
        const recientes = [...clientes]
          .sort((a, b) => (new Date(b.createdAt || 0).getTime() || 0) - (new Date(a.createdAt || 0).getTime() || 0))
          .slice(0, 6)
        const clientesLibres = clientes.filter((c) => (c.prestamosActivos ?? c.prestamos?.length ?? 0) === 0)
        const listaRapida = filtroCliente === 'libres'
          ? clientesLibres.slice(0, 12)
          : filtroCliente === 'todos'
            ? clientes.slice(0, 20)
            : recientes

        const inicialesDe = (nombre) => {
          const partes = (nombre || '').trim().split(/\s+/).filter(Boolean)
          if (partes.length >= 2) return `${partes[0][0]}${partes[1][0]}`.toUpperCase()
          return (partes[0] || '?').slice(0, 2).toUpperCase()
        }

        const renderClienteRow = (c, mostrarCheck = true) => {
          const activos = c.prestamosActivos ?? c.prestamos?.length ?? 0
          const seleccionado = c.id === clienteId
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setClienteId(c.id)
                setClienteNombre(c.nombre)
                setBuscadorCliente('')
              }}
              className="w-full text-left flex items-center gap-3 px-3.5 py-3 rounded-[14px] border transition-all active:scale-[0.99]"
              style={{
                background: seleccionado
                  ? 'color-mix(in srgb, var(--cf-gold) 12%, var(--cf-card))'
                  : 'var(--cf-card)',
                borderColor: seleccionado
                  ? 'var(--cf-gold)'
                  : 'var(--cf-border)',
              }}
            >
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
                style={{
                  background: seleccionado ? '#141519' : 'color-mix(in srgb, var(--cf-gold) 15%, var(--cf-fill))',
                  color: seleccionado ? '#F5C518' : 'var(--cf-gold-dark)',
                }}
              >
                {inicialesDe(c.nombre)}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-[14px] leading-snug" style={{ color: 'var(--cf-ink)', overflowWrap: 'anywhere' }}>
                  {c.nombre}
                </p>
                <p className="text-[12px] mt-0.5 leading-snug" style={{ color: 'var(--cf-ink-3)', overflowWrap: 'anywhere' }}>
                  {documentoParaMostrar(c.cedula) ?? 'Sin cédula'}
                  {c.rutaNombre ? ` · ${c.rutaNombre}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {c.tieneClavo ? (
                  <EtiquetaClavo style={{ flex: 'none' }} />
                ) : activos > 0 ? (
                  <span
                    className="text-[11px] font-bold px-2 py-0.5 rounded-[8px] whitespace-nowrap"
                    style={{
                      background: 'var(--cf-gold-tint)',
                      color: 'var(--cf-gold-text)',
                      border: '1px solid var(--cf-gold-border)',
                    }}
                  >
                    {activos === 1 ? '1 activo' : `${activos} activos`}
                  </span>
                ) : (
                  <span
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-[8px] whitespace-nowrap"
                    style={{
                      background: 'var(--cf-green-pill-bg)',
                      color: 'var(--cf-green-dark)',
                      border: '1px solid var(--cf-green-pill-border)',
                    }}
                  >
                    Libre
                  </span>
                )}
                {mostrarCheck && seleccionado && (
                  <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" style={{ color: 'var(--cf-gold)' }}>
                    <path fillRule="evenodd" d="M16.704 5.29a1 1 0 010 1.415l-7.997 8a1 1 0 01-1.414 0L3.296 10.71a1 1 0 011.415-1.415l3.29 3.29 7.288-7.295a1 1 0 011.415 0z" clipRule="evenodd" />
                  </svg>
                )}
              </div>
            </button>
          )
        }

        return (
          <section className="mt-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[22px] font-bold leading-tight" style={{ color: 'var(--cf-ink)' }}>
                  {clienteSeleccionado ? '¿Continuamos con este cliente?' : 'Elige el cliente'}
                </h2>
                <p className="text-sm mt-1" style={{ color: 'var(--cf-ink-3)' }}>
                  {clienteSeleccionado
                    ? 'Si necesitas cambiarlo, usa el buscador.'
                    : 'Busca por nombre, cédula o teléfono, o elige uno rápido.'}
                </p>
              </div>
              {!clienteSeleccionado && (
                <Link
                  href="/clientes/nuevo"
                  className="h-9 px-3 rounded-[10px] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-transform active:scale-[0.98]"
                  style={{
                    background: '#141519',
                    color: '#F5C518',
                    border: '1px solid rgba(245,197,24,0.35)',
                  }}
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                  Nuevo
                </Link>
              )}
            </div>

            {/* Cliente en perdidos (#17): se dice antes de llenar nada. Al
                cobrador se lo dice la tarjeta del permiso, de abajo. */}
            {perdidosDelElegido && !esCobrador && (
              <div role="alert" className="mt-4 rounded-[14px] px-4 py-3 flex items-start gap-2.5"
                style={{ background: 'var(--cf-red-pill-bg)', border: '1px solid color-mix(in srgb, var(--cf-red-dark) 30%, transparent)' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--cf-red-dark)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 mt-0.5" aria-hidden="true">
                  <path d="M12 9v4M12 17h.01" /><path d="M10.3 3.8L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.8a2 2 0 00-3.4 0z" />
                </svg>
                <span className="text-sm" style={{ color: 'var(--cf-red-dark)' }}>
                  <strong>Cliente con clavo:</strong> {perdidosDelElegido.cantidad === 1 ? 'tiene un préstamo' : `tiene ${perdidosDelElegido.cantidad} préstamos`} marcado{perdidosDelElegido.cantidad === 1 ? '' : 's'} como clavo y debe {formatMoney(perdidosDelElegido.saldo)}.{' '}
                  {esOwner ? 'Prestarle es alto riesgo: al guardar te pediremos confirmarlo.' : 'No puedes prestarle: pídeselo al dueño.'}
                </span>
              </div>
            )}

            {/* Cliente que ya debe y cobrador sin el permiso (lib/dinero/permiso-prestamo.js). */}
            {permisoPrestar?.necesita && (() => {
              const aprobado = permisoPrestar.estado === 'aprobado'
              const rechazado = permisoPrestar.estado === 'rechazado'
              const esperando = permisoPrestar.estado === 'pendiente'
              const clavo = permisoPrestar.motivo === 'clavo'
              const tono = aprobado
                ? { fondo: 'var(--cf-green-pill-bg)', borde: 'var(--cf-green-pill-border)', texto: 'var(--cf-green-dark)' }
                : rechazado || clavo
                  ? { fondo: 'var(--cf-red-pill-bg)', borde: 'var(--cf-red-pill-border)', texto: 'var(--cf-red-dark)' }
                  : { fondo: 'var(--cf-fill)', borde: 'var(--cf-border-strong)', texto: 'var(--cf-ink)' }
              const tiene = clavo
                ? `tiene ${permisoPrestar.cantidad === 1 ? 'un préstamo marcado' : `${permisoPrestar.cantidad} préstamos marcados`} como clavo`
                : permisoPrestar.cantidad === 1 ? 'ya tiene un préstamo activo' : `ya tiene ${permisoPrestar.cantidad} préstamos activos`
              const paraQue = clavo ? 'Para prestarle' : 'Para hacerle otro'
              return (
                <div role="status" data-permiso-prestar={permisoPrestar.estado ?? 'sin-pedir'}
                  className="mt-4 rounded-[12px] px-4 py-3 flex flex-col gap-2.5"
                  style={{ background: tono.fondo, border: `1px solid ${tono.borde}` }}>
                  <div className="flex items-start gap-2.5">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={tono.texto} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 mt-0.5" aria-hidden="true">
                      {aprobado
                        ? <path d="M20 6L9 17l-5-5" />
                        : <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 018 0v4" /></>}
                    </svg>
                    <span className="text-sm" style={{ color: tono.texto }}>
                      {aprobado
                        ? <><strong>Tienes permiso.</strong> El administrador autorizó prestarle a este cliente{clavo ? ', aunque tiene un clavo' : ''}. Sirve para un préstamo, hoy.</>
                        : <>
                            <strong>{clavo ? 'Cliente con clavo: ' : 'Este cliente '}{tiene}</strong> y debe {formatMoney(permisoPrestar.saldo)}.{' '}
                            {rechazado ? 'El administrador no autorizó prestarle.'
                              : esperando ? 'Le pedimos permiso al administrador. Cuando lo apruebe, esto se enciende solo.'
                              : permisoPrestar.sinSenal ? `${paraQue} necesitas el permiso del administrador, y sin señal no se puede pedir.`
                              : `${paraQue} necesitas el permiso del administrador.`}
                          </>}
                    </span>
                  </div>
                  {!aprobado && !esperando && !permisoPrestar.sinSenal && (
                    <button type="button" onClick={pedirPermiso} disabled={pidiendoPermiso}
                      className="self-start h-9 px-4 rounded-[10px] text-sm font-bold"
                      style={{ background: 'var(--cf-ink)', color: 'var(--cf-surface)', opacity: pidiendoPermiso ? 0.6 : 1 }}>
                      {pidiendoPermiso ? 'Pidiendo…' : rechazado ? 'Pedir otra vez' : 'Pedir permiso'}
                    </button>
                  )}
                </div>
              )
            })()}

            {/* Cliente ya seleccionado: card grande en lugar de fila pequena */}
            {clienteSeleccionado && !buscando && (
              <div
                className="mt-5 rounded-[18px] p-4 flex items-center gap-3"
                style={{
                  background: 'color-mix(in srgb, var(--cf-gold) 8%, var(--cf-card))',
                  border: '1.5px solid var(--cf-gold)',
                }}
              >
                <div
                  className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 text-sm font-bold"
                  style={{
                    background: '#141519',
                    color: '#F5C518',
                  }}
                >
                  {inicialesDe(clienteSeleccionado.nombre)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-base break-words" style={{ color: 'var(--cf-ink)' }}>
                    {clienteSeleccionado.nombre}
                  </p>
                  <p className="text-xs break-words" style={{ color: 'var(--cf-ink-3)' }}>
                    {documentoParaMostrar(clienteSeleccionado.cedula) ?? 'Sin cédula'}
                    {clienteSeleccionado.rutaNombre ? ` · ${clienteSeleccionado.rutaNombre}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => { setClienteId(''); setClienteNombre('') }}
                  className="text-xs font-semibold px-2.5 py-1.5 rounded-[8px] transition-colors shrink-0"
                  style={{ color: 'var(--cf-ink-2)', background: 'var(--cf-fill)', border: '1px solid var(--cf-border)' }}
                >
                  Cambiar
                </button>
              </div>
            )}

            {/* ¿LE PRESTO? Cómo le ha ido con este cliente en el negocio —en
                cualquier ruta— y en otros de la plataforma. Lo pidió el dueño
                para que un cobrador no le preste a quien paga mal. */}
            {clienteSeleccionado && !buscando && (
              <ReporteCliente clienteId={clienteSeleccionado.id} contexto="prestamo" esOwner={esOwner} style={{ marginTop: 12 }} />
            )}

            {clienteSeleccionado?.montoMaximoPrestamo > 0 && (
              <div
                className="mt-3 rounded-[12px] px-3.5 py-2.5 flex items-center gap-2.5"
                style={{ background: 'var(--cf-gold-tint)', border: '1px solid var(--cf-gold-border)' }}
              >
                <svg className="w-4 h-4 shrink-0" style={{ color: 'var(--cf-gold-text)' }} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                </svg>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide" style={{ color: 'var(--cf-gold-text)' }}>Tope máximo de préstamo</p>
                  <p className="text-sm font-bold font-mono-display" style={{ color: 'var(--cf-ink)' }}>
                    {formatMoney(clienteSeleccionado.montoMaximoPrestamo)}
                  </p>
                </div>
              </div>
            )}

            {/* Buscador */}
            <div className="mt-5">
              <div className="relative">
                <svg
                  className="absolute top-1/2 -translate-y-1/2 z-10 w-4 h-4 pointer-events-none"
                  style={{ left: 14, color: 'var(--cf-ink-3)' }}
                  fill="none" stroke="currentColor" viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="search"
                  value={buscadorCliente}
                  onChange={(e) => setBuscadorCliente(e.target.value)}
                  placeholder="Buscar por nombre, cédula o teléfono"
                  className="w-full h-12 rounded-[12px] border text-sm focus:outline-none transition-colors"
                  style={{
                    paddingLeft: 40,
                    paddingRight: 40,
                    background: 'var(--cf-card)',
                    borderColor: buscadorCliente ? 'var(--cf-gold)' : 'var(--cf-border-strong)',
                    color: 'var(--cf-ink)',
                  }}
                />
                {buscadorCliente && (
                  <button
                    type="button"
                    onClick={() => setBuscadorCliente('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center"
                    style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink-3)' }}
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
            </div>

            {/* RESULTADOS: solo si esta buscando */}
            {buscando && (
              <div className="mt-3 space-y-2">
                {clientesFiltrados.length === 0 && estadoClientes !== 'listo' ? (
                  <div className="text-center py-8">
                    <p className="text-sm mb-4" style={{ color: 'var(--cf-ink-2)' }}>
                      {estadoClientes === 'cargando' ? 'Cargando tus clientes…' : 'No se pudo traer la lista de clientes para buscar.'}
                    </p>
                    {estadoClientes === 'fallo' && (
                      <button type="button" onClick={() => setReintentoClientes((n) => n + 1)}
                        className="h-11 px-5 rounded-[12px] text-sm font-semibold"
                        style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)', color: 'var(--cf-ink)' }}>
                        Reintentar
                      </button>
                    )}
                  </div>
                ) : clientesFiltrados.length === 0 ? (
                  <div className="text-center py-8 rounded-[16px] px-4" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
                    <p className="text-sm mb-4" style={{ color: 'var(--cf-ink-3)' }}>
                      Nadie con «{buscadorCliente.trim()}» en tu cartera.
                    </p>
                    <Link href={`/clientes/nuevo?nombre=${encodeURIComponent(buscadorCliente.trim())}`}
                      className="inline-flex h-11 px-5 rounded-[12px] items-center justify-center text-sm font-bold transition-all active:scale-[0.98]"
                      style={{ background: 'var(--cf-gold)', color: '#111' }}>
                      Crear a «{buscadorCliente.trim()}»
                    </Link>
                  </div>
                ) : (
                  <>
                    <p className="text-xs font-semibold px-0.5" style={{ color: 'var(--cf-ink-3)' }}>
                      {clientesFiltrados.length === 1 ? '1 coincidencia' : `${clientesFiltrados.length} coincidencias`}
                    </p>
                    {clientesFiltrados.slice(0, 12).map((c) => renderClienteRow(c))}
                  </>
                )}
              </div>
            )}

            {/* LISTA RÁPIDA CON FILTROS: cuando NO está buscando ni ha elegido cliente */}
            {!buscando && !clienteSeleccionado && clientes.length > 0 && (
              <div className="mt-4">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 mb-3">
                  {[
                    { id: 'recientes', label: 'Recientes' },
                    { id: 'libres', label: `Sin préstamo (${clientesLibres.length})` },
                    { id: 'todos', label: `Todos (${clientes.length})` },
                  ].map((chip) => {
                    const activo = filtroCliente === chip.id
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setFiltroCliente(chip.id)}
                        className="h-8 px-3 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                        style={{
                          background: activo ? '#141519' : 'var(--cf-card)',
                          color: activo ? '#F5C518' : 'var(--cf-ink-2)',
                          border: activo ? '1px solid rgba(245,197,24,0.35)' : '1px solid var(--cf-border)',
                        }}
                      >
                        {chip.label}
                      </button>
                    )
                  })}
                </div>
                {listaRapida.length > 0 ? (
                  <div className="space-y-2">
                    {listaRapida.map((c) => renderClienteRow(c, false))}
                    {filtroCliente === 'todos' && clientes.length > 20 && (
                      <p className="text-xs text-center pt-1" style={{ color: 'var(--cf-ink-3)' }}>
                        Mostrando 20 de {clientes.length}. Usa el buscador arriba para encontrar a cualquiera.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-6 rounded-[14px]" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
                    <p className="text-xs" style={{ color: 'var(--cf-ink-3)' }}>
                      Todos tus clientes tienen al menos un préstamo activo.
                    </p>
                  </div>
                )}
              </div>
            )}

            {!buscando && !clienteSeleccionado && clientes.length === 0 && estadoClientes === 'cargando' && (
              <p className="text-sm text-center py-8 mt-3" style={{ color: 'var(--cf-ink-3)' }}>Cargando tus clientes…</p>
            )}
            {!buscando && !clienteSeleccionado && clientes.length === 0 && estadoClientes === 'fallo' && (
              <div className="text-center py-8 mt-3">
                <p className="text-sm mb-4" style={{ color: 'var(--cf-ink-2)' }}>
                  No se pudo traer la lista de clientes. Revisa la señal y vuelve a intentar.
                </p>
                <button type="button" onClick={() => setReintentoClientes((n) => n + 1)}
                  className="h-11 px-5 rounded-[12px] text-sm font-semibold"
                  style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)', color: 'var(--cf-ink)' }}>
                  Reintentar
                </button>
              </div>
            )}
            {!buscando && !clienteSeleccionado && clientes.length === 0 && estadoClientes === 'listo' && (
              <div className="text-center py-8 mt-3">
                <p className="text-sm mb-4" style={{ color: 'var(--cf-ink-3)' }}>
                  Todavía no tienes clientes. Un préstamo siempre va a nombre de alguien.
                </p>
                <div className="flex flex-col gap-2 max-w-[260px] mx-auto">
                  <Link href="/clientes/nuevo"
                    className="w-full h-11 rounded-[12px] flex items-center justify-center text-sm font-bold transition-all active:scale-[0.98]"
                    style={{ background: 'var(--cf-gold)', color: '#111' }}>
                    Crear mi primer cliente
                  </Link>
                  <Link href="/migrador"
                    className="w-full h-11 rounded-[12px] flex items-center justify-center text-sm font-medium border transition-all active:scale-[0.98]"
                    style={{ borderColor: 'var(--cf-border)', color: 'var(--cf-ink-2)' }}>
                    Pasar mi cuaderno completo
                  </Link>
                </div>
              </div>
            )}
          </section>
        )
      })()}

      {/* PASO 2 — Wizard guiado con sub-pasos */}
      {/* T16-00: en PC este bloque va DEBAJO del de cliente, no en otra pantalla. */}
      {/* En PC este bloque va pegado al de cliente, en la misma hoja: sin una
          raya se lee como un solo texto que no acaba. En el teléfono no hace
          falta, porque es la pantalla siguiente. */}
      {verCondiciones && (
        <section className={`mt-8 space-y-6 ${verCondiciones && paso === 0 ? 'xl:mt-8 xl:pt-8 xl:border-t xl:border-[var(--cf-border)]' : ''}`}>
          {/* Barra de progreso del sub-paso */}
          <div>
            <div className="flex items-center justify-between mb-2">
              {/* ⚠ EL NOMBRE, SOLO CUANDO NO SE VE YA. Servía de recordatorio de
                  para quién es el préstamo cuando el cliente estaba en la
                  pantalla ANTERIOR. En PC está tres dedos más arriba y
                  resaltado, y sin cliente elegido salía un «Cliente» suelto en
                  mitad del formulario que no era ni título ni dato. */}
              <p className="text-sm font-semibold" style={{ color: 'var(--cf-ink)' }}>
                {unaPantalla && paso === 0 ? '' : (clienteNombre || 'Cliente')}
              </p>
              {ultimoPrestamo && (
                <button
                  type="button"
                  onClick={() => repetirCondicionesUltimo()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
                  style={{ background: 'color-mix(in srgb, var(--cf-gold) 12%, transparent)', color: 'var(--cf-gold)' }}
                >
                  Repetir anterior
                </button>
              )}
            </div>
          </div>

          {/* SUB-PASO 0: Origen (Nuevo vs Antiguo) + Tipo + Monto */}
          {(
            <div className="space-y-6">
              {/* Selector claro desde arriba: Préstamo nuevo vs Préstamo antiguo (en curso) */}
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-[14px]"
                style={{ background: 'var(--cf-fill)', border: '1px solid var(--cf-border)' }}
                role="tablist"
                aria-label="Origen del préstamo"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!esEnCurso}
                  disabled={!!correccion}
                  onClick={() => setEsEnCurso(false)}
                  className="h-11 rounded-[11px] text-[13px] font-bold transition-all flex items-center justify-center gap-1.5 disabled:opacity-60"
                  style={{
                    background: !esEnCurso ? '#141519' : 'transparent',
                    color: !esEnCurso ? '#FFFFFF' : 'var(--cf-ink-2)',
                    boxShadow: !esEnCurso ? '0 2px 8px rgba(0,0,0,0.18)' : 'none',
                  }}
                >
                  Préstamo nuevo
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={esEnCurso}
                  disabled={!!correccion}
                  onClick={() => setEsEnCurso(true)}
                  className="h-11 rounded-[11px] text-[13px] font-bold transition-all flex items-center justify-center gap-1.5 disabled:opacity-60"
                  style={{
                    background: esEnCurso ? '#141519' : 'transparent',
                    color: esEnCurso ? '#F5C518' : 'var(--cf-ink-2)',
                    boxShadow: esEnCurso ? '0 2px 8px rgba(0,0,0,0.18)' : 'none',
                  }}
                >
                  Préstamo antiguo
                </button>
              </div>

              {/* Bloque dedicado cuando se migra un préstamo que ya venía en curso */}
              {esEnCurso && (
                <div
                  className="rounded-[16px] overflow-hidden"
                  style={{
                    background: 'var(--cf-card)',
                    border: '1.5px solid color-mix(in srgb, var(--cf-gold) 45%, var(--cf-border))',
                  }}
                >
                  {/* Cabecera Obsidian limpia + píldora de video en su propia fila */}
                  <div className="px-4 py-3.5" style={{ background: '#141519', borderBottom: '1px solid rgba(245,197,24,0.2)' }}>
                    <span
                      className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-[6px] mb-1.5"
                      style={{ background: 'rgba(245,197,24,0.16)', color: '#F5C518' }}
                    >
                      Préstamo antiguo · En curso
                    </span>
                    <p className="text-[15px] font-bold leading-snug" style={{ color: '#FFFFFF' }}>
                      Pasa un préstamo que ya venía corriendo
                    </p>
                    <p className="text-[12px] mt-1 leading-relaxed" style={{ color: 'rgba(255,255,255,0.72)' }}>
                      Si lo llevabas en cartón, cuaderno, Excel u otra app, pon la fecha real en que lo entregaste y cuánto te ha abonado hasta hoy.
                    </p>
                    <div className="mt-2.5 flex items-center">
                      <EnlaceProfe
                        id="prestamos-ya-venia"
                        junto="Ya había pagado algo antes"
                        pregunta="¿Cómo se pasa?"
                        style={{
                          background: 'rgba(245,197,24,0.14)',
                          borderColor: 'rgba(245,197,24,0.38)',
                          color: '#F5C518',
                        }}
                      />
                    </div>
                  </div>

                  {/* Paso 1 y 2 dentro de la misma tarjeta */}
                  <div className="p-4 space-y-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1.5">
                        <span
                          className="w-5 h-5 rounded-full text-[11px] font-bold inline-flex items-center justify-center shrink-0"
                          style={{ background: '#141519', color: '#F5C518' }}
                        >
                          1
                        </span>
                        <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink)' }}>Fecha de inicio</label>
                      </div>
                      <Input type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} max={hoyISO()} />
                      <p className="mt-1 text-[12px]" style={{ color: 'var(--cf-ink-3)' }}>
                        Pon el día real en que le entregaste el dinero.
                      </p>
                      {fechaInicio === hoyISO() && (
                        <p className="mt-1.5 text-[12.5px] font-semibold" style={{ color: 'var(--cf-red-dark)' }}>
                          Elegiste «Préstamo antiguo», pero la fecha es hoy. Pon la fecha real en que le prestaste.
                        </p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-2 mb-1.5">
                        <span
                          className="w-5 h-5 rounded-full text-[11px] font-bold inline-flex items-center justify-center shrink-0"
                          style={{ background: '#141519', color: '#F5C518' }}
                        >
                          2
                        </span>
                        <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink)' }}>Monto ya abonado</label>
                      </div>
                      <MoneyInput value={yaAbonado} readOnly={!!correccion} onChange={(e) => { if (!correccion) setYaAbonado(e.target.value) }} placeholder="0" />
                      {correccion && (
                        <p className="mt-1 text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>Lo que ya te pagó en el préstamo que estás corrigiendo.</p>
                      )}
                      <PreguntaAbonoRaro abono={yaAbonado} montoPrestado={monto} totalAPagar={calculo?.totalAPagar}
                        confirmado={abonoConfirmado} onCorregir={setYaAbonado} onConfirmar={setAbonoConfirmado} />

                      {esAbierto && Number(yaAbonado) > 0 && (() => {
                        const cap = Math.max(0, Number(monto) || 0)
                        const ab = Math.min(Number(yaAbonado) || 0, cap)
                        const t = (Number(tasa) || 0) / 100
                        const mes = Math.round(cap * t)
                        const mesNuevo = Math.round((cap - ab) * t)
                        const conCorte = interesMesCompleto && frecuencia === 'mensual' && diaCobroMes !== '' && fechaInicio
                        const conDosDias = interesMesCompleto && frecuencia === 'quincenal' && modoDiaCobro === 'mes' && diaCobroMes !== '' && diaCobroMes2 !== ''
                        const deInteres = Math.min(Number(abonoDeInteres) || 0, ab)
                        const deCapital = Math.max(0, ab - deInteres)
                        const pagosDelAbono = tipoAbonoPrevio === 'separado' && deCapital > 0 && fechaAbonoCapital
                          ? [{ tipo: 'capital', montoPagado: deCapital, fechaPago: `${fechaAbonoCapital}T05:00:00.000Z` }]
                          : []
                        const comoSeGuarda = {
                          modoInteres: 'solo_interes', sinPlazo: true, interesPorMes: pctAlMesActivo,
                          montoPrestado: cap, tasaInteres: Number(tasa) || 0,
                          frecuencia, fechaInicio,
                          diaCobroMes: conCorte || conDosDias ? Math.min(Number(diaCobroMes), conDosDias ? Number(diaCobroMes2) : 99) : null,
                          diaCobroMes2: conDosDias ? Math.max(Number(diaCobroMes), Number(diaCobroMes2)) : null,
                          primerCobro: conCorte
                            ? primerCorteMesCompleto(new Date(`${fechaInicio}T05:00:00.000Z`), Number(diaCobroMes))
                            : (interesMesCompleto && frecuencia === 'quincenal' && primerCobroElegidoAb ? `${primerCobroElegidoAb}T05:00:00.000Z` : null),
                          pagos: pagosDelAbono, cuotasAmortizacion: [],
                        }
                        const cerrados = fechaInicio ? devengosPendientes({ ...comoSeGuarda, devengos: [] }) : []
                        const corrido = Math.round(cerrados.reduce((acc, d) => acc + (Number(d.interes) || 0), 0))
                        const enCursoAbono = fechaInicio ? periodoEnCursoAbierto({ ...comoSeGuarda, devengos: cerrados }) : null
                        const delQueCorre = Math.round(enCursoAbono?.interesPeriodo ?? 0)
                        const aCapital = Math.max(0, ab - corrido)
                        const consecuencia = {
                          completo: aCapital <= 0
                            ? `Se toma como el interés que ya corrió (${formatMoney(corrido)} hasta hoy). Te sigue debiendo ${formatMoney(cap)}.`
                            : corrido > 0
                              ? `Hasta hoy corrieron ${formatMoney(corrido)} de interés; los otros ${formatMoney(aCapital)} van a capital y te queda debiendo ${formatMoney(cap - aCapital)}.`
                              : `Todavía no ha cerrado ningún mes de interés, así que todo va a capital: te queda debiendo ${formatMoney(cap - aCapital)}.`,
                          capital: `Bajó lo que te debe a ${formatMoney(cap - ab)}. El mes pasa de ${formatMoney(mes)} a ${formatMoney(mesNuevo)}.`,
                          intereses: ab > corrido + delQueCorre
                            ? `Su calendario cuenta ${formatMoney(corrido + delQueCorre)} de interés hasta hoy; los otros ${formatMoney(ab - corrido - delQueCorre)} se guardan como interés que ya cobró. Te sigue debiendo ${formatMoney(cap)}.`
                            : ab > corrido
                              ? `Paga lo que corrió (${formatMoney(corrido)}) y deja pagado por adelantado el período que va corriendo (${formatMoney(delQueCorre)}). Te sigue debiendo ${formatMoney(cap)}.`
                              : `Solo te pagó la ganancia. Te sigue debiendo ${formatMoney(cap)} y el mes sigue en ${formatMoney(mes)}.`,
                          separado: !(deInteres > 0)
                            ? 'Pon cuánto fue de interés. Si todo fue a capital, elige «Capital».'
                            : !fechaAbonoCapital && deCapital > 0
                            ? 'Pon la fecha en que le abonó el capital.'
                            : deInteres > corrido + delQueCorre
                              ? `${formatMoney(deInteres)} de interés (su calendario cuenta ${formatMoney(corrido + delQueCorre)}; lo demás queda como interés que ya cobró) y ${formatMoney(deCapital)} a capital. Te queda debiendo ${formatMoney(cap - deCapital)}.`
                              : `${formatMoney(deInteres)} de interés y ${formatMoney(deCapital)} a capital. Te queda debiendo ${formatMoney(cap - deCapital)}.`,
                        }[tipoAbonoPrevio]
                        const avisoRojo = tipoAbonoPrevio === 'separado' && (!(deInteres > 0) || (!fechaAbonoCapital && deCapital > 0))
                        return (
                          <div className="mt-3">
                            <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>¿A qué se abonó?</label>
                            <div className="mt-1.5">
                              <GrupoSegmentado
                                opciones={[
                                  { id: 'completo', nombre: 'Cuotas' },
                                  { id: 'capital', nombre: 'Capital' },
                                  { id: 'intereses', nombre: 'Interés' },
                                  { id: 'separado', nombre: 'Ambos' },
                                ]}
                                valor={tipoAbonoPrevio}
                                onElegir={setTipoAbonoPrevio}
                              />
                            </div>
                            {tipoAbonoPrevio === 'separado' && (
                              <div className="mt-2.5 grid grid-cols-2 gap-3">
                                <div>
                                  <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>De eso, de interés</label>
                                  <div className="mt-1.5"><MoneyInput value={abonoDeInteres} onChange={(e) => setAbonoDeInteres(e.target.value)} placeholder="0" /></div>
                                </div>
                                <div>
                                  <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>¿Qué día abonó el capital?</label>
                                  <div className="mt-1.5">
                                    <FechaConAviso value={fechaAbonoCapital} min={fechaInicio || undefined} max={hoyISO()}
                                      onChange={setFechaAbonoCapital} aviso="Toca y elige el día" falta={faltaFechaDelCapital} />
                                  </div>
                                </div>
                              </div>
                            )}
                            <p className="text-xs mt-1.5" style={{ color: avisoRojo ? 'var(--cf-red-dark)' : 'var(--cf-ink-3)' }}>{consecuencia}</p>
                          </div>
                        )
                      })()}
                    </div>
                  </div>

                  {/* Pie de tranquilidad + saldo en vivo */}
                  <div className="px-4 py-3 flex items-center justify-between gap-3 flex-wrap" style={{ background: 'var(--cf-fill)', borderTop: '1px solid var(--cf-border)' }}>
                    <span className="text-[12px] font-medium flex items-center gap-1.5" style={{ color: 'var(--cf-ink-2)' }}>
                      <svg className="w-4 h-4 shrink-0" style={{ color: 'var(--cf-green-dark)' }} fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      No descuenta tu caja de hoy ni altera tu cierre.
                    </span>
                    {calculo && !esAbierto && (
                      <span className="text-[12px] font-bold font-mono-display" style={{ color: 'var(--cf-ink)' }}>
                        Saldo hoy: {formatMoney(Math.max(0, calculo.totalAPagar - (Number(yaAbonado) || 0)))}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div>
                <h2 className="text-xl font-bold" style={{ color: 'var(--cf-ink)' }}>
                  {modo === 'mercancia' ? '¿Cuánto vale el artículo?' : (esEnCurso ? '¿Cuánto le prestaste al inicio?' : '¿Cuánto le prestas?')}
                </h2>
                <p className="text-sm mt-1" style={{ color: 'var(--cf-ink-3)' }}>
                  {modo === 'mercancia'
                    ? 'El valor real de la mercancía.'
                    : (esEnCurso ? 'El monto original que entregaste cuando empezó el préstamo.' : 'El dinero que le entregas al cliente.')}
                </p>
              </div>

              {/* ── PRÉSTAMO O MERCANCÍA ──
                  Se quedaron del lenguaje viejo mientras todo lo de alrededor
                  cambiaba: píldoras de 22px y 44 de alto al lado de la
                  frecuencia, que es rectangular de 12px y 48. Parecían de otra
                  pantalla, y el reporte fue exacto: «no rediseñaste esos
                  botones».

                  Y en escritorio casi no se veían. El inactivo iba sobre
                  `--cf-surface`, que en claro es blanco: en cuanto puse la hoja
                  blanca detrás, «Mercancía» se quedó sin nada que lo separara
                  del fondo. Eso lo rompí yo al meter el papel.

                  ⚠ `rounded-[12px]` A MANO, no `rounded-xl`: el tema redefine
                  `--radius-xl` a 22px, así que `rounded-xl` NO son los 12 de
                  Tailwind. Ninguno de los radios del tema (11/14/18/22) está en
                  el canon, que manda 8/10/12/16/20.

                  Mismo patrón que la frecuencia a propósito: son dos preguntas
                  de la misma clase —elegir una de varias— y con dos lenguajes
                  distintos se leen como si fueran cosas distintas. */}
              <div className="grid grid-cols-2 gap-2">
                {[['prestamo', 'Préstamo'], ['mercancia', 'Mercancía']].map(([clave, etiqueta]) => {
                  const activo = modo === clave
                  return (
                    <button key={clave} type="button" onClick={() => handleModoChange(clave)}
                      className="h-12 rounded-[12px] border text-sm font-semibold transition-all"
                      style={activo
                        ? { background: 'var(--cf-ink)', borderColor: 'var(--cf-ink)', color: 'var(--cf-card)' }
                        : { background: 'var(--cf-card)', borderColor: 'var(--cf-border)', color: 'var(--cf-ink-2)' }}
                    >{etiqueta}</button>
                  )
                })}
              </div>

              {modo === 'mercancia' && (
                <div>
                  <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
                    Nombre del producto <span style={{ opacity: 0.6 }}>(opcional)</span>
                  </label>
                  <div className="mt-1.5">
                    <Input type="text" value={nombreProducto} onChange={(e) => setNombreProducto(e.target.value)} placeholder="Ej: Gorra, Reloj Casio..." maxLength={100} />
                  </div>
                </div>
              )}

              <div>
                <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
                  {modo === 'mercancia' ? 'Valor del artículo' : 'Monto del préstamo'}
                </label>
                {/* ── EL MONTO, A TAMAÑO DE PROTAGONISTA (T16-00) ──
                    Es la cifra alrededor de la que gira la pantalla entera y
                    salía con el mismo tamaño que la cédula. La lámina lo pone a
                    34px sobre papel blanco, y mete los atajos DENTRO del propio
                    campo en vez de dejarlos sueltos debajo.

                    En pantalla estrecha los atajos van fuera: dentro de un
                    campo de 340px no caben cinco pastillas sin estrujar la
                    cifra, que es justo lo que se está mirando. */}
                <div className="mt-2" style={{ '--cf-hueco-sufijo': '268px' }}>
                  <MoneyInput
                    value={monto}
                    onChange={(e) => setMonto(e.target.value)}
                    placeholder="0"
                    tamano="grande"
                    sufijo={pantallaAncha ? atajosDeMonto : null}
                  />
                </div>
                {!pantallaAncha && (
                  <div className="flex gap-1.5 flex-wrap mt-2">{atajosDeMonto}</div>
                )}
                {clienteSeleccionado?.montoMaximoPrestamo > 0 && Number(monto) > clienteSeleccionado.montoMaximoPrestamo && (
                  <p className="text-xs mt-2 font-semibold" style={{ color: 'var(--cf-red-dark)' }}>
                    Supera el tope de {formatMoney(clienteSeleccionado.montoMaximoPrestamo)}
                  </p>
                )}
                {/* ── LO QUE QUEDA EN CAJA DESPUÉS (T16-00) ──
                    Es la pregunta que el prestamista se hace justo aquí: si
                    presta esto, ¿con qué se queda? Antes había que salir a
                    Capital, mirarlo y volver.

                    En rojo si el préstamo lo deja en negativo — prestar más de
                    lo que hay es una decisión válida (se repone), pero tiene
                    que verse ANTES de darle a crear, no después en la caja. */}
                {saldoCaja != null && Number(monto) > 0 && (() => {
                  const queda = Math.round(saldoCaja - Number(monto))
                  return (
                    <p className="text-[11.5px] mt-2" style={{ color: queda < 0 ? 'var(--cf-red-dark)' : 'var(--cf-ink-3)' }}>
                      {queda < 0
                        ? `Te quedarías en ${formatMoney(queda)}: es más de lo que hay en caja.`
                        : `Te quedan ${formatMoney(queda)} disponibles en caja después de este préstamo.`}
                    </p>
                  )
                })()}
              </div>

              {modo === 'mercancia' && (
                <>
                  <div>
                    <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>Número de cuotas</label>
                    <Input type="number" inputMode="numeric" value={numCuotas} onChange={(e) => setNumCuotas(e.target.value)} placeholder="10" suffix="cuotas" />
                  </div>
                  <div>
                    <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>Precio de venta</label>
                    <div className="mt-1.5"><MoneyInput value={precioVenta} onChange={(e) => setPrecioVenta(e.target.value)} placeholder="Ej: 120.000" /></div>
                    <p className="text-[10px] mt-1" style={{ color: 'var(--cf-ink-3)' }}>Tu ganancia = precio de venta - valor del artículo.</p>
                    {Number(precioVenta) > 0 && Number(numCuotas) > 0 && Number(monto) > 0 && (
                      <div className="mt-2 rounded-xl border px-3 py-2 flex items-center justify-between gap-3"
                        style={{ background: 'color-mix(in srgb, var(--cf-green-dark) 8%, transparent)', borderColor: 'color-mix(in srgb, var(--cf-green-dark) 30%, transparent)' }}>
                        <div>
                          <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--cf-ink-3)' }}>Cuota</p>
                          <p className="text-sm font-bold font-mono-display" style={{ color: 'var(--cf-ink)' }}>{formatMoney(Math.round(Number(precioVenta) / Number(numCuotas)))}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--cf-ink-3)' }}>Ganancia</p>
                          <p className="text-sm font-bold font-mono-display" style={{ color: 'var(--cf-green-dark)' }}>
                            {formatMoney(Number(precioVenta) - Number(monto))}
                            {Number(monto) > 0 ? ` (${Math.round(((Number(precioVenta) - Number(monto)) / Number(monto)) * 100)}%)` : ''}
                          </p>
                        </div>
                      </div>
                    )}
                    {Number(precioVenta) > 0 && Number(precioVenta) <= Number(monto) && (
                      <p className="text-[10px] mt-1.5 font-semibold" style={{ color: 'var(--cf-red-dark)' }}>El precio de venta debe ser mayor al valor del artículo.</p>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* SUB-PASO 1: Frecuencia de cobro */}
          {(
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold" style={{ color: 'var(--cf-ink)' }}>¿Cada cuánto cobra?</h2>
                <p className="text-sm mt-1" style={{ color: 'var(--cf-ink-3)' }}>Elige la frecuencia con que el cliente paga las cuotas.</p>
              </div>

              {/* ── LAS CUATRO, EN UNA FILA (T16-00) ──
                  Eran cuatro tarjetas de 672px de ancho para tres palabras, con
                  su bolita de radio y una frase explicando qué es «semanal».
                  Apiladas sumaban 340px de alto ellas solas.

                  La lámina las pone como pastillas en una fila y la elegida en
                  NEGRO —no en dorado—: el oro está reservado a la acción de
                  seguir, y aquí lo que hace falta es que se vea cuál está
                  puesta de un vistazo. La descripción baja a un renglón debajo,
                  y solo la de la elegida: las otras tres no hacen falta hasta
                  que se tocan.

                  Por debajo de `sm` van dos y dos, que a 393px es lo que cabe
                  sin que «Quincenal» se parta. */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {FRECUENCIAS.map(f => {
                  const activo = frecuencia === f.key
                  return (
                    <button key={f.key} type="button" onClick={() => handleFrecuenciaChange(f.key)}
                      className="h-12 rounded-[12px] text-sm font-semibold transition-all"
                      style={activo
                        ? { background: 'var(--cf-ink)', border: '1px solid var(--cf-ink)', color: 'var(--cf-card)' }
                        : { background: 'var(--cf-card)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink-2)' }}>
                      {f.label}
                    </button>
                  )
                })}
              </div>
              <p className="text-[12px] -mt-3" style={{ color: 'var(--cf-ink-3)' }}>
                {{
                  diario: 'Cobra todos los días hábiles.',
                  semanal: 'Cobra una vez por semana.',
                  quincenal: 'Cobra dos veces al mes (cada 15 días).',
                  mensual: 'Cobra una vez al mes.',
                }[frecuencia]}
              </p>

              {/* Dia ancla para semanal */}
              {frecuencia === 'semanal' && (
                <div>
                  <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>¿Qué día cobras?</label>
                  <p className="text-[10px] mt-0.5 mb-1.5" style={{ color: 'var(--cf-ink-3)' }}>Fija el día de la semana. «Auto» usa el día de inicio.</p>
                  {/* El día se queda en oro y no en tinta: es una elección DE
                      DENTRO de «semanal», no de las de arriba. Si todo se marca
                      igual de fuerte, deja de leerse qué depende de qué. */}
                  <div className="grid grid-cols-7 gap-1">
                    <button type="button" onClick={() => setDiaCobroSemana('')}
                      className="h-10 rounded-[10px] border text-[10px] font-semibold transition-all"
                      style={estiloOpcionMenor(diaCobroSemana === '')}>Auto</button>
                    {DIAS_SEMANA.slice(0, 6).map(d => (
                      <button key={d.v} type="button" onClick={() => setDiaCobroSemana(d.v)}
                        className="h-10 rounded-[10px] border text-[10px] font-semibold transition-all"
                        style={estiloOpcionMenor(diaCobroSemana === d.v)}>{d.l}</button>
                    ))}
                  </div>
                </div>
              )}

              {/* Dia ancla para quincenal */}
              {frecuencia === 'quincenal' && (
                <div>
                  <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>¿Qué día cobras?</label>
                  <div className="flex gap-1 p-1 rounded-[12px] mb-2 mt-1.5" style={{ background: 'var(--cf-fill)', border: '1px solid var(--cf-border)' }}>
                    <button type="button" onClick={() => { setModoDiaCobro('semana'); setDiaCobroMes(''); setDiaCobroMes2('') }}
                      className="flex-1 py-1.5 text-[10px] font-semibold rounded-[8px] transition-all"
                      style={modoDiaCobro === 'semana' ? { background: 'var(--cf-card)', color: 'var(--cf-gold)', boxShadow: '0 1px 4px rgba(0,0,0,0.12)' } : { color: 'var(--cf-ink-3)' }}>Día de la semana</button>
                    <button type="button" onClick={() => { setModoDiaCobro('mes'); setDiaCobroSemana('') }}
                      className="flex-1 py-1.5 text-[10px] font-semibold rounded-[8px] transition-all"
                      style={modoDiaCobro === 'mes' ? { background: 'var(--cf-card)', color: 'var(--cf-gold)', boxShadow: '0 1px 4px rgba(0,0,0,0.12)' } : { color: 'var(--cf-ink-3)' }}>Días del mes</button>
                  </div>
                  {modoDiaCobro === 'semana' ? (
                    /* ⚠ EL MISMO SELECTOR, SEGUNDA VÍA. «Qué día cobras» sale
                       por dos caminos —desde semanal y desde quincenal— y la
                       primera vez arreglé solo el de arriba. Es el fallo que ya
                       me costó dos días con el comprobante: si algo se ve por
                       varios sitios, hay que buscarlos TODOS.

                       Y el comentario va SIN LLAVES: dentro de una rama de
                       ternario solo cabe una expresión, y `{…}` + `<div>` son
                       dos hijos sueltos. Eso tumbó la pantalla entera. */
                    <>
                    <div className="grid grid-cols-7 gap-1">
                      <button type="button" onClick={() => setDiaCobroSemana('')}
                        className="h-10 rounded-[10px] border text-[10px] font-semibold transition-all"
                        style={estiloOpcionMenor(diaCobroSemana === '')}>Auto</button>
                      {DIAS_SEMANA.slice(0, 6).map(d => (
                        <button key={d.v} type="button" onClick={() => setDiaCobroSemana(d.v)}
                          className="h-10 rounded-[10px] border text-[10px] font-semibold transition-all"
                          style={estiloOpcionMenor(diaCobroSemana === d.v)}>{d.l}</button>
                      ))}
                    </div>
                    {cobroSemanaPorMedio && (
                      <div className="mt-2 rounded-[10px] border p-2.5"
                        style={{ borderColor: 'var(--cf-border-soft)', background: 'var(--cf-fill)' }}>
                        <p className="text-[11px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
                          ¿Cuál es el primer {cobroSemanaPorMedio.nombre}?
                        </p>
                        <div className="grid grid-cols-3 gap-1 mt-1.5">
                          {cobroSemanaPorMedio.opciones.map((o) => (
                            <button key={o.iso} type="button" onClick={() => setPrimerCobroSemana(o.iso)}
                              className="h-10 rounded-[10px] border text-[11px] font-semibold transition-all"
                              style={estiloOpcionMenor(cobroSemanaPorMedio.elegido === o.iso)}>{o.corto}</button>
                          ))}
                        </div>
                        <p className="text-[11px] mt-2" style={{ color: 'var(--cf-ink-2)' }}>
                          Le cobras un {cobroSemanaPorMedio.nombre} sí y otro no: {cobroSemanaPorMedio.fechas.join(', ')}{cobroSemanaPorMedio.masDeSeis ? '…' : ''}
                        </p>
                      </div>
                    )}
                    </>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                      <Input type="number" inputMode="numeric" value={diaCobroMes}
                        onChange={(e) => { const v = e.target.value; if (v === '' || (Number(v) >= 1 && Number(v) <= 31)) setDiaCobroMes(v) }}
                        label="Cobra el día" placeholder="Ej: 15" min={1} max={31} />
                      <Input type="number" inputMode="numeric" value={diaCobroMes2}
                        onChange={(e) => { const v = e.target.value; if (v === '' || (Number(v) >= 1 && Number(v) <= 31)) setDiaCobroMes2(v) }}
                        label="Y el día" placeholder="Ej: 30" min={1} max={31} />
                      </div>
                      {/* ── LOS DOS PRIMEROS COBROS, ESCRITOS ─────────────────
                          «Escogía el día, el primer día, escogía el segundo día
                          y me mandaba para otro mes.» Pidió poder poner día Y
                          MES, y lo que necesitaba era VER en qué fechas iba a
                          cobrar: un «16» a secas no dice si cae este mes o el
                          que viene, y de eso depende si el préstamo nace en
                          mora. Poner el mes a mano sería una tercera fuente de
                          verdad para el calendario, que es de donde salió el
                          fallo que esto acompaña.

                          ⚠ SALE DE `fechaDePeriodo`, la misma que pone las
                          fechas en la tabla y la que contesta «próximo cobro».
                          Una cuenta propia aquí volvería a ser dos calendarios.

                          El mismo bloque que ya existe para mensual, que nació
                          de lo mismo: «un prestamista lo hacía a mano en cada
                          préstamo porque el sistema no se lo enseñaba». */}
                      {dosPrimerosCobros && (
                        <div className="mt-2 rounded-[10px] border p-2.5"
                          style={{ borderColor: 'var(--cf-border-soft)', background: 'var(--cf-fill)' }}>
                          <p className="text-[11px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
                            Le cobras el {dosPrimerosCobros[0]}
                            {dosPrimerosCobros[1] ? ` y el ${dosPrimerosCobros[1]}` : ''}
                          </p>
                          <p className="text-[10px] mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>
                            Cuenta desde el día que entregas. Si el mes no tiene ese día, se cobra el último.
                          </p>
                          {/* «Hoy es 13 […] su primer cuota queda para el 30»: el
                              primer corte puede estar a dos días. Lo elige él. */}
                          {cortesQuincenaMes && (
                            <>
                              <p className="text-[11px] font-semibold mt-2.5" style={{ color: 'var(--cf-ink-2)' }}>
                                ¿Cuál es el primer cobro?
                              </p>
                              <div className="grid grid-cols-2 gap-1 mt-1.5">
                                {cortesQuincenaMes.opciones.map((o, i) => (
                                  <button key={o.iso} type="button"
                                    onClick={() => setPrimerCobroQuincenaMes(i === 0 ? '' : o.iso)}
                                    className="h-11 rounded-[10px] border text-[12px] font-semibold transition-all leading-tight"
                                    style={estiloOpcionMenor(cortesQuincenaMes.elegido === o.iso)}>
                                    {o.corto}
                                    <span className="block text-[10px] font-medium opacity-70">{o.falta}</span>
                                  </button>
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      )}
                      {/* EL ABIERTO QUINCENAL CON DÍAS: solo con «Mes completo» y con
                          los dos días; si no, el servidor no lo acepta y se dice aquí. */}
                      {esAbierto && (diaCobroMes !== '' || diaCobroMes2 !== '') && (() => {
                        if (!interesMesCompleto) {
                          return (
                            <p className="text-[11px] mt-2" style={{ color: 'var(--cf-red-dark)' }}>
                              Un préstamo abierto por días cobra cada 15 días desde que prestas. Deja
                              los días vacíos, o elige «Mes completo» para cobrar siempre en estos días.
                            </p>
                          )
                        }
                        if (diaCobroMes === '' || diaCobroMes2 === '') {
                          return (
                            <p className="text-[11px] mt-2" style={{ color: 'var(--cf-red-dark)' }}>
                              Pon los dos días de cobro (por ejemplo el 5 y el 20).
                            </p>
                          )
                        }
                        const interes = Math.round((Number(monto) || 0) * ((Number(tasa) || 0) / 100))
                        return interes > 0 && dosPrimerosCobros?.[0] ? (
                          <p className="text-[11px] mt-2" style={{ color: 'var(--cf-ink-3)' }}>
                            La primera quincena se cobra completa el {dosPrimerosCobros[0]}:{' '}
                            <span className="font-mono-display font-semibold" style={{ color: 'var(--cf-ink-2)' }}>{formatMoney(interes)}</span>, aunque
                            sean menos de 15 días. Después, {formatMoney(interes)} en cada día de cobro.
                          </p>
                        ) : null
                      })()}
                    </>
                  )}
                </div>
              )}

              {/* Dia ancla para mensual — solo dia del mes (diaCobroSemana no aplica) */}
              {frecuencia === 'mensual' && (
                <div>
                  <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>¿Qué día del mes cobras?</label>
                  <p className="text-[10px] mt-0.5 mb-1.5" style={{ color: 'var(--cf-ink-3)' }}>Si el mes no tiene ese día, se cobra el último día disponible.</p>
                  <Input type="number" inputMode="numeric" value={diaCobroMes}
                    onChange={(e) => { const v = e.target.value; if (v === '' || (Number(v) >= 1 && Number(v) <= 31)) setDiaCobroMes(v) }}
                    placeholder="Auto (segun fecha de inicio)" min={1} max={31} />

                  {/* ── EL PRIMER COBRO, ESCRITO ────────────────────────────
                      Escribir «30» aquí no dice nada por sí solo, y de lo que
                      pasa detrás depende plata: el primer tramo casi nunca mide
                      un mes. Un prestamista lo hacía a mano en cada préstamo
                      porque el sistema no se lo enseñaba. Aquí queda la cuenta
                      hecha antes de confirmar: qué día se cobra, cuántos días
                      trae y cuánto es esa primera cuota. */}
                  {calculo?.prorrateoPrimerPeriodo && calculo.tablaAmortizacion?.[0] && (
                    <div className="mt-2 rounded-[10px] border p-2.5"
                      style={{ borderColor: 'var(--cf-border-soft)', background: 'var(--cf-fill)' }}>
                      <p className="text-[11px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
                        Primer cobro el {new Date(calculo.primerCobro).toLocaleDateString('es-CO', {
                          timeZone: 'UTC', day: 'numeric', month: 'long',
                        })}
                      </p>
                      <p className="text-[10px] mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>
                        Son {calculo.diasPrimerPeriodo} días desde que entregas, así que esa cuota
                        trae el interés de {calculo.diasPrimerPeriodo} días y no de un mes:{' '}
                        <span className="font-mono-display font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
                          {formatMoney(calculo.tablaAmortizacion[0].cuotaTotal)}
                        </span>. Las demas van completas.
                      </p>
                    </div>
                  )}

                  {/* EL ABIERTO CON DÍA DE COBRO. Con «Mes completo» se dice
                      cuándo cae el primer interés y cuánto es; con «Por días» el
                      servidor no lo acepta (el prorrateo del primer mes no está
                      hecho para el abierto), así que se avisa aquí y no al guardar. */}
                  {esAbierto && diaCobroMes !== '' && (() => {
                    if (!interesMesCompleto) {
                      return (
                        <p className="text-[11px] mt-2" style={{ color: 'var(--cf-red-dark)' }}>
                          Un préstamo abierto por días cobra cada mes desde el día en que prestas. Deja
                          este campo vacío, o elige «Mes completo» arriba para cobrar siempre este día.
                        </p>
                      )
                    }
                    if (!fechaInicio) return null
                    const primero = primerCorteMesCompleto(new Date(`${fechaInicio}T05:00:00.000Z`), Number(diaCobroMes))
                    const dias = Math.round((primero - new Date(`${fechaInicio}T05:00:00.000Z`)) / 86400000)
                    const interes = Math.round((Number(monto) || 0) * ((Number(tasa) || 0) / 100))
                    return (
                      <div className="mt-2 rounded-[10px] border p-2.5"
                        style={{ borderColor: 'var(--cf-border-soft)', background: 'var(--cf-fill)' }}>
                        <p className="text-[11px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
                          Primer interés el {primero.toLocaleDateString('es-CO', { timeZone: 'UTC', day: 'numeric', month: 'long' })}
                        </p>
                        <p className="text-[10px] mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>
                          {dias === 1 ? 'Es 1 día' : `Son ${dias} días`} después de prestar y se cobra el mes completo
                          {interes > 0 && <>: <span className="font-mono-display font-semibold" style={{ color: 'var(--cf-ink-2)' }}>{formatMoney(interes)}</span></>}.
                          Después, el {Number(diaCobroMes)} de cada mes.
                        </p>
                      </div>
                    )
                  })()}
                </div>
              )}
            </div>
          )}

          {/* SUB-PASO 2: Interes + Plazo */}
          {(
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold" style={{ color: 'var(--cf-ink)' }}>¿Cuánto de interés?</h2>
                <p className="text-sm mt-1" style={{ color: 'var(--cf-ink-3)' }}>Define la tasa y en cuánto tiempo paga.</p>
              </div>

              {/* ── EL INTERÉS Y EL PLAZO, UNO AL LADO DEL OTRO (T16-00) ──
                  Se leen juntos («20% a 8 semanas») y se decidían en dos filas
                  separadas, cada una de ancho completo. La lámina los pone en
                  dos columnas y con la cifra grande, porque son cifras que se
                  MIRAN, no campos que se rellenan.

                  Los atajos se quedan aunque la lámina no los dibuje: son un
                  mockup de una pantalla, no el inventario de lo que la pantalla
                  hace, y quitarlos sería perder función por parecerme a un
                  dibujo. */}
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
                      {/* En un abierto el % se cobra CADA período de la frecuencia (decisión
                          del dueño, 17 oct 2026): «Interés mensual» sobre un diario hacía
                          leer 20 % al mes donde se cobra 20 % al día. (DETALLES-PRESTAMOS #5.) */}
                      {pctAlMesActivo && !pesos.enPesos
                        ? 'Interés al mes'
                        : pesos.enPesos || esAbierto ? rotuloCuotaEnPesos(frecuencia, esAbierto) : (sufijoDeLaTasa ? `Interés ${sufijoDeLaTasa}` : 'Interés')}
                    </label>
                    {puedeEnPesos && <SelectorPorcentajePesos enPesos={pesos.enPesos} onElegir={pesos.elegir} />}
                  </div>
                  {pesos.enPesos ? (
                    <div className="mt-1.5">
                      <CampoCuotaEnPesos pesos={pesos} abierto={esAbierto} monto={monto} tasa={tasa} modo={modoInteres}
                        total={calculo?.totalAPagar} cuotas={calculo?.numPeriodos ?? plazoUnidades} tamano="grande" />
                    </div>
                  ) : (<>
                  <div className="mt-1.5 relative flex items-center h-[68px] rounded-[14px] px-4"
                    style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
                    <input
                      type="text" inputMode="decimal" value={pctAlMesActivo ? tasaMesTexto : tasa}
                      onChange={(e) => {
                        const v = soloDecimal(e.target.value)
                        if (!pctAlMesActivo) { setTasa(v); return }
                        setTasaMesTexto(v)
                        setTasa(v === '' ? '' : tasaTexto(Number(v) / 2))
                      }}
                      placeholder="20"
                      className="cf-campo-grande bg-transparent border-0 outline-none w-[92px] text-[30px] font-semibold tracking-[-.02em]"
                      style={{ color: 'var(--cf-ink)' }}
                    />
                    <span className="text-[18px] font-semibold -ml-1" style={{ color: 'var(--cf-ink-3)' }}>%</span>
                    {/* La lámina dice «tu valor de siempre». Lo único que sé de
                        verdad es la tasa del préstamo ANTERIOR de este cliente
                        —es lo que devuelve `ultimo-cliente`—, así que el texto
                        dice eso y no algo que no puedo comprobar. */}
                    {ultimoPrestamo?.tasaInteres != null
                      && String(ultimoPrestamo.tasaInteres) === String(tasa) && (
                      <span className="absolute right-4 text-[11.5px]" style={{ color: 'var(--cf-ink-3)' }}>
                        igual que el anterior
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1.5 mt-2 flex-wrap" data-chips-tasa="1">
                    {[5, 10, 15, 20, 25, 30].map(v => {
                      const activa = pctAlMesActivo ? tasaTexto(v / 2) === tasa : String(v) === tasa
                      return (
                        <button key={v} type="button" onClick={() => setTasa(pctAlMesActivo ? tasaTexto(v / 2) : String(v))}
                          className="min-h-[36px] px-3 rounded-[10px] text-[12px] font-bold transition-all active:scale-[0.97]"
                          style={activa
                            ? { background: '#141519', color: '#F5C518', border: '1px solid rgba(245,197,24,0.45)' }
                            : { background: 'var(--cf-card)', color: 'var(--cf-ink-2)', border: '1px solid var(--cf-border)' }
                          }
                        >{v}%</button>
                      )
                    })}
                  </div>
                  {esAbierto && frecuencia === 'quincenal' && (
                    <div className="mt-2.5">
                      <p className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>El porcentaje es</p>
                      <div className="mt-1.5">
                        <GrupoSegmentado
                          opciones={[
                            { id: 'quincena', nombre: 'Por quincena' },
                            { id: 'mes', nombre: 'Al mes' },
                          ]}
                          valor={pctAlMes ? 'mes' : 'quincena'}
                          onElegir={(v) => elegirPctAlMes(v === 'mes')}
                        />
                      </div>
                      {Number(tasa) > 0 && (
                        <p className="text-[11px] mt-1.5 leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
                          {pctAlMes
                            ? `${formatearTasa(tasaTexto(Number(tasa) * 2))} % al mes: se cobra la mitad, ${formatearTasa(tasa)} %, cada quincena.`
                            : `${formatearTasa(tasa)} % cada quincena: son ${formatearTasa(tasaTexto(Number(tasa) * 2))} % al mes.`}
                        </p>
                      )}
                    </div>
                  )}
                  </>)}
                </div>

                {/* ⚠ EN UN ABIERTO NO HAY CUOTAS QUE CONTAR. Pedirle un número
                    al prestamista y luego no usarlo es peor que no pedirlo: se
                    queda creyendo que su préstamo termina ahí. En su lugar se
                    dice en una línea qué va a pasar. */}
                {esAbierto ? (
                  <div className="rounded-[14px] p-3.5" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                      <p className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink)' }}>Sin fecha de vencimiento</p>
                      <EnlaceProfe id="prestamos-modos" junto="Sin fecha de vencimiento" pregunta="¿Cómo funciona?" />
                    </div>
                    <p className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--cf-ink-3)' }}>
                      {{ diario: 'Cada día', semanal: 'Cada semana', quincenal: 'Cada quincena', mensual: 'Cada mes' }[frecuencia] || 'Cada mes'} se le cobra el interés
                      {calculo?.cuotaDiaria ? ` de ${formatMoney(calculo.cuotaDiaria)}` : ''} y el capital queda quieto.
                      Cuando el cliente abone a capital, el interés del período siguiente baja solo.
                      El préstamo se cierra cuando el capital llegue a cero.
                    </p>
                  </div>
                ) : (
                <div>
                  <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>Cuántas cuotas</label>
                  <div className="mt-1.5 flex items-center h-[68px] rounded-[14px] pl-4 pr-2.5 gap-2"
                    style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
                    <input
                      type="text" inputMode="numeric" value={plazoUnidades}
                      onChange={(e) => setPlazoUnidades(e.target.value.replace(/\D/g, ''))}
                      className="cf-campo-grande bg-transparent border-0 outline-none w-[66px] text-[30px] font-semibold tracking-[-.02em]"
                      style={{ color: 'var(--cf-ink)' }}
                    />
                    {/* ⚠ «12 DÍAS» EN UN PRÉSTAMO SEMANAL (el dueño, 20 sep 2026, iPhone).
                        El dato está bien —debajo decía «por 12 semanas» y el DOM
                        dice «semanas»: comprobado en Chromium por su mismo camino—.
                        Es el fallo de WebKit de `bug_webkit_texto_encima_del_viejo`:
                        al cambiar el texto de un nodo no repinta y se queda el
                        rótulo anterior. El `key` obliga a React a tirar el nodo y
                        crear otro: si el nodo es nuevo, no hay nada viejo que
                        arrastrar. Sin `truncate`: recortaba y no hacía falta. */}
                    <span key={`unidad-${frecuencia}`} className="text-[14px] flex-1 min-w-0" style={{ color: 'var(--cf-ink-3)' }}>
                      {UNIDAD_PLAZO[frecuencia]}
                    </span>
                    {/* Sumar y restar de uno en uno: el plazo se afina, no se
                        teclea de cero. `type="button"` a propósito — dentro de un
                        formulario, un botón sin tipo envía. */}
                    {[['−', -1], ['+', 1]].map(([signo, paso]) => (
                      <button key={signo} type="button"
                        onClick={() => setPlazoUnidades(String(Math.max(1, (Number(plazoUnidades) || 0) + paso)))}
                        className="w-10 h-10 rounded-[10px] text-[17px] font-semibold shrink-0 transition-all"
                        style={{ background: 'var(--cf-fill)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink-2)' }}
                        aria-label={paso > 0 ? 'Una cuota más' : 'Una cuota menos'}
                      >{signo}</button>
                    ))}
                  </div>
                  <div className="flex gap-1.5 mt-2 flex-wrap" data-chips-plazo="1">
                    {(frecuencia === 'diario' ? [15, 20, 25, 30, 45, 60]
                      : frecuencia === 'semanal' ? [4, 6, 8, 10, 12, 16]
                      : frecuencia === 'quincenal' ? [2, 3, 4, 6, 8, 12]
                      : [1, 2, 3, 4, 6, 12]
                    ).map(v => {
                      const activa = String(v) === plazoUnidades
                      return (
                        <button key={v} type="button" onClick={() => setPlazoUnidades(String(v))}
                          className="min-h-[36px] px-3 rounded-[10px] text-[12px] font-bold transition-all active:scale-[0.97]"
                          style={activa
                            ? { background: '#141519', color: '#F5C518', border: '1px solid rgba(245,197,24,0.45)' }
                            : { background: 'var(--cf-card)', color: 'var(--cf-ink-2)', border: '1px solid var(--cf-border)' }
                          }
                        >{v}</button>
                      )
                    })}
                    {/* ── «NO SÉ» ES UNA RESPUESTA, Y AQUÍ ES LA CORRECTA ──────
                        Reportado por Rhoders el 19 ago 2026, en este mismo paso:
                        «a cuántas cuotas debería salir uno que sea indefinido,
                        porque no sé cuándo me va a pagar» · «no sé cuántas
                        cuotas ponerle».

                        El préstamo abierto YA existe y esta pantalla ya sabe
                        enseñarlo —la rama de arriba— pero se enciende con el
                        modo, que se elige en el paso SIGUIENTE, y con un
                        interruptor que está en el resumen. Así que en el momento
                        de la pregunta la única salida era inventarse un número.
                        Le tocó preguntar por WhatsApp.

                        Deja el Globo puesto, que es el único modo que admite no
                        tener plazo; si después elige otro, la pregunta vuelve. */}
                    <button type="button"
                      onClick={() => { setModoInteres('solo_interes'); setSinPlazo(true); setInteresAdelantado(false) }}
                      className="min-h-[36px] px-3 rounded-[10px] text-[12px] font-semibold transition-all active:scale-[0.97]"
                      style={{ background: 'var(--cf-card)', color: 'var(--cf-ink-2)', border: '1px dashed var(--cf-border-strong)' }}
                    >No sé</button>
                  </div>
                  <p className="text-[11px] mt-1.5" style={{ color: 'var(--cf-ink-3)' }}>
                    Si no sabes cuándo te paga, toca <span style={{ fontWeight: 600 }}>No sé</span>: el
                    préstamo queda sin fecha de vencimiento y solo cobra el interés de cada {PERIODO_ABIERTO[frecuencia] ?? 'mes'}.
                  </p>
                  <EnlaceProfe id="prestamos-modos" junto="No sé" pregunta="¿Cómo funciona?" style={{ marginTop: 8 }} />
                </div>
                )}
              </div>

              {Number(monto) > 0 && Number(tasa) > 0 && (
                <p className="text-[12px] -mt-2" style={{ color: 'var(--cf-ink-3)' }}>
                  {pctAlMesActivo && `${formatearTasa(tasaTexto(Number(tasa) * 2))} % al mes · `}Al {formatearTasa(tasa)}% sobre {formatMoney(Number(monto))} = {formatMoney(Math.round(Number(monto) * Number(tasa) / 100))} de interés {esAbierto ? `cada ${PERIODO_ABIERTO[frecuencia] ?? 'mes'}` : 'por mes'}
                  {esAbierto
                    ? `${frecuencia !== 'mensual' ? ` · unos ${formatMoney(Math.round(Number(monto) * Number(tasa) / 100 * (POR_MES[frecuencia] ?? 1)))} al mes` : ''} · sin fecha de vencimiento`
                    : (frecuencia !== 'diario' && plazoUnidades ? ` · ${plazo} días en total` : '')}
                </p>
              )}

              {/* ⚠ EL AVISO QUE NO SALÍA. El de la tasa alta mira el interés TOTAL, y
                  en un abierto el total es 0 (no tiene fin). Un abierto diario al 20 %
                  cobra el 20 % CADA DÍA, y nada lo decía. (DETALLES-PRESTAMOS #5.) */}
              {esAbierto && frecuencia === 'diario' && Number(monto) > 0 && Number(tasa) > 0 && (
                <p role="alert" className="text-[12px] font-semibold -mt-1 rounded-[12px] px-3 py-2"
                  style={{ color: 'var(--cf-red-dark)', background: 'var(--cf-red-pill-bg)' }}>
                  Ojo: cobra el {formatearTasa(tasa)}% CADA DÍA. En 30 días son {formatMoney(Math.round(Number(monto) * Number(tasa) / 100 * 30))} de interés.
                  Si pactaste el interés al mes, cobra mensual.
                </p>
              )}

              {/* Preview del préstamo: en Modo Sencillo muestra cuota, total y ganancia en vivo */}
              {!esAbierto && Number(monto) > 0 && Number(tasa) > 0 && Number(plazoUnidades) > 0 && (
                esSencillo && calculo ? (
                  <div
                    data-resumen-prestamo-lite="1"
                    className="rounded-[16px] p-4 flex flex-col gap-2"
                    style={{ background: '#141519', color: '#FFFFFF', border: '1px solid rgba(245,197,24,0.34)' }}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-extrabold uppercase tracking-[.07em]" style={{ color: 'rgba(255,255,255,0.60)' }}>
                        Así queda el préstamo
                      </span>
                      {Number(calculo.totalInteres) > 0 && (
                        <span className="cf-num text-[12px] font-bold" style={{ color: '#2FBE6A' }}>
                          Ganancia {formatMoney(Math.round(calculo.totalInteres))}
                        </span>
                      )}
                    </div>
                    <p className="cf-num text-[22px] font-bold leading-tight" style={{ color: '#FFFFFF', fontFamily: 'var(--font-space-grotesk), system-ui' }}>
                      {calculo.numPeriodos || plazoUnidades} cuotas de{' '}
                      <span style={{ color: '#F5C518' }}>{formatMoney(Math.round(calculo.cuotaDiaria || 0))}</span>
                    </p>
                    <div className="flex items-center justify-between gap-2 flex-wrap text-[12.5px]" style={{ color: 'rgba(255,255,255,0.72)' }}>
                      <span>
                        Total a cobrar: <strong className="cf-num" style={{ color: '#FFFFFF' }}>{formatMoney(Math.round(calculo.totalAPagar || 0))}</strong>
                      </span>
                      <span>{etiquetaModo(modoInteres)}</span>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl px-3 py-2.5" style={{ background: 'color-mix(in srgb, var(--cf-gold) 6%, transparent)', border: '1px solid color-mix(in srgb, var(--cf-gold) 15%, transparent)' }}>
                    <p className="text-[14px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
                      {formatMoney(Number(monto))} al {formatearTasa(tasa)}% por {plazoUnidades} {frecuencia === 'diario' ? 'días' : frecuencia === 'semanal' ? 'semanas' : frecuencia === 'quincenal' ? 'quincenas' : 'meses'}
                    </p>
                    <p className="text-[13px] mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>
                      {/* El modo está DEBAJO, en esta misma pantalla: decía «en el siguiente paso». */}
                      La cuota exacta depende de cómo cobres el interés, aquí abajo.
                    </p>
                  </div>
                )
              )}
            </div>
          )}

          {/* SUB-PASO 3: Tipo de interes — en Modo Sencillo se muestra solo si el usuario abre «Más opciones» o ya eligió otro modo */}
          {modo === 'prestamo' && (!esSencillo || masOpcionesAbiertas || modoInteres !== 'fijo') && (
            <div className="space-y-6">
              {/* ⚠ EL MODO, PLEGADO (4 dic 2026). Las cinco tarjetas de modos con
                  su explicación eran la mitad de esta pantalla, y la mayoría
                  presta en Clásico. Se dice cuál va y «Cambiar» las abre. Lo que
                  depende del modo (abierto, cuota manual, saldo) sigue abajo,
                  a la vista, pase lo que pase con esta fila. */}
              {!verModos ? (
                <div className="flex items-center gap-3 rounded-[12px] px-4 py-3.5"
                  style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px]" style={{ color: 'var(--cf-ink-3)' }}>Cómo cobra el interés</p>
                    <p className="text-[15px] font-bold" style={{ color: 'var(--cf-ink)' }}>
                      {etiquetaModo(modoInteres)}<span className="font-normal" style={{ color: 'var(--cf-ink-2)' }}> · {fraseDelModo(modoInteres)}</span>
                    </p>
                  </div>
                  <button type="button" onClick={() => setVerModos(true)}
                    className="text-[14px] font-semibold rounded-[10px] px-3.5 py-2 shrink-0"
                    style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink)' }}>
                    Cambiar
                  </button>
                </div>
              ) : (<>
              <div>
                {/* La decisión que más se equivoca: el enlace con la pregunta, a la
                    derecha del título de la sección (Adenda 6, B). */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <h2 className="text-xl font-bold" style={{ color: 'var(--cf-ink)' }}>¿Cómo cobra el interés?</h2>
                  <EnlaceProfe id="prestamos-modos" junto="¿Cómo cobra el interés?" pregunta="¿Cuál elijo?" />
                </div>
                <p className="text-sm mt-1" style={{ color: 'var(--cf-ink-3)' }}>La mayoría usa el Clásico. Si no estás seguro, déjalo así.</p>
              </div>

              <ModoInteresSelector
                sinRotulo
                modoInteres={modoInteres}
                onChange={(m) => {
                  setModoInteres(m)
                  setCapitalExtra([])
                  /* «Cuota fija personalizada» es OPCIONAL y su propio texto dice
                     «dejar vacío para calcular automático»: tiene que quedar
                     vacía. Antes se rellenaba con `calculo.cuotaDiaria`, que en
                     este punto todavía es la del modo que se está ABANDONANDO
                     —el estado no se ha aplicado—, así que al elegir «sobre
                     saldo» aparecía la cuota del clásico, y esa se guardaba tal
                     cual. Un prestamista lo reportó con el caso exacto: la
                     tarjeta ofrecía $225.700 y el campo traía $266.700. En
                     producción salieron así 12 préstamos de 6 negocios; el peor,
                     $15.000.000 con cuota de $4.950.000 en vez de $4.528.900.
                     `manual` sí necesita una cuota de partida: ahí el número no
                     es opcional, lo pone el prestamista a propósito. */
                  if (m !== 'manual') setCuotaManual('')
                  else if (calculo?.cuotaDiaria) setCuotaManual(String(calculo.cuotaDiaria))
                }}
                calculo={calculo}
                monto={monto}
                tasa={tasa}
                frecuencia={frecuencia}
                diasPlazo={plazo}
                preferido={modoPreferido}
                onGuardarPreferido={(m) => { guardarModoPreferido(m); setModoPreferido(m) }}
                interesPorMes={interesPorMesActivo}
              />
              </>)}

              {/* El interés que baja cada mes: «abona 100 mil de capital y la mitad de
                  los intereses». Justo debajo de su modo, como el préstamo abierto. */}
              {modoInteres === 'lineal' && frecuencia === 'quincenal' && modo !== 'mercancia' && (
                <EleccionInteresPorMes porMes={interesPorMes} onElegir={setInteresPorMes} tabla={calculo?.tablaAmortizacion} />
              )}

              {/* ══ EL PRÉSTAMO ABIERTO, JUSTO DEBAJO DE SU MODO ══════════════
                  ⚠ ESTE ES EL SITIO. Lo puse primero en el panel «Resumen del
                  préstamo · toca para editar», que también tiene un selector de
                  modo, y en la pantalla no aparecía por ningún lado: el modo se
                  elige AQUÍ, en las tarjetas grandes, y aquel panel es solo para
                  retocar después. Lo cazó la prueba del navegador, no leyendo.

                  Va debajo y no dentro de la tarjeta de Globo porque no es otro
                  modo: es una variante del mismo, y meterla como sexta tarjeta
                  obligaría a elegir entre «Globo» y «Globo abierto» a quien
                  todavía no sabe cuál quiere. */}
              {modoInteres === 'solo_interes' && (
                <div className="rounded-[14px] p-3.5" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink)' }}>Sin fecha de vencimiento</p>
                      <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
                        El cliente paga solo el interés cada cobro y el capital queda pendiente
                        hasta que él quiera abonarlo.
                      </p>
                    </div>
                    <Toggle checked={sinPlazo} onChange={(v) => { setSinPlazo(v); if (v) setInteresAdelantado(false) }} />
                  </div>
                  {esAbierto && (
                    <p className="text-[11px] mt-2.5 pt-2.5 leading-relaxed" style={{ color: 'var(--cf-ink-3)', borderTop: '1px solid var(--cf-hairline)' }}>
                      No se le pide plazo ni fecha final. Cuando abone a capital, el interés del
                      cobro siguiente baja solo. El préstamo se cierra cuando el capital llegue a cero.
                    </p>
                  )}
                  <AvisoGlobo calculo={calculo} modoInteres={modoInteres} sinPlazo={sinPlazo} frecuencia={frecuencia} />
                  {/* ══ ¿CÓMO COBRAS EL MES DE INTERÉS? ════════════════════════
                      «Yo cobro si el cliente vino y prestó aquí la plata hoy, y
                      mañana quiere devolver la plata, tiene que pagar los 60 mil
                      pesos» (Créditos pete, 10 nov 2026). Es una forma legítima
                      de prestar, así que va como PREGUNTA a la vista —«la opción
                      no puede quedar súper escondida», el dueño— y no como un
                      ajuste perdido. «Por días» es lo de siempre. */}
                  {esAbierto && (
                    <div className="mt-2.5 pt-2.5" style={{ borderTop: '1px solid var(--cf-hairline)' }}>
                      <p className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>¿Cómo cobras el mes de interés?</p>
                      <div className="mt-1.5">
                        <GrupoSegmentado
                          opciones={[
                            { id: 'dias', nombre: 'Por días' },
                            { id: 'completo', nombre: 'Mes completo' },
                          ]}
                          valor={interesMesCompleto ? 'completo' : 'dias'}
                          onElegir={(v) => elegirMesCompleto(v === 'completo')}
                        />
                      </div>
                      <p className="text-[11px] mt-1.5 leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
                        {interesMesCompleto
                          ? (frecuencia === 'mensual'
                              ? 'Si pones día de cobro, el primer interés se cobra ese día aunque falten pocos, y es el mes entero. Si te paga todo antes de cumplir el mes, paga el mes completo.'
                              : frecuencia === 'quincenal'
                                ? 'Si pones los dos días de cobro (por ejemplo el 5 y el 20), la primera quincena se cobra completa aunque falten pocos días. Si te paga todo antes de cumplir la quincena, paga la quincena completa.'
                                : 'Si te paga todo antes de cumplir el período, paga el período completo de interés.')
                          : 'Cada mes cuenta desde el día en que prestas. Si te paga todo antes, paga solo los días que corrieron.'}
                      </p>
                      {/* «Le presté el 2 y le cobro desde el 20» (Créditos pete): el primer
                          cobro lo pone él. Vacío, sale del calendario. */}
                      {interesMesCompleto && frecuencia === 'quincenal' && (
                        <div className="mt-2.5">
                          <p className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>Primer cobro (si no es el del calendario)</p>
                          <div className="mt-1.5">
                            <FechaConAviso value={primerCobroElegidoAb} min={fechaInicio || undefined}
                              onChange={setPrimerCobroElegidoAb} aviso="Opcional: toca y elige el día" />
                          </div>
                          {(() => {
                            if (!fechaInicio) return null
                            const ini = new Date(`${fechaInicio}T05:00:00.000Z`)
                            const args = {
                              fechaInicio: ini, freq: 'quincenal', diasPeriodo: 15,
                              ...(primerCobroElegidoAb && { primerCobro: new Date(`${primerCobroElegidoAb}T05:00:00.000Z`) }),
                              ...(modoDiaCobro === 'mes' && diaCobroMes !== '' && { diaCobroMes: Number(diaCobroMes) }),
                              ...(modoDiaCobro === 'mes' && diaCobroMes2 !== '' && { diaCobroMes2: Number(diaCobroMes2) }),
                            }
                            const f = (n) => fechaDePeriodo(n, args).toLocaleDateString('es-CO', { timeZone: 'UTC', day: 'numeric', month: 'long' })
                            return (
                              <p className="text-[11px] mt-1.5" style={{ color: 'var(--cf-ink-3)' }}>
                                Cobros: el {f(1)}, el {f(2)} y el {f(3)}…
                              </p>
                            )
                          })()}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {cuotaManualActiva && (
                <div>
                  <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>Cuota exacta</label>
                  <div className="mt-1.5">
                    <MoneyInput value={cuotaManual} onChange={(e) => setCuotaManual(e.target.value)} placeholder="Ej: 60.000" />
                  </div>
                  <p className="text-[10px] mt-1" style={{ color: 'var(--cf-ink-3)' }}>Tu defines la cuota. Total = cuota x número de cobros.</p>
                </div>
              )}

              {modoInteres === 'saldo' && (
                <div>
                  <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>Cuota fija personalizada (opcional)</label>
                  <div className="mt-1.5">
                    <MoneyInput value={cuotaManual} onChange={(e) => setCuotaManual(e.target.value)} placeholder="Dejar vacío para calcular automático" />
                  </div>
                  <p className="text-[10px] mt-1" style={{ color: 'var(--cf-ink-3)' }}>
                    {saldoCuotaPersonalizada
                      ? 'Cuota fija definida por ti. La última cuota ajusta para cerrar el saldo.'
                      : 'Si defines una cuota, se usa en vez de la calculada. El interés se descuenta del saldo cada período.'}
                  </p>

                  {/* La cuota no cubre ni el interes: el prestamo nunca se termina
                      de pagar. Se explica con los numeros exactos en vez de dejar
                      que el sistema arme una tabla imposible en silencio. */}
                  {avisoCuotaVisible && (
                    <div
                      className="mt-3 rounded-xl border p-3"
                      style={{
                        background: 'color-mix(in srgb, var(--cf-red-dark) 10%, transparent)',
                        borderColor: 'color-mix(in srgb, var(--cf-red-dark) 30%, transparent)',
                      }}
                    >
                      <p className="text-[12px] font-semibold" style={{ color: 'var(--cf-red-dark)' }}>
                        Con esa cuota la deuda nunca baja
                      </p>
                      <p className="text-[11px] mt-1" style={{ color: 'var(--cf-ink-2)' }}>
                        El primer período genera{' '}
                        <span className="font-mono-display font-semibold">{formatMoney(calculo.interesPrimerPeriodo)}</span>{' '}
                        de interés. Si la cuota es menor, solo alcanza para intereses y el capital se queda igual.
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setCuotaManual(String(calculo.cuotaSugerida))}
                          className="h-8 px-3 rounded-[10px] text-[11px] font-semibold"
                          style={{ background: 'var(--cf-gold)', color: 'var(--cf-ink)' }}
                        >
                          Usar {formatMoney(calculo.cuotaSugerida)}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCuotaManual('')}
                          className="h-8 px-3 rounded-[10px] text-[11px] font-semibold border"
                          style={{ borderColor: 'var(--cf-border)', color: 'var(--cf-ink-2)' }}
                        >
                          Calcular automático
                        </button>
                      </div>
                      <p className="text-[10px] mt-2" style={{ color: 'var(--cf-ink-3)' }}>
                        Mínimo para cubrir el interés: {formatMoney(calculo.cuotaMinima)}. Con{' '}
                        {formatMoney(calculo.cuotaSugerida)} termina de pagar en el plazo elegido.
                      </p>
                    </div>
                  )}

                </div>
              )}
            </div>
          )}

          {/* SUB-PASO 4: Opciones adicionales */}
          {(
            <div className="space-y-6">
              {/* ⚠ PLEGADAS (4 dic 2026): días sin cobro, seguro, cuotas extra, socio
                  y nota son opcionales y casi nadie los toca en el primer
                  préstamo. Se abren solas si alguna ya trae algo. La fecha de
                  inicio y el abono previo NO se pliegan: son las de quien pasa
                  su cuaderno, y van juntas (inducción del 18 nov). */}
              <button type="button" onClick={() => setVerMasOpciones(!masOpcionesAbiertas)} aria-expanded={masOpcionesAbiertas}
                className="w-full flex items-center gap-3 rounded-[12px] px-4 py-3.5 text-left"
                style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-bold" style={{ color: 'var(--cf-ink)' }}>Más opciones</span>
                  <span className="block text-[13px]" style={{ color: 'var(--cf-ink-3)' }}>
                    {opcionesPuestas.length > 0
                      ? opcionesPuestas.join(' · ')
                      : (esOwner && listaSocios.length > 0 ? 'Socio, seguro, nota, días sin cobro' : 'Seguro, nota, días sin cobro, cuotas extra')}
                  </span>
                </span>
                <svg aria-hidden className="w-5 h-5 shrink-0" fill="none" stroke="var(--cf-ink-3)" strokeWidth={2} viewBox="0 0 24 24"
                  style={{ transform: masOpcionesAbiertas ? 'rotate(180deg)' : 'none' }}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {masOpcionesAbiertas && (<>
              {clienteId && (
                <div>
                  <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>Días sin cobro</label>
                  <p className="text-[10px] mt-0.5 mb-2" style={{ color: 'var(--cf-ink-3)' }}>Días en que NO se cobra. Se guarda en la ficha del cliente.</p>
                  <DiasSinCobroSelector value={diasSinCobroCliente} onChange={(arr) => { setDiasSinCobroCliente(arr); setDiasSinCobroEditado(true) }} compact />
                </div>
              )}

              <label className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border cursor-pointer"
                style={{ background: 'var(--cf-fill)', borderColor: 'var(--cf-border)' }}>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold" style={{ color: 'var(--cf-ink)' }}>Cobrar seguro</p>
                  <p className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>{seguroSeDescuenta ? 'Se descuenta de lo que le entregas; no sube la deuda' : 'Va aparte: no sube la deuda ni se resta de lo que le entregas'}</p>
                </div>
                <input type="checkbox" checked={seguro} onChange={(e) => setSeguro(e.target.checked)} className="w-5 h-5 accent-[var(--cf-gold)]" />
              </label>
              {seguro && (
                <div>
                  <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>Monto del seguro</label>
                  <div className="mt-1.5"><MoneyInput value={montoSeguro} onChange={(e) => setMontoSeguro(e.target.value)} placeholder="0" /></div>
                  {seguroAparte > 0 && (
                    <p className="text-[11px] mt-1.5" style={{ color: 'var(--cf-ink-3)' }}>
                      {seguroDescontado > 0
                        ? `Le entregas ${formatMoney(entregaEnMano)} y el seguro se queda en tu caja. Debe el monto completo.`
                        : 'Va aparte: no se suma a lo que debe ni se resta de lo que le entregas.'}
                    </p>
                  )}
                </div>
              )}

              {modoInteres !== 'manual' && calculo?.numPeriodos > 1 && (
                <CuotasExtraEditor
                  extras={capitalExtra}
                  onChange={setCapitalExtra}
                  numPeriodos={calculo.numPeriodos}
                  frecuencia={frecuencia}
                  fechaInicio={fechaInicio}
                />
              )}

              {esOwner && listaSocios.length > 0 && (
                <SelectorSocioPrestamo
                  etiqueta="Socio responsable"
                  socios={listaSocios}
                  socioId={socioId}
                  onSocioIdChange={setSocioId}
                  socioPorcentaje={socioPorcentaje}
                  onSocioPorcentajeChange={setSocioPorcentaje}
                  interesEstimado={
                    calculo
                      ? Math.max(0, Math.round((calculo.totalAPagar || 0) - (Number(monto) || 0)))
                      : 0
                  }
                  fmt={(n) => formatMoney(n)}
                />
              )}

              {/* ══ LA NOTA DEL CRÉDITO (15 nov 2026) ══
                  «Se hacen negocios a veces y a uno se le olvida»: lo que se
                  pactó y no cabe en los números. Sale al cobrar, en el préstamo
                  y en el aviso de vencido. */}
              <div>
                <label htmlFor="nota-prestamo" className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>Nota (opcional)</label>
                <textarea id="nota-prestamo" value={nota} onChange={(e) => setNota(e.target.value.slice(0, NOTA_MAX))}
                  rows={2} maxLength={NOTA_MAX}
                  placeholder="Ej: paga los 20. Diciembre no paga, está fuera del país."
                  className="mt-1.5 w-full rounded-xl px-3 py-2.5 text-base resize-none focus:outline-none"
                  style={{ background: 'var(--cf-fill)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink)' }} />
                <p className="mt-1 text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>
                  Te sale al cobrarle y cuando se le vence.
                </p>
              </div>
              </>)}

              {/* En préstamo nuevo, la fecha de inicio queda aquí por defecto en hoy;
                  en préstamo antiguo ya se configuró arriba junto con el abono previo. */}
              {!esEnCurso && (
                <div>
                  <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>Fecha de inicio</label>
                  <Input type="date" value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} max={hoyISO()} />
                  <p className="mt-1.5 text-[12px]" style={{ color: 'var(--cf-ink-3)' }}>
                    ¿Este préstamo ya tenía pagos de antes?{' '}
                    <button
                      type="button"
                      disabled={!!correccion}
                      onClick={() => { setEsEnCurso(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
                      className="font-bold underline"
                      style={{ color: 'var(--cf-gold-text)' }}
                    >
                      Cambiar a Préstamo antiguo
                    </button>
                  </p>
                </div>
              )}

              {/* Resumen completo antes de confirmar — editable */}
              {calculo && (() => {
                const DIAS_FULL_SINGULAR = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
                const diasPorPeriodo = DIAS_POR_PERIODO[frecuencia] || 1
                const periodos = calculo.numPeriodos || Math.max(1, Math.round(Number(plazo) / diasPorPeriodo))
                let cobrosTotales = periodos
                if (frecuencia === 'diario' && diasSinCobroCliente.length > 0) {
                  const cobrosPorSemana = 7 - diasSinCobroCliente.length
                  const diasReales = periodos * diasPorPeriodo
                  cobrosTotales = Math.max(1, Math.round((cobrosPorSemana * diasReales) / 7))
                }
                /* ⚠ EL SEGURO NO SE SUMA AL TOTAL: se descuenta de lo que se entrega
                   (decisión del dueño, 17 oct 2026). Aquí se sumaba, el servidor no
                   lo cobraba y la caja decía que ya había entrado
                   (DETALLES-PRESTAMOS #51). */
                const totalConSeguro = calculo.totalAPagar
                const ganancia = calculo.totalAPagar - Number(monto || 0)
                const pctGanancia = Number(monto) > 0 ? Math.round((ganancia / Number(monto)) * 100) : 0
                const labelFreq = { diario: 'diaria', semanal: 'semanal', quincenal: 'quincenal', mensual: 'mensual' }[frecuencia]
                const unidadPlazoL = { diario: 'días', semanal: 'semanas', quincenal: 'quincenas', mensual: 'meses' }[frecuencia]
                const modoLabel = etiquetaModo(modoInteres)
                const pencil = <svg className="w-3 h-3 shrink-0" style={{ color: 'var(--cf-ink-3)' }} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487z" /></svg>

                return (
                  /* SIN BORDE NI DEGRADADO VERDES: «eso ya no se usa en la
                     aplicación». Tarjeta plana, las dos cifras que importan en
                     grande, y cada renglón con su pastilla de editar. */
                  <div ref={refResumen} className="rounded-[20px] overflow-hidden" style={{ border: '1px solid var(--cf-border)', background: 'var(--cf-card)' }}>
                    <div className="px-4 pt-4 flex items-baseline justify-between gap-3">
                      <p className="text-[15px] font-semibold" style={{ color: 'var(--cf-ink-3)' }}>Resumen del préstamo</p>
                      <span className="text-[12px]" style={{ color: 'var(--cf-ink-3)' }}>Toca un renglón para cambiarlo</span>
                    </div>
                    <div className="px-4 pb-3 pt-4">
                      {/* Cuota + Total — calculados, no editables */}
                      <div className="grid grid-cols-2 gap-4 pb-4 mb-1" style={{ borderBottom: '1px solid var(--cf-border)' }}>
                        <CifraResumen rotulo={`Cuota ${labelFreq}`} valor={formatMoney(calculo.cuotaDiaria)} tam={26} />
                        <CifraResumen rotulo="Total a pagar" valor={formatMoney(totalConSeguro)} tam={26} />
                      </div>
                      {vistaDelAbono() && <div className="pb-3"><ResumenDelAbono vista={vistaDelAbono()} /></div>}

                      {/* Editables */}
                      <div className="space-y-0 text-sm">
                        <EditableRow label="Monto prestado" value={<span className="font-mono-display">{formatMoney(Number(monto || 0))}</span>} pencil={pencil}
                          editor={<MoneyInput value={monto} onChange={e => setMonto(e.target.value)} autoFocus />} />

                        {modo === 'prestamo' && (
                          <EditableRow label="Interés" value={`${formatearTasa(tasa || 0)}% ${sufijoDeLaTasa ?? ''}`.trim()} pencil={pencil}
                            editor={
                              <div className="flex items-center gap-1.5">
                                <input type="text" inputMode="decimal" value={tasa} onChange={e => { pesos.apagar(); setTasa(soloDecimal(e.target.value)) }}
                                  className="w-20 h-8 rounded-lg border px-2 text-sm text-right"
                                  style={{ background: 'var(--cf-fill)', borderColor: 'var(--cf-border)', color: 'var(--cf-ink)' }} autoFocus />
                                <span className="text-xs" style={{ color: 'var(--cf-ink-3)' }}>% {sufijoDeLaTasa ?? ''}</span>
                              </div>
                            } />
                        )}

                        <EditableRow label="Frecuencia" value={{ diario: 'Diario', semanal: 'Semanal', quincenal: 'Quincenal', mensual: 'Mensual' }[frecuencia]} pencil={pencil}
                          editor={
                            <select value={frecuencia} onChange={e => { setFrecuencia(e.target.value); const nd = { diario: '30', semanal: '8', quincenal: '4', mensual: '2' }[e.target.value]; if (nd) setPlazoUnidades(nd) }}
                              className="h-8 rounded-lg border px-2 text-sm"
                              style={{ background: 'var(--cf-fill)', borderColor: 'var(--cf-border)', color: 'var(--cf-ink)' }} autoFocus>
                              <option value="diario">Diario</option><option value="semanal">Semanal</option><option value="quincenal">Quincenal</option><option value="mensual">Mensual</option>
                            </select>
                          } />

                        {/* ⚠ CON EL INTERRUPTOR PUESTO, «Plazo: 6 meses» ES LO
                            CONTRARIO DE LO QUE SE ELIGIÓ, y está tres renglones
                            encima del propio interruptor. Reportado en captura:
                            «es bastante confuso». */}
                        <EditableRow label="Plazo" value={esAbierto ? 'sin plazo' : (calculo?.numPeriodos > Number(plazoUnidades) ? `${calculo.numPeriodos} ${unidadPlazoL}` : `${plazoUnidades} ${unidadPlazoL}`)} pencil={pencil}
                          editor={
                            <div className="flex items-center gap-1.5">
                              <input type="number" inputMode="numeric" value={plazoUnidades} onChange={e => setPlazoUnidades(e.target.value)}
                                className="w-20 h-8 rounded-lg border px-2 text-sm text-right"
                                style={{ background: 'var(--cf-fill)', borderColor: 'var(--cf-border)', color: 'var(--cf-ink)' }} autoFocus />
                              <span className="text-xs" style={{ color: 'var(--cf-ink-3)' }}>{unidadPlazoL}</span>
                            </div>
                          } />
                        {calculo?.numPeriodos > Number(plazoUnidades) && (
                          <p className="text-[10px] px-1 -mt-1 pb-1" style={{ color: 'var(--cf-gold-dark)' }}>
                            Plazo extendido de {plazoUnidades} a {calculo.numPeriodos} {unidadPlazoL} para cubrir el interés
                          </p>
                        )}

                        {modo === 'prestamo' && (
                          <EditableRow label="Modo" value={modoLabel} pencil={pencil}
                            editor={
                              <select value={modoInteres} onChange={e => setModoInteres(e.target.value)}
                                className="h-8 rounded-lg border px-2 text-sm"
                                style={{ background: 'var(--cf-fill)', borderColor: 'var(--cf-border)', color: 'var(--cf-ink)' }} autoFocus>
                                {MODOS_EN_ORDEN.map((m) => <option key={m} value={m}>{etiquetaModo(m)}</option>)}
                              </select>
                            } />
                        )}

                        {modoInteres === 'solo_interes' && (
                          <>
                            {/* ⚠ EL ABIERTO VA PRIMERO Y APAGA AL OTRO. El interés
                                adelantado se cobra sobre la ÚLTIMA cuota, y en un
                                abierto no hay última: dejar los dos encendidos
                                sería ofrecer algo que no se puede cumplir. */}
                            <div className="flex items-center justify-between py-1.5 px-1">
                              <span className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>Sin fecha de vencimiento</span>
                              <Toggle checked={sinPlazo} onChange={(v) => { setSinPlazo(v); if (v) setInteresAdelantado(false) }} />
                            </div>
                            {!sinPlazo && (
                              <div className="flex items-center justify-between py-1.5 px-1">
                                <span className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>Interés adelantado</span>
                                <Toggle checked={interesAdelantado} onChange={setInteresAdelantado} />
                              </div>
                            )}
                            <AvisoGlobo calculo={calculo} modoInteres={modoInteres} sinPlazo={sinPlazo} frecuencia={frecuencia} />
                          </>
                        )}

                        {cuotaManualActiva && (
                          <EditableRow label="Cuota exacta" value={<span className="font-mono-display">{formatMoney(Number(cuotaManual || 0))}</span>} pencil={pencil}
                            editor={<MoneyInput value={cuotaManual} onChange={e => setCuotaManual(e.target.value)} autoFocus />} />
                        )}
                      </div>

                      {/* La cuota fijada no cubre el interes de la tasa en el plazo
                          pedido, asi que el plazo se alarga solo. Antes pasaba en
                          silencio y el prestamista se enteraba con el prestamo hecho. */}
                      {calculo?.plazoExtendido && (
                        <div
                          className="mt-2 rounded-[12px] p-3"
                          style={{
                            background: 'color-mix(in srgb, var(--cf-gold-dark) 12%, transparent)',
                            border: '1px solid color-mix(in srgb, var(--cf-gold-dark) 30%, transparent)',
                          }}
                        >
                          <p className="text-[12px] font-semibold" style={{ color: 'var(--cf-gold-dark)' }}>
                            El plazo se alarga para cubrir el interés
                          </p>
                          <p className="text-[11px] mt-1" style={{ color: 'var(--cf-ink-2)' }}>
                            Con una cuota de {formatMoney(calculo.cuotaDiaria)} y una tasa del {formatearTasa(tasa)}%, se necesitan{' '}
                            <span className="font-semibold">{calculo.periodosReales} cobros</span> ({calculo.diasReales} días)
                            en vez de los {calculo.periodosPedidos} que pediste. Por eso el total es{' '}
                            {formatMoney(calculo.totalAPagar)} y no {formatMoney(calculo.totalSinExtender)}.
                          </p>
                          <p className="text-[10px] mt-1.5" style={{ color: 'var(--cf-ink-3)' }}>
                            Si querías {formatMoney(calculo.totalSinExtender)} en {calculo.periodosPedidos} cobros, baja la tasa.
                            Si querías terminar en ese plazo, sube la cuota.
                          </p>
                        </div>
                      )}

                      {/* Va junto al del plazo extendido a proposito: los dos
                          cuentan una consecuencia de lo que uno escribio, no un
                          error. Ver components/prestamos/AvisoUltimaCuota. */}
                      <AvisoUltimaCuota
                        calculo={calculo}
                        onCuota={(v) => setCuotaManual(String(v))}
                        onPlazo={(n) => setPlazoUnidades(String(n))}
                      />

                      {/* Info calculada — read only */}
                      <div className="space-y-0 mt-2 pt-3" style={{ borderTop: '1px solid var(--cf-border)' }}>
                        {/* ⚠ EN UN ABIERTO NO HAY «COBROS TOTALES» NI GANANCIA
                            TOTAL: no se sabe cuántos meses va a durar. Decir «6
                            cobros» y «$0 (0%)» son dos cifras inventadas sobre
                            un préstamo que puede durar años. Lo que sí se sabe
                            —y es lo que gana— es el interés de cada cobro. */}
                        {esAbierto ? (
                          <div className="pb-2">
                            <CifraResumen rotulo="Ganas cada cobro" valor={formatMoney(Math.round(calculo?.cuotaDiaria || 0))} color="var(--cf-green-dark)" />
                          </div>
                        ) : (
                          <>
                            <div className="grid grid-cols-2 gap-4 pb-2">
                              <CifraResumen rotulo="Tu ganancia" valor={formatMoney(ganancia)} color="var(--cf-green-dark)" pie={`${pctGanancia}% sobre lo prestado`} />
                              <CifraResumen rotulo="Cobros" valor={String(cobrosTotales)} pie={`${cobrosTotales === 1 ? 'un solo cobro' : `en ${cobrosTotales} cuotas`}`} />
                            </div>
                          </>
                        )}
                        {diasSinCobroCliente.length > 0 && (
                          <div className="flex items-center justify-between py-1.5">
                            <span className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>Sin cobro</span>
                            <span className="text-xs font-semibold" style={{ color: 'var(--cf-ink)' }}>{diasSinCobroCliente.sort((a, b) => a - b).map(n => DIAS_FULL_SINGULAR[n].charAt(0).toUpperCase() + DIAS_FULL_SINGULAR[n].slice(1)).join(', ')}</span>
                          </div>
                        )}
                        {seguro && Number(montoSeguro) > 0 && (
                          <div className="flex items-center justify-between py-1.5">
                            <span className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>{seguroSeDescuenta ? 'Seguro (descontado)' : 'Seguro (aparte)'}</span>
                            <span className="text-xs font-semibold font-mono-display" style={{ color: 'var(--cf-ink-2)' }}>{formatMoney(Number(montoSeguro))}</span>
                          </div>
                        )}
                        {esEnCurso && Number(yaAbonado) > 0 && (
                          <div className="flex items-center justify-between py-1.5">
                            <span className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>Abono previo</span>
                            <span className="text-xs font-semibold font-mono-display" style={{ color: 'var(--cf-green-dark)' }}>{formatMoney(Number(yaAbonado))}</span>
                          </div>
                        )}
                      </div>
                    </div>
                    {calculo?.tablaAmortizacion?.length > 0 && (
                      <div className="px-4 py-3 border-t" style={{ borderColor: 'color-mix(in srgb, var(--cf-border) 50%, transparent)', background: 'var(--cf-card)' }}>
                        <TablaAmortizacion
                          tabla={calculo.tablaAmortizacion}
                          frecuencia={frecuencia}
                          modoInteres={modoInteres}
                        />
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>
          )}
        </section>
      )}

      {/* ═══ PASO 2: CONFIRMAR + FIRMA ═══ */}
      {paso === 2 && calculo && (() => {
        const labelFrecuencia = { diario: 'Diario', semanal: 'Semanal', quincenal: 'Quincenal', mensual: 'Mensual' }[frecuencia]
        const unidadPlazoLabel = { diario: 'días', semanal: 'semanas', quincenal: 'quincenas', mensual: 'meses' }[frecuencia]
        const modoLabel = etiquetaModo(modoInteres)
        const pencilIcon = <svg className="w-3 h-3 shrink-0" style={{ color: 'var(--cf-ink-3)' }} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487z" /></svg>
        return (
          <section className="space-y-4 pb-28">
            <SectionCard
              icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
              title="Resumen del préstamo"
              color="var(--cf-green-dark)"
              accent={<span className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>Toca un campo para editar</span>}
            >
              <div className="space-y-0 text-sm">
                {/* Cliente — no editable */}
                <div className="flex justify-between items-center gap-3 min-h-[48px] py-2 border-b" style={{ borderColor: 'var(--cf-hairline)' }}>
                  <span className="text-[14px]" style={{ color: 'var(--cf-ink-3)' }}>Cliente</span>
                  <span className="font-semibold text-[16px] text-right [overflow-wrap:anywhere]" style={{ color: 'var(--cf-ink)' }}>{clienteSeleccionado?.nombre}</span>
                </div>

                {/* Monto — editable */}
                <EditableRow label="Monto" value={<span className="font-mono-display">{formatMoney(Number(monto))}</span>}
                  pencil={pencilIcon}
                  editor={<MoneyInput value={monto} onChange={e => setMonto(e.target.value)} autoFocus />}
                />

                {/* Tasa — editable (solo prestamo, no mercancia) */}
                {modo === 'prestamo' && (
                  <EditableRow label="Interés" value={`${formatearTasa(tasa)}% ${sufijoDeLaTasa ?? ''}`.trim()}
                    pencil={pencilIcon}
                    editor={
                      <div className="flex items-center gap-1.5">
                        <input type="text" inputMode="decimal" value={tasa} onChange={e => { pesos.apagar(); setTasa(soloDecimal(e.target.value)) }}
                          className="w-20 h-8 rounded-lg border px-2 text-sm text-right"
                          style={{ background: 'var(--cf-fill)', borderColor: 'var(--cf-border)', color: 'var(--cf-ink)' }} autoFocus />
                        <span className="text-xs" style={{ color: 'var(--cf-ink-3)' }}>% {sufijoDeLaTasa ?? ''}</span>
                      </div>
                    }
                  />
                )}

                {/* Frecuencia — editable */}
                <EditableRow label="Frecuencia" value={labelFrecuencia}
                  pencil={pencilIcon}
                  editor={
                    <select value={frecuencia} onChange={e => { setFrecuencia(e.target.value); const newDefault = { diario: '30', semanal: '8', quincenal: '4', mensual: '2' }[e.target.value]; if (newDefault) setPlazoUnidades(newDefault) }}
                      className="h-8 rounded-lg border px-2 text-sm"
                      style={{ background: 'var(--cf-fill)', borderColor: 'var(--cf-border)', color: 'var(--cf-ink)' }} autoFocus>
                      <option value="diario">Diario</option>
                      <option value="semanal">Semanal</option>
                      <option value="quincenal">Quincenal</option>
                      <option value="mensual">Mensual</option>
                    </select>
                  }
                />

                {/* Plazo — editable */}
                {/* La otra vista del mismo panel. Ver la nota de arriba: son dos
                    y arreglar una y dejar la otra ya me ha pasado. */}
                <EditableRow label="Plazo" value={esAbierto ? 'sin plazo' : (calculo?.numPeriodos > Number(plazoUnidades) ? `${calculo.numPeriodos} ${unidadPlazoLabel}` : `${plazoUnidades} ${unidadPlazoLabel}`)}
                  pencil={pencilIcon}
                  editor={
                    <div className="flex items-center gap-1.5">
                      <input type="number" inputMode="numeric" value={plazoUnidades} onChange={e => setPlazoUnidades(e.target.value)}
                        className="w-20 h-8 rounded-lg border px-2 text-sm text-right"
                        style={{ background: 'var(--cf-fill)', borderColor: 'var(--cf-border)', color: 'var(--cf-ink)' }} autoFocus />
                      <span className="text-xs" style={{ color: 'var(--cf-ink-3)' }}>{unidadPlazoLabel}</span>
                    </div>
                  }
                />
                {calculo?.numPeriodos > Number(plazoUnidades) && (
                  <p className="text-[10px] px-1 -mt-1 pb-1" style={{ color: 'var(--cf-gold-dark)' }}>
                    Plazo extendido de {plazoUnidades} a {calculo.numPeriodos} {unidadPlazoLabel} para cubrir el interés
                  </p>
                )}

                {/* Modo interés — editable (solo prestamo) */}
                {modo === 'prestamo' && (
                  <EditableRow label="Modo" value={modoLabel}
                    pencil={pencilIcon}
                    editor={
                      <select value={modoInteres} onChange={e => setModoInteres(e.target.value)}
                        className="h-8 rounded-lg border px-2 text-sm"
                        style={{ background: 'var(--cf-fill)', borderColor: 'var(--cf-border)', color: 'var(--cf-ink)' }} autoFocus>
                        {MODOS_EN_ORDEN.map((m) => <option key={m} value={m}>{etiquetaModo(m)}</option>)}
                      </select>
                    }
                  />
                )}

                {/* ⚠ SON DOS VISTAS DEL MISMO PANEL, y esto ya me mordió antes:
                    arreglar una y dejar la otra. Los dos interruptores van en
                    las dos. */}
                {modoInteres === 'solo_interes' && (
                  <>
                    <div className="flex items-center justify-between py-1.5 px-1">
                      <span className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>Sin fecha de vencimiento</span>
                      <Toggle checked={sinPlazo} onChange={(v) => { setSinPlazo(v); if (v) setInteresAdelantado(false) }} />
                    </div>
                    {!sinPlazo && (
                      <div className="flex items-center justify-between py-1.5 px-1">
                        <span className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>Interés adelantado</span>
                        <Toggle checked={interesAdelantado} onChange={setInteresAdelantado} />
                      </div>
                    )}
                    <AvisoGlobo calculo={calculo} modoInteres={modoInteres} sinPlazo={sinPlazo} frecuencia={frecuencia} />
                  </>
                )}

                {/* Cuota manual — editable si modo manual */}
                {cuotaManualActiva && (
                  <EditableRow label="Cuota exacta" value={<span className="font-mono-display">{formatMoney(Number(cuotaManual || 0))}</span>}
                    pencil={pencilIcon}
                    editor={<MoneyInput value={cuotaManual} onChange={e => setCuotaManual(e.target.value)} autoFocus />}
                  />
                )}

                {/* Calculados — no se editan. EN GRANDE: es lo último que se lee
                    antes de entregar la plata. La cuota ya no va en verde —verde
                    es «pagado»— ni el total en dorado: el dorado de esta pantalla
                    es el botón de entregar. Verde solo la ganancia. */}
                <div className="pt-4 mt-2 space-y-4" style={{ borderTop: '1px solid var(--cf-border)' }}>
                  <div className="grid grid-cols-2 gap-4">
                    <CifraResumen rotulo={`Cuota ${frecuencia === 'diario' ? 'diaria' : labelFrecuencia.toLowerCase()}`} valor={formatMoney(calculo.cuotaDiaria)} tam={26} />
                    <CifraResumen rotulo="Total a pagar" valor={formatMoney(calculo.totalAPagar)} tam={26} />
                  </div>
                  <ResumenDelAbono vista={vistaDelAbono()} />
                  {seguroAparte > 0 && (
                    <CifraResumen rotulo="Seguro" valor={formatMoney(seguroAparte)}
                      pie={seguroDescontado > 0
                        ? `Descontado: le entregas ${formatMoney(entregaEnMano)}`
                        : 'Aparte: no está en el total ni se resta de lo que le entregas'} />
                  )}
                  {calculo.totalInteres > 0 && (
                    <CifraResumen rotulo="Tu ganancia" valor={formatMoney(calculo.totalInteres)} color="var(--cf-green-dark)"
                      pie={Number(monto) > 0 ? `${Math.round((calculo.totalInteres / Number(monto)) * 100)}% sobre lo prestado` : null} />
                  )}
                  {/* Lo último que se lee antes de confirmar. Si el modo
                      multiplica el interés por el número de cobros, aquí es
                      donde tiene que verse. UNA vez: salía dos, una de ellas
                      metida dentro del renglón de la ganancia. */}
                  <AvisoPorCobro aviso={avisoDelPorcentaje(modoInteres, calculo,
                    { monto: Number(monto) || 0, tasa: Number(tasa) || 0 })} />
                </div>
              </div>
            </SectionCard>

            {/* De que cuenta sale el dinero (alimenta el desglose por cuenta) */}
            <SectionCard
              icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" /></svg>}
              title="¿De qué cuenta sale?"
              color="var(--cf-ink-2)"
              accent={<span className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>Para el desglose por cuenta</span>}
            >
              <p className="text-[11px] mb-2.5" style={{ color: 'var(--cf-ink-3)' }}>
                De dónde entregas este dinero. Por defecto efectivo.
              </p>
              <MetodoPagoSelector
                metodosPago={metodosPago}
                compact
                value={{ metodoPago: cuentaDesembolso.metodoPago, metodoPagoId: cuentaDesembolso.metodoPagoId }}
                onSelect={(sel) => setCuentaDesembolso(sel)}
              />
              {/* Sale de UNA cuenta. Con la plata repartida (Quintero Esteves,
                  21 oct 2026: «400 en Nequi y 600 en Bancolombia») se junta antes,
                  y aquí mismo: cuánto hay en la elegida y, si no alcanza, el paso. */}
              {esOwner && (() => {
                const clave = cuentaDesembolso.metodoPago === 'efectivo' ? 'efectivo' : cuentaDesembolso.metodoPagoId
                /* Solo se dice «faltan» si la plata sin cuenta no lo explica
                   (lib/dinero/aviso-de-cuenta.js). Pasar solo sirve si OTRA
                   cuenta tiene lo que falta: si no, lo que falta es capital, y
                   eso lo dice la línea de «Te quedarías en …» de arriba. */
                const aviso = avisoDeCuenta(saldosCuentas, clave, monto)
                if (!aviso) return null
                /* NO SE SABE SI ALCANZA: parte del capital no está en ninguna
                   cuenta. Sin rojo y sin decir que algo esté mal —con 65 negocios
                   en este caso, un aviso urgente se leería como un fallo—: una
                   línea que invita a decir cuánto hay (lib/dinero/sin-repartir.js). */
                if (aviso.tipo === 'sin_repartir') return (
                  <div className="mt-2.5 flex flex-col gap-2">
                    {/* Toda la línea se toca: el enlace solo medía 24px. */}
                    <button type="button" onClick={() => setCuadrarAbierto(true)} className="text-[12px]"
                      style={{ border: 0, background: 'none', padding: '4px 0', cursor: 'pointer', font: 'inherit',
                        fontSize: 12, textAlign: 'left', minHeight: 44, color: 'var(--cf-ink-3)', lineHeight: 1.45 }}>
                      ¿Cuánto tienes hoy en {aviso.nombre}?{' '}
                      <span style={{ fontWeight: 700, color: 'var(--cf-gold-dark)', textDecoration: 'underline' }}>Cuadra tus cuentas</span>
                      {' '}y la app te dirá si alcanza.
                    </button>
                    {pasoHecho && <p role="status" className="text-[12px]" style={{ color: 'var(--cf-ink-2)' }}>{pasoHecho}</p>}
                  </div>
                )
                const cuenta = { nombre: aviso.nombre, neto: aviso.hay }
                const { falta, enOtras } = aviso
                const sePuedePasar = aviso.sePuedePasar && !releyendoSaldos
                return (
                  <div className="mt-2.5 flex flex-col gap-2">
                    <p className="text-[12px]" style={{ color: falta > 0 ? 'var(--cf-red-dark)' : 'var(--cf-ink-3)' }}>
                      {falta > 0
                        ? `En ${cuenta.nombre} hay ${formatMoney(Math.round(cuenta.neto || 0))}: faltan ${formatMoney(falta)} para este préstamo.`
                        : `En ${cuenta.nombre} hay ${formatMoney(Math.round(cuenta.neto || 0))}; alcanza.`}
                    </p>
                    {falta > 0 && !sePuedePasar && !releyendoSaldos && (
                      <p className="text-[12px]" style={{ color: 'var(--cf-ink-3)' }}>
                        {enOtras > 0
                          ? `En tus otras cuentas hay ${formatMoney(enOtras)}: no alcanza para pasarle lo que falta.`
                          : 'Tus otras cuentas no tienen plata para pasarle lo que falta.'}
                      </p>
                    )}
                    {sePuedePasar && (
                      <button type="button" onClick={() => setPasarAbierto({ hacia: clave, monto: falta })}
                        className="self-start h-11 px-4 rounded-[12px] text-[13px] font-semibold inline-flex items-center gap-2"
                        style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)', color: 'var(--cf-ink)' }}>
                        <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24" aria-hidden>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
                        </svg>
                        Pasar {formatMoney(falta)} a {cuenta.nombre}
                      </button>
                    )}
                    {pasoHecho && <p role="status" className="text-[12px]" style={{ color: 'var(--cf-ink-2)' }}>{pasoHecho}</p>}
                  </div>
                )
              })()}
            </SectionCard>

            <SectionCard
              icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487z" /></svg>}
              title="Firma del cliente"
              color="var(--cf-ink-2)"
            >
              <p className="text-[11px] mb-2" style={{ color: 'var(--cf-ink-3)' }}>
                El cliente firma con el dedo sobre el recuadro. Opcional.
              </p>
              <div className="relative rounded-[12px] overflow-hidden border" style={{ borderColor: 'var(--cf-border)', background: '#ffffff' }}>
                <canvas
                  ref={firmaCanvasRef}
                  className="w-full touch-none"
                  style={{ height: 180, cursor: 'crosshair' }}
                  onMouseDown={firmaStart}
                  onMouseMove={firmaDraw}
                  onMouseUp={firmaEnd}
                  onMouseLeave={firmaEnd}
                  onTouchStart={firmaStart}
                  onTouchMove={firmaDraw}
                  onTouchEnd={firmaEnd}
                />
                {!firmaStrokes && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <p className="text-sm text-[#aaa]">Firmar aquí</p>
                  </div>
                )}
              </div>
              {firmaStrokes && (
                <button
                  type="button"
                  onClick={firmaLimpiar}
                  className="mt-2 text-[11px] font-medium px-3 py-1 rounded-[8px] transition-colors"
                  style={{ background: 'rgba(255,255,255,0.06)', color: 'var(--cf-ink-3)' }}
                >
                  Limpiar firma
                </button>
              )}
            </SectionCard>
          </section>
        )
      })()}

        </div>{/* ── fin de la columna del formulario ── */}

        {/* ── LA CUENTA, AL LADO Y EN VIVO ──
            Solo desde `xl`: por debajo no hay sitio para dos columnas y la
            cuota sigue saliendo en la franja de abajo, como en el teléfono.

            El orden es el de la lámina: primero la cuota —que es la cifra que
            se está buscando—, luego lo que se gana, y debajo el calendario
            entero. */}
        <aside
          data-panel="cuenta"
          className="hidden xl:block sticky top-20 rounded-[16px] overflow-hidden"
          style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
        >
          <div className="px-4 pt-3.5 pb-4">
            {/* El punto verde es de la lámina y hace falta: sin él, «se
                recalcula al escribir» es una promesa; con él se lee como algo
                que está vivo ahora mismo. */}
            <p className="text-[10px] font-extrabold uppercase tracking-[.07em] flex items-center gap-1.5" style={{ color: 'var(--cf-ink-3)' }}>
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: 'var(--cf-green-dark)' }} />
              Se recalcula al escribir
            </p>

            {!calculo ? (
              <p className="text-[12.5px] mt-2 leading-relaxed" style={{ color: 'var(--cf-ink-3)' }}>
                Escribe el monto, la tasa y el plazo y aquí verás la cuota,
                cuánto ganas y cómo queda el calendario.
              </p>
            ) : (
              <>
                {/* La cuota y la ganancia van A LA PAR, no una debajo de otra
                    en una lista: son las dos cifras de la decisión —lo que él
                    cobra cada vez y lo que se lleva al final— y la lámina las
                    pone en la misma línea, la ganancia en dorado. */}
                <div className="flex items-end justify-between gap-3 mt-3">
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-bold uppercase tracking-[.08em]" style={{ color: 'var(--cf-ink-3)' }}>
                      Cuota {UNIDAD_CUOTA[frecuencia]}
                    </p>
                    <p className="cf-fig text-[30px] leading-none mt-1 truncate"
                       style={{ letterSpacing: '-.03em', color: 'var(--cf-ink)' }}>
                      {formatMoney(calculo.cuotaDiaria)}
                    </p>
                  </div>
                  <div className="text-right min-w-0">
                    {/* ⚠ EN UN ABIERTO LA GANANCIA TOTAL NO SE PUEDE SABER: el
                        préstamo dura lo que el cliente tarde en abonar. Salía
                        «$0», que es la única cifra que seguro es falsa. Lo que
                        sí se sabe es lo que gana en cada cobro. */}
                    <p className="text-[10.5px] font-bold uppercase tracking-[.08em]" style={{ color: 'var(--cf-ink-3)' }}>
                      {esAbierto ? 'Ganas cada cobro' : 'Ganancia'}
                    </p>
                    <p className="cf-fig text-[19px] leading-none mt-1 truncate"
                       style={{ letterSpacing: '-.02em', color: 'var(--cf-gold)' }}>
                      {formatMoney(Math.round((esAbierto ? calculo.cuotaDiaria : calculo.totalInteres) || 0))}
                    </p>
                  </div>
                </div>

                {/* ── LA PROPORCIÓN, EN UNA BARRA ──
                    Cuánto de lo que va a volver es su plata y cuánto es
                    ganancia. En cifras hay que restar mentalmente; en la barra
                    se ve de un golpe si el interés se está comiendo el préstamo
                    o es una porción razonable. */}
                {calculo.totalAPagar > 0 && (
                  <>
                    <div className="flex h-2 rounded-full overflow-hidden mt-3.5" style={{ background: 'var(--cf-fill)' }}>
                      <div style={{
                        width: `${Math.min(100, Math.max(0, (Number(monto) || 0) / calculo.totalAPagar * 100))}%`,
                        background: 'var(--cf-ink)',
                      }} />
                      <div className="flex-1" style={{ background: 'var(--cf-gold)' }} />
                    </div>
                    <div className="flex items-center justify-between gap-3 mt-2 text-[11.5px]" style={{ color: 'var(--cf-ink-3)' }}>
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className="w-2 h-2 rounded-[3px] shrink-0" style={{ background: 'var(--cf-ink)' }} />
                        Capital <b className="cf-fig font-bold" style={{ color: 'var(--cf-ink)' }}>{formatMoney(Number(monto) || 0)}</b>
                      </span>
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className="w-2 h-2 rounded-[3px] shrink-0" style={{ background: 'var(--cf-gold)' }} />
                        Total <b className="cf-fig font-bold" style={{ color: 'var(--cf-ink)' }}>{formatMoney(calculo.totalAPagar)}</b>
                      </span>
                    </div>
                  </>
                )}

                {/* ESTE AVISO VA AQUÍ, NO AL FINAL.
                    Dice que la cuota no cubre el interés y que el préstamo se va
                    a alargar solo. Es una decisión que se toma MOVIENDO la tasa
                    o la cuota, así que tiene que verse mientras se mueven —no
                    después de confirmar. */}
                {avisoCuotaVisible && (
                  <p className="text-[11.5px] font-semibold mt-3 rounded-[10px] px-2.5 py-2 leading-snug"
                    style={{
                      color: 'var(--cf-red-dark)',
                      background: 'var(--cf-red-pill-bg)',
                      border: '1px solid color-mix(in srgb, var(--cf-red-dark) 25%, transparent)',
                    }}>
                    Con esta cuota no alcanza a cubrir el interés: el préstamo se
                    alargaría solo. Sube la cuota o baja la tasa.
                  </p>
                )}
              </>
            )}
          </div>

          {/* El calendario ENTERO, no las seis primeras filas. La lámina lo pide
              completo, y aquí sí cabe: el panel tiene su propio scroll y la
              cabecera se queda pegada arriba, así que da igual que sean 8 cobros
              o 90. Antes se recortaba a 6 porque el panel flotaba sin altura
              conocida y una lista larga se salía de la pantalla. */}
          {calculo && Array.isArray(calculo.tablaAmortizacion) && calculo.tablaAmortizacion.length > 0 && (
            <div className="max-h-[38vh] overflow-y-auto"
                 style={{ borderTop: '1px solid var(--cf-border)' }}>
              {/* Los nombres salen de `lib/calculos.js`: la fila trae
                  `cuotaTotal`, `saldoRestante` y `fechaEsperada`. Escribí
                  `f.cuota` de memoria y no existe — habría pintado una columna
                  de ceros sin que nada fallara, que es como se cuelan estas. */}
              <div className="grid gap-2 px-4 py-2 text-[10px] font-extrabold uppercase tracking-[.06em] sticky top-0"
                style={{
                  gridTemplateColumns: COLUMNAS_CALENDARIO,
                  color: 'var(--cf-ink-3)',
                  background: 'var(--cf-card)',
                  borderBottom: '1px solid var(--cf-border)',
                }}>
                <span>#</span>
                <span>Fecha</span>
                <span style={{ textAlign: 'right' }}>Cuota</span>
                <span style={{ textAlign: 'right' }}>Saldo</span>
              </div>
              {calculo.tablaAmortizacion.map((f) => (
                <div key={f.numeroPeriodo} className="grid gap-2 px-4 py-[3px]"
                  style={{ gridTemplateColumns: COLUMNAS_CALENDARIO }}>
                  <span className="cf-num text-[11.5px]" style={{ color: 'var(--cf-ink-3)' }}>{f.numeroPeriodo}</span>
                  <span className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>{fechaCorta(f.fechaEsperada)}</span>
                  <span className="cf-fig text-[11.5px] font-semibold" style={{ textAlign: 'right', color: 'var(--cf-ink)' }}>
                    {formatMoney(Math.round(f.cuotaTotal || 0))}
                  </span>
                  <span className="cf-fig text-[11.5px]" style={{ textAlign: 'right', color: 'var(--cf-ink-3)' }}>
                    {formatMoney(Math.round(f.saldoRestante || 0))}
                  </span>
                </div>
              ))}
              <div className="h-2" />
            </div>
          )}
        </aside>
      </div>{/* ── fin de las dos columnas ── */}

      {/* ══ T01-06 · LA FRANJA DE ACCIÓN: UNA SOLA PIEZA ══
          La cuota en vivo y los botones eran DOS bloques flotantes, uno encima
          del otro, cada uno con su fondo, su borde y su sombra. Encajarlos
          costó dos rondas de arreglos —primero se solapaban, luego quedaron
          demasiado separados— y las dos veces el fallo era el mismo: dos cajas
          que hay que alinear a mano no se alinean nunca.

          La lámina las tiene en LA MISMA caja: un bloque blanco con un filete
          arriba, la cuota dentro y el botón debajo. Sin hueco que ajustar,
          sin sombra, y sin dos anchos que mantener a la par.

          ⚠ VA PEGADO AL BORDE. Esta pantalla es `TAREA`: nunca tuvo pastilla,
          así que subir la barra para esquivarla solo dejaba un hueco muerto.
          El dueño lo vio de una: «se ve terrible».

          ⚠ Y EL BORDE IZQUIERDO SALE DEL TOKEN, NO DE UN NÚMERO FIJO.
          El menú lateral mide `--cf-w-sidebar` = 250px y esto arrancaba en la
          clase `left-60` de Tailwind, que son 240px clavados: la barra
          SOBRESALÍA 10px por debajo del menú y, como llevaba sombra hacia
          arriba, esos 10px se veían como una franja gris pegada al menú.
          Con el token no se pueden volver a desincronizar. */}
      <div
        className="fixed left-0 right-0 lg:left-[var(--cf-w-sidebar)] bottom-0 z-[46] px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+12px)] lg:px-6 lg:pb-6"
        style={{
          background: 'var(--cf-card)',
          borderTop: '1px solid var(--cf-border)',
        }}
      >
        {/* LA CUOTA, EN VIVO. Antes solo salía en el último sub-paso: se
            ajustaba el monto, el interés y el plazo A CIEGAS y la cifra
            aparecía al final. La lámina la pone aquí, grande —30px, no 13—,
            porque es la cifra que se está buscando mientras se mueven los
            controles de arriba. */}
        {/* `xl:hidden`: desde `xl` la cuota ya está arriba en el panel, a 32px y
            junto a la ganancia y el calendario. Dejarla también aquí ponía la
            misma cifra dos veces en la misma pantalla. */}
        {paso === 1 && calculo && !resumenALaVista && (
          <div className="xl:hidden max-w-2xl mx-auto flex items-end justify-between gap-4 mb-3.5">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[.1em]" style={{ color: 'var(--cf-ink-3)' }}>
                {frecuencia === 'diario' ? 'Cuota diaria' : frecuencia === 'semanal' ? 'Cuota semanal' : frecuencia === 'quincenal' ? 'Cuota quincenal' : 'Cuota mensual'}
              </p>
              <p className="cf-fig text-[26px] sm:text-[30px] leading-none truncate mt-1"
                 style={{ letterSpacing: '-.03em', color: 'var(--cf-ink)' }}>
                {formatMoney(calculo.cuotaDiaria)}
              </p>
            </div>
            <div className="text-right min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[.1em]" style={{ color: 'var(--cf-ink-3)' }}>Total a pagar</p>
              <p className="cf-fig text-[17px] leading-none truncate mt-1"
                 style={{ letterSpacing: '-.02em', color: 'var(--cf-ink-2)' }}>
                {formatMoney(calculo.totalAPagar)}
              </p>
            </div>
          </div>
        )}

        {/* Los botones se alinean con la COLUMNA DEL FORMULARIO, no con el
            centro de la pantalla: la caja de fuera mide ahora 1076px por las dos
            columnas, y un `mx-auto` a secas dejaba «Revisar préstamo» flotando
            bajo el panel de la cuenta, que no es lo que se está rellenando. */}
        {/* La hoja de pasar plata, al lado de los demás diálogos y no dentro
            de la tarjeta de la cuenta. */}
        {esOwner && (<>
          <CuadrarCuentas
            abierta={cuadrarAbierto}
            onCerrar={() => setCuadrarAbierto(false)}
            onHecho={(texto) => {
              setPasoHecho(texto); setReleyendoSaldos(true)
              cargarSaldosCuentas().finally(() => setReleyendoSaldos(false))
              setTimeout(() => setPasoHecho(''), 6000)
            }}
          />
          <PasarEntreCuentas
            abierta={!!pasarAbierto}
            onCerrar={() => setPasarAbierto(null)}
            haciaInicial={pasarAbierto?.hacia ?? ''}
            montoInicial={pasarAbierto?.monto ?? 0}
            onHecho={(texto) => {
              setPasoHecho(texto); setReleyendoSaldos(true)
              cargarSaldosCuentas().finally(() => setReleyendoSaldos(false))
              setTimeout(() => setPasoHecho(''), 6000)
            }}
          />
        </>)}
        <div className="max-w-2xl xl:max-w-[1076px] mx-auto flex items-center gap-3 xl:pr-[404px]">
          <ConfirmModal
            open={confirmarSalir}
            title="¿Salir sin crear el préstamo?"
            message="Se pierde lo que llevas escrito."
            confirmLabel="Salir"
            cancelLabel="Seguir aquí"
            confirmColor="red"
            onConfirm={() => { setConfirmarSalir(false); router.back() }}
            onCancel={() => setConfirmarSalir(false)}
          />
          {/* ENTREGAR ES PLATA QUE SALE: en el teléfono se desliza, igual que
              cobrar («deslizar en todo lo que es plata»). A lo ancho y con
              «Atrás» debajo, porque al lado no cabe el monto armándose.
              Un préstamo «en curso» traído del cuaderno no entrega nada hoy:
              ese se sigue creando con el botón. */}
          {paso === PASOS.length - 1 && tactil && !esEnCurso ? (
            <div className="flex-1 flex flex-col gap-2">
              <DeslizarParaConfirmar
                texto="Desliza para entregar"
                // Lo que sale de la mano: el monto, menos el seguro si este negocio lo descuenta.
                cifra={Number(monto) > 0 ? formatMoney(entregaEnMano) : null}
                confirmando={loading}
                deshabilitado={!puedeAvanzarPaso()}
                onConfirmar={() => handleSubmit({ preventDefault() {} })}
              />
              <button type="button" onClick={irAlPasoAnterior} disabled={loading}
                style={{ height: 40, border: 0, background: 'none', cursor: 'pointer', font: 'inherit', fontSize: 14, fontWeight: 700, color: 'var(--cf-ink-3)' }}>
                Atrás
              </button>
            </div>
          ) : (<>
          {paso === 0 ? (
            <Button type="button" variant="secondary" onClick={salirDeCrear} disabled={loading} className="flex-1">
              Cancelar
            </Button>
          ) : (
            <Button type="button" variant="secondary" onClick={irAlPasoAnterior} disabled={loading} className="flex-1">
              Atrás
            </Button>
          )}
          {paso < PASOS.length - 1 ? (
            <Button
              type="button"
              onClick={irAlSiguientePaso}
              disabled={paso <= 1 ? !puedeAvanzarPaso() : false}
              className="flex-[2]"
            >
              {/* En PC el 0 ya lleva las condiciones: lo siguiente es revisar. */}
              {paso === 1 || (unaPantalla && paso === 0) ? 'Revisar préstamo' : 'Continuar'}
            </Button>
          ) : (
            <Button
              type="button"
              onClick={handleSubmit}
              loading={loading}
              disabled={!puedeAvanzarPaso()}
              className="flex-[2]"
            >
              Crear préstamo
            </Button>
          )}
          </>)}
        </div>
      </div>

      {entregado && (
        <PrestamoEntregado
          titulo={esEnCurso ? 'Préstamo cargado' : undefined}
          cliente={{ nombre: entregado.cliente?.nombre ?? clienteSeleccionado?.nombre, fotoUrl: entregado.cliente?.fotoUrl }}
          entregado={entregado.montoPrestado}
          prestado={entregado.montoPrestado}
          total={entregado.totalAPagar}
          conGanancia={totalTraeGanancia(entregado.modoInteres)}
          /* Billetes solo si salieron billetes: efectivo, préstamo de plata (no
             mercancía) y entregado hoy (no uno «en curso» traído del cuaderno). */
          billetes={modo === 'prestamo' && !esEnCurso && cuentaDesembolso.metodoPago !== 'transferencia'}
          plan={planDelPrestamo(entregado, (n) => formatMoney(n))}
          // Lo que sube la cartera es el saldo de ESTE préstamo, con la misma
          // cuenta que suma el inicio (`calcularSaldoPendiente`).
          subeCartera={Math.round(entregado.saldoPendiente ?? entregado.totalAPagar)}
          cargarCartera={() => cargarCarteraActiva(new Date(entregado.createdAt).getTime())}
          formatear={(n) => formatMoney(n)}
          onWhatsApp={() => router.push(`/prestamos/${entregado.id}?nuevo=1`)}
          onVer={() => router.push(`/prestamos/${entregado.id}`)}
          // Un formulario limpio de verdad: el estado de éste está lleno de lo
          // que se acaba de prestar.
          onOtro={() => window.location.assign('/prestamos/nuevo')}
          textoOtro="Prestar a otro cliente"
        />
      )}

      {hojaPlata && (
        <HojaPlataDeHoy
          abierta
          monto={Number(monto) || 0}
          entrega={entregaEnMano}
          cuentaDesembolso={cuentaDesembolso}
          metodosPago={metodosPago}
          saldos={saldosDeLaPlata}
          onCerrar={() => setHojaPlata(false)}
          onEntregar={(cuentas) => { plataDicha.current = cuentas; setHojaPlata(false); handleSubmit({ preventDefault() {} }) }}
          onAhoraNo={() => {
            plataDicha.current = 'no'
            try { localStorage.setItem(claveAhoraNo, '1') } catch {}
            setHojaPlata(false)
            handleSubmit({ preventDefault() {} })
          }}
        />
      )}

      {/* Modal de inyeccion de capital (sin cambios) */}
      {modalInyeccion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <div className="bg-[var(--cf-surface)] border border-[var(--cf-border)] rounded-[20px] w-full max-w-md p-5">
            <h3 className="text-base font-semibold text-[var(--cf-ink)] mb-1">Capital insuficiente</h3>
            <p className="text-sm text-[var(--cf-ink)] mb-3">
              Tu saldo actual de capital es <span className="font-mono-display text-[var(--cf-gold)]">{formatMoney(modalInyeccion.saldoActual)}</span>. Te faltan <span className="font-mono-display text-[var(--cf-red-dark)]">{formatMoney(modalInyeccion.faltante)}</span> para este préstamo.
            </p>
            <p className="text-xs text-[var(--cf-ink-3)] mb-4">
              Puedes inyectar ese dinero ahora (por ejemplo, de tus ahorros o de un socio) y el sistema crea el préstamo. La inyección queda registrada en tus movimientos de capital.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[var(--cf-ink-3)] mb-1">Monto a inyectar</label>
                <MoneyInput
                  value={modalInyeccion.montoInyeccion}
                  onChange={(e) => setModalInyeccion(m => ({ ...m, montoInyeccion: e.target.value }))}
                  placeholder="0"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--cf-ink-3)] mb-1">Descripción (opcional)</label>
                <Input
                  type="text"
                  value={modalInyeccion.descripcion}
                  onChange={(e) => setModalInyeccion(m => ({ ...m, descripcion: e.target.value }))}
                  placeholder="Ej: ahorros personales, aporte socio..."
                />
              </div>
            </div>

            {error && (
              <div className="mt-3 text-sm text-[var(--cf-red-dark)]">{error}</div>
            )}

            <div className="flex gap-2 mt-5">
              <button
                type="button"
                onClick={() => { setModalInyeccion(null); setError('') }}
                disabled={inyectando}
                className="flex-1 px-4 py-2 bg-[var(--cf-fill)] text-[var(--cf-ink)] text-sm font-semibold rounded-[12px]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarInyeccionYCrear}
                disabled={inyectando}
                className="flex-1 px-4 py-2 bg-[var(--cf-green-dark)] text-[#0a1f14] text-sm font-semibold rounded-[12px] disabled:opacity-50"
              >
                {inyectando ? 'Procesando...' : 'Inyectar y crear'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

