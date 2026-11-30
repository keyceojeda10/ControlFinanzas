// lib/whatsapp-cuenta-y-ultima.js — dos cosas que la hoja de WhatsApp recuerda.
//
// Las pidió PRESTA MIL el 30 nov 2026 (video al dueño):
//
//  1. «Pedir al comprobante… este mensaje es el que estamos utilizando a toda hora,
//     que si yo ingreso al chat del cliente siempre me aparezca este, para yo no
//     andarlo buscando». Decisión de Carlos: la hoja RECUERDA EL ÚLTIMO mensaje
//     que se mandó en cada pestaña (por negocio, en este teléfono). Así cada uno
//     ve el que usa, sin cambiar el orden para nadie.
//
//  2. «Cada ruta tiene un número de cuenta diferente»: la cuenta de la ruta del
//     cliente va en los mensajes de cobro y atraso. Se pide al servidor y se
//     guarda la última que llegó: en la calle sin señal, el mensaje sale con la
//     cuenta que ya se conocía en vez de salir sin ella.
//
// ⚠ Todo `localStorage` va en try/catch: en modo privado o con el almacenamiento
//   lleno lanza, y esto se lee en el render de la hoja.

import { useEffect, useState } from 'react'

const claveUltima = (orgId) => `cf-wa-ultima-${orgId || 'default'}`
const claveCuenta = (clienteId) => `cf-wa-cuenta-${clienteId}`

function leer(clave) {
  try {
    if (typeof window === 'undefined') return null
    const raw = window.localStorage.getItem(clave)
    return raw == null ? null : JSON.parse(raw)
  } catch { return null }
}
function escribir(clave, valor) {
  try {
    if (typeof window === 'undefined') return
    if (valor == null) window.localStorage.removeItem(clave)
    else window.localStorage.setItem(clave, JSON.stringify(valor))
  } catch { /* sin almacenamiento: no se recuerda, y ya */ }
}

/** El id del último mensaje mandado en esa pestaña, o null. */
export function ultimaPlantilla(orgId, familia) {
  const todas = leer(claveUltima(orgId))
  const id = todas && typeof todas === 'object' ? todas[familia] : null
  return typeof id === 'string' && id ? id : null
}

/** Anota el mensaje que se acaba de mandar. El «mensaje libre» no se recuerda:
 *  es la salida cuando ninguno sirve, y abrir con él vacío no ayuda. */
export function anotarUltimaPlantilla(orgId, familia, id) {
  if (!familia || typeof id !== 'string' || !id || id === 'libre') return
  const todas = leer(claveUltima(orgId))
  escribir(claveUltima(orgId), { ...(todas && typeof todas === 'object' ? todas : {}), [familia]: id })
}

/**
 * La plantilla que se marca al abrir la pestaña: la recordada si sigue en la
 * lista (puede no aplicar a ESTE cliente: «Atraso» a quien va al día), y si no,
 * la primera.
 * @param {Array<{id: string}>} lista las plantillas de la pestaña
 */
export function plantillaAlAbrir(lista, recordada) {
  if (!Array.isArray(lista) || lista.length === 0) return null
  if (recordada && lista.some((p) => p?.id === recordada)) return recordada
  return lista[0]?.id ?? null
}

const pedidos = new Map()
function pedirCuenta(clienteId) {
  if (pedidos.has(clienteId)) return pedidos.get(clienteId)
  const control = new AbortController()
  const reloj = setTimeout(() => control.abort(), 8000)
  const pedido = fetch(`/api/clientes/${encodeURIComponent(clienteId)}/cuenta-transferencia`, { signal: control.signal, cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error('sin respuesta'))))
    .then((d) => {
      const cuenta = typeof d?.cuenta === 'string' && d.cuenta.trim() ? d.cuenta.trim() : null
      // Lo que dijo el servidor manda, también cuando dice «ninguna»: si el dueño
      // la quitó, no se sigue mandando la vieja.
      escribir(claveCuenta(clienteId), cuenta)
      return cuenta
    })
    .finally(() => { clearTimeout(reloj); pedidos.delete(clienteId) })
  pedidos.set(clienteId, pedido)
  return pedido
}

/** La cuenta de la ruta del cliente: la guardada al instante, y la del servidor al llegar. */
export function useCuentaDeLaRuta(clienteId, activo = true) {
  const [cuenta, setCuenta] = useState(null)
  useEffect(() => {
    if (!activo || !clienteId) return
    let vivo = true
    const guardada = leer(claveCuenta(clienteId))
    setCuenta(typeof guardada === 'string' ? guardada : null)
    pedirCuenta(clienteId)
      .then((c) => { if (vivo) setCuenta(c) })
      .catch(() => { /* sin señal: se queda la guardada */ })
    return () => { vivo = false }
  }, [clienteId, activo])
  return cuenta
}
