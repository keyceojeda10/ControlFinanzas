// components/onboarding/paso-inicial.js — EN QUÉ PASO ABRE EL ASISTENTE.
//
// Los números están guardados en la base (0, 1, 2, 3, 50): no se renumeran.
// El 1 era «tu capital inicial» y se fue el 4 dic 2026 (la plata se pregunta al
// entregar el primer préstamo nuevo): quien quedó ahí entra al 2.
//
// El paso 2 («trae tu cartera») no se pinta sin `flujo` (la respuesta a «¿quién
// cobra?»): quien llegó ahí sin contestarla veía el Inicio en blanco. Vuelve a
// esa pregunta. El 3 sí se pinta sin flujo. Espejo y producción, 4 dic 2026.

/** Paso con que abre el asistente. Pura. */
export function pasoInicial(paso, flujo) {
  if (paso > 3) return 0
  const p = paso === 1 ? 2 : paso
  if (p === 2 && !flujo) return 0
  return p
}
