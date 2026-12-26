'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  EVENTO_MODO_INTERFAZ,
  MODO_COMPLETO,
  MODO_SENCILLO,
  guardarModoInterfaz,
  leerModoInterfaz,
  normalizarModoInterfaz,
  puedeUsarModoSencillo,
} from '@/lib/modo-sencillo'

const FALLBACK = {
  modo: MODO_COMPLETO,
  esSencillo: false,
  puedeCambiar: false,
  listo: false,
  cambiarModo: () => {},
  activarSencillo: () => {},
  activarCompleto: () => {},
  alternarModo: () => {},
}

const ModoSencilloContext = createContext(FALLBACK)

export default function ModoSencilloProvider({ rol = '', userId = null, children }) {
  const puedeCambiar = puedeUsarModoSencillo(rol)
  const [modo, setModo] = useState(MODO_COMPLETO)
  const [listo, setListo] = useState(false)

  useEffect(() => {
    if (!puedeCambiar) {
      setModo(MODO_COMPLETO)
      setListo(true)
      return
    }
    setModo(leerModoInterfaz(userId))
    setListo(true)

    const alCambiar = (ev) => {
      const siguiente = ev?.detail?.modo ?? leerModoInterfaz(userId)
      setModo(normalizarModoInterfaz(siguiente))
    }
    const alStorage = (ev) => {
      if (!ev?.key || ev.key.startsWith('cf-modo-interfaz')) {
        setModo(leerModoInterfaz(userId))
      }
    }
    window.addEventListener(EVENTO_MODO_INTERFAZ, alCambiar)
    window.addEventListener('storage', alStorage)
    return () => {
      window.removeEventListener(EVENTO_MODO_INTERFAZ, alCambiar)
      window.removeEventListener('storage', alStorage)
    }
  }, [puedeCambiar, userId])

  const cambiarModo = useCallback((nuevo) => {
    if (!puedeCambiar) return
    const limpio = guardarModoInterfaz(userId, nuevo)
    setModo(limpio)
  }, [puedeCambiar, userId])

  const activarSencillo = useCallback(() => cambiarModo(MODO_SENCILLO), [cambiarModo])
  const activarCompleto = useCallback(() => cambiarModo(MODO_COMPLETO), [cambiarModo])
  const alternarModo = useCallback(() => {
    cambiarModo(modo === MODO_SENCILLO ? MODO_COMPLETO : MODO_SENCILLO)
  }, [cambiarModo, modo])

  const value = useMemo(() => ({
    modo: puedeCambiar ? modo : MODO_COMPLETO,
    esSencillo: puedeCambiar && modo === MODO_SENCILLO,
    puedeCambiar,
    listo,
    cambiarModo,
    activarSencillo,
    activarCompleto,
    alternarModo,
  }), [puedeCambiar, modo, listo, cambiarModo, activarSencillo, activarCompleto, alternarModo])

  return (
    <ModoSencilloContext.Provider value={value}>
      {children}
    </ModoSencilloContext.Provider>
  )
}

export function useModoSencillo() {
  return useContext(ModoSencilloContext)
}
