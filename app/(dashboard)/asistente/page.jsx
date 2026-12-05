'use client'

// app/(dashboard)/asistente/page.jsx — la pantalla dedicada de Lucas.
//
// El título y la flecha los pone el ARMAZÓN, no la pantalla: al montar la
// cabecera de `Lucas` quedaron DOS, una encima de otra y las dos diciendo
// «Lucas». Las dos cosas útiles que llevaba —el contador del plan y «empezar de
// nuevo»— se le pasan al armazón por `acciones`, que es la ranura que existe
// justo para eso: «a la derecha van las acciones DE ESE OBJETO».
//
// Deja de ser componente de servidor y por eso se va el `metadata`: el armazón
// se registra con un hook, y un hook necesita cliente. El título de la pestaña
// lo pone el layout.

import { useState, useEffect, useRef } from 'react'
import AsistenteChat from '@/components/asistente/AsistenteChat'
import { useRouter } from 'next/navigation'
import { useAltoVisible } from '@/lib/alto-visible'

export default function AsistentePage() {
  // Una llave que sube fuerza a rehacer la conversación desde cero sin que la
  // página tenga que conocer el estado interno del chat.
  const [reinicio, setReinicio] = useState(0)
  const router = useRouter()
  // Lo que de verdad se ve del teléfono (con o sin teclado). Ver `lib/alto-visible`.
  const visible = useAltoVisible()
  const volver = () => { if (typeof window !== 'undefined' && window.history.length > 1) router.back(); else router.push('/dashboard') }

  /* El scroll fantasma de 56px, apagado mientras se está aquí. Ver el porqué
     donde se monta el chat, abajo. Solo en móvil: en escritorio la pantalla
     fluye con el resto y el documento ya cuadra. */
  useEffect(() => {
    if (typeof window === 'undefined' || window.innerWidth >= 1024) return
    const html = document.documentElement
    const body = document.body
    const antes = {
      hOverflow: html.style.overflow, hAlto: html.style.height,
      bOverflow: body.style.overflow, bAlto: body.style.height,
    }
    /* ⚠ EL `overflow: hidden` SOLO NO BASTA, y lo comprobé midiendo: con él
       puesto en `html` y `body`, `window.scrollTo(0, 5000)` seguía dejando
       `scrollY = 56`. Oculta la barra pero el documento se sigue pudiendo mover
       por programa —y con el dedo—, que es justo lo que el dueño describe como
       «da mucha vuelta».

       Lo que lo fija es la ALTURA: sin `height: 100%`, el `<html>` sigue
       midiendo 908 en una ventana de 852. */
    html.style.overflow = 'hidden'
    html.style.height = '100%'
    body.style.overflow = 'hidden'
    body.style.height = '100%'
    return () => {
      html.style.overflow = antes.hOverflow
      html.style.height = antes.hAlto
      body.style.overflow = antes.bOverflow
      body.style.height = antes.bAlto
    }
  }, [])

  // La banda negra de Lucas pinta su propia cabecera (está en `CON_CABECERA_PROPIA`,
  // lib/franja.js), con su Volver y su «empezar de nuevo». Sin `useCabecera`: con
  // título, el armazón de PC pintaba otra fila «Volver · Lucas» encima de la banda.
  // Spec 2026-12-05-lucas-identidad-design, Task 10.

  /* EN PC, EL ALTO QUE QUEDA. Con `calc(100dvh - 24px)` la caja no sabía que
     arriba puede haber un aviso («Falta verificar tu correo») y la barra de
     escribir quedaba cortada abajo a 1440×900. Se mide desde donde empieza. */
  const cajaRef = useRef(null)
  useEffect(() => {
    const el = cajaRef.current
    if (!el || typeof window === 'undefined') return
    const medir = () => {
      if (window.innerWidth < 1024) { el.style.removeProperty('--cf-alto-pc'); return }
      const arriba = el.getBoundingClientRect().top + window.scrollY
      el.style.setProperty('--cf-alto-pc', `${Math.max(420, window.innerHeight - arriba)}px`)
    }
    medir()
    /* ⚠ UNA MEDIDA AL MONTAR NO BASTA (medido el 5 dic, Task 17): el aviso «Falta
       verificar tu correo» llega después, empuja la caja 40 px y la barra de
       escribir quedaba cortada abajo. Cuando cambia el alto de la página se
       vuelve a medir; al encoger la caja el alto vuelve a cuadrar y se queda quieto. */
    const ro = new ResizeObserver(medir)
    ro.observe(document.documentElement)
    window.addEventListener('resize', medir)
    return () => { ro.disconnect(); window.removeEventListener('resize', medir) }
  }, [])

  return (
    /* ── LA PANTALLA ENTERA ES EL CHAT ────────────────────────────────────
       Reportado en móvil: «la barra donde se escribe sale tapada, se tapa con
       el borde de la pantalla y no se logra ver… no es estática, da mucha
       vuelta… y el contenido sale muy angosto».

       Los tres síntomas son UNA sola causa: esta pantalla se dimensionaba con
       `100dvh` como si ocupara la ventana, pero vive dentro del `<main>` del
       layout, que le añade `px-5 py-5` y arranca en y=56 con un padre
       `min-h-screen`. Medido a 393×852 antes de tocar nada:

           documento 908px en una ventana de 852   ← 56 de más
           aviso del pie   y=846 → 860             ← fuera de la pantalla
           barra           x=36, ancho 321 de 393  ← los 40 del px-5

       Por eso la barra «daba vueltas»: al ser el documento más alto que la
       ventana, rodaba la página ENTERA en vez de quedarse quieta.

       ── LA SALIDA ──
       `fixed` a la ventana en móvil. Los márgenes negativos —que fue lo primero
       que probé— quitan el relleno pero no los 56px del `min-h-screen`, y el
       documento seguía en 908. Anclándola, el alto del `<main>` deja de
       importar: el chat va de debajo de la cabecera al borde de abajo, la barra
       no se mueve y el pie entra.

       No se toca el `<main>`: lo comparten las 46 pantallas y arreglarlo ahí
       por una sola es cambiarle el suelo a todas.

       En escritorio vuelve a fluir (`lg:static`), que es donde el dueño dice que
       ya se ve bien.

       `100dvh` y no `100vh`: en el móvil, al abrir el teclado, `vh` sigue
       midiendo la pantalla completa y el campo se iría debajo del teclado.

       En PC va a todo el ancho: la banda negra cruza la pantalla y debajo la
       conversación y la hoja de accesos van en dos columnas (Task 10). */
    <>
      {/* ⚠ EL SCROLL FANTASMA DE 56px.
          Con el chat en `fixed`, el `<main>` se queda SIN contenido que lo
          dimensione… y su padre es `min-h-screen`, así que se estira igual a
          852 empezando en y=56: documento de 908 en una ventana de 852, y la
          página rueda 56px en vacío. Es justo el «da mucha vuelta».

          Medido: en las demás pantallas el `main` mide lo que su contenido
          (2.658 en el panel, 11.423 en clientes) y ESE scroll sí es legítimo.
          El fantasma es exclusivo de aquí.

          Probé antes con un hermano de altura cero y NO basta: `min-h-screen`
          gana igual. Se apaga el scroll del documento mientras esta pantalla
          está montada, y se restaura al salir.

          ⚠ Va por `useEffect` y no por un `<style>` en el JSX: aquel lo pintaba
          el servidor y el cliente lo volvía a montar, y React se quejaba con el
          error #418 (desajuste de hidratación). Aquí solo corre en el cliente,
          y el `return` deshace el cambio al salir de la pantalla — que era la
          otra mitad del problema. */}

      {/* ── UNA SOLA CAJA, DEL ALTO QUE SE VE ──
          Antes: la cabecera del armazón arriba y el chat `fixed` abajo con
          `100dvh − 56px`. Dos cajas, y en iPhone la de arriba se perdía al salir
          el teclado. Ahora la caja cubre la pantalla ENTERA en el teléfono
          (tapa la cabecera del armazón: la suya va dentro) y se mide con
          `visualViewport`: alto visible y desplazamiento. Sin esa API, `100dvh`.
          En escritorio fluye dentro de la página, como siempre. */}
      <div
        ref={cajaRef}
        className="fixed inset-x-0 z-[70] lg:static lg:z-auto lg:-mx-6 lg:-my-6 lg:!transform-none cf-lucas-caja-pc"
        style={{
          top: 0,
          height: visible.alto ? `${visible.alto}px` : '100dvh',
          transform: visible.arriba ? `translateY(${visible.arriba}px)` : undefined,
          background: 'var(--cf-surface)',
        }}
      >
        <div className="mx-auto w-full h-full flex flex-col">
          <div className="flex-1 min-h-0">
            <AsistenteChat key={reinicio} comoPagina onClose={volver} />
          </div>
        </div>
      </div>
    </>
  )
}
