/* ══ EL REGALO PRIMERO, LOS AVISOS DEL DÍA DESPUÉS ════════════════════════════
 *
 * Medido el 5 dic 2026 en el espejo: el regalito de Lucas arrancaba y a los dos
 * segundos se abría «Hoy te toca cobrar»; como es una ventana, el botón flotante
 * se escondía y el regalito explotaba… sin Lucas. Y la promo de fin de año se
 * podía abrir encima.
 *
 * Una señal en el `body` (`cf-regalo-pendiente`) mientras el regalo está por
 * verse, y un evento cuando se cierra. Los avisos esperan.
 */
export const EVENTO_REGALO_CERRADO = 'cf:regalo-cerrado'

/** ¿Hay un regalo de Lucas por verse en esta pantalla? */
export function regaloPendiente() {
  return typeof document !== 'undefined' && document.body.classList.contains('cf-regalo-pendiente')
}

/**
 * Corre `fn` ya, o cuando se cierre el regalo con «Después». Si lo cerró con
 * «Probar con mi negocio» se fue a Lucas: el aviso no se le monta encima (sale
 * la próxima vez que abra la app). Devuelve con qué cancelar la espera.
 */
export function despuesDelRegalo(fn) {
  if (!regaloPendiente()) { fn(); return () => {} }
  const h = (e) => { if (e?.detail?.accion !== 'acepto') fn() }
  window.addEventListener(EVENTO_REGALO_CERRADO, h, { once: true })
  return () => window.removeEventListener(EVENTO_REGALO_CERRADO, h)
}
