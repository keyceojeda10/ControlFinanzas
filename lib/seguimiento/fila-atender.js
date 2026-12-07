/* Una fila de la tabla de seguimiento, armada de los datos crudos de un negocio.
 * Pura: la consulta vive en `tabla-atender.js`; la lógica, en `fases.js`. */

import { faseDe, elegible, enHoy, historialDe, proximoPropuesto, tiraDe, diasEntre } from './fases'
import { mensajeDe } from './mensajes-fase'

/**
 * @param {object} d  { organizationId, negocio, nombre, telefono, registroDia, venceDia, pago,
 *                      clientes, prestamos, diasCobro: string[], diasEntro: string[], ultimaEntrada, dijo, eventos }
 * @param {{ hoy: string, quien: string }} opciones
 */
export function armarFila(d, { hoy, quien }) {
  const historial = historialDe(d.eventos ?? [])
  const diasCobro = new Set(d.diasCobro ?? []).size
  const diasParaVencer = d.venceDia ? diasEntre(hoy, d.venceDia) : null
  const diasDesdeRegistro = diasEntre(d.registroDia, hoy)
  const fase = faseDe({
    pago: !!d.pago, clientes: d.clientes, diasCobro, diasParaVencer,
    noLeInteresa: historial.noLeInteresa, noContestoSeguidos: historial.noContestoSeguidos,
  })
  const fila = {
    organizationId: d.organizationId,
    negocio: d.negocio,
    nombre: d.nombre ?? null,
    telefono: d.telefono ?? null,
    registroDia: d.registroDia,
    diasDesdeRegistro,
    venceDia: d.venceDia ?? null,
    diasParaVencer,
    clientes: d.clientes,
    prestamos: d.prestamos ?? 0,
    diasCobro,
    dijo: d.dijo ?? null,
    ultimaEntrada: d.ultimaEntrada ?? null,
    tira: tiraDe({ entro: d.diasEntro, cobro: d.diasCobro, hoy }),
    fase,
    historial: {
      ultimo: historial.ultimo,
      proximo: historial.proximo,
      intentoPendiente: historial.intentoPendiente,
      noContestoSeguidos: historial.noContestoSeguidos,
      noLeInteresa: historial.noLeInteresa,
      contactos: historial.contactos.slice(0, 10),
    },
  }
  fila.elegible = elegible(fila)
  fila.enHoy = enHoy(fila, hoy)
  fila.mensaje = mensajeDe(fila, { quien, usadas: historial.variantesUsadas })
  fila.proximoPropuesto = proximoPropuesto({ fase, hoy })
  return fila
}
