// lib/oferta-nequi-aviso.js — cuándo sale la ventana del 35 % por Nequi dentro
// de la app (components/cf/AvisoOfertaNequi.jsx). Aparte del componente para
// poder probarlo: vitest no transforma JSX en este proyecto.

/* ── LA VENTANA (opción B del dueño, 12 oct 2026) ──
   «No quiero que quede estático ni que se vea como spam»: nada fijo en la app,
   solo esta ventana. Sale la primera vez; si dice «Ahora no», vuelve a la
   SEMANA, o antes si entra en los 3 últimos días del plan o de la prueba, que
   es el punto en que de verdad se decide pagar. Se cuenta por NEGOCIO
   (`ofertaVistaAt`, del servidor), no por aparato. */
export const DIAS_ENTRE_VENTANAS = 7
export const DIAS_PUNTO_DE_PAGO = 3

export function debeAbrirseVentanaNequi(estado, { rol, ahora = Date.now() } = {}) {
  if (rol !== 'owner' || !estado) return false
  if (!(estado.ofertaNequi > 0)) return false
  // En diciembre la oferta va en la tarjeta de la promo de fin de año: no las dos.
  if (estado.promoFinDeAno) return false
  if (estado.cobroAutomatico?.activo) return false
  const recurrenteOk = estado.tipo === 'recurrente' && estado.mpStatus === 'authorized' && !estado.canceladaAt
  if (recurrenteOk || estado.tieneRecurrenteActiva) return false
  if (Number(estado.diasRestantes) < 0) return false // vencido: ahí manda el aviso de renovar
  const vista = estado.ofertaVistaAt ? new Date(estado.ofertaVistaAt).getTime() : null
  if (vista == null) return true
  if (ahora - vista >= DIAS_ENTRE_VENTANAS * 86400000) return true
  // El punto de pago: los 3 últimos días, si la última vez fue antes de entrar en ellos.
  const vence = estado.fechaVencimiento ? new Date(estado.fechaVencimiento).getTime() : null
  if (vence == null) return false
  const entraEnPuntoDePago = vence - DIAS_PUNTO_DE_PAGO * 86400000
  return ahora >= entraEnPuntoDePago && vista < entraEnPuntoDePago
}

/** Lo que cuesta el primer cobro con la oferta: el mismo redondeo del servidor (`precioConDescuento`). */
export function precioConOferta(precio, pct) {
  return Math.round((Number(precio) * (1 - Number(pct) / 100)) / 100) * 100
}

/* ⚠ EL % VA SOBRE LA LISTA DEL PLAN, NO SOBRE EL PRÓXIMO COBRO (1 dic 2026).
   `aplicarOfertaNequi` monta el preferencial con `precioConDescuento(lista)` y
   los adicionales se cobran aparte, a su precio. Las ventanas lo calculaban
   sobre `proximoCobro.monto`, que puede venir ya rebajado (lo que pagó la
   última vez, «por revisar»): en el espejo enseñaba $51.400 → $33.400 y se
   habría cobrado $51.400. Si con la cuenta del servidor no hay rebaja, no se
   promete ninguna cifra. */
export function precioDeLaOferta(proximoCobro, pct) {
  const normal = Number(proximoCobro?.monto) || 0
  const lista = Number(proximoCobro?.lista) || 0
  const adicionales = Number(proximoCobro?.adicionales) || 0
  if (!(normal > 0) || !(lista > 0) || !(Number(pct) > 0)) return null
  const conOferta = precioConOferta(lista, pct) + adicionales
  return conOferta < normal ? { normal, conOferta } : null
}
