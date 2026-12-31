'use client'
// app/(dashboard)/clientes/page.jsx - Lista de clientes

import { useState, useEffect, useCallback, useRef } from 'react'
import { documentoParaMostrar } from '@/lib/documento'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useAuth }       from '@/hooks/useAuth'
import { useModoSencillo } from '@/components/providers/ModoSencilloProvider'
import { useMontado }    from '@/hooks/useMontado'
import { useOffline }    from '@/components/providers/OfflineProvider'
import { guardarEnCache, leerDeCache, obtenerClientesOffline } from '@/lib/offline'
import { Button }        from '@/components/ui/Button'
import { Modal }         from '@/components/ui/Modal'
import { SkeletonClienteList } from '@/components/ui/Skeleton'
import ClienteCard       from '@/components/clientes/ClienteCard'
import BadgeNuevo, { NuevoChip } from '@/components/ui/BadgeNuevo'
import { StaggeredList } from '@/components/ui/StaggeredList'
import TarjetaCliente from '@/components/cf/TarjetaCliente'
import { EstrellaCliente } from '@/components/cf/primitivos'
import { TEXTO as TEXTO_CALIFICACION } from '@/lib/calificacion'
import { useSitioDeLaLista } from '@/hooks/useSitioDeLaLista'
import { Dato, CreadoPor, EtiquetaNuevo, TRAZO } from '@/components/cf/Metadatos'
import { adaptarClientes } from '@/lib/adaptadores/clientes'
// El desplegable de la tarjeta: una ficha por préstamo. Vive en el adaptador de
// PRÉSTAMOS —no en el de clientes— porque las dos listas pintan la misma pieza,
// y el de clientes no puede importarlo sin cerrar un círculo de imports.
import { desgloseDe } from '@/lib/adaptadores/prestamos'
import CarteraVacia from '@/components/pantallas/CarteraVacia'
import { BarraFiltros, EncabezadoLista, BuscadorLista } from '@/components/pantallas/ListaClientes'
import BuscarPorVoz from '@/components/cf/BuscarPorVoz'
import HojaFiltros, { ConmutadorVista, contarFiltros } from '@/components/pantallas/HojaFiltros'
import { useRouter } from 'next/navigation'
import { CabeceraSeccion } from '@/components/armazon/CabeceraInicio'
import { PastillaProfe } from '@/components/tutoriales/PiezasProfe'
import { iniciales } from '@/lib/armazon'
import HojaWhatsApp from '@/components/whatsapp/HojaWhatsApp'
// El mismo modal de la ficha del préstamo. Ver la nota en la lista de préstamos.
import RegistrarPago from '@/components/prestamos/RegistrarPago'
import MonedaCF          from '@/components/ui/MonedaCF'
import Avatar            from '@/components/ui/Avatar'
import { Card }          from '@/components/ui/Card'
import { formatMoney, isHoy } from '@/lib/i18n'
import { useCountry }    from '@/hooks/useCountry'
import CupoClientes from '@/components/plan/CupoClientes'

// Iconos para acciones swipe
const IconWA = (
  <svg className="w-full h-full" fill="currentColor" viewBox="0 0 24 24">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
  </svg>
)
const IconPagar = (
  <svg className="w-full h-full" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0z"/>
  </svg>
)

const ESTADOS_CLIENTE = [
  { value: '',          label: 'Todos'     },
  /* ── «QUE SOLO SALGAN LOS QUE ME DEBEN» ──
     Con una captura de su lista y una flecha a «Todos 25»: ahí salen también
     los que no le deben nada. Medido en producción: 1.979 de 7.624 clientes
     (26%) no tienen préstamo vivo, y a 170 de 347 negocios les ensucia la
     lista.

     ⚠ VA EN SEGUNDA POSICIÓN, Y ESO NO ES UN DETALLE. A 412px caben TRES
     pastillas: las que se ven sin deslizar son «Todos · Me deben · En mora»,
     que son las tres preguntas de la mañana. Un filtro que hay que buscar es
     un filtro que no se usa — está escrito en esta misma lista, dos veces.

     ⚠ Y «AL DÍA» CAMBIÓ DE SIGNIFICADO. Iba por `Cliente.estado`, que se pone
     en 'activo' al prestar y no se vuelve atrás al terminar de pagar: 937
     clientes (18%) salían «al día» sin deber un peso. Ahora es «me debe Y va
     corriendo», que es lo que el cobrador lee. */
  { value: 'meDeben',   label: 'Me deben'  },
  { value: 'mora',      label: 'En mora',  color: 'var(--cf-red-dark)' },
  { value: 'activo',    label: 'Al día'    },
  /* ── LOS DOS QUE NO DEBEN, QUE NO SON EL MISMO ──
     «los que no tienen préstamo para que las personas sepan qué cliente se le
     puede hacer nuevamente un préstamo, o cuáles de clientes que registró no
     tiene préstamos». Son dos preguntas y él nombró las dos: 900 ya pagaron
     —a esos se les vuelve a prestar, y 75 negocios tienen a alguien hoy— y
     1.079 nunca recibieron nada.

     `sinPrestamo` YA EXISTÍA en el API, enterrado en el embudo como «Sin nada
     que cobrarle», y juntaba a los dos en un solo montón. */
  { value: 'yaPago',    label: 'Ya pagó'   },
  { value: 'sinPrestamo', label: 'Sin préstamo' },
  /* ── LOS DOS QUE PIDIÓ EL DUEÑO ──
     «Sería bastante ideal que se pudiera identificar fácilmente si uno va a
     buscar un cliente nuevo, si va a buscar un cliente con clavo.»

     Van en la fila de chips y no dentro de «Más filtros», por lo mismo que en
     préstamos: un filtro que hay que buscar es un filtro que no se usa.

     ⚠ NO LLEVAN CONTEO. La fila los pinta desde `conteos`, que el endpoint
     calcula por ESTADO (`total/activo/mora/cancelado`). Poner un «· 0» que no
     es cierto se lee como «no hay ninguno» y hace descartar el filtro sin
     probarlo — está escrito tres líneas más abajo, en el sitio donde se pintan. */
  { value: 'nuevos',    label: 'De hoy', sinConteo: true },
  { value: 'clavo',     label: 'Con clavo', color: 'var(--cf-red-dark)', sinConteo: true },
  /* «Cancelados» siempre salía en 0: nadie queda en ese estado. Los que sí
     existen son los INACTIVOS, y se pintaban «al día» (17 oct 2026). */
  { value: 'inactivo', label: 'Inactivos' },
]

const LIMIT = 50

const VISTA_KEY = 'cf-clientes-vista'

const COLOR_OK   = 'var(--cf-gold)'
const COLOR_HOT  = 'var(--cf-gold-dark)'
const COLOR_CRIT = 'var(--cf-red-dark)'
const COLOR_OFF  = 'var(--cf-ink-3)'

function moodColorCompacto(c) {
  if (c.estado === 'cancelado' || c.estado === 'inactivo') return COLOR_OFF
  if (c.diasMoraMax > 7) return COLOR_CRIT
  if (c.estado === 'mora' || c.diasMoraMax > 0) return COLOR_HOT
  return COLOR_OK
}

function moodLabelCompacto(c) {
  if (c.estado === 'cancelado') return 'Cancelado'
  if (c.estado === 'inactivo')  return 'Inactivo'
  if (c.diasMoraMax > 7)        return `${c.diasMoraMax}d`
  if (c.estado === 'mora' || c.diasMoraMax > 0) return `${c.diasMoraMax || ''}d`.trim()
  if (c.pagoHoy)                return 'Pagó'
  return 'OK'
}

function ClienteCardCompacto({ cliente, esNuevo, ancla, alSalir }) {
  const color = moodColorCompacto(cliente)
  const label = moodLabelCompacto(cliente)
  const saldo = Number(cliente.saldoPendienteTotal ?? 0)
  const tienePrestamo = (cliente.prestamosActivos ?? 0) > 0

  return (
    <Card
      as={Link}
      href={`/clientes/${cliente.id}`}
      id={ancla}
      data-ancla-lista=""
      // Se dispara antes de que el `Link` navegue, y guardar es síncrono.
      onClick={() => alSalir?.(cliente.id)}
      glowColor={color}
      padding={false}
      hoverable
      className="block px-2.5 py-2.5 group"
    >
      {/* Row 1: Avatar + nombre */}
      <div className="flex items-center gap-2 mb-1.5">
        <div className="relative shrink-0">
          <Avatar
            nombre={cliente.nombre}
            fotoUrl={cliente.fotoUrl}
            size={28}
            fontSize={10}
            style={cliente.fotoUrl ? { border: `1.5px solid ${color}` } : undefined}
          />
          {cliente.pagoHoy && (
            <span
              className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full"
              style={{ background: 'var(--cf-green-dark)', border: '1.5px solid var(--cf-card)' }}
            />
          )}
        </div>
        <p className="text-[12px] font-semibold text-[var(--cf-ink)] leading-tight flex-1 min-w-0 truncate">
          {cliente.nombre}
        </p>
      </div>

      {/* Row 2: estado + monto */}
      <div className="flex items-center justify-between gap-1">
        <span
          className="inline-flex items-center gap-0.5 text-[11px] font-semibold px-1.5 py-px rounded-full shrink-0"
          style={{ background: `color-mix(in srgb, ${color} 13%, transparent)`, color, border: `1px solid color-mix(in srgb, ${color} 21%, transparent)` }}
        >
          <span className="w-1 h-1 rounded-full" style={{ background: color }} />
          {label}
        </span>
        {tienePrestamo && (
          <span className="text-[11px] font-mono-display font-bold truncate" style={{ color: cliente.diasMoraMax > 0 ? color : 'var(--cf-ink-2)' }}>
            {formatMoney(saldo)}
          </span>
        )}
      </div>

      {/* Row 3: cobrador + nuevo (solo si aplica) */}
      {(cliente.creadoPor || esNuevo) && (
        <div className="flex items-center justify-between gap-1 mt-1.5">
          {cliente.creadoPor ? (
            <span className="text-[11px] font-medium px-1.5 py-px rounded-full truncate" style={{ color: 'var(--cf-ink-3)', background: 'var(--cf-fill)' }}>
              {cliente.creadoPor.nombre || 'Cobrador'}
            </span>
          ) : <span />}
          {esNuevo && <NuevoChip />}
        </div>
      )}
    </Card>
  )
}

const IconLista = (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
  </svg>
)

const IconGrid = (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5h4.5v-4.5h-4.5zm0 12v4.5h4.5v-4.5h-4.5zm12-12v4.5h4.5v-4.5h-4.5zm0 12v4.5h4.5v-4.5h-4.5z" />
  </svg>
)

const COLORES_GRUPO = [
  'var(--cf-ink-2)', 'var(--cf-green-dark)', 'var(--cf-gold-dark)', 'var(--cf-red-dark)',
  'var(--cf-ink-2)', 'var(--cf-ink-2)', '#ec4899', '#84cc16',
]

// Los filtros que llegan por la URL desde un aviso de otra pantalla. No están
// en la hoja de filtros ni en las pastillas, así que sin este cartel la lista
// sale recortada y nada dice por qué.
// El valor de «Sin ruta» en el filtro de ruta (no es el id de ninguna).
const SIN_RUTA = 'sin'

const FILTROS_URL = {
  sinRuta: 'Viendo solo los que no tienen ruta asignada',
  sinTelefono: 'Viendo solo los que no tienen número guardado',
}

function AvisoFiltroUrl() {
  const [puesto, setPuesto] = useState(null)

  // De window.location y no del hook, por lo mismo que el cargador: aquí lo que
  // importa es lo que hay en la barra AHORA.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search)
    setPuesto(Object.keys(FILTROS_URL).find((k) => p.get(k) === '1') ?? null)
  }, [])

  if (!puesto) return null

  return (
    <div
      className="flex items-center justify-between gap-3 rounded-[12px] px-3.5 py-2.5 mb-3"
      style={{
        background: 'color-mix(in srgb, var(--cf-gold) 10%, transparent)',
        border: '1px solid color-mix(in srgb, var(--cf-gold) 25%, transparent)',
      }}
    >
      <span className="text-xs font-medium" style={{ color: 'var(--cf-ink-2)' }}>
        {FILTROS_URL[puesto]}
      </span>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a propósito: la lista lee los filtros de la URL UNA vez al cargar (`useState(() => searchParams…)`, `AvisoFiltroUrl`); con <Link> el filtro se quedaría puesto. */}
      <a
        href="/clientes"
        className="text-xs font-semibold shrink-0"
        style={{ color: 'var(--cf-gold)' }}
      >
        Ver todos
      </a>
    </div>
  )
}

// El mismo id en la tarjeta y en la fila de la tabla: se vuelve igual desde
// las dos vistas, y en escritorio la que se usa es la tabla.
const ANCLA_CLIENTE = (id) => `cliente-${id}`

export default function ClientesPage() {
  const router = useRouter()
  const { session, esOwner, puedeCrearClientes, puedeCrearPrestamos, orgNombre, ocultarSaldoWA, organizationId, loading: authLoading } = useAuth()
  const { esSencillo } = useModoSencillo()
  const montado = useMontado()

  const { country } = useCountry()
  const { lastSyncedAt } = useOffline()
  const searchParams = useSearchParams()
  const [clientes, setClientes]   = useState([])
  const [buscar,   setBuscar]     = useState('')
  const [estado,   setEstado]     = useState(() => searchParams?.get('filtro') || '')

  // El filtro llega por URL desde las alertas del dashboard (/clientes?filtro=mora).
  // useState solo corre su inicializador AL MONTAR, y eso fallaba en dos casos:
  // si useSearchParams aun no habia resuelto en el primer render, y —siempre—
  // si ya estabas en /clientes y solo cambiaba el query (React no remonta la
  // misma ruta). En ambos casos caias al listado completo sin filtrar.
  const filtroUrlPrevio = useRef(null)
  useEffect(() => {
    const filtroUrl = searchParams?.get('filtro') || ''
    const rutaUrl = searchParams?.get('rutaId') || ''
    const clave = `${filtroUrl}|${rutaUrl}`
    if (clave !== filtroUrlPrevio.current) {
      filtroUrlPrevio.current = clave
      setEstado(filtroUrl)
      // rutaId tambien llega por URL: sin esto, "Clientes de esta ruta" desde
      // el detalle de la ruta caia al listado completo.
      setRutaIdFiltro(rutaUrl)
    }
  }, [searchParams])
  const [loading,  setLoading]    = useState(true)
  const [error,    setError]      = useState('')
  const [page,     setPage]       = useState(1)
  // ── QUIEN SE LE PARECE (T23-00) ──
  // La busqueda del servidor es exacta por trozos, asi que «marta quinter» no
  // encuentra a «Martha Quintero»: sobra una hache y falta una o. Aqui se
  // comparan las INICIALES DE CADA PALABRA y los primeros caracteres contra los
  // clientes que ya estan cargados en memoria — no es una busqueda difusa de
  // verdad, es lo suficiente para el error de tecleo, que es el caso real.
  //
  // Se hace en el cliente a proposito: sin pedirle nada mas al servidor y sin
  // tocar el endpoint, que es lo que convertiria esto en una tanda entera.
  const [ultimosCargados, setUltimosCargados] = useState([])
  const [totalPages, setTotalPages] = useState(1)
  const [total,    setTotal]      = useState(0)
  // Modal selector de plantillas WhatsApp (se abre desde swipe)
  const [waCliente, setWaCliente] = useState(null)
  /* ── EL PRÉSTAMO DEL QUE SE ESCRIBE ─────────────────────────────────────
     La hoja de plantillas se abría con `prestamo={null}`: las catorce
     plantillas que hablan de cuota, saldo o días de atraso quedaban fuera y el
     cobrador veía solo las genéricas. Desde el desplegable sí se sabe de cuál
     de los tres préstamos se está hablando, así que se manda. */
  const [waPrestamo, setWaPrestamo] = useState(null)
  // El cobro rápido desde la tarjeta: { cliente, prestamo }.
  const [cobroRapido, setCobroRapido] = useState(null)


  const [rutaIdFiltro, setRutaIdFiltro] = useState('')
  // Los tres que necesitan que el servidor haga la cuenta. Ver el comentario de
  // `/api/clientes`: en el navegador solo mirarian los 50 de esta pagina.
  const [moraMin, setMoraMin] = useState('')
  const [pagaHoy, setPagaHoy] = useState(false)
  const [sinPrestamo, setSinPrestamo] = useState(false)
  const [califFiltro, setCalifFiltro] = useState('')
  // Cartera vacia DE VERDAD, no "el filtro no devolvio nada": son dos
  // pantallas distintas. Una dice como empezar; la otra, como volver atras.
  /* ⚠ Con un filtro de «Más filtros» o de la URL sin resultados, salía «Tu
     cartera está vacía» y se escondían el buscador y los filtros: no había cómo
     quitarlo (17 oct 2026). Vacía es cuando la cartera ENTERA está en cero, y
     eso lo dicen los conteos, que se piden sin filtros. */
  // Declarado AQUÍ, antes de `carteraVacia`, que lo lee: más abajo sería un
  // `const` usado antes de existir y la pantalla saldría en blanco.
  const [conteos, setConteos] = useState(null)
  const [filtroDeUrl, setFiltroDeUrl] = useState(false)
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search)
      setFiltroDeUrl(q.get('sinRuta') === '1' || q.get('sinTelefono') === '1')
    } catch {}
  }, [searchParams])
  const hayFiltros = Boolean(buscar || estado || rutaIdFiltro || moraMin || pagaHoy || sinPrestamo || califFiltro || filtroDeUrl)
  const carteraVacia = !loading && !error && clientes.length === 0 && !buscar && !rutaIdFiltro &&
    (conteos ? conteos.total === 0 : !hayFiltros)
  const quitarFiltros = () => {
    setEstado(''); setMoraMin(''); setPagaHoy(false); setSinPrestamo(false); setCalifFiltro(''); setRutaIdFiltro('')
    if (filtroDeUrl) router.replace('/clientes')
  }
  const [rutas,        setRutas]       = useState([])
  // Si hay sitio para la tabla. En un efecto, no leyendo `matchMedia` al
  // pintar: eso hace que el servidor diga una cosa y el cliente otra y React
  // tire el arbol entero. Ya paso tres veces en este rediseño.
  const [anchaPantalla, setAnchaPantalla] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const leer = () => setAnchaPantalla(mq.matches)
    leer()
    mq.addEventListener('change', leer)
    return () => mq.removeEventListener('change', leer)
  }, [])

  // EN ESCRITORIO MANDA LA TABLA; en móvil, las tarjetas.
  //
  // El dueño: «la vista de PC es una y la vista de móvil es otra. La de PC es
  // como una tabla y la de móvil son las fichas». El pie de T07-01 lo dice
  // igual: «la tabla pasa a ser el modo por defecto; el mosaico queda como
  // alterno». La tabla ya estaba hecha, pero escondida tras Filtros → «Cómo se
  // ven», o sea que había que ir a buscarla en cada dispositivo.
  //
  // Y se lee EN UN EFECTO, no en el inicializador. Leer `localStorage` al
  // construir el estado desajusta la hidratación —el servidor pone 'lista' y el
  // cliente puede poner 'tabla', así que React tira el árbol y lo repinta—, que
  // es exactamente lo que advierte el comentario de `anchaPantalla` doce líneas
  // más arriba y lo que la pantalla de préstamos ya hacía bien.
  //
  // ⚠ LA PREFERENCIA SE GUARDA POR TIPO DE PANTALLA, NO UNA SOLA.
  //
  // Con una sola clave esto no funcionaba y el dueño lo reportó: «en la versión
  // PC no veo la vista diferente». La causa: quien ya había tocado el filtro
  // «Cómo se ven» tenía `'lista'` guardado de antes, `if (v)` lo respetaba y el
  // defecto nuevo no llegaba a correr NUNCA. En un navegador limpio salía la
  // tabla —por eso en mis capturas se veía bien— y en el suyo no.
  //
  // Y una sola clave es incorrecta de todas formas: son dos vistas para dos
  // sitios. Elegir tarjetas en el móvil no puede decidir lo que se ve en el PC,
  // que es justo lo que pidió el dueño («la de PC es una y la de móvil es otra»).
  const [vista, setVista] = useState('lista')
  useEffect(() => {
    const clave = anchaPantalla ? `${VISTA_KEY}:pc` : VISTA_KEY
    try {
      const v = localStorage.getItem(clave)
      if (v) { setVista(v); return }
    } catch {}
    setVista(anchaPantalla ? 'tabla' : 'lista')
  }, [anchaPantalla])

  // Los tres mas parecidos a lo que se escribio. `null` si no hay ninguno
  // razonable: tres sugerencias al azar son peor que ninguna.
  const parecidos = (() => {
    const q = (buscar ?? '').trim().toLowerCase()
    if (q.length < 3 || clientes.length > 0) return []
    const trozos = q.split(/\s+/).filter(Boolean)
    return ultimosCargados
      .map((c) => {
        const nombre = (c.nombre ?? '').toLowerCase()
        const palabras = nombre.split(/\s+/)
        // Cuantos trozos de lo escrito arrancan alguna palabra del nombre.
        const aciertos = trozos.filter((t) => palabras.some((w) =>
          w.startsWith(t.slice(0, Math.max(3, t.length - 2))))).length
        return { c, aciertos }
      })
      .filter((x) => x.aciertos > 0)
      .sort((a, b) => b.aciertos - a.aciertos)
      .slice(0, 3)
      .map((x) => x.c)
  })()

  const cambiarVista = (v) => {
    setVista(v)
    // En la clave del tipo de pantalla en el que se eligió: cambiar a tarjetas
    // en el móvil no puede quitar la tabla del PC.
    localStorage.setItem(anchaPantalla ? `${VISTA_KEY}:pc` : VISTA_KEY, v)
  }

  // ── UNA SOLA LISTA PARA LOS DOS CONTROLES ──
  // El conmutador de la fila del buscador y el grupo «Cómo se ven» de la hoja
  // de filtros leen de aquí. Con dos listas, añadir una vista en un sitio y
  // olvidarla en el otro deja dos controles que no dicen lo mismo.
  //
  // La tabla SOLO con ancho: ocho columnas en 393px no son una tabla.
  const OPCIONES_VISTA = [
    { valor: '', nombre: 'Fichas completas', icono: 'lista' },
    { valor: 'compacta', nombre: 'Cuadrícula', icono: 'cuadricula' },
    ...(anchaPantalla ? [{ valor: 'tabla', nombre: 'Tabla', icono: 'tabla' }] : []),
  ]

  const [isOffline, setIsOffline] = useState(false)
  const hasLoadedOnceRef = useRef(false)
  const ultimoPedidoRef = useRef(0)
  const [refreshKey, setRefreshKey] = useState(0)
  const [hojaFiltros, setHojaFiltros] = useState(false)
  // Los grupos de la hoja. Van con el mismo contrato que en prestamos, para que
  // las dos pantallas se filtren igual.
  const gruposFiltro = [
    { id: 'ruta', titulo: 'Ruta', valor: rutaIdFiltro,
      onCambiar: (v) => { setRutaIdFiltro(v); setPage(1) },
      /* «Sin ruta»: los clientes que no son de ningún cobrador. Solo se llegaba
         desde el aviso del Inicio; Héctor (HCANOCOMERCIALIZADORA, 26 oct 2026)
         preguntó «¿en dónde encuentro los créditos sin ruta?». */
      opciones: [{ valor: '', nombre: 'Todas las rutas' },
        ...(esOwner ? [{ valor: SIN_RUTA, nombre: 'Sin ruta' }] : []),
        ...rutas.map((r) => ({ valor: String(r.id), nombre: r.nombre }))] },
    { id: 'pagaHoy', titulo: 'A quién le toca', valor: pagaHoy ? 'hoy' : '',
      onCambiar: (v) => { setPagaHoy(v === 'hoy'); setPage(1) },
      // «Hoy o antes» y no «hoy»: el que lleva tres días atrasado también tiene
      // que aparecer. Dejarlo fuera esconde justo a los que hay que ir a ver.
      opciones: [{ valor: '', nombre: 'Cualquiera' }, { valor: 'hoy', nombre: 'Hoy o antes' }] },
    /* El título pregunta y la opción responde entera, para que se lean como una
       frase: «lleva atrasado → más de 7 días». Antes decía «Días de mora → Más
       de 7», que obliga a completar la frase de cabeza. */
    { id: 'mora', titulo: 'Lleva atrasado', valor: moraMin,
      onCambiar: (v) => { setMoraMin(v); setPage(1) },
      opciones: [{ valor: '', nombre: 'Cualquiera' }, { valor: '7', nombre: 'Más de 7 días' },
        { valor: '15', nombre: 'Más de 15 días' }, { valor: '30', nombre: 'Más de 30 días' }] },
    /* CÓMO HA PAGADO ANTES. No es lo mismo que «lleva atrasado», que mira el
       préstamo de HOY: aquí se pregunta por el historial, que es lo que decide
       si volver a prestarle. «Todavía sin historial» es un grupo de verdad —la
       mayoría de la cartera— y por eso se puede pedir. */
    { id: 'calificacion', titulo: 'Cómo ha pagado antes', valor: califFiltro,
      onCambiar: (v) => { setCalifFiltro(v); setPage(1) },
      opciones: [{ valor: '', nombre: 'Cualquiera' },
        { valor: 'verde', nombre: 'Buen cliente' },
        { valor: 'ambar', nombre: 'Se atrasa' },
        { valor: 'rojo',  nombre: 'Mal cliente' },
        { valor: 'sin',   nombre: 'Todavía sin historial' }] },
    { id: 'sinPrestamo', titulo: 'Sin nada que cobrarle', valor: sinPrestamo ? 'si' : '',
      onCambiar: (v) => { setSinPrestamo(v === 'si'); setPage(1) },
      // El cliente que ya terminó y no debe nada: es al que hay que volver a
      // prestarle, y hasta ahora no habia forma de encontrarlo sin recorrer la
      // lista entera a mano.
      opciones: [{ valor: '', nombre: 'Todos' }, { valor: 'si', nombre: 'Ya terminó de pagar' }] },
    // ── EL CONMUTADOR QUE NUNCA SE PUDO TOCAR ──
    // `vista`, `cambiarVista` y `ClienteCardCompacto` llevaban aqui desde
    // siempre y NINGUN control los cambiaba: `cambiarVista` no se llamaba desde
    // ningun sitio, asi que la rama compacta era codigo inalcanzable. Prestamos
    // si lo cablea, con este mismo grupo. Es el que faltaba.
    // `tipo: 'vistas'` NO es decorativo: sin él, `contarFiltros` lo cuenta como
    // filtro puesto y el botón de al lado pasa de decir «Filtros» a decir «1»
    // por elegir cuadrícula. Y como los dos rótulos NO miden igual, la fila
    // entera se recolocaba al pulsar el conmutador. Elegir cómo se ve una lista
    // no filtra nada: se ven los mismos clientes.
    { id: 'vista', tipo: 'vistas', titulo: 'Tamaño de la ficha', valor: vista === 'lista' ? '' : vista,
      onCambiar: (v) => cambiarVista(v || 'lista'),
      opciones: OPCIONES_VISTA },
  ]
  const nFiltros = contarFiltros(gruposFiltro)

  useEffect(() => {
    const goOnline = () => { setIsOffline(false) }
    window.addEventListener('online', goOnline)
    return () => window.removeEventListener('online', goOnline)
  }, [])

  useEffect(() => {
    const bump = () => { if (hasLoadedOnceRef.current) setRefreshKey(k => k + 1) }
    const onVisible = () => { if (document.visibilityState === 'visible') bump() }
    const onPageShow = (e) => { if (e.persisted) bump() }
    window.addEventListener('focus', bump)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      window.removeEventListener('focus', bump)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [])

  useEffect(() => {
    if (!esOwner) return
    fetch('/api/rutas').then(r => r.ok ? r.json() : []).then(data => {
      const list = Array.isArray(data) ? data : (data.rutas || [])
      setRutas(list.map(r => ({ id: r.id, nombre: r.nombre })))
    }).catch(() => {})
  }, [esOwner])

  const fetchClientes = useCallback(async (q, p, rutaId = '', { soft = false, calculados = {} } = {}) => {
    const shouldUseSoftRefresh = soft && hasLoadedOnceRef.current
    setError('')
    setIsOffline(false)

    /* ── LA PETICIÓN SALE ANTES DE MIRAR EL TELÉFONO ───────────────────────
       Los parámetros se armaban DENTRO del `try`, después de `await
       leerDeCache(...)`: la red esperaba a que IndexedDB terminara de leer.
       Armarlos no depende de la caché, así que se hace aquí.

       ⚠ NO SE MIDIÓ NINGUNA MEJORA. La primera medida decía «589 ms haciendo
       cola», y era UNA muestra de algo que varía cientos de milisegundos entre
       pasadas seguidas. Comparando las dos versiones con 7 muestras cada una,
       con la app ya caliente: la petición sale a los 252 ms antes y 249 después,
       y el dato llega a 543 contra 536. Eso es ruido.

       Se deja igualmente porque no cuesta nada y quita una dependencia que no
       tenía razón de ser —pedir a la red no necesita saber qué hay guardado—, y
       porque en un teléfono viejo con la base local llena esa lectura sí puede
       pesar. Pero no es un arreglo de velocidad: si alguien busca de dónde
       sacar tiempo, no es de aquí. El dato tarda ~285 ms en ir y volver, y ahí
       es donde está. */
    const params = new URLSearchParams()
    if (q) params.set('buscar', q)
    if (rutaId === SIN_RUTA) params.set('sinRuta', '1')
    else if (rutaId) params.set('rutaId', rutaId)
    // Viene de la alerta "N clientes sin ruta asignada" del dashboard.
    // Se lee de window.location y NO del hook: este loader es un useCallback
    // con dependencias vacias, asi que un searchParams capturado aqui se
    // quedaria congelado en el primer render (el mismo bug de closure viejo
    // que hacia que los filtros por URL no se aplicaran).
    if (new URLSearchParams(window.location.search).get('sinRuta') === '1') {
      params.set('sinRuta', '1')
    }
    // Igual que el anterior, y por la misma razon: viene del aviso «N clientes
    // no tienen numero» de Avisos por WhatsApp. Tambien de window.location,
    // porque este loader tiene dependencias vacias y el hook se congelaria.
    if (new URLSearchParams(window.location.search).get('sinTelefono') === '1') {
      params.set('sinTelefono', '1')
    }
    // Los que el servidor calcula. Sin ellos la peticion es la de siempre.
    /* ⚠ «nuevos» y «clavo» NO son estados: son columnas, y van por su propio
       parámetro. Mandarlos como `estado` daría un enum inválido y el endpoint
       devolvería la lista entera sin filtrar — que es peor que un error,
       porque parece que funciona. */
    if (calculados.estado === 'nuevos') params.set('nuevos', '1')
    else if (calculados.estado === 'clavo') params.set('clavo', '1')
    else if (calculados.estado) params.set('estado', calculados.estado)
    if (calculados.mora) params.set('mora', String(calculados.mora))
    if (calculados.pagaHoy) params.set('pagaHoy', '1')
    if (calculados.sinPrestamo) params.set('sinPrestamo', '1')
    if (calculados.calificacion) params.set('calificacion', calculados.calificacion)
    params.set('page', String(p))
    params.set('limit', String(LIMIT))
    /* ⚠ LA CLAVE LLEVA LOS FILTROS. Sin ellos, «En mora» se guardaba encima de
       «Todos» y sin conexión se veía la lista de otra pestaña (17 oct 2026).
       Sin filtros la clave es la de siempre: otras pantallas la precargan. */
    const filtrosClave = ['estado', 'nuevos', 'clavo', 'mora', 'pagaHoy', 'sinPrestamo', 'calificacion', 'sinRuta', 'sinTelefono']
      .filter((k) => params.has(k)).map((k) => `${k}=${params.get(k)}`).join('&')
    const cacheKey = `clientes:${q || ''}:${p}:${rutaId || 'all'}${filtrosClave ? `:${filtrosClave}` : ''}`
    // La última petición manda: una que llega tarde no pisa a la nueva.
    const pedido = ++ultimoPedidoRef.current
    const enCamino = navigator.onLine
      ? fetch(`/api/clientes?${params}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      : null

    // Cache-first: si hay datos cacheados para este filtro, pintarlos al
    // instante y revalidar en segundo plano. Sin cache → skeleton.
    if (!shouldUseSoftRefresh) {
      try {
        const cached = await leerDeCache(cacheKey)
        if (cached && cached.clientes) {
          setClientes(cached.clientes)
          setTotal(cached.total)
          setTotalPages(cached.totalPages)
          setLoading(false)
        } else {
          setLoading(true)
        }
      } catch { setLoading(true) }
    }

    // Offline: go straight to IndexedDB
    if (!navigator.onLine) {
      try {
        let cached = await leerDeCache(cacheKey)
        if (!cached) {
          const allClientes = await obtenerClientesOffline()
          if (allClientes.length > 0) {
            let filtered = allClientes
            if (q) {
              const ql = q.toLowerCase()
              filtered = filtered.filter(c => c.nombre?.toLowerCase().includes(ql) || c.cedula?.includes(ql) || c.telefono?.includes(ql))
            }
            const start = (p - 1) * LIMIT
            cached = { clientes: filtered.slice(start, start + LIMIT), total: filtered.length, totalPages: Math.ceil(filtered.length / LIMIT) }
          }
        }
        if (cached) {
          setClientes(cached.clientes); setTotal(cached.total); setTotalPages(cached.totalPages)
          setIsOffline(true); setLoading(false); hasLoadedOnceRef.current = true; return
        }
      } catch {}
    }

    try {
      // `enCamino` ya llega resuelto a JSON, o a null si no hubo red o el
      // servidor respondió mal. Las dos cosas caen al mismo sitio de siempre.
      const data = await enCamino
      if (pedido !== ultimoPedidoRef.current) return
      if (!data) throw new Error('offline')
      if (data.offline) throw new Error('offline')
      setClientes(data.clientes)
      if (data.clientes?.length) setUltimosCargados(data.clientes)
      setTotal(data.total)
      setTotalPages(data.totalPages)
      // Cache for offline
      guardarEnCache(cacheKey, { clientes: data.clientes, total: data.total, totalPages: data.totalPages }).catch(() => {})
    } catch {
      // Try page-specific cache first, then bulk sync data
      try {
        let cached = await leerDeCache(cacheKey)
        if (!cached) {
          // Fall back to bulk sync: filter client-side
          const allClientes = await obtenerClientesOffline()
          if (allClientes.length > 0) {
            let filtered = allClientes
            if (q) {
              const ql = q.toLowerCase()
              filtered = filtered.filter(c => c.nombre?.toLowerCase().includes(ql) || c.cedula?.includes(ql) || c.telefono?.includes(ql))
            }
            const start = (p - 1) * LIMIT
            cached = { clientes: filtered.slice(start, start + LIMIT), total: filtered.length, totalPages: Math.ceil(filtered.length / LIMIT) }
          }
        }
        if (cached) {
          setClientes(cached.clientes)
          setTotal(cached.total)
          setTotalPages(cached.totalPages)
          if (!navigator.onLine) setIsOffline(true)
          setLoading(false)
          hasLoadedOnceRef.current = true
          return
        }
      } catch {}
      setError('No se pudieron cargar los clientes.')
    } finally {
      setLoading(false)
      hasLoadedOnceRef.current = true
    }
  }, [])

  // Búsqueda -> volver a página 1
  useEffect(() => {
    setPage(1)
  }, [buscar])

  // Cambiar el filtro de ruta reinicia la paginación
  useEffect(() => {
    setPage(1)
  }, [rutaIdFiltro])

  // Carga de clientes con debounce
  useEffect(() => {
    const t = setTimeout(() => fetchClientes(buscar, page, rutaIdFiltro,
      { soft: refreshKey > 0, calculados: { estado, mora: moraMin, pagaHoy, sinPrestamo, calificacion: califFiltro } }), 280)
    return () => clearTimeout(t)
  }, [fetchClientes, buscar, page, rutaIdFiltro, refreshKey, estado, moraMin, pagaHoy, sinPrestamo, califFiltro])

  /* Refresh silencioso cuando hay nueva sincronización global. ⚠ Por la MISMA
     vía que la carga normal (`refreshKey`): llamando a `fetchClientes` a pelo
     se pedía sin los filtros y la lista volvía a «Todos» con la pestaña de
     «En mora» marcada; y como dependía de la búsqueda, se disparaba a cada
     letra (17 oct 2026). */
  useEffect(() => {
    if (!lastSyncedAt) return
    setRefreshKey((k) => k + 1)
  }, [lastSyncedAt])

  const getApiError = async (res, fallback) => {
    try {
      const data = await res.json()
      if (typeof data?.error === 'string' && data.error.trim()) return data.error
      if (typeof data?.message === 'string' && data.message.trim()) return data.message
    } catch {}
    return fallback
  }

  // ── LOS CONTEOS DE LOS CHIPS, SOBRE LA CARTERA ENTERA ──
  // Se contaban sobre `clientes`, que son los 50 de la pagina. Ahora los da el
  // servidor con una pasada completa. Mientras no lleguen se enseñan sin
  // numero: un «· 0» que todavia no es cierto hace descartar el filtro.
  useEffect(() => {
    let vivo = true
    const p = new URLSearchParams({ soloConteos: '1' })
    if (buscar) p.set('buscar', buscar)
    if (rutaIdFiltro) p.set('rutaId', rutaIdFiltro)
    fetch(`/api/clientes?${p}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (vivo && d) setConteos(d) })
      .catch(() => {})
    return () => { vivo = false }
  }, [buscar, rutaIdFiltro, refreshKey])
  const moraCount = conteos?.mora ?? 0
  const filtrosActivos = (estado ? 1 : 0) + (rutaIdFiltro ? 1 : 0)
  const tieneBusqueda = !!buscar.trim()
  const hayControlesActivos = tieneBusqueda || filtrosActivos > 0

  const limpiarControles = () => {
    setBuscar('')
    setEstado('')
    setRutaIdFiltro('')
  }

  /* ══ AQUÍ NO VA EL BUSCADOR DE ACCIONES ══════════════════════════════════
   *
   * Lo tuvo un día. Con los grupos de cobro fuera, lo único que le quedaba por
   * ofrecer era «nuevo cliente», «filtros» y «cambiar vista» — y las tres
   * tienen botón a la vista. Un buscador que solo repite lo que ya se ve es
   * ruido, y aquí costaba 83px por delante del título.
   *
   * Donde sí está es en la FICHA del cliente, que esconde de verdad: reagendar,
   * fijar el GPS, marcar festivo, el QR, inactivar sin borrar. */

  /* Volver a la fila desde la que se entró a la ficha. Con 350 clientes,
     aparecer arriba del todo al volver obliga a buscar el nombre otra vez. */
  const guardarSitio = useSitioDeLaLista({
    clave: 'clientes',
    listo: !loading && clientes.length > 0,
    ancla: ANCLA_CLIENTE,
  })

  /* ── EL BUSCADOR Y LOS ESTADOS, UNA VEZ ──
     Se pintan en dos sitios: en PC donde siempre, y en el móvil DENTRO de la
     cabecera nueva (y otra vez en su versión compacta al bajar). Son los mismos
     controles con el mismo estado: nada se rehace. */
  const filaBuscador = (
    <div className="flex items-center gap-2">
      <div className="flex-1 min-w-0">
        <BuscadorLista
          valor={buscar}
          onCambiar={(e) => { setBuscar(e.target.value); setPage(1) }}
          // «cel.» (20 nov 2026): con el micrófono al lado, «teléfono» salía cortado a 412.
          placeholder="Nombre, cédula o cel."
          // Como la lupa de arriba: lo dicho abre la ficha del cliente.
          voz={<BuscarPorVoz variante="icono" onAbrir={(c) => router.push(`/clientes/${c.id}`)} />}
        />
      </div>
      {/* ── POR QUÉ VUELVE A ESTAR AQUÍ, TAMBIÉN EN MÓVIL ──
          Lo bajé a la fila de los estados y quedó peor: `BarraFiltros` sale
          de su caja a propósito (`margin: 0 calc(-1 * var(--cf-pad-screen))`,
          20px por lado) para que las pastillas lleguen al borde, así que el
          conmutador se le montaba encima y «En mora» salía cortada por
          detrás. Un degradado no lo arregla: el solape es de maquetación.
          Aquí no se monta con nada. El sitio que hacía falta sale de que
          «Filtros» pasa a ser solo icono en móvil (ver `BotonFiltros`). */}
      {/* ── SOLO EL CONMUTADOR ARRIBA. EL FILTRO BAJA A LA TIRA ──────
          El dueño, con la maqueta al lado: «quisiera dejar el filtro abajo,
          junto al menú de Todos / Al día / En mora, para que la barra de
          búsqueda se haga más grande, y las vistas arriba».

          El filtro-chip del final de la tira YA EXISTÍA en `BarraFiltros`
          (`onMasFiltros`) y es lo que dibuja la maqueta; simplemente estas
          dos pantallas nunca se lo pasaban. Ahora sí.

          ⚠ Y el conmutador se queda AQUÍ, no baja: `BarraFiltros` se
          desplaza en horizontal, y una pieza que hay que poder pulsar
          siempre no puede irse fuera de la pantalla al deslizar. Eso ya
          pasó con el propio botón de filtros en la versión vieja. */}
      {/* ⚠ Y NADA MÁS EN ESTA FILA.
          Aquí hubo un botón «Grupos» de 36px al lado de dos piezas de 46,
          con radio 12 donde el resto usa 14, y con `shrink-0`: se comía
          ~93px y al input le quedaban ~124, así que «Nombre o cédula»
          salía cortado. El canon ya tenía la respuesta —«si algo no cabe,
          se quita contenido, no se encoge el elemento»— y lo que sobraba
          era el botón. */}
      {!esSencillo && (
        <ConmutadorVista
          valor={vista === 'lista' ? '' : vista}
          onCambiar={(v) => cambiarVista(v || 'lista')}
          opciones={OPCIONES_VISTA}
        />
      )}

    </div>
  )
  const barraEstados = esSencillo ? (
    <div className="flex gap-1.5">
      {[
        { id: '', nombre: 'Todos' },
        { id: 'mora', nombre: 'En mora' },
        { id: 'activo', nombre: 'Al día' },
      ].map((f) => {
        const activoChip = estado === f.id
        const conteo = !conteos ? null : (f.id === '' ? conteos.total : conteos[f.id] ?? 0)
        return (
          <button
            key={f.id || 'todos'}
            type="button"
            onClick={() => { setEstado(f.id); setPage(1) }}
            className="flex-1 h-9 rounded-[10px] text-[12.5px] font-bold transition-colors flex items-center justify-center gap-1.5"
            style={activoChip
              ? { background: 'var(--cf-ink)', color: 'var(--cf-surface)' }
              : { background: 'var(--cf-fill)', color: 'var(--cf-ink-2)' }}
          >
            <span>{f.nombre}</span>
            {conteo != null && (
              <span className="cf-num text-[11px] opacity-80">{conteo}</span>
            )}
          </button>
        )
      })}
    </div>
  ) : (
    <BarraFiltros
      activo={estado}
      onCambiar={(v) => { setEstado(v); setPage(1) }}
      onMasFiltros={() => setHojaFiltros(true)}
      hayMasFiltros={nFiltros > 0}
      filtros={ESTADOS_CLIENTE.map(({ value, label, sinConteo }) => ({
        id: value,
        nombre: label,
        // Mientras carga NO se pone conteo. Un "· 0" que todavia no es
        // cierto se lee como "no hay ninguno" y hace descartar el filtro
        // antes de que llegue el dato.
        // Del servidor, no de la pagina. Sin ellos, sin numero.
        conteo: sinConteo || !conteos ? undefined : (value === '' ? conteos.total : conteos[value] ?? 0),
      }))}
    />
  )

  return (
    <div className="max-w-3xl lg:max-w-6xl mx-auto">
      {/* La cabecera de las listas en el móvil (17 nov 2026). */}
      <CabeceraSeccion
        activo="clientes"
        titulo="Clientes"
        cifra={total || null}
        // La mora no va en el chip: ya la dice «En mora · N» justo debajo, y en
        // el chip se montaba sobre el botón del profe a 412px.
        crear={puedeCrearClientes ? { nombre: 'Nuevo cliente', href: '/clientes/nuevo', icono: 'cliente' } : null}
        iniciales={iniciales(session?.user?.nombre || session?.user?.name || '')}
        profe={<PastillaProfe />}
        esOwner={esOwner}
        buscador={carteraVacia ? null : filaBuscador}
        filtros={carteraVacia ? null : barraEstados}
      />
      {/* Cartera vacía DE VERDAD, no "el filtro no devolvió nada". */}
      {/* eslint-disable-next-line no-unused-vars */}
      {null}
      {/* La cabecera de trabajo (buscar + filtrar) SOLO si hay algo que buscar
          o filtrar. Sobre una cartera de cero clientes eran cinco controles
          muertos —«Todos · 0 / Al día · 0 / En mora · 0 / Cancelados · 0»—
          empujando hacia abajo lo único que sirve ahí: cargar clientes. */}
      {!carteraVacia && (
      <>
      {/* ── Cabecera de pantalla de navegación ──
          Sin título propio: la cabecera del armazón ya dice dónde estás, y un
          <h1> "Clientes" bajo un icono de Clientes es decir lo mismo dos veces.
          Lo que va aquí es lo que la pantalla necesita para trabajar: buscar y
          filtrar.

          Antes había título, subtítulo, un botón dorado, "Pasar mi cuaderno",
          buscador, TRES filas de chips (estado, frecuencia, modo), un desplegable
          de rutas y un conmutador de vista. Unos 380px antes del primer cliente.
          Los filtros secundarios pasan a la hoja de "Más filtros". */}
      {/* ── QUE SE VEA QUE HAY UN FILTRO DE URL PUESTO ──
          Se llega aquí desde un aviso —«N clientes sin ruta», «N sin número»— y
          la lista sale recortada mientras las pastillas siguen diciendo el total
          de la cartera. «Todos 10» encima de una sola fila se lee como que
          faltan nueve, no como que hay un filtro puesto. Y no había forma de
          quitarlo salvo borrar el parámetro a mano de la barra de direcciones. */}
      <AvisoFiltroUrl />

      <div className="flex flex-col gap-3 mb-3">
        {/* ── El encabezado de T02-05 ──
            «Clientes» y a la derecha «31 · 20 en mora», con la mora en rojo.
            Faltaba entero: la cabecera del armazon es la de navegacion y no
            lleva titulo, asi que la pantalla no decia ni como se llama ni
            cuantos clientes hay. Y ese conteo es la unica cifra que puede
            cambiar lo que el dueño hace al abrirla. */}
        <div className="hidden lg:block">
        <EncabezadoLista
          titulo="Clientes" total={total} enMora={moraCount}
          crearTexto="Nuevo cliente"
          onCrear={puedeCrearClientes ? () => router.push('/clientes/nuevo') : null}
        />
        </div>
        {/* Desde el 85 % del cupo: una línea gris y, dos veces, la hoja de subir
            de plan (lib/cupo-clientes.js). Solo el dueño la ve. */}
        <CupoClientes />

        {/* EL BUSCADOR DE LA LAMINA: radio 14, alto 46. Lo tenia como pildora
            (radio 999), que es la forma del buscador de la BARRA LATERAL — otra
            pieza. Y al lado habia un + dorado de 54px que duplicaba el FAB de la
            pastilla: dos botones de crear en la misma pantalla, uno encima del
            otro. Se va el de arriba; el de la pastilla es el del sistema. */}
        {/* ── LOS FILTROS QUE FALTABAN ──
            Clientes tenia busqueda y cuatro chips de estado. Prestamos tiene
            nueve grupos en una hoja. Y `rutaIdFiltro` existia en el estado de
            esta pagina DESDE SIEMPRE, sin ningun control que lo cambiara: solo
            se podia poner llegando con `?rutaId=` en la URL.

            El que va aqui —la ruta— es el que el servidor sabe filtrar de
            verdad, sobre TODA la cartera. No se añaden
            los de mora ni «le toca hoy» todavia porque `/api/clientes` no los
            acepta: filtrarlos en el navegador solo miraria los 50 de esta
            pagina, y un filtro que MIENTE es peor que no tenerlo. */}
        <HojaFiltros
          abierta={hojaFiltros}
          onCerrar={() => setHojaFiltros(false)}
          onLimpiar={() => { setRutaIdFiltro(''); setMoraMin('')
            setPagaHoy(false); setSinPrestamo(false); setCalifFiltro(''); setPage(1) }}
          grupos={gruposFiltro}
        />

        {/* ── LA MISMA FILA QUE PRESTAMOS, Y NO ES UN CAPRICHO ──
            Aquí el buscador iba a todo lo ancho y el acceso a los filtros era un
            chip con un icono AL FINAL de la tira de estados — una tira que se
            desplaza, así que en cuanto hay cuatro estados el botón queda fuera
            de la pantalla y no se ve que existe.

            En préstamos el mismo par lleva meses resuelto: buscador y «Filtros»
            en una fila, y la tira de estados debajo. Dos pantallas hermanas con
            dos disposiciones distintas obligan a aprender la app dos veces, y la
            de clientes escondía su mitad útil. */}
        {/* En el móvil van dentro de la cabecera (CabeceraSeccion); aquí, en PC. */}
        <div className="hidden lg:block">{filaBuscador}</div>
        {/* Cada filtro con SU CONTEO: sin el número, elegir es a ciegas y hay
            que aplicarlo para saber si había algo. */}
        <div className="hidden lg:block">{barraEstados}</div>
      </div>
      </>
      )}

      {/* Offline indicator */}
      {isOffline && (
        <div className="bg-[var(--cf-gold-tint)] border border-[color-mix(in_srgb,var(--cf-gold-dark)_30%,transparent)] text-[var(--cf-gold-dark)] text-xs rounded-[12px] px-4 py-2.5 mb-4 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[var(--cf-gold)] animate-pulse shrink-0" />
          Datos guardados — sin conexión
        </div>
      )}

      {/* Error — solo mostrar si ya teniamos datos o si no es la primera carga */}
      {error && total > 0 && (
        <div className="bg-[var(--cf-red-pill-bg)] border border-[color-mix(in_srgb,var(--cf-red-dark)_30%,transparent)] text-[var(--cf-red-dark)] text-sm rounded-[12px] px-4 py-3 mb-4">
          {error}
        </div>
      )}

      {/* Skeleton */}
      {loading && <SkeletonClienteList />}

      {/* Lista */}
      {!loading && clientes.length > 0 && (() => {
        // EL FILTRO DE ESTADO YA LO HACE EL SERVIDOR. Corria aqui, sobre la
        // PAGINA de 50, asi que con 200 clientes «En mora» enseñaba los que
        // hubiera entre los primeros 50 y daba a entender que no habia mas —
        // el panel decia «18 en mora» y esta lista 4.
        //
        // `calcularEstadoCliente()` no es una columna y no entra al `where` de
        // Prisma, asi que va por el mismo camino que mora y «le toca hoy»: la
        // API trae la cartera entera, calcula, filtra y pagina despues.
        const filtrados = clientes
        // Las tarjetas del rediseño: superficie SIEMPRE blanca y el estado en un
        // riel de 4px. Lo anterior teñía la tarjeta entera de rosa o ámbar, y
        // con media cartera en mora eso es un muro donde nada destaca porque
        // todo destaca. Es la razón por la que se rediseñó esta pantalla.
        //
        // Las acciones en línea (WhatsApp, cobrar) salen de la tarjeta: se toca
        // para abrir la ficha, y ahí viven. Una lista es para mirar.
        const adaptados = adaptarClientes(filtrados, country)

        // ── T07-01 · LA TABLA, SOLO EN 1440 ──
        //
        // En un telefono la tarjeta gana: hay sitio para una columna y la
        // informacion se lee de arriba abajo. Sentado es al reves — lo que se
        // hace con esta pantalla es COMPARAR, y comparar el atraso de nueve
        // clientes cuesta un vistazo si estan en la misma columna y cuesta
        // recorrer nueve tarjetas si no.
        //
        // Las mismas cifras que la tarjeta, sin quitar ninguna: deuda, atraso,
        // cumple, pagado y proximo cobro. Y el riel de estado se conserva como
        // una barra de color a la izquierda de la fila, que es lo que permite
        // barrer la columna sin leer.
        // LA FILA SE ARMA CON LO QUE DEVUELVE EL ADAPTADOR, no con los campos
        // crudos del cliente. Primer intento: la escribi leyendo
        // `c.saldoPendiente`, `c.montoParaPonerseAlDia` y `c.porcentajePagado`,
        // que NO son los nombres que trae la lista —son `saldoPendienteTotal`,
        // `montoEnMora` y `porcentajePagadoPromedio`— y toda la tabla salio con
        // «$0» y «—» sin dar un solo error.
        //
        // Armarla desde `adaptados[i]` no solo lo arregla: garantiza que la
        // tabla y la tarjeta digan LO MISMO. Dos caminos para la misma cifra es
        // como se acaban contradiciendo.
        /* ⚠ BUSCA POR `clave` PRIMERO, y por rótulo solo si no la hay.
           El rótulo de la columna del cobro ya NO es fijo —«COBRA hoy»,
           «VENCIÓ EL 14 jul», «COBRA EL 19 ago»— así que buscarla por
           «Cobra el» la habría dejado vacía en todas las filas vencidas: sin
           error, solo en blanco. Las demás columnas siguen sin clave y se
           encuentran por su rótulo, que no cambia. */
        const dameCifra = (a, etiqueta, clave) =>
          a?.cifras?.find((x) => (clave && x.clave === clave) || x.etiqueta === etiqueta) ?? null

        const filaTabla = (c, a, i) => {
          const atraso = dameCifra(a, 'Atraso', 'atraso')
          const cumple = dameCifra(a, 'Cumple')
          const pagado = dameCifra(a, 'Pagado')
          const prox   = dameCifra(a, 'Cobra el', 'cobro')
          const color = (cif) => cif?.tono === 'contra' ? 'var(--cf-red-dark)'
            : cif?.tono === 'favor' ? 'var(--cf-green-dark)' : 'var(--cf-ink)'
          return (
            /* ⚠ UN DIV CON ROL DE BOTÓN, NO UN <button>. La estrella de cómo
               paga es un botón (su «tac» explica el color) y va DENTRO de la
               fila: un botón dentro de otro es HTML inválido, el navegador lo
               reparte a su manera y el lector de pantalla lee una fila partida.
               Lo mismo que la tarjeta de la ruta. */
            <div
              key={c.id}
              id={ANCLA_CLIENTE(c.id)}
              data-ancla-lista=""
              role="button"
              tabIndex={0}
              onClick={() => { guardarSitio(c.id); window.location.href = `/clientes/${c.id}` }}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return
                e.preventDefault(); guardarSitio(c.id); window.location.href = `/clientes/${c.id}`
              }}
              className="grid items-center w-full text-left px-4 py-3"
              style={{
                // ⚠ LAS MISMAS COLUMNAS QUE LA CABECERA, O NO CUADRAN. Aquí
                // quedaron siete cuando la cabecera ya tenía ocho, y el octavo
                // dato —«vencido»— se iba a un segundo renglón de la rejilla:
                // la fila pasaba de 62px a 91 y cabían la mitad de clientes. Se
                // ve midiendo el DOM, no leyendo el JSX.
                /* ⚠ 64px SALIERON DE «CREÓ», «CUMPLE» Y «PAGADO» PARA PAGAR LA
                   ESTRELLA. Los 24px de la marca más su hueco los ponía el
                   nombre, que es la única columna elástica: siete nombres largos
                   se partían en dos renglones y esas filas pasaban de 64px a 82
                   —cabían menos clientes en la pantalla—. El nombre no se
                   recorta (es lo que identifica a la persona), así que el ancho
                   sale de donde sobra.

                   Y de dónde sobra se MIDIÓ, no se supuso: reservado contra el
                   texto más ancho de las 50 filas. «Creó» usaba 139 de 176,
                   «Cumple» 37 de 88 y «Pagado» 28 de 82. Mi primer intento se lo
                   quitó todo a «Creó» y lo dejó a 5px de partirse. */
                gridTemplateColumns: '1fr 118px 144px 116px 108px 72px 66px 100px',
                gap: 12,
                background: 'var(--cf-card)',
                border: 0,
                borderTop: i === 0 ? 'none' : '1px solid var(--cf-hairline)',
                // El riel de estado de la tarjeta, aqui como barra a la
                // izquierda: es lo que deja barrer la columna sin leer.
                borderLeft: `3px solid ${a?.estado === 'mora' ? 'var(--cf-red)' : a?.estado === 'aldia' ? 'var(--cf-green)' : 'var(--cf-gold)'}`,
                font: 'inherit', cursor: 'pointer',
              }}
            >
              <span className="min-w-0 flex items-center gap-2.5">
                <span style={{
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  width: 34, height: 34, borderRadius: 999, flex: 'none',
                  background: 'var(--cf-fill)', fontSize: 12, fontWeight: 700, color: 'var(--cf-ink-2)',
                }}>{a?.iniciales}</span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="text-[14px] font-semibold" style={{ color: 'var(--cf-ink)', minWidth: 0, overflowWrap: 'anywhere' }}>{a?.nombre}</span>
                    {/* ⚠ TAMBIÉN AQUÍ: en escritorio la que se usa es la tabla,
                        y una marca que solo está en la ficha de móvil no la ve
                        el dueño, que trabaja en PC. La barra de la izquierda es
                        cómo está HOY; esto es cómo ha pagado antes. */}
                    {c.calificacion && (
                      <EstrellaCliente
                        nivel={c.calificacion.nivel}
                        titulo={`${TEXTO_CALIFICACION[c.calificacion.nivel]} · ${c.calificacion.numero} préstamo${c.calificacion.numero === 1 ? '' : 's'} terminado${c.calificacion.numero === 1 ? '' : 's'}`}
                      />
                    )}
                    <EtiquetaNuevo nuevo={a?.nuevo} />
                  </span>
                  {/* Cédula y teléfono, NO el `contexto` entero: ése termina en
                      «· RUTA. #. 5 · creó JHOAN», que es exactamente lo que ya
                      dicen las dos columnas siguientes. Repetido y encima
                      cortado a la mitad. */}
                  <span className="block text-[11px] truncate" style={{ color: 'var(--cf-ink-3)' }}>
                    {[a?.piezas?.cedula, a?.piezas?.telefono].filter(Boolean).join(' · ') || '—'}
                  </span>
                </span>
              </span>
              {/* RUTA y CREÓ, cada una en su columna y con su icono — el mismo
                  par que la tarjeta de móvil, para que la lectura no cambie
                  entre dispositivos. */}
              <span className="min-w-0 flex">
                <Dato trazo={TRAZO.ruta} apagado={a?.piezas?.ruta === 'Sin ruta'}>{a?.piezas?.ruta}</Dato>
              </span>
              <span className="min-w-0 flex">
                <CreadoPor nombre={a?.piezas?.autor} />
              </span>
              <span className="cf-fig text-[14px] text-right" style={{ color: 'var(--cf-ink)' }}>{a?.monto}</span>
              <span className="cf-fig text-[14px] text-right" style={{ color: color(atraso) }}>{atraso?.valor ?? '—'}</span>
              <span className="cf-fig text-[13px] text-right" style={{ color: color(cumple) }}>{cumple?.valor ?? '—'}</span>
              <span className="cf-fig text-[13px] text-right" style={{ color: 'var(--cf-ink-2)' }}>{pagado?.valor ?? '—'}</span>
              <span className="text-[13px] text-right truncate" style={{ color: color(prox) }}>{prox?.valor ?? '—'}</span>
            </div>
          )
        }

        if (esSencillo) {
          return filtrados.length > 0 ? (
            <div className="flex flex-col gap-2.5 lg:grid lg:grid-cols-2 lg:gap-3">
              {filtrados.map((c) => {
                const activos = (c.prestamos || []).filter((p) => p.estado === 'activo')
                const saldo = activos.reduce((s, p) => s + Math.max(0, Math.round(p.saldoPendiente ?? ((p.totalAPagar ?? 0) - (p.totalPagado ?? 0)))), 0)
                const diasMoraMax = activos.reduce((m, p) => Math.max(m, Number(p.diasMora || 0)), 0)
                const primero = activos[0] ?? null
                return (
                  <div
                    key={c.id}
                    id={ANCLA_CLIENTE(c.id)}
                    className="rounded-[16px] p-4 flex flex-col gap-3"
                    style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
                  >
                    <button
                      type="button"
                      onClick={() => { guardarSitio(c.id); window.location.href = `/clientes/${c.id}` }}
                      className="flex items-start justify-between gap-3 text-left w-full"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <Avatar nombre={c.nombre} fotoUrl={c.fotoUrl} size={44} round />
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-bold leading-snug" style={{ color: 'var(--cf-ink)' }}>
                            {c.nombre}
                          </p>
                          <p className="text-[12px] mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>
                            {activos.length === 0
                              ? (c.telefono || documentoParaMostrar(c.cedula) || 'Sin préstamos activos')
                              : `${activos.length} préstamo${activos.length > 1 ? 's' : ''} activo${activos.length > 1 ? 's' : ''}${primero?.cuotaDiaria ? ` · cuota ${formatMoney(Math.round(primero.cuotaDiaria), country)}` : ''}`}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        {activos.length > 0 && (
                          <p className="cf-fig text-[16px] font-extrabold leading-tight" style={{ color: 'var(--cf-ink)' }}>
                            {formatMoney(saldo, country)}
                          </p>
                        )}
                        <span
                          className="inline-block text-[10.5px] font-bold px-2 py-0.5 rounded-full mt-1"
                          style={diasMoraMax > 0
                            ? { background: 'var(--cf-red-pill-bg)', color: 'var(--cf-red-dark)' }
                            : activos.length > 0
                              ? { background: 'var(--cf-green-pill-bg)', color: 'var(--cf-green-dark)' }
                              : { background: 'var(--cf-fill)', color: 'var(--cf-ink-3)' }}
                        >
                          {diasMoraMax > 0 ? `${diasMoraMax}d mora` : activos.length > 0 ? 'Al día' : 'Sin deuda'}
                        </span>
                      </div>
                    </button>

                    <div className="flex items-center gap-2">
                      {primero ? (
                        <button
                          type="button"
                          onClick={() => setCobroRapido({ cliente: c, prestamo: primero })}
                          className="flex-1 h-10 rounded-[10px] text-[13.5px] font-bold inline-flex items-center justify-center gap-1.5"
                          style={{ background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)' }}
                        >
                          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24" aria-hidden="true">
                            <circle cx="12" cy="12" r="9" />
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v10m2.5-7.8c-.4-.8-1.3-1.2-2.5-1.2-1.4 0-2.5.7-2.5 1.8s1 1.6 2.5 1.9 2.5.8 2.5 1.9-1.1 1.9-2.5 1.9c-1.2 0-2.1-.5-2.5-1.3" />
                          </svg>
                          <span>Cobrar</span>
                        </button>
                      ) : (
                        <Link
                          href={`/prestamos/nuevo?clienteId=${c.id}`}
                          className="flex-1 h-10 rounded-[10px] text-[13.5px] font-bold inline-flex items-center justify-center gap-1.5"
                          style={{ background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)', textDecoration: 'none' }}
                        >
                          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
                          </svg>
                          <span>Prestar</span>
                        </Link>
                      )}
                      {c.telefono && (
                        <button
                          type="button"
                          onClick={() => { setWaPrestamo(primero); setWaCliente(c) }}
                          className="h-10 px-3.5 rounded-[10px] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"
                          style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink)', border: '1px solid var(--cf-border)' }}
                        >
                          <svg className="w-4 h-4" style={{ color: '#25D366' }} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                          </svg>
                          WhatsApp
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => { guardarSitio(c.id); window.location.href = `/clientes/${c.id}` }}
                        className="h-10 px-3 rounded-[10px] text-[13px] font-semibold inline-flex items-center justify-center gap-1"
                        style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink-2)', border: '1px solid var(--cf-border)' }}
                      >
                        <span>Ver</span>
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                        </svg>
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <p className="text-sm font-medium text-[var(--cf-ink)]">Sin clientes {estado === 'mora' ? 'en mora' : estado === 'activo' ? 'al día' : 'en esta lista'}</p>
              <button onClick={() => setEstado('')} className="mt-2 text-xs text-[var(--cf-gold)] hover:underline">
                Ver todos
              </button>
            </div>
          )
        }

        if (vista === 'tabla') {
          return filtrados.length > 0 ? (
            <div className="rounded-[14px] overflow-hidden" style={{ border: '1px solid var(--cf-border)' }}>
              <div className="grid items-center px-4 py-2.5"
                style={{
                  // RUTA y CREÓ a ancho FIJO en vez de `1fr`: con tres columnas
                // flexibles sobre 1142px, «Cliente» se quedaba en ~235 y la
                // última columna se partía en dos renglones, así que cada fila
                // medía el doble y cabían la mitad de clientes. Las cifras
                // también van fijas: con `fr` bailan de sitio al pasar de página
                // y dejan de poder compararse de un vistazo.
                gridTemplateColumns: '1fr 118px 144px 116px 108px 72px 66px 100px', gap: 12,
                  background: 'var(--cf-surface)', borderBottom: '1px solid var(--cf-border)',
                  paddingLeft: 19,
                }}>
                {/* RUTA y CREÓ en vez de «Préstamos»: la lámina T07-01 pone la
                    ruta como columna, y el dueño pidió ver quién creó al cliente
                    también en PC. El número de préstamos ya está bajo el nombre,
                    así que gastaba una columna en repetirse. */}
                {/* A la derecha SOLO las cifras (de «Deuda» en adelante). «Ruta»
                    y «Creó» son texto: alineados a la derecha se leerían como si
                    fueran números. */}
                {['Cliente', 'Ruta', 'Creó', 'Deuda', 'Atraso', 'Cumple', 'Pagado', 'Cobra el'].map((h, i) => (
                  <span key={h} className={`text-[10px] font-bold uppercase tracking-[.09em] ${i >= 3 ? 'text-right' : ''}`}
                    style={{ color: 'var(--cf-ink-3)' }}>{h}</span>
                ))}
              </div>
              {filtrados.map((c, i) => filaTabla(c, adaptados[i], i))}
            </div>
          ) : null
        }

        return filtrados.length > 0 ? (
          <StaggeredList className={vista === 'compacta' ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2' : 'flex flex-col gap-2.5 lg:grid lg:grid-cols-2 lg:gap-3'}>
            {filtrados.map((c, i) => (
              vista === 'compacta' ? (
                <BadgeNuevo key={c.id} fecha={c.createdAt}>
                  <ClienteCardCompacto
                    cliente={c}
                    esNuevo={isHoy(c.createdAt, country)}
                    ancla={ANCLA_CLIENTE(c.id)}
                    alSalir={guardarSitio}
                  />
                </BadgeNuevo>
              ) : (
                <TarjetaCliente
                  key={c.id}
                  ancla={ANCLA_CLIENTE(c.id)}
                  {...adaptados[i]}
                  /* ── EL DESPLEGABLE ──
                     «Hay clientes que su tarjeta dice tres préstamos, pero no
                     hay ningún dropdown que les saque estadísticas específicas
                     de cuál es el estado de esos tres sin necesidad de meterse
                     dentro del cliente.»

                     Y el caso que lo hacía urgente: la tira decía «cobra el 19
                     de ago» para toda la persona, cuando «si un cliente tiene
                     tres préstamos, no se cobran todos el mismo día». Ese dato
                     —y el atraso, y la cuota— ahora salen por préstamo, aquí
                     dentro. Arriba se queda el más cercano, que es cuándo hay
                     que volver a verle la cara. */
                  desglose={desgloseDe(c.prestamos, country)}
                  onPrestamo={(f) => { guardarSitio(c.id); window.location.href = `/prestamos/${f.id}` }}
                  onWhatsAppPrestamo={(f) => {
                    setWaPrestamo((c.prestamos || []).find((x) => x.id === f.id) ?? null)
                    setWaCliente(c)
                  }}
                  onCobrarPrestamo={(f) => {
                    const pr = (c.prestamos || []).find((x) => x.id === f.id)
                    if (pr) setCobroRapido({ cliente: c, prestamo: pr })
                  }}
                  onClick={() => { guardarSitio(c.id); window.location.href = `/clientes/${c.id}` }}
                />
              )
            ))}
          </StaggeredList>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <p className="text-sm font-medium text-[var(--cf-ink)]">Sin clientes {estado === 'mora' ? 'en mora' : estado === 'activo' ? 'al día' : 'cancelados'}</p>
            <button onClick={() => setEstado('')} className="mt-2 text-xs text-[var(--cf-gold)] hover:underline">
              Ver todos
            </button>
          </div>
        )
      })()}

      {/* Error en la carga inicial (sin cache ni datos previos) — con accion de reintento */}
      {!loading && error && total === 0 && clientes.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="mb-4">
            <MonedaCF pose="busca" size={100} />
          </div>
          <p className="text-sm font-medium text-[var(--cf-ink)]">No pudimos cargar tus clientes</p>
          <p className="text-xs text-[var(--cf-ink-3)] mt-1">Revisa tu conexión e intenta de nuevo</p>
          <Button
            size="sm"
            className="mt-4"
            onClick={() => setRefreshKey((k) => k + 1)}
          >
            Reintentar
          </Button>
        </div>
      )}

      {/* ── Cartera vacía de verdad ──
          Distinta de "el filtro no devolvió nada": una cartera sin clientes es
          una cuenta que todavía no arrancó, y es la pantalla que ve el 75% de
          las cuentas atascadas en 5 clientes o menos. Ahí no va un mensaje
          gris, van las tres vías de carga. */}
      {carteraVacia && (
        <CarteraVacia puedeCrear={montado && !authLoading && puedeCrearClientes} />
      )}

      {/* ══ LA CARTERA ARRANCADA PERO MÍNIMA ══
          `carteraVacia` solo se cumple con CERO clientes, así que quien tiene
          uno o dos no veía las vías de carga por ningún lado. Y ese es el grupo
          grande de verdad — medido contra producción el 4 ago:

            · 311 de 411 negocios tienen 5 clientes o menos.
            · 165 de ellos YA NO VEN el onboarding: se cierra solo a los 14 días
              con un préstamo, o al tener cliente + préstamo + pago. 138 de esos
              tienen entre 1 y 5 clientes.
            · 132 llevan más de 30 días sin cargar a nadie: no van despacio,
              PARARON.

          Así que la cuenta con dos clientes se quedaba sin guía y sin esta
          pantalla: tierra de nadie. Va DEBAJO de su lista, no encima — sus dos
          clientes son lo que vino a ver, y taparlos con un cartel de ayuda sería
          repetir el error de esconder los KPIs en cero.

          Se calla en cuanto pasa de 5: a partir de ahí ya sabe cargar. */}
      {!loading && !error && !buscar && !estado && !rutaIdFiltro
        && total > 0 && total <= 5 && puedeCrearClientes && (
        <div className="mt-4">
          <CarteraVacia
            puedeCrear={montado && !authLoading && puedeCrearClientes}
            arrancada
            cuantos={total}
          />
        </div>
      )}

      {/* El filtro dejó la lista en cero — la cartera sí tiene clientes. */}
      {!loading && !error && clientes.length === 0 && hayFiltros && !carteraVacia && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="mb-4">
            <MonedaCF pose="busca" size={100} />
          </div>
          {buscar ? (
            <>
              {/* ── T23-00 · «BUSCAR AHI TAMBIEN» ──
                  Decia «Sin resultados · No se encontro ningun cliente con X» y
                  ofrecia limpiar la busqueda. Es un callejon: quien busca a
                  alguien y no lo encuentra no quiere borrar lo que escribio,
                  quiere saber DONDE MAS mirar.

                  Tres salidas, en el orden en que sirven: quien se le parece,
                  donde mas puede estar, y crearlo con ese nombre. */}
              <p className="text-[19px] lg:text-[22px] font-semibold" style={{
                fontFamily: 'var(--font-space-grotesk), system-ui',
                letterSpacing: '-.02em', color: 'var(--cf-ink)', margin: 0,
              }}>Ningún cliente se llama así</p>
              {/* DONDE SE BUSCO, dicho. Sin esto no se sabe si la cedula cuenta,
                  y se acaba probando la misma busqueda de cuatro formas. */}
              <p className="text-[13px] mt-1.5" style={{ color: 'var(--cf-ink-3)', maxWidth: '46ch' }}>
                Buscamos «{buscar}» en nombre, cédula, teléfono, dirección y referencia
                {total > 0 ? ` de tus ${total} clientes` : ''}.
              </p>

              {parecidos.length > 0 && (
                <div className="w-full max-w-xl mt-5 rounded-[14px] overflow-hidden text-left"
                  style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
                  <p className="text-[10px] font-bold uppercase tracking-[.09em] px-4 py-3"
                    style={{ color: 'var(--cf-ink-3)', margin: 0 }}>¿Buscabas a alguno de estos?</p>
                  {parecidos.map((c, i) => (
                    <button key={c.id} type="button"
                      onClick={() => { window.location.href = `/clientes/${c.id}` }}
                      className="flex items-center gap-3 w-full px-4 py-3 text-left"
                      style={{
                        background: 'none', border: 0, cursor: 'pointer', font: 'inherit',
                        borderTop: i === 0 ? '1px solid var(--cf-hairline)' : '1px solid var(--cf-hairline)',
                      }}>
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        width: 34, height: 34, borderRadius: 999, flex: 'none',
                        background: 'var(--cf-fill)', fontSize: 12, fontWeight: 700, color: 'var(--cf-ink-2)',
                      }}>{(c.nombre ?? '?').split(' ').slice(0, 2).map((x) => x[0]).join('')}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-semibold" style={{ color: 'var(--cf-ink)', minWidth: 0, overflowWrap: 'anywhere' }}>{c.nombre}</span>
                        <span className="block text-[11.5px] truncate" style={{ color: 'var(--cf-ink-3)' }}>
                          {[documentoParaMostrar(c.cedula), c.ruta?.nombre].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span className="text-[13px] font-bold shrink-0" style={{ color: 'var(--cf-gold-dark)' }}>Abrir</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="w-full max-w-xl grid gap-3 mt-3 sm:grid-cols-2 text-left">
                {/* Decía «esta búsqueda no mira los cancelados ni los
                    inactivos», y era falso: busca en todos menos los
                    eliminados. Lo que sí puede esconderlo es un filtro puesto. */}
                {(estado || rutaIdFiltro || moraMin || pagaHoy || sinPrestamo || califFiltro || filtroDeUrl) && (
                <div className="rounded-[14px] p-4" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
                  <p className="text-[15px] font-bold" style={{ color: 'var(--cf-ink)', margin: 0 }}>Puede estar filtrado</p>
                  <p className="text-[12.5px] mt-1.5 leading-relaxed" style={{ color: 'var(--cf-ink-2)' }}>
                    Tienes un filtro puesto. Quítalo y buscamos en toda la cartera.
                  </p>
                  <button type="button" onClick={quitarFiltros}
                    className="mt-3 h-10 px-4 rounded-[11px] text-[13.5px] font-semibold"
                    style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)', color: 'var(--cf-ink)' }}>
                    Quitar los filtros
                  </button>
                </div>
                )}

                {puedeCrearClientes && (
                  <div className="rounded-[14px] p-4" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
                    <p className="text-[15px] font-bold" style={{ color: 'var(--cf-ink)', margin: 0 }}>O créalo ahora</p>
                    <p className="text-[12.5px] mt-1.5 leading-relaxed" style={{ color: 'var(--cf-ink-2)' }}>
                      Empezamos con el nombre que escribiste.
                    </p>
                    {/* EL NOMBRE VIAJA. Sin esto hay que volver a teclearlo en el
                        formulario, que es justo lo que se acaba de hacer. */}
                    <a href={`/clientes/nuevo?nombre=${encodeURIComponent(buscar)}`}
                      className="inline-flex items-center mt-3 h-10 px-4 rounded-[11px] text-[13.5px] font-bold"
                      style={{ background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)' }}>
                      Crear «{buscar}»
                    </a>
                  </div>
                )}
              </div>

              <button onClick={() => setBuscar('')} className="mt-4 text-xs" style={{ color: 'var(--cf-ink-3)' }}>
                Limpiar búsqueda
              </button>
            </>
          ) : (
            /* Filtro de estado o de ruta: antes esta rama no decía NADA — solo
               quedaba la moneda flotando y ningún modo de volver atrás. */
            <>
              <p className="text-sm font-medium text-[var(--cf-ink)]">Ningún cliente con este filtro</p>
              <button
                onClick={() => { setEstado(''); setRutaIdFiltro(''); setPage(1) }}
                className="mt-3 text-xs hover:underline"
                style={{ color: 'var(--cf-gold-dark)' }}
              >
                Ver todos
              </button>
            </>
          )}
        </div>
      )}


      {/* Sticky bar: modo asignación activo (posicionada encima del BottomNav móvil) */}

      {/* Paginación. ⚠ Con una pestaña puesta se escondía («filtra sobre la
          página actual»), pero el servidor ya filtra la cartera entera y luego
          pagina: con más de 50 en mora, del 51 en adelante no se podía ver
          (17 oct 2026). */}
      {!loading && totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-6">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="px-3 py-1.5 text-xs rounded-lg border border-[var(--cf-border)] text-[var(--cf-ink-3)] hover:bg-[var(--cf-fill)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            Anterior
          </button>
          <span className="text-xs text-[var(--cf-ink-3)]">
            Página {page} de {totalPages}
          </span>
          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="px-3 py-1.5 text-xs rounded-lg border border-[var(--cf-border)] text-[var(--cf-ink-3)] hover:bg-[var(--cf-fill)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            Siguiente
          </button>
        </div>
      )}

      {/* ── COBRO RÁPIDO DESDE LA TARJETA ──
          El mismo modal de la ficha del préstamo. Al terminar se recarga la
          lista en silencio: sin eso la tarjeta seguiría diciendo el saldo de
          antes del pago que se acaba de registrar. */}
      {cobroRapido && (
        <RegistrarPago
          prestamoId={cobroRapido.prestamo.id}
          cuotaDiaria={cobroRapido.prestamo.cuotaDiaria}
          saldoPendiente={cobroRapido.prestamo.saldoPendiente
            ?? ((cobroRapido.prestamo.totalAPagar || 0) - (cobroRapido.prestamo.totalPagado || 0))}
          open
          onClose={() => setCobroRapido(null)}
          /* ⚠ AL GUARDAR NO SE CIERRA. `onSuccess` llega en el MISMO instante en que
             la hoja enseña el recibo, y cerrarla aquí lo desmontaba: el cobrador
             cobraba y no veía comprobante ni podía mandarlo (reportado el 19 sep
             en Clientes; la lista de préstamos y el QR tenían lo mismo). Aquí
             solo se recarga; se cierra con `onClose`, al salir del recibo. */
          onSuccess={() => setRefreshKey((k) => k + 1)}
          cliente={cobroRapido.cliente}
          prestamo={cobroRapido.prestamo}
        />
      )}

      {/* Modal selector de plantillas WhatsApp (se abre desde swipe) */}
      <HojaWhatsApp
        open={!!waCliente}
        onClose={() => { setWaCliente(null); setWaPrestamo(null) }}
        cliente={waCliente}
        prestamo={waPrestamo}
        orgNombre={orgNombre}
        ocultarSaldo={ocultarSaldoWA}
        organizationId={organizationId}
      />
    </div>
  )
}

