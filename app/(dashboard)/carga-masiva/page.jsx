'use client'

import { useState, useEffect } from 'react'
import { useCabecera } from '@/components/armazon/Armazon'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { aplicarMapeo, parsearNumero, extraerTablaDeMatriz } from '@/lib/carga-masiva'
import PasoSubir from '@/components/carga-masiva/PasoSubir'
import PasoMapear from '@/components/carga-masiva/PasoMapear'
import PasoRevisar from '@/components/carga-masiva/PasoRevisar'
import PasoConfirmar from '@/components/carga-masiva/PasoConfirmar'

const PASOS = [
  { num: 1, label: 'Subir' },
  { num: 2, label: 'Columnas' },
  { num: 3, label: 'Revisar' },
  { num: 4, label: 'Importar' },
]

/** Valida las filas en el servidor. Devuelve `{ filas, resumen, rutas }` o `{ error }`. */
async function validar(filas) {
  const res = await fetch('/api/carga-masiva/validar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filas }),
  })
  const data = await res.json()
  if (!res.ok) return { error: data.error || 'Error al validar' }
  return data
}

export default function CargaMasivaPage() {
  const router = useRouter()
  const { esOwner, organizationId, loading: authLoading } = useAuth()

  const [paso, setPaso] = useState(1)
  const [validando, setValidando] = useState(false)
  const [error, setError] = useState('')

  // ── ESTO VA ANTES QUE `useCabecera`, NO DESPUES ──
  // La pantalla no abria: «Cannot access 'handleVolver' before initialization».
  // El hook estaba en la PRIMERA linea del componente pasandole esta funcion,
  // que se declaraba noventa lineas mas abajo con `const`. Un `const` no se
  // puede leer antes de su linea, asi que la pantalla entera caia a la frontera
  // de error — importar el Excel era imposible.
  //
  // Es la misma forma que el «Cannot access 'O'» de produccion: una referencia
  // que sube mas arriba que su declaracion. Y no la caza ninguna prueba.
  const handleVolver = () => {
    if (paso === 3 && planilla) { setPlanilla(null); setPaso(1); return }
    if (paso === 1) {
      router.back()
    } else {
      setError('')
      setPaso((p) => p - 1)
    }
  }

  useCabecera({
    titulo: 'Importar clientes',
    subtitulo: 'Sube tu Excel o CSV y el sistema detecta las columnas',
    onVolver: handleVolver,
  })

  const [headersCrudos, setHeadersCrudos] = useState([])
  const [filasCrudas, setFilasCrudas] = useState([])
  const [sinCabeceras, setSinCabeceras] = useState(false)
  const [matrizLimpia, setMatrizLimpia] = useState([])
  const [hojasExcel, setHojasExcel] = useState([])
  const [hojaActiva, setHojaActiva] = useState(null)
  const [planilla, setPlanilla] = useState(null)   // { ruta, fechaCorte, filas } cuando vino de un PDF

  const [filasValidadas, setFilasValidadas] = useState([])
  const [resumen, setResumen] = useState(null)
  const [rutas, setRutas] = useState([])

  const [datosImportar, setDatosImportar] = useState(null)
  /* Las filas YA MAPEADAS que se mandaron a validar. Se guardan para poder
     corregir cualquier fila desde la revisión y volver a validar, sin que el
     prestamista tenga que editar el Excel y subirlo otra vez —que es justo
     cuando se arriesgaba a importar dos veces lo mismo—. */
  const [filasMapeadas, setFilasMapeadas] = useState([])
  const [corrigiendo, setCorrigiendo] = useState(false)
  const [borrador, setBorrador] = useState(null)

  const claveBorrador = organizationId ? `cf:carga-masiva:borrador:${organizationId}` : null

  useEffect(() => {
    if (!authLoading && !esOwner) router.replace('/dashboard')
  }, [authLoading, esOwner, router])

  // Cargar borrador local si el usuario salió a mitad de la revisión
  useEffect(() => {
    if (!claveBorrador || typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem(claveBorrador)
      if (!raw) return
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed?.filasMapeadas) && parsed.filasMapeadas.length > 0) {
        setBorrador(parsed)
      }
    } catch { /* ignorar borrador dañado */ }
  }, [claveBorrador])

  // Guardar borrador local automáticamente mientras se revisa en paso 3
  useEffect(() => {
    if (!claveBorrador || typeof window === 'undefined') return
    if (paso === 3 && filasMapeadas.length > 0) {
      try {
        window.localStorage.setItem(claveBorrador, JSON.stringify({
          filasMapeadas,
          planilla,
          guardadoEn: Date.now(),
        }))
      } catch { /* cuota llena */ }
    }
  }, [claveBorrador, paso, filasMapeadas, planilla])

  const limpiarBorrador = () => {
    setBorrador(null)
    if (claveBorrador && typeof window !== 'undefined') {
      try { window.localStorage.removeItem(claveBorrador) } catch { /* noop */ }
    }
  }

  const handleRetomarBorrador = async () => {
    if (!borrador?.filasMapeadas?.length) return
    setValidando(true)
    setError('')
    setDatosImportar(null)
    try {
      const data = await validar(borrador.filasMapeadas)
      if (data.error) { setError(data.error); return }
      setPlanilla(borrador.planilla || null)
      setFilasMapeadas(borrador.filasMapeadas)
      setFilasValidadas(data.filas)
      setResumen(data.resumen)
      setRutas(data.rutas)
      setBorrador(null)
      setPaso(3)
    } catch {
      setError('Error de conexión al retomar el borrador.')
    } finally {
      setValidando(false)
    }
  }

  const handleDatosCrudos = ({ headers, filas, sinCabeceras: sc = false, matrizLimpia: ml = [], hojas = [], hojaActiva: ha = null }) => {
    setHeadersCrudos(headers)
    setFilasCrudas(filas)
    setSinCabeceras(sc)
    setMatrizLimpia(ml)
    setHojasExcel(hojas)
    setHojaActiva(ha)
    setError('')
    setPaso(2)
  }

  const handleToggleSinCabeceras = () => {
    if (!matrizLimpia.length) return
    const next = !sinCabeceras
    const tabla = extraerTablaDeMatriz(matrizLimpia, { forzarSinCabeceras: next })
    setHeadersCrudos(tabla.headers)
    setFilasCrudas(tabla.filas)
    setSinCabeceras(tabla.sinCabeceras)
  }

  const handleCambiarHoja = (nombreHoja) => {
    const hoja = hojasExcel.find((h) => h.nombre === nombreHoja)
    if (!hoja) return
    setHojaActiva(hoja.nombre)
    setHeadersCrudos(hoja.headers)
    setFilasCrudas(hoja.filas)
    setSinCabeceras(hoja.sinCabeceras)
    setMatrizLimpia(hoja.matrizLimpia || [])
  }

  /* La planilla de Crossbox (PDF) ya viene con sus campos: se salta «Columnas» y
     va directo a validar. */
  const handlePlanilla = async (pl) => {
    setValidando(true)
    setError('')
    // Un archivo nuevo no puede heredar la ruta ni el «no cobro los domingos»
    // de una importación anterior: ver el comentario de `inicial` en PasoRevisar.
    setDatosImportar(null)
    try {
      const data = await validar(pl.filas)
      if (data.error) { setError(data.error); return }
      setPlanilla({ ruta: pl.ruta, fechaCorte: pl.fechaCorte, filas: pl.filas.length })
      setFilasMapeadas(pl.filas)
      setFilasValidadas(data.filas)
      setResumen(data.resumen)
      setRutas(data.rutas)
      setPaso(3)
    } catch {
      setError('Error de conexión. Intenta de nuevo.')
    } finally {
      setValidando(false)
    }
  }

  const handleMapeoConfirmado = async (
    mapeo,
    multiplicador = 1,
    {
      tasaParaTodos = null,
      modoParaTodos = null,
      frecuenciaParaTodos = null,
      cuotasParaTodos = null,
      fechaParaTodos = null,
    } = {}
  ) => {
    setValidando(true)
    setError('')
    // Mismo motivo que en handlePlanilla: datos nuevos, elecciones nuevas.
    setDatosImportar(null)
    try {
      const filasNormalizadas = aplicarMapeo(filasCrudas, mapeo)

      if (multiplicador > 1) {
        for (const fila of filasNormalizadas) {
          if (fila.montoPrestado) fila.montoPrestado = parsearNumero(fila.montoPrestado) * multiplicador
          if (fila.saldoActual) fila.saldoActual = parsearNumero(fila.saldoActual) * multiplicador
          if (fila.abonadoHasta) fila.abonadoHasta = parsearNumero(fila.abonadoHasta) * multiplicador
          if (fila.valorCuota) fila.valorCuota = parsearNumero(fila.valorCuota) * multiplicador
        }
      }

      // La tasa que se puso una vez para los que no la traen (PasoMapear).
      if (Number.isFinite(tasaParaTodos) && tasaParaTodos >= 0) {
        for (const fila of filasNormalizadas) {
          if (fila.tasaInteres == null || String(fila.tasaInteres).trim() === '') fila.tasaInteres = tasaParaTodos
        }
      }

      // Resto de valores por defecto elegidos en PasoMapear para filas donde falte la columna.
      for (const fila of filasNormalizadas) {
        if (modoParaTodos && (!fila.modoInteres || String(fila.modoInteres).trim() === '')) {
          fila.modoInteres = modoParaTodos
        }
        if (frecuenciaParaTodos && (!fila.frecuencia || String(fila.frecuencia).trim() === '')) {
          fila.frecuencia = frecuenciaParaTodos
        }
        if (
          Number.isFinite(cuotasParaTodos) && cuotasParaTodos > 0 &&
          (!fila.numeroCuotas || String(fila.numeroCuotas).trim() === '') &&
          (!fila.diasPlazo || String(fila.diasPlazo).trim() === '')
        ) {
          fila.numeroCuotas = cuotasParaTodos
        }
        if (fechaParaTodos && (!fila.fechaInicio || String(fila.fechaInicio).trim() === '')) {
          fila.fechaInicio = fechaParaTodos
        }
      }

      if (filasNormalizadas.length === 0) {
        setError('No se encontraron filas con datos de nombre o cédula después de aplicar el mapeo')
        setValidando(false)
        return
      }

      const data = await validar(filasNormalizadas)
      if (data.error) {
        setError(data.error)
        setValidando(false)
        return
      }
      setFilasMapeadas(filasNormalizadas)
      setFilasValidadas(data.filas)
      setResumen(data.resumen)
      setRutas(data.rutas)
      setPaso(3)
    } catch {
      setError('Error de conexión. Intenta de nuevo.')
    } finally {
      setValidando(false)
    }
  }

  /* Corregir UNA fila desde la revisión y volver a validar TODO con el mismo
     servidor: así el resumen, los totales y el abono previo salen de la misma
     cuenta que si el archivo hubiera venido bien. Si el cliente tiene varias
     filas (varios préstamos), los datos de persona se propagan a sus filas
     hermanas para no partirlo en dos clientes distintos. */
  const handleCorregir = async (indice, cambios, indicesHermanos = null) => {
    setCorrigiendo(true)
    setError('')
    try {
      const CAMPOS_PERSONA = ['nombre', 'cedula', 'telefono', 'direccion', 'referencia']
      const cambiosPersona = {}
      for (const k of CAMPOS_PERSONA) {
        if (Object.prototype.hasOwnProperty.call(cambios, k)) cambiosPersona[k] = cambios[k]
      }
      const hermanos = Array.isArray(indicesHermanos) && indicesHermanos.length > 1
        ? new Set(indicesHermanos)
        : null
      const nuevas = filasMapeadas.map((f, i) => {
        if (i === indice) return { ...f, ...cambios }
        if (hermanos?.has(i) && Object.keys(cambiosPersona).length > 0) {
          return { ...f, ...cambiosPersona }
        }
        return f
      })
      const data = await validar(nuevas)
      if (data.error) { setError(data.error); return }
      setFilasMapeadas(nuevas)
      setFilasValidadas(data.filas)
      setResumen(data.resumen)
    } catch {
      setError('Error de conexión. Intenta de nuevo.')
    } finally {
      setCorrigiendo(false)
    }
  }

  const handleEliminarFila = async (indice) => {
    setCorrigiendo(true)
    setError('')
    try {
      const nuevas = filasMapeadas.filter((_, i) => i !== indice)
      if (nuevas.length === 0) {
        limpiarBorrador()
        handleReiniciar()
        return
      }
      const data = await validar(nuevas)
      if (data.error) { setError(data.error); return }
      setFilasMapeadas(nuevas)
      setFilasValidadas(data.filas)
      setResumen(data.resumen)
    } catch {
      setError('Error de conexión. Intenta de nuevo.')
    } finally {
      setCorrigiendo(false)
    }
  }

  const handleConfirmar = (datos) => {
    setDatosImportar(datos)
    setPaso(4)
  }

  const handleReiniciar = () => {
    limpiarBorrador()
    setPaso(1)
    setHeadersCrudos([])
    setFilasCrudas([])
    setPlanilla(null)
    setFilasValidadas([])
    setResumen(null)
    setRutas([])
    setDatosImportar(null)
    setFilasMapeadas([])
    setError('')
  }

  if (authLoading) return null
  if (!esOwner) return null

  // En PC sube de 576px a 896: los pasos de arriba dejan de amontonarse y la
  // tabla de filas —el paso «Revisar»— cabe sin scroll horizontal, que es lo
  // que la lámina T01-07 pide para 1440.
  return (
    <div className="max-w-xl lg:max-w-4xl mx-auto pb-8">
      {/* Indicador de pasos */}
      <div className="flex items-center gap-1.5 mb-6">
        {PASOS.map((p, i) => (
          <div key={p.num} className="flex items-center gap-1.5 flex-1">
            <div className={[
              'w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors',
              paso >= p.num
                ? 'bg-[var(--cf-gold)] text-[#111215]'
                : 'bg-[var(--cf-fill)] text-[var(--cf-ink-3)]',
            ].join(' ')}>
              {paso > p.num ? (
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
              ) : p.num}
            </div>
            <span className={[
              'text-[11px] font-medium hidden sm:block',
              paso >= p.num ? 'text-[var(--cf-ink)]' : 'text-[var(--cf-ink-3)]',
            ].join(' ')}>
              {p.label}
            </span>
            {i < PASOS.length - 1 && (
              <div className={[
                'flex-1 h-[2px] rounded-full',
                paso > p.num ? 'bg-[var(--cf-gold)]' : 'bg-[var(--cf-fill)]',
              ].join(' ')} />
            )}
          </div>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-[var(--cf-red-pill-bg)] border border-[color-mix(in_srgb,var(--cf-red-dark)_30%,transparent)] text-[var(--cf-red-dark)] text-sm rounded-[12px] px-4 py-3 mb-4">
          {error}
        </div>
      )}

      {validando && (
        <div className="flex items-center justify-center gap-2 py-12">
          <svg className="animate-spin w-5 h-5 text-[var(--cf-gold)]" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <span className="text-sm text-[var(--cf-ink-3)]">Validando datos...</span>
        </div>
      )}

      {!validando && paso === 1 && (
        <div className="space-y-4">
          {borrador && (
            <div
              className="rounded-[16px] p-4 space-y-3"
              style={{ background: '#141519', border: '1px solid rgba(245,197,24,0.45)' }}
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color: '#F5C518' }}>
                  Borrador guardado
                </p>
                <p className="text-sm font-bold mt-0.5" style={{ color: '#FFFFFF' }}>
                  Tienes {borrador.filasMapeadas.length} {borrador.filasMapeadas.length === 1 ? 'fila lista' : 'filas listas'} sin importar
                </p>
                <p className="text-xs mt-0.5" style={{ color: '#A3A7B3' }}>
                  Retoma justo donde ibas sin volver a subir ni mapear el archivo.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRetomarBorrador}
                  className="flex-1 h-10 rounded-[10px] text-xs font-bold transition-colors"
                  style={{ background: '#F5C518', color: '#111215' }}
                >
                  Retomar donde iba
                </button>
                <button
                  type="button"
                  onClick={limpiarBorrador}
                  className="h-10 px-3.5 rounded-[10px] text-xs font-semibold transition-colors"
                  style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.16)', color: '#D4D7DF' }}
                >
                  Descartar
                </button>
              </div>
            </div>
          )}
          <PasoSubir onDatos={handleDatosCrudos} onPlanilla={handlePlanilla} />
        </div>
      )}

      {!validando && paso === 2 && headersCrudos.length > 0 && (
        <PasoMapear
          headers={headersCrudos}
          filas={filasCrudas}
          sinCabeceras={sinCabeceras}
          onToggleSinCabeceras={matrizLimpia.length > 0 ? handleToggleSinCabeceras : undefined}
          hojas={hojasExcel}
          hojaActiva={hojaActiva}
          onCambiarHoja={hojasExcel.length > 1 ? handleCambiarHoja : undefined}
          onConfirmar={handleMapeoConfirmado}
          onVolver={handleVolver}
        />
      )}

      {!validando && paso === 3 && resumen && (
        <PasoRevisar
          filas={filasValidadas}
          resumen={resumen}
          rutas={rutas}
          onConfirmar={handleConfirmar}
          onVolver={handleVolver}
          onCorregir={handleCorregir}
          onEliminarFila={handleEliminarFila}
          corrigiendo={corrigiendo}
          planilla={planilla}
          /* Volver desde «Importar» (paso 4) remonta PasoRevisar: sin esto sus
             useState arrancan de nuevo y deshacen en silencio lo que el dueño
             ya había elegido (una casilla de cuenta entera, no solo de esta
             importación). Ver el comentario de `inicial` en PasoRevisar. */
          inicial={datosImportar}
        />
      )}

      {!validando && paso === 4 && datosImportar && (
        <PasoConfirmar
          datosImportar={datosImportar}
          onVolver={handleVolver}
          onReiniciar={handleReiniciar}
          onExito={limpiarBorrador}
        />
      )}
    </div>
  )
}
