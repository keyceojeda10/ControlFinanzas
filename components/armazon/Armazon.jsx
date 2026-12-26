'use client'

// components/armazon/Armazon.jsx — el armazón cableado.
//
// Es la pieza que faltaba entre `lib/armazon.js` (la regla, que solo sabe de
// rutas) y las pantallas (que saben su título pero no su sitio en el sistema).
//
// LA REGLA DECIDE LA FORMA; LA PÁGINA PONE EL CONTENIDO.
//
//   resolverArmazon(pathname) → qué cabecera va y si hay pastilla
//   useCabecera({ titulo… })  → qué dice esa cabecera
//
// Sin esto, cada página tendría que acordarse de dibujar su propia cabecera, y
// la regla de supresión volvería a ser una convención en vez de una norma: se
// cumpliría en las pantallas que alguien recordó y en las demás no.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { tieneCabeceraPropia, MEDIA_MOVIL, NEGRO_FRANJA, pintarBarraDelSistema } from '@/lib/franja'
import { usePathname, useRouter } from 'next/navigation'
import { useSession, signOut } from 'next-auth/react'
import { CABECERA, resolverArmazon, iniciales, rolEnEspanol, volverA, puedeRetroceder } from '@/lib/armazon'
import { useOnline } from '@/hooks/useOnline'
import { useTheme } from '@/lib/theme/ThemeProvider'
import CabeceraMovil from '@/components/armazon/CabeceraMovil'
import PastillaNav from '@/components/armazon/PastillaNav'
import HojaCuenta from '@/components/armazon/HojaCuenta'
import { salirDeHojaHacia } from '@/components/cf/HojaInferior'
import MenuCrear from '@/components/pantallas/MenuCrear'
import FlotanteLucas from '@/components/lucas/FlotanteLucas'
import HojaLucas from '@/components/lucas/HojaLucas'
import RegaloLucas from '@/components/lucas/RegaloLucas'
import QrScanner from '@/components/qr/QrScanner'
import { olvidarCompartido, pedirCompartido } from '@/lib/pedir-compartido'
import { formatMoney } from '@/lib/i18n'
import { actualizarAvatarCuentaEnTelefono } from '@/lib/cuentas-guardadas-cliente'
import { PastillaProfe } from '@/components/tutoriales/PiezasProfe'

const ArmazonContext = createContext(null)

/* Las pantallas que pintan su propia cabecera en el móvil (17 nov 2026): Inicio
   la negra con las cifras del día (`CabeceraInicio`) y las listas la de sección
   (`CabeceraSeccion`). Ruta exacta: `/clientes/nuevo` y las fichas siguen con la
   de siempre. ⚠ Una pantalla de esta lista que NO pinte la suya se queda sin
   perfil ni avisos en el móvil. */

/**
 * Lo que una pantalla le dice a su cabecera.
 *
 * `acciones` es JSX y cambia de identidad en cada render, así que la
 * re-suscripción se dispara solo con los campos primitivos. Memoiza `acciones`
 * en la página (`useMemo`) si depende de algo que cambia.
 */
/**
 * VOLVER, EN ESCRITORIO.
 *
 * En PC no hay cabecera —`CabeceraMovil` es `flex lg:hidden`, y `02-ARMAZON.md
 * §D` lo pide así: «no hay cabecera superior en escritorio, todo el armazón vive
 * en una barra lateral»— pero eso dejaba las pantallas de DETALLE **sin salida**.
 *
 * El dueño lo reportó dos veces en la misma tanda: «no se puede volver atrás con
 * un botón a la ruta, sino dándole al menú» y «si me meto en ver todas las
 * cuotas, después no puedo salir, me toca ir a préstamos y ya me pierdo».
 *
 * La barra lateral NO sirve de salida: lleva a la sección, no al sitio del que
 * viniste. Desde la tabla de cuotas te deja en la LISTA de préstamos, no en el
 * préstamo que estabas mirando — que es exactamente lo que él describe.
 *
 * ⚠ SE MONTA DENTRO DE `<main>`, en `layout.jsx`. Pintarla dentro de `Armazon`
 * la sacaba por encima de la barra lateral y a todo el ancho de la ventana: se
 * vio en la captura, no en el código.
 *
 * Sale solo donde hay título de pantalla —o sea, donde `useCabecera` corrió—,
 * que es justo el conjunto de pantallas a las que se llega desde otra.
 */
export function VolverEscritorio() {
  const ctx = useContext(ArmazonContext)
  const de = ctx?.dePantalla
  if (!de?.titulo) return null

  return (
    <div className="hidden lg:flex" style={{
      alignItems: 'center', gap: 10, marginBottom: 16, minWidth: 0,
    }}>
      <button
        type="button"
        // La pantalla decide a dónde vuelve; si no lo dice, el armazón usa su
        // `volver` de siempre (retroceder, o subir de sección si no hay historia).
        onClick={de.onVolver ?? ctx?.volver}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 6, flex: 'none',
          height: 34, padding: '0 13px 0 9px', borderRadius: 12,
          background: 'var(--cf-card)', border: '1px solid var(--cf-border)',
          cursor: 'pointer', font: 'inherit',
          fontSize: 13, fontWeight: 600, color: 'var(--cf-ink-2)',
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}>
          <path d="M15 5l-7 7 7 7" />
        </svg>
        Volver
      </button>
      <span style={{
        fontFamily: 'var(--font-space-grotesk), system-ui',
        fontSize: 20, fontWeight: 600, letterSpacing: '-.02em',
        color: 'var(--cf-ink)', flex: 'none',
      }}>{de.titulo}</span>
      {de.subtitulo && (
        <span className="cf-num" style={{
          fontSize: 13, color: 'var(--cf-ink-3)', minWidth: 0,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>{de.subtitulo}</span>
      )}
    </div>
  )
}

/** ¿Hay avisos sin ver? Para las cabeceras que pinta la propia pantalla. */
export function useHayAvisos() {
  return Boolean(useContext(ArmazonContext)?.hayAvisos)
}

/** El ícono de perfil elegido en Configuración (o null), para esas mismas cabeceras. */
export function useAvatarArmazon() {
  return useContext(ArmazonContext)?.avatarId ?? null
}

export function useCabecera({ titulo, subtitulo, acciones, paso, total, onVolver, onCerrar, tarea } = {}) {
  const ctx = useContext(ArmazonContext)
  const registrar = ctx?.registrar

  // El ref lleva siempre lo último; la clave decide cuándo vale la pena avisar.
  const ultimo = useRef(null)
  // eslint-disable-next-line react-hooks/refs -- a propósito: lo último va en el ref y la clave de abajo decide cuándo avisar al armazón.
  ultimo.current = { titulo, subtitulo, acciones, paso, total, onVolver, onCerrar, tarea }

  // Los MANEJADORES van en la clave como «hay o no hay», no por identidad.
  //
  // Sin esto, una pantalla que cambia a donde vuelve —configuracion: dentro de
  // una seccion al indice, en el indice fuera— registraba el `onVolver` del
  // PRIMER render y se quedaba con el para siempre, porque el titulo no cambiaba
  // y la clave tampoco. La flecha hacia lo que hacia al abrir la pantalla, no lo
  // que toca ahora. Es la misma familia de fallo que la flecha sin `onClick`.
  const clave = [
    titulo ?? '', subtitulo ?? '', paso ?? '', total ?? '',
    onVolver ? 'v' : '', onCerrar ? 'c' : '',
    tarea ? 't' : '',
  ].join('|')

  useEffect(() => {
    if (!registrar) return
    // Se registran ENVOLTORIOS que leen del ref: asi el manejador que se ejecuta
    // es siempre el ultimo, aunque cambie de identidad en cada render.
    registrar({
      ...ultimo.current,
      onVolver: onVolver ? (...args) => ultimo.current.onVolver?.(...args) : undefined,
      onCerrar: onCerrar ? (...args) => ultimo.current.onCerrar?.(...args) : undefined,
    })
    return () => registrar(null)
  }, [registrar, clave])   // eslint-disable-line react-hooks/exhaustive-deps
}

export default function Armazon({ children, nombre: nombreServidor, rol: rolServidor = '', avatarId: avatarServidor = null, hayAvisos = false, onCrear }) {
  // EL FAB ESTABA MUERTO. `onCrear` se declaraba aquí pero el layout nunca lo
  // pasaba, así que el botón principal de crear —el que sale en TODAS las
  // pantallas de navegación— se pulsaba y no hacía nada: ni menú, ni navegar,
  // ni error. Un botón que no responde enseña a no volver a tocarlo.
  const [menuCrear, setMenuCrear] = useState(false)
  const [lucasRuta, setLucasRuta] = useState(false) // la hoja de Lucas dentro de una ruta
  // El escaner de QR es un MODAL, no una ruta: `/qr` daba 404 desde el menu.
  const [escaner, setEscaner] = useState(false)
  const pathname = usePathname() || '/'
  const router = useRouter()

  // Retroceder SOLO si hay algo de la app detrás; si no, ir al padre.
  // `router.back()` a secas dejaba una pantalla en blanco al entrar por URL o
  // tras recargar, que es como se entra la mitad de las veces. Ver `volverA`.
  const volver = useCallback(() => {
    if (puedeRetroceder()) router.back()
    else router.push(volverA(pathname))
  }, [router, pathname])
  const conectado = useOnline()
  const { theme, setTheme } = useTheme() ?? {}
  const { data: session } = useSession()
  const [dePantalla, setDePantalla] = useState(null)

  // Cuántos avisos hay ahora mismo, publicado por PilaAvisos.
  const [avisos, setAvisos] = useState(0)
  useEffect(() => {
    const oir = (e) => setAvisos(Number(e.detail) || 0)
    window.addEventListener('cf:avisos', oir)
    return () => window.removeEventListener('cf:avisos', oir)
  }, [])

  // ── La hoja de cuenta ──
  // ESTABA CONSTRUIDA Y SIN MONTAR. HojaCuenta.jsx existe entero —identidad,
  // tema, accesos, estado de conexión, cerrar sesión— y el único sitio que la
  // instanciaba era app/estilo/page.jsx, el banco de pruebas. En la app, pulsar
  // el avatar no hacía nada: ni en la cabecera móvil ni en la barra lateral.
  //
  // Y no es un adorno: en T39-05 la navegación de escritorio no tiene grupo
  // «Cuenta», así que esta hoja es la única vía a Configuración y a cerrar
  // sesión. La escucha del evento es para la barra lateral, que cuelga de este
  // componente pero recibe sus props del layout.
  const [cuenta, setCuenta] = useState(false)
  useEffect(() => {
    const oir = () => setCuenta(true)
    window.addEventListener('cf:abrir-cuenta', oir)
    return () => window.removeEventListener('cf:abrir-cuenta', oir)
  }, [])

  const registrar = useMemo(() => (config) => setDePantalla(config), [])
  // `dePantalla` sale al contexto para que `VolverEscritorio` lo lea. Tiene que
  // ir por contexto y no pintarse aquí: este componente envuelve TAMBIÉN a la
  // barra lateral, así que lo que se pinte a este nivel sale por encima de ella
  // y a todo el ancho. La barra de volver va dentro de `<main>`.
  // `hayAvisos` también va al contexto: las cabeceras que pinta la propia
  // pantalla (Inicio y las listas) tienen su campana y necesitan su punto.
  /* El avatar elegido en configuración.
     ⚠ FIX INSTANTÁNEO (26 dic 2026): antes `avatarServidor ?? session?.user?.avatarId`
     dejaba ganando SIEMPRE al valor viejo del Server Component (`layout.jsx`)
     cuando el usuario ya tenía un avatar y lo cambiaba por otro, obligándolo a
     cerrar sesión para verlo reflejado. Ahora:
       1. En SSR/primer pintado (mientras `session` aún no hidrata), manda
          `avatarServidor` (cero parpadeo).
       2. Al cambiar o quitar avatar, el evento `cf:avatar-cambiado` actualiza
          `avatarLocal` en 0 ms en todas las cabeceras, hoja y sidebar.
       3. Cuando `session.user` hidrata tras `updateSession()`, también prevalece
          sobre `avatarServidor` (respetando `null` cuando el usuario pulsa Quitar). */
  const [avatarLocal, setAvatarLocal] = useState(undefined)
  useEffect(() => {
    const oir = (e) => setAvatarLocal(e.detail?.avatarId ?? null)
    window.addEventListener('cf:avatar-cambiado', oir)
    return () => window.removeEventListener('cf:avatar-cambiado', oir)
  }, [])
  const avatarId = avatarLocal !== undefined
    ? avatarLocal
    : (session?.user ? (session.user.avatarId ?? null) : (avatarServidor ?? null))

  // Sincronizar el avatar actual en la tarjeta guardada del teléfono para /login.
  useEffect(() => {
    if (session?.user?.id) actualizarAvatarCuentaEnTelefono(session.user.id, avatarId)
  }, [session?.user?.id, avatarId])
  /* También al contexto (18 nov 2026): las cabeceras negras que pinta cada
     pantalla recibían solo las iniciales, y el dueño volvió a ver sus letras en
     vez del ícono que eligió — el mismo reporte que ya se había arreglado aquí
     para la cabecera vieja. Lo leen con `usePerfilArmazon()`. */
  const hayAvisosAhora = avisos > 0 || hayAvisos
  const valor = useMemo(() => ({ registrar, dePantalla, volver, hayAvisos: hayAvisosAhora, avatarId }), [registrar, dePantalla, volver, hayAvisosAhora, avatarId])

  // El estado de conexión SE FUE de aquí. Vivía en este componente para pintar
  // el punto verde del avatar móvil, y T40-00-a —la cabecera elegida— quita ese
  // punto. En móvil la conexión ahora se dice con palabras en HojaCuenta.
  //
  // Quien sí lo sigue mostrando es la barra lateral (T39-05 le pone un punto de
  // 10px), y desde este cambio se lo detecta ella sola: es su único consumidor.

  const armazon = resolverArmazon(pathname)

  /* INICIO TRAE SU PROPIA CABECERA (17 nov 2026): la negra de `CabeceraInicio`,
     con las cifras del día, que la pinta la página. Se decide por la ruta y no en
     un efecto: así no parpadea la vieja al cargar. */
  const cabeceraPropia = tieneCabeceraPropia(pathname)

  /* La barra del teléfono (hora, batería) se funde con la franja negra en las
     pantallas que la llevan; en las demás vuelve al fondo del tema. El script
     de `app/layout.js` hace lo mismo antes del primer pintado, y
     `ThemeProvider` respeta `data-franja` al cambiar de tema. */
  useEffect(() => {
    const h = document.documentElement
    // También las de detalle: llevan la banda negra del armazón (19 nov 2026).
    const negra = (cabeceraPropia || armazon.cabecera === CABECERA.DETALLE) && window.matchMedia(MEDIA_MOVIL).matches
    h.dataset.franja = negra ? 'negra' : ''
    pintarBarraDelSistema(negra ? NEGRO_FRANJA : (h.style.backgroundColor || (h.dataset.theme === 'dark' ? NEGRO_FRANJA : '#F4F4F1')))
  }, [cabeceraPropia, armazon.cabecera])

  /* ⚠ UNA TAREA A PANTALLA COMPLETA NO LLEVA PASTILLA, AUNQUE VIVA EN UNA RUTA
   * DE NAVEGACIÓN.
   *
   * `armazon.js` ya lo dice para las rutas de tarea —«salirse a medias pierde
   * datos»—, pero el asistente de arranque se pinta DENTRO de `/dashboard`,
   * que es navegación. Así que heredaba la pastilla.
   *
   * Medido a 360x640 —el teléfono más barato, y el más común en este mercado—:
   * la pastilla se sentaba ENCIMA del botón «Continuar» del primer paso. Quien
   * tocaba ahí no continuaba, se iba a otra pantalla. A 390 y 412 quedaba libre,
   * y por eso no se veía probando en un teléfono normal.
   *
   * Es el mismo fallo que ya costó dos pantallas sanas —la pastilla tapando
   * «guardar»—, y allí la lección fue ésta: se quita la pastilla, no se sube el
   * botón. La pantalla lo declara con `useCabecera({ tarea: true })`. */
  const hayPastilla = armazon.pastilla && !dePantalla?.tarea
  const rutaAbierta = pathname.match(/^\/rutas\/([a-z0-9]{6,40})$/i)

  // El nombre lo manda el LAYOUT, que es servidor y ya tiene la sesión.
  // `useSession()` devuelve null durante el render del servidor, así que
  // derivar de él las iniciales hacía que el servidor pintara "·" y el cliente
  // "CA": desajuste de hidratación en TODAS las pantallas, y un parpadeo del
  // avatar en cada carga. La sesión de cliente queda solo como respaldo.
  const nombre = nombreServidor || session?.user?.nombre || session?.user?.name || ''
  const rol = rolServidor || session?.user?.rol || ''
  /* Lo del dueño (Capital, Mi plan, Pasar mi cartera) no va en el + del
     cobrador, y lo que pide permiso tampoco si no lo tiene: las mismas reglas
     de `useAuth`. El rol viene del servidor; los permisos, de la sesión. Sin
     sesión (la renovación puede fallar en la calle) se deja lo que pide
     permiso, como antes: decide su pantalla, no un menú a ciegas. */
  const esCobrador = rol === 'cobrador'
  const permisos = session?.user?.permisos
  const puedeEnElMenu = esCobrador && permisos
    ? { prestar: !!permisos.crearPrestamos, clienteNuevo: !!permisos.crearClientes, gasto: !!(permisos.reportarGastos ?? true) }
    : {}

  // ── Cifras vivas para el Dock Flotante del FAB (`MenuCrear`) ──
  // Se refrescan al abrir el menú desde las mismas fuentes únicas de verdad
  // (`/api/dashboard/resumen` y `/api/pagos/estado` compartido 60 s).
  // Mantiene el último valor en memoria para que al reabrir no parpadee.
  const [cifrasMenu, setCifrasMenu] = useState({})
  useEffect(() => {
    if (!menuCrear) return
    let activo = true
    const pais = session?.user?.country || 'co'
    const corto = (n) => {
      const v = Number(n) || 0
      const abs = Math.abs(v)
      const signo = v < 0 ? '-' : ''
      if (abs >= 1_000_000) {
        const m = abs / 1_000_000
        const txt = (m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)).replace('.', ',')
        return `${signo}$${txt}M`
      }
      if (abs >= 100_000) return `${signo}$${Math.round(abs / 1000)}k`
      return formatMoney(v, pais)
    }

    const reqResumen = fetch('/api/dashboard/resumen', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
    const reqPlan = !esCobrador
      ? pedirCompartido('/api/pagos/estado', { ventanaMs: 60000 })
      : Promise.resolve(null)

    Promise.all([reqResumen, reqPlan]).then(([res, plan]) => {
      if (!activo) return
      const next = {}
      if (res?.prestamos) {
        const paraHoy = Number(res.prestamos.clientesConCobroHoy) || 0
        const cobradosHoy = Number(res.prestamos.clientesCobradosHoy) || 0
        const pendientes = Math.max(0, paraHoy - cobradosHoy)
        if (pendientes > 0) {
          next.cobrosPendientes = `${pendientes} ${pendientes === 1 ? 'cobro hoy' : 'cobros hoy'}`
          next.cobrosCorto = `${pendientes} hoy`
          next.cobrosTono = 'oro'
        } else if (paraHoy > 0) {
          next.cobrosPendientes = 'Todo cobrado hoy'
          next.cobrosCorto = 'Al día'
          next.cobrosTono = 'verde'
        } else {
          next.cobrosPendientes = 'Sin cobros hoy'
          next.cobrosCorto = '0 hoy'
          next.cobrosTono = 'neutro'
        }
      }
      if (res?.cobros) {
        const recaudoHoy = Number(res.cobros.hoy) || 0
        next.cajaEstado = recaudoHoy > 0 ? corto(recaudoHoy) : 'Abierta'
        next.cajaTono = recaudoHoy > 0 ? 'verde' : 'neutro'
      }
      if (!esCobrador && res?.finanzas) {
        if (res.finanzas.faltaPlataDeHoy) {
          next.plataLista = 'Anota tu capital'
          next.plataCorto = 'Pendiente'
          next.plataTono = 'oro'
        } else {
          const disp = Number(res.finanzas.cajaDisponible) || 0
          next.plataLista = `${corto(disp)} disponibles`
          next.plataCorto = corto(disp)
          next.plataTono = disp > 0 ? 'verde' : disp < 0 ? 'rojo' : 'neutro'
        }
      }
      if (!esCobrador && plan) {
        const d = plan.enTrial && Number.isFinite(plan.diasTrial) ? plan.diasTrial : plan.diasRestantes
        if (Number.isFinite(d)) {
          if (d <= 0) {
            next.diasPlan = 'Vencido'
            next.planTono = 'rojo'
          } else {
            next.diasPlan = `${d} ${d === 1 ? 'día' : 'días'}`
            next.planTono = d <= 5 ? 'oro' : 'verde'
          }
        }
      }
      if (Object.keys(next).length > 0) setCifrasMenu((prev) => ({ ...prev, ...next }))
    })
    return () => { activo = false }
  }, [menuCrear, esCobrador, session?.user?.country])

  return (
    <ArmazonContext.Provider value={valor}>
      {/* UNA FLECHA QUE NO HACE NADA ES PEOR QUE NO TENERLA.

          `onVolver` lo pone la pantalla con `useCabecera`, y la mayoria no lo
          pasa: la flecha se pintaba igual, con el `onClick` a `undefined`. Se
          pulsaba y no pasaba nada — y en las pantallas que ademas traen su
          propio «‹ Clientes» dentro quedaban DOS flechas, de las cuales solo
          funcionaba la de abajo. Es lo que reporto el usuario.

          Volver atras es lo mismo en todas: `router.back()`. La pantalla solo lo
          sobreescribe cuando de verdad tiene que ir a otro sitio. */}
      {armazon.cabecera !== CABECERA.NINGUNA && !cabeceraPropia && (
        <CabeceraMovil
          variante={armazon.cabecera}
          iniciales={iniciales(nombre)}
          avatarId={avatarId}
          nombre={nombre}
          hayAvisos={avisos > 0 || hayAvisos}
          onCuenta={() => setCuenta(true)}
          titulo={dePantalla?.titulo}
          subtitulo={dePantalla?.subtitulo}
          acciones={dePantalla?.acciones}
          paso={dePantalla?.paso}
          total={dePantalla?.total}
          onVolver={dePantalla?.onVolver ?? volver}
          onCerrar={dePantalla?.onCerrar ?? volver}
          profe={<PastillaProfe />}
        />
      )}

      {/* ⚠ EL HUECO DEL PIE SE PUBLICA COMO MEDIDA, no como un bloque suelto.
          Ver la nota de abajo: el bloque de 112px iba DESPUÉS de un contenedor
          que ya medía una pantalla entera, así que toda pantalla corta se
          deslizaba 168px para no enseñar nada. Con la medida aquí, el armazón
          de dentro puede descontarla de su alto mínimo Y reservarla como
          relleno: el hueco sigue existiendo y deja de sobrar. */}
      {/* En PC no hay pastilla pero sí el flotante de Lucas (abajo a la derecha):
          `cf-hueco-flotante-pc` deja el final de la lista libre de él. */}
      <div className={hayPastilla ? 'cf-hueco-flotante-pc' : undefined} style={{ '--cf-hueco-pie': hayPastilla ? '168px' : '0px' }}>
        {children}
      </div>

      {/* ── EL HUECO DEL PIE, PARA TODA LA APP ───────────────────────────────
          La pastilla flota fija sobre el contenido, así que sin este hueco se
          come el final de la última tarjeta. El dueño lo reportó: «hay pantallas
          donde el menú sticky tapa la información al final… falta un espacio
          para que el menú no tape parte de la tarjeta».

          Va AQUÍ y no en cada pantalla a propósito. Ya lo puse una vez en el
          panel, pantalla por pantalla, y eso solo arregla la que se mira: el
          resto sigue tapada hasta que alguien la reporte. El armazón es el único
          que sabe si hay pastilla, así que es el único que puede reservarle el
          sitio SIEMPRE que la haya y nunca cuando no.

          112px = 62 de la pastilla + 18 de separación al borde + aire. Medido en
          el panel: con 96 el último renglón aún rozaba.

          `lg:hidden` porque sentado no hay pastilla y el hueco sobraría. */}
      {/* Ya no va aquí un bloque: el hueco viaja como `--cf-hueco-pie` arriba y
          lo reserva el propio contenedor de la pantalla, con `padding-bottom`.
          Un bloque hermano SUMA altura siempre; un relleno dentro de una caja
          que ya mide una pantalla, no. */}

      {/* La pastilla NO se oculta con CSS: no se monta. Un `display:none` deja
          los cinco destinos en el árbol y un lector de pantalla los sigue
          anunciando en una pantalla donde no se puede navegar. */}
      {hayPastilla && <PastillaNav onCrear={onCrear ?? (() => setMenuCrear(true))} />}
      {/* Lucas por fuera: respira encima del + (spec 2026-12-05-lucas-identidad-design).
          Sale donde hay pastilla, que es donde el pie reserva su sitio. */}
      {/* El regalo de diciembre: una vez por persona, hasta el 31 (spec 2026-12-05). */}
      <RegaloLucas />
      {/* DENTRO DE UNA RUTA, Lucas sabe de qué ruta se habla (Carlos, 5 dic 2026:
          «que Lucas tuviera un papel más protagónico dentro de las rutas»): se abre
          en una hoja con esa ruta en vez de ir a /asistente. */}
      {hayPastilla && <FlotanteLucas onAbrir={() => (rutaAbierta ? setLucasRuta(true) : router.push('/asistente'))} ocultar={menuCrear || escaner || cuenta} />}
      {rutaAbierta && <HojaLucas abierta={lucasRuta} onCerrar={() => setLucasRuta(false)} contexto={{ tipo: 'ruta', id: rutaAbierta[1], nombre: '' }} />}

      {escaner && (
        <QrScanner
          open={escaner}
          onClose={() => setEscaner(false)}
          onClientDetected={(clienteId) => {
            setEscaner(false)
            /* Por `/qr/`, igual que la cámara del teléfono: con un préstamo
               abre el cobro, con varios la ficha. Desde aquí iba siempre a la
               ficha (DETALLES-PRESTAMOS #40). */
            if (clienteId) router.push(`/qr/${clienteId}`)
          }}
        />
      )}

      <HojaCuenta
        abierta={cuenta}
        onCerrar={() => setCuenta(false)}
        nombre={nombre}
        rol={rolEnEspanol(rol)}
        iniciales={iniciales(nombre)}
        avatarId={avatarId}
        conectado={conectado}
        tema={theme ?? 'system'}
        onCambiarTema={setTheme}
        /* ⚠ `salirDeHojaHacia` y NO `router.push`: la hoja retira su entrada del
           historial con un `back()` diferido, y ese `back()` abortaba la
           navegación antes de que Next llegara a empezarla. Ver la nota en
           `components/cf/HojaInferior.jsx`. */
        onConfiguracion={() => { setCuenta(false); salirDeHojaHacia(router, '/configuracion') }}
        // El plan lo paga el dueño: al cobrador no se le ofrece (la misma regla del +).
        onPlan={esCobrador ? undefined : () => { setCuenta(false); salirDeHojaHacia(router, '/configuracion/plan') }}
        onSoporte={() => { setCuenta(false); salirDeHojaHacia(router, '/soporte') }}
        onCerrarSesion={() => {
          /* ── AL SALIR SE BORRA LO LEÍDO, NO LO PENDIENTE ──────────────────
             Dos personas comparten teléfono más de lo que uno cree: el cobrador
             entrega el turno y el dueño entra en el mismo aparato. Sin esto, las
             respuestas guardadas del anterior siguen ahí, y si al siguiente le
             falla la red por un momento la app se las sirve.

             La barra vieja además llamaba a `limpiarDatosOffline()`, que BORRA
             LA BASE LOCAL ENTERA — incluidos los pagos que el cobrador todavía
             no ha subido. Eso no se copia: cerrar sesión no puede tragarse plata
             cobrada. Aquí solo se tira lo que se puede volver a pedir. */
          try { navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_API_CACHE' }) } catch {}
          olvidarCompartido()
          signOut({ callbackUrl: '/login' })
        }}
      />

      {menuCrear && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 90 }}>
          <MenuCrear
          // El grupo que corresponde a donde estamos, primero. Es lo unico que
          // hace falta para que el + deje de esconder lo obvio.
          aqui={pathname?.startsWith('/clientes') ? 'crear'
            : pathname?.startsWith('/prestamos') ? 'sale' : null}
            fecha={new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}
            hora={new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
            cobrosPendientes={cifrasMenu.cobrosPendientes}
            plataLista={cifrasMenu.plataLista}
            cobrosCorto={cifrasMenu.cobrosCorto}
            plataCorto={cifrasMenu.plataCorto}
            cajaEstado={cifrasMenu.cajaEstado}
            diasPlan={cifrasMenu.diasPlan}
            tonos={{
              cobrar: cifrasMenu.cobrosTono,
              caja: cifrasMenu.cajaTono,
              capital: cifrasMenu.plataTono,
              plan: cifrasMenu.planTono,
            }}
            // `router.push`, no `window.location.href`: aquello RECARGABA LA APP
            // ENTERA en cada salto —fuentes, bundle, sesion— desde un menu cuyo
            // trabajo es llevarte rapido a otro sitio.
            onIr={(destino) => { setMenuCrear(false); router.push(destino) }}
            onEscanear={() => { setMenuCrear(false); setEscaner(true) }}
            onCerrar={() => setMenuCrear(false)}
            esCobrador={esCobrador}
            puede={puedeEnElMenu}
          />
        </div>
      )}
    </ArmazonContext.Provider>
  )
}
