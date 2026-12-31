/* ══ EL BUCLE DE LUCAS ════════════════════════════════════════════════════════
 *
 * Antes Lucas usaba SOLO la primera herramienta que pedía el modelo: una cosa
 * por mensaje, y sin poder consultar más que el nombre de un cliente.
 *
 * Ahora, hasta 5 vueltas por mensaje:
 *   · las CONSULTAS se ejecutan en el acto y su resultado vuelve al modelo;
 *   · las ESCRITURAS no se ejecutan: se anotan como «paso N» y el modelo sigue
 *     (DeepSeek pide de a una por vuelta: sin esto, «crea a Camilo y préstale»
 *     salía con un solo paso). Cuando deja de pedir, sale el plan y la
 *     tarjeta pide confirmar;
 *   · el texto libre nunca confirma nada: si «suena a hecho» sin plan, se
 *     cambia por la petición de confirmar en la tarjeta (regla de antes).
 * El modelo, las consultas y el respaldo se inyectan: el bucle se prueba con
 * un modelo guionado. Plan 2026-12-04-lucas-super-empleado, Task 4. */
import { entrada } from '@/lib/lucas/catalogo'

export const MAX_VUELTAS = 5
const NO_ENTENDI = 'No entendí bien, ¿puedes repetirlo de otra forma?'
const PIDE_TARJETA = 'Para registrar esto necesito que confirmes los datos en la tarjeta. ¿Puedes repetirme el monto y a quién es el cobro?'
// Lo que dice que YA HIZO algo (primera persona o «ya quedó»), no «la lista» ni
// «listo para renovar»: con las consultas, esas palabras salen en respuestas normales.
const SUENA_A_HECHO = /\b(registré|creé|guardé|anoté|aboné|ya (qued[óo]|est[áa]) (registrad|guardad|anotad|cread|hech)|listo,? (ya )?(le |te )?(registr|anot|cre|guard))/i

/* ¿PREGUNTA POR LO QUE PAGÓ ALGUIEN? (6 dic 2026, producción): a «¿cuánto abonó?»
   Lucas contestó «Brayan pagó $40.000 (cuota completa)» sin consultar, con la
   cuota de una lista anterior. No había pagado. Esa pregunta obliga a consultar
   en el mismo mensaje. «Ana me pagó 20 mil» es otra cosa: es anotar un pago. */
const PAGO = String.raw`(?:pag[oó]|abon[oó]|dio|entreg[oó]|consign[oó])(?![a-zñáéíóú])`
const PREGUNTA_PAGO = [
  new RegExp(String.raw`\bcu[aá]nto\b[^.?!\n]{0,25}?\b` + PAGO, 'i'),
  new RegExp(String.raw`\bqu[eé]\s+(?:me\s+|le\s+|te\s+)?` + PAGO, 'i'),
  new RegExp(String.raw`\bya\s+(?:me\s+|le\s+|te\s+)?` + PAGO + String.raw`[^\n]*\?`, 'i'),
  new RegExp(String.raw`^\s*¿?\s*` + PAGO + String.raw`[^\n]*\?`, 'i'),
]
/** ¿El mensaje pregunta cuánto pagó o si ya pagó alguien? */
export function preguntaPorUnPago(texto = '') {
  return PREGUNTA_PAGO.some((re) => re.test(String(texto)))
}
const NO_PUDE_MIRAR = 'No pude mirar los pagos en este momento. Ábrelo en su préstamo o pregúntamelo otra vez en un momento.'

const ESTADOS = {
  lookup_client: 'Buscando...', buscar_clientes: 'Buscando clientes...', ficha_cliente: 'Abriendo la ficha...',
  historial_cliente: 'Mirando el historial...', ver_prestamo: 'Mirando el préstamo...', cuota_que_toca: 'Mirando la cuota...',
  liquidacion: 'Sacando cuánto para saldar...', buscar_prestamos: 'Buscando préstamos...', cobros_de_hoy: 'Mirando los cobros de hoy...',
  clientes_en_mora: 'Mirando la mora...', caja_del_dia: 'Mirando la caja...', caja_de_cobrador: 'Mirando la caja del cobrador...',
  plata_por_cuenta: 'Mirando las cuentas...', ver_rutas: 'Mirando las rutas...', ver_ruta: 'Mirando la ruta...',
  resumen_del_negocio: 'Mirando el resumen...', ver_capital: 'Mirando el capital...', movimientos_de_capital: 'Mirando el capital...',
  ver_gastos: 'Mirando los gastos...', reporte_del_dia: 'Sacando el reporte...', cobros_del_mes: 'Mirando el mes...',
  ingresos: 'Sacando la ganancia...', ver_clavos: 'Mirando los clavos...', calendario_de_cobros: 'Mirando el calendario...',
  ver_cobradores: 'Mirando los cobradores...', ver_socios: 'Mirando los socios...', preparar_archivo: 'Armando el archivo...', ofrecer_opciones: 'Pensando...', ensenar: 'Buscando el tutorial...', no_puedo: 'Pensando...',
}

const comoMensaje = (textContent, toolCalls) => ({
  role: 'assistant',
  content: textContent || '',
  tool_calls: toolCalls.map((t) => ({ id: t.id, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.input ?? {}) } })),
})

function textoFinal(texto) {
  return SUENA_A_HECHO.test(texto) ? PIDE_TARJETA : texto
}

/**
 * @param {{ mensajes: object[], llamarModelo: (p:{mensajes:object[], tool_choice:string}) => Promise<{textContent:string, toolCalls:{id,name,input}[], usage?:{prompt_tokens?:number, completion_tokens?:number}}>,
 *   ejecutarConsulta: (nombre:string, input:object) => Promise<string>, emitir?: (e:object) => void,
 *   respaldo?: (mensajes:object[]) => Promise<{textContent:string, toolCalls:object[]}|null>, maxVueltas?: number }} p
 */
export async function correrBucle({ mensajes, llamarModelo, ejecutarConsulta, emitir = () => {}, respaldo = async () => null, ensayar = async () => null, maxVueltas = MAX_VUELTAS, exigirConsulta = false }) {
  const meta = { vueltas: 0, herramientas: [], usage: { entrada: 0, salida: 0 }, rechazos: [] }
  const hilo = [...mensajes]
  const llamar = async (tool_choice) => {
    const r = await llamarModelo({ mensajes: [...hilo], tool_choice })
    meta.vueltas++
    meta.usage.entrada += r?.usage?.prompt_tokens ?? 0
    meta.usage.salida += r?.usage?.completion_tokens ?? 0
    return { textContent: r?.textContent ?? '', toolCalls: r?.toolCalls ?? [] }
  }
  // Las escrituras se van anotando como pasos; el plan sale cuando el modelo
  // deja de pedir (DeepSeek pide de a una herramienta por vuelta).
  const pasos = []
  const consultasHechas = []
  /* DOS CLIENTES CON EL MISMO NOMBRE (Task 18, medido el 5 dic): con «Juan me
     pagó 20 mil» y dos Juan, 1 de cada 3 veces el modelo escogía uno y sacaba la
     tarjeta. Los ids que salieron JUNTOS en una búsqueda de varios clientes no
     pueden ir a una escritura en el mismo mensaje: primero se pregunta cuál. */
  const idsAmbiguos = new Set()
  const comoPlan = () => ({ tipo: 'plan', pasos, consultasDeLaVuelta: consultasHechas, meta })
  /* Un ensayo rechazado deja el plan cojo («crea a Rubén» sin su préstamo).
     Mientras no se arregle, lo que el modelo diga (su pregunta) es la
     respuesta; el plan se arma de nuevo cuando conteste. */
  let sinArreglar = 0
  const cierre = (texto) => {
    if (!sinArreglar && pasos.length) return comoPlan()
    if (texto?.trim()) return { tipo: 'texto', texto: textoFinal(texto), meta }
    if (pasos.length) return { tipo: 'texto', texto: `No pude armarlo: ${meta.rechazos.at(-1)?.error ?? 'faltan datos'} ¿Me lo repites con ese dato?`, meta }
    return null
  }
  const anotar = (t, ensayo) => {
    pasos.push({ tool: t.name, input: t.input ?? {}, ...(ensayo && { ensayo }) })
    const n = pasos.length
    return `Anotado como paso ${n} del plan (el usuario lo confirma en la tarjeta; todavía NO está hecho). Si otro paso necesita el id de este, pon "@paso${n}". Si el usuario pidió algo más en su mensaje, llama ya la siguiente herramienta; si no, termina sin texto.`
  }

  let consulto = false
  let exigida = false
  for (let v = 0; v < maxVueltas; v++) {
    let { textContent, toolCalls } = await llamar('auto')
    /* Preguntó por un pago y el modelo contesta sin haber consultado: esa
       respuesta no vale. Se le pide otra vez con una consulta obligada; si no se
       puede, se dice que no se pudo mirar, nunca la cifra de memoria. */
    if (!toolCalls.length && exigirConsulta && !consulto && !exigida && !pasos.length) {
      exigida = true
      try {
        ({ textContent, toolCalls } = await llamar('required'))
      } catch {
        return { tipo: 'texto', texto: NO_PUDE_MIRAR, meta }
      }
      if (!toolCalls.length) return { tipo: 'texto', texto: NO_PUDE_MIRAR, meta }
    }
    if (!toolCalls.length) {
      if (pasos.length || sinArreglar) return cierre(textContent)
      if (textContent.trim()) return { tipo: 'texto', texto: textoFinal(textContent), meta }
      // Vacío: forzar texto, luego el respaldo, luego pedir que lo repita.
      const r2 = await llamar('none')
      if (r2.textContent.trim()) return { tipo: 'texto', texto: textoFinal(r2.textContent), meta }
      const r3 = await respaldo(hilo).catch(() => null)
      const escriturasR3 = (r3?.toolCalls ?? []).filter((t) => entrada(t.name)?.tipo === 'accion')
      if (escriturasR3.length) { escriturasR3.forEach(anotar); return comoPlan() }
      if (r3?.textContent?.trim()) return { tipo: 'texto', texto: textoFinal(r3.textContent), meta }
      return { tipo: 'texto', texto: NO_ENTENDI, meta }
    }

    meta.herramientas.push(...toolCalls.map((t) => t.name))
    // Una escritura que se puede ensayar (crear_prestamo) se ensaya en el servidor
    // ANTES de anotarla: si no pasa, el modelo ve por qué y no entra al plan.
    const ensayos = new Map()
    const resultados = await Promise.all(toolCalls.map(async (t) => {
      const e = entrada(t.name)
      if (!e) return `La herramienta ${t.name} no existe. Usa solo las que tienes.`
      if (e.tipo === 'accion') {
        const usaAmbiguo = Object.values(t.input ?? {}).some((v) => typeof v === 'string' && idsAmbiguos.has(v))
        if (usaAmbiguo) {
          const error = 'Salieron varios clientes con ese nombre y no dijo cuál.'
          meta.rechazos.push({ tool: t.name, error })
          sinArreglar++
          return `Así NO se puede: ${error} Si ya lo dijo, búscalo por su nombre completo o su cédula; si no, pregúntale cuál con ofrecer_opciones (un botón por cliente, con su cédula).`
        }
        const r = await Promise.resolve(ensayar(t.name, t.input ?? {})).catch((err) => ({ ok: false, error: err?.message ?? String(err) }))
        if (r && r.ok === false) {
          meta.rechazos.push({ tool: t.name, error: r.error })
          sinArreglar++
          return `Así NO se puede: ${r.error} Este paso no quedó en el plan: corrígelo o pregúntale al usuario lo que falta.`
        }
        if (r && meta.rechazos.some((x) => x.tool === t.name)) sinArreglar = Math.max(0, sinArreglar - 1)
        ensayos.set(t, r?.ensayo)
        return null
      }
      consultasHechas.push(t.name)
      consulto = true
      emitir({ type: 'status', text: ESTADOS[t.name] ?? 'Consultando...' })
      try {
        const res = await ejecutarConsulta(t.name, t.input ?? {})
        if (t.name === 'lookup_client' && typeof res === 'string' && res.includes(' | ')) {
          for (const m of res.matchAll(/\[(?:p?id):([a-z0-9]+)\]/gi)) idsAmbiguos.add(m[1])
        }
        return res
      } catch (err) { return `No se pudo consultar: ${err?.message ?? err}` }
    }))
    // En el orden en que las pidió: así el número de paso es el que él ve.
    toolCalls.forEach((t, k) => { if (resultados[k] === null) resultados[k] = anotar(t, ensayos.get(t)) })
    hilo.push(comoMensaje(textContent, toolCalls))
    toolCalls.forEach((t, k) => hilo.push({ role: 'tool', tool_call_id: t.id, content: resultados[k] }))
  }

  if (pasos.length && !sinArreglar) return comoPlan()
  const ultimo = await llamar('none')
  return { tipo: 'texto', texto: ultimo.textContent.trim() ? textoFinal(ultimo.textContent) : NO_ENTENDI, meta }
}
