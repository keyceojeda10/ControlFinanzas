// lib/festivos-colombia.js — Festivos de Colombia 2026-2028 y cuándo avisar al dueño.
//
// PURO: sin imports de servidor ni de Prisma. Lo usa el navegador (el aviso de
// Inicio) y el servidor. Las fechas son cadenas 'YYYY-MM-DD' y el día de la semana
// sale de `new Date(fecha + 'T12:00:00Z').getUTCDay()`, así que NO depende de la
// zona horaria del aparato.
//
// ─── De dónde salen las fechas (cruzadas el 28 nov 2026) ───────────────────────
//  · Regla: Ley 51 de 1983 (Ley Emiliani). Fijos: 1 ene, 1 may, 20 jul, 7 ago,
//    8 dic, 25 dic. Al lunes siguiente: Reyes (6 ene), San José (19 mar), San
//    Pedro y San Pablo (29 jun), Asunción (15 ago), Día de la Raza (12 oct),
//    Todos los Santos (1 nov), Independencia de Cartagena (11 nov), y los de
//    Pascua: Jueves y Viernes Santo (Pascua −3 y −2), Ascensión (+39),
//    Corpus Christi (+60) y Sagrado Corazón (+68), los tres al lunes.
//  · ⚠ LEY 2578 DE 2026 (1 jun 2026), art. 6: declara festivo nacional el 9 de
//    julio, «Día de Nuestra Señora del Rosario de Chiquinquirá», y manda aplicar
//    la Ley 51 de 1983 para el día de descanso. Por eso son 19 festivos al año y
//    no 18: 13 jul 2026 · 12 jul 2027 · 10 jul 2028 (el 9 cae jueves, viernes y
//    domingo). Texto oficial:
//    https://normograma.mincultura.gov.co/mincultura/compilacion/docs/pdf/2026/leyes_pdf/LEY-2578-DE-2026.pdf
//    ⚠ Hay una demanda de inconstitucionalidad contra ese artículo ante la Corte
//    Constitucional (jun 2026; no suspende la ley). Si la Corte la tumba, borra
//    de esta lista los tres 'Virgen de Chiquinquirá' que queden por delante.
//  · Calendarios publicados contra los que se compararon, uno a uno, las 57:
//      2026  https://sedeelectronica.minhacienda.gov.co/SedeElectronica/info/inicio.do?formAction=btDiasInhabiles&target=print
//            (Ministerio de Hacienda: 19 festivos, incluye el 13 jul)
//      2026  https://www.festivos.com.co/calendario/2026
//      2027  https://www.festivos.com.co/calendario/2027
//            https://www.publimetro.co/noticias/2026/10/02/calendario-2027-es-hora-de-programarse-con-los-festivos-en-colombia-y-las-vacaciones/
//      2028  https://www.festivos.com.co/calendario/2028
//    Y contra la regla aplicada a mano (Pascua: 5 abr 2026, 28 mar 2027, 16 abr 2028).
//    2027 y 2028 aún no tienen un decreto oficial propio: salen de las dos leyes.
//
// ⚠ Cuando se acerque el final de la lista hay que añadir el año siguiente: la
//   prueba «avisa a tiempo de añadir años» empieza a fallar el 1 oct 2028.

export const FESTIVOS_COLOMBIA = [
  // 2026
  { fecha: '2026-01-01', nombre: 'Año Nuevo' },
  { fecha: '2026-01-12', nombre: 'Día de los Reyes Magos' },
  { fecha: '2026-03-23', nombre: 'Día de San José' },
  { fecha: '2026-04-02', nombre: 'Jueves Santo' },
  { fecha: '2026-04-03', nombre: 'Viernes Santo' },
  { fecha: '2026-05-01', nombre: 'Día del Trabajo' },
  { fecha: '2026-05-18', nombre: 'Ascensión del Señor' },
  { fecha: '2026-06-08', nombre: 'Corpus Christi' },
  { fecha: '2026-06-15', nombre: 'Sagrado Corazón de Jesús' },
  { fecha: '2026-06-29', nombre: 'San Pedro y San Pablo' },
  { fecha: '2026-07-13', nombre: 'Virgen de Chiquinquirá' },
  { fecha: '2026-07-20', nombre: 'Día de la Independencia' },
  { fecha: '2026-08-07', nombre: 'Batalla de Boyacá' },
  { fecha: '2026-08-17', nombre: 'La Asunción de la Virgen' },
  { fecha: '2026-10-12', nombre: 'Día de la Raza' },
  { fecha: '2026-11-02', nombre: 'Todos los Santos' },
  { fecha: '2026-11-16', nombre: 'Independencia de Cartagena' },
  { fecha: '2026-12-08', nombre: 'Inmaculada Concepción' },
  { fecha: '2026-12-25', nombre: 'Navidad' },
  // 2027
  { fecha: '2027-01-01', nombre: 'Año Nuevo' },
  { fecha: '2027-01-11', nombre: 'Día de los Reyes Magos' },
  { fecha: '2027-03-22', nombre: 'Día de San José' },
  { fecha: '2027-03-25', nombre: 'Jueves Santo' },
  { fecha: '2027-03-26', nombre: 'Viernes Santo' },
  { fecha: '2027-05-01', nombre: 'Día del Trabajo' },
  { fecha: '2027-05-10', nombre: 'Ascensión del Señor' },
  { fecha: '2027-05-31', nombre: 'Corpus Christi' },
  { fecha: '2027-06-07', nombre: 'Sagrado Corazón de Jesús' },
  { fecha: '2027-07-05', nombre: 'San Pedro y San Pablo' },
  { fecha: '2027-07-12', nombre: 'Virgen de Chiquinquirá' },
  { fecha: '2027-07-20', nombre: 'Día de la Independencia' },
  { fecha: '2027-08-07', nombre: 'Batalla de Boyacá' },
  { fecha: '2027-08-16', nombre: 'La Asunción de la Virgen' },
  { fecha: '2027-10-18', nombre: 'Día de la Raza' },
  { fecha: '2027-11-01', nombre: 'Todos los Santos' },
  { fecha: '2027-11-15', nombre: 'Independencia de Cartagena' },
  { fecha: '2027-12-08', nombre: 'Inmaculada Concepción' },
  { fecha: '2027-12-25', nombre: 'Navidad' },
  // 2028
  { fecha: '2028-01-01', nombre: 'Año Nuevo' },
  { fecha: '2028-01-10', nombre: 'Día de los Reyes Magos' },
  { fecha: '2028-03-20', nombre: 'Día de San José' },
  { fecha: '2028-04-13', nombre: 'Jueves Santo' },
  { fecha: '2028-04-14', nombre: 'Viernes Santo' },
  { fecha: '2028-05-01', nombre: 'Día del Trabajo' },
  { fecha: '2028-05-29', nombre: 'Ascensión del Señor' },
  { fecha: '2028-06-19', nombre: 'Corpus Christi' },
  { fecha: '2028-06-26', nombre: 'Sagrado Corazón de Jesús' },
  { fecha: '2028-07-03', nombre: 'San Pedro y San Pablo' },
  { fecha: '2028-07-10', nombre: 'Virgen de Chiquinquirá' },
  { fecha: '2028-07-20', nombre: 'Día de la Independencia' },
  { fecha: '2028-08-07', nombre: 'Batalla de Boyacá' },
  { fecha: '2028-08-21', nombre: 'La Asunción de la Virgen' },
  { fecha: '2028-10-16', nombre: 'Día de la Raza' },
  { fecha: '2028-11-06', nombre: 'Todos los Santos' },
  { fecha: '2028-11-13', nombre: 'Independencia de Cartagena' },
  { fecha: '2028-12-08', nombre: 'Inmaculada Concepción' },
  { fecha: '2028-12-25', nombre: 'Navidad' },
]

export const ANIOS_CON_FESTIVOS = [2026, 2027, 2028]

const POR_FECHA = new Map(FESTIVOS_COLOMBIA.map((f) => [f.fecha, f]))

const MS_DIA = 86400000

/**
 * ¿Es una cadena 'YYYY-MM-DD' de un día que existe? `new Date('2026-02-30…')` no falla:
 * se corre a 2 de marzo en silencio, así que se compara de ida y vuelta. Una fecha mala
 * lanzaría un RangeError en `toISOString()`, y en el render eso es pantalla en blanco.
 */
function esFechaIso(fecha) {
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false
  const d = new Date(`${fecha}T12:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === fecha
}

const comoLista = (v) => (Array.isArray(v) ? v : [])

/** Día de la semana de una fecha ISO (0=Dom … 6=Sáb), sin mirar la zona del aparato. */
function diaDeLaSemana(fecha) {
  return new Date(`${fecha}T12:00:00Z`).getUTCDay()
}

/** Fecha ISO + n días, en calendario puro (a mediodía UTC no hay cambio de hora que lo mueva). */
function sumarDias(fecha, n) {
  return new Date(new Date(`${fecha}T12:00:00Z`).getTime() + n * MS_DIA).toISOString().slice(0, 10)
}

/** { fecha, nombre } si esa fecha es festivo de Colombia (solo 2026-2028); si no, null. */
export function festivoColombiaEn(fechaIso) {
  return POR_FECHA.get(fechaIso) ?? null
}

/**
 * ¿Hay que preguntarle al dueño por este festivo? Solo si es festivo de Colombia,
 * el día se cobra (por día de la semana), nadie lo marcó y nadie lo contestó.
 */
function pendienteDeAviso(fecha, diasSinCobro, marcados, respondidos) {
  const festivo = festivoColombiaEn(fecha)
  if (!festivo) return null
  if (diasSinCobro.includes(diaDeLaSemana(fecha))) return null
  if (marcados.includes(fecha) || respondidos.includes(fecha)) return null
  return festivo
}

/**
 * La decisión del aviso. Hoy manda sobre mañana. Solo Colombia. NUNCA lanza: si `hoy`
 * no es una cadena 'YYYY-MM-DD' de un día que existe, devuelve null.
 *
 * @param {object}   p
 * @param {string}   p.hoy         'YYYY-MM-DD', el día de Bogotá (`getLocalDateStr`)
 * @param {string}   p.pais        solo 'co' avisa
 * @param {number[]} p.diasSinCobro días de la semana que no se cobran (0=Dom … 6=Sáb)
 * @param {string[]} p.marcados    fechas con `Festivo`. SOLO cadenas 'YYYY-MM-DD' (día de
 *                                 Bogotá): un ISO con hora ('…T00:00:00.000Z') NO coincide
 * @param {string[]} p.respondidos fechas con `FestivoRespuesta`. Mismo formato que `marcados`
 * @returns {{ cuando: 'hoy'|'manana'|'antes', fecha: string, nombre: string } | null}
 *   'antes' = el festivo viene tras uno o más días sin cobro: «El lunes 10 es festivo»
 */
export function avisoDeFestivo({ hoy, pais, diasSinCobro, marcados, respondidos } = {}) {
  if (pais !== 'co' || !esFechaIso(hoy)) return null
  const sinCobro = comoLista(diasSinCobro)
  const marcadas = comoLista(marcados)
  const contestadas = comoLista(respondidos)

  const deHoy = pendienteDeAviso(hoy, sinCobro, marcadas, contestadas)
  if (deHoy) return { cuando: 'hoy', fecha: deHoy.fecha, nombre: deHoy.nombre }

  /* La víspera es el ÚLTIMO DÍA DE COBRO antes del festivo, no el día anterior en el
     calendario (Carlos, 29 nov 2026): un lunes festivo con el domingo cerrado se
     avisaba el domingo, que es cuando nadie abre la app. Se mira hacia adelante
     saltando los días que no se cobran (por día de la semana o ya marcados) y se
     para en el primer día que sí se cobra: si ése no es festivo, el aviso espera. */
  for (let i = 1; i <= 7; i++) {
    const fecha = sumarDias(hoy, i)
    const festivo = pendienteDeAviso(fecha, sinCobro, marcadas, contestadas)
    if (festivo) return { cuando: i === 1 ? 'manana' : 'antes', fecha: festivo.fecha, nombre: festivo.nombre }
    const noSeCobra = sinCobro.includes(diaDeLaSemana(fecha)) || marcadas.includes(fecha)
    if (!noSeCobra) return null
  }
  return null
}

/**
 * El primer día DESPUÉS de `desde` que no está en `diasSinCobro` (día de la semana)
 * ni en `festivos` (cadenas 'YYYY-MM-DD'). Busca como máximo 14 días; si todo está
 * bloqueado (configuración imposible) devuelve el día siguiente en vez de colgarse o
 * inventar una fecha lejana. NUNCA lanza: si `desde` no es una cadena 'YYYY-MM-DD' de
 * un día que existe, devuelve `desde` tal cual.
 *
 * @param {object}   p
 * @param {string}   p.desde         'YYYY-MM-DD', día de Bogotá
 * @param {number[]} p.diasSinCobro  0=Dom … 6=Sáb
 * @param {string[]} p.festivos      SOLO cadenas 'YYYY-MM-DD' (día de Bogotá)
 * @returns {string}
 */
export function proximoDiaDeCobro({ desde, diasSinCobro, festivos } = {}) {
  if (!esFechaIso(desde)) return desde
  const sinCobro = comoLista(diasSinCobro)
  const bloqueados = comoLista(festivos)
  for (let i = 1; i <= 14; i++) {
    const fecha = sumarDias(desde, i)
    if (!sinCobro.includes(diaDeLaSemana(fecha)) && !bloqueados.includes(fecha)) return fecha
  }
  return sumarDias(desde, 1)
}
