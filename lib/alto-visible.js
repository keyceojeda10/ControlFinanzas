'use client'
// lib/alto-visible.js — cuánto de la pantalla SE VE de verdad, y desde dónde.
//
// En iPhone, al salir el teclado, la ventana no se encoge: el navegador corre la
// página hacia arriba para enseñar el campo. Un `position: fixed` con `100dvh`
// sigue midiendo la pantalla entera, así que su cabecera se queda fuera por
// arriba. Si además el documento tiene el scroll apagado, no hay forma de
// traerla de vuelta: fue lo que dejó a Lucas sin poder cerrarse.
//
// `visualViewport` sí dice la verdad: qué alto queda visible y cuánto se ha
// corrido. Una caja que se mide con esto siempre cabe en lo que el usuario ve.
import { useEffect, useState } from 'react'

/**
 * ¿Está el teclado abierto? El alto visible muy por debajo del mayor que se ha
 * visto en esta orientación. 150 px deja fuera la barra del navegador que se
 * esconde al bajar (unos 80) y cualquier teclado de teléfono pasa de 250.
 * Carlos, 6 dic 2026: con el teclado, la banda grande de Lucas se comía media
 * pantalla y no se veía «absolutamente nada».
 */
export function hayTeclado(alto, maximo) {
  return Boolean(alto && maximo && maximo - alto > 150)
}

export function useAltoVisible() {
  const [v, setV] = useState({ alto: null, arriba: 0, teclado: false })
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null
    if (!vv) return undefined
    let maximo = 0
    const medir = () => {
      const alto = Math.round(vv.height)
      maximo = Math.max(maximo, alto)
      setV({ alto, arriba: Math.round(vv.offsetTop), teclado: hayTeclado(alto, maximo) })
    }
    // Al girar el teléfono el mayor alto cambia: se vuelve a medir desde cero.
    const alGirar = () => { maximo = 0; setTimeout(medir, 300) }
    medir()
    vv.addEventListener('resize', medir)
    vv.addEventListener('scroll', medir)
    window.addEventListener('orientationchange', alGirar)
    return () => {
      vv.removeEventListener('resize', medir)
      vv.removeEventListener('scroll', medir)
      window.removeEventListener('orientationchange', alGirar)
    }
  }, [])
  return v
}
