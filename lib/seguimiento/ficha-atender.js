/* La ficha de un negocio en la tabla de seguimiento (6 dic 2026): lo que no
 * cabe en la fila. Aquí, lo puro; la consulta vive en `tabla-atender.js`. */

const CANAL = {
  google_ads: 'Anuncio de Google',
  facebook_ads: 'Anuncio de Facebook o Instagram',
  tiktok_ads: 'Anuncio de TikTok',
  chatgpt: 'ChatGPT',
  perplexity: 'Perplexity',
  gemini: 'Gemini',
  copilot: 'Copilot',
  claude: 'Claude',
  google: 'Búsqueda en Google',
  bing: 'Búsqueda en Bing',
  youtube: 'YouTube',
  facebook: 'Facebook (sin anuncio)',
  tiktok: 'TikTok (sin anuncio)',
  whatsapp: 'Un enlace en WhatsApp',
  otro_sitio: 'Otra página web',
}
const DIRECTO = 'Directo (escribió la dirección o no se sabe)'

/**
 * De dónde vino, en palabras. `origenRegistro` (lib/origen-registro.js) dice el
 * canal de la web; `fuenteRegistro`, si pasó por el bot o lo refirieron.
 * @returns {{ texto: string, campana: string|null }}
 */
export function origenDe({ fuenteRegistro = null, origenRegistro = null, desdeAnuncioWa = false } = {}) {
  let o = null
  try { o = origenRegistro ? JSON.parse(origenRegistro) : null } catch { o = null }
  const canal = o?.canal ?? null
  const campana = o?.utm_campaign ?? null
  if (fuenteRegistro === 'referido') return { texto: 'Referido por otro prestamista', campana }
  const delBot = fuenteRegistro === 'whatsapp_bot'
  let base = null
  if (desdeAnuncioWa) base = 'Anuncio que abre WhatsApp'
  else if (canal === 'campana') base = `Campaña ${o?.utm_source ?? ''}`.trim()
  else if (CANAL[canal]) base = CANAL[canal]
  else if (fuenteRegistro === 'facebook_ads') base = 'Anuncio de Facebook (formulario)'
  if (base && delBot) return { texto: `${base} · pasó por el bot de WhatsApp`, campana }
  if (base) return { texto: base, campana }
  return { texto: delBot ? 'Bot de WhatsApp' : DIRECTO, campana }
}
