// lib/festivos/upsert-seguro.js — Escribir sin miedo al doble toque.
//
// `Festivo` y `FestivoRespuesta` tienen llave única (organizationId, fecha). Si el
// dueño toca dos veces, o lo hace desde dos teléfonos, dos upsert a la vez pueden
// intentar crear la misma fila: el que llega segundo recibe P2002 aunque su upsert
// estuviera bien escrito. Aquí ese choque no es un error.

/**
 * Hace `hacer()` (un upsert). Si otro lo hizo primero (P2002) lo repite — ahora la
 * fila existe y actualiza — y, si aun así choca, devuelve lo que dé `leer()` (o
 * null): la fila que choca ES la que se quería. Cualquier otro error sube.
 * @param {() => Promise<any>} hacer
 * @param {() => Promise<any>} [leer]
 */
export async function upsertSeguro(hacer, leer) {
  for (let intento = 0; intento < 2; intento++) {
    try {
      return await hacer()
    } catch (err) {
      if (err?.code !== 'P2002') throw err
    }
  }
  return leer ? await leer() : null
}
