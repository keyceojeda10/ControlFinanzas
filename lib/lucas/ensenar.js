/* ══ LUCAS ENSEÑA ══════════════════════════════════════════════════════════════
 *
 * Carlos, 5 dic 2026: «si Lucas puede solucionar problemas o enseñar algo…
 * algún tutorial, que le muestre algún video, o si necesita instalar la
 * aplicación, que eso es de lo que más preguntan».
 *
 * Medido ese día en el espejo, sin esta herramienta, Lucas contestaba de
 * memoria y mentía: «búscala en Play Store o App Store» (la app no está en
 * tiendas: se instala desde el navegador) y «no tengo videos ni tutoriales»
 * (hay 59 en el catálogo del profe y 38 guías escritas).
 *
 * Aquí no se escribe ninguna explicación nueva. El modelo escoge de listas
 * CERRADAS —los videos que ese rol puede ver, las guías que existen— y recibe
 * el texto de la guía para explicar con lo que ya está escrito y revisado. La
 * tarjeta abre el reproductor de la app, el modal de la guía y el instalador
 * de un toque: los mismos que usa el resto de la app.
 * Plan 2026-12-04-lucas-super-empleado, Task 16.
 */
import { CATALOGO, videosPara, VIDEO_INSTALAR } from '@/lib/tutoriales/profe'
import { TUTORIALES } from '@/lib/tutorialesData'

export const GUIA_INSTALAR = 'offline'

/** Todos los videos que se pueden ver (dueño). El del cobrador se filtra al usarlo. */
export const VIDEOS_VISIBLES = videosPara({ rol: 'owner' }, CATALOGO.videos)
export const GUIAS = TUTORIALES

const POR_VIDEO = new Map(VIDEOS_VISIBLES.map((v) => [v.id, v]))
const POR_GUIA = new Map(GUIAS.map((g) => [g.id, g]))

/** El texto de una guía, limpio para el modelo: sin emojis ni marcas de WhatsApp. */
export function textoLimpio(t = '') {
  return String(t)
    .replace(/\p{Extended_Pictographic}️?/gu, '')
    .replace(/[*_]/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const rolDeVideo = (rol) => (rol === 'cobrador' ? 'cobrador' : 'owner')

/**
 * @param {{ video?:string, guia?:string, instalar?:boolean }} input
 * @param {{ rol: 'owner'|'cobrador' }} ctx
 * @returns {{ ok:true, ayuda:{ video:{id,titulo,duracion}|null, guia:{id,titulo}|null, instalar:boolean }, texto:string } | { ok:false, error:string }}
 */
export function ensenar(input = {}, { rol } = {}) {
  const instalar = input.instalar === true
  const idVideo = input.video || (instalar ? VIDEO_INSTALAR : null)
  const idGuia = input.guia || (instalar ? GUIA_INSTALAR : null)
  if (!idVideo && !idGuia) return { ok: false, error: 'Dime qué video o qué guía, o instalar.' }

  let video = null
  if (idVideo) {
    const v = POR_VIDEO.get(idVideo)
    if (!v) return { ok: false, error: `El video «${idVideo}» no existe.` }
    const suyos = videosPara({ rol: rolDeVideo(rol) }, VIDEOS_VISIBLES)
    if (!suyos.some((x) => x.id === v.id)) return { ok: false, error: `El video «${v.titulo}» es del administrador; a un cobrador no le sirve.` }
    video = { id: v.id, titulo: v.titulo, duracion: typeof v.duracion === 'number' ? Math.round(v.duracion) : null }
  }

  let guia = null
  let textoGuia = ''
  if (idGuia) {
    const g = POR_GUIA.get(idGuia)
    if (!g) return { ok: false, error: `La guía «${idGuia}» no existe.` }
    guia = { id: g.id, titulo: g.title }
    textoGuia = textoLimpio(g.text)
  }

  const partes = []
  if (instalar) partes.push('La app NO está en Play Store ni en App Store: se instala desde el navegador. La tarjeta trae el botón «Instalar la app» (en Android es un toque; en iPhone le muestra dónde está Compartir).')
  if (textoGuia) partes.push(`GUÍA «${guia.titulo}» (explica con esto, en pocos pasos; no agregues pasos que no estén):\n${textoGuia}`)
  if (video) partes.push(`VIDEO «${video.titulo}»: queda en la tarjeta para verlo aquí mismo.`)
  partes.push('Dile en pocas palabras qué le dejaste en la tarjeta.')

  return { ok: true, ayuda: { video, guia, instalar }, texto: partes.join('\n\n') }
}
