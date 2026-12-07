/* Quién puede ver la tabla de seguimiento: el enlace firmado del día
 * (enlace-atender.js) o el superadmin con su sesión. Nada más: lleva nombres
 * y teléfonos. */
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { valido } from './enlace-atender'

export const SIN_ACCESO = { error: 'Este enlace ya no sirve. Abre el del aviso de hoy.' }

export async function quienEntra(req, cuerpo = null) {
  const p = cuerpo ?? Object.fromEntries(new URL(req.url).searchParams)
  if (valido({ q: p.q, d: p.d, k: p.k })) return { quien: p.q }
  const session = await getServerSession(authOptions)
  if (session?.user?.rol === 'superadmin') return { quien: 'Carlos', superadmin: true }
  return null
}
