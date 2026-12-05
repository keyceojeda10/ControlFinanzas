/* ══ LUCAS ENTREGA ARCHIVOS ═══════════════════════════════════════════════════
 *
 * Carlos, 4 dic 2026: «ver si Lucas puede generar imágenes o archivos tipo PDF
 * o Excel con reportes personalizados».
 *
 * Lucas NO arma el archivo ni escribe sus cifras: devuelve el enlace al MISMO
 * `/api/reportes/descargar` que usa la pantalla de Reportes, con los MISMOS
 * parámetros (`parametrosDe`). La cifra del PDF es la de la pantalla por
 * construcción.
 *
 * No escribe y no se confirma: es una consulta. El chat pinta `ArchivoCard`.
 *
 * ⚠ UN FILTRO QUE EL INFORME NO ENTIENDE ES UN ERROR, NO SE CALLA. «Lo que
 * entró de la ruta Norte» con un informe que no separa por ruta daría el total
 * del negocio con el nombre de la ruta encima: un papel que miente.
 * Plan 2026-12-04-lucas-super-empleado, Task 12.
 */
import { INFORMES, PERIODOS } from '@/lib/reportes/catalogo'
import { parametrosDe } from '@/lib/reportes/parametros'

/** Los que baja `/api/reportes/descargar` (los que tienen API de vista). */
export const DESCARGABLES = INFORMES.filter((i) => i.ver)

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const ES_FECHA = /^\d{4}-\d{2}-\d{2}$/
const ES_ID = /^[a-z0-9]{6,40}$/i

const corta = (f) => `${Number(f.slice(8, 10))} ${MESES[Number(f.slice(5, 7)) - 1]}`
const rotuloDePeriodo = (id) => Object.values(PERIODOS).find((p) => p.id === id)?.rotulo ?? id
const fallo = (error) => ({ ok: false, error })

/** Lo que se ve en la tarjeta debajo del título: de qué tramo es el papel. */
function rotuloDe(periodo, q, aMano) {
  if (q.get('month') && q.get('year')) return `${MESES_LARGOS[Number(q.get('month')) - 1]} ${q.get('year')}`
  if (q.get('fecha') && !q.get('desde')) return `El ${corta(q.get('fecha'))}`
  const desde = q.get('desde'), hasta = q.get('hasta')
  if (desde && hasta) {
    const tramo = desde === hasta ? corta(hasta) : `${corta(desde)} – ${corta(hasta)}`
    return aMano ? tramo : `${rotuloDePeriodo(periodo)} · ${tramo}`
  }
  return rotuloDePeriodo(periodo)
}

/**
 * @param {{ informe:string, formato?:string, periodo?:string, desde?:string, hasta?:string, fecha?:string, mes?:number, anio?:number, rutaIds?:string|string[], rutaNombre?:string }} input
 * @param {{ hoy?: string }} ctx  hoy = día del negocio, AAAA-MM-DD
 * @returns {{ ok:true, archivo:{ informe:string, titulo:string, contesta:string, formato:'pdf'|'excel', periodo:string, rotulo:string, ruta:string|null, nivel:number, url:string } } | { ok:false, error:string }}
 */
export function prepararArchivo(input = {}, { hoy } = {}) {
  const informe = INFORMES.find((i) => i.id === input.informe)
  if (!informe) return fallo(`El informe «${input.informe ?? ''}» no existe. Los que hay: ${DESCARGABLES.map((i) => i.titulo).join(', ')}.`)
  if (!informe.ver) return fallo(`«${informe.titulo}» se baja en Más → Reportes → ${informe.titulo}; desde aquí no.`)

  const acepta = (k) => (informe.params ?? []).includes(k)
  const formato = input.formato === 'excel' ? 'excel' : 'pdf'

  for (const k of ['desde', 'hasta', 'fecha']) {
    if (input[k] != null && input[k] !== '' && !ES_FECHA.test(String(input[k]))) return fallo(`${k} tiene que ser AAAA-MM-DD.`)
  }
  const conRango = acepta('desde') && input.desde && input.hasta
  if (conRango && input.desde > input.hasta) return fallo('La fecha «desde» va antes que «hasta».')

  const periodos = informe.periodos ?? []
  const periodo = input.periodo || periodos[0] || 'mes'
  if (input.periodo && !conRango && !periodos.includes(input.periodo)) {
    return fallo(`«${informe.titulo}» se pide por: ${periodos.map(rotuloDePeriodo).join(', ')}.`)
  }

  const rutas = (Array.isArray(input.rutaIds) ? input.rutaIds : String(input.rutaIds ?? '').split(','))
    .map((s) => String(s).trim()).filter(Boolean)
  if (rutas.length && !acepta('rutas')) {
    const porRuta = DESCARGABLES.filter((i) => (i.params ?? []).includes('rutas')).map((i) => `«${i.titulo}»`)
    return fallo(`«${informe.titulo}» no se separa por ruta: saldría el total del negocio. Ofrécele ese, o ${porRuta.join(' o ')}, que sí va por ruta.`)
  }
  if (rutas.some((r) => !ES_ID.test(r))) return fallo('Una de las rutas no es un id válido: sácalo de ver_rutas.')

  let mes, anio
  if (input.mes != null && input.mes !== '') {
    mes = Number(input.mes)
    if (!Number.isInteger(mes) || mes < 1 || mes > 12) return fallo('El mes va de 1 a 12.')
  }
  if (input.anio != null && input.anio !== '') {
    anio = Number(input.anio)
    if (!Number.isInteger(anio) || anio < 2000 || anio > 2100) return fallo('El año no es válido.')
  }

  const extra = {
    hoy,
    fecha: input.fecha || undefined,
    ...(conRango ? { desde: input.desde, hasta: input.hasta } : {}),
    rutas,
    mes,
    anio,
  }
  const q = parametrosDe(informe, periodo, extra)
  const url = `/api/reportes/descargar?informe=${encodeURIComponent(informe.id)}&formato=${formato}${q.toString() ? `&${q}` : ''}`

  return {
    ok: true,
    archivo: {
      informe: informe.id,
      titulo: informe.titulo,
      contesta: informe.contesta,
      formato,
      periodo,
      rotulo: rotuloDe(periodo, q, !!conRango),
      ruta: rutas.length ? (String(input.rutaNombre ?? '').trim() || null) : null,
      nivel: informe.nivel,
      url,
    },
  }
}
