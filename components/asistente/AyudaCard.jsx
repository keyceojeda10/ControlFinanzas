'use client'
/* ══ LO QUE LUCAS DEJA PARA APRENDER ══════════════════════════════════════════
 *
 * Carlos, 5 dic 2026: «si necesita algún tutorial, o que le muestre algún
 * video, o si necesita instalar la aplicación, que eso es de lo que más
 * preguntan».
 *
 * La tarjeta no trae nada propio: abre lo que la app ya tiene.
 *   · el video, en el reproductor del profe (capítulos, «Visto», medición);
 *   · la guía, en `ModalGuia` (capturas y el botón que lleva a hacerlo);
 *   · instalar, con el timbre de un toque (`pedirInstalar`), que en Android
 *     abre la ventana de Chrome y en iPhone enseña dónde está Compartir.
 * Plan 2026-12-04-lucas-super-empleado, Task 16.
 */
import { useState } from 'react'
import { useProfe } from '@/components/tutoriales/ProfeProvider'
import ModalGuia from '@/components/tutoriales/ModalGuia'
import { guiaPorId } from '@/lib/tutoriales/guias'
import { duracionCorta } from '@/lib/tutoriales/profe'
import { pedirInstalar } from '@/components/layout/PuertaInstalacion'
import { BotonPrimario } from '@/components/cf/primitivos'

function Fila({ icono, titulo, detalle, onClick, oscuro = false }) {
  return (
    <button type="button" onClick={onClick} className="cf-pulsa w-full text-left"
      style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 12, background: 'var(--cf-fill)', border: 'none', cursor: 'pointer', minHeight: 56 }}>
      <span aria-hidden="true" className="shrink-0 inline-flex items-center justify-center"
        style={{ width: 36, height: 36, borderRadius: 999, background: oscuro ? '#15161A' : 'var(--cf-card)', color: oscuro ? '#fff' : 'var(--cf-ink)', border: oscuro ? 'none' : '1px solid var(--cf-border)' }}>
        {icono}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="block text-sm font-semibold" style={{ color: 'var(--cf-ink)' }}>{titulo}</span>
        {detalle && <span className="block text-xs" style={{ color: 'var(--cf-ink-3)', overflowWrap: 'anywhere' }}>{detalle}</span>}
      </span>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--cf-ink-3)', flexShrink: 0 }}>
        <path d="m8.25 4.5 7.5 7.5-7.5 7.5" />
      </svg>
    </button>
  )
}

const PLAY = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11.04-6.86a1 1 0 0 0 0-1.72L9.5 4.28A1 1 0 0 0 8 5.14Z" /></svg>
)
const LIBRO = (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" />
  </svg>
)

export default function AyudaCard({ ayuda }) {
  const profe = useProfe()
  const [guiaAbierta, setGuiaAbierta] = useState(null)
  const guia = ayuda?.guia ? guiaPorId(ayuda.guia.id) : null
  const titulo = ayuda?.instalar ? 'Instalar la app' : (ayuda?.guia?.titulo || ayuda?.video?.titulo || 'Para aprender')

  return (
    <div className="cf-tarjeta-lucas">
      <p className="cf-tarjeta-lucas-ceja">Para aprender</p>
      <p className="cf-tarjeta-lucas-titulo">{titulo}</p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
        {ayuda?.instalar && (
          <BotonPrimario style={{ height: 'var(--cf-h-btn-2)' }} onClick={() => pedirInstalar('lucas')}>
            Instalar la app
          </BotonPrimario>
        )}
        {ayuda?.video && profe && (
          <Fila oscuro icono={PLAY} titulo="Ver el video"
            detalle={[ayuda.video.titulo, ayuda.video.duracion ? duracionCorta(ayuda.video.duracion) : null].filter(Boolean).join(' · ')}
            onClick={() => profe?.abrir(ayuda.video.id, { via: 'lucas' })} />
        )}
        {guia && (
          <Fila icono={LIBRO} titulo="Leer la guía paso a paso" detalle={ayuda.guia.titulo}
            onClick={() => setGuiaAbierta(guia)} />
        )}
      </div>

      {guiaAbierta && <ModalGuia guia={guiaAbierta} onClose={() => setGuiaAbierta(null)} />}
    </div>
  )
}
