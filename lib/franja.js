// lib/franja.js — La franja negra de arriba y la barra del sistema (18 nov 2026).
//
// El dueño, con una captura del iPhone: «la barra de notificaciones sale blanca
// y el bloque de nuestra aplicación empieza en negro; ese contraste se ve feo».
// El teléfono pinta esa barra con el color que la página declara en
// `<meta name="theme-color">`, y la app declaraba siempre el fondo gris claro.
//
// Aquí vive la lista de pantallas que llevan la franja negra (la usa el armazón
// para no pintar la cabecera vieja) y la función que le dice al teléfono el
// color. Sin 'use client': también la lee `app/layout.js` para el script que
// corre antes del primer pintado.

/** El negro de la franja. El mismo `NEGRO` de `components/armazon/CabeceraInicio.jsx`. */
export const NEGRO_FRANJA = '#15161A'

/** Las pantallas que pintan su propia cabecera negra en el móvil. */
export const CON_CABECERA_PROPIA = ['/dashboard', '/clientes', '/prestamos', '/cobros-hoy', '/rutas', '/caja', '/mas', '/capital', '/gastos', '/configuracion', '/prestamos/simulador', '/dashboard/analiticas', '/tutoriales', '/asistente', '/whatsapp']

/** Las de detalle que también la llevan: la ruta por dentro (18 nov 2026) y las
 *  fichas del préstamo y del cliente (19 nov 2026). `nuevo`, `simulador` y
 *  `moratorio` viven bajo las mismas carpetas y NO son fichas: van fuera.
 *  Como texto, porque el script de `app/layout.js` lo vuelve a armar en crudo. */
export const DETALLES_CON_CABECERA_PROPIA = '^/(rutas/[^/]+|prestamos/(?!nuevo$|simulador$|moratorio$)[^/]+|clientes/(?!nuevo$)[^/]+(/historial)?)$'

/** ¿Esta pantalla pinta su propia cabecera negra? La lista exacta o un detalle. */
export function tieneCabeceraPropia(pathname) {
  const p = (pathname || '').replace(/\/$/, '')
  return CON_CABECERA_PROPIA.includes(p) || new RegExp(DETALLES_CON_CABECERA_PROPIA).test(p)
}

/** La franja solo existe en el móvil: en el PC está la barra lateral. */
export const MEDIA_MOVIL = '(max-width: 1023.98px)'

/**
 * Le dice al teléfono de qué color pintar su barra de arriba. TODAS las etiquetas
 * `theme-color`: el layout declara dos (claro y oscuro, por `media`) y cambiar
 * solo la primera dejaba la otra con el color viejo.
 */
export function pintarBarraDelSistema(color) {
  if (typeof document === 'undefined' || !color) return
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', color))
}

/* El brillo dorado de las cabeceras negras: nace a la altura de los botones y
   arriba queda negro, igual que la barra del teléfono (ver CabeceraInicio).
   Y el radio con el que la hoja sube sobre la banda. Los comparten la cabecera
   de la app y la banda de Lucas. */
export const BRILLO_FRANJA = 'radial-gradient(ellipse 80% 50% at 88% 56%, '
  + 'rgba(231,164,0,.14) 0%, rgba(231,164,0,.105) 20%, rgba(231,164,0,.068) 40%, '
  + 'rgba(231,164,0,.036) 60%, rgba(231,164,0,.013) 80%, rgba(231,164,0,0) 100%)'
export const RADIO_HOJA = 26
