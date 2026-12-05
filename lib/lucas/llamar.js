/* Llamar a una ruta API de la app desde el servidor, con la cookie del usuario:
   mismos permisos, mismo plan, mismas cifras que su pantalla.
   Plan 2026-12-04-lucas-super-empleado, Task 3. */

/** El origen para las llamadas internas (como hacía accion/route.js). */
export function origenInterno() {
  return (process.env.NEXTAUTH_URL || 'http://localhost:3000').replace(/\/$/, '')
}

/**
 * @param {{ origin: string, cookie: string }} ctx
 * @param {{ method: string, path: string, body?: object }} llamada
 * @returns {Promise<{ status: number, json: any }>}
 */
export async function llamarRuta({ origin, cookie }, { method, path, body }) {
  if (!path.startsWith('/api/')) throw new Error('Ruta no permitida')
  const res = await fetch(`${origin}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    ...(body !== undefined && method !== 'GET' ? { body: JSON.stringify(body) } : {}),
  })
  const json = await res.json().catch(() => null)
  return { status: res.status, json }
}
