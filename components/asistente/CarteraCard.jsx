'use client'
/* ══ LA CARTERA QUE SE SUBE POR EL CHAT ═══════════════════════════════════════
 *
 * Carlos, 4 dic 2026: «Lucas es el que va a ser el asistente para poder subir
 * la cartera de los clientes». El dueño adjunta fotos del cuaderno, su Excel,
 * un CSV o un PDF aquí mismo, y esta tarjeta:
 *
 *   1. los sube a `/api/carga-asesor` de cinco en cinco (la misma vía y los
 *      mismos topes que «Cargar mi cartera»);
 *   2. mientras se leen, pregunta el estado cada 5 s;
 *   3. cuando están leídos, dice cuántos clientes, cuánta plata y a cuántos les
 *      falta algo, y lleva a revisarlos y cargarlos en «Cargar mi cartera».
 *
 * ⚠ NO tiene revisor ni importador propios. La revisión de siempre (`LoteFotos`)
 * respeta todos los modos de interés; `/api/carga-masiva/importar` crea todo en
 * «fijo», y el 31 % de los préstamos reales no lo es (conteo del 4 dic 2026).
 * Plan 2026-12-04-lucas-super-empleado, Task 9.
 */
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { resumenDeCarga } from '@/lib/lucas/cartera'
import { Icono } from '@/components/armazon/iconos'

const POR_TANDA = 5
const LEYENDO = ['recibida', 'leyendo']

export default function CarteraCard({ archivos = [] }) {
  const [fase, setFase] = useState('subiendo') // subiendo | leyendo | lista | otra | error
  const [subidos, setSubidos] = useState(0)
  const [rechazados, setRechazados] = useState([])
  const [resumen, setResumen] = useState(null)
  const [error, setError] = useState('')
  const empezo = useRef(false)

  // 1 · Subir, una sola vez aunque React monte dos veces en desarrollo.
  useEffect(() => {
    if (empezo.current || !archivos.length) return
    empezo.current = true
    ;(async () => {
      const malos = []
      for (let i = 0; i < archivos.length; i += POR_TANDA) {
        const fd = new FormData()
        for (const f of archivos.slice(i, i + POR_TANDA)) fd.append('archivos', f, f.name)
        try {
          const r = await fetch('/api/carga-asesor', { method: 'POST', body: fd })
          const j = await r.json().catch(() => ({}))
          if (!r.ok && !j.rechazados) throw new Error(j.error || 'No se pudo subir')
          malos.push(...(j.rechazados ?? []))
        } catch (e) {
          setError(`${e.message}. Lo que ya subió quedó guardado en «Cargar mi cartera».`)
          setFase('error')
          return
        }
        setSubidos(Math.min(i + POR_TANDA, archivos.length))
      }
      setRechazados(malos)
      setFase('leyendo')
    })()
  }, [archivos])

  // 2 · Mientras se lee, el estado cada 5 s. 3 · Leído: el resumen.
  useEffect(() => {
    if (fase !== 'leyendo') return
    let vivo = true
    const mirar = async () => {
      try {
        const e = await (await fetch('/api/carga-asesor?solo=estado')).json()
        if (!vivo || LEYENDO.includes(e?.solicitud?.estado)) return
        const j = await (await fetch('/api/carga-asesor')).json()
        if (!vivo) return
        setResumen(resumenDeCarga(j.revision, j.solicitud))
        setFase(j.solicitud?.estado === 'en_revision' ? 'lista' : 'otra')
      } catch { /* sin señal: se vuelve a mirar en 5 s */ }
    }
    mirar()
    const t = setInterval(mirar, 5000)
    return () => { vivo = false; clearInterval(t) }
  }, [fase])

  const pesos = (n) => `$${Math.round(n || 0).toLocaleString('es-CO')}`
  const titulo = fase === 'subiendo' ? `Subiendo ${subidos} de ${archivos.length}…`
    : fase === 'leyendo' ? 'Leyendo tu cartera…'
    : fase === 'lista' ? `Leí ${resumen?.clientes ?? 0} clientes`
    : fase === 'error' ? 'No se subió todo' : 'Tu cartera'

  return (
    <div className="my-1" style={{ background: 'var(--cf-fill)', border: '1px solid var(--cf-border)', borderRadius: 12, overflow: 'hidden' }}>
      <div className="px-4 py-3" style={{ display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid var(--cf-border)' }}>
        {/* La marca «la voz» (MarcaLucas) entra en la Task 13 y reemplaza este icono en todos los sitios. */}
        <span style={{ color: 'var(--cf-ink)', display: 'inline-flex' }}><Icono ruta="/asistente" size={22} /></span>
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span className="text-sm font-semibold" style={{ color: 'var(--cf-ink)' }}>{titulo}</span>
          <span className="text-xs" style={{ color: 'var(--cf-ink-3)' }}>{resumen ? `${resumen.archivos} archivo${resumen.archivos === 1 ? '' : 's'} en tu carga` : `${archivos.length} archivo${archivos.length === 1 ? '' : 's'}: fotos, Excel o PDF`}</span>
        </div>
      </div>

      {fase === 'leyendo' && (
        <p className="px-4 py-3 text-xs" style={{ color: 'var(--cf-ink-2)' }}>Puede tardar un par de minutos si son muchas fotos. Puedes seguir usando la app: te aviso aquí.</p>
      )}

      {fase === 'lista' && resumen && (
        <div className="px-4 py-3" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="flex justify-between text-sm"><span style={{ color: 'var(--cf-ink-2)' }}>Prestado en total</span><span className="font-semibold">{pesos(resumen.prestado)}</span></div>
          <div className="flex justify-between text-sm"><span style={{ color: 'var(--cf-ink-2)' }}>Les falta algo</span><span className="font-semibold">{resumen.paraCompletar}</span></div>
        </div>
      )}

      {fase === 'otra' && resumen && (
        <p className="px-4 py-3 text-xs" style={{ color: 'var(--cf-ink-2)' }}>{resumen.texto}</p>
      )}

      {resumen?.sinClientes?.length > 0 && (
        <p className="px-4 pb-2 text-xs" style={{ color: 'var(--cf-ink-2)' }}>No dio clientes: {resumen.sinClientes.join(', ')}</p>
      )}
      {rechazados.length > 0 && (
        <p className="px-4 pb-2 text-xs" style={{ color: 'var(--cf-red-dark)' }}>No entraron: {rechazados.map((r) => r.nombre ?? r).join(', ')}</p>
      )}
      {error && <p className="px-4 pb-2 text-xs" style={{ color: 'var(--cf-red-dark)' }}>{error}</p>}

      {(fase === 'lista' || fase === 'otra' || fase === 'error') && (
        <div className="px-3 pb-3">
          <Link href="/cargar-cartera" className="cf-pulsa" style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: 'var(--cf-h-btn-2)',
            borderRadius: 'var(--cf-r-control)', background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)', fontWeight: 700, fontSize: 15, textDecoration: 'none',
          }}>
            {fase === 'lista' ? 'Revisar y cargar' : 'Ver mi cartera'}
          </Link>
        </div>
      )}
    </div>
  )
}
