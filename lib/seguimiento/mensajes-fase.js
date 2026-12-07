/* ══ LOS MENSAJES DE WHATSAPP POR FASE (6 dic 2026) ═══════════════════════════
 *
 * «Los mensajes son genéricos» fue una de las razones por las que Carlos dejó
 * la lista vieja. Aquí cada fase tiene al menos tres variantes, todas con los
 * datos del negocio (nombre, clientes, días que cobró, vencimiento y lo que le
 * dijo al bot), y se rota: la variante que ya se le mandó a un negocio queda
 * en su evento `atencion_seguimiento` y no se repite hasta agotar las demás.
 *
 * Los textos de base los escribió Carlos en la especificación (vencida, vence
 * pronto, probando, cargando); las demás variantes siguen su tono. Ninguna
 * promete más días de prueba: la prueba nunca pasa de 14 días.
 */

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** «2026-12-01» → «1 de diciembre». A mano: el ICU de Node mete un «de» de más en algunos formatos. */
export function fechaLarga(dia) {
  if (!dia) return null
  const [, m, d] = String(dia).slice(0, 10).split('-').map(Number)
  if (!m || !d) return null
  return `${d} de ${MESES[m - 1]}`
}

export function primerNombre(nombre) {
  const p = String(nombre ?? '').trim().split(/\s+/)[0]
  if (!p) return null
  return p.charAt(0).toLocaleUpperCase('es') + p.slice(1).toLocaleLowerCase('es')
}

/**
 * Lo que le dijo al bot a «¿cuántos clientes tienes?». Casi siempre es un botón
 * con un rango (`BotLead.cantClientes`: «20_50», «menos_de_20», «mas_de_100»,
 * medido el 6 dic 2026); a veces, un número escrito.
 * @returns {{ frase: string, corto: string, tope: number } | null}
 */
export function loQueDijo(texto) {
  const t = String(texto ?? '').trim().toLowerCase()
  if (!t) return null
  let m = t.match(/^menos[\s_]+de[\s_]+(\d+)$/)
  if (m) return { frase: `menos de ${m[1]}`, corto: `menos de ${m[1]}`, tope: Number(m[1]) }
  m = t.match(/^m[aá]s[\s_]+de[\s_]+(\d+)$/)
  if (m) return { frase: `más de ${m[1]}`, corto: `más de ${m[1]}`, tope: Infinity }
  m = t.match(/^(\d+)[\s_–-]+(?:a[\s_]+)?(\d+)$/)
  if (m) return { frase: `entre ${m[1]} y ${m[2]}`, corto: `${m[1]}–${m[2]}`, tope: Number(m[2]) }
  m = t.replace(/[.,](?=\d{3}\b)/g, '').match(/\d+/)
  const n = m ? Number(m[0]) : 0
  return n >= 1 ? { frase: `como ${n}`, corto: String(n), tope: n } : null
}

/** Lo que dijo, si todavía le faltan clientes por pasar. */
const faltaDeLoQueDijo = (d) => { const dijo = loQueDijo(d.dijo); return dijo && d.clientes < dijo.tope ? dijo : null }

const cuenta = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`
const clientes = (n) => cuenta(n, 'cliente', 'clientes')
const dias = (n) => cuenta(n, 'día', 'días')
const conTus = (n) => (n === 1 ? 'con 1 cliente' : `con tus ${clientes(n)}`)

/** Cuándo vence o venció, como se diría en voz alta. */
function cuando(d, siNoSe) {
  const n = d.diasParaVencer
  if (n == null || !d.venceDia) return siNoSe
  if (n === 0) return 'hoy'
  if (n === 1) return 'mañana'
  if (n === -1) return 'ayer'
  return `el ${fechaLarga(d.venceDia)}`
}

/** Lo que alcanzó a hacer: cobrar, o al menos cargar. */
const hizo = (d) => (d.diasCobro >= 1 ? `cobrar ${dias(d.diasCobro)} ${conTus(d.clientes)}` : `cargar ${clientes(d.clientes)}`)
const lleva = (d) => (d.diasCobro >= 1 ? `${dias(d.diasCobro)} cobrando ${conTus(d.clientes)}` : `${clientes(d.clientes)} cargados`)

/* Cada variante recibe { saludo, firma, ...datos } y devuelve el resto del texto. */
export const VARIANTES = {
  vencida: [
    (d) => `Vi que alcanzaste a ${hizo(d)} en la app. Se te venció la prueba ${cuando(d, 'hace unos días')}. ¿Qué te faltó para seguir? Si quieres dejarla activa te paso cómo pagar por Nequi, y todo lo que cargaste sigue ahí.`,
    (d) => `Tu prueba terminó ${cuando(d, 'hace unos días')}, pero tus ${clientes(d.clientes)}${d.diasCobro >= 1 ? ` y los cobros de ${dias(d.diasCobro)}` : ''} siguen guardados tal cual los dejaste. ¿Te sirvió para llevar la cartera? Si quieres seguir, te paso cómo pagar y sigues donde ibas.`,
    (d) => `Te escribo porque ${d.diasCobro >= 1 ? `le diste uso de verdad a la app: ${lleva(d)}` : `cargaste ${clientes(d.clientes)} en la app`}, y la prueba se venció ${cuando(d, 'hace unos días')}. Cuéntame con confianza: ¿qué no te convenció? Me sirve mucho saberlo, y si quieres seguir la dejamos activa hoy mismo.`,
  ],
  vence_pronto: [
    (d) => `Ya llevas ${lleva(d)}. Tu prueba vence ${cuando(d, 'en estos días')}. ¿Cómo te ha ido? Si quieres seguir, te paso cómo pagar y no pierdes nada de lo que llevas.`,
    (d) => `Te aviso con tiempo: tu prueba vence ${cuando(d, 'en estos días')}. Ya tienes ${clientes(d.clientes)} en la app; sería una lástima volver al cuaderno. ¿Te paso cómo dejarla activa?`,
    (d) => `¿Cómo vas con la app? Veo que ya ${d.diasCobro >= 1 ? `cobraste ${dias(d.diasCobro)} ${conTus(d.clientes)}` : `cargaste ${clientes(d.clientes)}`}. La prueba vence ${cuando(d, 'en estos días')}; si tienes alguna duda antes de decidir, escríbeme y la resolvemos.`,
  ],
  usando: [
    (d) => `Vi que ya llevas ${dias(d.diasCobro)} registrando cobros ${conTus(d.clientes)}. Vas muy bien. ¿Hay algo que te esté costando o que quieras que la app haga distinto?`,
    (d) => `Ya son ${dias(d.diasCobro)} cobrando en la app. ¿Ya miraste la Caja al final del día? Ahí ves cuánto cobraste y cuánto prestaste, sin sacar cuentas a mano.`,
    (d) => `Te escribo para saber cómo te ha ido ${conTus(d.clientes)} en la app.${d.venceDia && d.diasParaVencer > 1 ? ` Tu prueba va hasta el ${fechaLarga(d.venceDia)}.` : ''} Si tienes cobradores, también pueden registrar los cobros desde su celular. ¿Te muestro cómo?`,
  ],
  probando: [
    (d) => (d.diasCobro >= 1
      ? `Ya cargaste ${clientes(d.clientes)} y registraste cobros ${dias(d.diasCobro)}. Lo que hace la diferencia es anotarlos todos los días: ¿te muestro cómo hacerlo rápido? Son 2 minutos.`
      : `Ya cargaste ${clientes(d.clientes)}, eso es lo más difícil. Lo que sigue es registrar los cobros del día: ¿te muestro cómo? Son 2 minutos.`),
    (d) => `Vi tus ${clientes(d.clientes)} en la app. Cuando salgas a cobrar, abre «Cobrar hoy»: ahí te salen todos y con un toque anotas lo que te pagó cada uno. ¿Ya lo probaste?`,
    (d) => `Ya tienes ${clientes(d.clientes)} cargados. Si registras los cobros en la app, en la noche ves cuánto recogiste sin sacar cuentas. ¿Tienes alguna duda para empezar?`,
  ],
  cargando: [
    (d) => {
      const dijo = faltaDeLoQueDijo(d)
      return dijo
        ? `Ya llevas ${clientes(d.clientes)} en la app y me dijiste que tienes ${dijo.frase}. Si me mandas foto de tu cuaderno, te ayudo a pasar los que faltan.`
        : `Vi que ya empezaste: llevas ${clientes(d.clientes)}. ¿Cuántos clientes tienes en total? Si me mandas foto de tu cuaderno, te ayudo a pasarlos.`
    },
    (d) => `Pasar la cartera es lo que más trabajo da, y ya vas con ${clientes(d.clientes)}. Si quieres te ahorro tiempo: mándame fotos del cuaderno o tu Excel y te ayudo a pasarlos.`,
    (d) => {
      const dijo = faltaDeLoQueDijo(d)
      return `¿Cómo vas pasando los clientes? Ya tienes ${clientes(d.clientes)}${dijo ? ` (me dijiste que eran ${dijo.frase})` : ''}. Un truco: en la app le puedes dictar los clientes a Lucas y él los anota. ¿Te muestro?`
    },
  ],
  sin_cargar: [
    (d) => {
      const dijo = loQueDijo(d.dijo)
      return dijo
        ? `Vi que te registraste en la app. Me dijiste que tienes ${dijo.frase} clientes: si me mandas foto de tu cuaderno, te ayudo a pasarlos.`
        : `Vi que te registraste en la app. ¿Cuántos clientes tienes en total? Si me mandas foto de tu cuaderno, te ayudo a pasarlos.`
    },
    (d) => {
      const dijo = loQueDijo(d.dijo)
      return `Para que la app te sirva, lo primero es pasar tus clientes${dijo ? ` (me dijiste que son ${dijo.frase})` : ''}. Si quieres, me mandas fotos del cuaderno y te ayudo. ¿Te parece?`
    },
    () => '¿Pudiste entrar a la app? Si te enredaste en algo, dime y lo vemos juntos. Empezar es sencillo: creas un cliente con su préstamo y la app te arma los cobros.',
  ],
  perdida: [
    (d) => `Hace un tiempo probaste la app${d.clientes > 0 ? ` y alcanzaste a cargar ${clientes(d.clientes)}` : ''}. ¿Qué fue lo que no te sirvió? Me ayuda mucho saberlo para mejorarla.`,
    () => 'Te escribo solo para saber cómo llevas hoy la cartera. Si en algún momento quieres volver a la app, lo que cargaste sigue guardado.',
    () => 'Hicimos cambios en la app desde que la probaste. Si quieres darle otra mirada, escríbeme y te muestro lo nuevo en 5 minutos.',
  ],
}

/** La primera variante que no se le ha mandado; si ya fueron todas, la más vieja. */
export function elegirVariante(fase, usadas = []) {
  const n = VARIANTES[fase]?.length ?? 0
  if (n === 0) return null
  const ultimaVez = new Map()
  usadas.forEach((v, i) => ultimaVez.set(v, i))
  let mejor = 0
  for (let i = 0; i < n; i++) {
    const vez = ultimaVez.get(`${fase}:${i}`)
    if (vez === undefined) return i
    if (vez < ultimaVez.get(`${fase}:${mejor}`)) mejor = i
  }
  return mejor
}

/**
 * El mensaje para un negocio.
 * @param {{ fase, nombre, clientes, diasCobro, venceDia, diasParaVencer, dijo }} fila
 * @param {{ quien: string, usadas?: string[], indice?: number }} opciones  `indice` fuerza una variante
 * @returns {{ texto: string, variante: string } | null}
 */
export function mensajeDe(fila, { quien = 'Carlos', usadas = [], indice } = {}) {
  const variantes = VARIANTES[fila.fase]
  if (!variantes) return null
  const i = indice != null ? ((indice % variantes.length) + variantes.length) % variantes.length : elegirVariante(fila.fase, usadas)
  const nombre = primerNombre(fila.nombre)
  const d = { ...fila, clientes: Number(fila.clientes) || 0, diasCobro: Number(fila.diasCobro) || 0 }
  const texto = `${nombre ? `Hola ${nombre}` : 'Hola'}, soy ${quien} de Control Finanzas. ${variantes[i](d)}`
  return { texto, variante: `${fila.fase}:${i}` }
}
