/* ══ ¿FUNCIONA EL SEGUIMIENTO? (6 dic 2026) ═══════════════════════════════════
 *
 * Sección 7 de la especificación: con estas cifras se decide si se escala la
 * publicidad, tres semanas después de montar la tabla. Por semana de registro:
 *   · del registro al pago (meta: pasar del 4 % a más del 10 %);
 *   · de los que cobraron 3+ días en la prueba, cuántos pagaron (meta: volver
 *     a más del 60 %, como en julio);
 * y, con la prueba ya terminada, la conversión de los contactados contra los
 * no contactados según hasta dónde llegaron, más las respuestas más comunes.
 *
 * Una semana cuya prueba no ha terminado se marca «en curso»: sus cifras
 * todavía suben y no se comparan con las cerradas.
 */

import { sumarDias, diasEntre } from './fases'

const DIAS_PRUEBA = 14

/** El lunes de la semana de ese día. */
export function lunesDe(dia) {
  const d = new Date(`${dia}T00:00:00Z`).getUTCDay() // 0 = domingo
  return sumarDias(dia, -((d + 6) % 7))
}

/** Hasta dónde llegó en la prueba. */
export function faseAlcanzada({ diasCobro14, clientes }) {
  if (diasCobro14 >= 3) return 'usando'
  if (clientes >= 6) return 'probando'
  return clientes >= 1 ? 'cargando' : 'sin_cargar'
}

const leer = (m) => { try { return JSON.parse(m || '{}') ?? {} } catch { return {} } }

/**
 * @param {{ orgs: { registroDia, pagoDia, diasCobro14, clientes, contactado }[], eventos: { createdAt, metadata }[], hoy: string, semanas?: number }} p
 */
export function metricasSemanales({ orgs, eventos, hoy, semanas = 8 }) {
  const esteLunes = lunesDe(hoy)
  const cohortes = Array.from({ length: semanas }, (_, i) => {
    const semana = sumarDias(esteLunes, -7 * i)
    const de = orgs.filter((o) => lunesDe(o.registroDia) === semana)
    const usaron = de.filter((o) => o.diasCobro14 >= 3)
    return {
      semana,
      registros: de.length,
      pagaron: de.filter((o) => o.pagoDia).length,
      usaron3: usaron.length,
      pagaronDeUsaron3: usaron.filter((o) => o.pagoDia).length,
      enCurso: diasEntre(sumarDias(semana, 6 + DIAS_PRUEBA), hoy) < 0,
    }
  })

  const terminadas = orgs.filter((o) => diasEntre(sumarDias(o.registroDia, DIAS_PRUEBA), hoy) >= 0)
  const porFase = ['usando', 'probando', 'cargando', 'sin_cargar'].map((fase) => {
    const de = terminadas.filter((o) => faseAlcanzada(o) === fase)
    const grupo = (lista) => ({ n: lista.length, pagaron: lista.filter((o) => o.pagoDia).length })
    return { fase, contactados: grupo(de.filter((o) => o.contactado)), sinContactar: grupo(de.filter((o) => !o.contactado)) }
  })

  const desde = sumarDias(hoy, -28)
  const cuenta = new Map()
  for (const e of eventos) {
    const m = leer(e.metadata)
    if (m.tipo === 'intento' || !m.resultado) continue
    const dia = new Date(new Date(e.createdAt).getTime() - 5 * 3600000).toISOString().slice(0, 10)
    if (dia < desde) continue
    cuenta.set(m.resultado, (cuenta.get(m.resultado) ?? 0) + 1)
  }
  const respuestas = [...cuenta].map(([resultado, n]) => ({ resultado, n })).sort((a, b) => b.n - a.n)

  return { cohortes, porFase, respuestas }
}
