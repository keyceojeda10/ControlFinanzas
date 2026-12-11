/* Lo del navegador de `lib/registro-pasos.js`: apuntar un paso y la salida.
 * Aparte porque usa React y el servidor importa la parte pura. */
import { useEffect, useRef } from 'react'
import { EVENTO_REGISTRO, campoDe } from './registro-pasos'

/* ── EN EL NAVEGADOR ─────────────────────────────────────────────────────── */

function sesion() {
  try {
    let s = sessionStorage.getItem('cf-reg-s')
    if (!s) { s = Math.random().toString(36).slice(2, 12); sessionStorage.setItem('cf-reg-s', s) }
    return s
  } catch { return 'sin-sesion' }
}

/** Apunta un paso. Nunca rompe el formulario. */
export function marcarPaso(paso, extra = {}) {
  if (typeof window === 'undefined') return
  const cuerpo = JSON.stringify({ evento: EVENTO_REGISTRO, pagina: '/registro', metadata: { s: sesion(), paso, ...extra } })
  try {
    if (paso === 'salio' && navigator.sendBeacon) {
      navigator.sendBeacon('/api/analytics/track', new Blob([cuerpo], { type: 'application/json' }))
      return
    }
    fetch('/api/analytics/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo, keepalive: true }).catch(() => {})
  } catch { /* medir no puede impedir registrarse */ }
}

/**
 * Al salir (cambiar de app, cerrar la pestaña), apunta en qué paso iba y qué
 * campos alcanzó a tocar, el último al final. Solo si cambió desde la última vez:
 * ir a WhatsApp a leer el código y volver no llena la tabla de salidas.
 */
export function useSalidaDelRegistro(step) {
  const estado = useRef({ step, campos: [], enviado: '' })
  useEffect(() => { estado.current.step = step }, [step])
  useEffect(() => {
    const alFoco = (e) => {
      const c = campoDe(e.target)
      if (c) estado.current.campos = [...estado.current.campos.filter((x) => x !== c), c]
    }
    const enviar = () => {
      const { step: en, campos } = estado.current
      const firma = `${en}|${campos.join(',')}`
      if (firma === estado.current.enviado) return
      estado.current.enviado = firma
      marcarPaso('salio', { en, campos })
    }
    const alOcultar = () => { if (document.visibilityState === 'hidden') enviar() }
    document.addEventListener('focusin', alFoco)
    document.addEventListener('visibilitychange', alOcultar)
    window.addEventListener('pagehide', enviar)
    return () => {
      document.removeEventListener('focusin', alFoco)
      document.removeEventListener('visibilitychange', alOcultar)
      window.removeEventListener('pagehide', enviar)
    }
  }, [])
}
