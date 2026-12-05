/* ══ LO QUE LUCAS PROPONE ═════════════════════════════════════════════════════
 * Carlos, 4 dic 2026: «nada de preguntas genéricas, nada de preguntas
 * inservibles». Cada propuesta sale de una cifra real mayor que cero y de una
 * herramienta que el rol tiene; nunca de una lista fija. Máx. 3, en este orden:
 * lo que falta cobrar hoy, gastos por aprobar, la mora fuerte, préstamos por
 * aprobar. Sin clientes, primero subir la cartera.
 * Spec 2026-12-05-lucas-identidad-design (cápsula y «Te lo hago ya»), Task 14. */

const MAX = 3
const pesos = (n) => `$${Math.round(Number(n) || 0).toLocaleString('es-CO')}`
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

/**
 * @param {{ clientes: number, faltanHoy: {cuantos, monto}, moraFuerte: {nombre, dias, saldo}|null,
 *   gastosPendientes: {cuantos, monto}, prestamosPorAprobar: number }} estado
 * @param {string[]} herramientas  las del rol (`herramientasPara(rol)`)
 * @returns {{ texto: string, detalle: string, pide: string, aviso: string, rojo?: boolean }[]}
 */
export function sugerencias(estado = {}, herramientas = []) {
  const tiene = (h) => herramientas.includes(h)
  const out = []
  if (!(estado.clientes > 0) && tiene('crear_prestamo')) {
    out.push({ texto: 'Sube tu cartera', detalle: 'Fotos del cuaderno, tu Excel o dímelos aquí', pide: 'Quiero pasar mi cuaderno a la app', aviso: 'Pasemos tu cuaderno a la app' })
  }
  const f = estado.faltanHoy ?? {}
  if (f.cuantos > 0 && tiene('register_payment')) {
    out.push({ texto: 'Anotar los pagos que faltan', detalle: `${plural(f.cuantos, 'cliente', 'clientes')} · ${pesos(f.monto)}`, pide: '¿Quiénes me faltan por pagar hoy?', aviso: `${plural(f.cuantos, 'cliente', 'clientes')} te faltan por pagar hoy` })
  }
  const g = estado.gastosPendientes ?? {}
  if (g.cuantos > 0 && tiene('aprobar_gasto')) {
    out.push({ texto: 'Revisar los gastos por aprobar', detalle: `${plural(g.cuantos, 'gasto', 'gastos')} · ${pesos(g.monto)}`, pide: '¿Qué gastos tengo por aprobar?', aviso: `${plural(g.cuantos, 'gasto espera', 'gastos esperan')} tu visto bueno` })
  }
  const m = estado.moraFuerte
  if (m?.nombre && m.dias > 0 && tiene('ficha_cliente')) {
    out.push({ texto: `Llamar a ${m.nombre}`, detalle: `${m.dias} días sin pagar · ${pesos(m.saldo)}`, pide: `¿Cómo va ${m.nombre}?`, aviso: `${m.nombre} lleva ${m.dias} días sin pagar`, rojo: true })
  }
  const p = estado.prestamosPorAprobar
  if (p > 0 && tiene('aprobar_prestamo')) {
    out.push({ texto: 'Revisar préstamos por aprobar', detalle: plural(p, 'préstamo', 'préstamos'), pide: '¿Qué préstamos tengo por aprobar?', aviso: `${plural(p, 'préstamo espera', 'préstamos esperan')} tu visto bueno` })
  }
  return out.slice(0, MAX)
}

/** Las dos líneas de la cápsula del flotante: cuántas cosas y la más urgente. */
export function capsulaDe(sugs = []) {
  if (!sugs.length) return null
  const urgente = sugs.find((s) => s.rojo) ?? sugs[0]
  return { linea1: sugs.length === 1 ? '1 cosa para ti' : `${sugs.length} cosas para ti`, linea2: urgente.aviso }
}
