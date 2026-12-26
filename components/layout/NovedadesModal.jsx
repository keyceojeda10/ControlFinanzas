'use client'
// components/layout/NovedadesModal.jsx
// Muestra UNA vez por versión las novedades del sistema. Persiste la última
// versión vista en localStorage (cf:novedades:visto). Sin backend.
//
// ── T34-02 · LO QUE CAMBIA ─────────────────────────────────────────────────
//
// El panel era una lista de siete novedades con la misma jerarquía, y esa es
// justo la queja de la lámina: «siete novedades con la misma jerarquía no se
// leen: se cierran». `Novedades` pinta la PRIMERA en carbón, con lo que hace y
// por qué sirve, y las demás en una línea.
//
// Y arreglaba un fallo de contraste real: los títulos iban en `text-[white]`
// sobre `var(--cf-card)`, que en el tema claro es una tarjeta BLANCA. Era texto
// blanco sobre blanco — invisible salvo en oscuro.
//
// El componente trae su propio armazón de hoja (asa, título, X y bordes
// superiores), así que aquí solo queda el fondo y la lógica de versión.

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { NOVEDADES, NOVEDADES_VERSION, novedadVigente } from '@/lib/novedades'
import { Novedades } from '@/components/pantallas/Cargando'
import { useAuth } from '@/hooks/useAuth'
import { useModoSencillo } from '@/components/providers/ModoSencilloProvider'

const LS_KEY = 'cf:novedades:visto'

/* ⚠ NADA QUE SE ABRA SOLO PUEDE TAPAR LA PANTALLA DE PAGAR.
   El modal del teléfono cayó justo encima del botón de suscribirse y el dueño
   estuvo un día sin encontrarlo: «no hay una opción como tal, un botón o algo
   que se haga». Éste está montado en el layout del panel y se abre solo cuando
   hay novedad, así que le puede pasar lo mismo a cualquiera. */
const RUTAS_SIN_MODAL = ['/configuracion/plan', '/pago', '/checkout']

export default function NovedadesModal() {
  const [abierto, setAbierto] = useState(false)
  const [destacada, setDestacada] = useState(0)
  const ruta = usePathname()
  const router = useRouter()
  const { esOwner, loading: cargandoSesion } = useAuth()
  const { activarSencillo } = useModoSencillo()

  useEffect(() => {
    if (RUTAS_SIN_MODAL.some((r) => ruta?.startsWith(r))) return
    if (cargandoSesion) return
    try {
      const visto = Number(localStorage.getItem(LS_KEY) || 0)
      if (NOVEDADES_VERSION <= visto) return

      /* Una novedad del dueño no se le abre al cobrador: no puede usarla. Se
         da por vista, igual que una caducada. */
      if (NOVEDADES[0]?.soloDueno && !esOwner) {
        localStorage.setItem(LS_KEY, String(NOVEDADES_VERSION))
        return
      }

      /* ⚠ Y QUE LA NOVEDAD SIGA SIENDO NUEVA.
         Antes bastaba con que la versión fuera mayor que la vista, así que la
         del 18 de julio llevaba un mes abriéndose sola encima del panel — y a
         quien se registró después le salía como novedad algo que para él era
         simplemente cómo es la app. Ver `novedadVigente` en lib/novedades.js. */
      if (!novedadVigente(NOVEDADES[0])) {
        // Caducada: se da por vista EN SILENCIO. Ni se abre ahora ni se queda
        // esperando a saltar cuando a alguien se le ocurra limpiar el navegador.
        localStorage.setItem(LS_KEY, String(NOVEDADES_VERSION))
        return
      }

      // pequeño delay para no competir con el render inicial / otros modales
      const t = setTimeout(() => setAbierto(true), 600)
      return () => clearTimeout(t)
    } catch {}
  }, [ruta, esOwner, cargandoSesion])

  const cerrar = () => {
    try { localStorage.setItem(LS_KEY, String(NOVEDADES_VERSION)) } catch {}
    setAbierto(false)
  }

  // ── ESCAPE LO CIERRA ──
  //
  // No lo hacía, y es un `role="dialog" aria-modal="true"` que ocupa la pantalla
  // entera con z-1100: mientras está puesto se come TODOS los clics de debajo.
  // Tiene dos salidas —el fondo y «Entendido»— pero ninguna por teclado, así que
  // quien navegue con teclado se queda encerrado, y en escritorio el reflejo es
  // pulsar Escape antes que buscar el botón.
  //
  // Salió intentando automatizar un clic sobre la pantalla de cobrar hoy: el
  // modal bloqueaba la prueba igual que bloquea a quien entra.
  useEffect(() => {
    if (!abierto) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const alPulsar = (e) => { if (e.key === 'Escape') cerrar() }
    window.addEventListener('keydown', alPulsar)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', alPulsar)
    }
  }, [abierto])

  if (!abierto) return null

  const entrada = NOVEDADES[0]
  const itemsVisibles = (entrada?.items ?? []).filter((it) => !it.soloDueno || esOwner)
  if (!itemsVisibles.length) return null

  // Cuál se explica. La lámina destaca una y deja las demás en una línea, pero
  // los renglones llevan flecha: si no llevan a ningún sitio, la flecha miente.
  // Tocarlos la SUBE al bloque de carbón, así que las seis se pueden leer sin
  // salir de la hoja.
  const primera = itemsVisibles[destacada] ?? itemsVisibles[0]
  const otras = itemsVisibles.map((it, i) => ({ ...it, i })).filter((it) => it.i !== destacada)

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Novedades del sistema"
    >
      {/* Backdrop */}
      <button
        aria-label="Cerrar"
        onClick={cerrar}
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        style={{ animation: 'cf-nov-fade 180ms ease-out' }}
      />

      <div
        className="relative w-full sm:max-w-md flex flex-col"
        style={{
          maxHeight: '88dvh',
          minHeight: 0,
          animation: 'cf-nov-up 260ms cubic-bezier(0.22,1,0.36,1)',
        }}
      >
        <Novedades
          titulo={entrada.titulo && entrada.titulo !== 'Novedades' ? entrada.titulo : '¡Tenemos novedades!'}
          detalle={entrada.detalle
            ?? (entrada.fecha
              ? `Versión del ${new Date(`${entrada.fecha}T05:00:00Z`).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })}`
              : 'Esto es lo nuevo en Control Finanzas')}
          onCerrar={cerrar}
          destacada={{
            // «Lo más útil» compara con otras; sola, es lo nuevo y ya.
            etiqueta: primera.etiqueta ?? (itemsVisibles.length === 1 ? 'Nuevo' : 'Lo más útil'),
            titulo: primera.titulo,
            texto: primera.texto,
            partes: primera.partes,
            donde: primera.donde,
            avatares: primera.avatares,
            // La que trae `href` lleva a su pantalla; las demás no tienen destino
            // y la acción es enterarse y seguir. La X y el fondo siempre cierran.
            accion: primera.accion ?? 'Entendido',
          }}
          onActivar={() => {
            if (primera.activarModo === 'sencillo') activarSencillo()
            cerrar()
            if (primera.href) router.push(primera.href)
          }}
          onLuego={primera.href ? cerrar : undefined}
          restoTitulo={otras.length === 1 ? 'Y una más' : `También llegó hoy (${otras.length} mejoras más)`}
          resto={otras.map((it) => ({ id: `nov-${it.i}`, texto: it.titulo, subtitulo: it.resumen, i: it.i }))}
          onNovedad={(n) => {
            setDestacada(n.i)
            try {
              const sc = document.querySelector('[data-novedades-scroll="1"]')
              if (sc) sc.scrollTo({ top: 0, behavior: 'smooth' })
            } catch {}
          }}
        />
      </div>

      <style jsx global>{`
        @keyframes cf-nov-fade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes cf-nov-up { from { opacity: 0; transform: translateY(16px) } to { opacity: 1; transform: translateY(0) } }
        @media (prefers-reduced-motion: reduce) {
          .fixed [style*="cf-nov-up"], .fixed [style*="cf-nov-fade"] { animation: none !important; }
        }
      `}</style>
    </div>
  )
}
