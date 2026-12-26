'use client'

import { useState, useRef } from 'react'
import { Button } from '@/components/ui/Button'
import { ACCEPT_CARTERA, AVISO_HOJA_DE_GOOGLE, esPdf } from '@/lib/archivos-tabla'
import { textoDelCsv, extraerTablaDeMatriz } from '@/lib/carga-masiva'

export default function PasoSubir({ onDatos, onPlanilla, borrador = null, onRetomarBorrador, onDescartarBorrador }) {
  const [modo, setModo] = useState('archivo')
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)
  const fileRef = useRef(null)

  const handleArchivo = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError('')
    setCargando(true)

    // La «Planilla Recaudador» de Crossbox en PDF: la lee el servidor.
    if (esPdf(file)) {
      try {
        const form = new FormData()
        form.append('archivo', file)
        const res = await fetch('/api/carga-masiva/leer-pdf', { method: 'POST', body: form })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) { setError(data.error || 'No pudimos leer el PDF.'); return }
        onPlanilla(data.planilla)
      } catch {
        setError('Error de conexión. Intenta de nuevo.')
      } finally {
        setCargando(false)
        if (fileRef.current) fileRef.current.value = ''
      }
      return
    }

    try {
      const xlsxMod = await import('xlsx')
      const XLSX = xlsxMod.default ?? xlsxMod
      const data = await file.arrayBuffer()
      /* ⚠ UN CSV SE LEE COMO TEXTO (DETALLES-CARTERA #3 y #4). */
      const esCsv = /\.(csv|txt)$/i.test(file.name || '') || /text\/(csv|plain)/i.test(file.type || '')
      const wb = esCsv
        ? XLSX.read(textoDelCsv(data), { type: 'string', raw: true })
        : XLSX.read(data, { type: 'array' })

      // Soportar libros con múltiples hojas: elegir automáticamente la hoja con más datos
      // y entregar todas para poder cambiar de hoja desde PasoMapear.
      const hojas = wb.SheetNames.map((nombre) => {
        const ws = wb.Sheets[nombre]
        const matriz = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' })
        const tabla = extraerTablaDeMatriz(matriz)
        return { nombre, ...tabla }
      }).filter((h) => h.filas.length > 0)

      if (hojas.length === 0) {
        setError('El archivo está vacío o no tiene datos')
        return
      }

      const mejor = hojas.reduce((best, cur) => (cur.filas.length > best.filas.length ? cur : best), hojas[0])

      if (mejor.filas.length > 500) {
        setError('Máximo 500 filas. Tu archivo tiene ' + mejor.filas.length)
        return
      }
      if (mejor.headers.length === 0) {
        setError('No se encontraron columnas en el archivo')
        return
      }

      onDatos({
        headers: mejor.headers,
        filas: mejor.filas,
        sinCabeceras: mejor.sinCabeceras,
        matrizLimpia: mejor.matrizLimpia,
        hojas,
        hojaActiva: mejor.nombre,
      })
    } catch (err) {
      console.error('[CargaMasiva] Error al leer archivo:', err)
      setError('Error al leer el archivo: ' + (err?.message || 'formato no válido'))
    } finally {
      setCargando(false)
    }
  }

  const handlePegar = () => {
    setError('')
    if (!texto.trim()) {
      setError('Pega los datos primero')
      return
    }
    const lineas = texto.trim().split('\n').filter(l => l.trim())
    if (lineas.length < 1) {
      setError('Pega al menos una fila con datos')
      return
    }

    const sep = lineas[0].includes('\t') ? '\t' : lineas[0].includes(';') ? ';' : ','
    const matriz = lineas.map((linea) => linea.split(sep).map((c) => c.trim()))
    const { headers, filas, sinCabeceras, matrizLimpia } = extraerTablaDeMatriz(matriz)

    if (headers.length === 0) {
      setError('No se encontraron columnas en los datos pegados')
      return
    }
    if (filas.length === 0) {
      setError('No se encontraron filas con datos')
      return
    }
    if (filas.length > 500) {
      setError('Máximo 500 filas. Tienes ' + filas.length)
      return
    }

    onDatos({ headers, filas, sinCabeceras, matrizLimpia, hojas: [], hojaActiva: null })
  }

  return (
    <div className="space-y-4">
      {/* Borrador guardado de una revisión previa */}
      {borrador && borrador.filas?.length > 0 && (
        <div
          role="status"
          className="rounded-[16px] p-4 space-y-3"
          style={{ background: '#141519', border: '1px solid rgba(245,197,24,0.38)' }}
        >
          <div>
            <span
              className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-[6px] mb-1.5"
              style={{ background: 'rgba(245,197,24,0.16)', color: '#F5C518' }}
            >
              Borrador guardado
            </span>
            <p className="text-[15px] font-bold leading-snug" style={{ color: '#FFFFFF' }}>
              Tienes una importación sin terminar ({borrador.filas.length} {borrador.filas.length === 1 ? 'fila' : 'filas'})
            </p>
            <p className="text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.68)' }}>
              Sigue revisando y corrigiendo donde quedaste sin volver a subir el archivo.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onRetomarBorrador}
              className="flex-1 h-10 rounded-[10px] text-xs font-bold transition-opacity hover:opacity-90"
              style={{ background: '#F5C518', color: '#141519' }}
            >
              Seguir donde iba
            </button>
            <button
              type="button"
              onClick={onDescartarBorrador}
              className="h-10 px-3.5 rounded-[10px] text-xs font-semibold"
              style={{ background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.75)', border: '1px solid rgba(255,255,255,0.14)' }}
            >
              Descartar
            </button>
          </div>
        </div>
      )}

      {/* Cabecera explicativa Obsidian & Gold */}
      <div
        className="rounded-[16px] p-4 flex items-start gap-3"
        style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
      >
        <div
          className="w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0"
          style={{ background: '#141519', color: '#F5C518' }}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.375 19.5h17.25m-17.25 0a1.125 1.125 0 01-1.125-1.125M3.375 19.5h7.5c.621 0 1.125-.504 1.125-1.125m-9.75 0V5.625m0 12.75v-1.5c0-.621.504-1.125 1.125-1.125m18.375 2.625V5.625m0 12.75c0 .621-.504 1.125-1.125 1.125m1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125m0 3.75h-7.5A1.125 1.125 0 0112 18.375m9.75-12.75c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125m19.5 0v1.5c0 .621-.504 1.125-1.125 1.125M2.25 5.625v1.5c0 .621.504 1.125 1.125 1.125m0 0h17.25m-17.25 0h7.5c.621 0 1.125.504 1.125 1.125M3.375 8.25c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125m17.25-3.75h-7.5c-.621 0-1.125.504-1.125 1.125m8.625-1.125c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h7.5m-7.5 0c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125M12 10.875v-1.5m0 1.5c0 .621-.504 1.125-1.125 1.125M12 10.875c0 .621.504 1.125 1.125 1.125m-2.25 0c.621 0 1.125.504 1.125 1.125M13.125 12h7.5m-7.5 0c-.621 0-1.125.504-1.125 1.125M20.625 12c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h7.5M12 14.625v-1.5m0 1.5c0 .621-.504 1.125-1.125 1.125M12 14.625c0 .621.504 1.125 1.125 1.125m-2.25 0c.621 0 1.125.504 1.125 1.125m0 1.5v-1.5m0 0c0-.621.504-1.125 1.125-1.125m0 0h7.5" />
          </svg>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[14.5px] font-bold" style={{ color: 'var(--cf-ink)' }}>Sube cualquier Excel, CSV o planilla PDF</p>
          <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--cf-ink-3)' }}>
            Detectamos las columnas automáticamente. Si a algún cliente le falta un dato, podrás editarlo uno por uno antes de guardar.
          </p>
        </div>
      </div>

      {/* Tabs segmentados */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-[14px]" style={{ background: 'var(--cf-fill)', border: '1px solid var(--cf-border)' }}>
        <button
          type="button"
          onClick={() => setModo('archivo')}
          className="h-10 rounded-[11px] text-[13px] font-bold transition-all"
          style={modo === 'archivo'
            ? { background: '#141519', color: '#F5C518' }
            : { background: 'transparent', color: 'var(--cf-ink-2)' }}
        >
          Subir archivo
        </button>
        <button
          type="button"
          onClick={() => setModo('pegar')}
          className="h-10 rounded-[11px] text-[13px] font-bold transition-all"
          style={modo === 'pegar'
            ? { background: '#141519', color: '#F5C518' }
            : { background: 'transparent', color: 'var(--cf-ink-2)' }}
        >
          Pegar datos
        </button>
      </div>

      {error && (
        <div
          className="flex items-center gap-2 text-sm rounded-[12px] px-4 py-3"
          style={{ background: 'var(--cf-red-pill-bg)', border: '1px solid var(--cf-red-pill-border)', color: 'var(--cf-red-dark)' }}
        >
          {error}
        </div>
      )}

      {modo === 'archivo' ? (
        <div
          onClick={() => fileRef.current?.click()}
          className="border-2 border-dashed rounded-[16px] p-8 text-center cursor-pointer transition-colors hover:border-[var(--cf-gold)]"
          style={{ background: 'var(--cf-card)', borderColor: 'var(--cf-border-strong)' }}
        >
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT_CARTERA}
            onChange={handleArchivo}
            className="hidden"
          />
          <div
            className="w-12 h-12 rounded-[14px] mx-auto mb-3 flex items-center justify-center"
            style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink-2)' }}
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
          </div>
          {cargando ? (
            <p className="text-sm font-bold" style={{ color: 'var(--cf-gold-text)' }}>Leyendo archivo...</p>
          ) : (
            <>
              <p className="text-[15px] font-bold" style={{ color: 'var(--cf-ink)' }}>Toca para seleccionar tu archivo</p>
              <p className="text-xs mt-1" style={{ color: 'var(--cf-ink-3)' }}>Excel (.xlsx, .xls), CSV o planilla PDF de Crossbox</p>
              <p className="text-[11px] mt-2.5 leading-snug max-w-sm mx-auto" style={{ color: 'var(--cf-ink-3)' }}>{AVISO_HOJA_DE_GOOGLE}</p>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
            Pega filas directo desde Excel o Google Sheets. La primera fila debe traer los nombres de las columnas.
          </p>
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={'Nombre\tCedula\tTelefono\tMonto\tInteres\tPlazo\nJuan Perez\t1234567890\t3001234567\t500000\t20\t30'}
            rows={8}
            className="w-full rounded-[12px] px-3.5 py-3 text-xs font-mono focus:outline-none focus:border-[var(--cf-gold)] transition-all resize-none"
            style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)', color: 'var(--cf-ink)' }}
          />
          <Button onClick={handlePegar} className="w-full">
            Procesar datos
          </Button>
        </div>
      )}

      {/* Link plantilla opcional */}
      <div className="text-center pt-1">
        <a
          href="/api/carga-masiva/plantilla"
          download
          className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
          style={{ color: 'var(--cf-ink-2)' }}
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
          Descargar plantilla Excel de ejemplo (opcional)
        </a>
      </div>
    </div>
  )
}
