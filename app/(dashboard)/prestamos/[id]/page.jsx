'use client'
// app/(dashboard)/prestamos/[id]/page.jsx - Detalle del préstamo (página central del sistema)

import { conPantalla } from '@/components/cf/Procesando'
import { obtenerCoordsRapido, calentarCoords, completarUbicacionDelPago } from '@/lib/geo'
import { entraAlFajo } from '@/lib/dinero/cuentas'
import { useState, useEffect, useMemo, useRef, useCallback, use } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link                           from 'next/link'
import { useAuth }                    from '@/hooks/useAuth'
import { useModoSencillo }            from '@/components/providers/ModoSencilloProvider'
import { montoCrudo, montoCrudoConModo, montoParaMostrarConModo, montoParaMostrar } from '@/lib/adaptadores/pago'
import { useOffline }                 from '@/components/providers/OfflineProvider'
import { explicarFallo }              from '@/lib/pagos-sin-senal'
import { obtenerPrestamoOffline, resolverTempId }     from '@/lib/offline'
import { Badge }                      from '@/components/ui/Badge'
import { Button }                     from '@/components/ui/Button'
import { Card }                       from '@/components/ui/Card'
import { Modal }                      from '@/components/ui/Modal'
import { Skeleton, SkeletonPrestamoDetalle } from '@/components/ui/Skeleton'
import MonedaCF                       from '@/components/ui/MonedaCF'
import RegistrarPago                  from '@/components/prestamos/RegistrarPago'
import NotaDelPrestamo                from '@/components/prestamos/NotaDelPrestamo'
import MetodoPagoSelector             from '@/components/pagos/MetodoPagoSelector'
// AjusteSaldo absorbido por RegistrarPago via prop tabInicial.
import RenovarPrestamo                from '@/components/prestamos/RenovarPrestamo'
import { efectivoDeLaRenovacion }     from '@/lib/dinero/efectivo-renovacion'
import { etiquetaModo, sePagaDeUnaVez } from '@/lib/dinero/modos'
import HojaLucas, { PuertaLucas } from '@/components/lucas/HojaLucas'
import ModificarPlazo                 from '@/components/prestamos/ModificarPlazo'
import EditarDiaCobro                 from '@/components/prestamos/EditarDiaCobro'
import EditarProximoCobro             from '@/components/prestamos/EditarProximoCobro'
import EditarPrestamo                 from '@/components/prestamos/EditarPrestamo'
import BotonWhatsApp                  from '@/components/ui/BotonWhatsApp'
import BotonAbrirHojaWA              from '@/components/ui/BotonAbrirHojaWA'
import BotonCompartir                 from '@/components/ui/BotonCompartir'
import BotonImprimirRecibo            from '@/components/ui/BotonImprimirRecibo'
import BotonCompartirRecibo          from '@/components/ui/BotonCompartirRecibo'
import OfflineBadge                   from '@/components/offline/OfflineBadge'
import HojaWhatsApp         from '@/components/whatsapp/HojaWhatsApp'
import FirmaDigital                   from '@/components/prestamos/FirmaDigital'
import {
  PrestamoHeroCard,
  HeaderClienteContexto,
  BotonPagoPersonalidad,
  ChipsAccionesSecundarias,
  GrillaDatosSecciones,
  TimelinePrestamo,
  PagoMiniCard,
  moodColorFromPrestamo,
  PastillasDeLaBanda,
  BotonesDeLaBanda,
} from '@/components/prestamos/PrestamoDetalleViews'
import { formatFechaCobroRelativa, tieneTablaAmortizacion, interesCobrableAhora, cobradoHoy, cuantosPagosHoy, pagosDelDia } from '@/lib/calculos'
import { pagosEnOrden } from '@/lib/dinero/orden-de-pagos'
import { cifraProximoCobro, DIAS_MORA } from '@/lib/adaptadores/clientes'
import { calendarioDeCobro } from '@/lib/dias-sin-cobro'
import { RegistrarAcciones } from '@/components/acciones/AccionesProvider'
import QueNecesitas from '@/components/acciones/QueNecesitas'
import { SINONIMOS_GESTION, EXTRAS_PRESTAMO } from '@/lib/acciones/prestamo'
// Para el total de cuotas de «Cómo va»: la MISMA fuente que usa
// `calcularPrestamo`, no una división que se parezca.
import { obtenerDiasPorPeriodo } from '@/lib/dinero/calendario'
import { formatMoney, getUtcOffset } from '@/lib/i18n'
import { saldoTrasCadaPago, interesPerdonadoPorElAbono } from '@/lib/dinero/saldo-tras-cada-pago'
import { esDelDiaAbierto } from '@/lib/dinero/reverso-del-dia'
import DiasSinCobroSelector from '@/components/ui/DiasSinCobroSelector'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import TablaAmortizacion from '@/components/pantallas/TablaAmortizacion'
import { adaptarTabla } from '@/lib/adaptadores/tabla'
import HojaInferior from '@/components/cf/HojaInferior'
import FinanciarSaldo from '@/components/prestamos/FinanciarSaldo'
import { MoverAPerdidos, CerrarAnticipado, PieGestion, Recargo, Descuento } from '@/components/pantallas/Gestion'
import DeslizarParaConfirmar from '@/components/cf/DeslizarParaConfirmar'
import CobrarMora from '@/components/prestamos/CobrarMora'
import { useTactil } from '@/lib/tactil'
import { adaptarPerdidos, adaptarCerrar, resumenCerrar , adaptarRecargo, adaptarDescuento, montoDesdePorcentaje } from '@/lib/adaptadores/gestion'
import { ChecklistCamposRecibo, getDefaultCampos } from '@/components/recibos/CamposReciboEditor'
import { comoFueElPago, faltaDeLaCuotaDeHoy, marcaDelPago as marcaDelPagoComun } from '@/lib/dinero/cuota-de-referencia'
import FichaPrestamo, { CifraDeLaBanda } from '@/components/pantallas/FichaPrestamo'
import { CabeceraDetalle } from '@/components/armazon/CabeceraInicio'
import { PastillaProfe } from '@/components/tutoriales/PiezasProfe'
import { documentoParaMostrar } from '@/lib/documento'
import { formatearTasa, moraEsGrave } from '@/lib/adaptadores/prestamos'
import { useCabecera } from '@/components/armazon/Armazon'
import { MenuGestion } from '@/components/pantallas/MenuGestion'
import { anotarReciente } from '@/lib/recientes'
import CazadorDeErrores from '@/components/armazon/CazadorDeErrores'
import { esFinanciacion } from '@/lib/financiar'

// ─── Helpers de formato ──────────────────────────────────────────
const fmtFecha = (d) => d
  ? new Date(d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })
  : '—'

const estadoBadge = {
  pendiente_aprobacion: { variant: 'yellow', label: 'Pendiente aprobación' },
  activo:     { variant: 'blue',  label: 'Activo'     },
  completado: { variant: 'green', label: 'Completado' },
  cancelado:  { variant: 'gray',  label: 'Anulado'  },
}

const tipoPagoBadge = {
  completo:  { variant: 'green',  label: 'Completo'  },
  parcial:   { variant: 'yellow', label: 'Parcial'   },
  capital:   { variant: 'purple', label: 'A Capital' },
  recargo:   { variant: 'red',    label: 'Recargo'   },
  descuento:  { variant: 'blue',   label: 'Descuento' },
  intereses:  { variant: 'yellow', label: 'Intereses' },
  liquidacion:{ variant: 'green',  label: 'Liquidación' },
}


/* ⚠ ENVUELTA PARA SABER QUIÉN FALLA.
 *
 * Esta pantalla dio 25 «Minified React error #300» en hora y cuarto, desde tres
 * negocios y ocho préstamos. No se reproduce: probé abrirla con cuatro formas de
 * préstamo, el pago entero, las cuatro acciones del comprobante y el préstamo
 * que ya no existe, y la regla de hooks de ESLint está limpia —comprobando
 * además que ESLint no estuviera ciego, metiéndole una violación a propósito—.
 *
 * Lo que nos llegaba era la pila minificada de las TRIPAS de React (`at l7`,
 * `at o_`): ni un nombre nuestro. `CazadorDeErrores` manda el árbol de
 * componentes, que en producción trae los nombres minificados PERO con su
 * archivo y su byte exacto — y eso sí se resuelve.
 *
 * ⚠ VA AQUÍ Y NO EN EL LAYOUT. Lo puse primero allí y no disparaba nunca:
 *   `error.jsx` de Next envuelve la página y atrapa antes. Se vio porque
 *   llegaban dos avisos y los dos eran de `error.jsx`.
 *
 * Cuando el próximo #300 diga qué componente es, esto sobra y se quita.
 */
// «el mes que viene» solo vale en mensual (DETALLES-PRESTAMOS #26).
const PROXIMO_PERIODO = { diario: 'mañana', semanal: 'la semana que viene', quincenal: 'la próxima quincena', mensual: 'el mes que viene' }

export default function PrestamoDetallePage(props) {
  return (
    <CazadorDeErrores>
      <PrestamoDetalleContenido {...props} />
    </CazadorDeErrores>
  )
}

function PrestamoDetalleContenido({ params }) {
  const { id }             = use(params)
  const router             = useRouter()
  // `?editar=<modo>` viene de la hoja de comparar calendarios, que vive en la ruta
  // de la tabla y no puede abrir un modal de esta pagina. El parametro es el
  // puente: sin el, «elegir este calendario» era un enlace a
  // /prestamos/[id]/editar, ruta que NO EXISTE y que habria escrito yo mismo —el
  // mismo enlace muerto que ya me pasó con ?diasMoraMin=30.
  const parametros         = useSearchParams()
  const modoPedido         = parametros.get('editar')
  const { session, esOwner, esCobrador, puedeGestionarPrestamos, puedeAplicarDescuentos, orgNombre, ocultarSaldoWA, reciboCliente, camposRecibo: camposReciboOrg, modoAbreviado, country } = useAuth()
  const { esSencillo } = useModoSencillo()
  const [masOpcionesSencillo, setMasOpcionesSencillo] = useState(false)
  /* ¿Dedo o ratón? Decide si lo que mueve plata se desliza o se pulsa. */
  const tactil = useTactil()

  const { lastSyncedAt, pendingDetails, failedDetails, isOnline: haySenal = true, openSyncDrawer } = useOffline()

  const [prestamo,     setPrestamo]     = useState(null)

  // Deja constancia para «Últimos que abriste» del buscador (T34-03). Se anota
  // AQUI y no en el armazón porque la ruta sola trae el id: el nombre y el
  // estado solo los sabe esta pantalla.
  useEffect(() => {
    if (!prestamo?.cliente?.nombre) return
    anotarReciente({
      tipo: 'prestamo', id: prestamo.id, nombre: prestamo.cliente.nombre,
      detalle: prestamo.saldoPendiente > 0
        ? `debe $${Math.round(prestamo.saldoPendiente).toLocaleString('es-CO')}` : 'saldado',
      estado: prestamo.diasAtraso > 0 ? 'rojo' : undefined,
    })
  }, [prestamo])

  const [loading,      setLoading]      = useState(true)
  const [error,        setError]        = useState('')
  /* ⚠ EL ERROR DE UNA ACCIÓN NO ES EL DE CARGAR LA FICHA.
     Compartían estado, y `if (error)` reemplaza la pantalla entera por «No
     pudimos cargar el préstamo · Revisa tu conexión». Un anular rechazado por el
     servidor («hay un abono más reciente…») borraba la ficha, escondía el motivo
     y «Reintentar» no la recuperaba porque nadie limpiaba el error.
     (Agente de los tutoriales, DETALLES-PRESTAMOS #9, 17 oct 2026.) */
  const [errorAccion,  setErrorAccion]  = useState('')
  // Lucas en una hoja, sobre este préstamo (Task 19).
  const [lucasAbierto, setLucasAbierto] = useState(false)
  const [modalPago,    setModalPago]    = useState(false)
  const [modalAtajosCobro, setModalAtajosCobro] = useState(false)
  const [modalGestionPrestamo, setModalGestionPrestamo] = useState(false)
  /* ══ VOLVER AL MENÚ DE GESTIÓN ═════════════════════════════════════════
   *
   * «Ninguna de esas opciones de gestión permite volver hacia atrás, al menú
   *  general de la gestión. Solo permite salirse, y al salirse vuelve a la
   *  pantalla general del préstamo.»                    — el dueño, 31 ago 2026
   *
   * Se marca al lanzar la acción DESDE el menú, y solo entonces la hoja pinta
   * su flecha. Una hoja abierta desde un chip o desde el buscador no la pinta,
   * porque ahí no hay menú al que volver.
   *
   * ⚠ LA MARCA SE BORRA AL CERRAR, SIEMPRE. Si se quedara puesta, la siguiente
   * hoja abierta desde cualquier otro sitio enseñaría una flecha que llevaría a
   * un menú del que nunca salió. */
  const [vinoDeGestion, setVinoDeGestion] = useState(false)
  /* Fábricas, no hooks: `useCallback` aquí no memoriza nada útil, porque cada
     llamada devuelve una función NUEVA y el hijo recibe otra identidad igual. */
  const cerrarHoja = (setter) => () => { setter(false); setVinoDeGestion(false) }
  const volverAGestion = (setter) => () => {
    setter(false); setVinoDeGestion(false); setModalGestionPrestamo(true)
  }
  const [presetPago,   setPresetPago]   = useState(null)
  // El comprobante de un pago que registró otra hoja (intereses, cierre anticipado).
  const [reciboDe, setReciboDe] = useState(null)
  const abrirReciboDe = (pago, prestamoActualizado) => {
    setReciboDe({ pago, prestamo: prestamoActualizado })
    setModalPago(true)
  }
  const [exito,        setExito]        = useState(false)   // animación de éxito
  const [completado,   setCompletado]   = useState(false)   // celebración
  const [ultimoPago,   setUltimoPago]   = useState(null)    // para botón WA pago
  const [aprobando,    setAprobando]    = useState(false)
  const [rechazando,   setRechazando]   = useState(false)
  // Rechazar BORRA la solicitud: se pregunta antes y se pide el motivo, que le
  // llega al cobrador con el aviso (DETALLES-PRESTAMOS #11).
  const [confirmRechazo, setConfirmRechazo] = useState(false)
  const [motivoRechazo,  setMotivoRechazo]  = useState('')
  const [cancelando,   setCancelando]   = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [confirmEliminar, setConfirmEliminar] = useState(false)
  /* ¿Se puede CORREGIR en vez de borrar? Se pregunta al abrir el modal: borrar
     un préstamo de otro día y crearlo de nuevo sacaba la plata dos veces de la
     bolsa (lib/dinero/corregir-prestamo.js, 15 nov 2026). */
  const [corregible, setCorregible] = useState(null)
  useEffect(() => {
    if (!confirmEliminar || !esOwner) { setCorregible(null); return }
    let vivo = true
    fetch(`/api/prestamos/${id}/corregir`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (vivo) setCorregible(d) })
      .catch(() => {})
    return () => { vivo = false }
  }, [confirmEliminar, esOwner, id])
  const [eliminando, setEliminando] = useState(false)
  const [anulando,     setAnulando]     = useState(null)   // pagoId que se está anulando
  const [confirmAnularPago, setConfirmAnularPago] = useState(null) // { pagoId, monto }
  const [comprobante,  setComprobante]  = useState(null)   // pagoId del comprobante expandido
  const [editandoFecha, setEditandoFecha] = useState(null) // pagoId cuya fecha se edita
  const [filtroFecha,  setFiltroFecha]  = useState('')    // YYYY-MM-DD opcional para filtrar historial
  const [rutaNav,      setRutaNav]     = useState(null)
  // ── EL AJUSTE (recargo / descuento) ──
  // Un solo juego de estado para las dos hojas: nunca estan abiertas a la vez,
  // y duplicarlo era garantizar que una se quedara con el monto de la otra.
  const [ajusteMonto, setAjusteMonto] = useState('')

  // ── EL MODO ABREVIADO, TAMBIÉN AQUÍ ──────────────────────────────────────
  //
  // Con él encendido se escribe en MILES: «40» son $40.000. Esta pantalla NO lo
  // aplicaba en ninguno de sus tres campos de plata —recargo, descuento y el
  // monto pactado de la liquidación—, así que un cobrador con el interruptor
  // puesto tecleaba «40» para perdonar $40.000 y perdonaba $40.
  //
  // ⚠ LOS ATAJOS NO PASAN POR AQUÍ. Ponen la cifra EXACTA («ponerse al día son
  // $47.300»), no un número de miles. Por eso `onAtajo` sigue llamando a
  // `setAjusteMonto` directo: meterlo en la conversión lo multiplicaría por mil.
  // Es el mismo reparto que ya funciona en `RegistrarPago`.
  const [ajusteTecleado, setAjusteTecleado] = useState(null)
  const verAjuste = (v) => (ajusteTecleado != null ? ajusteTecleado : montoParaMostrarConModo(v, modoAbreviado, undefined))
  const leerAjuste = (v) => {
    const crudo = montoCrudo(v)
    setAjusteTecleado(crudo)
    return montoCrudoConModo(crudo, modoAbreviado)
  }
  // Al fijar una cifra exacta (atajo) se olvida lo tecleado, o el campo seguiría
  // pintando lo viejo encima del monto nuevo.
  const fijarAjuste = (v) => { setAjusteTecleado(null); setAjusteMonto(v) }
  const [ajusteNota, setAjusteNota] = useState('')
  /* El recargo como «% del saldo»: la persona pone el porcentaje y la cifra la
     saca `montoDesdePorcentaje`, que es la que viaja al API por el mismo camino
     de siempre (`ajusteMonto`). El modo se recuerda dentro de la sesión: quien
     cobra por porcentaje lo hace siempre. */
  const [recargoModo, setRecargoModo] = useState('cifra')
  const [recargoPct,  setRecargoPct]  = useState('')
  const [ajustando, setAjustando] = useState(false)
  const [ajusteError, setAjusteError] = useState('')
  const [modalRecargo,  setModalRecargo]  = useState(false)
  const [modalDescuento, setModalDescuento] = useState(false)
  const [modalIntereses, setModalIntereses] = useState(false)
  useEffect(() => { if (modalIntereses) calentarCoords() }, [modalIntereses])
  // El selector es CONTROLADO con un objeto: `metodoPago` dice efectivo o
  // transferencia y `metodoPagoId` dice a que cuenta entro. Confundirlos
  // descuadra la caja por cuenta.
  const [interesMetodo,  setInteresMetodo]  = useState({ metodoPago: 'efectivo', metodoPagoId: null })
  const [metodosPagoOrg, setMetodosPagoOrg] = useState([])
  const [interesError,   setInteresError]   = useState('')
  const [pagandoInteres, setPagandoInteres] = useState(false)
  const [modalRenovar,  setModalRenovar]  = useState(false)
  const [montoSugeridoRenovar, setMontoSugeridoRenovar] = useState(null)
  useEffect(() => { if (!modalRenovar) setMontoSugeridoRenovar(null) }, [modalRenovar])
  // «Financiar el saldo»: renovar sin entregar plata, con el interés en pesos. Ver lib/financiar.js.
  const [modalFinanciar, setModalFinanciar] = useState(false)
  /* La MISMA hoja de renovar, abierta con otra pregunta. Ver el comentario largo
     de `soloModo` en RenovarPrestamo. */
  const [modalCambiarModo, setModalCambiarModo] = useState(false)
  const [modalPlazo,    setModalPlazo]    = useState(false)
  const [modalDiaCobro, setModalDiaCobro] = useState(false)
  const [modalProximoCobro, setModalProximoCobro] = useState(false)
  const [modalEditar,   setModalEditar]   = useState(false)
  const [sociosLista,   setSociosLista]   = useState([])
  const [modalWA, setModalWA] = useState(false)
  // Cuando se llega recien creado el prestamo (?nuevo=1), el modal debe sugerir
  // "Credito aprobado", no la primera aplicable. Sin esto, el modal agarraba
  // gracias_corto ("Gracias por tu pago") por ser la primera de la lista que
  // aplica a un prestamo activo — aunque no exista ningun pago. El prestamista
  // creaba el credito, tocaba WhatsApp, y le salia un mensaje de pago inventado.
  const [waSugerida, setWaSugerida] = useState(null)
  /* El pago que acompaña a la hoja cuando se abre desde un recibo. `null` en
     los demás caminos: sin él la hoja abre en las familias normales, con él
     abre directa en la confirmación del pago con su detalle. */
  const [waPago, setWaPago] = useState(null)
  const [modalDscPrestamo, setModalDscPrestamo] = useState(false)
  const [dscDias, setDscDias] = useState([])
  // Tarjeta clavo
  const [modalClavo, setModalClavo] = useState(false)
  const [clavoPerdida, setClavoPerdida] = useState(false)
  const [clavoEnviando, setClavoEnviando] = useState(false)
  const [clavoError, setClavoError] = useState('')
  // Liquidacion anticipada (cierre por pago total antes del plazo)
  const [modalLiquidacion, setModalLiquidacion] = useState(false)
  // ── LO QUE DEBE SI CANCELA HOY ──
  //
  // Se pide al ABRIR LA FICHA, no al abrir el menú de gestión. Es la primera
  // pregunta que hace un cliente que llegó con plata —«¿cuánto por cerrarlo
  // ya?»— y hasta ahora la respuesta estaba a dos toques y solo para quien
  // tuviera permiso de descuentos.
  //
  // Va en su propio estado, aparte de `liqData`: ese lo maneja el modal y lo
  // limpia al abrirlo, así que compartirlo dejaría la cifra de la ficha en
  // blanco cada vez que alguien entra al menú.
  const [cierreHoy, setCierreHoy] = useState(null)
  const [liqData, setLiqData] = useState(null)        // calculo del backend
  const [liqModalidad, setLiqModalidad] = useState('mesCompleto') // mesCompleto | proporcional
  const [liqMonto, setLiqMonto] = useState(0)          // monto editable del cierre
  // Lo TECLEADO, aparte. `liqMonto` guarda siempre pesos reales —es lo que
  // viaja al servidor como el pago de liquidación— y esto es lo que se pinta
  // mientras se escribe, para que en modo abreviado no se reformatee a cada
  // tecla. Se limpia al elegir una de las opciones calculadas.
  const [liqTecleado, setLiqTecleado] = useState(null)
  const [liqNota, setLiqNota] = useState('')
  // El aviso del motivo sale al tocar el campo o al intentar cerrar, no al abrir (#69).
  const [liqMotivoTocado, setLiqMotivoTocado] = useState(false)
  // Por dónde entra la plata del cierre. Iba siempre sin medio, o sea como
  // efectivo: una transferencia le sumaba al fajo del cobrador plata que no
  // tenía (DETALLES-PRESTAMOS #8).
  const [liqMetodo, setLiqMetodo] = useState({ metodoPago: 'efectivo', metodoPagoId: null })
  const [liqCargando, setLiqCargando] = useState(false)
  const [liqEnviando, setLiqEnviando] = useState(false)
  const [liqError, setLiqError] = useState('')
  const [statsCliente, setStatsCliente] = useState(null) // { totalPrestamos, completados, numeroEsteDe }
  // CERRADO, como decia el comentario de mas abajo y NO hacia el codigo.
  //
  // Abierto por defecto, la pantalla enseñaba LA MISMA LISTA DE PAGOS DOS VECES:
  // «Cada pago que ha hecho» del rediseño, con el saldo en que quedo cada uno, y
  // debajo esta con las mismas filas. Esta se queda porque es la unica que deja
  // compartir el recibo y borrar un pago mal metido — pero es la de GESTIONAR, no
  // la de consultar, y se abre cuando hace falta.
  const [historialOpen, setHistorialOpen] = useState(false)
  const [camposReciboCliente, setCamposReciboCliente] = useState(null)
  const [guardandoCamposRecibo, setGuardandoCamposRecibo] = useState(false)
  const [modalRecibo, setModalRecibo] = useState(null)
  const hasLoadedOnceRef = useRef(false)

  // Leer contexto de ruta activa
  useEffect(() => {
    try {
      /* Solo si se viene DE LA RUTA. El recorrido queda guardado en la sesión
         después de salir de ella, y el «Siguiente → X» salía al abrir cualquier
         préstamo de un cliente de esa ruta (DETALLES-PRESTAMOS #25). */
      if (new URLSearchParams(window.location.search).get('fromRuta') !== '1') return
      const saved = sessionStorage.getItem('cf-ruta-nav')
      if (saved) setRutaNav(JSON.parse(saved))
    } catch {}
  }, [])

  const fetchPrestamo = useCallback(async ({ soft = false } = {}) => {
    const shouldUseSoftRefresh = soft && hasLoadedOnceRef.current
    if (!shouldUseSoftRefresh) { setLoading(true); setError('') }

    // Temp ID (creado offline) — si ya se sincronizó, redirigir al ID real
    if (typeof id === 'string' && id.startsWith('offline-')) {
      try {
        const realId = await resolverTempId(id)
        if (realId) {
          router.replace(`/prestamos/${realId}`)
          return
        }
      } catch {}
      try {
        const cached = await obtenerPrestamoOffline(id)
        if (cached) {
          setPrestamo(cached)
          if (!shouldUseSoftRefresh) setLoading(false)
          hasLoadedOnceRef.current = true
          return
        }
      } catch {}
    }

    // Offline: prefer IndexedDB (has locally-updated data, SW cache may be stale)
    if (!navigator.onLine) {
      try {
        const cached = await obtenerPrestamoOffline(id)
        if (cached) {
          setPrestamo(cached)
          if (!shouldUseSoftRefresh) setLoading(false)
          hasLoadedOnceRef.current = true
          return
        }
      } catch {}
    }
    try {
      const res  = await fetch(`/api/prestamos/${id}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      if (data.offline) throw new Error('offline')
      setPrestamo(data)
      setError('')
    } catch {
      try {
        const cached = await obtenerPrestamoOffline(id)
        if (cached) {
          setPrestamo(cached)
          if (!shouldUseSoftRefresh) setLoading(false)
          hasLoadedOnceRef.current = true
          return
        }
      } catch {}
      if (!shouldUseSoftRefresh) setError('No se pudo cargar el préstamo.')
    } finally {
      if (!shouldUseSoftRefresh) setLoading(false)
      hasLoadedOnceRef.current = true
    }
  }, [id])

  useEffect(() => { fetchPrestamo() }, [fetchPrestamo])

  useEffect(() => {
    if (esOwner) fetch('/api/socios').then(r => r.ok ? r.json() : []).then(d => setSociosLista(Array.isArray(d) ? d.map(s => ({ id: s.id, nombre: s.nombre })) : []))
  }, [esOwner])

  // Re-fetch silently when offline payments get synced
  useEffect(() => {
    if (lastSyncedAt > 0) {
      fetchPrestamo({ soft: true })
    }
  }, [lastSyncedAt, fetchPrestamo])

  /* ══ AL VOLVER A ESTA PANTALLA, SE VUELVE A PREGUNTAR ═════════════════════
   *
   * ⚠ ESTO ES LO QUE VIO EL DUEÑO EL 18 DE AGOSTO. Fotografió «Cobrado hoy ·
   * 2 PAGOS $40.000» cuando en la base había $40.000 y $100.000. La cuenta era
   * correcta —con esos dos pagos da $140.000, comprobado contra producción—:
   * lo que estaba viejo era la PANTALLA.
   *
   * La ficha solo preguntaba al montarse y cuando entraba la cola de offline.
   * Con dos pestañas abiertas —las suyas— o cobrando desde otra pantalla, esta
   * se quedaba con los datos de antes hasta que se recargara a mano. Y una
   * pantalla vieja de plata no se lee como vieja: se lee como equivocada.
   *
   * `soft` para que no parpadee: se repinta cuando llega la respuesta, sin
   * vaciar antes lo que hay. */
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible') fetchPrestamo({ soft: true })
    }
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('focus', alVolver)
    return () => {
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('focus', alVolver)
    }
  }, [fetchPrestamo])

  // ── Tarjeta clavo ───────────────────────────────────────────────
  async function confirmarClavo() {
    if (clavoEnviando) return
    setClavoEnviando(true); setClavoError('')
    try {
      const res = await fetch(`/api/prestamos/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ esClavo: true, clavoPerdida }),
      })
      const data = await res.json()
      if (!res.ok) { setClavoError(data.error || 'No se pudo marcar'); return }
      setModalClavo(false); setClavoPerdida(false)
      await fetchPrestamo()
    } catch {
      setClavoError('Error de red')
    } finally {
      setClavoEnviando(false)
    }
  }

  async function quitarClavo() {
    // Fallaba callado: sin `else` ni `catch` que dijera nada (DETALLES-PRESTAMOS #13).
    try {
      const res = await fetch(`/api/prestamos/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ esClavo: false }),
      })
      if (res.ok) { await fetchPrestamo({ soft: true }); return }
      const d = await res.json().catch(() => ({}))
      setErrorAccion(d.error || 'No se pudo quitar de clavos.')
    } catch {
      setErrorAccion('No se pudo quitar de clavos. Revisa la conexión.')
    }
  }

  // ── Liquidacion anticipada ──────────────────────────────────────
  // El piso del cierre: el capital que falta (nunca más que lo que debe). Lo
  // mismo exige el servidor; aquí es para decirlo antes de deslizar.
  // `pisoCierre` es la MISMA cuenta del servidor (calculos.js, DETALLES-PRESTAMOS #72).
  const pisoDelCierre = liqData
    ? Math.max(0, Math.round(liqData.pisoCierre ?? Math.min(Number(liqData.saldoActual ?? Infinity), Number(liqData.capitalRestante ?? 0))))
    : 0
  async function abrirLiquidacion() {
    setLiqError(''); setLiqData(null); setLiqNota(''); setLiqMotivoTocado(false)
    setLiqMetodo({ metodoPago: 'efectivo', metodoPagoId: null })
    setModalLiquidacion(true)
    setLiqCargando(true)
    try {
      const res = await fetch(`/api/prestamos/${id}/liquidacion`)
      const data = await res.json()
      if (!res.ok) { setLiqError(data.error || 'No se pudo calcular'); return }
      setLiqData(data)
      /* ⚠ ABRE CON LA CIFRA QUE SE TOCÓ. La fila del menú y «Si lo cancela hoy»
         enseñan la prorrateada (ver `cierre`), y la hoja abría con el mes
         completo: se tocaba $X y aparecía otra cifra (DETALLES-PRESTAMOS #8). */
      // El préstamo «mes completo» abre en el mes completo: es la que él cobra.
      const inicial = data.porDefecto?.modalidad ?? (data.proporcional ? 'proporcional' : 'mesCompleto')
      setLiqModalidad(inicial)
      setLiqTecleado(null); setLiqMonto(data[inicial]?.restanteHoy ?? 0)
    } catch {
      setLiqError('Error de red')
    } finally {
      setLiqCargando(false)
    }
  }

  useEffect(() => {
    // Solo para préstamos vivos: el endpoint responde 400 si no está activo, y
    // en uno cerrado la pregunta no tiene sentido.
    if (!prestamo || prestamo.estado !== 'activo') { setCierreHoy(null); return }
    let vivo = true
    fetch(`/api/prestamos/${id}/liquidacion`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (vivo) setCierreHoy(d) })
      // Si falla, NO se enseña nada. Es plata: un hueco es mejor que una cifra
      // que no se sabe de dónde salió.
      .catch(() => {})
    return () => { vivo = false }
  }, [prestamo?.id, prestamo?.estado, prestamo?.totalPagado, id])

  function seleccionarModalidad(mod) {
    setLiqModalidad(mod)
    if (liqData?.[mod]) { setLiqTecleado(null); setLiqMonto(liqData[mod].restanteHoy) }
  }

  async function confirmarLiquidacion() {
    if (liqEnviando) return
    // monto puede ser 0: el cliente ya pago lo justo y solo se perdona el interes futuro
    if (liqMonto < 0) { setLiqError('El monto no puede ser negativo'); return }
    if (liqMonto < pisoDelCierre) { setLiqError(`Tiene que ser al menos el capital que falta: ${formatMoney(pisoDelCierre)}`); return }
    if (!liqNota.trim()) { setLiqError('Indica el motivo (ej: pago anticipado pactado)'); return }
    setLiqEnviando(true); setLiqError('')
    try {
      const cobrado = Math.round(liqMonto || 0)
      const res = await conPantalla('cobro', () => fetch(`/api/prestamos/${id}/pagos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          montoPagado: cobrado, tipo: 'liquidacion', nota: liqNota.trim(), modalidad: liqModalidad,
          metodoPago: liqMetodo?.metodoPago ?? 'efectivo',
          ...(liqMetodo?.metodoPagoId ? { metodoPagoId: liqMetodo.metodoPagoId } : {}),
        }),
      }))
      const data = await res.json()
      if (!res.ok) { setLiqError(data.error || 'No se pudo cerrar el préstamo'); return }
      setModalLiquidacion(false)
      await fetchPrestamo()
      // Cerrar un préstamo cobrando también acaba en el comprobante. Con $0 —solo
      // se perdonó interés— no entró plata: no hay nada que comprobar.
      if (cobrado > 0) {
        abrirReciboDe({
          id: data.saldoAntesDelPagoId ?? data.pagos?.[0]?.id ?? null,
          montoPagado: cobrado, tipo: 'liquidacion', fechaPago: new Date().toISOString(),
          metodoPago: liqMetodo?.metodoPago ?? 'efectivo', metodoPagoId: liqMetodo?.metodoPagoId ?? null,
        }, data)
      }
    } catch {
      setLiqError('Error de red')
    } finally {
      setLiqEnviando(false)
    }
  }

  // Intent param desde rutas: abrir modal de pago al entrar
  useEffect(() => {
    if (!prestamo || modalPago) return
    if (typeof window === 'undefined') return

    const params = new URLSearchParams(window.location.search)
    if (params.get('openPago') !== '1') return
    if (prestamo.estado !== 'activo' || prestamo.pagoHoy) return

    setModalPago(true)
    params.delete('openPago')
    const search = params.toString()
    window.history.replaceState({}, '', `${window.location.pathname}${search ? `?${search}` : ''}`)
  }, [prestamo, modalPago])

  // Recien creado (?nuevo=1): abrir el modal de WhatsApp con "Credito aprobado".
  // OJO: usar prestamo?.cliente, NO el `cliente` desestructurado — ese se
  // declara ~65 lineas mas abajo (const { cliente, ... } = ...), asi que
  // referenciarlo aca lo accede en su zona muerta temporal y tira
  // "Cannot access 'cliente' before initialization", tumbando toda la pagina.
  useEffect(() => {
    if (!prestamo) return
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    if (params.get('nuevo') !== '1') return
    if (!prestamo?.cliente?.telefono) { // sin telefono no hay a quien mandarle
      params.delete('nuevo')
      const s = params.toString()
      window.history.replaceState({}, '', `${window.location.pathname}${s ? `?${s}` : ''}`)
      return
    }
    // Un préstamo que aún espera aprobación no está «aprobado» (#22).
    if (prestamo?.estado !== 'pendiente_aprobacion') {
      setWaSugerida('credito_aprobado')
      setModalWA(true)
    }
    params.delete('nuevo')
    const search = params.toString()
    window.history.replaceState({}, '', `${window.location.pathname}${search ? `?${search}` : ''}`)
  }, [prestamo])

  // Cargar stats del cliente para mostrar comparativo "vs prestamos anteriores"
  useEffect(() => {
    const clienteId = prestamo?.cliente?.id
    if (!clienteId) return
    let cancel = false
    fetch(`/api/clientes/${clienteId}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (cancel || !data?.prestamos) return
        const todos = data.prestamos
        const completados = todos.filter(p => p.estado === 'completado').length
        // Numero de este prestamo: ordenamos por fecha createdAt asc, este indice + 1
        const ordenados = [...todos].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
        const idx = ordenados.findIndex(p => p.id === prestamo.id)
        setStatsCliente({
          totalPrestamos: todos.length,
          completados,
          numeroEsteDe: idx >= 0 ? idx + 1 : 1,
        })
      })
      .catch(() => {})
    return () => { cancel = true }
  }, [prestamo?.cliente?.id, prestamo?.id])

  /* ⚠ LA RESPUESTA DEL COBRO NO ES LA FICHA. Trae menos campos que el GET: sin
     `minimoRenovacion`, `moratorio`, `diasExcluidos` ni varios del cliente. Se
     ponía tal cual y, hasta recargar, Renovar en un préstamo con tabla caía a la
     deuda entera en vez del capital: la pantalla decía entregar $350.000 y la
     caja registraba $500.000 (DETALLES-PRESTAMOS, Nuevas de la ficha). Ahora se
     mezcla para que no parpadee y se vuelve a pedir la ficha entera. */
  const mezclarRespuestaDelCobro = (r) => setPrestamo((prev) => ({
    ...prev, ...r, cliente: { ...(prev?.cliente ?? {}), ...(r?.cliente ?? {}) },
  }))
  const handlePagoExito = (prestamoActualizado, pagoRegistrado) => {
    mezclarRespuestaDelCobro(prestamoActualizado)
    fetchPrestamo({ soft: true })
    setUltimoPago(pagoRegistrado ?? null)
    setExito(true)
    if (prestamoActualizado.estado === 'completado') setCompletado(true)
    setTimeout(() => setExito(false), 3000)
  }

  // ─── Loading ────────────────────────────────────────────────────
  // ── La cabecera de detalle de T41-01 ──
  //
  // «Steven Olmos» y debajo «$20.000 diarios · 36 dias de atraso». La cabecera
  // decia solo «‹ Prestamos»: el nombre vivia en una tarjeta DENTRO del
  // contenido, asi que al bajar por la ficha se perdia de quien es el prestamo. En
  // una pantalla que se abre para discutir con alguien, el nombre va fijo arriba.
  //
  // VA AQUI, ANTES DE LOS RETURNS TEMPRANOS. `useCabecera` es un hook: puesto
  // despues del `if (loading) return`, el orden de hooks cambia entre renders y
  // React rompe la pantalla entera — salio con el triangulo rojo de error.
  // Por eso lee del ESTADO (`prestamo?.…`) y no de los valores derivados, que se
  // calculan mas abajo.
  // Las cuentas de la organizacion. VA AQUI POR LO MISMO QUE `useCabecera`: es
  // un hook, y detras del `if (loading) return` el orden cambia entre renders.
  // Se pidio despues de montar y ya me tiro la pantalla una vez.
  //
  // ⚠ TAMBIEN AL RENOVAR, no solo en la hoja de intereses.
  // Solo se pedian con `modalIntereses`, asi que al abrir la renovacion la
  // lista llegaba VACIA y el selector de «¿por donde le entregas?» no se
  // pintaba: el arreglo del API estaba desplegado y en pantalla no habia nada
  // que elegir. Reportado por el dueño: «aun las renovaciones no dejan escoger
  // de que medio salen».
  useEffect(() => {
    if ((!modalIntereses && !modalRenovar && !modalLiquidacion) || metodosPagoOrg.length) return
    fetch('/api/metodos-pago').then((r) => (r.ok ? r.json() : [])).then(setMetodosPagoOrg).catch(() => {})
  }, [modalIntereses, modalRenovar, modalLiquidacion, metodosPagoOrg.length])

  useCabecera({
    titulo: prestamo?.cliente?.nombre,
    subtitulo: prestamo ? (
      // En `unico` NO hay cuota ni frecuencia que contar, asi que el subtitulo se
      // quedaba VACIO: la cabecera solo decia el nombre. T41-02 pone «un solo
      // pago · faltan 9 dias», que es lo que distingue esta ficha de las otras de
      // un vistazo — y los dias que faltan son la unica cuenta que corre aca.
      // Solo si la cuota es el total (#23): «Cuota única» casi siempre va en cuotas.
      sePagaDeUnaVez(prestamo)
        ? ['un solo pago', (() => {
            if (!prestamo.fechaFin) return null
            const d = Math.ceil((new Date(prestamo.fechaFin) - Date.now()) / 86400000)
            if (d > 0) return `faltan ${d} día${d === 1 ? '' : 's'}`
            if (d === 0) return 'vence hoy'
            return `venció hace ${Math.abs(d)} día${Math.abs(d) === 1 ? '' : 's'}`
          })()].filter(Boolean).join(' · ')
        : [
            prestamo.cuotaDiaria > 0
              ? `${formatMoney(Math.round(prestamo.cuotaDiaria))} ${({ diario: 'diarios', semanal: 'semanales', quincenal: 'quincenales', mensual: 'mensuales' }[prestamo.frecuencia] ?? '')}`.trim()
              : null,
            prestamo.diasMora > 0 ? `${prestamo.diasMora} día${prestamo.diasMora === 1 ? '' : 's'} de atraso` : 'al día',
            /* Que se sepa de un vistazo, sin abrir nada: es la diferencia entre
               un préstamo que termina y uno que no. */
            prestamo.sinPlazo && prestamo.modoInteres === 'solo_interes' ? 'abierto' : null,
          ].filter(Boolean).join(' · ') || null
    ) : null,
  })

  /* Con la franja negra propia (lib/franja.js), el armazón ya no pinta la
     cabecera vieja en el teléfono: la de detalle sale también mientras carga y si
     falla, o no habría por dónde volver. */
  if (loading) {
    return <><CabeceraDetalle titulo="Préstamo" profe={<PastillaProfe />} /><SkeletonPrestamoDetalle /></>
  }

  if (error || !prestamo) {
    return (
      <>
      <CabeceraDetalle titulo="Préstamo" profe={<PastillaProfe />} />
      <div className="flex flex-col items-center justify-center py-16 text-center max-w-2xl mx-auto">
        <div className="mb-4"><MonedaCF pose="busca" size={100} /></div>
        <p className="text-sm font-medium text-[var(--cf-ink)]">No pudimos cargar el préstamo</p>
        <p className="text-xs text-[var(--cf-ink-3)] mt-1">Revisa tu conexión e intenta de nuevo</p>
        <div className="flex gap-3 mt-4">
          <Button size="sm" onClick={() => fetchPrestamo()}>Reintentar</Button>
          <Button size="sm" variant="ghost" onClick={() => router.back()}>Volver</Button>
        </div>
      </div>
      </>
    )
  }

  const {
    cliente, estado, montoPrestado, totalAPagar, cuotaDiaria, frecuencia,
    tasaInteres, diasPlazo, fechaInicio, fechaFin, nombreProducto,
    totalPagado, saldoPendiente, capitalRestante, minimoRenovacion, porcentajePagado, diasMora,
    cuotasPendientes = 0,
    cuotasEnMora = 0,
    montoEnMora = 0,
    montoParaPonerseAlDia = 0,
    cuotaQueToca = null,
    pagoHoy: yaPagoHoy, pagos: pagosCrudos = [], proximoCobro,
    seguro = false, montoSeguro,
    modoInteres, interesAdelantado = false, interesPorMes = false, renovadoDeId, esClavo = false,
    cuotasAmortizacion = [],
    creadoPor,
    moratorio = null,
    moraAMano = null,
    createdAt: entregadoEl,
  } = prestamo
  /* La API ya los manda así, pero sin señal la ficha sale de la copia del
     teléfono, que viene solo por fecha: el mismo día, el interés antes que el
     capital (lib/dinero/orden-de-pagos.js). Inversiones Jk, 5 nov 2026. */
  const pagos = pagosEnOrden(pagosCrudos, { reciente: true })

  const frecuenciaLabel = {
    diario: 'diario',
    semanal: 'semanal',
    quincenal: 'quincenal',
    mensual: 'mensual',
  }[frecuencia] || 'diario'

  const badge      = estadoBadge[estado] ?? estadoBadge.activo
  /* Lo que de verdad entró hoy por este préstamo. Sale de la MISMA función que
     decide si «pagó hoy», para que las dos no puedan discrepar. */
  /* ⚠ LAS DOS, DE LA MISMA LISTA. La cuenta la hacía aquí con `toDateString()`
     —la hora del teléfono— y la suma la hacía `cobradoHoy` con la de Colombia:
     dos «hoy» distintos en la misma pastilla. Ahora las dos salen de
     `pagosDelDia` y no se pueden contradecir. */
  const cobradoHoyPrestamo = cobradoHoy({ pagos })
  const pagosDeHoy = cuantosPagosHoy({ pagos })

  const estaActivo = estado === 'activo'
  /* UN SOLO UMBRAL (decisión del dueño, DETALLES-PRESTAMOS #21): de 1 a 7
     días, vencido; más de 7, en mora. La franja y el botón usaban más de 3 y la
     pastilla más de 7: el mismo préstamo decía las dos cosas. */
  const enMora     = diasMora > DIAS_MORA
  const atrasado   = diasMora > 0
  const textoAtraso = `${diasMora} día${diasMora === 1 ? '' : 's'} ${enMora ? 'en mora' : (diasMora === 1 ? 'vencido' : 'vencidos')}`
  const totalPagadoReal = Math.round(totalPagado || 0)
  const montoPrestadoRedondeado = Math.round(montoPrestado || 0)
  const saldoFinancieroPendiente = Math.max(0, montoPrestadoRedondeado - totalPagadoReal)
  const hayCobrosRegistrados = totalPagadoReal > 0
  /* ⚠ SI EL PRÉSTAMO SE ENTREGÓ OTRO DÍA, QUITARLO NO DEVUELVE LA PLATA.
     Los días cerrados ya se contaron y se entregaron; el reverso solo deshace lo
     del día abierto. Las dos cajas de abajo prometían lo contrario —«vuelven a
     caja X», «la caja queda como si nunca hubiera existido»— y era exactamente
     la promesa que infló la ruta 8 de PRESTA MIL en $186.000.
     Ver lib/dinero/reverso-del-dia.js. */
  const salioOtroDia = !!entregadoEl && !esDelDiaAbierto(entregadoEl, country)
  const hayMontoMora = estaActivo && !completado && montoEnMora > 0
  const hayMontoAlDia = estaActivo && !completado && montoParaPonerseAlDia > 0
  // Lo que falta de una cuota a medio pagar (ver `calcularCuotaQueToca`): 0 si no hay ninguna a medias.
  // Si la que la recorta es el SALDO (el final del préstamo), no hay cuota a medias: es lo último que queda.
  // ⚠ Primero lo que dicen los pagos de HOY contra la cuota que tocaba (la
  // misma cuenta que la lista: «Con extra» no puede salir aquí como «parcial»).
  // La deducción por `cuotaQueToca` queda solo para pagos sin `cuotaEsperada`.
  const faltaHoy = faltaDeLaCuotaDeHoy(pagosDelDia({ pagos }))
  const restaDeLaCuota = faltaHoy !== null
    ? Math.min(faltaHoy, Math.round(saldoPendiente ?? 0))
    : cuotaQueToca > 0 && cuotaDiaria > 0 && Math.round(cuotaQueToca) < Math.round(cuotaDiaria)
      && Math.round(saldoPendiente ?? 0) > Math.round(cuotaQueToca)
      ? Math.round(cuotaQueToca) : 0
  const mostrarAtajosCobro = estaActivo && !completado && saldoPendiente > 0
  /* ── YA COBRÓ HOY, PERO TODAVÍA DEBE (Créditos pete, 15 nov 2026) ──
     «Fidel me acaba de cancelar la totalidad del crédito pero me sale que debe
     20 mil, todavía quiero efectuarle el cobro de los 20 y no me deja». Cobró
     la cuota del día ($170.000) y quedaban $20.000 vencidos: el botón de pagar
     se cambiaba por el letrero verde «Cobrado hoy» y no había por dónde cobrar
     (solo el chip «Abonos», que no se ve como la salida). Si queda algo VENCIDO,
     o lo que falta es menos de una cuota —lo último del préstamo—, el letrero
     ofrece cobrarlo. Con cuotas futuras y nada vencido sigue siendo solo verde:
     adelantar va por «Abonos». */
  const saldoRedondo = Math.round(saldoPendiente ?? 0)
  const cobrarTrasHoy = estaActivo && yaPagoHoy && !completado && !(restaDeLaCuota > 0) && saldoRedondo > 0
    ? (hayMontoMora ? Math.min(Math.round(montoEnMora), saldoRedondo)
      : saldoRedondo <= Math.round(cuotaDiaria || 0) ? saldoRedondo : 0)
    : 0

  // ── Lo que pide la ficha de T41-01 ──
  //
  // «LE FALTAN 24 cuotas». Se deriva del saldo y la cuota, que es exacto en los
  // modos SIN tabla —la cuota no cambia— y es el 93,7% de la cartera. En los que
  // tienen tabla se cuentan las filas pendientes, que es el numero de verdad.
  /* Un préstamo abierto: sin plazo ni fecha de vencimiento.
     ⚠ VA AQUÍ ARRIBA, ANTES DEL PRIMERO QUE LO USA. Lo puse más abajo y
     `cuotasFaltantesTexto` lo leía antes de existir: «Cannot access 'esAbierto'
     before initialization» y la ficha entera en blanco. Es el mismo fallo que
     este archivo ya avisa dos veces por insertar bloques a ojo. */
  const esAbierto = !!prestamo?.sinPlazo && modoInteres === 'solo_interes'

  const cuotasFaltantesTexto = (() => {
    /* ⚠ UN ABIERTO NO TIENE CUOTAS QUE FALTEN. Esta cuenta divide el saldo
       entre la cuota, y en un abierto ese saldo es el CAPITAL: decía «le faltan
       5 cuotas» de un préstamo que no termina hasta que el cliente abone.
       Lo que sí falta —y es lo que el cobrador va a pedir— es el interés. */
    if (esAbierto) {
      /* Lo que falta es el interés POR COBRAR, no el que está en mora: el día
         que cierra el período ya hay que cobrarlo y todavía no hay atraso. Con
         `montoEnMora` decía «nada» teniendo $69.000 que pedir. */
      /* ⚠ SE LLAMA A LA FUNCIÓN, NO SE USA `interesMonto`: esa constante se
         declara 300 líneas más abajo y leerla aquí es el mismo «Cannot access
         before initialization» que ya me dejó la ficha en blanco hace un rato. */
      /* ⚠ SOLO LO QUE YA VENCIÓ (5 nov 2026). `interesCobrableAhora` suma además
         el mes que está corriendo —se puede cobrar por adelantado— y la ficha
         decía «le faltan $210.000 de interés» a quien debía $120.000 (Yaneris
         Díaz, Inversiones Jk). Lo que falta es saldo − capital. */
      const debe = capitalRestante != null
        ? Math.max(0, Math.round((saldoPendiente ?? 0) - capitalRestante))
        : Math.round(interesCobrableAhora(prestamo) || 0)
      return debe > 0 ? `${formatMoney(debe)} de interés` : 'nada'
    }
    if (cuotasAmortizacion.length > 0) {
      const pend = cuotasAmortizacion.filter((c) => (c.pagado || 0) < c.cuotaTotal).length
      return `${pend} cuota${pend === 1 ? '' : 's'}`
    }
    if (!(cuotaDiaria > 0) || !(saldoPendiente > 0)) return '—'
    const n = Math.ceil(saldoPendiente / cuotaDiaria)
    return `${n} cuota${n === 1 ? '' : 's'}`
  })()

  // «30 cuotas diarias». El numero de cuotas del PLAZO PACTADO, no las que
  // quedan: es la segunda linea de «como se pacto», y ahi se cuenta el trato
  // completo. Los numeros feos se dejan feos: «39 semanas» no se redondea a 40,
  // porque el dueño va a cobrar 39 veces y un plazo redondeado es un plazo
  // mentiroso.
  const plazoPactadoTexto = (() => {
    /* ⚠ UN ABIERTO NO TIENE PLAZO PACTADO. Con `diasPlazo` = el primer corte,
       este renglón decía «1 cuota mensual», que es exactamente lo contrario de
       lo que es: un préstamo que dura hasta que el cliente abone el capital. */
    if (esAbierto) return 'sin plazo · hasta que abone el capital'
    const porPeriodo = { diario: 1, semanal: 7, quincenal: 15, mensual: 30 }[frecuencia] ?? 1
    const n = cuotasAmortizacion.length > 0
      ? cuotasAmortizacion.length
      : (diasPlazo > 0 ? Math.round(diasPlazo / porPeriodo) : 0)
    if (!n) return null
    /* ⚠ EN SINGULAR CUANDO ES UNA. Salía «1 cuotas mensuales» en la pantalla,
       que es el mismo descuido que ya se corrigió en «pagó completos sus 1
       préstamo»: el plural entero, no solo la «s». */
    const uno = n === 1
    const adj = uno
      ? ({ diario: 'diaria', semanal: 'semanal', quincenal: 'quincenal', mensual: 'mensual' }[frecuencia] ?? '')
      : ({ diario: 'diarias', semanal: 'semanales', quincenal: 'quincenales', mensual: 'mensuales' }[frecuencia] ?? '')
    return `${n} cuota${uno ? '' : 's'} ${adj}`.trim()
  })()

  // Los ultimos pagos, con el SALDO QUE LE QUEDO despues de cada uno. Esa es la
  // palabra que usa el prestamista cuando el cliente reclama, y para eso se abre
  // la ficha. Se calcula hacia atras desde el saldo actual: sumando el pago se
  // recupera el saldo que habia justo despues del anterior.
  // ── Lo propio de cada variante (T41-02, T42-01, T42-02) ──
  //
  // `unico` (18,6%): no tiene cuotas, asi que el bloque oscuro cuenta DIAS en vez
  // de plata pagada. Y hace falta «empezo el», porque sin cuotas que marquen el
  // tiempo no hay forma de saber si el trato es de la semana pasada o de hace
  // tres meses — y eso cambia cuanto se puede insistir.
  // Solo si de verdad es UN pago: la mayoría de «Cuota única» va en cuotas (#23).
  const esUnicoModo = sePagaDeUnaVez(prestamo)
  // ⚠ EN UTC: `fechaFin` es una fecha de CALENDARIO, no un instante (se calcula
  // con `setUTCDate`/`Date.UTC`). Sin fijarlo aquí, un `2026-03-02T00:00:00Z`
  // se leía desde Bogotá —UTC−5— como el 1 de marzo a las 19:00, y la ficha
  // decía un día menos. Es el mismo fallo del comprobante que reportó un
  // prestamista. Ver `formatFechaCalendario` en lib/i18n.
  /* ⚠ UN PRÉSTAMO ABIERTO NO VENCE, Y DECIR UNA FECHA AQUÍ ES MENTIR.
     Su `fechaFin` es el PRIMER corte de interés —las dos columnas son NOT NULL
     y las leen 79 archivos, así que se guardan igual— pero en pantalla eso se
     lee como «vence tal día», y no vence: el capital se queda hasta que el
     cliente lo abone. Medido en el espejo: la ficha decía `2026-08-18` de un
     préstamo sin final. */
  const fechaVencTexto = esAbierto
    ? 'Abierto · sin fecha de vencimiento'
    : fechaFin
      ? new Date(fechaFin).toLocaleDateString('es-CO', {
        weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
      })
      : null
  const diasParaVencerTexto = (() => {
    /* Lo que sí corre es el próximo interés, que es lo que el cobrador va a
       pedir. «Faltan N días» sobre una fecha que no vence no dice nada. */
    if (esAbierto) {
      if (!proximoCobro) return null
      const d = Math.ceil((new Date(proximoCobro) - Date.now()) / 86400000)
      if (d > 0) return `próximo interés en ${d} día${d === 1 ? '' : 's'}`
      if (d === 0) return 'el interés se cobra hoy'
      return `interés atrasado ${Math.abs(d)} día${Math.abs(d) === 1 ? '' : 's'}`
    }
    if (!fechaFin) return null
    const dias = Math.ceil((new Date(fechaFin) - Date.now()) / 86400000)
    if (dias > 0) return `en ${dias} día${dias === 1 ? '' : 's'}`
    if (dias === 0) return 'vence hoy'
    return `venció hace ${Math.abs(dias)} día${Math.abs(dias) === 1 ? '' : 's'}`
  })()
  const empezoElTexto = fechaInicio ? (() => {
    const d = new Date(fechaInicio)
    const dias = Math.floor((Date.now() - d) / 86400000)
    const fecha = d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })
    return dias > 0 ? `${fecha} · hace ${dias} día${dias === 1 ? '' : 's'}` : fecha
  })() : null

  // `manual` (10,6%): la cuota la puso el dueño a mano y el plazo salio de esa
  // decision. Se dice CON la cifra, porque el verbo ya reconoce que la eligio el.
  const cuotaQuePusisteTexto = modoInteres === 'manual' && cuotaDiaria > 0
    ? formatMoney(Math.round(cuotaDiaria))
    : null

  // `proporcional` (9,8%): el UNICO modo sin tabla donde el porcentaje si se
  // muestra, y con su explicacion al lado. En `fijo` y `unico` el dueño pacto un
  // total redondo y traducirlo a tasa le diria algo que nunca penso; aca el total
  // NO es redondo —salio de una regla de tres— y sin ver el 20% sobre los dias
  // esa cifra parece arbitraria.
  const tasaProporcional = modoInteres === 'proporcional' && tasaInteres > 0
    ? { tasa: `${formatearTasa(tasaInteres)}%`, explicacion: `al mes, repartido sobre ${diasPlazo} días — de ahí sale el total` }
    : null

  // El pie del historial DICE EL ATRASO EN PALABRAS. Lo pide T42-02: «le vence
  // una cuota hace 3 dias» en vez de dejar el numero solo. Y solo cuando el
  // atraso es CORTO sobre su propio ciclo: si ya es mora grave, el rojo de arriba
  // lo dice de sobra y esta frase suavizaria.
  /* ⚠ YA NO SE PINTA (18 nov 2026): la ficha decía el atraso cinco veces y el
     dueño pidió dejar la cabecera y la franja de arriba, que trae días, cuotas y
     plata. Se deja la variable (y su prop) por si vuelve con otra cosa que decir. */
  const notaDelHistorial = null

  // La tabla, recortada a las 4 primeras como en la lamina: mas abajo no cabe sin
  // que la ficha se vuelva un scroll infinito, y el aviso «Ves 4 de las 6» lleva a
  // la pantalla completa. El recorte va DECLARADO —`totalCuotas` sigue siendo el
  // total— para que la suma de lo visible mas lo declarado cuadre con el total de
  // arriba; si no, un «total $1.699.999» sobre cuatro filas que suman $1.266.668
  // deja al dueño creyendo que ya vio la tabla entera.
  const tablaParaFicha = (() => {
    if (!tieneTablaAmortizacion(prestamo)) return null
    const t = adaptarTabla(prestamo)
    const visibles = t.cuotas.slice(0, 4)
    const ocultas = t.cuotas.length - visibles.length
    return {
      ...t,
      cuotas: visibles,
      montoOculto: ocultas > 0
        ? formatMoney(Math.round(cuotasAmortizacion.slice(4).reduce((a, c) => a + (c.cuotaTotal || 0), 0)))
        : null,
    }
  })()

  const pagosParaFicha = (() => {
    /* «Quedó en» deshace cada movimiento como lo hizo el servidor: recargos,
       descuentos, abonos a capital e interés que sube la deuda mueven el TOTAL
       y salía mal (DETALLES-PRESTAMOS #24). Donde no se puede rehacer, sin cifra. */
    const conSaldo = saldoTrasCadaPago(prestamo, saldoPendiente, { limite: 3, offsetHoras: getUtcOffset(country) })
    const filas = []
    /* Parcial o con extra lo dice la cuota que tocaba, no `tipo` (soporte del
       12 oct 2026): aquí un «completo» no llevaba marca, y $200.000 de una
       cuota de $450.000 salía igual que una cuota pagada. */
    const marcaDelPago = (p) => marcaDelPagoComun(p, formatMoney)
    for (const { pago: p, saldoDespues: saldo } of conSaldo) {
      const monto = Math.round(p.montoPagado || 0)
      filas.push({
        fecha: new Date(p.fechaPago).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' }),
        detalle: [
          p.metodoPago === 'transferencia' ? 'transferencia' : 'efectivo',
          marcaDelPago(p),
          saldo != null ? `quedó en ${formatMoney(saldo)}` : null,
        ].filter(Boolean).join(' · '),
        // Suelto ademas del texto: en 1440 tiene columna propia.
        saldo: saldo != null ? formatMoney(saldo) : '—',
        // Y sin el saldo dentro, para no decirlo dos veces cuando hay columna.
        // ── EL MEDIO DE VERDAD, NO «transferencia» a secas ──
        // Se degradaba a mano a «efectivo»/«transferencia» cuando el nombre de
        // la cuenta —Nequi, Daviplata— viene en el propio pago. La lámina
        // T11-03 pone «Nequi» en su columna, y para el que revisa un cobro no
        // es lo mismo: dice POR DÓNDE entró la plata.
        comoPago: [
          p.metodoPago === 'transferencia' ? (p.plataforma || 'transferencia') : 'efectivo',
          marcaDelPago(p),
        ].filter(Boolean).join(' · '),
        // ── QUIÉN LO COBRÓ (T11-03) ──
        // El comentario de `FichaPrestamo` decía que este dato «no llega hasta
        // aquí» y era FALSO: la API lo devuelve en cada pago
        // (`app/api/prestamos/[id]/route.js:41`). Con varios cobradores, saber
        // quién recibió un pago es la mitad de una auditoría.
        cobrador: p.cobrador?.nombre ?? null,
        monto: formatMoney(monto),
      })
    }
    return filas
  })()

  // Sparkline 14 dias: monto cobrado por dia (excluye recargos/descuentos)
  const sparkline14d = (() => {
    const buckets = Array(14).fill(0)
    const hoyCO = new Date(Date.now() - 5 * 60 * 60 * 1000)
    const inicioHoyMs = Date.UTC(hoyCO.getUTCFullYear(), hoyCO.getUTCMonth(), hoyCO.getUTCDate())
    for (const pg of pagos) {
      if (!pg.fechaPago) continue
      if (['recargo', 'descuento'].includes(pg.tipo)) continue
      const pagoCO = new Date(new Date(pg.fechaPago).getTime() - 5 * 60 * 60 * 1000)
      const diaCO = Date.UTC(pagoCO.getUTCFullYear(), pagoCO.getUTCMonth(), pagoCO.getUTCDate())
      const diasAtras = Math.floor((inicioHoyMs - diaCO) / (24 * 60 * 60 * 1000))
      if (diasAtras >= 0 && diasAtras < 14) {
        buckets[13 - diasAtras] += pg.montoPagado
      }
    }
    return buckets
  })()

  // Cuotas pagadas
  const cuotasPagadas = cuotasAmortizacion.length > 0
    ? cuotasAmortizacion.length - cuotasPendientes
    : (cuotaDiaria > 0 ? Math.floor(totalPagadoReal / cuotaDiaria) : 0)

  // Campos recibo: prioridad cliente > org
  const camposReciboActuales = camposReciboCliente ?? (Array.isArray(cliente?.camposRecibo) ? cliente.camposRecibo : null)
  const camposRecibo = camposReciboActuales ?? (Array.isArray(camposReciboOrg) && camposReciboOrg.length > 0 ? camposReciboOrg : getDefaultCampos())

  const guardarCamposReciboCliente = async (campos) => {
    if (!cliente?.id) return
    setGuardandoCamposRecibo(true)
    try {
      const res = await fetch(`/api/clientes/${cliente.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ camposRecibo: campos }),
      })
      if (res.ok) {
        setCamposReciboCliente(campos)
      }
    } catch {}
    setGuardandoCamposRecibo(false)
  }

  // Stats contextuales
  // Iconos SVG para narrativa (sin emojis)
  const ICON_TROFEO = <svg className="w-full h-full" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M16.5 18.75h-9m9 0a3 3 0 013 3h-15a3 3 0 013-3m9 0v-3.375c0-.621-.503-1.125-1.125-1.125h-.871M7.5 18.75v-3.375c0-.621.504-1.125 1.125-1.125h.872m5.007 0H9.497m5.007 0a7.454 7.454 0 01-.982-3.172M9.497 14.25a7.454 7.454 0 00.981-3.172M5.25 4.236c-.982.143-1.954.317-2.916.52A6.003 6.003 0 007.73 9.728M5.25 4.236V4.5c0 2.108.966 3.99 2.48 5.228M5.25 4.236V2.721C7.456 2.41 9.71 2.25 12 2.25c2.291 0 4.545.16 6.75.47v1.516M7.73 9.728a6.726 6.726 0 002.748 1.35m8.272-6.842V4.5c0 2.108-.966 3.99-2.48 5.228m2.48-5.492a46.32 46.32 0 012.916.52 6.003 6.003 0 01-5.395 4.972m0 0a6.726 6.726 0 01-2.749 1.35m0 0a6.772 6.772 0 01-3.044 0" /></svg>
  const ICON_CHECK = <svg className="w-full h-full" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
  const ICON_SPARKLE = <svg className="w-full h-full" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" /></svg>
  const ICON_ALERT = <svg className="w-full h-full" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" /></svg>
  const ICON_TREND = <svg className="w-full h-full" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.281m5.94 2.28l-2.28 5.941" /></svg>

  // Narrativa para el HeroCard (con icono SVG en vez de emoji)
  const narrativaSaldo = (() => {
    if (estado === 'completado') return { icon: ICON_TROFEO, text: '¡Préstamo completado!' }
    if (estado === 'cancelado') return 'Préstamo cancelado'
    if (porcentajePagado >= 90) return { icon: ICON_SPARKLE, text: '¡Casi listo! Falta poco' }
    if (enMora) return { icon: ICON_ALERT, text: `${textoAtraso} — atención urgente` }
    if (atrasado) return { icon: ICON_ALERT, text: textoAtraso }
    if (yaPagoHoy) return { icon: ICON_CHECK, text: 'Pagó hoy' }
    if (porcentajePagado >= 50) return { icon: ICON_TREND, text: 'Va por buen camino' }
    return null
  })()
  // El modal de gestión se muestra si puede gestionar préstamos O aplicar descuentos
  // (un cobrador con solo permiso de descuentos también debe poder abrirlo).


  /* El día del PAÍS del negocio, como lo mide el servidor. Comparaba la fecha
     UTC de creación con la de Colombia: un préstamo creado después de las 7 p. m.
     no se podía editar esa noche, y al día siguiente el botón salía y el servidor
     lo rechazaba. (DETALLES-PRESTAMOS #20.) */
  const esDeHoy = esDelDiaAbierto(prestamo?.createdAt, country)
  const puedeEditar = esOwner || esDeHoy

  // ── LO QUE VE CADA FILA DE «GESTIONAR EL PRÉSTAMO» ──
  //
  // Cada acción trae su VALOR ACTUAL. Es la diferencia con el menú anterior:
  // antes había que abrir «Día de cobro» para enterarse de cuál era.
  //
  // Las condiciones son las mismas de antes, una por una: sin permiso la fila
  // no se pinta, en vez de pintarse y fallar al pulsarla.
  // ── LOS DOS TEXTOS DEL CIERRE ──
  //
  // Manda `proporcional`: es la modalidad que perdona mas interes, la que el
  // cliente esperaria si pregunta «cuanto por cerrarlo hoy». La del mes
  // completo se elige dentro de la hoja, si se quiere.
  // `porDefecto` solo lo trae el abierto: la del mes completo si el préstamo
  // lo eligió, la prorrateada si no. Los demás modos, igual que siempre.
  const cierre = cierreHoy?.porDefecto ?? cierreHoy?.proporcional ?? cierreHoy?.mesCompleto ?? null
  // SOLO SE ENSEÑA SI HAY ALGO QUE AHORRAR. En un prestamo pasado de plazo ya
  // corrio todo el interes, asi que cerrarlo hoy cuesta exactamente lo que
  // debe: la linea repetiria la cifra de arriba sin decir nada, y dos veces el
  // mismo numero en un bloque de plata se lee como un error.
  // EL INTERES QUE SE LE PUEDE RECIBIR HOY. Estaba calculado dentro del
  // `onClick` del boton que abria el modal, asi que solo existia en el instante
  // de pulsarlo. La hoja necesita el mismo numero para enseñarlo y para mandarlo.
  //
  // ⚠ Y AHORA SALE DE `interesCobrableAhora`, no de la regla escrita aqui. Esta
  // contaba solo lo VENCIDO —igual que la hoja de pago, el atajo de cobro y el
  // servidor, cada uno con su copia—, asi que a quien le pagaban el interes por
  // adelantado le salia $0 en las cuatro. Reportado por Crediya el 14 de agosto.
  const interesMonto = Math.round(interesCobrableAhora(prestamo))

  const pagarIntereses = async () => {
    if (!(interesMonto > 0)) return
    setPagandoInteres(true)
    setInteresError('')
    let coords = null
    try {
      const enFajo = entraAlFajo(interesMetodo?.metodoPago ?? 'efectivo', interesMetodo?.metodoPagoId,
        new Set(metodosPagoOrg.filter((x) => x.esDelCobrador).map((x) => x.id)))
      const res = await conPantalla(enFajo ? 'cobro' : 'cobroEnCuenta', async () => {
        coords = await obtenerCoordsRapido().catch(() => null)
        return fetch(`/api/prestamos/${id}/pagos`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            montoPagado: interesMonto,
            tipo: 'intereses',
            metodoPago: interesMetodo?.metodoPago ?? 'efectivo',
            ...(interesMetodo?.metodoPagoId ? { metodoPagoId: interesMetodo.metodoPagoId } : {}),
            ...(coords ?? {}),
          }),
        })
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setInteresError(d.error || 'No se pudo registrar el pago')
        return
      }
      const data = await res.json()
      const pagoId = data.saldoAntesDelPagoId ?? data.pagos?.[0]?.id ?? null
      if (!coords) {
        completarUbicacionDelPago(pagoId)
          .then((ok) => { if (ok) setReciboDe((r) => (r ? { ...r, pago: { ...r.pago, conUbicacion: true } } : r)) })
      }
      mezclarRespuestaDelCobro(data)
      fetchPrestamo({ soft: true })
      setModalIntereses(false)
      // ANTES SOLO SE CERRABA LA HOJA. Ahora acaba donde acaba cualquier cobro:
      // en el comprobante, con su WhatsApp y su «Llevas hoy».
      abrirReciboDe({
        id: pagoId, montoPagado: interesMonto, tipo: 'intereses', fechaPago: new Date().toISOString(), conUbicacion: Boolean(coords),
        metodoPago: interesMetodo?.metodoPago ?? 'efectivo',
        metodoPagoId: interesMetodo?.metodoPagoId ?? null,
        plataforma: interesMetodo?.plataforma ?? '',
      }, data)
    } catch {
      setInteresError('No se pudo registrar el pago')
    } finally {
      setPagandoInteres(false)
    }
  }

  /* ⚠ EN EL ABIERTO «MES COMPLETO» LA LÍNEA TAMBIÉN SALE, AUNQUE NO SE AHORRE
     NADA (10 nov 2026). Ahí cerrar hoy cuesta MÁS que lo que dice «debe»: el
     mes que corre se cobra entero y todavía no está en el saldo. Sin la línea,
     la ficha decía «debe $2.000.000» y el cliente tenía que pagar $2.200.000. */
  const cierreConMesCompleto = !!cierreHoy?.abierto && cierreHoy?.porDefecto?.modalidad === 'mesCompleto'
    && Math.round(cierre?.restanteHoy ?? 0) > Math.round(cierreHoy?.saldoActual ?? 0)
  const hayCierre = cierre && (cierre.interesPerdonado > 0 || cierreConMesCompleto)
  const cierreTexto = hayCierre ? formatMoney(Math.round(cierre.restanteHoy ?? 0)) : null
  const cierrePerdonaTexto = hayCierre
    ? (cierre.interesPerdonado > 0
        ? `se ahorra ${formatMoney(Math.round(cierre.interesPerdonado))} de interés`
        : 'con el mes completo')
    : null

  // ⚠ VA AQUI Y NO ARRIBA: `atajosAjuste` lee `cuotaDiaria`, que se define en
  // el bloque de derivados de mas arriba. Puesto antes reventaba con «Cannot
  // access 'cuotaDiaria' before initialization» — el mismo fallo que ya ha
  // aparecido tres veces en este rediseño por insertar bloques a ojo.
  const ajusteNum = Math.max(0, Math.round(Number(String(ajusteMonto).replace(/\./g, '').replace(',', '.')) || 0))

  // Los atajos del ajuste: fracciones de la cuota, que es la unidad en que se
  // piensa un recargo por mora. Sin esto habria que teclear siempre.
  const atajosAjuste = (() => {
    const c = Math.round(Number(cuotaDiaria) || 0)
    if (!(c > 0)) return []
    return [
      { id: 'media', etiqueta: formatMoney(Math.round(c / 2 / 100) * 100), monto: Math.round(c / 2 / 100) * 100 },
      { id: 'una', etiqueta: formatMoney(c), monto: c },
      { id: 'dos', etiqueta: formatMoney(c * 2), monto: c * 2 },
    ]
  })()

  const atajosPct = [5, 10, 15, 20].map((v) => ({ id: `p${v}`, etiqueta: `${v} %`, valor: v }))
  const recargoPctNum = Math.max(0, Number(String(recargoPct).replace(',', '.')) || 0)
  const recargoPorPct = montoDesdePorcentaje(saldoPendiente, recargoPctNum)
  const fijarRecargoPct = (v) => {
    setRecargoPct(String(v))
    const n = Math.max(0, Number(String(v).replace(',', '.')) || 0)
    fijarAjuste(String(montoDesdePorcentaje(saldoPendiente, n)))
  }
  const recargoEquivale = recargoModo === 'porcentaje' && recargoPctNum > 0 && recargoPorPct > 0
    ? `${String(recargoPct).replace('.', ',')} % de ${formatMoney(Math.round(saldoPendiente))} = ${formatMoney(recargoPorPct)}`
    : null

  /**
   * Manda el ajuste. MISMO CONTRATO que el formulario anterior: POST /pagos con
   * `tipo` y `nota`. Lo unico que cambia es la pantalla desde la que se manda.
   *
   * La nota es OBLIGATORIA en los dos casos, igual que antes: un recargo sin
   * motivo es una subida de deuda que nadie sabe explicar tres meses despues,
   * y un descuento sin motivo es plata que se fue sin rastro.
   */
  const aplicarAjuste = async (tipo) => {
    if (!(ajusteNum > 0) || !ajusteNota.trim() || ajustando) return
    setAjustando(true)
    setAjusteError('')
    try {
      // Si salió de un porcentaje, la nota lo dice: tres meses después nadie
      // recuerda por qué el recargo fue de $220.500 y no una cifra redonda.
      const nota = tipo === 'recargo' && recargoModo === 'porcentaje' && recargoPctNum > 0
        ? `${ajusteNota.trim()} · ${String(recargoPct).replace('.', ',')} % sobre ${formatMoney(Math.round(saldoPendiente))}`
        : ajusteNota.trim()
      const res = await fetch(`/api/prestamos/${id}/pagos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ montoPagado: ajusteNum, tipo, nota }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setAjusteError(data?.error || 'No se pudo aplicar')
        return
      }
      // La respuesta trae el préstamo PLANO, no en `data.prestamo`: este `if`
      // nunca entraba y la ficha seguía con el saldo viejo; tampoco salía
      // «Préstamo completado» cuando el descuento lo saldaba (DETALLES-PRESTAMOS #14).
      if (data?.estado === 'completado') setCompletado(true)
      await fetchPrestamo({ soft: true })
      setModalRecargo(false)
      setModalDescuento(false)
      setAjusteMonto('')
      setAjusteNota('')
      setRecargoPct('')
    } catch {
      setAjusteError('Sin conexión. El ajuste no quedó aplicado.')
    } finally {
      setAjustando(false)
    }
  }


  const detalleGestion = [
    cliente?.nombre,
    frecuencia && tasaInteres != null ? `${frecuenciaLabel} ${formatearTasa(tasaInteres)}%` : null,
    cuotasAmortizacion.length > 0 ? `cuota ${cuotasPagadas} de ${cuotasAmortizacion.length}` : null,
  ].filter(Boolean).join(' · ')

  const gruposGestion = (() => {
    const g = []

    const cobra = []
    /* ⚠ ARRIBA DEL RECARGO, Y NO ES CAPRICHO. PRESTA MIL financiaba sus
       cartulinas con un recargo —«como no tengo dónde colocarlos, los coloco donde
       dice recargo»— y la mora seguía corriendo con la fecha vieja: 161 de sus
       préstamos estaban así el 21 sep 2026. Van a buscarlo al recargo, y ahí, una
       fila más arriba, tienen que encontrar lo que de verdad querían. */
    if (puedeGestionarPrestamos && estaActivo && !completado && minimoRenovacion > 0) {
      cobra.push({
        id: 'financiar', nombre: 'Financiar el saldo',
        valor: `debe ${formatMoney(Math.round(minimoRenovacion))}`,
        hacer: () => setModalFinanciar(true),
      })
    }
    if (puedeGestionarPrestamos) {
      cobra.push({ id: 'recargo', nombre: 'Recargo por mora', hacer: () => setModalRecargo(true) })
    }
    if (puedeAplicarDescuentos) {
      cobra.push({ id: 'descuento', nombre: 'Descuento', hacer: () => setModalDescuento(true) })
    }
    /* Ni en un abierto (no tiene plazo: reescribía su interés del período) ni con
       tabla (no rehace las cuotas). Extender es financiar sin interés y el modo
       nuevo es sin tabla. (DETALLES-PRESTAMOS #4 y Nuevas.) */
    if (puedeGestionarPrestamos && !esAbierto && !tieneTablaAmortizacion(prestamo)) {
      cobra.push({
        id: 'plazo', nombre: 'Modificar el plazo',
        valor: diasPlazo ? `${diasPlazo} días` : null,
        hacer: () => setModalPlazo(true),
      })
    }
    if (cobra.length) g.push({ titulo: 'Cambia lo que se cobra', acciones: cobra })

    const cuando = []
    if (puedeGestionarPrestamos) {
      // «Día de cobro» solo existe si NO es diario: en diario no hay día que elegir.
      if (frecuencia && frecuencia !== 'diario') {
        cuando.push({ id: 'dia', nombre: 'Día de cobro', valor: frecuenciaLabel, hacer: () => setModalDiaCobro(true) })
      }
      cuando.push({
        id: 'proximo', nombre: 'Próximo cobro',
        valor: proximoCobro ? fmtFecha(proximoCobro) : null,
        hacer: () => setModalProximoCobro(true),
      })
      cuando.push({
        id: 'sincobro', nombre: 'Días sin cobro', sinVolver: true,
        hacer: () => {
          try { setDscDias(prestamo?.diasSinCobro ? JSON.parse(prestamo.diasSinCobro) : []) } catch { setDscDias([]) }
          // ⚠ `setModalDscPrestamo`, que es el estado que de verdad abre la
          // hoja (línea 164). Aquí decía `setModalDiasSinCobro`, que NO EXISTE:
          // pulsar «Días sin cobro» tiraba un `ReferenceError` y la pantalla
          // entera caía a la frontera de error — que es parte del «parpadeo»
          // que reportó el dueño.
          //
          // No lo cazó ninguna prueba: una función inexistente dentro de un
          // manejador no falla al compilar ni al importar, solo al PULSAR.
          setModalDscPrestamo(true)
        },
      })
    }
    if (cuando.length) g.push({ titulo: 'Cambia cuándo se cobra', acciones: cuando })

    const cierra = []
    if ((puedeGestionarPrestamos || esOwner) && puedeEditar) {
      cierra.push({ id: 'editar', nombre: 'Editar el préstamo', hacer: () => setModalEditar(true) })
    }
    if (puedeGestionarPrestamos) {
      cierra.push({
        id: 'renovar', nombre: 'Renovar el préstamo',
        valor: porcentajePagado > 0 ? `${Math.round(porcentajePagado)}% pagado` : null,
        hacer: () => setModalRenovar(true),
      })
    }
    /* ⚠ SE LLAMA POR LO QUE HACE, Y POR ESO ESTÁ AQUÍ Y NO DENTRO DE RENOVAR.
     *
     * Lo pidió un prestamista: un cliente en Globo decide empezar a pagar cuota
     * e interés a la vez, y él pregunta si puede cambiarlo «desde ahí donde está
     * creado». El motor ya existía —es renovar por el mismo capital, que no
     * mueve caja— pero vivía detrás de una fila que dice «Renovar el préstamo»,
     * y nadie que quiera cambiar el modo entra ahí.
     *
     * Es el mismo error que ya costó dos veces: la función existe, se llama de
     * otra cosa, y el cliente jura que no está.
     *
     * El valor de la derecha enseña el modo de AHORA, que es la mitad de la
     * pregunta: el resto de filas de esta hoja ya traen su valor actual. */
    if (puedeGestionarPrestamos && estaActivo && !completado) {
      cierra.push({
        id: 'cambiar-modo', nombre: 'Cambiar el modo de cobro',
        valor: etiquetaModo(prestamo?.modoInteres),
        hacer: () => setModalCambiarModo(true),
      })
    }
    if (puedeAplicarDescuentos) {
      cierra.push({ id: 'anticipado', nombre: 'Cerrar anticipado', valor: cierreTexto, hacer: () => abrirLiquidacion() })
    }
    // Solo el dueño: el servidor no deja a nadie más marcar o desmarcar, y la
    // fila se le ofrecía al cobrador con permiso para fallar al final de la hoja
    // (DETALLES-PRESTAMOS #13).
    if (esOwner) {
      cierra.push(esClavo
        ? { id: 'recuperar', nombre: 'Quitar de clavos', sinVolver: true, hacer: () => quitarClavo() }
        : { id: 'perdidos', nombre: 'Marcar como clavo', peligro: true, hacer: () => setModalClavo(true) })
    }
    /* ── ⚠ CANCELAR ENTRA AQUÍ, Y BAJA DEL PIE DE LA PANTALLA ──
       Vivía suelto al final de la página: en el teléfono había que bajar tres
       pantallas para encontrarlo, y en escritorio salía **a todo el ancho de
       6xl** —un rectángulo rosa de 1.200px— que es como lo fotografió el dueño.

       Su sitio es este grupo: cancelar es la última forma de cerrar un
       préstamo, al lado de renovar, cerrar anticipado y mover a perdidos. Y de
       paso deja de ser la acción más grande de la pantalla siendo la más
       destructiva.

       `peligro: true` la pinta en rojo, igual que «Mover a perdidos». */
    if (estaActivo && esOwner && !completado) {
      cierra.push({
        /* «Anular», no «cancelar» (decisión del dueño, DETALLES-PRESTAMOS #15):
           en la calle «cancelar» es PAGAR TODO, y la ficha decía «Si lo cancela
           hoy» para eso mismo. */
        id: 'cancelar', nombre: 'Anular el préstamo', peligro: true, sinVolver: true,
        hacer: () => setConfirmCancel(true),
      })
    }
    /* ── ⚠ ELIMINAR VIVE AQUÍ, Y ANTES NO VIVÍA EN NINGUNA PARTE ─────────
       Reportado por Crediya el 16 ago 2026: no encontraba cómo borrar un
       préstamo. Escribió «Borrar» en el buscador de la pantalla y le salieron
       «Ver y gestionar los pagos» y dos tutoriales.

       Y tenía toda la razón: en TODA la app había UN solo sitio que borra un
       préstamo —`_doDeletePrestamo`— y estaba dentro del modal de **eliminar
       al CLIENTE**, el que sale cuando intentas borrarlo y aún tiene
       préstamos. O sea: para quitar un préstamo había que empezar a borrar al
       cliente. Nadie encuentra eso.

       Peor: el aviso de cancelar le dice literalmente «no lo canceles: elimina
       el préstamo» —un consejo que no se podía seguir—.

       ⚠ NO lleva `estaActivo`. El caso que lo pide es justo un préstamo YA
         cancelado: el suyo lo estaba, y por eso ni la fila de cancelar salía. */
    if (esOwner && puedeGestionarPrestamos) {
      cierra.push({
        id: 'eliminar', nombre: 'Eliminar el préstamo', peligro: true, sinVolver: true,
        hacer: () => setConfirmEliminar(true),
      })
    }
    if (cierra.length) g.push({ titulo: 'Cierra el préstamo', acciones: cierra })

    /* ⚠ EN UN PRÉSTAMO QUE YA NO ESTÁ VIVO SOLO QUEDA ELIMINAR. El menú salía
       igual en completados, cancelados y pendientes, y todo lo demás lo rechazaba
       el servidor al final («Solo se pueden renovar préstamos activos»…).
       (DETALLES-PRESTAMOS #12.) */
    if (!(estaActivo && !completado)) {
      return g
        .map((gr) => ({ ...gr, acciones: gr.acciones.filter((a) => a.id === 'eliminar') }))
        .filter((gr) => gr.acciones.length > 0)
    }
    return g
  })()

  /* ── ⚠ EL CHIP SALE SI HAY ALGO QUE HACER, NO SOLO SI ESTÁ ACTIVO ────────
     Era `estaActivo && !completado`, así que en un préstamo CANCELADO la hoja
     de Gestión no existía — y es justo donde vive «Eliminar el préstamo», que
     es lo único que se puede hacer con uno cancelado. Crediya se quedó sin
     puerta: ni chip, ni fila, ni resultado al buscar «Borrar».

     Ahora se deriva de las propias acciones: si `gruposGestion` trajo alguna,
     hay chip. Si no trajo ninguna, no aparece nada vacío. */
  const mostrarGestionPrestamo = (puedeGestionarPrestamos || puedeAplicarDescuentos)
    && gruposGestion.some((g) => g.acciones.length > 0)

  /* ══ LO QUE SE PUEDE HACER AQUÍ, PARA QUE SE PUEDA BUSCAR ═════════════════
   *
   * «La gente entra a un préstamo y no sabe cómo cancelarlo o renovarlo,
   * entonces escriben por WhatsApp.» Y es verdad: renovar y cancelar están en
   * el TERCER nivel, dentro de la hoja «Gestión».
   *
   * ⚠ Se DERIVAN de `gruposGestion`, no se vuelven a listar. Duplicarlas sería
   * garantizar que un día se separen: se añade una fila al menú y la búsqueda
   * no la encuentra. Lo único que se añade son los sinónimos, que es lo que no
   * está escrito en ninguna parte — cómo llama la gente a cada cosa.
   *
   * `hacer()` abre su modal directamente, así que no hace falta abrir antes la
   * hoja: se llega en un toque en vez de tres. */
  const accionesBuscables = [
    ...gruposGestion.flatMap((g) => g.acciones).map((a) => ({
      id: `prestamo-${a.id}`,
      label: a.nombre,
      pista: a.valor ? String(a.valor) : 'En este préstamo',
      sinonimos: SINONIMOS_GESTION[a.id] ?? [],
      ejecutar: () => a.hacer?.(),
    })),
    { id: 'prestamo-pagar', label: 'Registrar un pago', pista: 'En este préstamo',
      sinonimos: EXTRAS_PRESTAMO[0].sinonimos,
      disponible: estaActivo && !completado,
      ejecutar: () => abrirPagoNormal() },
    { id: 'prestamo-abonos', label: 'Abonos y atajos de cobro', pista: 'En este préstamo',
      sinonimos: EXTRAS_PRESTAMO[1].sinonimos,
      disponible: mostrarAtajosCobro,
      ejecutar: () => setModalAtajosCobro(true) },
    { id: 'prestamo-historial', label: 'Ver y gestionar los pagos', pista: 'En este préstamo',
      sinonimos: EXTRAS_PRESTAMO[2].sinonimos,
      // El acordeón arranca cerrado a propósito; desde aquí se abre.
      //
      // ⚠ Y HAY QUE IR A ENSEÑARLO. Abrirlo y quedarse arriba es lo que el
      // dueño reportó como «le doy clic allí y no hace nada»: el acordeón vive
      // 1.500px más abajo. El ancla ya existía para «Ver los N pagos».
      llevarA: 'cf-historial-pagos',
      ejecutar: () => setHistorialOpen(true) },
    /* «Pagaré y comprobante» tenía sus sinónimos y nadie lo registraba: el
       buscador decía «no encontré eso aquí» (DETALLES-PRESTAMOS #27). Vive en
       la tarjeta de la firma, más abajo: se va hasta ella. */
    { id: 'prestamo-pagare', label: EXTRAS_PRESTAMO[3].label, pista: 'En este préstamo',
      sinonimos: EXTRAS_PRESTAMO[3].sinonimos,
      llevarA: 'cf-firma-pagare',
      ejecutar: () => {} },
    { id: 'prestamo-whatsapp', label: 'Escribirle por WhatsApp', pista: 'En este préstamo',
      sinonimos: EXTRAS_PRESTAMO[4].sinonimos,
      disponible: Boolean(cliente?.telefono),
      ejecutar: () => setModalWA(true) },
  ]

  const abrirPagoNormal = () => {
    setPresetPago(null)
    setModalPago(true)
  }

  const abrirPagoConMonto = (monto, tipo = 'completo') => {
    const montoSeguro = Math.max(0, Math.min(Math.round(monto || 0), Math.round(saldoPendiente || 0)))
    if (!montoSeguro) {
      abrirPagoNormal()
      return
    }
    setPresetPago({ monto: montoSeguro, tipo })
    setModalPago(true)
  }

  const getRutaCobroUrl = (clienteRuta) => {
    const prestamosIds = Array.isArray(clienteRuta?.prestamosActivosIds)
      ? clienteRuta.prestamosActivosIds.filter(Boolean)
      : (clienteRuta?.prestamoActivo ? [clienteRuta.prestamoActivo] : [])

    if (prestamosIds.length === 1) {
      return `/prestamos/${prestamosIds[0]}?openPago=1&fromRuta=1`
    }
    return `/clientes/${clienteRuta.id}?fromRuta=1`
  }
  /* ── ⚠ AQUÍ VIVÍA UN CONTROL MUERTO ──
     `cobroInfo` se calculaba con su rótulo y su color… y NO SE PINTABA EN
     NINGÚN SITIO. Por eso el dueño reportó que dentro del préstamo no se dice
     nunca cuándo se cobra: el dato estaba y no llegaba a la pantalla.

     Ahora sale de `cifraProximoCobro`, la misma función que las tarjetas y la
     tabla, y entra como cuarta columna de la tira. Una regla, cuatro pantallas.

     `estaActivo`: en un préstamo cerrado no hay próximo cobro que enseñar. */
  const cobro = estaActivo ? cifraProximoCobro({ proximoCobro }) : null

  /* ── QUÉ DÍAS SE COBRA ──
     Reportado dos veces: «sigo sin ver los días o día de pagos». No es el
     próximo cobro —eso ya sale en la tira— sino el CALENDARIO: en un préstamo
     diario, «30 cuotas diarias» no son treinta días seguidos si la ruta no
     cobra domingos.

     `diasExcluidos` lo resuelve el servidor con la jerarquía Préstamo >
     Cliente > Ruta > Organización, y hasta ahora no salía del endpoint: aquí
     solo había el campo crudo del préstamo, sin la herencia. */
  const diasDeCobroTexto = calendarioDeCobro(prestamo, prestamo?.diasExcluidos ?? [])

  // ⚠ SIN `pb-28`. El hueco de la pastilla lo reserva el ARMAZÓN, que es el
  // único que sabe si la hay: `Armazon.jsx:185` pinta un espaciador de 112px
  // cuando toca. Poner aquí otros 112 los SUMABA, y el dueño lo fotografió:
  // 164px de nada entre «Cancelar préstamo» y la pastilla.
  // Medido con `.auditoria/hueco-real.mjs`. Ojo: `hueco-del-pie.mjs` daba «ok»
  // —mide el último elemento con contenido, no el hueco que se ve—.
  const statsClienteTexto = !esOwner && statsCliente && statsCliente.totalPrestamos > 1
    ? `${statsCliente.completados} préstamo${statsCliente.completados === 1 ? '' : 's'} completado${statsCliente.completados === 1 ? '' : 's'} · cliente recurrente`
    : null
  /* ── LA BANDA NEGRA DEL TELÉFONO (19 nov 2026) ──
     Quién es (una vez: el nombre lleva a su ficha), cómo se cobra y cuánto falta.
     El atraso deja de ser la franja de arriba y pasa a pastilla, con lo mismo que
     decía: días, cuotas y plata. En el PC no cambia nada (`CabeceraDetalle` es
     `lg:hidden` y lo de abajo sigue igual). */
  const subtituloBanda = [
    cliente?.cedula && !String(cliente.cedula).startsWith('SIN-') ? documentoParaMostrar(cliente.cedula) : null,
    sePagaDeUnaVez(prestamo) ? 'un solo pago'
      : cuotaDiaria > 0 ? `${frecuenciaLabel ? frecuenciaLabel.charAt(0).toUpperCase() + frecuenciaLabel.slice(1) : ''} · cuota ${formatMoney(Math.round(cuotaDiaria))}`.replace(/^ · /, '') : null,
    prestamo.sinPlazo && prestamo.modoInteres === 'solo_interes' ? 'abierto' : null,
  ].filter(Boolean).join(' · ') || null
  const atrasoBanda = atrasado && estaActivo && !completado && !esClavo ? {
    texto: textoAtraso
      + (cuotasEnMora > 0 ? ` · ${cuotasEnMora} cuota${cuotasEnMora === 1 ? '' : 's'}` : '')
      + (montoEnMora > 0 ? ` · ${formatMoney(montoEnMora)}` : ''),
    rojo: enMora,
  } : null

  return (
    <div className="max-w-2xl lg:max-w-6xl mx-auto space-y-4 pb-4">

      <CabeceraDetalle
        titulo={cliente?.nombre || 'Cliente'}
        tituloHref={cliente?.id ? `/clientes/${cliente.id}` : null}
        subtitulo={subtituloBanda}
        profe={<PastillaProfe />}
        acciones={<BotonesDeLaBanda telefono={cliente?.telefono} onWhatsApp={cliente?.telefono ? () => setModalWA(true) : null} />}
        enLaBanda={<>
          <PastillasDeLaBanda prestamo={prestamo} atraso={atrasoBanda} statsCliente={statsClienteTexto} />
          <CifraDeLaBanda
            esUnico={esUnicoModo}
            faltaPagar={formatMoney(Math.round(saldoPendiente || 0))}
            pagado={formatMoney(totalPagadoReal)}
            totalAPagar={formatMoney(Math.round(totalAPagar || 0))}
            porcentaje={Math.min(100, Math.max(0, Math.round(porcentajePagado || 0)))}
            fechaVencimiento={fechaVencTexto}
            diasParaVencer={diasParaVencerTexto}
          />
        </>}
      />

      {/* El motivo de una acción que el servidor rechazó, arriba y fijo hasta
          que se cierre: la acción suele lanzarse desde el historial, abajo, y un
          aviso en el sitio de siempre se quedaría fuera de la vista. */}
      {errorAccion && !confirmRechazo && (
        <div role="alert" className="fixed left-4 right-4 z-50 mx-auto max-w-xl flex items-start gap-2.5 rounded-[16px] px-4 py-3"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 12px)', background: 'var(--cf-red-pill-bg)', border: '1px solid color-mix(in srgb, var(--cf-red-dark) 30%, transparent)', boxShadow: '0 8px 24px rgba(20,20,28,.18)' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--cf-red-dark)" strokeWidth="2.2"
            strokeLinecap="round" strokeLinejoin="round" className="shrink-0 mt-0.5" aria-hidden="true">
            <circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16h.01" />
          </svg>
          <span className="flex-1 min-w-0 text-sm font-semibold" style={{ color: 'var(--cf-red-dark)' }}>{errorAccion}</span>
          <button type="button" aria-label="Cerrar el aviso" onClick={() => setErrorAccion('')}
            className="shrink-0 -my-2 -mr-2 flex items-center justify-center" style={{ width: 44, height: 44 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--cf-red-dark)" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
      )}

      {/* ── UNA SOLA FRANJA ROJA ──
          Iban dos apiladas: «Préstamo perdido» y debajo «62 días en mora · 62
          cuotas vencidas · $204.000». Las dos ciertas, pero dos muros rojos
          seguidos no alarman el doble: se leen como uno solo y mal. Cuando el
          préstamo está dado por perdido, esa es LA noticia, y la mora entra
          dentro como el detalle que la sostiene. */}
      {/* ══ UN COBRO DE ESTE PRÉSTAMO ESTÁ EN EL TELÉFONO, NO EN EL SISTEMA ══
          Aquí abajo salían a la vez «Cobrado hoy $40.000» y «10 días en mora»,
          y nada decía por qué. El cobro sin señal se ve donde se mira el
          préstamo, con lo que significa y el botón que lo resuelve. */}
      {(() => {
        const enTelefono = (pendingDetails?.pagos || []).filter((p) => p.prestamoId === id)
        const fallidos   = (failedDetails?.pagos || []).filter((p) => p.prestamoId === id)
        if (enTelefono.length === 0 && fallidos.length === 0) return null
        const fallo = fallidos.length > 0
        const lista = fallo ? fallidos : enTelefono
        const total = lista.reduce((a, p) => a + (Number(p.montoPagado) || 0), 0)
        return (
          <button type="button" onClick={() => openSyncDrawer?.()}
            className="w-full text-left flex items-start gap-2.5 rounded-[16px] px-4 py-3"
            style={fallo
              ? { background: 'var(--cf-red-pill-bg)', border: '1px solid color-mix(in srgb, var(--cf-red-dark) 30%, transparent)' }
              : { background: 'var(--cf-gold-tint)', border: '1px solid var(--cf-gold-border)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={fallo ? 'var(--cf-red-dark)' : 'var(--cf-gold-dark)'}
              strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 mt-0.5" aria-hidden="true">
              <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
            </svg>
            <span className="min-w-0">
              <span className="block text-sm font-semibold" style={{ color: fallo ? 'var(--cf-red-dark)' : 'var(--cf-gold-text)' }}>
                {fallo
                  ? `Un cobro de ${formatMoney(total)} no se pudo subir`
                  : `Cobro de ${formatMoney(total)} guardado en este teléfono, sin subir`}
              </span>
              <span className="block text-xs mt-0.5" style={{ color: 'var(--cf-ink-2)' }}>
                {fallo
                  ? `${explicarFallo(lista[0])} Toca para reintentar.`
                  : (haySenal ? 'Todavía no está en el sistema: por eso sigue en mora. Toca para subirlo ahora.'
                              : 'Sin señal. Sube solo cuando vuelva; hasta entonces el cliente se ve pendiente.')}
              </span>
            </span>
          </button>
        )
      })()}

      {esClavo && (
        <div className="flex items-start gap-2.5 bg-[rgba(239,68,68,0.12)] border border-[rgba(239,68,68,0.3)] rounded-[16px] px-4 py-3">
          <span className="w-2 h-2 rounded-full bg-[var(--cf-red-dark)] shrink-0 mt-1.5" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[var(--cf-red-dark)]">
              Préstamo perdido — apartado de tus números normales
            </p>
            {atrasado && (
              <p className="text-xs mt-0.5" style={{ color: 'var(--cf-red-dark)', opacity: .85 }}>
                {textoAtraso}
                {cuotasEnMora > 0 ? ` · ${cuotasEnMora} cuota${cuotasEnMora === 1 ? '' : 's'} vencida${cuotasEnMora === 1 ? '' : 's'}` : ''}
                {montoEnMora > 0 ? ` · ${formatMoney(montoEnMora)}` : ''}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ── RENOVADO DE (continuidad) ────────────────────────────── */}
      {/* ⚠ FINANCIAR TAMBIÉN DEJA `renovadoDeId`, y no es renovar: aquí no salió
          plata, se le dio más tiempo a la misma deuda. La franja lo dice con
          su nombre y en azul, el mismo de la pastilla «Financiado» de las
          listas: «a mí me toca preguntarle al cobrador: ¿esta fue préstamo o
          esta fue financiada?» (PRESTA MIL, 28 sep 2026). */}
      {renovadoDeId && esFinanciacion(prestamo) && (
        <Link
          href={`/prestamos/${renovadoDeId}`}
          className="flex items-center gap-2 rounded-[12px] px-3 py-2 text-xs"
          style={{
            color: 'var(--cf-ink-2)',
            background: 'color-mix(in srgb, var(--cf-blue) 8%, transparent)',
            border: '1px solid color-mix(in srgb, var(--cf-blue) 28%, transparent)',
          }}
        >
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" style={{ color: 'var(--cf-blue)' }}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          <span>
            <strong style={{ color: 'var(--cf-blue)' }}>Saldo financiado: no salió plata nueva.</strong> Es la deuda del préstamo anterior con más tiempo — ver el anterior
          </span>
        </Link>
      )}
      {renovadoDeId && !esFinanciacion(prestamo) && (
        <Link
          href={`/prestamos/${renovadoDeId}`}
          className="flex items-center gap-2 rounded-[12px] px-3 py-2 text-xs"
          style={{
            color: 'var(--cf-ink-2)',
            background: 'var(--cf-gold-tint)',
            border: '1px solid var(--cf-gold-border)',
          }}
        >
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Renovado del préstamo anterior — ver historial
        </Link>
      )}

      {/* ── CELEBRACIÓN ──────────────────────────────────────────── */}
      {completado && (
        <div className="rounded-[16px] cf-card-shadow p-4 text-center" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
          <div className="w-10 h-10 rounded-full mx-auto mb-2 flex items-center justify-center" style={{ background: 'var(--cf-green-pill-bg)', color: 'var(--cf-green-dark)' }}>
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <p className="font-bold" style={{ color: 'var(--cf-ink)' }}>Préstamo completado</p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>El cliente terminó de pagar</p>
        </div>
      )}

      {/* La franja de mora NO se pinta si ya está dentro de la del clavo. */}
      {atrasado && estaActivo && !completado && !esClavo && (
        /* Ámbar de 1 a 7 días (vencido), rojo de 8 en adelante (en mora). */
        /* En el teléfono va como pastilla en la banda negra (`atrasoBanda`). */
        <div className="hidden lg:flex items-center gap-3 rounded-[16px] px-4 py-3" style={enMora
          ? { background: 'var(--cf-red-pill-bg)', border: '1px solid var(--cf-red-pill-border)' }
          : { background: 'var(--cf-gold-tint)', border: '1px solid var(--cf-gold-border)' }}>
          <div className={`w-2 h-2 rounded-full shrink-0 ${enMora ? 'animate-pulse' : ''}`} style={{ background: enMora ? 'var(--cf-red-dark)' : 'var(--cf-gold-dark)' }} />
          <p className="text-sm font-semibold" style={{ color: enMora ? 'var(--cf-red-dark)' : 'var(--cf-gold-text)' }}>
            {textoAtraso}
            {cuotasEnMora > 0 ? ` · ${cuotasEnMora} cuota${cuotasEnMora === 1 ? '' : 's'} vencida${cuotasEnMora === 1 ? '' : 's'}` : ''}
            {montoEnMora > 0 ? ` · ${formatMoney(montoEnMora)}` : ''}
          </p>
        </div>
      )}

      {/* ── LA MORA, UNA SOLA PUERTA (21 nov 2026) ──────────────────
          Antes había dos: el aviso «Interés moratorio · Aplicar como recargo»
          para quien tenía tasa configurada, y esta hoja para quien no. Ahora es
          esta para todos: con tasa, abre con la suya marcada; sin tasa, con la
          del préstamo. Lo que hacía el aviso viejo —calcular, dejar editar el
          monto, confirmar deslizando— lo hace la hoja; la nota la arma sola con
          el cálculo. Ver components/prestamos/CobrarMora.jsx. */}
      {moraAMano && estaActivo && !completado && esOwner && (
        <CobrarMora
          prestamoId={id}
          moraAMano={moraAMano}
          saldoPendiente={Math.round(saldoPendiente ?? 0)}
          diasMora={diasMora ?? 0}
          tactil={tactil}
          onListo={() => fetchPrestamo()}
        />
      )}

      {/* ── LO QUE SE HACE CON EL COBRO QUE SE ACABA DE REGISTRAR ──
          Eran TRES copias del mismo bloque —recién cobrado, después, y préstamo
          saldado— y las tres apilaban barras de lado a lado: el aviso verde, el
          botón de WhatsApp y una fila con Compartir e Imprimir. En el teléfono
          pasa; en el computador eran tres franjas de 1.150px. El dueño, 20 sep
          2026: «salen unas barras arriba del perfil como muy estirado, muy feo…
          todas las opciones son necesarias, pero podríamos distribuirlas mejor».

          Una sola tarjeta: a la izquierda QUÉ pasó y por cuánto; a la derecha los
          tres botones, del ancho de un botón. En el teléfono baja a dos filas. */}
      {ultimoPago && (
        <AccionesDelCobro
          titulo={completado ? 'Préstamo saldado' : 'Cobro registrado'}
          detalle={[formatMoney(ultimoPago.montoPagado ?? 0), exito ? 'ahora mismo' : null].filter(Boolean).join(' · ')}
        >
          {cliente?.telefono && reciboCliente !== 'nada' && (
            <BotonAbrirHojaWA texto="WhatsApp" onClick={() => { setWaPago(ultimoPago); setModalWA(true) }} />
          )}
          <BotonCompartir cliente={cliente} prestamo={prestamo} pago={ultimoPago} orgNombre={orgNombre} ocultarSaldo={ocultarSaldoWA} camposRecibo={camposRecibo} organizationId={session?.user?.organizationId} />
          <BotonAbrirRecibo onClick={() => setModalRecibo({ tipo: 'pago', pago: ultimoPago })} />
        </AccionesDelCobro>
      )}

      {/* ── SIGUIENTE EN RUTA (después de pago) ──────────────────── */}
      {rutaNav && (exito || yaPagoHoy) && (() => {
        const idx = rutaNav.clientes?.findIndex(c => c.id === cliente?.id) ?? -1
        if (idx < 0) return null
        const isLast = idx >= rutaNav.clientes.length - 1
        const nextCliente = !isLast ? rutaNav.clientes[idx + 1] : null

        const navigateNext = () => {
          if (!nextCliente) return
          const newNav = { ...rutaNav, currentIndex: idx + 1 }
          sessionStorage.setItem('cf-ruta-nav', JSON.stringify(newNav))
          const getDate = () => new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)
          localStorage.setItem(`cf-ruta-progress-${rutaNav.rutaId}`, JSON.stringify({
            clienteId: nextCliente.id, clienteNombre: nextCliente.nombre, index: idx + 1, date: getDate(),
          }))
          const url = getRutaCobroUrl(nextCliente)
          navigator.onLine ? router.push(url) : (window.location.href = url)
        }

        if (isLast || !nextCliente) return (
          <button
            onClick={() => { sessionStorage.removeItem('cf-ruta-nav'); const u = `/rutas/${rutaNav.rutaId}`; navigator.onLine ? router.push(u) : (window.location.href = u) }}
            className="w-full py-3.5 rounded-[12px] bg-[var(--cf-green-dark)] text-[var(--cf-ink)] text-sm font-semibold active:scale-[0.98] transition-all"
          >
            Ruta finalizada · Volver a {rutaNav.rutaNombre}
          </button>
        )

        return (
          <button
            onClick={navigateNext}
            className="w-full py-3.5 rounded-[12px] text-sm font-bold active:scale-[0.98] transition-all"
            style={{ background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)' }}
          >
            Siguiente → {nextCliente.nombre}
          </button>
        )
      })()}

      {/* ── DOS COLUMNAS EN ESCRITORIO (T11-03) ─────────────────────────
          A 1440 esto era una columna de tarjetas móviles apiladas: la tabla de
          amortización y el historial quedaban a varias pantallas de scroll del
          saldo, y media pantalla en blanco.

          La lámina reparte por USO: a la izquierda lo que se opera —cobrar, el
          estado del préstamo, su tabla, sus pagos—, a la derecha lo que se
          consulta mientras se opera: quién es el cliente, sus documentos y la
          firma. Lo de la izquierda es largo y lo de la derecha corto, así que
          el carril no se estira.

          En móvil sigue siendo una sola columna, en el mismo orden: `lg:grid`
          no aplica por debajo de 1024. */}
      <div className="lg:grid lg:grid-cols-[1.6fr_1fr] lg:gap-5 lg:items-start space-y-4 lg:space-y-0">
        <div className="space-y-4 min-w-0">

      {/* ── 2. HEADER CLIENTE CON CONTEXTO ─────────────────────────── */}
      {/* En el teléfono, todo esto está en la banda negra (`PastillasDeLaBanda`). */}
      <div className="hidden lg:block">
      <HeaderClienteContexto
        cliente={cliente}
        prestamo={prestamo}
        /* ⚠ E03 · «cliente recurrente» SOLO UNA VEZ POR PANTALLA.
           Salía en la cabecera, en un chip y en una tarjeta: tres veces. Ahora,
           para el DUEÑO, vive una sola vez en «Cómo va» y dicho como lo diría un
           prestamista: «es su segundo préstamo contigo · pagó el anterior» —lo
           que importa de un cliente repetido no es que se repita, es cómo
           terminó las veces anteriores.

           Al COBRADOR se le sigue diciendo aquí: «Cómo va» es solo del dueño
           (`esOwner` en su condición), así que quitarlo de la cabecera le
           borraría el dato en vez de moverlo. */
        statsCliente={statsClienteTexto}
        onWhatsApp={cliente?.telefono ? () => setModalWA(true) : null}
      />
      </div>

      {/* ── 3. BOTÓN PRINCIPAL DE PAGO CON PERSONALIDAD ────────────── */}
      {estaActivo && !yaPagoHoy && !completado && (
        <BotonPagoPersonalidad
          enMora={enMora}
          frecuenciaLabel={frecuenciaLabel}
          // La MISMA cifra con que abre la hoja (`cuotaQueToca`, del servidor).
          // El botón decía la cuota completa y la hoja abría con otra: con un
          // adelanto, un atraso menor que una cuota o en un abierto, dos cifras
          // para la misma pregunta (DETALLES-PRESTAMOS #30).
          monto={cuotaQueToca > 0 ? Math.min(cuotaQueToca, Math.round(saldoPendiente || cuotaQueToca)) : cuotaDiaria}
          onClick={abrirPagoNormal}
        />
      )}

      {/* ── PAGÓ HOY, PERO NO COMPLETÓ LA CUOTA (12 oct 2026) ──
          «Cobrado hoy $200.000» en verde, sin más, sobre una cuota de $450.000:
          se leía como cobro completo y el botón de pagar desaparecía. Si lo que
          toca ahora es MENOS que la cuota, hay una a medio pagar: se dice cuánto
          falta y se ofrece cobrarlo. */}
      {estaActivo && yaPagoHoy && !completado && restaDeLaCuota > 0 && (
        <button
          type="button"
          onClick={() => abrirPagoConMonto(restaDeLaCuota)}
          className="w-full min-h-16 rounded-[16px] flex items-center px-4 py-3 gap-3 text-left cursor-pointer"
          style={{ background: 'var(--cf-gold-tint)', border: '1px solid var(--cf-gold-border)' }}
        >
          <span className="flex-1 flex flex-col items-start min-w-0 leading-tight">
            <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--cf-gold-dark)' }}>
              Cobrado hoy · parcial
            </span>
            <span className="text-[16px] font-bold mt-0.5" style={{ color: 'var(--cf-ink)' }}>
              <span className="cf-fig">{formatMoney(cobradoHoyPrestamo)}</span>
              <span className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}> · faltan <span className="cf-fig">{formatMoney(restaDeLaCuota)}</span> de la cuota</span>
            </span>
          </span>
          <span className="shrink-0 text-[14px] font-bold" style={{ color: 'var(--cf-gold-dark)' }}>Cobrar el resto ›</span>
        </button>
      )}

      {/* ── PAGÓ HOY (banner limpio con sello verde, sin gradiente viejo) ── */}
      {estaActivo && yaPagoHoy && !completado && !(restaDeLaCuota > 0) && (
        <div
          {...(cobrarTrasHoy > 0 ? { role: 'button', tabIndex: 0, onClick: () => abrirPagoConMonto(cobrarTrasHoy), onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirPagoConMonto(cobrarTrasHoy) } } } : {})}
          className={`w-full h-16 rounded-[16px] flex items-center px-4${cobrarTrasHoy > 0 ? ' cursor-pointer' : ''}`}
          style={{
            background: 'var(--cf-card)',
            border: '1px solid var(--cf-green-pill-border)',
          }}
        >
          {/* Icono circular fijo a la izquierda */}
          <span
            className="shrink-0 w-10 h-10 rounded-full flex items-center justify-center mr-3"
            style={{ background: 'var(--cf-green-pill-bg)', color: 'var(--cf-green-dark)' }}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </span>
          {/* Texto en 2 lineas */}
          <span className="flex-1 flex flex-col items-start min-w-0 text-left leading-tight">
            {/* ⚠ «COBRADO HOY» Y NO «PAGO DIARIO REGISTRADO».
                El rótulo viejo afirmaba que lo de abajo era LA CUOTA del día, y
                con un cliente que se pone al día son seis cuotas juntas: el
                rótulo mentía igual que la cifra. Y cuando fueron varios pagos se
                dice, que si no «$240.000» parece un solo cobro enorme. */}
            <span className="text-[11px] font-semibold uppercase tracking-wider opacity-80" style={{ color: 'var(--cf-green-dark)' }}>
              Cobrado hoy{pagosDeHoy > 1 ? ` · ${pagosDeHoy} pagos` : ''}
            </span>
            {/* ⚠ LO QUE ENTREGÓ HOY, NO LA CUOTA.
                Aquí decía `cuotaDiaria` y eso es otra cifra: un cliente atrasado
                que paga TODO su atraso para ponerse al día entregó $240.000 y la
                pantalla le decía «$40.000». Reportado por el dueño con ese caso
                exacto. Y es la pantalla que uno abre justo después de cobrar,
                para comprobar que quedó bien registrado. */}
            <span className="text-[18px] font-bold font-mono-display mt-0.5" style={{ color: 'var(--cf-green-dark)' }}>
              {formatMoney(cobradoHoyPrestamo)}
            </span>
          </span>
          {cobrarTrasHoy > 0 && (
            <span className="shrink-0 flex flex-col items-end leading-tight text-right">
              <span className="text-[11px] font-semibold" style={{ color: hayMontoMora ? 'var(--cf-red-dark)' : 'var(--cf-ink-2)' }}>
                {hayMontoMora ? 'Debe vencido' : 'Le falta'} <span className="cf-fig">{formatMoney(cobrarTrasHoy)}</span>
              </span>
              <span className="text-[14px] font-bold mt-0.5" style={{ color: 'var(--cf-green-dark)' }}>Cobrar ›</span>
            </span>
          )}
        </div>
      )}

      {/* ── 5. ACCIONES SECUNDARIAS: EN SENCILLO, 2 BOTONES + ACORDEÓN LIMPIO ── */}
      {(mostrarAtajosCobro || mostrarGestionPrestamo || cliente?.telefono || pagos.length > 0) && (
        esSencillo ? (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              {cliente?.telefono && (
                <button
                  type="button"
                  onClick={() => { setWaSugerida(estado === 'pendiente_aprobacion' ? null : 'credito_aprobado'); setModalWA(true) }}
                  className="h-12 rounded-[12px] px-3.5 text-[13.5px] font-bold inline-flex items-center justify-center gap-2"
                  style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)', color: 'var(--cf-ink)' }}
                >
                  <svg className="w-4 h-4 shrink-0" style={{ color: '#25D366' }} fill="currentColor" viewBox="0 0 24 24">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                  </svg>
                  WhatsApp / Tarjeta
                </button>
              )}
              <button
                type="button"
                onClick={() => setMasOpcionesSencillo((v) => !v)}
                aria-expanded={masOpcionesSencillo}
                className={`${cliente?.telefono ? '' : 'col-span-2 '}h-12 rounded-[12px] px-3.5 text-[13.5px] font-bold inline-flex items-center justify-center gap-1.5`}
                style={{ background: 'var(--cf-fill)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink)' }}
              >
                <span>Más opciones</span>
                <svg className="w-4 h-4 transition-transform" style={{ transform: masOpcionesSencillo ? 'rotate(180deg)' : 'none' }} fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
            </div>

            {masOpcionesSencillo && (
              <div className="rounded-[14px] p-3 flex flex-wrap gap-2" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
                {mostrarAtajosCobro && (
                  <button
                    type="button"
                    onClick={() => setModalAtajosCobro(true)}
                    className="px-3 py-2 rounded-[10px] text-[12.5px] font-semibold"
                    style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink)', border: '1px solid var(--cf-border)' }}
                  >
                    Abonos y atajos
                  </button>
                )}
                {mostrarGestionPrestamo && (
                  <button
                    type="button"
                    onClick={() => setModalGestionPrestamo(true)}
                    className="px-3 py-2 rounded-[10px] text-[12.5px] font-semibold"
                    style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink)', border: '1px solid var(--cf-border)' }}
                  >
                    Renovar, plazo y ajustes
                  </button>
                )}
                {pagos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setHistorialOpen(true)
                      setTimeout(() => document.getElementById('cf-historial-pagos')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
                    }}
                    className="px-3 py-2 rounded-[10px] text-[12.5px] font-semibold"
                    style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink)', border: '1px solid var(--cf-border)' }}
                  >
                    Corregir o borrar pagos ({pagos.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLucasAbierto(true)}
                  className="px-3 py-2 rounded-[10px] text-[12.5px] font-semibold"
                  style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink)', border: '1px solid var(--cf-border)' }}
                >
                  Preguntarle a Lucas
                </button>
              </div>
            )}
          </div>
        ) : (
        <ChipsAccionesSecundarias
          circulosEnElTelefono
          acciones={[
            // ── «ENVIAR POR WHATSAPP», SIEMPRE Y A LA VISTA ──────────────
            //
            // En esta pantalla SÍ había `BotonCompartir`, pero los tres son
            // CONDICIONALES: aparecen tras registrar un pago o al completarse
            // el préstamo. En un préstamo activo, sin pago recién hecho, no
            // había ninguno — y es justo el caso del que se quejó un cobrador
            // en video: «le estoy haciendo el crédito, le quiero mandar crédito
            // aprobado y no puedo, no veo la opción».
            //
            // Va PRIMERO porque su ciclo es crear el crédito y mandarlo. El
            // envío automático al crear (`?nuevo=1`) sigue igual; esto es para
            // volver a mandarlo, que es lo que él no encontraba.
            ...(cliente?.telefono ? [{
              // «WhatsApp» a secas: en el chip, «Enviar por WhatsApp» se cortaba
              // en «Enviar por Wh…». El icono verde ya dice de qué se trata, y
              // el sublabel dice qué se manda.
              label: 'WhatsApp',
              sublabel: estado === 'pendiente_aprobacion' ? 'Escribirle' : 'Enviar crédito o recibo',
              color: '#25D366',
              icon: (
                <svg fill="currentColor" viewBox="0 0 24 24">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
              ),
              // Sin aprobar no se le propone «Crédito aprobado» (#22): se abre sin plantilla.
              onClick: () => { setWaSugerida(estado === 'pendiente_aprobacion' ? null : 'credito_aprobado'); setModalWA(true) },
            }] : []),
            ...(mostrarAtajosCobro ? [{
              // «Abonos», una palabra: «Cobros» y «Abonos y atajos» decían lo
              // mismo dos veces, y el subtítulo era una lista, no una
              // explicación. La mora pasa a ser un punto rojo sobre el icono.
              label: 'Abonos',
              sublabel: hayMontoMora ? `Mora ${formatMoney(montoEnMora)}` : 'Abonos y atajos',
              alerta: hayMontoMora,
              color: hayMontoMora ? 'var(--cf-red-dark)' : 'var(--cf-gold)',
              icon: <svg fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" /></svg>,
              onClick: () => setModalAtajosCobro(true),
            }] : []),
            ...(mostrarGestionPrestamo ? [{
              label: 'Gestión',
              sublabel: 'Renovar, plazo, ajustes',
              color: 'var(--cf-ink-2)',
              icon: <svg fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M10.343 3.94c.09-.542.56-.94 1.11-.94h1.093c.55 0 1.02.398 1.11.94l.149.894c.07.424.384.764.78.93.398.164.855.142 1.205-.108l.737-.527a1.125 1.125 0 011.45.12l.773.774c.39.389.44 1.002.12 1.45l-.527.737c-.25.35-.272.806-.107 1.204.165.397.505.71.93.78l.893.15c.543.09.94.559.94 1.109v1.094c0 .55-.397 1.02-.94 1.11l-.894.149c-.424.07-.764.383-.929.78-.165.398-.143.854.107 1.204l.527.738c.32.447.269 1.06-.12 1.45l-.774.773a1.125 1.125 0 01-1.449.12l-.738-.527c-.35-.25-.806-.272-1.203-.107-.397.165-.71.505-.781.929l-.149.894c-.09.542-.56.94-1.11.94h-1.094c-.55 0-1.019-.398-1.11-.94l-.148-.894c-.071-.424-.384-.764-.781-.93-.398-.164-.854-.142-1.204.108l-.738.527c-.447.32-1.06.269-1.45-.12l-.773-.774a1.125 1.125 0 01-.12-1.45l.527-.737c.25-.35.273-.806.108-1.204-.165-.397-.505-.71-.93-.78l-.894-.15c-.542-.09-.94-.56-.94-1.109v-1.094c0-.55.398-1.02.94-1.11l.894-.149c.425-.07.765-.383.93-.78.165-.398.143-.854-.108-1.204l-.526-.738a1.125 1.125 0 01.12-1.45l.773-.773a1.125 1.125 0 011.45-.12l.737.527c.35.25.807.272 1.204.107.397-.165.71-.505.78-.929l.15-.894z" /></svg>,
              onClick: () => setModalGestionPrestamo(true),
            }] : []),
            /* ── LA PUERTA A LOS PAGOS ────────────────────────────────────
             *
             * «Han habido clientes que me dicen que dónde pueden borrar los
             *  pagos que han quedado mal, para volverlos a hacer, y no lo
             *  encuentran fácilmente.»              — el dueño, 31 ago 2026
             *
             * Medido en el espejo con un préstamo activo de 14 pagos, a
             * 412×900: «Gestionar los pagos» cae a 1.676px — 1,9 pantallas de
             * deslizamiento — Y ADEMÁS llega cerrado. Para corregir un cobro
             * mal registrado había que bajar casi dos pantallas y adivinar que
             * ese acordeón se abre.
             *
             * La sección NO se mueve: es larga y debajo de la ficha empujaría
             * la cifra que explica la pantalla. Lo que se abre es una puerta a
             * 0,4 pantallas, donde ya está mirando el ojo. Un toque abre el
             * acordeón y lleva la vista, igual que «Ver todos» de la ficha.
             *
             * «Pagos» a secas por lo mismo que «WhatsApp» y «Abonos»: el chip
             * solo pinta el rótulo —el sublabel se quedó en el `title`— y a
             * cuatro columnas cualquier cosa más larga sale con puntos. */
            ...(pagos.length > 0 ? [{
              label: 'Pagos',
              sublabel: 'Ver, corregir o borrar un cobro',
              color: 'var(--cf-green-dark)',
              icon: <svg fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z" /></svg>,
              onClick: () => {
                setHistorialOpen(true)
                setTimeout(() => {
                  document.getElementById('cf-historial-pagos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }, 60)
              },
            }] : []),
          ]}
        />
        )
      )}

        {/* ⚠ LA ENTRADA PARA QUIEN NO SABE QUE HAY UN BUSCADOR.
            Va JUSTO DEBAJO de los chips a propósito: los chips son la puerta a
            los tres niveles de escondite —«Gestión · Renovar, plazo, ajustes»—
            y esto es el atajo para quien no los va a abrir. Escribe «quiero
            renovar este préstamo» y se abre la hoja de renovar, sin pasar por
            el chip ni por el menú. */}
        {/* La nota del crédito: lo pactado, lo primero que se lee antes de cobrar. */}
        <NotaDelPrestamo
          key={prestamo?.nota ?? ''}
          prestamoId={id}
          nota={prestamo?.nota ?? null}
          puedeEditar={esOwner || puedeGestionarPrestamos}
          onGuardada={(n) => setPrestamo((p) => (p ? { ...p, nota: n } : p))}
        />
        <RegistrarAcciones clave="prestamo" acciones={accionesBuscables} />
        {!esSencillo && <QueNecesitas ejemplos={['renovar', 'pagar todo hoy', 'cambiar el plazo']} />}

      {/* ── LA FICHA DE T41-01 ──
          Sustituye al hero con donut y sparkline, y a la grilla de datos en tres
          secciones. La lamina se llama «Ficha fijo — el 54,7% de la cartera» y
          trae tres decisiones que no son de estilo:

          1 · EN EL LUGAR DEL DESGLOSE VA EL HISTORIAL DE PAGOS, no un calendario
              proyectado. En un prestamo `fijo` el calendario es una sola frase
              —«$20.000 diarios durante 30 dias»— y ya esta arriba; dibujar 30
              filas identicas es relleno. El historial es lo que el cliente
              discute y lo unico que no se puede deducir de memoria.

          2 · EL INTERES SE MUESTRA UNA SOLA VEZ, en «como se pacto», escrito como
              lo diria el prestamista: «le preste $500.000, me paga $600.000 · tu
              ganancia $100.000». NUNCA por pago — el sistema sabe el interes
              TOTAL, no cuanto de cada pago fue interes, e inventar ese reparto es
              justo el tipo de dato que hace que alguien deje de confiar en la app.

          3 · Dice «LE FALTA PAGAR», no «saldo pendiente». Aca no hay
              amortizacion, asi que no hay razon para hablar como un banco.

          LO QUE LA LAMINA NO TIENE y aqui se queda mas abajo: la linea de tiempo,
          el comparativo de prestamos del cliente, los chips de stats y el tip de
          IA. No los borro — son cosas que el dueño puede estar usando, y quitar
          features no es rediseñar. Si sobran, se van cuando lo digas. */}
      <FichaPrestamo
        sinMargen
        cifraEnLaBanda
        cierreHoy={cierreTexto}
        cierrePerdona={cierrePerdonaTexto}
        onCerrarHoy={puedeAplicarDescuentos ? () => abrirLiquidacion() : null}
        modo={esUnicoModo ? 'unico' : modoInteres === 'manual' ? 'manual' : modoInteres === 'proporcional' ? 'proporcional' : 'fijo'}
        faltaPagar={formatMoney(Math.round(saldoPendiente || 0))}
        // Lo mismo SIN intereses: «¿cuánto de eso es mi plata?». El API ya lo
        // calcula con `calcularCapitalRestante` —la misma que usa la renovación
        // para saber cuánto absorbe—, así que aquí solo se pasa: no hay una
        // segunda cuenta de «capital que aún debe».
        capitalPendiente={prestamo?.capitalRestante != null
          ? formatMoney(Math.round(prestamo.capitalRestante))
          : null}
        // Lo que separa las dos de arriba, con su nombre, para que se vean
        // sumar. Si el saldo lleva un recargo, lo dice: llamarlo «interés» a
        // secas sería ponerle nombre falso a una parte de la cifra.
        restoSobreCapital={(() => {
          if (prestamo?.capitalRestante == null) return null
          const resto = Math.round((saldoPendiente || 0) - prestamo.capitalRestante)
          if (!(resto > 0)) return null
          const conRecargo = pagos.some((p) => p.tipo === 'recargo')
          return `${formatMoney(resto)} de interés${conRecargo ? ' y recargos' : ''}`
        })()}
        pagado={formatMoney(totalPagadoReal)}
        totalAPagar={formatMoney(Math.round(totalAPagar || 0))}
        porcentaje={Math.min(100, Math.max(0, Math.round(porcentajePagado || 0)))}
        cuota={formatMoney(Math.round(cuotaDiaria || 0))}
        enMora={hayMontoMora ? formatMoney(Math.round(montoEnMora)) : '$0'}
        rotuloMora={atrasado && !enMora ? 'Vencido' : 'En mora'}
        cuotasFaltantes={cuotasFaltantesTexto}
        cobro={cobro}
        diasDeCobro={diasDeCobroTexto}
        prestado={formatMoney(montoPrestadoRedondeado)}
        ganancia={formatMoney(Math.max(0, Math.round((totalAPagar || 0) - montoPrestadoRedondeado)))}
        plazoTexto={plazoPactadoTexto}
        fechaVencimiento={fechaVencTexto}
        diasParaVencer={diasParaVencerTexto}
        empezoEl={empezoElTexto}
        cuotaQuePusiste={cuotaQuePusisteTexto}
        tasaTexto={tasaProporcional}
        notaHistorial={notaDelHistorial}
        pagos={pagosParaFicha}
        totalPagos={pagos.length}
        // SIN `onRegistrar` NI `onGestionar`: la pagina ya tiene su propia pila de
        // acciones arriba —el boton rojo «PAGAR AHORA · VENCIDO» con el monto, y
        // los chips «Cobros» y «Gestion»— y son mas informativas que un
        // «Registrar pago» neutro: el rojo con la cifra dice que esta vencido y
        // cuanto, sin tener que leer nada mas.
        //
        // La lamina pone las suyas abajo porque dibuja la pantalla SIN esa pila.
        // Tener las dos es peor que cualquiera de las dos: cuatro botones de
        // cobrar en una pantalla de cobrar. Si prefieres las de la lamina y que
        // se vaya la pila de arriba, es cambiar estas dos lineas.
        onRegistrar={undefined}
        onVerTodos={pagos.length > pagosParaFicha.length ? () => {
          // Abre el historial completo que YA vive mas abajo en la pantalla, y
          // lleva la vista hasta el. No se inventa una pantalla nueva.
          setHistorialOpen(true)
          setTimeout(() => {
            document.getElementById('cf-historial-pagos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }, 60)
        } : undefined}
      />

      {/* Pastilla «Listo para renovar» — solo clientes cumplidos (≥75% pagado y sin mora) */}
      {(() => {
        const deudaRen = minimoRenovacion != null ? minimoRenovacion : saldoPendiente
        const pctRed = Math.round(porcentajePagado || 0)
        if (!puedeGestionarPrestamos || !estaActivo || completado || esUnicoModo) return null
        if ((diasMora || 0) > 0 || pctRed < 75 || !(montoPrestadoRedondeado > deudaRen)) return null
        const entregaSug = efectivoDeLaRenovacion({ monto: montoPrestadoRedondeado, deuda: deudaRen }).entrega
        if (!(entregaSug > 0)) return null
        return (
          <div
            data-listo-renovar="1"
            style={{
              background: 'var(--cf-card)',
              border: '1px solid var(--cf-border)',
              borderRadius: 'var(--cf-r-card)',
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
              <div style={{
                width: 38, height: 38, borderRadius: 11, flex: 'none',
                background: 'var(--cf-gold-tint)', color: 'var(--cf-gold-text)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                  <path d="M3 3v5h5" />
                  <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                  <path d="M16 16h5v5" />
                </svg>
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="cf-num" style={{ fontSize: 13, fontWeight: 700, color: 'var(--cf-ink)' }}>
                  Buen cliente · {pctRed}% pagado al día
                </div>
                <div className="cf-num" style={{ fontSize: 12, color: 'var(--cf-ink-3)' }}>
                  Renovando a {formatMoney(montoPrestadoRedondeado)} le entregas{' '}
                  <strong style={{ color: 'var(--cf-ink)' }}>{formatMoney(entregaSug)}</strong>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setMontoSugeridoRenovar(montoPrestadoRedondeado)
                setModalRenovar(true)
              }}
              style={{
                height: 38, padding: '0 14px', borderRadius: 10, border: 0, cursor: 'pointer',
                background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)',
                font: 'inherit', fontSize: 13, fontWeight: 700, flex: 'none',
              }}
            >
              Renovar
            </button>
          </div>
        )
      })()}

      {/* Banner aprobación — solo owner y préstamos pendientes */}
      {esOwner && estado === 'pendiente_aprobacion' && (
        <Card>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <svg className="w-5 h-5 shrink-0" style={{ color: 'var(--cf-gold-dark)' }} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
              <p className="text-sm font-semibold" style={{ color: 'var(--cf-ink)' }}>
                Pendiente de tu aprobación
              </p>
            </div>
            <p className="text-xs" style={{ color: 'var(--cf-ink-3)' }}>
              {creadoPor?.nombre ?? 'Un cobrador'} solicita crear este préstamo de {formatMoney(montoPrestado)} para {cliente?.nombre ?? 'el cliente'}. El dinero no se ha desembolsado todavía.
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                loading={aprobando}
                disabled={rechazando}
                onClick={async () => {
                  setAprobando(true)
                  try {
                    const res = await fetch(`/api/prestamos/${id}/aprobar`, { method: 'POST' })
                    if (!res.ok) { const d = await res.json().catch(() => ({})); alert(d.error || 'Error al aprobar'); return }
                    fetchPrestamo()
                  } catch { alert('Error de conexion') }
                  finally { setAprobando(false) }
                }}
              >
                <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                Aprobar
              </Button>
              <Button
                size="sm"
                variant="danger"
                loading={rechazando}
                disabled={aprobando}
                onClick={() => { setMotivoRechazo(''); setConfirmRechazo(true) }}
              >
                <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
                Rechazar
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Cobrador: aviso de que su préstamo está pendiente */}
      {esCobrador && estado === 'pendiente_aprobacion' && (
        <Card>
          <div className="flex items-center gap-2">
            <svg className="w-5 h-5 shrink-0" style={{ color: 'var(--cf-gold-dark)' }} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-sm" style={{ color: 'var(--cf-ink-2)' }}>
              Este préstamo está pendiente de aprobación por el administrador.
            </p>
          </div>
        </Card>
      )}

      {/* ══ E03 · CUATRO BLOQUES → UNO ═══════════════════════════════════
          Aquí había, seguidos: el banner de la IA con su ✕, los chips, la
          tarjeta «Cliente recurrente» que repetía el chip palabra por palabra,
          y la línea de tiempo. Cuatro cajas para tres datos.

          Se van los tres primeros y su contenido entra en «Cómo va»:
          · el banner  → un aviso que se puede cerrar es un aviso que no
            importaba, y decía lo mismo que la barra de progreso
          · los chips  → «N cuotas pagadas» ahora va EN la línea de tiempo,
            donde significa algo
          · la tarjeta → «cliente recurrente» pasa a la frase que diría un
            prestamista: cómo terminó las veces anteriores

          `StatsContextuales`, `AiTipBanner` y `ComparativoPrestamosCliente`
          siguen existiendo y se usan en otras pantallas: aquí solo dejan de
          montarse. */}

      {/* LUCAS DE VERDAD, NO UN SELLO (Task 19): abre Lucas en una hoja que ya sabe
          de qué préstamo se habla. Carlos, 5 dic 2026. */}
      {!esSencillo && <PuertaLucas sobre="este préstamo" onAbrir={() => setLucasAbierto(true)} />}
      <HojaLucas abierta={lucasAbierto} onCerrar={() => setLucasAbierto(false)} contexto={{ tipo: 'prestamo', id: prestamo.id, nombre: prestamo.cliente?.nombre ?? '' }} />

      {/* ── CÓMO VA — solo owner (oculto en Sencillo porque FichaPrestamo ya trae barra y cuotas) ── */}
      {!esSencillo && esOwner && estaActivo && fechaInicio && fechaFin && !esAbierto && (
        <TimelinePrestamo
          fechaInicio={fechaInicio}
          fechaFin={fechaFin}
          porcentajePagado={porcentajePagado}
          color={moodColorFromPrestamo(prestamo)}
          cuotasPagadas={cuotasPagadas}
          /* Con tabla, el total son sus filas. Sin tabla, el PLAZO partido por
             los días del periodo — la misma fórmula que usa `calcularPrestamo`
             (`lib/calculos.js:652`).

             ⚠ NO vale `totalAPagar / cuotaDiaria`: lo probé y en este préstamo
             daba «2 de 5 cuotas» cuando son 3, porque la última cuota no es
             igual que las demás. La cifra se veía plausible y estaba mal. */
          cuotasTotales={cuotasAmortizacion.length > 0
            ? cuotasAmortizacion.length
            : (diasPlazo > 0 ? Math.ceil(diasPlazo / obtenerDiasPorPeriodo(frecuencia)) : null)}
          prestamoNumeroCliente={statsCliente?.numeroEsteDe}
          prestamosCompletadosCliente={statsCliente?.completados}
          diasMora={diasMora ?? null}
        />
      )}

      {/* La grilla de datos en tres secciones se fue: lo que decia —credito,
          plazo, cobro— ya lo dice «como se pacto» en una frase, y lo que no cabia
          ahi no responde ninguna pregunta que se haga mirando un prestamo. Era el
          desglose que T41-01 sustituye por el historial. */}

      {/* ── LA TABLA (T12-01) ──────────────────────────────────────
          Solo los 4 modos que TIENEN calendario: `lineal`, `lineal_dinamico`,
          `solo_interes` y `saldo`, el 6,2% de la cartera. En los otros cuatro no
          hay tabla guardada y dibujar treinta filas identicas seria inventar un
          desglose que el sistema no tiene.

          Es la tabla NUEVA, la de barras partidas. La vieja era una lista de
          acordeones, que es literalmente lo que la lamina dice que deja de ser.

          Sin `onCompartir`/`onImprimir`: aqui NO va la barra de accion, porque la
          ficha ya tiene la suya. Compartir e imprimir viven en /prestamos/[id]/tabla,
          que es su propia pantalla porque una tabla que se le manda al cliente
          necesita cabecera propia y no puede ser un trozo de otra pagina.

          Lo que si se conserva es pulsar la cuota para dejar el pago listo: eso lo
          tenia el montaje viejo, es funcion real, y rehacer la pantalla no es
          excusa para perderla. */}
      {tablaParaFicha && (
        <TablaAmortizacion
          {...tablaParaFicha}
          onTocarCuota={estaActivo && !completado ? (c) => {
            const faltante = Math.max(0, c.faltanteNum || 0)
            if (faltante <= 0) return
            setPresetPago({ monto: Math.round(faltante), tipo: 'completo' })
            setModalPago(true)
          } : undefined}
          onVerTodas={() => router.push(`/prestamos/${prestamo.id}/tabla`)}
        />
      )}

        </div>

        {/* ── EL CARRIL DERECHO: lo que se consulta mientras se opera ── */}
        <div className="space-y-4 min-w-0">

      {/* ── BOTONES WHATSAPP ─────────────────────────────────────── */}
      {/* Desde el primer día: la plantilla ya cambia de tono sola (suave, firme, crítica). */}
      {cliente?.telefono && estaActivo && atrasado && !completado && (
        <BotonWhatsApp tipo="mora" cliente={cliente} prestamo={prestamo} orgNombre={orgNombre} ocultarSaldo={ocultarSaldoWA} camposRecibo={camposRecibo} organizationId={session?.user?.organizationId} />
      )}
      {/* ⚠ AQUÍ HABÍA UN SEGUNDO «ENVIAR RESUMEN POR WHATSAPP» (E02).
          Hacía lo MISMO que el chip «WhatsApp» de la columna izquierda —los dos
          `setWaSugerida('credito_aprobado')`—, así que WhatsApp salía dos veces
          en la misma pantalla con el mismo destino. De la lámina: «se queda uno
          solo, en los cuatro botones».
          El de mora, justo encima, NO se toca: manda otro mensaje y solo sale
          cuando hay atraso. */}

      {/* ── FIRMA DIGITAL ──────────────────────────────────────── */}
      <div id="cf-firma-pagare" className="scroll-mt-20">
        <FirmaDigital
          prestamo={prestamo}
          onSave={(url) => setPrestamo(prev => ({ ...prev, firmaUrl: url }))}
        />
      </div>

      {/* ── MODAL CAMPOS RECIBO (se abre al generar comprobante) ── */}
      {modalRecibo && (
        <ModalCamposRecibo
          tipo={modalRecibo.tipo}
          pago={modalRecibo.pago}
          cliente={cliente}
          prestamo={prestamo}
          orgNombre={orgNombre}
          ocultarSaldo={ocultarSaldoWA}
          campos={camposRecibo}
          camposOrg={Array.isArray(camposReciboOrg) ? camposReciboOrg : []}
          usandoOrg={camposReciboActuales === null}
          guardando={guardandoCamposRecibo}
          onSave={guardarCamposReciboCliente}
          onClose={() => setModalRecibo(null)}
          esOwner={esOwner}
        />
      )}

      {/* ── HISTORIAL DE PAGOS (colapsado por defecto) ────────────
          `id` para que «Ver los N pagos» de la ficha pueda traer aqui. */}
      <div id="cf-historial-pagos" />
      <Card>
        <button
          type="button"
          onClick={() => setHistorialOpen(v => !v)}
          className="w-full flex items-center justify-between gap-2 focus-visible:outline-none"
        >
          <p className="text-[15px] font-semibold text-[var(--cf-ink-3)]">
            Gestionar los pagos ({pagos.length})
          </p>
          <svg
            className="w-4 h-4 shrink-0 transition-transform duration-200"
            style={{ color: 'var(--cf-ink-3)', transform: historialOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
            fill="none" stroke="currentColor" viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {historialOpen && <div className="mt-3">
          <div className="flex items-center justify-between gap-2 mb-3">
          <p className="text-xs text-[var(--cf-ink-3)]">
            {filtroFecha ? `${pagos.filter(p => {
              const d = new Date(new Date(p.fechaPago).getTime() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)
              return d === filtroFecha
            }).length} de ${pagos.length} en esta fecha` : `${pagos.length} pago${pagos.length === 1 ? '' : 's'}`}
          </p>
          <div className="flex items-center gap-1">
            <label
              className="relative h-8 flex items-center gap-1.5 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-card)] px-2 cursor-pointer hover:border-[var(--cf-ink-2)] transition-colors"
              title="Filtrar por fecha"
            >
              <svg className="w-3.5 h-3.5 text-[var(--cf-ink-3)]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <span className="text-[11px] text-[var(--cf-ink)] whitespace-nowrap">
                {filtroFecha || 'Fecha'}
              </span>
              <input
                type="date"
                value={filtroFecha}
                onChange={(e) => setFiltroFecha(e.target.value)}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
            </label>
            {filtroFecha && (
              <button
                type="button"
                onClick={() => setFiltroFecha('')}
                className="text-[10px] text-[var(--cf-ink-3)] hover:text-[var(--cf-ink)] px-2 py-1"
              >
                Limpiar
              </button>
            )}
          </div>
        </div>

        {/* ⚠ LAS DOS VÍAS, NO UNA. El mismo candado de `cliente?.telefono`
            estaba aquí: el estado de cuenta tampoco se podía mandar a nadie sin
            número. Arreglar solo la tarjeta y dejar ésta es exactamente cómo el
            fallo del comprobante se reportó tres veces seguidas. */}
        <div className="space-y-2 mb-4">
          <BotonCompartir tipo="historial" cliente={cliente} prestamo={prestamo} orgNombre={orgNombre} ocultarSaldo={ocultarSaldoWA} camposRecibo={camposRecibo} organizationId={session?.user?.organizationId} />
          {cliente?.telefono && (
            <BotonWhatsApp tipo="historial" cliente={cliente} prestamo={prestamo} orgNombre={orgNombre} ocultarSaldo={ocultarSaldoWA} camposRecibo={camposRecibo} organizationId={session?.user?.organizationId} />
          )}
          <BotonAbrirRecibo label="Generar estado de cuenta" onClick={() => setModalRecibo({ tipo: 'historial', pago: null })} />
        </div>

        {(() => {
          const pagosFiltrados = filtroFecha
            ? pagos.filter((p) => {
                const d = new Date(new Date(p.fechaPago).getTime() - 5 * 60 * 60 * 1000)
                  .toISOString().slice(0, 10)
                return d === filtroFecha
              })
            : pagos
          return pagosFiltrados.length === 0 ? (
            <p className="text-sm text-[var(--cf-ink-3)] text-center py-4">
              {filtroFecha ? 'Sin pagos en esta fecha' : 'Sin pagos registrados'}
            </p>
          ) : (
          <div className="space-y-2.5">
            {pagosFiltrados.map((pago) => {
              const esAjuste = ['recargo', 'descuento'].includes(pago.tipo)
              const comprobanteAbierto = comprobante === pago.id
              return (
                <PagoMiniCard key={pago.id} pago={pago} isOffline={pago.id?.startsWith?.('offline-')}>
                  {/* Botones de accion (comprobante, editar fecha, anular) */}
                  <div className="flex items-center gap-1 mt-2 pt-2" style={{ borderTop: '1px solid var(--cf-border)' }}>
                    {!esAjuste && (
                      /* ⚠ ESTE BOTÓN PARECÍA UNA ALARMA.
                         En la captura del dueño sale «⚠ Compartir» en ámbar
                         dentro de la tarjeta de un pago correcto: era este
                         avión de papel, que a 12px con el dorado encima se lee
                         como un triángulo de aviso. Un pago bien registrado no
                         puede tener nada que parezca una advertencia.

                         Y el dorado sobraba por canon: `DESIGN.md` lo reserva a
                         tres cosas —el monto principal, la acción primaria y el
                         campo con foco— y compartir no es ninguna. Ahora es el
                         icono de compartir de verdad, en gris, y al abrirse se
                         marca con el relleno neutro, como el resto. */
                      <button
                        onClick={() => setComprobante(comprobanteAbierto ? null : pago.id)}
                        className={[
                          'flex items-center gap-1 px-2 h-7 rounded-[8px] text-[10px] font-medium transition-colors',
                          comprobanteAbierto
                            ? 'text-[var(--cf-ink)] bg-[var(--cf-fill)]'
                            : 'text-[var(--cf-ink-3)] hover:text-[var(--cf-ink)] hover:bg-[var(--cf-fill)]',
                        ].join(' ')}
                        title="Compartir el recibo de este pago"
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z" />
                        </svg>
                        Compartir
                      </button>
                    )}
                    {/* Lo que el abono perdonó de verdad, no monto × tasa (DETALLES-PRESTAMOS #71). */}
                    {(() => {
                      const perdonado = interesPerdonadoPorElAbono(prestamo, pago, { offsetHoras: getUtcOffset(country) })
                      return perdonado ? (
                        <span className="text-[10px] px-2 py-1 rounded-[6px] font-mono-display" style={{ background: 'rgba(168, 85, 247, 0.1)', color: 'var(--cf-ink-2)' }}>
                          -{formatMoney(perdonado)} int.
                        </span>
                      ) : null
                    })()}
                    <div className="flex-1" />
                    {session?.user?.rol === 'owner' && (
                      <button
                        onClick={() => setEditandoFecha(editandoFecha === pago.id ? null : pago.id)}
                        /* ⚠ EN TOKENS, NO EN `rgba(...)` DE LA PALETA VIEJA.
                           Este botón salía con un recuadro azul encendido en
                           las CATORCE tarjetas, aunque no se estuviera editando
                           ninguna fecha. No era esta clase: en `globals.css`
                           hay un apaño de la migración a claro que casa por
                           SUBCADENA —`[class*="bg-[rgba(59,130,246"]`— y por
                           tanto casa también con la variante `hover:`, y la
                           pinta con `!important` haya o no puntero encima.
                           Alcanza a 41 sitios en 19 ficheros; aquí se esquiva
                           usando tokens, que es lo que pide `DESIGN.md`. */
                        className={[
                          'w-9 h-9 flex items-center justify-center rounded-[8px] transition-colors',
                          editandoFecha === pago.id
                            ? 'text-[var(--cf-ink)] bg-[var(--cf-fill)]'
                            : 'text-[var(--cf-ink-3)] hover:text-[var(--cf-ink)] hover:bg-[var(--cf-fill)]',
                        ].join(' ')}
                        title="Editar fecha"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                      </button>
                    )}
                    {session?.user?.rol === 'owner' && (
                      <button
                        onClick={() => {
                          if (anulando) return
                          setConfirmAnularPago({ pagoId: pago.id, monto: pago.montoPagado })
                        }}
                        disabled={anulando === pago.id}
                        className="w-9 h-9 flex items-center justify-center rounded-[8px] text-[var(--cf-ink-3)] hover:text-[var(--cf-red-dark)] hover:bg-[var(--cf-red-pill-bg)] transition-colors disabled:opacity-50"
                        title="Anular pago"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    )}
                  </div>
                  {/* ── EL PANEL DE COMPARTIR ────────────────────────────────
                      ⚠ AQUÍ COMPARTIR NO COMPARTÍA.

                      «El botón compartir solamente saca la lista para imprimir;
                       si queremos compartir un movimiento en específico, una
                       transacción, por imagen o por WhatsApp, no deja.»
                                                    — el dueño, 31 ago 2026

                      Y tenía razón por una línea: el ÚNICO botón que compartía
                      colgaba de `cliente?.telefono &&`. Sin teléfono se quedaba
                      solo «Imprimir» debajo de un botón que dice «Compartir».
                      Son 588 clientes (7,5 %) y 495 préstamos activos.

                      La máquina de compartir en imagen ya existía y estaba
                      enterrada DOS niveles: había que pulsar «Imprimir», abrir
                      el modal, y ahí dentro salía «Compartir». Nadie la
                      encontraba, y con razón.

                      Ahora la imagen va PRIMERA y no depende de nada: la hoja
                      nativa deja mandarla por WhatsApp, Telegram, correo o
                      guardarla. WhatsApp directo se queda —es un toque menos
                      cuando hay número— y va después, no en lugar de. */}
                  {comprobanteAbierto && (
                    <div className="pb-3 pl-1 space-y-2">
                      <BotonCompartirRecibo
                        cliente={cliente}
                        prestamo={prestamo}
                        pago={{ id: pago.id, montoPagado: pago.montoPagado, fechaPago: pago.fechaPago, tipo: pago.tipo }}
                        orgNombre={orgNombre}
                        camposRecibo={camposRecibo}
                        label="Mandar el recibo como imagen"
                      />
                      {cliente?.telefono && (
                        <BotonWhatsApp
                          tipo="pago"
                          cliente={cliente}
                          prestamo={prestamo}
                          pago={{ montoPagado: pago.montoPagado, fechaPago: pago.fechaPago }}
                          orgNombre={orgNombre}
                          ocultarSaldo={ocultarSaldoWA}
                          camposRecibo={camposRecibo}
                          organizationId={session?.user?.organizationId}
                        />
                      )}
                      <BotonAbrirRecibo
                        small
                        onClick={() => setModalRecibo({ tipo: 'pago', pago: { id: pago.id, montoPagado: pago.montoPagado, fechaPago: pago.fechaPago } })}
                      />
                    </div>
                  )}
                  {/* Panel de editar fecha expandible */}
                  {editandoFecha === pago.id && (
                    <div className="pb-3 pl-1">
                      <div className="flex items-center gap-2">
                        <input
                          type="date"
                          defaultValue={new Date(new Date(pago.fechaPago).getTime() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)}
                          // Nunca después de hoy (#37); el servidor también lo frena.
                          max={new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)}
                          className="h-9 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-card)] px-3 text-sm text-[var(--cf-ink)] focus:outline-none focus:border-[var(--cf-ink-2)] transition-colors"
                          id={`fecha-pago-${pago.id}`}
                        />
                        <button
                          onClick={async () => {
                            const input = document.getElementById(`fecha-pago-${pago.id}`)
                            if (!input?.value) return
                            // Crear fecha a mediodía para evitar problemas de timezone
                            const nuevaFecha = new Date(input.value + 'T12:00:00')
                            try {
                              const res = await fetch(`/api/pagos/${pago.id}`, {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ fechaPago: nuevaFecha.toISOString() }),
                              })
                              if (!res.ok) {
                                const d = await res.json().catch(() => ({}))
                                setErrorAccion(d.error || 'No se pudo cambiar la fecha.')
                                return
                              }
                              setEditandoFecha(null)
                              await fetchPrestamo({ soft: true })
                            } catch {
                              setErrorAccion('No se pudo cambiar la fecha. Revisa la conexión.')
                            }
                          }}
                          className="h-9 px-3 rounded-[12px] text-xs font-semibold text-[var(--cf-card)] bg-[var(--cf-ink)] hover:opacity-90 transition-opacity active:scale-[0.97]"
                        >
                          Guardar
                        </button>
                        <button
                          onClick={() => setEditandoFecha(null)}
                          className="h-9 px-2 rounded-[12px] text-xs text-[var(--cf-ink-3)] hover:text-[var(--cf-ink)] transition-colors"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                </PagoMiniCard>
              )
            })}
          </div>
          )
        })()}
        </div>}
      </Card>

        </div>
      </div>

      {/* ── CANCELAR PRÉSTAMO ─────────────────────────────────────────────
          El disparador vive ahora en la hoja de Gestión, grupo «Cierra el
          préstamo». Aquí solo queda la confirmación, y en un MODAL: al fondo de
          la página el usuario tendría que bajar tres pantallas para leer lo que
          está a punto de aceptar, y en escritorio ocupaba los 1.200px de ancho.

          ⚠ Los colores dejan de ser `rgba(239,68,68,…)`, que es el rojo de
          Tailwind y NO el del sistema (`--cf-red`, #E5484D). Se veía parecido y
          era otro: por eso este bloque «tenía el diseño anterior». */}
      {/* ── ELIMINAR: LO QUE SE LLEVA POR DELANTE, DICHO ANTES ──────────────
          Borrar un préstamo no es esconderlo: se van sus cobros y la caja
          vuelve a como estaba. Eso es exactamente lo que Crediya necesitaba
          —habia registrado $1.000.001 donde iban $100.000— y es lo que hay que
          decirle a quien NO se equivoco, para que no lo use por error. */}
      <Modal
        open={!!confirmEliminar}
        onClose={() => setConfirmEliminar(false)}
        title="¿Eliminar este préstamo?"
      >
        <div className="space-y-3">
          <p className="text-xs text-[var(--cf-ink-3)] leading-snug">
            Desaparece del cliente y de los informes. No se puede deshacer.
          </p>

          {salioOtroDia && (
            <div
              className="rounded-[14px] px-3 py-2.5 space-y-1.5"
              style={{ background: 'var(--cf-gold-bg)', border: '1px solid var(--cf-gold-border)' }}
            >
              <p className="text-xs font-semibold text-[var(--cf-ink)]">
                El capital no sube: esta plata salió otro día
              </p>
              <p className="text-[11px] text-[var(--cf-ink-2)] leading-snug">
                Se entregó el {fmtFecha(entregadoEl)} y ese día ya se cuadró. Si el cliente
                devolvió el dinero, regístralo como un cobro antes de quitarlo.
              </p>
            </div>
          )}

          {/* ¿LO VA A VOLVER A CREAR? Borrar y crear de nuevo contaba la plata dos
              veces: 238 préstamos en 90 días, 32 negocios (15 nov 2026). */}
          {salioOtroDia && corregible && (
            <div
              className="rounded-[14px] px-3 py-2.5 space-y-2"
              style={{ background: 'var(--cf-fill)', border: '1px solid var(--cf-border)' }}
            >
              <p className="text-xs font-semibold text-[var(--cf-ink)]">
                ¿Lo vas a volver a crear con otros datos?
              </p>
              <p className="text-[11px] text-[var(--cf-ink-3)] leading-snug">
                {corregible.puede
                  ? 'Corrígelo en vez de borrarlo: lo cambias todo y la plata no se cuenta dos veces.'
                  : corregible.motivo}
              </p>
              {corregible.puede && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmEliminar(false)
                    router.push(`/prestamos/nuevo?clienteId=${encodeURIComponent(prestamo?.cliente?.id ?? '')}&corrige=${encodeURIComponent(id)}`)
                  }}
                  className="w-full h-11 rounded-[12px] text-sm font-bold text-[var(--cf-ink)] bg-[var(--cf-surface)] border border-[var(--cf-border-strong)] hover:bg-[color-mix(in_srgb,var(--cf-ink)_6%,var(--cf-surface))] transition-colors"
                >
                  Corregir el préstamo
                </button>
              )}
            </div>
          )}

          {hayCobrosRegistrados && (
            <div
              className="rounded-[14px] px-3 py-2.5 space-y-1.5"
              style={{ background: 'var(--cf-fill)', border: '1px solid var(--cf-border)' }}
            >
              <p className="text-xs font-semibold text-[var(--cf-ink)]">
                Se borran también sus cobros: {formatMoney(totalPagadoReal)}
              </p>
              <p className="text-[11px] text-[var(--cf-ink-3)] leading-snug">
                {salioOtroDia
                  ? 'Se quitan los cobros de hoy. Los de días anteriores ya están cuadrados y se quedan como están.'
                  : 'La caja queda como si el préstamo nunca hubiera existido.'} Si esa plata
                sí entró, no lo elimines: anúlalo.
              </p>
            </div>
          )}

          {/* La renovación devuelve el saldo del préstamo anterior. Lo dice
              antes, no después: es el fallo que se arregló el 14 de agosto. */}
          {renovadoDeId && (
            <div
              className="rounded-[14px] px-3 py-2.5"
              style={{ background: 'var(--cf-gold-bg)', border: '1px solid var(--cf-gold-border)' }}
            >
              <p className="text-[11px] text-[var(--cf-ink-2)] leading-snug">
                Es una renovación: al eliminarla vuelve el préstamo anterior con el saldo
                que tenía, que sigue por cobrar.
              </p>
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={() => setConfirmEliminar(false)}
              className="flex-1 h-[46px] rounded-[14px] text-sm font-bold text-[var(--cf-ink-2)] border border-[var(--cf-border-strong)] hover:bg-[var(--cf-surface)] transition-colors"
            >
              No, volver
            </button>
            <button
              disabled={eliminando}
              onClick={async () => {
                setEliminando(true)
                try {
                  const res = await fetch(`/api/prestamos/${id}`, { method: 'DELETE' })
                  if (!res.ok) {
                    let mensaje = 'No se pudo eliminar el préstamo.'
                    try {
                      const payload = await res.json()
                      if (payload?.error) mensaje = payload.error
                    } catch {}
                    throw new Error(mensaje)
                  }
                  /* El préstamo ya no existe: quedarse en su pantalla daría un
                     404. Se vuelve al cliente, que es de donde venía. */
                  router.replace(cliente?.id ? `/clientes/${cliente.id}` : '/prestamos')
                } catch (err) {
                  setErrorAccion(err.message || 'No se pudo eliminar el préstamo.')
                  setConfirmEliminar(false)
                } finally {
                  setEliminando(false)
                }
              }}
              className="flex-1 h-[46px] rounded-[14px] text-sm font-bold text-white disabled:opacity-60 transition-colors"
              style={{ background: 'var(--cf-red-dark)' }}
            >
              {eliminando ? 'Eliminando…' : 'Sí, eliminar'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!confirmCancel && estaActivo && session?.user?.rol === 'owner' && !completado}
        onClose={() => setConfirmCancel(false)}
        title="¿Anular este préstamo?"
      >
            <div className="space-y-3">
              <p className="text-xs text-[var(--cf-ink-3)]">
                Queda anulado: el saldo pendiente de {formatMoney(saldoPendiente)} no se cobra. Si lo que quieres es que pague todo hoy, usa «Cerrar anticipado».
              </p>

              {salioOtroDia && (
                <div
                  className="rounded-[14px] px-3 py-2.5 space-y-1.5"
                  style={{ background: 'var(--cf-gold-bg)', border: '1px solid var(--cf-gold-border)' }}
                >
                  <p className="text-xs font-semibold text-[var(--cf-ink)]">
                    El capital no sube: esta plata salió otro día
                  </p>
                  <p className="text-[11px] text-[var(--cf-ink-2)] leading-snug">
                    Se entregó el {fmtFecha(entregadoEl)} y ese día ya se cuadró. Si el cliente
                    devolvió el dinero, regístralo como un cobro antes de quitarlo.
                  </p>
                </div>
              )}

              {/* ── YA NO SE ELIGE: CON COBROS SOLO CABE DEVOLVER LO PENDIENTE ──
                  Aquí había dos opciones y una de ellas decía «conserva los cobros
                  ya registrados y regresa el monto completo prestado». Eso es
                  contar la misma plata dos veces, escrito como si fuera una
                  función: la caja se quedaba con lo cobrado de regalo.

                  Reportado por Crediya con su caso (escribió $1.000.001 donde
                  iban $100.000 y anuló), y medido en producción: **$22.088.226
                  de más en 120 préstamos anulados**.

                  No es una preferencia que se pueda ofrecer, así que se quita la
                  pregunta y se dice qué va a pasar. Y se señala la salida buena
                  para el caso que de verdad tenía: ELIMINAR el préstamo, que sí
                  revierte los cobros. */}
              {/* ⚠ LA RENOVACIÓN ANULADA REVIVE LA ANTERIOR, y aquí no se decía
                  (solo «Eliminar» lo avisaba). DETALLES-PRESTAMOS #16. */}
              {prestamo?.alAnular?.anterior && (
                <div
                  className="rounded-[14px] px-3 py-2.5 space-y-1.5"
                  style={{ background: 'var(--cf-gold-bg)', border: '1px solid var(--cf-gold-border)' }}
                >
                  <p className="text-xs font-semibold text-[var(--cf-ink)]">
                    {prestamo.alAnular.anterior.saldo != null
                      ? `El préstamo anterior vuelve con ${formatMoney(prestamo.alAnular.anterior.saldo - (prestamo.alAnular.pasaAlAnterior || 0))} por cobrar`
                      : 'El saldo del préstamo anterior no vuelve solo'}
                  </p>
                  <p className="text-[11px] text-[var(--cf-ink-2)] leading-snug">
                    {prestamo.alAnular.anterior.saldo != null
                      ? 'Esta es una renovación: al anularla, el préstamo de antes queda activo otra vez y se le sigue cobrando.'
                      : 'Es una renovación hecha antes de la última actualización. Escríbenos si necesitas recuperarlo.'}
                    {/* Lo cobrado de más sobre lo entregado es abono a esa deuda
                        (#16): pasa como pago, con su día y su cobrador. */}
                    {(prestamo.alAnular.pasaAlAnterior || 0) > 0 && (
                      <> Debía {formatMoney(prestamo.alAnular.anterior.saldo)}; los {formatMoney(prestamo.alAnular.pasaAlAnterior)} que pagó
                      de más en esta renovación (más de lo que se le entregó) pasan como abono a esa deuda.</>
                    )}
                    {(prestamo.alAnular.cobradoDeMas || 0) > (prestamo.alAnular.pasaAlAnterior || 0) && prestamo.alAnular.anterior.saldo != null && (
                      <> Y le sobran {formatMoney(prestamo.alAnular.cobradoDeMas - (prestamo.alAnular.pasaAlAnterior || 0))} a su favor: pagó más de lo que debía en total.</>
                    )}
                  </p>
                </div>
              )}

              {/* «Vuelven a caja» es la cifra del SERVIDOR (`alAnular`): lo que salió
                  de verdad menos lo cobrado. Decía «prestado − cobrado», que no es
                  lo que se devuelve en una renovación ni con seguro. */}
              {(hayCobrosRegistrados || (prestamo?.alAnular?.vuelveACaja ?? 0) !== Math.round(montoPrestado || 0)) && !salioOtroDia && prestamo?.alAnular && (
                <div
                  className="rounded-[14px] px-3 py-2.5 space-y-1.5"
                  style={{ background: 'var(--cf-fill)', border: '1px solid var(--cf-border)' }}
                >
                  <p className="text-xs font-semibold text-[var(--cf-ink)]">
                    Vuelven a caja {formatMoney(prestamo.alAnular.vuelveACaja)}
                  </p>
                  <p className="text-[11px] text-[var(--cf-ink-3)] leading-snug">
                    {hayCobrosRegistrados
                      ? <>Es lo que salió de la caja ({formatMoney(prestamo.alAnular.salio)}) menos los {formatMoney(prestamo.alAnular.cobrado)} que ya cobraste. Esos cobros
                        se quedan registrados, porque esa plata sí entró.</>
                      : <>Es lo que de verdad salió de la caja al entregarlo.</>}
                  </p>
                  {hayCobrosRegistrados && (
                    <p className="text-[11px] text-[var(--cf-ink-3)] leading-snug">
                      ¿Te equivocaste al registrar un cobro? Entonces no lo anules:
                      <span className="font-semibold text-[var(--cf-ink-2)]"> elimina el préstamo</span>, que
                      también borra sus cobros y deja la caja como estaba.
                    </p>
                  )}
                </div>
              )}

              <div className="flex gap-2">
                <button
                  onClick={() => setConfirmCancel(false)}
                  className="flex-1 h-[46px] rounded-[14px] text-sm font-bold text-[var(--cf-ink-2)] border border-[var(--cf-border-strong)] hover:bg-[var(--cf-surface)] transition-colors"
                >
                  No, volver
                </button>
                <button
                  onClick={async () => {
                    setCancelando(true)
                    try {
                      const res = await fetch(`/api/prestamos/${id}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          estado: 'cancelado',
                          /* Con cobros solo cabe devolver lo pendiente; el API lo
                             fuerza igual, esto es para que las dos digan lo mismo. */
                          modoReversionCapital: hayCobrosRegistrados ? 'devolver_restante' : 'devolver_todo',
                        }),
                      })
                      if (!res.ok) {
                        let mensaje = 'No se pudo anular el préstamo.'
                        try {
                          const payload = await res.json()
                          if (payload?.error) mensaje = payload.error
                        } catch {}
                        throw new Error(mensaje)
                      }
                      await fetchPrestamo()
                      setConfirmCancel(false)
                    } catch (err) {
                      setErrorAccion(err.message || 'No se pudo anular el préstamo.')
                    } finally {
                      setCancelando(false)
                    }
                  }}
                  disabled={cancelando}
                  className="flex-1 h-[46px] rounded-[14px] text-sm font-bold text-white bg-[var(--cf-red-dark)] hover:bg-[color-mix(in_srgb,var(--cf-red-dark)_85%,black)] disabled:opacity-50 transition-colors"
                >
                  {cancelando ? 'Anulando…' : 'Sí, anular'}
                </button>
              </div>
            </div>
      </Modal>

      {/* Modal: atajos de cobro */}
      <Modal
        open={modalAtajosCobro}
        onClose={() => setModalAtajosCobro(false)}
        title="Opciones de cobro"
      >
        <div className="space-y-2">
          {hayMontoMora && (
            <button
              onClick={() => {
                setModalAtajosCobro(false)
                abrirPagoConMonto(montoEnMora)
              }}
              className="w-full h-11 rounded-[12px] font-semibold text-sm text-[var(--cf-red-dark)] bg-[rgba(239,68,68,0.08)] border border-[rgba(239,68,68,0.25)] hover:bg-[rgba(239,68,68,0.15)] transition-all"
            >
              Pagar mora
              {cuotasEnMora > 0 ? ` (${cuotasEnMora} cuota${cuotasEnMora === 1 ? '' : 's'})` : ''}
              {' · '}
              {formatMoney(montoEnMora)}
            </button>
          )}

          {hayMontoAlDia && montoParaPonerseAlDia !== montoEnMora && (
            <button
              onClick={() => {
                setModalAtajosCobro(false)
                abrirPagoConMonto(montoParaPonerseAlDia)
              }}
              className="w-full h-11 rounded-[12px] font-semibold text-sm text-[var(--cf-gold)] bg-[rgba(245,197,24,0.08)] border border-[rgba(245,197,24,0.3)] hover:bg-[rgba(245,197,24,0.15)] transition-all"
            >
              Ponerse al día · {formatMoney(montoParaPonerseAlDia)}
            </button>
          )}

          {/* Este atajo se queda SOLO en los modos con tabla, a propósito. Enseña
              una cifra exacta —«Pagar intereses · $12.400»— y esa cifra sólo
              existe cuando hay filas que la digan. En modo clásico el monto lo
              pacta el prestamista con cada cliente, así que el camino es abrir la
              hoja y escribirlo; inventar aquí un número sería sugerir un cobro
              que nadie acordó. El botón «Interés» de la hoja sí sale en todos. */}
          {['lineal', 'lineal_dinamico', 'solo_interes', 'saldo'].includes(prestamo?.modoInteres) && (() => {
            const interesesPend = interesCobrableAhora(prestamo)
            return interesesPend > 0 ? (
              <button
                onClick={() => {
                  setModalAtajosCobro(false)
                  setModalIntereses(true)
                }}
                className="w-full h-11 rounded-[12px] font-semibold text-sm transition-all"
                style={{ background: 'var(--cf-gold-tint)', color: 'var(--cf-gold-text)', border: '1px solid var(--cf-gold-border)' }}
              >
                Pagar intereses · {formatMoney(interesesPend)}
              </button>
            ) : null
          })()}

          <button
            onClick={() => {
              setModalAtajosCobro(false)
              /* En un abierto, el abono va a capital. Abría en «Cuota»: ahí un monto
                 de más paga primero el interés del mes que corre, y quien venía a
                 abonar no lo pidió (8 nov 2026). */
              if (esAbierto) {
                setPresetPago({ tipo: 'capital' })
                setModalPago(true)
                return
              }
              abrirPagoNormal()
            }}
            className="w-full h-11 rounded-[12px] font-semibold text-sm transition-all"
            style={{ background: 'var(--cf-green-pill-bg)', color: 'var(--cf-green-dark)', border: '1px solid var(--cf-green-pill-border)' }}
          >
            Hacer abono extraordinario
          </button>

          {/* «Abonar a capital» AL LADO, no en vez de. Créditos pete, 15 nov 2026:
              cobró el interés y no encontró por dónde meter los $100.000 de
              capital —«abono extraordinario» no le dijo que era eso—. El dueño:
              «no cambiar uno por otro porque le cambiaríamos las cosas a otras
              personas». Abre la hoja ya en Capital, en cualquier préstamo. */}
          <button
            onClick={() => {
              setModalAtajosCobro(false)
              setPresetPago({ tipo: 'capital' })
              setModalPago(true)
            }}
            className="w-full h-11 rounded-[12px] font-semibold text-sm text-[var(--cf-ink)] bg-[var(--cf-fill)] border border-[var(--cf-border)] hover:bg-[color-mix(in_srgb,var(--cf-ink)_6%,var(--cf-fill))] transition-all"
          >
            Abonar a capital
          </button>
        </div>
      </Modal>

      {/* ── T05-01 · GESTIÓN DEL PRÉSTAMO ─────────────────────────────
          Aquí había un `<Modal>` con nueve botones en mosaico de dos columnas,
          cada uno teñido de un color distinto: morado renovar, azul el plazo,
          ámbar el próximo cobro, naranja el recargo, verde el descuento. El
          color no significaba nada —no hay forma de saber por qué renovar es
          morado— y con nueve mosaicos hay que leerlos todos para encontrar uno.

          Comparado con `main`, este bloque solo había cambiado en siete sitios,
          y los siete eran renombres de variable de color. El usuario lo dijo
          exacto: «está completamente igual a como estaba antes».

          Ahora son filas agrupadas por QUÉ CAMBIA cada una —lo que se cobra,
          cuándo se cobra, o el préstamo entero— y cada fila trae SU VALOR
          ACTUAL a la derecha. Antes había que abrir «Día de cobro» para saber
          cuál era el día de cobro, y salir sin tocar nada si ya estaba bien.

          El rojo se queda para una sola fila, la de mover a perdidos: no es un
          aviso genérico, es la única acción que reconoce una pérdida. */}
      <HojaInferior
        abierta={modalGestionPrestamo}
        onCerrar={() => setModalGestionPrestamo(false)}
        titulo="Gestionar el préstamo"
        subtitulo={detalleGestion}
      >
        <MenuGestion
          cabecera={false}
          grupos={gruposGestion}
          consejo={diasMora >= 15 && cuotaDiaria > 0
            ? `Con ${diasMora} días de atraso, lo que suele funcionar es bajar la cuota antes que el recargo. Un cliente que no puede pagar ${formatMoney(Math.round(cuotaDiaria))} tampoco va a pagar ${formatMoney(Math.round(cuotaDiaria * 2))}.`
            : null}
          /* ⚠ SOLO SI LA ACCIÓN ABRE UNA HOJA CON FLECHA (DETALLES-PRESTAMOS #28).
             Días sin cobro, Sacar de perdidos, Anular y Eliminar no tienen
             flecha y la marca se quedaba puesta: la siguiente hoja abierta por
             otro camino —el buscador, un chip— salía con «←» al menú. */
          onAccion={(a) => { setModalGestionPrestamo(false); setVinoDeGestion(!a.sinVolver); a.hacer?.() }}
        />
      </HojaInferior>


      {/* Modal: confirmar mover a préstamos perdidos */}
      {/* ── T13-03 · MOVER A PERDIDOS ──────────────────────────────────────
          LA ÚNICA PANTALLA DEL SISTEMA DONDE EL DORADO NO VA EN LA ACCIÓN
          PRINCIPAL: aquí la acción destacada es «seguir cobrando» y «dar por
          perdido» queda en rojo de contorno. `PieGestion peligro` invierte los pesos.

          SE CONSERVA LA CASILLA de «registrar como dinero en riesgo», que la lámina
          no dibuja y que decide si el capital se resta de verdad o el préstamo solo
          se aparta. Y ahora su consecuencia SE VE: la fila de pérdida del bloque
          negro sale solo cuando está marcada, que es cuando de verdad hay pérdida.

          PENDIENTE-BACKEND · el motivo. La lámina dice que «alimenta la estadística
          de por qué se pierde plata», pero el endpoint solo acepta
          `{ esClavo, clavoPerdida }` y no hay columna donde guardarlo. No se dibuja:
          un selector que se mueve y no se guarda es el patrón que ya lleva ocho
          apariciones en este rediseño. */}
      {modalClavo && (() => {
        const datos = adaptarPerdidos(prestamo, null, null, null) ?? {}
        return (
          <HojaInferior
            abierta={modalClavo}
            onCerrar={cerrarHoja(setModalClavo)}
        onVolver={vinoDeGestion ? volverAGestion(setModalClavo) : undefined}
            titulo="Marcar como clavo"
            subtitulo={[
              cliente?.nombre,
              diasMora > 0 ? `${diasMora} ${diasMora === 1 ? 'día' : 'días'} sin pagar` : null,
            ].filter(Boolean).join(' · ') || null}
            accion={
              <PieGestion
                peligro
                // «Seguir cobrando» decía que un clavo ya no se cobra: se sigue cobrando.
                textoCancelar="No marcarlo"
                onCancelar={() => setModalClavo(false)}
                textoAceptar="Marcar como clavo"
                onAceptar={confirmarClavo}
                aceptando={clavoEnviando}
                error={clavoError}
              />
            }
          >
            <MoverAPerdidos
              {...datos}
              // La pérdida del mes solo si se marca: sin marcar, el préstamo se
              // aparta de los números pero el capital no se resta.
              perdidaEtiqueta={clavoPerdida ? datos.perdidaEtiqueta : null}
              perdidaValor={clavoPerdida ? datos.perdidaValor : null}
            />

            {/* La casilla, con su consecuencia escrita. Va DESPUÉS del bloque negro a
                propósito: primero se ve qué pasa, después se decide cuánto duele. */}
            <label style={{
              display: 'flex', alignItems: 'flex-start', gap: 11, flex: 'none',
              padding: '14px 16px', borderRadius: 14, cursor: 'pointer',
              background: 'var(--cf-card)', border: '1px solid var(--cf-border)',
            }}>
              <input
                type="checkbox"
                checked={clavoPerdida}
                onChange={(e) => setClavoPerdida(e.target.checked)}
                style={{ width: 18, height: 18, marginTop: 1, flex: 'none', accentColor: 'var(--cf-red)' }}
              />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 13.5, fontWeight: 700, color: 'var(--cf-ink)' }}>
                  Registrar la pérdida en tu capital
                </span>
                <span style={{ display: 'block', fontSize: 12, lineHeight: 1.45, color: 'var(--cf-ink-3)', marginTop: 3 }}>
                  Resta de tu capital lo que no ha vuelto. Sin marcar, el préstamo
                  solo sale de tus números y el capital se queda como está. En los
                  dos casos se le sigue cobrando.
                </span>
              </span>
            </label>
          </HojaInferior>
        )
      })()}

      {/* Modal: días sin cobro del préstamo */}
      <Modal
        open={modalDscPrestamo}
        onClose={() => setModalDscPrestamo(false)}
        title="Días sin cobro del préstamo"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalDscPrestamo(false)}>Cancelar</Button>
            <Button
              onClick={async () => {
                try {
                  const res = await fetch(`/api/prestamos/${id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ modo: 'diasSinCobro', diasSinCobro: dscDias }),
                  })
                  const data = await res.json().catch(() => ({}))
                  if (!res.ok) { setErrorAccion(data.error || 'No se pudieron guardar los días sin cobro.'); return }
                  setModalDscPrestamo(false)
                  setVinoDeGestion(false)
                  // La mora y el próximo cobro cambian con los días: se vuelven a pedir.
                  await fetchPrestamo({ soft: true })
                } catch { setErrorAccion('No se pudieron guardar los días sin cobro. Revisa la conexión.') }
              }}
            >
              Guardar
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-[var(--cf-ink-2)] leading-snug">
            Este préstamo no generará mora en los días seleccionados. Vacío = hereda la configuración del cliente, ruta u organización.
          </p>
          <DiasSinCobroSelector value={dscDias} onChange={setDscDias} />
          {dscDias.length > 0 && (
            <button
              onClick={() => setDscDias([])}
              className="text-xs text-[var(--cf-ink-3)] hover:text-[var(--cf-ink)] transition-colors"
            >
              Limpiar (heredar de cliente/ruta/org)
            </button>
          )}
        </div>
      </Modal>

      {/* Modal de pago */}
      <RegistrarPago
        prestamoId={id}
        cuotaDiaria={cuotaDiaria}
        saldoPendiente={saldoPendiente}
        open={modalPago}
        onClose={() => {
          setModalPago(false)
          setPresetPago(null)
          setReciboDe(null)
        }}
        reciboDe={reciboDe}
        onSuccess={handlePagoExito}
        cliente={cliente}
        prestamo={prestamo}
        rutaNav={rutaNav}
        presetPago={presetPago}
        // ── LOS DOS ATAJOS NUEVOS ──
        // Sustituyen a «Mitad» y «Todo». «Mitad» era la mitad del SALDO —con
        // cuota $17.334 y saldo $553.658 escribía $276.829, que no se cobra en
        // ninguna visita— y «Todo» ponía el saldo entero, con TODO el interés
        // futuro dentro, cuando el sistema sabe perdonarlo.
        //
        // Los dos datos ya vivían en esta página; solo no llegaban al modal.
        montoAlDia={montoParaPonerseAlDia}
        cuotaQueToca={prestamo?.cuotaQueToca ?? null}
        cancelarHoy={hayCierre ? Math.round(cierre.restanteHoy ?? 0) : 0}
        onCancelarHoy={puedeAplicarDescuentos ? () => { setModalPago(false); abrirLiquidacion() } : null}
      />

      {/* ── RECARGO Y DESCUENTO, EN SU HOJA ──
          Abrian `RegistrarPago` con `tabInicial`, o sea el formulario ANTERIOR
          de 1.315 lineas: se pulsaba una fila del menu rediseñado y encima
          aparecia la pantalla vieja. El usuario lo describio exacto: «cuando se
          le dan las opciones como abonar a intereses o descuentos, recargos, se
          pone el otro modal».

          Las hojas ya estaban construidas y cotejadas en Gestion.jsx, sin
          montar. Lo unico que hacia falta era enchufarlas — el contrato con la
          API es el mismo POST /pagos con `tipo` y `nota`. */}
      <FinanciarSaldo
        abierta={modalFinanciar}
        onCerrar={() => { setModalFinanciar(false); setVinoDeGestion(false) }}
        onVolver={vinoDeGestion ? () => { setModalFinanciar(false); setVinoDeGestion(false); setModalGestionPrestamo(true) } : undefined}
        prestamoId={id}
        clienteNombre={cliente?.nombre}
        deuda={Math.round(minimoRenovacion || 0)}
        frecuencia={frecuencia}
        diasPlazoAntes={diasPlazo}
        formatMoney={formatMoney}
      />

      <HojaInferior
        abierta={modalRecargo}
        onCerrar={() => { setModalRecargo(false); setVinoDeGestion(false); setAjusteMonto(''); setAjusteNota('') }}
        onVolver={vinoDeGestion ? () => { setModalRecargo(false); setAjusteMonto(''); setAjusteNota(''); setVinoDeGestion(false); setModalGestionPrestamo(true) } : undefined}
        titulo="Recargo por mora"
        subtitulo={cliente?.nombre}
        accion={
          <PieGestion
            onCancelar={() => { setModalRecargo(false); setAjusteMonto(''); setAjusteNota('') }}
            onAceptar={() => aplicarAjuste('recargo')}
            textoAceptar={ajusteNum > 0 ? `Aplicar ${formatMoney(ajusteNum)}` : 'Aplicar'}
            cifra={ajusteNum > 0 ? formatMoney(ajusteNum) : null}
            deslizar
            deshabilitado={!(ajusteNum > 0) || !ajusteNota.trim() || ajustando}
            aceptando={ajustando}
            error={ajusteError}
          />
        }
      >
        <Recargo
          monto={verAjuste(ajusteMonto)}
          onMonto={(v) => setAjusteMonto(leerAjuste(v))}
          atajos={atajosAjuste}
          atajoActivo={atajosAjuste.find((a) => a.monto === ajusteNum)?.id ?? null}
          onAtajo={(a) => fijarAjuste(String(a.monto))}
          modo={recargoModo}
          onModo={(m) => { setRecargoModo(m); if (m === 'porcentaje' && recargoPctNum > 0) fijarRecargoPct(recargoPct) }}
          porcentaje={recargoPct}
          onPorcentaje={fijarRecargoPct}
          atajosPorcentaje={atajosPct}
          porcentajeActivo={atajosPct.find((a) => a.valor === recargoPctNum)?.id ?? null}
          onAtajoPorcentaje={(a) => fijarRecargoPct(a.valor)}
          equivale={recargoEquivale}
          motivo={ajusteNota}
          onMotivo={setAjusteNota}
          {...(adaptarRecargo({ saldoPendiente, cuotaDiaria, ...(prestamo ?? {}) }, ajusteNum) ?? {})}
        />
      </HojaInferior>

      <HojaInferior
        abierta={modalDescuento}
        onCerrar={() => { setModalDescuento(false); setVinoDeGestion(false); setAjusteMonto(''); setAjusteNota('') }}
        onVolver={vinoDeGestion ? () => { setModalDescuento(false); setAjusteMonto(''); setAjusteNota(''); setVinoDeGestion(false); setModalGestionPrestamo(true) } : undefined}
        titulo="Descuento"
        subtitulo={cliente?.nombre}
        accion={
          <PieGestion
            onCancelar={() => { setModalDescuento(false); setAjusteMonto(''); setAjusteNota('') }}
            onAceptar={() => aplicarAjuste('descuento')}
            textoAceptar={ajusteNum > 0 ? `Perdonar ${formatMoney(ajusteNum)}` : 'Perdonar'}
            cifra={ajusteNum > 0 ? formatMoney(ajusteNum) : null}
            deslizar
            deshabilitado={!(ajusteNum > 0) || !ajusteNota.trim() || ajustando}
            aceptando={ajustando}
            error={ajusteError}
          />
        }
      >
        <Descuento
          monto={verAjuste(ajusteMonto)}
          onMonto={(v) => setAjusteMonto(leerAjuste(v))}
          atajos={atajosAjuste}
          atajoActivo={atajosAjuste.find((a) => a.monto === ajusteNum)?.id ?? null}
          onAtajo={(a) => fijarAjuste(String(a.monto))}
          motivo={ajusteNota}
          onMotivo={setAjusteNota}
          {...(adaptarDescuento({ saldoPendiente, cuotaDiaria, ...(prestamo ?? {}) }, ajusteNum) ?? {})}
        />
      </HojaInferior>

      {/* -- PAGAR INTERESES, EN SU HOJA --
          Era el ULTIMO camino que saltaba al formulario de 1.315 lineas: se
          pulsaba «Pagar intereses · $X» en el menu rediseñado y encima aparecia
          la pantalla anterior entera, con sus siete pestañas, para escribir un
          numero que la propia pantalla ya sabia.

          Aqui viene con el monto puesto y lo unico que queda es confirmar. El
          contrato con la API es el mismo: POST /pagos con `tipo: 'intereses'`. */}
      <HojaInferior
        abierta={modalIntereses}
        onCerrar={() => { setModalIntereses(false); setInteresError('') }}
        titulo="Pagar los intereses"
        subtitulo={cliente?.nombre}
        accion={
          <PieGestion
            onCancelar={() => { setModalIntereses(false); setInteresError('') }}
            onAceptar={pagarIntereses}
            textoAceptar={interesMonto > 0 ? `Cobrar ${formatMoney(interesMonto)}` : 'Cobrar'}
            cifra={interesMonto > 0 ? formatMoney(interesMonto) : null}
            deslizar
            deshabilitado={!(interesMonto > 0) || pagandoInteres}
            aceptando={pagandoInteres}
            error={interesError}
          />
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '2px 0 6px' }}>
          <div style={{
            background: '#15161A', borderRadius: 'var(--cf-r-card)', padding: '18px 20px',
            display: 'flex', flexDirection: 'column', gap: 5, flex: 'none',
          }}>
            <span style={{
              fontSize: 10, fontWeight: 700, letterSpacing: '.1em',
              textTransform: 'uppercase', color: '#A3A8B2',
            }}>{/* La cifra es `interesCobrableAhora`, que suma también la próxima
                 cuota aunque no haya vencido (y en un abierto, el período en
                 curso): «vencido» no era verdad (DETALLES-PRESTAMOS #26). */}
              Interés que puede pagar hoy</span>
            <span className="cf-fig" style={{
              fontFamily: 'var(--font-space-grotesk), system-ui',
              fontSize: 30, fontWeight: 600, letterSpacing: '-.03em', color: '#F5B824',
            }}>{formatMoney(interesMonto)}</span>
          </div>

          {/* QUE HACE Y QUE NO. Pagar interes SI baja el saldo —es menos plata
              por pagar en total— pero NO baja el capital, que es sobre lo que
              corre el interes del mes siguiente. Sin decirlo, se cobra tres
              meses seguidos y el capital sigue clavado, y parece un fallo. */}
          <p style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--cf-ink-2)', margin: 0 }}>
            Cubre el interés que ya corrió. <strong>El capital no baja</strong>
            {prestamo?.capitalRestante > 0
              ? `: sigue en ${formatMoney(Math.round(prestamo.capitalRestante))}, y ${PROXIMO_PERIODO[frecuencia] ?? 'el próximo período'} vuelve a generar interés.`
              : ` — ${PROXIMO_PERIODO[frecuencia] ?? 'el próximo período'} vuelve a generar interés.`}
          </p>

          <MetodoPagoSelector
            metodosPago={metodosPagoOrg}
            value={interesMetodo}
            onSelect={(v) => setInteresMetodo(v)}
          />
        </div>
      </HojaInferior>

      {/* Modal: Liquidación anticipada (cierre por pago total antes del plazo) */}
      {/* ── T19-04 · CERRAR ANTICIPADO ─────────────────────────────────────
          El cliente paga todo hoy. Solo se cobra capital más el interés de lo que ya
          corrió; el interés futuro se perdona.

          LAS TRES OPCIONES SON LAS QUE EL MODELO CALCULA, no las de la lámina. La
          lámina dice «solo el capital que debe», y esa cifra lleva interés devengado
          dentro: ponerle ese nombre sería mentir sobre plata en la pantalla donde se
          cierra un préstamo. Se enseñan prorrateado por días, mes completo y todo lo
          pactado, de la que más perdona a la que menos, y cada una dice cuánto
          perdona. Ver la nota de `adaptarCerrar`.

          SE CONSERVA el motivo obligatorio y el monto editable, que es lo que
          permite «un punto medio» de la lámina sin inventar una cuarta modalidad. */}
      {modalLiquidacion && (() => {
        const comp = adaptarCerrar(liqData)
        // «Recibes» y «dejas de ganar» siguen al MONTO de la hoja, también al
        // tecleado a mano: con la cifra de la modalidad, la hoja decía recibir
        // una plata y se cobraba otra (DETALLES-PRESTAMOS #8).
        const resumen = resumenCerrar(liqData, liqModalidad, undefined, Math.round(liqMonto || 0)) ?? {}
        const bajoElPiso = liqData && Math.round(liqMonto || 0) < pisoDelCierre
        // Cuando el dueño teclea un monto propio, ninguna de las tres queda marcada:
        // marcar una que no coincide con la cifra sería decirle que eligió algo que no
        // eligió.
        const coincide = comp?.opciones.find((o) => o.monto === Math.round(liqMonto || 0))
        return (
          <HojaInferior
            abierta={modalLiquidacion}
            onCerrar={cerrarHoja(setModalLiquidacion)}
        onVolver={vinoDeGestion ? volverAGestion(setModalLiquidacion) : undefined}
            titulo="Quiere pagar todo hoy"
            subtitulo={[
              cliente?.nombre,
              cuotasPendientes > 0 ? `le faltan ${cuotasPendientes} cuotas` : null,
            ].filter(Boolean).join(' · ') || null}
            accion={
              <PieGestion
                onCancelar={() => setModalLiquidacion(false)}
                onAceptar={confirmarLiquidacion}
                textoAceptar={liqMonto > 0 ? `Cerrar por ${formatMoney(Math.round(liqMonto))}` : 'Cerrar'}
                cifra={liqMonto > 0 ? formatMoney(Math.round(liqMonto)) : null}
                deslizar
                aceptando={liqEnviando}
                deshabilitado={liqMonto < 0 || bajoElPiso || !liqNota.trim()}
                error={liqError || (bajoElPiso
                  ? `Tiene que ser al menos el capital que falta: ${formatMoney(pisoDelCierre)}. Para perdonar capital usa Descuento.`
                  : (liqMotivoTocado && !liqNota.trim() && liqMonto > 0 ? 'Escribe el motivo: queda en el historial.' : null))}
              />
            }
          >
            {/* ⚠ EL HUECO MIDE LO QUE VA A LLEGAR. Con un «Calculando…» de una
                línea la hoja abría a 395px y a los 400 ms saltaba a 784: se
                duplicaba en la cara del que la estaba mirando. Las cuatro
                piezas y sus altos están medidos en el DOM con los datos ya
                puestos (167 · 201 · 75 · 75), que es la única forma de que al
                cargar no salte nada. Ver `Cargando.jsx`, que dice lo mismo. */}
            {liqCargando && (
              <>
                <Skeleton className="h-[167px] w-full rounded-[14px]" />
                <Skeleton className="h-[201px] w-full rounded-[14px]" />
                <Skeleton className="h-[75px] w-full rounded-[14px]" />
                <Skeleton className="h-[75px] w-full rounded-[14px]" />
              </>
            )}

            {/* El aviso de cálculo APROXIMADO. Va arriba y en ámbar: cerrar por una
                cifra aproximada sin avisar es cómo se generan las discusiones que
                acaban en el préstamo reabierto. */}
            {comp?.aproximado && (
              <div style={{
                flex: 'none', display: 'flex', gap: 11, alignItems: 'flex-start',
                padding: '13px 16px', borderRadius: 14,
                background: 'var(--cf-gold-bg)', border: '1px solid var(--cf-gold-border)',
              }}>
                <span style={{ fontSize: 12.5, lineHeight: 1.5, color: 'var(--cf-gold-text-2)' }}>
                  Este préstamo es modo <strong>{comp.modo}</strong>: el cálculo es
                  aproximado. Ajusta el monto a lo que pactaste.
                </span>
              </div>
            )}

            {comp && (
              <CerrarAnticipado
                opciones={comp.opciones}
                opcion={coincide?.id ?? null}
                onOpcion={(o) => {
                  if (o.monto == null) return
                  // «todo lo pactado» no es una modalidad del cálculo: es el saldo tal
                  // cual. Se guarda la modalidad más cercana para que el servidor no
                  // reciba un valor que no conoce.
                  if (o.id !== 'todo') setLiqModalidad(o.id)
                  setLiqTecleado(null); setLiqMonto(o.monto)
                }}
                {...resumen}
              />
            )}

            {/* El monto a mano, que es «un punto medio» de la lámina. Y el motivo,
                obligatorio, que ya lo era. */}
            <label style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 'none' }}>
              <span style={{
                fontSize: 10, fontWeight: 700, letterSpacing: '.1em',
                textTransform: 'uppercase', color: 'var(--cf-ink-3)',
              }}>O pon el monto que pactaste</span>
              <input
                type="text" inputMode="decimal"
                value={liqTecleado != null ? montoParaMostrar(liqTecleado, undefined) : (liqMonto ? montoParaMostrarConModo(String(Math.round(liqMonto)), modoAbreviado, undefined) : '')}
                onChange={(e) => {
                  const crudo = montoCrudo(e.target.value)
                  setLiqTecleado(crudo)
                  setLiqMonto(Number(montoCrudoConModo(crudo, modoAbreviado)) || 0)
                }}
                style={{
                  height: 52, padding: '0 16px', borderRadius: 14, width: '100%',
                  background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
                  font: 'inherit', fontSize: 16, color: 'var(--cf-ink)', outline: 'none',
                }}
              />
            </label>

            {Math.round(liqMonto || 0) > 0 && (
              <MetodoPagoSelector
                metodosPago={metodosPagoOrg}
                value={liqMetodo}
                onSelect={(v) => setLiqMetodo(v)}
              />
            )}

            <label style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 'none' }}>
              <span style={{
                fontSize: 10, fontWeight: 700, letterSpacing: '.1em',
                textTransform: 'uppercase', color: 'var(--cf-ink-3)',
              }}>Motivo (obligatorio: queda en el historial)</span>
              <input
                value={liqNota}
                onChange={(e) => setLiqNota(e.target.value)}
                onBlur={() => setLiqMotivoTocado(true)}
                placeholder="Pago anticipado pactado"
                style={{
                  height: 52, padding: '0 16px', borderRadius: 14, width: '100%',
                  background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
                  font: 'inherit', fontSize: 16, color: 'var(--cf-ink)', outline: 'none',
                }}
              />
            </label>
          </HojaInferior>
        )
      })()}

      {/* Modal de renovación */}
      <RenovarPrestamo
        prestamoId={id}
        saldoPendiente={saldoPendiente}
        minimoRenovacion={minimoRenovacion}
        interesVencidoRenovacion={prestamo?.interesVencidoRenovacion ?? 0}
        prestamoAnterior={{ interesPorMes, tasaInteres, diasPlazo, frecuencia, modoInteres, cuotaDiaria, montoPrestado, interesAdelantado }}
        clienteNombre={cliente?.nombre}
        montoMaximoPrestamo={cliente?.montoMaximoPrestamo}
        // Ya estaban cargadas para la hoja de pago; sin pasarlas, la renovación
        // no puede decir por dónde entregó y todo se cuenta como efectivo.
        metodosPago={metodosPagoOrg}
        montoInicial={montoSugeridoRenovar}
        open={modalRenovar}
        onClose={cerrarHoja(setModalRenovar)}
        onVolver={vinoDeGestion ? volverAGestion(setModalRenovar) : undefined}
      />

      {/* La MISMA hoja, con la otra pregunta: cambiar el modo es renovar por el
          mismo capital. Dos instancias y no una con un flag porque cada una
          tiene su propio estado de formulario, y compartirlo dejaría el total
          de una metido en la otra. */}
      <RenovarPrestamo
        prestamoId={id}
        saldoPendiente={saldoPendiente}
        minimoRenovacion={minimoRenovacion}
        interesVencidoRenovacion={prestamo?.interesVencidoRenovacion ?? 0}
        prestamoAnterior={{ interesPorMes, tasaInteres, diasPlazo, frecuencia, modoInteres, cuotaDiaria, montoPrestado, interesAdelantado }}
        clienteNombre={cliente?.nombre}
        montoMaximoPrestamo={cliente?.montoMaximoPrestamo}
        metodosPago={metodosPagoOrg}
        soloModo
        open={modalCambiarModo}
        onClose={cerrarHoja(setModalCambiarModo)}
        onVolver={vinoDeGestion ? volverAGestion(setModalCambiarModo) : undefined}
      />

      {/* Modal de modificar plazo */}
      <ModificarPlazo
        prestamoId={id}
        prestamo={prestamo}
        open={modalPlazo}
        onClose={cerrarHoja(setModalPlazo)}
        onVolver={vinoDeGestion ? volverAGestion(setModalPlazo) : undefined}
        onSuccess={fetchPrestamo}
      />

      {/* Modal de dia de cobro */}
      <EditarDiaCobro
        prestamoId={id}
        prestamo={prestamo}
        open={modalDiaCobro}
        onClose={cerrarHoja(setModalDiaCobro)}
        onVolver={vinoDeGestion ? volverAGestion(setModalDiaCobro) : undefined}
        onSuccess={fetchPrestamo}
      />

      <EditarProximoCobro
        prestamoId={id}
        prestamo={prestamo}
        open={modalProximoCobro}
        onClose={cerrarHoja(setModalProximoCobro)}
        onVolver={vinoDeGestion ? volverAGestion(setModalProximoCobro) : undefined}
        onSuccess={fetchPrestamo}
      />

      {/* Modal editar préstamo */}
      <EditarPrestamo
        prestamo={prestamo}
        modoInicial={modoPedido || undefined}
        open={modalEditar || Boolean(modoPedido)}
        onClose={() => {
          setModalEditar(false)
          setVinoDeGestion(false)
          // Y se limpia el parametro: si se queda, cerrar el modal y volver atras
          // lo vuelve a abrir, y el dueño no puede salir de la pantalla.
          if (modoPedido) router.replace(`/prestamos/${prestamo?.id}`)
        }}
        /* ⚠ SOLO SI SE ABRIÓ DESDE EL MENÚ. Esta hoja también se abre por un
           parámetro de la URL (`modoPedido`), y ahí no hay menú al que volver. */
        onVolver={vinoDeGestion && !modoPedido ? volverAGestion(setModalEditar) : undefined}
        onSuccess={() => {
          setModalEditar(false)
          if (modoPedido) router.replace(`/prestamos/${prestamo?.id}`)
          fetchPrestamo()
        }}
        socios={sociosLista}
      />

      {/* Modal selector de plantillas WhatsApp (boton circular del header) */}
      <HojaWhatsApp
        open={modalWA}
        onClose={() => { setModalWA(false); setWaSugerida(null); setWaPago(null) }}
        cliente={cliente}
        prestamo={prestamo}
        orgNombre={orgNombre}
        ocultarSaldo={ocultarSaldoWA}
        organizationId={session?.user?.organizationId}
        camposRecibo={camposRecibo}
        preselectedTemplateId={waSugerida}
        pago={waPago}
      />

      <Modal open={confirmRechazo} onClose={() => !rechazando && setConfirmRechazo(false)} title="Rechazar el préstamo" size="sm">
        <div className="space-y-4">
          <p className="text-sm leading-relaxed" style={{ color: 'var(--cf-ink-2)' }}>
            Se borra la solicitud de {formatMoney(montoPrestado)} para {cliente?.nombre ?? 'el cliente'}. No sale plata:
            todavía no se había entregado. {creadoPor?.nombre ?? 'El cobrador'} recibe el aviso con el motivo.
          </p>
          <label className="block">
            <span className="block text-sm font-semibold mb-1.5" style={{ color: 'var(--cf-ink-2)' }}>Motivo (se le envía al cobrador)</span>
            <textarea value={motivoRechazo} onChange={(e) => setMotivoRechazo(e.target.value)} rows={3} maxLength={300}
              placeholder="Ej.: el cliente ya tiene un préstamo atrasado"
              className="w-full rounded-[12px] px-3 py-2.5 text-base"
              style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink)' }} />
          </label>
          {errorAccion && <p className="text-sm font-semibold" style={{ color: 'var(--cf-red-dark)' }}>{errorAccion}</p>}
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" size="sm" disabled={rechazando} onClick={() => setConfirmRechazo(false)}>Volver</Button>
            <Button variant="danger" size="sm" loading={rechazando} onClick={async () => {
              setRechazando(true)
              setErrorAccion('')
              try {
                const res = await fetch(`/api/prestamos/${id}/rechazar`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ motivo: motivoRechazo.trim() || undefined }),
                })
                if (!res.ok) { const d = await res.json().catch(() => ({})); setErrorAccion(d.error || 'No se pudo rechazar.'); return }
                setConfirmRechazo(false)
                router.push('/prestamos')
              } catch { setErrorAccion('No se pudo rechazar. Revisa la conexión.') }
              finally { setRechazando(false) }
            }}>Rechazar</Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        open={!!confirmAnularPago}
        title="Anular pago"
        message={confirmAnularPago ? `¿Anular pago de ${formatMoney(confirmAnularPago.monto)}?` : ''}
        confirmLabel="Anular"
        confirmColor="red"
        onConfirm={async () => {
          const { pagoId } = confirmAnularPago
          setConfirmAnularPago(null)
          setAnulando(pagoId)
          try {
            const res = await fetch(`/api/pagos/${pagoId}`, { method: 'DELETE' })
            // El servidor dice POR QUÉ no se anula (un abono a capital más
            // reciente, uno viejo sin foto…): taparlo con un «no se pudo» deja
            // a la persona sin saber qué hacer.
            if (!res.ok) {
              const d = await res.json().catch(() => ({}))
              setErrorAccion(d.error || 'No se pudo anular el pago.')
              return
            }
            await fetchPrestamo({ soft: true })
          } catch {
            setErrorAccion('No se pudo anular el pago. Revisa la conexión.')
          } finally {
            setAnulando(null)
          }
        }}
        onCancel={() => setConfirmAnularPago(null)}
      />
    </div>
  )
}

/** La tarjeta de «qué hago con este cobro». Los botones que recibe son los de
 *  siempre (traen `w-full`/`flex-1`): aquí solo se les da una caja del ancho de un
 *  botón para que no se estiren de lado a lado en el computador. */
function AccionesDelCobro({ titulo, detalle, children }) {
  const botones = Array.isArray(children) ? children.filter(Boolean) : [children].filter(Boolean)
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[16px] border border-[var(--cf-border)] bg-[var(--cf-card)] px-4 py-3">
      <div className="flex items-center gap-3 min-w-0 flex-1 basis-[220px]">
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-full shrink-0" style={{ background: 'color-mix(in srgb, var(--cf-green) 14%, transparent)', color: 'var(--cf-green-dark)' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </span>
        <span className="min-w-0 flex flex-col">
          <span className="text-[14px] font-bold text-[var(--cf-ink)] leading-tight">{titulo}</span>
          {detalle && <span className="cf-num text-[13px] text-[var(--cf-ink-3)] leading-tight mt-0.5">{detalle}</span>}
        </span>
      </div>
      {/* ⚠ EN EL TELÉFONO «IMPRIMIR» SE SALÍA DE LA CAJA Y EL ICONO DE WHATSAPP
          SE QUEDABA DIMINUTO (el dueño, 20 sep 2026). Los tres botones traen su
          relleno de botón suelto (`px-4`) y `min-width: auto`: en 340px no caben,
          así que el último desbordaba y el SVG —que sí puede encogerse— pagaba
          la diferencia. Aquí dentro: pueden encogerse, llevan menos relleno y el
          icono NO se encoge. `w-full` para que la fila nunca pase del ancho de
          la tarjeta. */}
      <div className="flex gap-2 w-full min-w-0 lg:w-[430px] lg:flex-none">
        {botones.map((b, i) => (
          <div key={i} className="flex-1 min-w-0 flex [&>button]:min-w-0 [&>button]:w-full [&>button]:px-2 [&>button]:gap-1.5 [&>button]:text-[13px] [&_svg]:shrink-0 [&_svg]:w-[17px] [&_svg]:h-[17px]">{b}</div>
        ))}
      </div>
    </div>
  )
}

function BotonAbrirRecibo({ onClick, label = 'Imprimir', small }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'flex items-center justify-center gap-2 rounded-[12px] font-medium transition-all cursor-pointer w-full',
        'bg-[var(--cf-surface)] border border-[var(--cf-border)] text-[var(--cf-ink-3)] hover:text-[var(--cf-ink)] hover:border-[var(--cf-gold)]',
        small ? 'px-3 h-8 text-xs' : 'px-4 h-10 text-sm',
      ].join(' ')}
    >
      <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
      {label}
    </button>
  )
}

function ModalCamposRecibo({ tipo, pago, cliente, prestamo, orgNombre, ocultarSaldo, campos, camposOrg, usandoOrg, guardando, onSave, onClose, esOwner }) {
  const [camposLocal, setCamposLocal] = useState(campos)
  const [dirty, setDirty] = useState(false)

  const guardarYCerrar = () => {
    if (dirty) onSave(camposLocal)
  }

  const handleChange = (next) => {
    setCamposLocal(next)
    setDirty(true)
    onSave(next)
  }

  const tituloModal = tipo === 'historial' ? 'Imprimir estado de cuenta' : 'Imprimir comprobante'

  return (
    <Modal open onClose={() => { guardarYCerrar(); onClose() }} title={tituloModal}>
      <div className="space-y-4">
        {esOwner && (
          <ChecklistCamposRecibo campos={camposLocal} onChange={handleChange} />
        )}

        <div className="pt-2 border-t border-[var(--cf-border)] flex gap-2">
          {tipo !== 'historial' && (
            <BotonCompartirRecibo
              cliente={cliente}
              prestamo={prestamo}
              pago={pago}
              orgNombre={orgNombre}
              camposRecibo={camposLocal}
              label="Compartir"
            />
          )}
          <BotonImprimirRecibo
            tipo={tipo === 'historial' ? 'historial' : 'recibo'}
            label={tipo === 'historial' ? 'Imprimir estado de cuenta' : 'Imprimir comprobante'}
            cliente={cliente}
            prestamo={prestamo}
            pago={pago}
            orgNombre={orgNombre}
            camposRecibo={camposLocal}
          />
        </div>
      </div>
    </Modal>
  )
}
