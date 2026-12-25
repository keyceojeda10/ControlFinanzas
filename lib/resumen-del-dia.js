// lib/resumen-del-dia.js — lo que dice «Tu resumen del día», y cuándo sale.
//
// Puro (sin React ni Prisma): arma la pantalla a partir de la MISMA respuesta que
// pinta el Inicio (`/api/dashboard/resumen`). No calcula plata: la ordena y la
// explica. Un resumen que dijera otra cifra que el Inicio sería peor que no
// tenerlo — por eso no tiene API propio.
//
// El dueño, 20 sep 2026: «un pop-up grande que se abra a cierta hora que diga tu
// resumen del día y lo resuma bien bonito, detallado, con gráficos modernos, el
// texto súper entendible… que la persona decida verlo o que le ponga si no ha
// terminado la jornada… conceptos entendibles, el dinero bien sacado».

export const POSPONER_MS = 60 * 60 * 1000          // «todavía no termino»: vuelve en una hora
export const CLAVE_VISTO = 'cf-resumen-dia-visto'     // fecha (YYYY-MM-DD) del último resumen visto
export const CLAVE_POSPUESTO = 'cf-resumen-dia-luego' // hasta cuándo no insistir (ms)

/** «2026-09-20» en la hora del teléfono, que es la del usuario. */
export function fechaLocal(ahora = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${ahora.getFullYear()}-${p(ahora.getMonth() + 1)}-${p(ahora.getDate())}`
}

/**
 * ¿Toca ofrecer el resumen AHORA?
 *   · la hora elegida ya pasó (null = lo apagó),
 *   · el de hoy no se ha visto,
 *   · y no está pospuesto.
 * Se ofrece también si la app se abre DESPUÉS de la hora: quien entra a las 10
 * tiene su resumen de las 9 esperándolo. Pasada la medianoche ya es otro día.
 */
export function tocaOfrecerlo({ hora, ahora = new Date(), visto = null, pospuestoHasta = 0 } = {}) {
  if (hora === null || hora === undefined) return false
  if (ahora.getHours() < hora) return false
  if (visto === fechaLocal(ahora)) return false
  if (Number(pospuestoHasta) > ahora.getTime()) return false
  return true
}

const pct = (parte, todo) => (todo > 0 ? Math.max(0, Math.min(100, Math.round((parte / todo) * 100))) : null)

/**
 * La pantalla, lista para pintar. `d` es la respuesta de `/api/dashboard/resumen`.
 * Todas las cifras van CRUDAS (números); quien pinta les da formato.
 */
/* ⚠ EL AVISO ESPERA A QUE LA PERSONA NO ESTÉ HACIENDO NADA (DETALLES-RUTAS #50).
   Salía a la hora elegida encima de todo, también con la lupa abierta y a mitad
   de una búsqueda. No sale si hay un campo con el cursor dentro, una hoja o una
   ventana abierta, o si tocó, escribió o desplazó hace menos de `QUIETO_MS`. El
   que lo llama vuelve a mirar al minuto. */
export const QUIETO_MS = 30 * 1000
export function personaOcupada({ enfocado = null, hayVentana = false, ultimaInteraccion = 0, ahora = Date.now() } = {}) {
  if (hayVentana) return true
  const tag = String(enfocado?.tagName || '').toUpperCase()
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || enfocado?.isContentEditable) return true
  return ahora - (ultimaInteraccion || 0) < QUIETO_MS
}

export function armarResumen(d, { nombre = '' } = {}) {
  const c = d?.cobros ?? {}, p = d?.prestamos ?? {}, a = d?.actividadHoy ?? {}, det = d?.detalleDia ?? {}
  const cobrado = Math.round(c.hoy ?? 0)
  const tocaba = Math.round(p.esperadoHoy ?? 0)
  const clientesHoy = Number(p.clientesConCobroHoy ?? 0)
  const clientesCobrados = Number(p.clientesCobradosHoy ?? 0)
  const prestado = Math.round(a.prestamos?.monto ?? 0)
  const gastos = Math.round(a.gastos?.monto ?? 0)
  const ayer = Math.round(c.ayer ?? 0)
  const semana = Array.isArray(c.sparkline7d) ? c.sparkline7d.map((n) => Math.round(n || 0)) : []
  const avance = pct(cobrado, tocaba)

  // Una frase, no un número: lo primero que se lee.
  const titular = cobrado === 0 && prestado === 0 ? 'Hoy no se movió plata'
    : tocaba === 0 ? 'Hoy no tocaba cobrarle a nadie'
    : avance >= 100 ? 'Cobraste todo lo que tocaba'
    : avance >= 70 ? 'Buen día de cobro'
    : avance >= 40 ? 'Un día a medias'
    : 'Hoy se cobró poco'

  return {
    nombre: String(nombre || '').trim().split(/\s+/)[0] || '',
    titular,
    cobrado, tocaba, avance,
    faltoPorCobrar: Math.max(0, tocaba - cobrado),
    cobros: Number(c.cantidadHoy ?? 0),
    clientesHoy, clientesCobrados,
    clientesSinCobrar: Math.max(0, clientesHoy - clientesCobrados),
    // De lo cobrado, cuánto es ganancia y cuánto es plata tuya que vuelve.
    // `null` cuando el servidor no lo manda (a un cobrador no se le enseña la
    // ganancia del negocio): entonces el reparto no se pinta, no se pone en cero.
    interes: c.interesGanadoHoy == null ? null : Math.round(c.interesGanadoHoy),
    capitalDeVuelta: c.capitalRecuperadoHoy == null ? null : Math.round(c.capitalRecuperadoHoy),
    // Ganancia neta del día = interés cobrado − gastos. NUNCA recaudado − gastos.
    gananciaNetaHoy: c.interesGanadoHoy == null ? null : Math.round(c.interesGanadoHoy - gastos),
    // Lo que salió.
    prestado, prestamos: Number(a.prestamos?.cantidad ?? 0),
    gastos, gastosCuantos: Number(a.gastos?.cantidad ?? 0),
    retiros: Math.round(a.retiros?.monto ?? 0),
    inyecciones: Math.round(a.inyecciones?.monto ?? 0),
    // Lo que entró menos lo que salió HOY, en plata que se movió. No es ganancia.
    movimientoNeto: cobrado - prestado - gastos,
    // Contra ayer.
    ayer, vsAyer: ayer > 0 ? Math.round(((cobrado - ayer) / ayer) * 100) : null,
    semana,                                   // 7 días, hoy el último
    mejorDeLaSemana: semana.length > 0 && cobrado > 0 && cobrado >= Math.max(...semana),
    // Quién cobró (solo si hay equipo: uno solo no es un ranking).
    cobradores: (a.desgloseCobradores ?? []).map((x) => ({ nombre: x.nombre, monto: Math.round(x.monto ?? 0), pagos: Number(x.pagos ?? 0) })),
    // Cómo queda la cartera.
    enMora: Number(d?.clientes?.enMora ?? 0),
    enCaja: d?.finanzas?.cajaDisponible ?? null,
    enLaCalle: p.capitalEnCalle == null ? null : Math.round(p.capitalEnCalle),
    porCobrar: p.saldoPorCobrar == null ? null : Math.round(p.saldoPorCobrar),

    /* ── LO QUE SE PUEDE PREGUNTAR (viene con `?detalle=1`) ──
       El dueño, 20 sep 2026: «uno le da a una barrita y no le dice cuánto cobró…
       que sea más interactivo, que dé los datos que se necesitan sin sobrecargar
       la pantalla». Son las LISTAS detrás de cada cifra; salen del mismo bucle
       del servidor que las cifras, así que no pueden contradecirlas. */
    pagos: det.pagos ?? [],
    sinCobrar: det.sinCobrar ?? [],
    medios: det.medios ?? null,
    gastosLista: det.gastos ?? [],
    prestamosLista: (a.prestamos?.lista ?? []).map((x) => ({ id: x.id, cliente: x.cliente, monto: Math.round(x.monto ?? 0) })),
    // Día a día, con su cuenta de cobros. Sin detalle, solo el monto.
    dias: (det.semana ?? semana.map((monto) => ({ fecha: null, monto, cobros: null }))),
    promedioSemana: promedioDeLaSemana(semana),
    manana: det.manana ?? null,
    // El mes. Ganancia = interés cobrado − gastos. NUNCA recaudado − gastos.
    mes: {
      cobrado: Math.round(c.mes ?? 0), cobros: Number(c.cantidadMes ?? 0),
      interes: c.interesGanadoMes == null ? null : Math.round(c.interesGanadoMes),
      gastos: d?.finanzas?.gastosMes == null ? null : Math.round(d.finanzas.gastosMes),
      ganancia: (c.interesGanadoMes == null || d?.finanzas?.gastosMes == null) ? null
        : Math.round(c.interesGanadoMes - d.finanzas.gastosMes),
    },
  }
}

const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** «martes 15» a partir de '2026-09-15'. Un 'YYYY-MM-DD' es un día del
 *  calendario, no un instante: se parte a mano para que no se corra de día. */
/* EL PROMEDIO DE LA SEMANA, DE UNA SOLA FÓRMULA.
 *
 * El total entre los días que se enseñan, con los ceros dentro: es lo que hay
 * detrás del «69 % más que tu promedio ($722.795)» que ve el dueño, y cuadra
 * con el «en 7 días llevas $5.059.568» de la misma tarjeta.
 *
 * Vive aquí, y no en cada gráfica, porque el Inicio enseña la MISMA semana: con
 * dos fórmulas —por ejemplo, la media de los días con cobro— el mismo martes
 * sale «por encima» en una pantalla y «por debajo» en la otra. */
export function promedioDeLaSemana(montos = []) {
  if (!montos.length) return 0
  return Math.round(montos.reduce((a, b) => a + (Number(b) || 0), 0) / montos.length)
}

export function nombreDelDia(fecha) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(fecha || ''))
  if (!m) return null
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  return { dia: DIAS_LARGOS[d.getUTCDay()], corto: DIAS_LARGOS[d.getUTCDay()].slice(0, 3), numero: Number(m[3]), mes: MESES[d.getUTCMonth()] }
}

/**
 * El resumen en TEXTO, para mandarlo por WhatsApp a un socio o guardárselo.
 * Solo lo que ya está en pantalla, sin nombres de clientes: es plata del negocio,
 * no la lista de quién debe.
 */
export function textoParaCompartir(r, formatear, fecha = '') {
  const l = [`*Resumen del día*${fecha ? ` · ${fecha}` : ''}`, '']
  l.push(`Entraron: *${formatear(r.cobrado)}* en ${r.cobros} ${r.cobros === 1 ? 'cobro' : 'cobros'}`)
  if (r.tocaba > 0) l.push(`Tocaba cobrar ${formatear(r.tocaba)} → se cobró el ${r.avance}%`)
  if (r.interes != null && r.cobrado > 0) l.push(`Ganancia de hoy: *${formatear(r.interes)}* · capital que volvió: ${formatear(r.capitalDeVuelta)}`)
  if (r.prestado > 0) l.push(`Se prestó: ${formatear(r.prestado)} (${r.prestamos})`)
  if (r.gastos > 0) l.push(`Gastos: ${formatear(r.gastos)}`)
  if (r.clientesSinCobrar > 0) l.push(`Quedaron sin cobrar: ${r.clientesSinCobrar} ${r.clientesSinCobrar === 1 ? 'cliente' : 'clientes'}`)
  if (r.manana) l.push('', r.manana.monto > 0 ? `Mañana toca cobrar ${formatear(r.manana.monto)} a ${r.manana.clientes} ${r.manana.clientes === 1 ? 'cliente' : 'clientes'}` : 'Mañana no toca cobrarle a nadie')
  if (r.enCaja != null) l.push(`En caja: ${formatear(r.enCaja)}`)
  return l.join('\n')
}

/* ── EL RESUMEN DE OTRO DÍA (17 oct 2026) ──────────────────────────────────
 * La notificación lleva su fecha (`?resumen=AAAA-MM-DD`). Si es hoy se abre la
 * pantalla completa; si es otro día, una tarjeta con lo que quedó guardado esa
 * noche en la notificación. La pantalla completa no sirve para un día pasado:
 * se arma con el Inicio de HOY y enseñaría las cifras de hoy con fecha de ayer. */

/** `param` es lo que trae `?resumen=`. Devuelve null, {tipo:'hoy'} o {tipo:'otro', fecha}. */
export function queResumenAbrir(param, hoy) {
  if (param === '1') return { tipo: 'hoy' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(param || ''))) return null
  return param === hoy ? { tipo: 'hoy' } : { tipo: 'otro', fecha: param }
}

/** Las cifras que guardó la notificación del resumen de esa fecha, o null. */
export function resumenGuardado(notificaciones, fecha) {
  for (const n of notificaciones ?? []) {
    if (n?.tipo !== 'resumen_dia') continue
    try {
      const d = JSON.parse(n.datos || '{}')
      if (d?.fecha === fecha) { const { href, ...cifras } = d; return cifras }
    } catch { /* datos rotos: se sigue buscando */ }
  }
  return null
}

/**
 * Resumen agregado de los últimos 7 días, derivado 100% de `r.dias` (cero
 * consultas extra al servidor). Usa la misma fórmula de promedio que
 * `promedioDeLaSemana` para que las pantallas nunca se contradigan.
 */
export function armarResumenSemana(r) {
  const dias = Array.isArray(r?.dias) ? r.dias : []
  const montos = dias.map((d) => Math.round(Number(d?.monto) || 0))
  const totalCobrado = montos.reduce((a, b) => a + b, 0)
  const totalCobros = dias.reduce((a, d) => a + (Number(d?.cobros) || 0), 0)
  const hayConteoCobros = dias.some((d) => d?.cobros != null)
  const diasConCobro = montos.filter((m) => m > 0).length
  const totalDias = dias.length
  const promedioDiario = promedioDeLaSemana(montos)

  let mejorDia = null
  for (const d of dias) {
    const monto = Math.round(Number(d?.monto) || 0)
    if (monto <= 0) continue
    if (!mejorDia || monto > mejorDia.monto) {
      const info = d?.fecha ? nombreDelDia(d.fecha) : null
      mejorDia = {
        fecha: d?.fecha ?? null,
        etiqueta: info ? `${info.dia.charAt(0).toUpperCase()}${info.dia.slice(1)} ${info.numero}` : 'Mejor día',
        monto,
        cobros: d?.cobros == null ? null : Number(d.cobros),
      }
    }
  }

  let rangoTexto = 'Últimos 7 días'
  if (dias.length >= 2 && dias[0]?.fecha && dias[dias.length - 1]?.fecha) {
    const ini = nombreDelDia(dias[0].fecha)
    const fin = nombreDelDia(dias[dias.length - 1].fecha)
    if (ini && fin) {
      rangoTexto = ini.mes === fin.mes
        ? `${ini.numero} al ${fin.numero} de ${fin.mes}`
        : `${ini.numero} ${ini.mes.slice(0, 3)} al ${fin.numero} ${fin.mes.slice(0, 3)}`
    }
  }

  return {
    totalCobrado,
    totalCobros: hayConteoCobros ? totalCobros : null,
    diasConCobro,
    totalDias,
    promedioDiario,
    mejorDia,
    rangoTexto,
  }
}

/**
 * El resumen SEMANAL en texto para WhatsApp (sin nombres de clientes).
 */
export function textoParaCompartirSemana(r, formatear) {
  const s = armarResumenSemana(r)
  const l = [`*Resumen semanal* · ${s.rangoTexto}`, '']
  l.push(`Total cobrado (7 días): *${formatear(s.totalCobrado)}*${s.totalCobros != null ? ` en ${s.totalCobros} ${s.totalCobros === 1 ? 'cobro' : 'cobros'}` : ''}`)
  l.push(`Promedio diario: ${formatear(s.promedioDiario)} · ${s.diasConCobro} de ${s.totalDias || 7} días con cobro`)
  if (s.mejorDia) {
    l.push(`Mejor día: *${s.mejorDia.etiqueta}* (${formatear(s.mejorDia.monto)})`)
  }
  if (r?.mes?.ganancia != null) {
    l.push(`Ganancia acumulada del mes: *${formatear(r.mes.ganancia)}* (interés menos gastos)`)
  }
  if (r?.enCaja != null) l.push(`En caja: ${formatear(r.enCaja)}`)
  return l.join('\n')
}

/** '2026-10-16' → «jueves 16 de octubre». */
export function fechaLarga(fecha) {
  return new Date(`${fecha}T12:00:00Z`)
    .toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .replace(',', '')
}
