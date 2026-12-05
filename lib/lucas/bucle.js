/* ══ EL BUCLE DE LUCAS ════════════════════════════════════════════════════════
 *
 * Antes Lucas usaba SOLO la primera herramienta que pedía el modelo: una cosa
 * por mensaje, y sin poder consultar más que el nombre de un cliente.
 *
 * Ahora, hasta 5 vueltas por mensaje:
 *   · las CONSULTAS se ejecutan en el acto y su resultado vuelve al modelo;
 *   · las ESCRITURAS no se ejecutan: se juntan en un plan y ahí termina el
 *     turno (la tarjeta pide confirmar);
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

const ESTADOS = {
  lookup_client: 'Buscando...', buscar_clientes: 'Buscando clientes...', ficha_cliente: 'Abriendo la ficha...',
  historial_cliente: 'Mirando el historial...', ver_prestamo: 'Mirando el préstamo...', cuota_que_toca: 'Mirando la cuota...',
  liquidacion: 'Sacando cuánto para saldar...', buscar_prestamos: 'Buscando préstamos...', cobros_de_hoy: 'Mirando los cobros de hoy...',
  clientes_en_mora: 'Mirando la mora...', caja_del_dia: 'Mirando la caja...', caja_de_cobrador: 'Mirando la caja del cobrador...',
  plata_por_cuenta: 'Mirando las cuentas...', ver_rutas: 'Mirando las rutas...', ver_ruta: 'Mirando la ruta...',
  resumen_del_negocio: 'Mirando el resumen...', ver_capital: 'Mirando el capital...', movimientos_de_capital: 'Mirando el capital...',
  ver_gastos: 'Mirando los gastos...', reporte_del_dia: 'Sacando el reporte...', cobros_del_mes: 'Mirando el mes...',
  ingresos: 'Sacando la ganancia...', ver_clavos: 'Mirando los clavos...', calendario_de_cobros: 'Mirando el calendario...',
  ver_cobradores: 'Mirando los cobradores...', no_puedo: 'Pensando...',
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
export async function correrBucle({ mensajes, llamarModelo, ejecutarConsulta, emitir = () => {}, respaldo = async () => null, maxVueltas = MAX_VUELTAS }) {
  const meta = { vueltas: 0, herramientas: [], usage: { entrada: 0, salida: 0 } }
  const hilo = [...mensajes]
  const llamar = async (tool_choice) => {
    const r = await llamarModelo({ mensajes: hilo, tool_choice })
    meta.vueltas++
    meta.usage.entrada += r?.usage?.prompt_tokens ?? 0
    meta.usage.salida += r?.usage?.completion_tokens ?? 0
    return { textContent: r?.textContent ?? '', toolCalls: r?.toolCalls ?? [] }
  }
  const comoPlan = (escrituras, consultas) => ({
    tipo: 'plan', pasos: escrituras.map((t) => ({ tool: t.name, input: t.input ?? {} })), consultasDeLaVuelta: consultas, meta,
  })

  for (let v = 0; v < maxVueltas; v++) {
    const { textContent, toolCalls } = await llamar('auto')
    if (!toolCalls.length) {
      if (textContent.trim()) return { tipo: 'texto', texto: textoFinal(textContent), meta }
      // Vacío: forzar texto, luego el respaldo, luego pedir que lo repita.
      const r2 = await llamar('none')
      if (r2.textContent.trim()) return { tipo: 'texto', texto: textoFinal(r2.textContent), meta }
      const r3 = await respaldo(hilo).catch(() => null)
      const escriturasR3 = (r3?.toolCalls ?? []).filter((t) => entrada(t.name)?.tipo === 'accion')
      if (escriturasR3.length) return comoPlan(escriturasR3, [])
      if (r3?.textContent?.trim()) return { tipo: 'texto', texto: textoFinal(r3.textContent), meta }
      return { tipo: 'texto', texto: NO_ENTENDI, meta }
    }

    meta.herramientas.push(...toolCalls.map((t) => t.name))
    const escrituras = toolCalls.filter((t) => entrada(t.name)?.tipo === 'accion')
    const consultas = toolCalls.filter((t) => entrada(t.name)?.tipo !== 'accion')
    const resultados = await Promise.all(consultas.map(async (t) => {
      if (!entrada(t.name)) return `La herramienta ${t.name} no existe. Usa solo las que tienes.`
      emitir({ type: 'status', text: ESTADOS[t.name] ?? 'Consultando...' })
      try { return await ejecutarConsulta(t.name, t.input ?? {}) } catch (e) { return `No se pudo consultar: ${e?.message ?? e}` }
    }))
    if (escrituras.length) return comoPlan(escrituras, consultas.map((t) => t.name))
    hilo.push(comoMensaje(textContent, consultas))
    consultas.forEach((t, k) => hilo.push({ role: 'tool', tool_call_id: t.id, content: resultados[k] }))
  }

  const ultimo = await llamar('none')
  return { tipo: 'texto', texto: ultimo.textContent.trim() ? textoFinal(ultimo.textContent) : NO_ENTENDI, meta }
}
