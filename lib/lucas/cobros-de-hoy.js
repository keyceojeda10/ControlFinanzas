/* ══ LOS COBROS DE HOY, COMO LOS LEE LUCAS ════════════════════════════════════
 *
 * 6 dic 2026, producción: a «¿quiénes me faltan por pagar hoy?» Lucas contestó
 * «5 clientes, $466.700» y, un minuto después, «40 clientes (de 113), $466.700».
 * Las dos cifras venían de `/api/cobros-hoy`, y las dos son ciertas:
 *   · `resumen.pendientes` (40) cuenta a quien debe algo hoy, ATRASADOS incluidos;
 *   · `resumen.faltaHoy` ($466.700) es solo la cuota de HOY, y era de 5.
 * Juntas en una frase no cuadran. Y en la misma conversación tomó la `cuota` de
 * un cliente por un pago: «Brayan pagó $40.000 (cuota completa)». No había pagado.
 *
 * Aquí la respuesta de la pantalla se parte en tres listas que no se mezclan,
 * cada una con su total y su cuenta, y el único sitio de donde sale un pago es
 * `yaPagaronHoy`. La pantalla de Cobrar hoy no cambia. */

const n = (v) => Math.round(Number(v) || 0)

/**
 * @param {{ clientes?: object[], resumen?: object }} json la respuesta de `/api/cobros-hoy`
 */
export function resumirCobrosDeHoy(json) {
  const clientes = Array.isArray(json?.clientes) ? json.clientes : []
  const ids = (c) => ({ clienteId: c.id, prestamoId: c.prestamoActivo ?? undefined })

  const toca = clientes.filter((c) => n(c.faltaHoy) > 0)
    .sort((a, b) => n(b.faltaHoy) - n(a.faltaHoy))
    .map((c) => ({ nombre: c.nombre, faltaHoy: n(c.faltaHoy), ...(n(c.diasMora) > 0 && { diasMora: n(c.diasMora) }), ...ids(c) }))

  const atrasados = clientes.filter((c) => c.cobroPendienteHoy && !(n(c.faltaHoy) > 0))
    .sort((a, b) => n(b.diasMora) - n(a.diasMora))
    .map((c) => ({ nombre: c.nombre, diasMora: n(c.diasMora), debeParaPonerseAlDia: n(c.montoParaPonerseAlDia), ...ids(c) }))

  const pagaron = clientes.filter((c) => c.pagoHoy && n(c.montoCobradoHoy) > 0)
    .sort((a, b) => n(b.montoCobradoHoy) - n(a.montoCobradoHoy))
    .map((c) => ({ nombre: c.nombre, pagoHoy: n(c.montoCobradoHoy), ...(c.cobradoA && { hora: c.cobradoA }), ...ids(c) }))

  return {
    tocaHoy: { clientes: toca.length, falta: toca.reduce((s, x) => s + x.faltaHoy, 0), lista: toca },
    yaPagaronHoy: { clientes: pagaron.length, cobrado: pagaron.reduce((s, x) => s + x.pagoHoy, 0), lista: pagaron },
    atrasadosSinCuotaHoy: { clientes: atrasados.length, lista: atrasados },
    comoLeerlo: '«¿Quién me falta hoy?» = tocaHoy: su número de clientes y su falta (es la cifra del Inicio). ' +
      'atrasadosSinCuotaHoy es OTRA pregunta: si los nombras, dilos aparte con su nombre; nunca sumes su número al de tocaHoy ni los cuentes con la falta de hoy. ' +
      'Un pago solo sale de yaPagaronHoy: quien no está ahí NO pagó hoy (para su último pago, ver_prestamo).',
  }
}
