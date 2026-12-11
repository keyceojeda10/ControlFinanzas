/* ══ EL BOTÓN «INFORME» DE LUCAS (11 dic 2026) ════════════════════════════════
 *
 * Dejaba escrito «Hazme un informe de » para que la persona lo completara. En
 * producción, dos de cada dos lo mandaron así, Lucas preguntó «¿de qué?» y no
 * volvieron. Ahora el botón enseña los informes como botones: un toque manda la
 * frase completa y Lucas deja el archivo (`preparar_archivo`).
 *
 * Los mismos informes que baja la pantalla de Reportes (los que tienen `ver`).
 */
import { INFORMES } from '@/lib/reportes/catalogo'

export const PREGUNTA_INFORMES = '¿Qué informe te saco? Son de este mes; si lo quieres de otras fechas, dímelo.'

/* Los seis primeros del catálogo (el orden de Reportes) y «Otro»: con los
   catorce, en el celular la pregunta se iba de la pantalla. */
const PRINCIPALES = 6

export function opcionesDeInformes() {
  return [
    ...INFORMES.filter((i) => i.ver).slice(0, PRINCIPALES).map((i) => ({
      texto: i.titulo,
      detalle: i.contesta,
      responde: `Sácame el informe «${i.titulo}» de este mes`,
    })),
    { texto: 'Otro informe', detalle: 'Te digo cuáles más hay', responde: '¿Qué otros informes me puedes sacar?' },
  ]
}
