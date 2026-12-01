/* ══ ¿QUISISTE DECIR …@gmail.com? (1 dic 2026) ═══════════════════════════════
 *
 * El registro pedía el correo DOS veces para cazar los errores de dedo. Medido
 * el 1 dic: desde el registro de julio (18 nov) se registra la mitad de quienes
 * llegan del bot (37 % → 18 %), y el segundo paso eran 7 campos. Se quita la
 * repetición y, en su lugar, si el dominio se parece a uno común pero no es
 * igual, se sugiere el bueno: un toque lo corrige, y nadie escribe dos veces.
 *
 * Solo dominios que la gente de aquí usa de verdad. Si no se parece a ninguno,
 * no se sugiere nada: un dominio propio («@presta.com») es válido.
 */
const COMUNES = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'icloud.com', 'live.com', 'hotmail.es', 'yahoo.es', 'outlook.es']

// Errores que la distancia no caza bien (dominio cortado o con otra terminación).
const ATAJOS = {
  gmail: 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.om': 'gmail.com', 'gmail.comm': 'gmail.com', 'gmail.es': 'gmail.com', 'gmail.com.co': 'gmail.com',
  hotmail: 'hotmail.com', 'hotmail.co': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'hotmail.cm': 'hotmail.com',
  outlook: 'outlook.com', 'outlook.co': 'outlook.com', 'outlook.con': 'outlook.com',
  yahoo: 'yahoo.com', 'yahoo.co': 'yahoo.com', 'yahoo.con': 'yahoo.com',
  icloud: 'icloud.com', 'icloud.co': 'icloud.com',
}

function distancia(a, b) {
  const m = a.length, n = b.length
  if (Math.abs(m - n) > 2) return 3
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      // Dos letras cambiadas de sitio cuentan como un error («gmial»).
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev[j - 2] + 1)
    }
    prev = cur
  }
  return prev[n]
}

/** El correo corregido si el dominio parece un error de dedo; si no, null. */
export function sugerirCorreo(correo) {
  const limpio = String(correo || '').trim().toLowerCase()
  const at = limpio.lastIndexOf('@')
  if (at < 1 || at === limpio.length - 1) return null
  const usuario = limpio.slice(0, at)
  const dominio = limpio.slice(at + 1)
  if (COMUNES.includes(dominio)) return null
  if (ATAJOS[dominio]) return `${usuario}@${ATAJOS[dominio]}`
  let mejor = null, d = 3
  for (const c of COMUNES) {
    const x = distancia(dominio, c)
    if (x < d) { d = x; mejor = c }
  }
  // Uno o dos errores en un dominio largo; uno solo si es corto.
  if (mejor && d <= (dominio.length >= 9 ? 2 : 1)) return `${usuario}@${mejor}`
  return null
}
