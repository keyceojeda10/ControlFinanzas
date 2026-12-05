/* ══ LAS CONVERSACIONES CON LUCAS ══════════════════════════════════════════════
 *
 * Carlos, 5 dic 2026: «el lapicito… no sé para qué sirve… si de pronto quiere
 * retomar una conversación de ayer, o quiere tener varias conversaciones
 * diferentes con Lucas, no creo que vaya a poder».
 *
 * Antes la conversación vivía solo en la pantalla: al salir se perdía, y el lápiz
 * la borraba. Ahora se guarda en el servidor por persona (`LucasConversacion`) y
 * se retoma desde cualquier teléfono.
 *
 * ⚠ UNA TARJETA VIEJA NO VUELVE CON CONFIRMAR. Un pago o un préstamo de ayer,
 * reabierto con su botón, se podría confirmar dos veces. Vuelve como REGISTRO
 * («archivada»): lo que era, sin botón. Si hay que hacerlo, se le pide de nuevo.
 */
export const MAX_MENSAJES = 80

/** Lo primero que pidió la persona, en 60 caracteres. */
export function tituloDe(mensajes = []) {
  const primero = mensajes.find((m) => m?.role === 'user' && String(m.content ?? '').trim())
  if (!primero) return 'Conversación'
  const t = String(primero.content).replace(/\s+/g, ' ').trim()
  return t.length > 60 ? `${t.slice(0, 57).trimEnd()}…` : t
}

/** Lo que se guarda: sin burbujas vacías ni estados de «pensando», con tope. */
export function paraGuardar(mensajes = []) {
  return mensajes
    .filter((m) => m && (m.type || String(m.content ?? '').trim()))
    .map(({ statusText, ...m }) => m) // eslint-disable-line no-unused-vars
    .slice(-MAX_MENSAJES)
}

/** Al retomar: las tarjetas que escriben vuelven como registro, sin Confirmar. */
export function alRestaurar(mensajes = []) {
  const out = []
  for (const m of mensajes) {
    if (!m || m.type === 'cancelled') continue
    if (m.type === 'action') {
      const d = m.actionData?.displayData ?? {}
      out.push({ role: 'assistant', type: 'archivada', titulo: d.titulo || m.actionData?.tool || 'Tarjeta', filas: (d.fields ?? []).slice(0, 3), content: '' })
    } else if (m.type === 'plan') {
      out.push({ role: 'assistant', type: 'archivada', titulo: (m.pasos ?? []).map((p) => p.displayData?.titulo || p.tool).join(' · ') || 'Tarjeta', filas: [], content: '' })
    } else if (m.type === 'cartera') {
      out.push({ role: 'assistant', type: 'archivada', titulo: `Archivos de tu cartera (${m.archivos?.length ?? 0})`, filas: [], content: '' })
    } else {
      out.push(m)
    }
  }
  return out
}
