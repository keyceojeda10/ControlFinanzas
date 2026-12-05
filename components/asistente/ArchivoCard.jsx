'use client'
/* ══ EL ARCHIVO QUE DEJA LUCAS ════════════════════════════════════════════════
 *
 * Carlos, 4 dic 2026: «ver si Lucas puede generar… archivos tipo PDF o Excel
 * con reportes personalizados». Lucas no escribe las cifras: deja esta tarjeta
 * con el enlace al MISMO `/api/reportes/descargar` de la pantalla de Reportes.
 *
 * El archivo se pide al montar la tarjeta, una sola vez:
 *   · si el servidor dice que no (plan, error), se ve AQUÍ y no al tocar un
 *     botón que parecía funcionar;
 *   · «Compartir» necesita el archivo ya en la mano: el teléfono solo abre la
 *     hoja de compartir justo después del toque, y una descarga de por medio
 *     se come ese permiso.
 * Plan 2026-12-04-lucas-super-empleado, Task 12.
 */
import { useEffect, useRef, useState } from 'react'
import { BotonPrimario, BotonSecundario } from '@/components/cf/primitivos'

function nombreDe(archivo, res) {
  const tipo = res.headers.get('content-type') ?? ''
  // La extensión sale de lo que llegó, no de lo que se pidió (ver la pantalla de Reportes).
  const ext = tipo.includes('spreadsheet') || tipo.includes('excel') ? 'xlsx' : 'pdf'
  const cd = res.headers.get('content-disposition') ?? ''
  const m = cd.match(/filename\*=UTF-8''([^;]+)/i)
  if (m) { try { return decodeURIComponent(m[1]) } catch { /* sigue */ } }
  return `${archivo.informe}-${archivo.periodo}.${ext}`
}

export default function ArchivoCard({ archivo }) {
  const [fase, setFase] = useState('preparando') // preparando | listo | error
  const [error, setError] = useState('')
  const [puedeCompartir, setPuedeCompartir] = useState(false)
  const listo = useRef(null) // { blob, nombre }
  const pedido = useRef(false)
  const etiqueta = archivo.formato === 'excel' ? 'Excel' : 'PDF'

  useEffect(() => {
    if (pedido.current) return
    pedido.current = true
    ;(async () => {
      try {
        const res = await fetch(archivo.url)
        if (!res.ok) {
          const d = await res.json().catch(() => ({}))
          throw new Error(d.error || 'No se pudo armar el archivo')
        }
        const blob = await res.blob()
        const nombre = nombreDe(archivo, res)
        listo.current = { blob, nombre }
        try {
          const file = new File([blob], nombre, { type: blob.type })
          setPuedeCompartir(typeof navigator !== 'undefined' && !!navigator.share && !!navigator.canShare?.({ files: [file] }))
        } catch { setPuedeCompartir(false) }
        setFase('listo')
      } catch (e) {
        setError(e.message)
        setFase('error')
      }
    })()
  }, [archivo])

  const bajar = () => {
    const l = listo.current
    if (!l) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(l.blob)
    a.download = l.nombre
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const compartir = async () => {
    const l = listo.current
    if (!l) return
    try {
      await navigator.share({ files: [new File([l.blob], l.nombre, { type: l.blob.type })], title: archivo.titulo })
    } catch (e) {
      // Cerrar la hoja sin escoger a nadie no es un error.
      if (e?.name !== 'AbortError') setError('No se pudo compartir. Bájalo y mándalo desde tus archivos.')
    }
  }

  return (
    <div className="my-1" style={{ background: 'var(--cf-fill)', border: '1px solid var(--cf-border)', borderRadius: 12, overflow: 'hidden' }}>
      <div className="px-4 py-3" style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <span aria-hidden="true" className="shrink-0 inline-flex items-center justify-center"
          style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--cf-card)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink)' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
          </svg>
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="text-sm font-semibold" style={{ color: 'var(--cf-ink)', lineHeight: '20px' }}>{archivo.titulo}</p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--cf-ink-3)', overflowWrap: 'anywhere' }}>
            {[archivo.rotulo, archivo.ruta ? `Ruta ${archivo.ruta}` : null, etiqueta].filter(Boolean).join(' · ')}
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--cf-ink-2)' }}>{archivo.contesta}</p>
        </div>
      </div>

      {fase === 'error' && (
        <p className="px-4 pb-3 text-xs" style={{ color: 'var(--cf-red-dark)' }}>No se pudo: {error}</p>
      )}

      {fase !== 'error' && (
        <div className="px-3 pb-3" style={{ display: 'flex', gap: 8 }}>
          <BotonPrimario disabled={fase !== 'listo'} style={{ flex: 2, height: 'var(--cf-h-btn-2)' }} onClick={bajar}>
            {fase === 'listo' ? `Descargar ${archivo.formato === 'excel' ? 'Excel' : 'PDF'}` : 'Preparando…'}
          </BotonPrimario>
          {puedeCompartir && (
            <BotonSecundario style={{ flex: 1, height: 'var(--cf-h-btn-2)' }} onClick={compartir}>
              Compartir
            </BotonSecundario>
          )}
        </div>
      )}
      {fase === 'listo' && error && (
        <p className="px-4 pb-3 text-xs" style={{ color: 'var(--cf-red-dark)' }}>{error}</p>
      )}
    </div>
  )
}
