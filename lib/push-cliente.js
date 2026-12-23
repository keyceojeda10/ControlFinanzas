// lib/push-cliente.js — encender y apagar los avisos de ESTE teléfono.
//
// Vivía copiado dentro de la pantalla de Configuración (y otra vez en un
// `NotificationsCenter` que ya nadie monta). Ahora lo usan dos sitios —la
// campana, que lo ofrece cuando hay algo que avisar, y Configuración— y dos
// copias de esto acaban suscribiendo distinto.
//
// Solo navegador. Ninguna función lanza: devuelven el estado en que quedó.

import { estaEnSoloLectura } from '@/lib/modo-vista'

/** 'sin-soporte' | 'bloqueado' | 'encendido' | 'apagado' */
export async function estadoPush() {
  if (typeof window === 'undefined') return 'sin-soporte'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'sin-soporte'
  if (Notification.permission === 'denied') return 'bloqueado'
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    return sub ? 'encendido' : 'apagado'
  } catch { return 'apagado' }
}

function claveVapid() {
  const clave = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  if (!clave) return null
  const relleno = '='.repeat((4 - (clave.length % 4)) % 4)
  const crudo = atob((clave + relleno).replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = new Uint8Array(crudo.length)
  for (let i = 0; i < crudo.length; i++) bytes[i] = crudo.charCodeAt(i)
  return bytes
}

/* ── POR QUÉ NO ENCENDIÓ ──
   Mike (23 dic 2026): «ya hizo todo lo lógico y no ha podido». Tocaba el
   interruptor y volvía a «Apagadas» sin una palabra, y en el servidor no quedaba
   ni la petición: no se sabía si cerró el aviso del permiso o si su navegador no
   se pudo registrar. Ahora cada fallo trae su motivo, la pantalla lo dice, y
   queda en el registro del servidor (`[ERROR-CLIENTE]`, origen `push`). */
export const MOTIVO_PUSH = {
  'permiso-cerrado': 'El teléfono no dio el permiso: el aviso se cerró sin elegir «Permitir», o no llegó a salir. Toca de nuevo y elige «Permitir». Si no aparece ningún aviso, permítelas en Chrome: ⋮ → Configuración → Configuración de sitios → Notificaciones.',
  registro: 'Este navegador no se pudo registrar para recibir notificaciones. Ábrela en Chrome y vuelve a intentarlo.',
  servidor: 'No se pudo guardar en el servidor. Revisa tu conexión e inténtalo de nuevo.',
  'sin-clave': 'No se pudieron encender por un fallo nuestro. Ya quedó registrado.',
}

function reportarFallo(motivo, detalle = '') {
  try {
    fetch('/api/errores-cliente', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mensaje: `Push no encendió: ${motivo}${detalle ? ` (${detalle})` : ''}`,
        ruta: typeof location !== 'undefined' ? location.pathname : '',
        navegador: navigator.userAgent || '',
        origen: 'push',
      }),
      keepalive: true,
    }).catch(() => {})
  } catch {}
}

/** { estado: 'sin-soporte'|'bloqueado'|'encendido'|'apagado', motivo: clave de MOTIVO_PUSH | 'bloqueado' | 'solo-lectura' | null } */
export async function activarPushConMotivo() {
  if (estaEnSoloLectura()) return { estado: 'apagado', motivo: 'solo-lectura' }
  const fallo = (estado, motivo, detalle) => { reportarFallo(motivo, detalle); return { estado, motivo } }
  let paso = 'permiso'
  try {
    if ((await estadoPush()) === 'sin-soporte') return { estado: 'sin-soporte', motivo: null }
    const permiso = await Notification.requestPermission()
    if (permiso === 'denied') return fallo('bloqueado', 'bloqueado')
    if (permiso !== 'granted') return fallo('apagado', 'permiso-cerrado', permiso)
    const clave = claveVapid()
    if (!clave) return fallo('apagado', 'sin-clave')
    paso = 'registro'
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clave })
    const { endpoint, keys } = sub.toJSON()
    paso = 'servidor'
    const res = await fetch('/api/push/subscribe', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint, keys }),
    })
    return res.ok ? { estado: 'encendido', motivo: null } : fallo('apagado', 'servidor', `HTTP ${res.status}`)
  } catch (e) {
    console.error('[push]', e?.message)
    const motivo = paso === 'permiso' ? 'permiso-cerrado' : paso
    reportarFallo(motivo, `${e?.name || 'Error'}: ${e?.message || ''}`.slice(0, 200))
    return { estado: await estadoPush(), motivo }
  }
}

// En «ver como», este teléfono no se suscribe a los avisos del cobrador.
export async function activarPush() {
  if (estaEnSoloLectura()) return 'apagado'
  return (await activarPushConMotivo()).estado
}

export async function desactivarPush() {
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (sub) {
      await fetch('/api/push/unsubscribe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => {})
      await sub.unsubscribe()
    }
    return 'apagado'
  } catch { return estadoPush() }
}
