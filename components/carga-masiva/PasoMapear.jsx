'use client'

import { useState, useMemo, useEffect } from 'react'
import { detectarColumnas, corregirMapeoConDatos, inferirMapeoPorContenido, CAMPOS_LABELS, parsearNumero } from '@/lib/carga-masiva'
import { useCountry } from '@/hooks/useCountry'
import { MODOS_EN_ORDEN, etiquetaModo } from '@/lib/dinero/modos'

const CAMPOS_INTERNOS = Object.keys(CAMPOS_LABELS)
const MODOS_DISPONIBLES = MODOS_EN_ORDEN.filter((m) => m !== 'manual')
const FRECUENCIAS = [
  { id: 'diario', label: 'Diario' },
  { id: 'semanal', label: 'Semanal' },
  { id: 'quincenal', label: 'Quincenal' },
  { id: 'mensual', label: 'Mensual' },
]

export default function PasoMapear({
  headers,
  filas,
  onConfirmar,
  onVolver,
  sinCabeceras = false,
  onToggleSinCabeceras,
  hojas = [],
  hojaActiva = null,
  onCambiarHoja,
}) {
  const { formatMoney } = useCountry()
  const autoDeteccion = useMemo(() => {
    const det = detectarColumnas(headers)
    const corregido = corregirMapeoConDatos(det.mapeo, filas)
    const conInferidos = inferirMapeoPorContenido(headers, filas, corregido)
    return { ...det, mapeo: conInferidos }
  }, [headers, filas])

  const [mapeo, setMapeo] = useState(() => ({ ...autoDeteccion.mapeo }))
  const [multiplicador, setMultiplicador] = useState(1)

  // Resincronizar mapeo cuando cambia la hoja o el modo «sin cabeceras»
  useEffect(() => {
    setMapeo({ ...autoDeteccion.mapeo })
    setMultiplicador(1)
  }, [autoDeteccion])
  /* Reglas por defecto para columnas que no trae el Excel: se ponen UNA sola vez
     aquí y valen para todas las filas incompletas; después en «Revisar» cada
     préstamo se puede ajustar individualmente. */
  const [tasaParaTodos, setTasaParaTodos] = useState('20')
  const [frecuenciaParaTodos, setFrecuenciaParaTodos] = useState('diario')
  const [modoParaTodos, setModoParaTodos] = useState('fijo')
  const [cuotasParaTodos, setCuotasParaTodos] = useState('')
  const [fechaParaTodos, setFechaParaTodos] = useState('')

  const camposAsignados = useMemo(() => {
    const set = new Set()
    for (const campo of Object.values(mapeo)) {
      if (campo) set.add(campo)
    }
    return set
  }, [mapeo])

  const tieneMonto = camposAsignados.has('montoPrestado')
  const pideTasa = camposAsignados.has('montoPrestado') && !camposAsignados.has('tasaInteres')
  const pideFrecuencia = tieneMonto && !camposAsignados.has('frecuencia')
  const pideModo = tieneMonto && !camposAsignados.has('modoInteres')
  const pideCuotas = tieneMonto && !camposAsignados.has('numeroCuotas') && !camposAsignados.has('diasPlazo') && !camposAsignados.has('valorCuota')
  const pideFecha = tieneMonto && !camposAsignados.has('fechaInicio')
  const hayDefaults = pideTasa || pideFrecuencia || pideModo || pideCuotas || pideFecha

  const tieneNombre = camposAsignados.has('nombre')
  const tieneCedula = camposAsignados.has('cedula')
  const puedeAvanzar = tieneNombre || tieneCedula

  const previewFilas = filas.slice(0, 4)

  // Detectar si los montos parecen estar en una escala incorrecta
  const analisisMontos = useMemo(() => {
    const montoHeader = Object.entries(mapeo).find(([, c]) => c === 'montoPrestado')?.[0]
    if (!montoHeader) return null

    const valores = filas.map(f => parsearNumero(f[montoHeader])).filter(v => v > 0)
    if (valores.length === 0) return null

    valores.sort((a, b) => a - b)
    const mediana = valores[Math.floor(valores.length / 2)]

    if (mediana >= 20000) return null

    return { mediana, total: valores.length }
  }, [mapeo, filas])

  useEffect(() => {
    if (analisisMontos && multiplicador === 1) {
      setMultiplicador(1000)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analisisMontos])

  const handleCambiarMapeo = (header, nuevoCampo) => {
    setMapeo(prev => {
      const nuevo = { ...prev }
      if (!nuevoCampo) {
        delete nuevo[header]
        return nuevo
      }
      for (const [h, c] of Object.entries(nuevo)) {
        if (c === nuevoCampo && h !== header) {
          delete nuevo[h]
        }
      }
      nuevo[header] = nuevoCampo
      return nuevo
    })
  }

  const detectadas = Object.keys(mapeo).length
  const total = headers.length

  const enviar = () => {
    const opciones = {}
    if (pideTasa && tasaParaTodos !== '') opciones.tasaParaTodos = Number(String(tasaParaTodos).replace(',', '.'))
    if (pideFrecuencia && frecuenciaParaTodos) opciones.frecuenciaParaTodos = frecuenciaParaTodos
    if (pideModo && modoParaTodos) opciones.modoParaTodos = modoParaTodos
    if (pideCuotas && Number(cuotasParaTodos) > 0) opciones.cuotasParaTodos = Number(cuotasParaTodos)
    if (pideFecha && fechaParaTodos) opciones.fechaParaTodos = fechaParaTodos
    onConfirmar(mapeo, multiplicador, opciones)
  }

  return (
    <div className="space-y-4">
      {/* Selector de hoja cuando el Excel trae varias pestañas */}
      {hojas.length > 1 && onCambiarHoja && (
        <div
          className="rounded-[14px] p-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5"
          style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
        >
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold" style={{ color: 'var(--cf-ink)' }}>
              Este Excel tiene {hojas.length} hojas con datos
            </p>
            <p className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>
              Elegimos la que tiene más filas. Cambia si tus clientes están en otra pestaña.
            </p>
          </div>
          <select
            value={hojaActiva || ''}
            onChange={(e) => onCambiarHoja(e.target.value)}
            className="h-9 px-3 rounded-[10px] border text-xs font-semibold focus:outline-none focus:border-[var(--cf-gold)]"
            style={{ background: 'var(--cf-surface)', borderColor: 'var(--cf-border-strong)', color: 'var(--cf-ink)' }}
          >
            {hojas.map((h) => (
              <option key={h.nombre} value={h.nombre}>
                {h.nombre} ({h.filas.length} filas)
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Aviso / interruptor cuando el archivo no trae fila de títulos */}
      {onToggleSinCabeceras && (
        <div
          className="rounded-[12px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
          style={{
            background: sinCabeceras ? 'var(--cf-gold-tint)' : 'var(--cf-card)',
            border: `1px solid ${sinCabeceras ? 'var(--cf-gold-border)' : 'var(--cf-border)'}`,
          }}
        >
          <span className="text-xs" style={{ color: sinCabeceras ? 'var(--cf-ink)' : 'var(--cf-ink-2)' }}>
            {sinCabeceras
              ? 'No detectamos fila de títulos: incluimos la fila 1 como cliente y dedujimos las columnas.'
              : '¿Tu archivo no tiene fila de títulos y la fila 1 ya es un cliente?'}
          </span>
          <button
            type="button"
            onClick={onToggleSinCabeceras}
            className="text-xs font-bold underline underline-offset-2"
            style={{ color: 'var(--cf-ink)' }}
          >
            {sinCabeceras ? 'Usar fila 1 como títulos' : 'Incluir fila 1 como cliente'}
          </button>
        </div>
      )}

      {/* Resumen de detección */}
      <div
        className="rounded-[16px] p-4 flex items-start gap-3"
        style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
      >
        <div
          className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 mt-0.5"
          style={detectadas >= 2
            ? { background: 'var(--cf-green-pill-bg)', color: 'var(--cf-green-dark)' }
            : { background: 'var(--cf-gold-tint)', color: 'var(--cf-gold-text)' }}
        >
          {detectadas >= 2 ? (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M5 13l4 4L19 7" />
            </svg>
          ) : (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold" style={{ color: 'var(--cf-ink)' }}>
            {detectadas >= 2
              ? `Detectamos ${detectadas} de ${total} columnas`
              : 'Asigna las columnas de tu archivo'}
          </p>
          <p className="text-xs mt-0.5 leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
            Revisa que cada columna corresponda al campo correcto. En el siguiente paso podrás editar cliente por cliente.
          </p>
        </div>
      </div>

      {/* Mapeo de columnas */}
      <div className="space-y-2">
        <p className="text-[11px] font-bold uppercase tracking-wider px-1" style={{ color: 'var(--cf-ink-3)' }}>
          Columnas de tu archivo ({filas.length} filas)
        </p>
        {headers.map((header) => {
          const campoAsignado = mapeo[header] || ''
          const valorEjemplo = previewFilas.find(f => String(f[header] || '').trim())
          const ejemplo = valorEjemplo ? String(valorEjemplo[header]).slice(0, 34) : ''

          return (
            <div
              key={header}
              className="rounded-[12px] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2"
              style={{
                background: 'var(--cf-card)',
                border: `1px solid ${campoAsignado ? 'color-mix(in srgb, var(--cf-gold) 45%, var(--cf-border))' : 'var(--cf-border)'}`,
              }}
            >
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold leading-snug" style={{ color: 'var(--cf-ink)' }}>
                  {header}
                </p>
                {ejemplo && (
                  <p className="text-[11px] truncate mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>
                    ej: {ejemplo}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 sm:shrink-0">
                <svg className="w-4 h-4 shrink-0" style={{ color: 'var(--cf-ink-3)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
                <select
                  value={campoAsignado}
                  onChange={(e) => handleCambiarMapeo(header, e.target.value)}
                  className="flex-1 sm:flex-none sm:w-[200px] min-w-0 h-9 px-2.5 rounded-[10px] border text-[12px] font-semibold focus:outline-none focus:border-[var(--cf-gold)] transition-colors"
                  style={campoAsignado
                    ? { background: '#141519', borderColor: 'rgba(245,197,24,0.4)', color: '#F5C518' }
                    : { background: 'var(--cf-fill)', borderColor: 'var(--cf-border)', color: 'var(--cf-ink-2)' }}
                >
                  <option value="">— Ignorar —</option>
                  {CAMPOS_INTERNOS.map(campo => (
                    <option key={campo} value={campo} disabled={camposAsignados.has(campo) && mapeo[header] !== campo}>
                      {CAMPOS_LABELS[campo]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )
        })}
      </div>

      {/* Alerta de escala de montos */}
      {analisisMontos && (
        <div
          className="rounded-[16px] p-4 space-y-3"
          style={{ background: '#141519', border: '1px solid rgba(245,197,24,0.35)' }}
        >
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0" style={{ background: 'rgba(245,197,24,0.16)', color: '#F5C518' }}>
              <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold" style={{ color: '#FFFFFF' }}>
                Los montos parecen estar en miles
              </p>
              <p className="text-xs mt-0.5 leading-snug" style={{ color: 'rgba(255,255,255,0.72)' }}>
                El capital típico en tu archivo dice {formatMoney(analisisMontos.mediana)}. Elige cómo escalarlo:
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { val: 1, label: 'Tal cual', desc: formatMoney(analisisMontos.mediana) },
              { val: 100, label: '× 100', desc: formatMoney(analisisMontos.mediana * 100) },
              { val: 1000, label: '× 1.000', desc: formatMoney(analisisMontos.mediana * 1000) },
              { val: 1000000, label: '× 1.000.000', desc: formatMoney(analisisMontos.mediana * 1000000) },
            ].map(opt => {
              const sel = multiplicador === opt.val
              return (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setMultiplicador(opt.val)}
                  className="rounded-[10px] px-2 py-2.5 text-center transition-all"
                  style={sel
                    ? { background: '#F5C518', color: '#141519', border: '1px solid #F5C518' }
                    : { background: 'rgba(255,255,255,0.07)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.14)' }}
                >
                  <p className="text-sm font-extrabold">{opt.label}</p>
                  <p className="text-[10.5px] mt-0.5" style={{ opacity: sel ? 0.85 : 0.7 }}>{opt.desc}</p>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Defaults globales para columnas que el archivo NO trae */}
      {hayDefaults && (
        <div
          className="rounded-[16px] overflow-hidden"
          style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
        >
          <div className="px-4 py-3" style={{ background: '#141519', borderBottom: '1px solid rgba(245,197,24,0.2)' }}>
            <p className="text-[13.5px] font-bold" style={{ color: '#FFFFFF' }}>
              Valores por defecto para lo que falta en tu archivo
            </p>
            <p className="text-[11.5px] mt-0.5" style={{ color: 'rgba(255,255,255,0.68)' }}>
              Se aplican a todas las filas que no traigan ese dato. Luego podrás cambiar cada préstamo uno por uno.
            </p>
          </div>
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {pideTasa && (
              <label className="block">
                <span className="block text-[12px] font-bold mb-1" style={{ color: 'var(--cf-ink-2)' }}>Tasa de interés (%)</span>
                <input
                  type="text" inputMode="decimal" value={tasaParaTodos}
                  onChange={(e) => setTasaParaTodos(e.target.value.replace(/[^\d.,]/g, ''))}
                  placeholder="20"
                  className="w-full h-10 rounded-[10px] border px-3 text-sm font-semibold focus:outline-none focus:border-[var(--cf-gold)]"
                  style={{ background: 'var(--cf-fill)', borderColor: 'var(--cf-border-strong)', color: 'var(--cf-ink)' }}
                />
              </label>
            )}
            {pideModo && (
              <label className="block">
                <span className="block text-[12px] font-bold mb-1" style={{ color: 'var(--cf-ink-2)' }}>Cómo se cobra el interés</span>
                <select
                  value={modoParaTodos}
                  onChange={(e) => setModoParaTodos(e.target.value)}
                  className="w-full h-10 rounded-[10px] border px-3 text-sm font-semibold focus:outline-none focus:border-[var(--cf-gold)]"
                  style={{ background: 'var(--cf-fill)', borderColor: 'var(--cf-border-strong)', color: 'var(--cf-ink)' }}
                >
                  {MODOS_DISPONIBLES.map((m) => (
                    <option key={m} value={m}>{etiquetaModo(m)}</option>
                  ))}
                </select>
              </label>
            )}
            {pideFrecuencia && (
              <label className="block">
                <span className="block text-[12px] font-bold mb-1" style={{ color: 'var(--cf-ink-2)' }}>Frecuencia de cobro</span>
                <select
                  value={frecuenciaParaTodos}
                  onChange={(e) => setFrecuenciaParaTodos(e.target.value)}
                  className="w-full h-10 rounded-[10px] border px-3 text-sm font-semibold focus:outline-none focus:border-[var(--cf-gold)]"
                  style={{ background: 'var(--cf-fill)', borderColor: 'var(--cf-border-strong)', color: 'var(--cf-ink)' }}
                >
                  {FRECUENCIAS.map((f) => (
                    <option key={f.id} value={f.id}>{f.label}</option>
                  ))}
                </select>
              </label>
            )}
            {pideCuotas && (
              <label className="block">
                <span className="block text-[12px] font-bold mb-1" style={{ color: 'var(--cf-ink-2)' }}>Número de cuotas por defecto</span>
                <input
                  type="text" inputMode="numeric" value={cuotasParaTodos}
                  onChange={(e) => setCuotasParaTodos(e.target.value.replace(/\D/g, ''))}
                  placeholder="Ej: 30 (opcional)"
                  className="w-full h-10 rounded-[10px] border px-3 text-sm font-semibold focus:outline-none focus:border-[var(--cf-gold)]"
                  style={{ background: 'var(--cf-fill)', borderColor: 'var(--cf-border-strong)', color: 'var(--cf-ink)' }}
                />
              </label>
            )}
            {pideFecha && (
              <label className="block sm:col-span-2">
                <span className="block text-[12px] font-bold mb-1" style={{ color: 'var(--cf-ink-2)' }}>Fecha de inicio por defecto (opcional)</span>
                <input
                  type="date" value={fechaParaTodos}
                  onChange={(e) => setFechaParaTodos(e.target.value)}
                  className="w-full h-10 rounded-[10px] border px-3 text-sm font-semibold focus:outline-none focus:border-[var(--cf-gold)]"
                  style={{ background: 'var(--cf-fill)', borderColor: 'var(--cf-border-strong)', color: 'var(--cf-ink)' }}
                />
                <span className="block text-[11px] mt-1" style={{ color: 'var(--cf-ink-3)' }}>
                  Si cada préstamo inició en distinta fecha, déjalo vacío y lo pones fila por fila en el siguiente paso.
                </span>
              </label>
            )}
          </div>
        </div>
      )}

      {/* Preview de datos */}
      {puedeAvanzar && previewFilas.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider px-1" style={{ color: 'var(--cf-ink-3)' }}>
            Vista previa ({previewFilas.length} de {filas.length} filas)
          </p>
          <div className="overflow-x-auto rounded-[12px] border" style={{ borderColor: 'var(--cf-border)', background: 'var(--cf-card)' }}>
            <table className="w-full text-[11.5px]">
              <thead>
                <tr style={{ background: 'var(--cf-fill)' }}>
                  {Object.entries(mapeo).filter(([, c]) => c).map(([, campo]) => (
                    <th key={campo} className="px-2.5 py-2 text-left font-bold whitespace-nowrap" style={{ color: 'var(--cf-ink-2)' }}>
                      {CAMPOS_LABELS[campo]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewFilas.map((fila, i) => (
                  <tr key={i} className="border-t" style={{ borderColor: 'var(--cf-border)' }}>
                    {Object.entries(mapeo).filter(([, c]) => c).map(([headerOrig, campo]) => {
                      const identifica = ['nombre', 'cedula', 'telefono', 'direccion'].includes(campo)
                      let val = (identifica ? String(fila[headerOrig] ?? '') : String(fila[headerOrig] ?? '').slice(0, 25)) || '—'
                      const esMonetario = ['montoPrestado', 'saldoActual', 'abonadoHasta', 'valorCuota'].includes(campo)
                      if (esMonetario && multiplicador > 1 && val !== '—') {
                        const num = parsearNumero(fila[headerOrig])
                        if (num > 0) val = formatMoney(num * multiplicador)
                      }
                      return (
                        <td
                          key={headerOrig}
                          className={identifica ? 'px-2.5 py-2 min-w-[140px] break-words' : 'px-2.5 py-2 whitespace-nowrap max-w-[130px] truncate'}
                          style={{ color: 'var(--cf-ink)' }}
                        >
                          {val}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!puedeAvanzar && (
        <div
          className="flex items-center gap-2 text-xs font-semibold rounded-[12px] px-4 py-3"
          style={{ background: 'var(--cf-red-pill-bg)', border: '1px solid var(--cf-red-pill-border)', color: 'var(--cf-red-dark)' }}
        >
          Asigna al menos la columna de Nombre o Cédula para poder continuar.
        </div>
      )}

      {/* Acciones */}
      <div className="flex gap-3 pt-2">
        <button
          type="button"
          onClick={onVolver}
          className="flex-1 h-12 rounded-[12px] text-sm font-semibold transition-colors hover:bg-[var(--cf-fill)]"
          style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)', color: 'var(--cf-ink)' }}
        >
          Volver
        </button>
        <button
          type="button"
          onClick={enviar}
          disabled={!puedeAvanzar}
          className="flex-1 h-12 rounded-[12px] text-sm font-bold transition-opacity hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ background: '#F5C518', color: '#141519' }}
        >
          Revisar y editar filas →
        </button>
      </div>
    </div>
  )
}
