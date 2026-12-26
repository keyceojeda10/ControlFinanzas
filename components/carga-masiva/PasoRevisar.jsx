'use client'

import { useState, useMemo, useRef, useEffect } from 'react'
import { useCountry } from '@/hooks/useCountry'
import { Badge } from '@/components/ui/Badge'
import { Checkbox } from '@/components/ui/Checkbox'
import MoneyInput from '@/components/ui/MoneyInput'
import { formatFechaCalendario } from '@/lib/i18n'
import { calcularPrestamoImportado, parsearNumero } from '@/lib/carga-masiva'
import { MODOS_EN_ORDEN, etiquetaModo } from '@/lib/dinero/modos'

const ESTADO_COLORS = {
  valido: 'green',
  advertencia: 'yellow',
  error: 'red',
  // Ya está en el sistema: no es un problema, es algo que NO se va a crear.
  repetido: 'gray',
}
const ESTADO_LABELS = {
  valido: 'Listo',
  advertencia: 'Revisar',
  error: 'Error',
  repetido: 'Ya está',
}
// Del peor al mejor, para el estado que resume a un cliente con varias filas.
const GRAVEDAD = { error: 3, advertencia: 2, valido: 1, repetido: 0 }
const DIAS_POR_PERIODO = { diario: 1, semanal: 7, quincenal: 15, mensual: 30 }
const FRECUENCIAS = [
  { key: 'diario', label: 'Diario' },
  { key: 'semanal', label: 'Semanal' },
  { key: 'quincenal', label: 'Quincenal' },
  { key: 'mensual', label: 'Mensual' },
]
const MODOS = MODOS_EN_ORDEN.filter((m) => m !== 'manual').map((m) => ({ valor: m, nombre: etiquetaModo(m) }))

/* Editor inline de una fila (cliente + préstamo) dentro de PasoRevisar.
   Permite corregir cualquier campo, ver los errores pegados al campo exacto,
   previsualizar Cuota · Total · Saldo hoy en vivo y guardar sin re-subir el Excel. */
function EditorFilaExcel({
  fila,
  rutas,
  corrigiendo,
  tieneOtroError,
  formatMoney,
  onGuardar,
  onEliminar,
}) {
  const d = fila.datos
  const errs = fila.erroresPorCampo || {}
  const [form, setForm] = useState(() => ({
    nombre: d.nombre || '',
    cedula: d.cedula && !d.cedula.startsWith('SIN-') ? d.cedula : '',
    telefono: d.telefono || '',
    direccion: d.direccion || '',
    referencia: d.referencia || '',
    tipo: d.tipo || 'prestamo',
    montoPrestado: d.montoPrestado ? String(d.montoPrestado) : '',
    tasaInteres: d.tasaInteres != null && d.tasaInteres !== '' ? String(d.tasaInteres) : '',
    modoInteres: d.modoInteres || 'fijo',
    frecuencia: d.frecuencia || 'diario',
    numeroCuotas: fila.calculado?.numPeriodos
      ? String(fila.calculado.numPeriodos)
      : d.diasPlazo
        ? String(Math.ceil(d.diasPlazo / (DIAS_POR_PERIODO[d.frecuencia] || 1)))
        : '',
    valorCuota: d.valorCuota ? String(d.valorCuota) : '',
    fechaInicio: d.fechaInicio || '',
    abonadoHasta: d.abonadoHasta ? String(d.abonadoHasta) : '',
    saldoActual: d.saldoActual != null ? String(d.saldoActual) : '',
    diaCobroMes: d.diaCobroMes ? String(d.diaCobroMes) : '',
    rutaId: d.rutaId || '',
    nota: d.nota || '',
  }))
  const [sucio, setSucio] = useState(false)
  const [mostrarExtras, setMostrarExtras] = useState(
    () => !!(errs.cedula || d.referencia || d.nota || d.rutaId || d.tipo === 'mercancia' || d.diaCobroMes)
  )

  // Resincroniza cuando el servidor devuelve una nueva validación (p. ej. 1-tap fix).
  useEffect(() => {
    setForm({
      nombre: d.nombre || '',
      cedula: d.cedula && !d.cedula.startsWith('SIN-') ? d.cedula : '',
      telefono: d.telefono || '',
      direccion: d.direccion || '',
      referencia: d.referencia || '',
      tipo: d.tipo || 'prestamo',
      montoPrestado: d.montoPrestado ? String(d.montoPrestado) : '',
      tasaInteres: d.tasaInteres != null && d.tasaInteres !== '' ? String(d.tasaInteres) : '',
      modoInteres: d.modoInteres || 'fijo',
      frecuencia: d.frecuencia || 'diario',
      numeroCuotas: fila.calculado?.numPeriodos
        ? String(fila.calculado.numPeriodos)
        : d.diasPlazo
          ? String(Math.ceil(d.diasPlazo / (DIAS_POR_PERIODO[d.frecuencia] || 1)))
          : '',
      valorCuota: d.valorCuota ? String(d.valorCuota) : '',
      fechaInicio: d.fechaInicio || '',
      abonadoHasta: d.abonadoHasta ? String(d.abonadoHasta) : '',
      saldoActual: d.saldoActual != null ? String(d.saldoActual) : '',
      diaCobroMes: d.diaCobroMes ? String(d.diaCobroMes) : '',
      rutaId: d.rutaId || '',
      nota: d.nota || '',
    })
    setSucio(false)
  }, [fila])

  const set = (campo, valor) => {
    setForm((prev) => {
      const next = { ...prev, [campo]: valor }
      // Si el usuario edita directamente lo abonado, limpiamos saldoActual viejo
      // para que el servidor respete exactamente lo abonado que acaba de teclear.
      if (campo === 'abonadoHasta') next.saldoActual = ''
      if (campo === 'saldoActual') next.abonadoHasta = ''
      return next
    })
    setSucio(true)
  }

  // Cálculo en vivo de Cuota · Total · Saldo hoy mientras teclea
  const preview = useMemo(() => {
    const monto = parsearNumero(form.montoPrestado)
    if (!Number.isFinite(monto) || monto <= 0) return null
    const tasa = parsearNumero(form.tasaInteres)
    const freq = form.frecuencia || 'diario'
    const cuotas = Math.max(0, Math.round(parsearNumero(form.numeroCuotas) || 0))
    const vCuota = parsearNumero(form.valorCuota) || 0
    const diasPlazo = cuotas > 0 ? cuotas * (DIAS_POR_PERIODO[freq] || 1) : 30
    try {
      const calc = calcularPrestamoImportado({
        montoPrestado: monto,
        tasaInteres: Number.isFinite(tasa) && tasa >= 0 ? tasa : 0,
        diasPlazo,
        fechaInicio: form.fechaInicio || new Date().toISOString().slice(0, 10),
        frecuencia: freq,
        valorCuota: vCuota > 0 ? vCuota : undefined,
        modoInteres: form.modoInteres || 'fijo',
      })
      const abonado = Math.max(0, parsearNumero(form.abonadoHasta) || 0)
      const saldoRaw = parsearNumero(form.saldoActual)
      const saldoHoy = Number.isFinite(saldoRaw) && form.saldoActual !== ''
        ? Math.max(0, saldoRaw)
        : Math.max(0, calc.totalAPagar - abonado)
      return {
        cuota: calc.cuotaDiaria,
        total: calc.totalAPagar,
        saldoHoy,
        numPeriodos: calc.numPeriodos,
      }
    } catch {
      return null
    }
  }, [form])

  const construirPayload = () => {
    const payload = {
      nombre: form.nombre.trim(),
      cedula: form.cedula.trim(),
      telefono: form.telefono.trim(),
      direccion: form.direccion.trim(),
      referencia: form.referencia.trim(),
      tipo: form.tipo,
      montoPrestado: form.montoPrestado,
      tasaInteres: form.tasaInteres,
      modoInteres: form.modoInteres,
      frecuencia: form.frecuencia,
      numeroCuotas: form.numeroCuotas,
      diasPlazo: '',
      valorCuota: form.valorCuota,
      fechaInicio: form.fechaInicio,
      abonadoHasta: form.abonadoHasta,
      saldoActual: form.saldoActual,
      diaCobroMes: form.diaCobroMes,
      rutaId: form.rutaId,
      nota: form.nota.trim(),
    }
    return payload
  }

  const inputBase = (conErr) => [
    'w-full h-10 px-3 rounded-[10px] border text-sm text-[var(--cf-ink)] bg-[var(--cf-surface)] focus:outline-none transition-colors',
    conErr
      ? 'border-[var(--cf-red-dark)] focus:border-[var(--cf-red-dark)]'
      : 'border-[var(--cf-border)] focus:border-[var(--cf-gold)]',
  ].join(' ')

  return (
    <div className="rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3.5 space-y-3">
      {/* Encabezado de fila */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--cf-ink-3)]">
          Fila #{fila.indice + 1} · {d.tienePrestamo ? 'Cliente y préstamo' : 'Solo datos del cliente'}
        </span>
        {onEliminar && (
          <button
            type="button"
            disabled={corrigiendo}
            onClick={() => onEliminar(fila.indice)}
            className="text-[11px] font-semibold text-[var(--cf-red-dark)] hover:underline disabled:opacity-40"
          >
            Quitar fila
          </button>
        )}
      </div>

      {/* Datos básicos del cliente */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Nombre completo</label>
          <input
            value={form.nombre}
            onChange={(e) => set('nombre', e.target.value)}
            placeholder="Ej: María López"
            className={inputBase(!!errs.nombre)}
          />
          {errs.nombre && <p className="text-[11px] text-[var(--cf-red-dark)] mt-1">{errs.nombre}</p>}
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Teléfono</label>
          <input
            value={form.telefono}
            inputMode="tel"
            onChange={(e) => set('telefono', e.target.value)}
            placeholder="Opcional"
            className={inputBase(false)}
          />
        </div>
      </div>

      {/* Condiciones del préstamo */}
      <div className="pt-2 border-t border-[var(--cf-border)] space-y-2.5">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <div className="col-span-2 sm:col-span-1">
            <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Capital prestado</label>
            <MoneyInput
              value={form.montoPrestado}
              onChange={(e) => set('montoPrestado', e.target.value)}
            />
            {errs.montoPrestado && <p className="text-[11px] text-[var(--cf-red-dark)] mt-1">{errs.montoPrestado}</p>}
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Interés (%)</label>
            <input
              type="text"
              inputMode="decimal"
              value={form.tasaInteres}
              onChange={(e) => set('tasaInteres', e.target.value.replace(/[^\d.,]/g, ''))}
              placeholder="20"
              className={inputBase(!!errs.tasaInteres)}
            />
            {errs.tasaInteres && <p className="text-[11px] text-[var(--cf-red-dark)] mt-1">{errs.tasaInteres}</p>}
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Cuotas</label>
            <input
              type="text"
              inputMode="numeric"
              value={form.numeroCuotas}
              onChange={(e) => set('numeroCuotas', e.target.value.replace(/\D/g, ''))}
              placeholder="30"
              className={inputBase(!!errs.numeroCuotas)}
            />
            {errs.numeroCuotas && <p className="text-[11px] text-[var(--cf-red-dark)] mt-1">{errs.numeroCuotas}</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Frecuencia</label>
            <select
              value={form.frecuencia}
              onChange={(e) => set('frecuencia', e.target.value)}
              className={inputBase(!!errs.frecuencia)}
            >
              {FRECUENCIAS.map((f) => (
                <option key={f.key} value={f.key}>{f.label}</option>
              ))}
            </select>
            {errs.frecuencia && <p className="text-[11px] text-[var(--cf-red-dark)] mt-1">{errs.frecuencia}</p>}
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Modo de interés</label>
            <select
              value={form.modoInteres}
              onChange={(e) => set('modoInteres', e.target.value)}
              className={inputBase(!!errs.modoInteres)}
            >
              {MODOS.map((m) => (
                <option key={m.valor} value={m.valor}>{m.nombre}</option>
              ))}
            </select>
            {errs.modoInteres && <p className="text-[11px] text-[var(--cf-red-dark)] mt-1">{errs.modoInteres}</p>}
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Fecha de inicio</label>
            <input
              type="date"
              value={form.fechaInicio}
              onChange={(e) => set('fechaInicio', e.target.value)}
              className={inputBase(!!errs.fechaInicio)}
            />
            {errs.fechaInicio && <p className="text-[11px] text-[var(--cf-red-dark)] mt-1">{errs.fechaInicio}</p>}
          </div>
        </div>

        {/* Estado actual del crédito: abonado, saldo o cuota fija manual */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Ya abonado</label>
            <MoneyInput
              value={form.abonadoHasta}
              onChange={(e) => set('abonadoHasta', e.target.value)}
            />
            {errs.abonadoHasta && <p className="text-[11px] text-[var(--cf-red-dark)] mt-1">{errs.abonadoHasta}</p>}
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">O saldo que debe hoy</label>
            <MoneyInput
              value={form.saldoActual}
              onChange={(e) => set('saldoActual', e.target.value)}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Cuota fija (opcional)</label>
            <MoneyInput
              value={form.valorCuota}
              onChange={(e) => set('valorCuota', e.target.value)}
            />
            {errs.valorCuota && <p className="text-[11px] text-[var(--cf-red-dark)] mt-1">{errs.valorCuota}</p>}
          </div>
        </div>

        {/* Vista previa financiera en vivo */}
        {preview && (
          <div className="rounded-[10px] border border-[var(--cf-border)] bg-[var(--cf-card)] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="text-[var(--cf-ink-3)]">Cuota: </span>
              <span className="font-mono-display font-bold text-[var(--cf-ink)]">{formatMoney(preview.cuota)}</span>
              <span className="text-[var(--cf-ink-3)]"> × {preview.numPeriodos}</span>
            </div>
            <div>
              <span className="text-[var(--cf-ink-3)]">Total: </span>
              <span className="font-mono-display font-bold text-[var(--cf-gold-dark)]">{formatMoney(preview.total)}</span>
            </div>
            <div>
              <span className="text-[var(--cf-ink-3)]">Saldo hoy: </span>
              <span className="font-mono-display font-bold text-[var(--cf-green-dark)]">{formatMoney(preview.saldoHoy)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Datos adicionales colapsables */}
      <div>
        <button
          type="button"
          onClick={() => setMostrarExtras((v) => !v)}
          className="text-[11px] font-semibold text-[var(--cf-ink-2)] hover:text-[var(--cf-ink)] flex items-center gap-1"
        >
          <svg
            className={['w-3.5 h-3.5 transition-transform', mostrarExtras ? 'rotate-180' : ''].join(' ')}
            fill="none" stroke="currentColor" viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
          {mostrarExtras ? 'Ocultar datos adicionales' : 'Más datos (cédula, dirección, ruta individual, nota)'}
        </button>

        {mostrarExtras && (
          <div className="mt-2.5 pt-2.5 border-t border-[var(--cf-border)] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Cédula / Documento</label>
              <input
                value={form.cedula}
                onChange={(e) => set('cedula', e.target.value)}
                placeholder="Si no la tienes, déjala vacía"
                className={inputBase(!!errs.cedula)}
              />
              {errs.cedula && <p className="text-[11px] text-[var(--cf-red-dark)] mt-1">{errs.cedula}</p>}
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Dirección</label>
              <input
                value={form.direccion}
                onChange={(e) => set('direccion', e.target.value)}
                placeholder="Opcional"
                className={inputBase(false)}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Referencia</label>
              <input
                value={form.referencia}
                onChange={(e) => set('referencia', e.target.value)}
                placeholder="Nombre o teléfono de referencia"
                className={inputBase(false)}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Tipo</label>
              <select
                value={form.tipo}
                onChange={(e) => set('tipo', e.target.value)}
                className={inputBase(!!errs.tipo)}
              >
                <option value="prestamo">Préstamo en efectivo</option>
                <option value="mercancia">Mercancía a cuotas</option>
              </select>
            </div>
            {(form.frecuencia === 'mensual' || form.diaCobroMes) && (
              <div>
                <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Día de cobro del mes</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={form.diaCobroMes}
                  onChange={(e) => set('diaCobroMes', e.target.value.replace(/\D/g, '').slice(0, 2))}
                  placeholder="Ej: 15"
                  className={inputBase(false)}
                />
              </div>
            )}
            {rutas.length > 0 && (
              <div>
                <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Ruta solo para este cliente</label>
                <select
                  value={form.rutaId}
                  onChange={(e) => set('rutaId', e.target.value)}
                  className={inputBase(false)}
                >
                  <option value="">Usar la ruta general de arriba</option>
                  {rutas.map((r) => (
                    <option key={r.id} value={r.id}>{r.nombre}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-[var(--cf-ink-2)] mb-1">Nota del préstamo</label>
              <input
                value={form.nota}
                onChange={(e) => set('nota', e.target.value)}
                placeholder="Ej: Fiador hermano, paga los viernes..."
                className={inputBase(false)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Botones de guardar */}
      {sucio && (
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--cf-border)]">
          <button
            type="button"
            disabled={corrigiendo}
            onClick={() => onGuardar(fila.indice, construirPayload(), false)}
            className="h-9 px-3.5 rounded-[10px] border border-[var(--cf-border)] bg-[var(--cf-card)] text-xs font-semibold text-[var(--cf-ink)] hover:bg-[var(--cf-fill)] disabled:opacity-50"
          >
            {corrigiendo ? 'Guardando…' : 'Guardar cambios'}
          </button>
          {tieneOtroError && (
            <button
              type="button"
              disabled={corrigiendo}
              onClick={() => onGuardar(fila.indice, construirPayload(), true)}
              className="h-9 px-3.5 rounded-[10px] bg-[var(--cf-gold)] hover:bg-[var(--cf-gold-dark)] text-xs font-semibold text-[#111215] disabled:opacity-50"
            >
              {corrigiendo ? 'Guardando…' : 'Guardar y siguiente error →'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/* `inicial`: las elecciones de una vuelta anterior desde «Importar» (paso 4).
   Volver a «Revisar» REMONTA este componente —vive en el `paso === 3` de la
   pantalla—, así que sus `useState` arrancarían de nuevo en los valores por
   defecto de la planilla. Sin esto, destildar «no cobro los domingos» (una
   casilla de CUENTA ENTERA, no de esta importación) o cambiar la ruta se
   deshacía en silencio con solo ir y volver. Cuando `inicial` existe, manda
   sobre los valores que trae la planilla. */
export default function PasoRevisar({
  filas,
  resumen,
  rutas,
  onConfirmar,
  onVolver,
  onCorregir,
  onEliminarFila,
  corrigiendo = false,
  planilla = null,
  inicial = null,
}) {
  const { formatMoney } = useCountry()
  // Si vino de la planilla, «RUTA 1»: la existente con ese nombre, o crearla.
  const rutaDePlanilla = planilla?.ruta ? rutas.find((r) => r.nombre.trim().toLowerCase() === planilla.ruta.trim().toLowerCase()) : null
  const [rutaId, setRutaId] = useState(() => (inicial ? (inicial.rutaId ?? '') : (rutaDePlanilla?.id || '')))
  const [nuevaRuta, setNuevaRuta] = useState(() => (inicial ? (inicial.crearRuta ?? '') : (planilla?.ruta && !rutaDePlanilla ? planilla.ruta : '')))
  const [crearNueva, setCrearNueva] = useState(() => (inicial ? !!inicial.crearRuta : (!!planilla?.ruta && !rutaDePlanilla)))
  const mostrarDomingos = resumen.sinDomingosSugerido === true && !resumen.domingosConfigurados
  const [noCobrarDomingos, setNoCobrarDomingos] = useState(() => (inicial ? !!inicial.noCobrarDomingos : true))
  const [expandido, setExpandido] = useState(null)
  const [filtroEstado, setFiltroEstado] = useState('todos') // 'todos' | 'error' | 'advertencia' | 'valido' | 'repetido'
  const [busqueda, setBusqueda] = useState('')
  const refsClientes = useRef(new Map())

  const clientesAgrupados = useMemo(() => {
    const mapa = new Map()
    for (const fila of filas) {
      const key = fila.datos.cedula || fila.datos.nombre || `fila-${fila.indice}`
      if (!mapa.has(key)) {
        mapa.set(key, {
          nombre: fila.datos.nombre,
          cedula: fila.datos.cedula,
          telefono: fila.datos.telefono,
          direccion: fila.datos.direccion,
          prestamos: [],
          filasCliente: [],
          errores: [],
          advertencias: [],
          correcciones: [],
          peorEstado: null,
        })
      }
      const grupo = mapa.get(key)
      if (fila.datos.nombre && !grupo.nombre) grupo.nombre = fila.datos.nombre
      if (fila.datos.telefono && !grupo.telefono) grupo.telefono = fila.datos.telefono
      if (fila.datos.direccion && !grupo.direccion) grupo.direccion = fila.datos.direccion
      grupo.filasCliente.push(fila)

      if (fila.datos.tienePrestamo) {
        grupo.prestamos.push({
          monto: fila.datos.montoPrestado,
          tasa: fila.datos.tasaInteres,
          /* CUOTAS, no días. Aquí iba `diasPlazo` bajo el título «Cuotas», y un
             préstamo de 4 cuotas semanales salía con «28». */
          cuotas: fila.calculado?.numPeriodos
            ?? Math.ceil((fila.datos.diasPlazo || 0) / (DIAS_POR_PERIODO[fila.datos.frecuencia] || 1)),
          frecuencia: fila.datos.frecuencia,
          modoInteres: fila.datos.modoInteres || 'fijo',
          fecha: fila.datos.fechaInicio,
          abonado: fila.datos.abonadoHasta,
          calculado: fila.calculado,
          tipo: fila.datos.tipo,
        })
      }
      grupo.errores.push(...fila.errores)
      grupo.advertencias.push(...fila.advertencias)
      if (fila.correccion) grupo.correcciones.push({ indice: fila.indice, ...fila.correccion })
      if (grupo.peorEstado === null || GRAVEDAD[fila.estado] > GRAVEDAD[grupo.peorEstado]) grupo.peorEstado = fila.estado
    }
    return [...mapa.entries()].map(([key, g]) => ({ key, ...g }))
  }, [filas])

  const conteos = useMemo(() => ({
    todos: clientesAgrupados.length,
    error: clientesAgrupados.filter((c) => c.peorEstado === 'error').length,
    advertencia: clientesAgrupados.filter((c) => c.peorEstado === 'advertencia').length,
    valido: clientesAgrupados.filter((c) => c.peorEstado === 'valido').length,
    repetido: clientesAgrupados.filter((c) => c.peorEstado === 'repetido').length,
  }), [clientesAgrupados])

  const clientesConError = useMemo(
    () => clientesAgrupados.filter((c) => c.peorEstado === 'error'),
    [clientesAgrupados]
  )

  const clientesVisibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return clientesAgrupados.filter((c) => {
      if (filtroEstado !== 'todos' && c.peorEstado !== filtroEstado) return false
      if (!q) return true
      const texto = [c.nombre, c.cedula, c.telefono, c.direccion].filter(Boolean).join(' ').toLowerCase()
      return texto.includes(q)
    })
  }, [clientesAgrupados, filtroEstado, busqueda])

  const abrirYEnfocar = (key) => {
    setExpandido(key)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = refsClientes.current.get(key)
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }))
  }

  const irAlSiguienteError = () => {
    if (!clientesConError.length) return
    setBusqueda('')
    if (filtroEstado !== 'todos' && filtroEstado !== 'error') setFiltroEstado('error')
    const idxActual = clientesConError.findIndex((c) => c.key === expandido)
    const siguiente = clientesConError[(idxActual + 1) % clientesConError.length]
    if (siguiente) abrirYEnfocar(siguiente.key)
  }

  const handleGuardarEdicion = async (indice, cambios, irSiguiente, indicesHermanos = null) => {
    if (!onCorregir) return
    await onCorregir(indice, cambios, indicesHermanos)
    if (irSiguiente) {
      const otro = clientesConError.find((c) => !c.filasCliente.some((f) => f.indice === indice))
      if (otro) abrirYEnfocar(otro.key)
    }
  }

  /* Lo que de verdad se va a CREAR. Ni las filas con error ni las que ya están:
     el botón decía «Importar 83 clientes» con los 83 ya importados, y los habría
     creado otra vez. */
  const aCrear = filas.filter(f => f.estado !== 'error' && f.estado !== 'repetido')
  const clientesACrear = new Set(aCrear.map(f => f.datos.cedula || f.datos.nombre || `fila-${f.indice}`)).size

  const handleConfirmar = () => {
    const validas = aCrear
    if (validas.length === 0) return
    onConfirmar({
      filas: validas,
      rutaId: crearNueva ? null : (rutaId || null),
      crearRuta: crearNueva ? nuevaRuta.trim() : null,
      noCobrarDomingos: mostrarDomingos && noCobrarDomingos,
    })
  }

  const listosCount = filas.filter((f) => f.estado === 'valido').length
  const avisosCount = filas.filter((f) => f.estado === 'advertencia').length

  return (
    <div className="space-y-4">
      {/* Tarjeta de salud Obsidian & Gold — estilos inline para no verse afectados por overrides de tema claro */}
      <div
        className="rounded-[16px] p-5 space-y-4"
        style={{ background: '#141519', border: '1px solid rgba(255,255,255,0.1)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color: '#F5C518' }}>
              Resumen de revisión
            </p>
            <p className="text-xl font-bold mt-1 font-mono-display" style={{ color: '#FFFFFF' }}>
              {formatMoney(resumen.montoTotalDesembolso)}
            </p>
            <p className="text-xs mt-0.5" style={{ color: '#A3A7B3' }}>
              {resumen.clientesUnicos} {resumen.clientesUnicos === 1 ? 'cliente' : 'clientes'} · {resumen.totalPrestamos} {resumen.totalPrestamos === 1 ? 'préstamo' : 'préstamos'}
              {resumen.clientesNuevos > 0 ? ` · ${resumen.clientesNuevos} nuevos` : ''}
              {resumen.clientesExistentes > 0 ? ` · ${resumen.clientesExistentes} ya existen` : ''}
            </p>
          </div>
          {resumen.filasRepetidas > 0 && (
            <span
              className="px-2.5 py-1 rounded-full text-[11px] font-semibold"
              style={{ background: 'rgba(255,255,255,0.1)', color: '#D4D7DF' }}
            >
              {resumen.filasRepetidas} ya importados
            </span>
          )}
        </div>

        {/* Semáforo de salud de 3 columnas */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setFiltroEstado(filtroEstado === 'valido' ? 'todos' : 'valido')}
            className="rounded-[12px] p-3 text-left transition-colors"
            style={{
              background: filtroEstado === 'valido' ? 'rgba(74,222,128,0.14)' : 'rgba(255,255,255,0.04)',
              border: `1px solid ${filtroEstado === 'valido' ? '#4ADE80' : 'rgba(255,255,255,0.1)'}`,
            }}
          >
            <p className="text-[11px] font-semibold" style={{ color: '#86EFAC' }}>Listos</p>
            <p className="text-2xl font-bold font-mono-display mt-0.5" style={{ color: '#FFFFFF' }}>
              {listosCount}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setFiltroEstado(filtroEstado === 'advertencia' ? 'todos' : 'advertencia')}
            className="rounded-[12px] p-3 text-left transition-colors"
            style={{
              background: filtroEstado === 'advertencia' ? 'rgba(245,197,24,0.16)' : 'rgba(255,255,255,0.04)',
              border: `1px solid ${filtroEstado === 'advertencia' ? '#F5C518' : 'rgba(255,255,255,0.1)'}`,
            }}
          >
            <p className="text-[11px] font-semibold" style={{ color: '#F5C518' }}>Con aviso</p>
            <p className="text-2xl font-bold font-mono-display mt-0.5" style={{ color: '#FFFFFF' }}>
              {avisosCount}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setFiltroEstado(filtroEstado === 'error' ? 'todos' : 'error')}
            className="rounded-[12px] p-3 text-left transition-colors"
            style={{
              background: filtroEstado === 'error' ? 'rgba(248,113,113,0.16)' : 'rgba(255,255,255,0.04)',
              border: `1px solid ${filtroEstado === 'error' ? '#F87171' : 'rgba(255,255,255,0.1)'}`,
            }}
          >
            <p className="text-[11px] font-semibold" style={{ color: '#FCA5A5' }}>Con error</p>
            <p className="text-2xl font-bold font-mono-display mt-0.5" style={{ color: '#FFFFFF' }}>
              {resumen.filasConError}
            </p>
          </button>
        </div>

        {/* Botón guiado para ir directo a los errores */}
        {clientesConError.length > 0 && (
          <button
            type="button"
            onClick={irAlSiguienteError}
            className="w-full h-11 rounded-[12px] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
            style={{ background: '#F5C518', color: '#111215' }}
          >
            <span>
              Corregir siguiente error ({Math.max(1, clientesConError.findIndex((c) => c.key === expandido) + 1)} de {clientesConError.length})
            </span>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          </button>
        )}
      </div>

      {resumen.excedePlan && (
        <div className="bg-[var(--cf-red-pill-bg)] border border-[color-mix(in_srgb,var(--cf-red-dark)_30%,transparent)] text-[var(--cf-red-dark)] text-xs rounded-[12px] px-4 py-3">
          Excedes el límite de tu plan ({resumen.limiteClientes} clientes).
          Tienes {resumen.clientesActuales}, necesitas {resumen.clientesNuevos} nuevos.
          Espacio disponible: {resumen.espacioDisponible}.
        </div>
      )}

      {planilla && (
        <div className="bg-[var(--cf-card)] border border-[var(--cf-border)] rounded-[12px] p-4 space-y-3">
          <p className="text-sm text-[var(--cf-ink)]">
            Leímos tu planilla de Crossbox: <strong>{planilla.ruta || 'sin ruta'}</strong>, corte al {formatFechaCalendario(planilla.fechaCorte)}, {planilla.filas} créditos.
            {' '}La tasa y las cuotas son deducidas: revisa los avisos de cada cliente.
          </p>
          {mostrarDomingos && (
            <Checkbox
              checked={noCobrarDomingos}
              onChange={setNoCobrarDomingos}
              label="Tu planilla cuenta sin domingos: no cobro los domingos"
              description="Se guarda en tu configuración al importar. Así la mora se cuenta como en tu app anterior."
            />
          )}
        </div>
      )}

      {/* Asignar ruta general */}
      <div className="bg-[var(--cf-card)] border border-[var(--cf-border)] rounded-[12px] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold text-[var(--cf-ink-2)] uppercase tracking-wide">
            Ruta por defecto para todos (opcional)
          </p>
          <span className="text-[11px] text-[var(--cf-ink-3)]">Puedes cambiarla en cada fila</span>
        </div>
        <div className="flex flex-col gap-2">
          <select
            value={crearNueva ? '__nueva__' : rutaId}
            onChange={(e) => {
              if (e.target.value === '__nueva__') {
                setCrearNueva(true)
                setRutaId('')
              } else {
                setCrearNueva(false)
                setRutaId(e.target.value)
              }
            }}
            className="w-full h-10 px-3 rounded-[10px] border border-[var(--cf-border)] bg-[var(--cf-surface)] text-sm text-[var(--cf-ink)] focus:outline-none focus:border-[var(--cf-gold)]"
          >
            <option value="">Sin ruta</option>
            {rutas.map(r => (
              <option key={r.id} value={r.id}>{r.nombre}</option>
            ))}
            <option value="__nueva__">+ Crear ruta nueva</option>
          </select>
          {crearNueva && (
            <input
              value={nuevaRuta}
              onChange={(e) => setNuevaRuta(e.target.value)}
              placeholder="Nombre de la nueva ruta"
              className="w-full h-10 px-3 rounded-[10px] border border-[var(--cf-border)] bg-[var(--cf-surface)] text-sm text-[var(--cf-ink)] placeholder-[var(--cf-ink-3)] focus:outline-none focus:border-[var(--cf-gold)]"
            />
          )}
        </div>
      </div>

      {/* Buscador y filtros por estado */}
      <div className="space-y-2.5">
        <div className="relative">
          <svg className="w-4 h-4 text-[var(--cf-ink-3)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 100-15 7.5 7.5 0 000 15z" />
          </svg>
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar cliente por nombre, cédula o teléfono…"
            className="w-full h-10 pl-9 pr-3 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-card)] text-sm text-[var(--cf-ink)] placeholder-[var(--cf-ink-3)] focus:outline-none focus:border-[var(--cf-gold)]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'todos', label: 'Todos', count: conteos.todos },
            { id: 'error', label: 'Con error', count: conteos.error },
            { id: 'advertencia', label: 'Con aviso', count: conteos.advertencia },
            { id: 'valido', label: 'Listos', count: conteos.valido },
            ...(conteos.repetido > 0 ? [{ id: 'repetido', label: 'Ya están', count: conteos.repetido }] : []),
          ].map((tab) => {
            const activo = filtroEstado === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFiltroEstado(tab.id)}
                className="h-8 px-3 rounded-full text-xs font-semibold transition-colors border"
                style={activo
                  ? { background: '#141519', borderColor: '#141519', color: '#FFFFFF' }
                  : { background: 'var(--cf-card)', borderColor: 'var(--cf-border)', color: 'var(--cf-ink-2)' }}
              >
                {tab.label} · {tab.count}
              </button>
            )
          })}
        </div>
      </div>

      {/* Lista de clientes agrupados con editor inline */}
      <div className="space-y-2.5">
        {clientesVisibles.length === 0 && (
          <div className="rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-card)] p-6 text-center text-sm text-[var(--cf-ink-3)]">
            No hay clientes que coincidan con este filtro.
          </div>
        )}

        {clientesVisibles.map((cliente) => {
          const isExpanded = expandido === cliente.key
          const tieneError = cliente.peorEstado === 'error'
          return (
            <div
              key={cliente.key}
              ref={(el) => {
                if (el) refsClientes.current.set(cliente.key, el)
                else refsClientes.current.delete(cliente.key)
              }}
              style={{ scrollMarginTop: 80 }}
              className={[
                'bg-[var(--cf-card)] rounded-[12px] overflow-hidden border transition-colors',
                tieneError
                  ? 'border-[color-mix(in_srgb,var(--cf-red-dark)_45%,transparent)]'
                  : isExpanded
                    ? 'border-[var(--cf-gold)]'
                    : 'border-[var(--cf-border)]',
              ].join(' ')}
            >
              {/* Cabecera del cliente */}
              <button
                type="button"
                className="w-full text-left flex items-center gap-2.5 px-3.5 py-3 hover:bg-[var(--cf-fill)] transition-colors"
                onClick={() => setExpandido(isExpanded ? null : cliente.key)}
              >
                <div className="w-8 h-8 rounded-full bg-[var(--cf-gold-tint)] flex items-center justify-center shrink-0">
                  <span className="text-xs font-bold text-[var(--cf-gold-dark)]">
                    {(cliente.nombre || '?').charAt(0).toUpperCase()}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                    {/* El nombre NO se recorta: es lo que identifica al cliente. */}
                    <p className="text-sm font-semibold text-[var(--cf-ink)] break-words min-w-0">
                      {cliente.nombre || 'Sin nombre'}
                    </p>
                    {/* «SIN-<NOMBRE>» es un identificador generado, no una cédula: a
                        412 px exprimía el nombre a una sílaba por renglón. */}
                    {cliente.cedula && !cliente.cedula.startsWith('SIN-') && (
                      <span className="text-[11px] text-[var(--cf-ink-3)] shrink-0">{cliente.cedula}</span>
                    )}
                  </div>
                  <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 mt-0.5">
                    {cliente.prestamos.length > 0 ? (
                      <span className="text-[11px] text-[var(--cf-ink-3)] font-mono-display">
                        {cliente.prestamos.length} préstamo{cliente.prestamos.length !== 1 ? 's' : ''}
                        {' · '}
                        {formatMoney(cliente.prestamos.reduce((s, p) => s + p.monto, 0))}
                        {cliente.prestamos[0]?.modoInteres && cliente.prestamos[0].modoInteres !== 'fijo'
                          ? ` · ${etiquetaModo(cliente.prestamos[0].modoInteres)}`
                          : ''}
                      </span>
                    ) : (
                      <span className="text-[11px] text-[var(--cf-ink-3)]">Solo datos del cliente</span>
                    )}
                  </div>
                  {!isExpanded && cliente.errores[0] && (
                    <p className="text-[11px] text-[var(--cf-red-dark)] mt-1 break-words">
                      {cliente.errores[0]}
                    </p>
                  )}
                </div>
                <Badge variant={ESTADO_COLORS[cliente.peorEstado ?? 'valido']}>
                  {ESTADO_LABELS[cliente.peorEstado ?? 'valido']}
                </Badge>
                <svg
                  className={['w-4 h-4 text-[var(--cf-ink-3)] transition-transform shrink-0', isExpanded ? 'rotate-180' : ''].join(' ')}
                  fill="none" stroke="currentColor" viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {/* Detalle expandido + Editor inline */}
              {isExpanded && (
                <div className="border-t border-[var(--cf-border)] px-3.5 py-3.5 space-y-3">
                  {/* Arreglo de un toque cuando el archivo trae cuota/tasa deducible */}
                  {onCorregir && cliente.correcciones.map((c) => (
                    <button
                      key={c.indice}
                      type="button"
                      disabled={corrigiendo}
                      onClick={() => onCorregir(c.indice, { numeroCuotas: c.numeroCuotas, diasPlazo: '' })}
                      className="w-full text-left rounded-[10px] px-3 py-2.5 border border-[var(--cf-gold)] bg-[var(--cf-gold-tint)] disabled:opacity-50"
                    >
                      <span className="block text-[12px] font-semibold text-[var(--cf-ink)]">
                        {corrigiendo ? 'Revisando…' : `Usar ${c.numeroCuotas} cuotas de ${formatMoney(c.valorCuota)}`}
                      </span>
                      <span className="block text-[11px] text-[var(--cf-ink-2)] mt-0.5">
                        Total {formatMoney(c.total)}: es el {c.tasa} % que trae el archivo. Si tu cartulina dice otra cosa, corrige los campos abajo.
                      </span>
                    </button>
                  ))}

                  {/* Errores y advertencias generales */}
                  {cliente.errores.length > 0 && (
                    <div className="rounded-[10px] bg-[var(--cf-red-pill-bg)] border border-[color-mix(in_srgb,var(--cf-red-dark)_25%,transparent)] p-2.5 space-y-1">
                      {cliente.errores.map((e, i) => (
                        <p key={i} className="text-[11px] text-[var(--cf-red-dark)] flex items-start gap-1.5">
                          <svg className="w-3.5 h-3.5 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          <span>{e}</span>
                        </p>
                      ))}
                    </div>
                  )}

                  {cliente.advertencias.length > 0 && (
                    <div className="rounded-[10px] bg-[var(--cf-gold-tint)] border border-[var(--cf-gold-border)] p-2.5 space-y-1">
                      {cliente.advertencias.map((a, i) => (
                        <p key={i} className="text-[11px] text-[var(--cf-gold-text-2)] flex items-start gap-1.5">
                          <svg className="w-3.5 h-3.5 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01" />
                          </svg>
                          <span>{a}</span>
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Editores inline por cada fila de este cliente */}
                  {onCorregir ? (
                    <div className="space-y-2.5">
                      {cliente.filasCliente.map((fila) => (
                        <EditorFilaExcel
                          key={fila.indice}
                          fila={fila}
                          rutas={rutas}
                          corrigiendo={corrigiendo}
                          tieneOtroError={clientesConError.some((c) => c.key !== cliente.key)}
                          formatMoney={formatMoney}
                          onGuardar={(idx, cambios, irSig) =>
                            handleGuardarEdicion(idx, cambios, irSig, cliente.filasCliente.map((x) => x.indice))
                          }
                          onEliminar={onEliminarFila}
                        />
                      ))}
                    </div>
                  ) : (
                    cliente.prestamos.length > 0 && (
                      <div className="overflow-x-auto rounded-[8px] border border-[var(--cf-border)]">
                        <table className="w-full text-[11px]">
                          <thead>
                            <tr className="bg-[var(--cf-surface)]">
                              <th className="px-2 py-1.5 text-left text-[var(--cf-ink-3)] font-semibold">Capital</th>
                              <th className="px-2 py-1.5 text-left text-[var(--cf-ink-3)] font-semibold">Interés</th>
                              <th className="px-2 py-1.5 text-left text-[var(--cf-ink-3)] font-semibold">Cuotas</th>
                              <th className="px-2 py-1.5 text-left text-[var(--cf-ink-3)] font-semibold">Freq</th>
                              <th className="px-2 py-1.5 text-left text-[var(--cf-ink-3)] font-semibold">Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {cliente.prestamos.map((p, i) => (
                              <tr key={i} className="border-t border-[var(--cf-border)]">
                                <td className="px-2 py-1.5 text-[var(--cf-ink)] font-mono-display whitespace-nowrap">
                                  {formatMoney(p.monto)}
                                </td>
                                <td className="px-2 py-1.5 text-[var(--cf-ink-3)] whitespace-nowrap">{p.tasa}%</td>
                                <td className="px-2 py-1.5 text-[var(--cf-ink)] whitespace-nowrap">{p.cuotas}</td>
                                <td className="px-2 py-1.5 text-[var(--cf-ink-3)] whitespace-nowrap capitalize">{p.frecuencia}</td>
                                <td className="px-2 py-1.5 text-[var(--cf-gold-dark)] font-mono-display font-semibold whitespace-nowrap">
                                  {p.calculado ? formatMoney(p.calculado.totalAPagar) : '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Lo que se queda fuera, dicho antes de tocar el botón. */}
      {(resumen.filasConError > 0 || resumen.filasRepetidas > 0) && (
        <p className="text-[11px] text-[var(--cf-ink-3)] text-center">
          {[
            resumen.filasConError > 0 && `${resumen.filasConError} con error no se importan hasta corregirlas`,
            resumen.filasRepetidas > 0 && `${resumen.filasRepetidas} ya estaban y no se vuelven a crear`,
          ].filter(Boolean).join(' · ')}
        </p>
      )}

      {/* Acciones */}
      <div className="flex gap-3 pt-2">
        <button
          type="button"
          onClick={onVolver}
          className="flex-1 h-11 rounded-[12px] bg-[var(--cf-card)] border border-[var(--cf-border)] text-[var(--cf-ink)] text-sm font-medium transition-colors hover:bg-[var(--cf-fill)]"
        >
          Volver
        </button>
        <button
          type="button"
          onClick={handleConfirmar}
          disabled={aCrear.length === 0 || resumen.excedePlan || corrigiendo}
          className="flex-1 h-11 rounded-[12px] bg-[var(--cf-gold)] hover:bg-[var(--cf-gold-dark)] text-[#111215] text-sm font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {aCrear.length === 0
            ? 'Nada nuevo que importar'
            : `Importar ${clientesACrear} ${clientesACrear === 1 ? 'cliente' : 'clientes'}`}
        </button>
      </div>
    </div>
  )
}
