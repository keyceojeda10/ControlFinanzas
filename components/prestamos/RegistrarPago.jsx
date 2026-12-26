'use client'
// components/prestamos/RegistrarPago.jsx - Modal de registro de pago

import PreguntaMontoRaro from '@/components/cf/PreguntaMontoRaro'
import { camposDePregunta, cobroRaro } from '@/lib/dinero/monto-raro'
import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useCountry } from '@/hooks/useCountry'
import { useAuth }    from '@/hooks/useAuth'
import PreguntaPagoAnulado from '@/components/prestamos/PreguntaPagoAnulado'
import { pedirEnlaceTarjeta, pagoLlevaEnlace, useEnlaceTarjeta } from '@/lib/tarjeta/pedir-enlace'
import { useRouter }   from 'next/navigation'
import { Modal }       from '@/components/ui/Modal'
import { Button }      from '@/components/ui/Button'
import { Input }       from '@/components/ui/Input'
import BotonImprimirRecibo  from '@/components/ui/BotonImprimirRecibo'
import BotonCompartirRecibo from '@/components/ui/BotonCompartirRecibo'
import HojaWhatsApp from '@/components/whatsapp/HojaWhatsApp'
import { ChecklistCamposRecibo, getDefaultCampos } from '@/components/recibos/CamposReciboEditor'
import { generarTextoPlantilla } from '@/lib/whatsapp-plantillas'
import { formatearTelefono, abrirWhatsApp } from '@/lib/whatsapp'
import MoneyInput           from '@/components/ui/MoneyInput'
import MetodoPagoSelector   from '@/components/pagos/MetodoPagoSelector'
import HojaInferior        from '@/components/cf/HojaInferior'
import RegistrarCobro, { PieRegistrarCobro } from '@/components/pantallas/RegistrarCobro'
import AbonoPorDias from '@/components/pantallas/AbonoPorDias'
// El comprobante del rediseño, el mismo que ya salía en el cobro desde la ruta.
import { Recibo, CAPA_RECIBO } from '@/components/pantallas/Recibo'
import { imprimirRecibo } from '@/lib/recibo-acciones'
import HojaReciboPrevio from '@/components/recibos/HojaReciboPrevio'
import { dibujarRecibo } from '@/components/ui/BotonCompartirRecibo'
import { saldoAntesDeEstePago } from '@/lib/recibo-derivados'
import { entraAlFajo } from '@/lib/dinero/cuentas'
import { alDiaTrasCobro, fechaCortaDe } from '@/lib/adaptadores/cobros'
import { interesQueAhorraUnAbono } from '@/lib/dinero/abono-capital'
import { efectoDelPago } from '@/lib/dinero/saldo-tras-cada-pago'
import { cargarDiaCobrado } from '@/lib/dia-cobrado'
import { getPlataformaInfo } from '@/components/ui/LogoPlataforma'
import { formatFechaCobroRelativa, siguientePeriodo, calcularProximoCobro, interesCobrableAhora, esAbiertoConDevengo, periodoEnCursoAbierto, calcularCapitalRestante, tieneTablaAmortizacion, interesDeUnCobroAbierto } from '@/lib/calculos'
import { FilaInterruptor } from '@/components/cf/primitivos2'
import {
  adaptarDespuesDelPago, atajosDeMonto, mediosParaHoja, medioAGuardar,
  montoCrudo, montoParaMostrar, montoCrudoConModo, montoParaMostrarConModo,
} from '@/lib/adaptadores/pago'
import { Recargo, Descuento, PieGestion } from '@/components/pantallas/Gestion'
import {
  adaptarRecargo, atajosDeRecargo, adaptarDescuento, atajosDeDescuento,
} from '@/lib/adaptadores/gestion'
import { elInteresSubeLaDeuda }                            from '@/lib/dinero/modos'
import { interesQueCompraUnPeriodo }                      from '@/lib/dinero/interes-periodo'
import { guardarPagoPendiente, actualizarPrestamoOffline }  from '@/lib/offline'
import { nuevaClaveCobro } from '@/lib/pagos-sin-senal'
import { obtenerCoordsRapido, calentarCoords, completarUbicacionDelPago } from '@/lib/geo'
import AvisoUbicacion from '@/components/cf/AvisoUbicacion'
import { conPantalla } from '@/components/cf/Procesando'

import { frenteACuotaDe, cuotaDeReferencia, comoFueElPago } from '@/lib/dinero/cuota-de-referencia'

// En un abierto el interés es de cada período de su frecuencia, no siempre del
// mes (DETALLES-PRESTAMOS #5 y #26).
const PERIODO_DEL = { diario: 'día', semanal: 'la semana', quincenal: 'la quincena', mensual: 'mes' }

/* ── PAGA DE MÁS: QUÉ PASA CON LO DE MÁS ─────────────────────────────────────
   El aviso del excedente solo vivía en el formulario viejo; la hoja nueva —el
   camino de casi todos los cobros— decía «paga $Y de más» y nada más. En Globo
   eso adelanta INTERESES y el capital no baja, y nadie lo podía saber
   (DETALLES-PRESTAMOS #34). Aquí se dice por modo, y si lo que quería era bajar
   el capital, a un toque. En el dinámico lo de más ya baja el capital. */
/* «para mañana», «para hoy» o «para el jue 22 oct»: la fecha relativa viene
   con mayúscula porque se usa sola en las tarjetas (DETALLES-PRESTAMOS #65). */
function paraCuando(cuando) {
  if (cuando === 'Mañana') return 'mañana'
  if (cuando === 'Hoy') return 'hoy'
  return `el ${cuando}`
}

function notaDePagoDeMas(modo, cuota, deMas, onACapital, formatMoney, { alDia = false, abierto = false } = {}) {
  /* En un abierto lo que pasa del interés es capital (lib/dinero/recorrido-abierto.js):
     la frase del Globo con plazo —«el capital no baja»— le decía lo contrario
     al reparto que la hoja pinta justo debajo. */
  if (abierto) {
    return {
      tono: 'extra',
      texto: `${alDia ? 'Para quedar al día eran' : 'Le tocaba'} ${formatMoney(cuota)}: los ${formatMoney(deMas)} de más bajan el capital.`,
      accion: null,
    }
  }
  const que = modo === 'solo_interes'
    ? 'Eso adelanta los intereses de las próximas cuotas: el capital no baja.'
    : modo === 'lineal_dinamico'
      ? 'Eso baja el capital.'
      : 'Eso adelanta las próximas cuotas: no perdona interés.'
  return {
    tono: 'extra',
    texto: `${alDia ? 'Para quedar al día eran' : 'Le tocaba'} ${formatMoney(cuota)}: paga ${formatMoney(deMas)} de más. ${que}`,
    accion: onACapital && modo !== 'lineal_dinamico' ? { texto: 'Cambiar a abono a capital', onPulsar: onACapital } : null,
  }
}

export default function RegistrarPago({
  prestamoId, cuotaDiaria, saldoPendiente,
  open, onClose, onSuccess,
  cliente, prestamo, rutaNav,
  presetPago,
  // reciboDe: { pago, prestamo } — un pago que YA registró otra hoja de la ficha
  // («Pagar los intereses», «Cerrar anticipado»). Se abre directo en el
  // comprobante: esas hojas cobraban y solo se cerraban, sin decir nada.
  reciboDe = null,
  // tabInicial: 'pago' (default) | 'capital' | 'recargo' | 'descuento'
  // Cuando se abre desde botones "Recargo" / "Descuento" / "Abono a capital".
  tabInicial = 'pago',
  montoAlDia = 0,
  cancelarHoy = 0,
  /* ⚠ «CANCELAR HOY» ES CERRAR EL PRÉSTAMO, NO UNA CIFRA. El atajo ponía el
     monto rebajado y mandaba un cobro normal: no perdonaba nada, el préstamo
     seguía activo con el interés «perdonado» como saldo, y lo podía usar quien
     no tiene permiso de descuentos (DETALLES-PRESTAMOS #1). Ahora abre la hoja
     de cerrar anticipado, que es la que liquida. Sin esto, el atajo no sale. */
  onCancelarHoy = null,
  /* La cuota que toca ahora, del servidor (`calcularCuotaQueToca`): cuenta lo
     que ya se adelantó de ella. La ficha la trae; si no llega, la hoja la pide
     al abrirse (ver abajo). Soporte del 12 oct 2026. */
  cuotaQueToca,
}) {
  const router = useRouter()
  const { formatMoney } = useCountry()
  const { puedeAplicarDescuentos, puedeGestionarPrestamos, orgNombre, ocultarSaldoWA, organizationId, camposRecibo: camposReciboOrg, modoAbreviado, reciboCliente } = useAuth()

  // ── EL MODO ABREVIADO, EN LA HOJA NUEVA ──
  // Se escribe en miles: «40» son $40.000. `MoneyInput` lo hace desde siempre,
  // pero el rediseño puso aquí un campo propio y la conversión se perdió sin
  // avisar: el modo seguía encendido en configuración y no hacía nada. Lo
  // reportó un cobrador creyendo que se le había desactivado solo.
  const camposRecibo = (Array.isArray(cliente?.camposRecibo) && cliente.camposRecibo.length > 0)
    ? cliente.camposRecibo
    : (Array.isArray(camposReciboOrg) && camposReciboOrg.length > 0 ? camposReciboOrg : getDefaultCampos())

  /* ── EL MONTO QUE SE PROPONE ──────────────────────────────────────────────
   *
   * Pre-llena con la cuota, pero nunca más que el saldo pendiente (último pago
   * de saldos pequeños).
   *
   * ⚠ Y NUNCA MÁS QUE LO QUE FALTA DE LA CUOTA QUE YA VA A MEDIAS.
   *
   * «si pagan los intereses, vuelve y debe repetirse en la cuota los mismos
   *  300» — Gustavo Figueroa, 16 sep 2026. Y era cierto: a Marisol le cobró los
   * $75.000 de interés de una cuota de $325.000, y al volver a abrir la hoja le
   * seguía proponiendo los $325.000 enteros en vez de los $250.000 que de
   * verdad faltaban. Quien confirma sin mirar le cobra de más al cliente.
   *
   * `montoAlDia` es `calcularMontoParaPonerseAlDia`: lo esperado hasta hoy
   * menos lo pagado. Solo manda cuando es MENOR que una cuota —es decir, hay
   * una cuota a medio pagar—: si debe tres cuotas atrasadas vale más que una, y
   * proponer las tres de golpe sería empujar a cobrar lo que el cliente no
   * lleva. Y si no llega el dato (0), todo se queda exactamente como estaba.
   */
  const cuotaPropuesta = Math.round(cuotaDiaria ?? 0)
  const faltaDeLaCuota = Math.round(montoAlDia ?? 0)
  /* Con la cuota que toca del servidor, manda ella: también sabe lo ADELANTADO
     (la regla de abajo solo veía lo atrasado y volvía a proponer la cuota entera
     a quien ya había abonado una parte antes del vencimiento). */
  const montoInicial = Math.round(Number(cuotaQueToca) || 0) > 0
    ? Math.min(Math.round(saldoPendiente ?? 0), Math.round(cuotaQueToca))
    : Math.min(
      Math.round(saldoPendiente ?? 0),
      faltaDeLaCuota > 0 && faltaDeLaCuota < cuotaPropuesta ? faltaDeLaCuota : cuotaPropuesta,
    )
  const [monto,        setMonto]        = useState(String(montoInicial))

  // ── ⚠ EL CAMPO GUARDA LO QUE SE TECLEA, NO EL VALOR MULTIPLICADO ────────
  //
  // La primera versión guardaba en `monto` el valor YA multiplicado y lo
  // volvía a dividir para pintarlo. Eso monta un bucle: cada tecla se
  // multiplica otra vez sobre lo anterior. Tecleando «40500» salía
  // **$40.500.000**, el pago no pasaba la validación y al cobrador se le
  // «devolvía» la pantalla sin decir por qué. Lo reportó un cliente en vivo.
  //
  //   tecla 4 -> 4.000     tecla 5 -> 405.000
  //   tecla 0 -> 40.000    tecla 0 -> 4.050.000    tecla 0 -> 40.500.000
  //
  // Ahora `montoTecleado` es LITERALMENTE lo que hay en el campo, y la
  // multiplicación se hace UNA sola vez, al enviar (`montoReal`). Es como lo
  // hace `MoneyInput`, que nunca tuvo este fallo.
  //
  // `monto` sigue en pesos reales porque los atajos («Cuota», «Todo», «Al
  // día») lo fijan con la cifra de verdad; al tocarlos se refleja convertido.
  const [montoTecleado, setMontoTecleado] = useState(null)
  // Los atajos y los efectos fijan `monto` con la cifra REAL. Al hacerlo hay
  // que olvidar lo tecleado, o el campo seguiría pintando el texto viejo.
  const fijarMonto = (v) => { setMontoTecleado(null); setMonto(v) }
  const [montoRaro, setMontoRaro] = useState(null)
  const verMonto = (v) => (
    montoTecleado != null
      ? montoParaMostrar(montoTecleado, undefined)
      : montoParaMostrarConModo(v, modoAbreviado, undefined)
  )
  const leerMonto = (v) => {
    const crudo = montoCrudo(v)
    setMontoTecleado(crudo)
    // Lo que se guarda SÍ va en pesos reales: es lo que se envía y lo que leen
    // el resumen, los avisos de tope y la proyección de «después de este pago».
    return montoCrudoConModo(crudo, modoAbreviado)
  }
  const [tipo,         setTipo]         = useState('completo')
  const [metodoPago,   setMetodoPago]   = useState('efectivo')
  const [plataforma,   setPlataforma]   = useState('')
  const [metodoPagoId, setMetodoPagoId] = useState(null)
  const [metodosPago,  setMetodosPago]  = useState([])
  const [nota,         setNota]         = useState('')
  // El reparto a mano de un cobro en un abierto: lo que va a interés, en pesos.
  // `null` = el reparto automático (ver `repartoAbierto`).
  const [interesManual, setInteresManual] = useState(null)
  /* Adónde va lo que un cobro trae por ENCIMA del interés vencido en un abierto:
     'capital' (por defecto) o 'adelanto' del interés del período que corre.
     Créditos pete, 18 nov 2026: «pagó 240 de intereses y abonó 200 al capital»,
     y los 200 se fueron sin preguntar a adelantar el interés del 30 nov. El
     dueño: que se pregunte, con capital marcado. */
  const [sobranteA, setSobranteA] = useState('capital')
  // LO RARO VA PLEGADO. Esta es la hoja de T02-04/T08-01: monto, a qué se aplica,
  // cómo pagó, y qué queda después. Recargo, descuento y abono por días viven
  // detrás de una línea, y al abrirla se cae al formulario completo de siempre —el
  // que ya sabe hacer todo eso y lleva tiempo probado en la calle.
  //
  // NO SE REESCRIBE EL MOTOR. Este archivo tiene la cola offline, el recibo por
  // WhatsApp, la foto de evidencia, las coordenadas y el aviso de duplicado. Piel
  // nueva, motor igual: rehacer de cero 1.058 líneas que ESCRIBEN PAGOS para
  // cambiar cómo se ve es la forma más rápida de perder un cobro en el campo.
  const [verFormularioCompleto, setVerFormularioCompleto] = useState(false)
  /* «Cobrar el interés y aplazar el cobro» — el interruptor de la hoja de pago.
     Encendido por defecto; la explicación de por qué está junto a `puedeAplazar`,
     donde se pinta.

     ⚠ VIVE AQUÍ ARRIBA Y NO JUNTO A SU INTERRUPTOR. Este componente tiene dos
     `return` a media función —los del comprobante—, así que un hook declarado
     después de ellos se deja de ejecutar en cuanto el pago se guarda. Eso es
     exactamente lo que tiró la pantalla el 16 ago 2026. Todos los hooks de este
     archivo van en este bloque, antes del primer `return`. */
  const [aplazar, setAplazar] = useState(true)
  // Encendido por defecto, como lo dibuja la lámina, y RECORDADO: un cobrador que
  // lo apaga no quiere apagarlo cliente por cliente.
  const [enviarRecibo, setEnviarRecibo] = useState(true)
  useEffect(() => {
    try {
      const guardado = localStorage.getItem('cf:recibo-al-confirmar')
      if (guardado !== null) setEnviarRecibo(guardado === '1')
    } catch {}
  }, [])
  const cambiarRecibo = (valor) => {
    setEnviarRecibo(valor)
    try { localStorage.setItem('cf:recibo-al-confirmar', valor ? '1' : '0') } catch {}
  }
  const [diasAbonados, setDiasAbonados] = useState(null)
  // La hoja de «Abonar por días». Antes este enlace mandaba al FORMULARIO VIEJO
  // entero —con sus seis tipos de pago— porque el deslizador solo vivía allí.
  // Ahora es una hoja propia que hace una sola cosa: convertir días en plata.
  const [verAbonoDias, setVerAbonoDias] = useState(false)
  // Valor visual del slider — se anima entre cambios para que las transiciones
  // (boton mora, ponerse al dia) se sientan fluidas en vez de saltar de golpe.
  const [sliderVisual, setSliderVisual] = useState(1)
  const sliderAnimRef = useRef(null)
  const [loading,      setLoading]      = useState(false)
  // El GPS arranca al abrir la hoja, no al confirmar (ver lib/geo.js).
  useEffect(() => { if (open && !reciboDe) calentarCoords() }, [open, reciboDe])
  const [error,        setError]        = useState('')
  const [exitoso,      setExitoso]      = useState(false)
  const [pagoGuardado, setPagoGuardado] = useState(null)
  const [prestamoAct,  setPrestamoAct]  = useState(null)
  const [fotoEvidencia, setFotoEvidencia] = useState(null)
  const [subiendoFoto, setSubiendoFoto] = useState(false)
  const [vistaComprobante, setVistaComprobante] = useState(false)
  const [modalWA, setModalWA] = useState(false)
  /* La vista previa del recibo: el papel se ve antes de salir hacia el chat. */
  const [previoAbierto, setPrevioAbierto] = useState(false)
  const [camposLocal, setCamposLocal] = useState(camposRecibo)
  const [editandoCampos, setEditandoCampos] = useState(false)
  const fotoInputRef = useRef(null)
  const prevOpenRef = useRef(false)

  useEffect(() => {
    const wasOpen = prevOpenRef.current
    prevOpenRef.current = open
    if (!open) return
    // Solo resetear campos al ABRIR el modal (transicion false→true).
    // Si ya estaba abierto y cambia saldoPendiente/cuotaDiaria por un
    // rerender del padre, NO pisar el monto que el usuario escribio.
    if (wasOpen) return
    setInteresManual(null)
    setSobranteA('capital')

    // El pliegue se reinicia AL ABRIR. Sin esto, quien toca una vez «Recargo,
    // descuento y abono por días» se queda en el formulario viejo para siempre: la
    // hoja nueva no se vuelve a ver en esa sesión.
    // Los tipos que YA TIENEN hoja propia arrancan en la hoja. Cuando solo la
    // tenia el pago, esto era `tabInicial !== 'pago'`, y al darles hoja a recargo y
    // descuento seguia mandandolos al formulario viejo: la hoja nueva no se veia
    // NUNCA. Lo caze abriendola en la app, no con una prueba.
    // Y volvio a pasar con `capital` e `intereses`: entrar por el boton de
    // «Abono a capital» abria el formulario viejo aunque la hoja ya supiera
    // pintarlos. Cada tipo que gana hoja hay que anadirlo AQUI tambien.
    setVerFormularioCompleto(!['pago', 'recargo', 'descuento', 'capital', 'intereses'].includes(tabInicial))

    if (tabInicial === 'recargo' || tabInicial === 'descuento') {
      fijarMonto('')
      setTipo(tabInicial)
      setNota('')
      setDiasAbonados(null)
      setSliderVisual(1)
      setError('')
      return
    }
    if (tabInicial === 'capital') {
      fijarMonto('')
      setTipo('capital')
      setNota('')
      setDiasAbonados(null)
      setSliderVisual(1)
      setError('')
      return
    }
    if (tabInicial === 'intereses') {
      /* ⚠ LA MISMA FUNCIÓN QUE EL SERVIDOR, NO UNA COPIA.
       *
       * Aquí vivía la regla escrita otra vez —«las cuotas cuya fecha ya
       * llegó»— y por eso, a quien le pagaban el interés por adelantado, esta
       * pantalla le prellenaba $0 y el servidor le contestaba «no hay
       * intereses pendientes». El mismo fallo por dos caminos: arreglar solo
       * uno habría dejado la pantalla mintiendo. */
      /* ⚠ `fijarMonto`, NO `setMonto`: lo dice el comentario de su
         definición. `monto` guarda la cifra real y `montoTecleado` el texto
         que se escribió; quien fija una cifra desde un atajo tiene que
         olvidar lo tecleado, o el campo sigue pintando lo viejo. Con
         `setMonto` a secas, elegir «Interés» cambiaba el valor por dentro
         y en pantalla seguía la cuota: lo vi en el espejo, no en el JSX. */
      fijarMonto(String(Math.round(interesCobrableAhora(prestamo))))
      setTipo('intereses')
      setNota('')
      setDiasAbonados(null)
      setSliderVisual(1)
      setError('')
      return
    }

    /* ⚠ LA MISMA REGLA QUE `montoInicial`, NO UNA COPIA. Aquí había una segunda
       fórmula escrita a mano —`min(cuota, saldo)`— y es la que MANDA al abrir la
       hoja: arreglar solo la de arriba no cambiaba nada en pantalla. Cazado
       midiendo, no leyendo. */
    const montoBase = montoInicial
    const montoPreset = Number(presetPago?.monto)
    const montoFinal = montoPreset > 0
      ? Math.min(Math.round(montoPreset), Math.round(saldoPendiente ?? 0))
      : montoBase

    fijarMonto(String(montoFinal))
    setTipo(presetPago?.tipo ?? (montoFinal >= montoBase ? 'completo' : 'parcial'))
    const cuota = Math.max(1, Math.round(cuotaDiaria ?? 1))
    const diasCalc = montoPreset > 0 ? Math.min(30, Math.max(1, Math.round(montoFinal / cuota))) : null
    setDiasAbonados(diasCalc)
    setSliderVisual(diasCalc ?? 1)
    setError('')
    setVistaComprobante(false)
    setEditandoCampos(false)
    setCamposLocal(camposRecibo)
  }, [open, presetPago, cuotaDiaria, saldoPendiente, tabInicial, montoInicial])

  /* ── LA CUOTA QUE TOCA, CUANDO LA PANTALLA NO LA TRAE ──
     Clientes, Préstamos y el QR abren esta hoja sin ella. Se pide al servidor
     para que la nota «pago parcial» y lo que se propone sean lo mismo que el
     servidor guarda al cobrar. Solo cambia el monto si nadie lo ha tocado: lo
     que se tecleó no se pisa. Sin red, se queda con la regla de siempre. */
  const [cuotaSrv, setCuotaSrv] = useState(null)
  useEffect(() => {
    if (!open || cuotaQueToca !== undefined || !prestamoId || tabInicial !== 'pago') return
    let vivo = true
    setCuotaSrv(null)
    fetch(`/api/prestamos/${prestamoId}/cuota-que-toca`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const c = Math.round(Number(j?.cuotaQueToca) || 0)
        if (!vivo || !(c > 0)) return
        setCuotaSrv(c)
        if (!presetPago) setMonto((m) => (m === String(montoInicial) ? String(Math.min(Math.round(saldoPendiente ?? c), c)) : m))
      })
      .catch(() => {})
    return () => { vivo = false }
  }, [open, cuotaQueToca, prestamoId, tabInicial]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ── EL COMPROBANTE DE UN PAGO QUE REGISTRÓ OTRA HOJA ────────────────────────
     El dueño, 20 sep 2026: «le hice un abono a interés y ni siquiera salió nada».
     «Pagar los intereses» y «Cerrar anticipado» tienen su propia hoja, cobraban
     bien… y al terminar solo se cerraban: ni comprobante, ni WhatsApp, ni nada
     que dijera que la plata entró. El comprobante vive aquí, así que en vez de
     copiarlo se le pasa el pago ya hecho. Va DESPUÉS del efecto que reinicia al
     abrir: los dos corren en el mismo cuadro y este tiene que ganar. */
  useEffect(() => {
    if (!open || !reciboDe?.pago) return
    setTipo(reciboDe.pago.tipo ?? 'completo')
    setPagoGuardado(reciboDe.pago)
    setPrestamoAct(reciboDe.prestamo ?? null)
    setVistaComprobante(false)
    setExitoso(true)
  }, [open, reciboDe])

  // Animacion del slider visual: cuando diasAbonados cambia (por boton de mora,
  // ponerse al dia o snap), interpola gradualmente desde el valor visual actual
  // hasta el nuevo. Si el cambio viene del propio drag del slider, va instantaneo.
  useEffect(() => {
    const target = diasAbonados ?? 1
    const from = sliderVisual
    if (from === target) return
    // Si la diferencia es 1, no animar (es el drag manual)
    if (Math.abs(target - from) <= 1) {
      setSliderVisual(target)
      return
    }
    // Animar con requestAnimationFrame
    if (sliderAnimRef.current) cancelAnimationFrame(sliderAnimRef.current)
    const start = performance.now()
    const duration = 350
    const tick = (now) => {
      const elapsed = now - start
      const progress = Math.min(1, elapsed / duration)
      // easeOutCubic
      const eased = 1 - Math.pow(1 - progress, 3)
      const current = from + (target - from) * eased
      setSliderVisual(progress >= 1 ? target : current)
      if (progress < 1) sliderAnimRef.current = requestAnimationFrame(tick)
    }
    sliderAnimRef.current = requestAnimationFrame(tick)
    return () => {
      if (sliderAnimRef.current) cancelAnimationFrame(sliderAnimRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diasAbonados])

  useEffect(() => {
    fetch('/api/metodos-pago').then(r => r.ok ? r.json() : []).then(setMetodosPago).catch(() => {})
  }, [])

  // ¿Un pago de otro día anulado hace poco, que sigue contado? (PreguntaPagoAnulado)
  const [anuladoReciente, setAnuladoReciente] = useState(null)
  const [reemplazaPago, setReemplazaPago] = useState(null)
  useEffect(() => {
    if (!open || !prestamoId) return
    let vivo = true
    fetch(`/api/prestamos/${prestamoId}/anulado-reciente`, { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (vivo) { setAnuladoReciente(d?.anulado || null); setReemplazaPago(null) } })
      .catch(() => {})
    return () => { vivo = false }
  }, [open, prestamoId])
  const responderAnulado = (v) => {
    setReemplazaPago(v)
    setError('')
    if (v && anuladoReciente) fijarMonto(String(Math.round(anuladoReciente.monto)))
  }
  const preguntaAnulado = (
    <PreguntaPagoAnulado anulado={anuladoReciente} reemplaza={reemplazaPago} onResponder={responderAnulado} formatMoney={formatMoney} />
  )

  const handleSubmit = async ({ confirmarDuplicado = false, respuestaMonto = null, montoForzado = null } = {}) => {
    // `montoForzado`: la cifra que acaban de contestar; `monto` aún no se ha repintado.
    let m = montoForzado ?? Number(monto)
    if (!m || m <= 0) { setError('Ingresa un monto válido'); return }
    if (anuladoReciente && reemplazaPago === null) {
      setError('Antes de guardar: ¿este pago es el mismo que anulaste? Respóndelo arriba.')
      return
    }
    if (anuladoReciente && reemplazaPago === true && Math.round(m) !== Math.round(anuladoReciente.monto)) {
      setError(`Si es el mismo pago, tiene que ser de ${formatMoney(Math.round(anuladoReciente.monto))}. Si cambió, elige «No, es un pago nuevo».`)
      return
    }
    const reemplazo = anuladoReciente && reemplazaPago === true ? { reemplazaAnulado: anuladoReciente.id } : {}
    /* El pago que reemplaza a uno anulado se guarda con la fecha del anulado
       (el servidor lo devuelve a ese día): el recibo dice ese día, no hoy. Con
       señal y sin ella. */
    const fechaDelRecibo = reemplazo.reemplazaAnulado ? anuladoReciente.fechaPago : new Date().toISOString()
    // Nota obligatoria para recargo y descuento (auditoria).
    if ((tipo === 'recargo' || tipo === 'descuento') && !nota.trim()) {
      setError('El motivo es obligatorio para recargo y descuento')
      return
    }
    // Descuento: validacion preventiva — no exceder espacio disponible.
    if (tipo === 'descuento') {
      const totalPag = Number(prestamo?.totalPagado || 0)
      const totalAP = Number(prestamo?.totalAPagar || 0)
      const espacioDescuento = Math.max(0, totalAP - totalPag)
      if (m > espacioDescuento) {
        setError(`Máximo permitido: ${formatMoney(espacioDescuento)} (no puede exceder lo no pagado).`)
        return
      }
    }
    /* ⚠ MÁS QUE EL SALDO SE BLOQUEA, NO SE RECORTA (decisión del dueño, 17 oct
       2026). Se recortaba callado: el cliente entregaba más plata de la que
       quedaba registrada y el botón seguía diciendo la cifra mayor. La Ruta ya
       lo bloqueaba con aviso; ahora las dos igual (DETALLES-PRESTAMOS #29).
       Recargo suma al saldo y descuento se valida arriba. */
    if (tipo !== 'recargo' && tipo !== 'descuento' && m > Math.round(saldoPendiente)) {
      setError(`Es más de lo que debe (${formatMoney(Math.round(saldoPendiente))}). Corrige el monto.`)
      return
    }

    setLoading(true)
    setError('')

    // Geolocalizacion del cobro (MVP). No bloquea si falla: timeout corto,
    // si el usuario nego permiso o el GPS no responde -> coords = null.
    // Solo se pide para pagos reales, no para ajustes (recargo/descuento) que
    // los hace el owner desde el detalle del prestamo, no en campo.
    const necesitaGeo = !['recargo', 'descuento'].includes(tipo)
    // Ya no tiene esperando al cobro: contesta al instante si el GPS se calentó
    // al abrir la hoja, y como mucho 1,2 s si no (ver lib/geo.js). Va DENTRO de
    // la pantalla de «estoy en eso» para que ni ese rato se quede sin nada.
    let coords = null
    /* UN DESLIZAR = UN PAGO (DETALLES-PRESTAMOS #60). La misma clave va en el
       envío en línea y en la copia de la cola: si el servidor guardó el primero
       pero contestó tarde, la cola no lo crea otra vez. */
    const claveCobro = nuevaClaveCobro()

    // Fix #6: helper para encolar offline — usado tanto en catch de red como en 503 del SW
    const encolarOffline = async (entradas = [{ claveCobro, montoPagado: m, tipo }]) => {
      try {
        for (const entrada of entradas) await guardarPagoPendiente({
          prestamoId,
          ...entrada,
          ...reemplazo,
          /* ↑ Cuál anulado reemplaza. Sin esto, un envío que se cortó a los 8 s
             y no llegó subía desde la cola como un pago NUEVO de hoy: la plata
             contada dos veces. Si sí llegó, la clave del cobro lo ataja. */
          nota,
          diasAbonados,
          metodoPago,
          plataforma,
          // El aplazo también va en la cola (#39): sin señal se perdía.
          ...(puedeAplazar && aplazar ? { aplazarUnPeriodo: true } : {}),
          // La cuenta y el cliente: sin la cuenta el cobro subía como
          // transferencia sin dueño; sin el cliente, su tarjeta no podía decir
          // que hay un cobro suyo esperando en este teléfono.
          ...(metodoPagoId ? { metodoPagoId } : {}),
          clienteId: cliente?.id ?? null,
          clienteNombre: cliente?.nombre,
          // Las coords viajan con el pago cuando sincronice.
          ...(coords ?? {}),
        })
        await actualizarPrestamoOffline(prestamoId, { montoPagado: m, tipo, nota })
        window.dispatchEvent(new Event('paymentQueued'))
        /* Las reglas del servidor para cada tipo (#39): un «Solo interés» que
           sube la deuda no baja el saldo; un abono a capital baja también el
           interés que ahorra. Restar `m` a secas valía solo para la cuota. */
        const efecto = efectoDelPago({ ...prestamo, totalPagado: prestamo?.totalPagado ?? 0, totalAPagar: (prestamo?.totalPagado ?? 0) + (prestamo?.saldoPendiente ?? 0) }, { tipo, monto: m })
        const saldoNuevo = efecto.saldo
        const totalPagadoNuevo = efecto.totalPagado
        const porcentajeNuevo = efecto.totalAPagar > 0
          ? Math.round((totalPagadoNuevo / efecto.totalAPagar) * 100)
          : 0
        const pagoOffline = { montoPagado: m, tipo, fechaPago: fechaDelRecibo, offline: true }
        const prestamoActualizado = prestamo ? {
          ...prestamo,
          saldoPendiente: saldoNuevo,
          totalAPagar: efecto.totalAPagar,
          /* SIN SEÑAL, EL «antes debía» SALE DE AQUÍ. Es el MISMO número del que
             se restó `saldoNuevo` dos líneas arriba, así que el comprobante y la
             pantalla cuentan la misma resta. Con red lo manda el servidor, medido
             dentro de la transacción. Si el préstamo llegó sin saldo, no hay cifra
             y la fila no se pinta: inventarla es peor que no ponerla. */
          saldoAntesDelPago: prestamo?.saldoPendiente ?? null,
          totalPagado: totalPagadoNuevo,
          porcentajePagado: porcentajeNuevo,
          pagoHoy: true,
          // «Ponerse al día · $X» no se queda ofreciendo lo que acaba de pagar (DETALLES-COBRADORES #10).
          ...alDiaTrasCobro(prestamo, m),
          /* ⚠ EL PAGO ENTRA EN LA LISTA, no solo en los totales. Se ponía
             `pagoHoy: true` y `pagos` se quedaba como estaba, así que la
             pastilla «Cobrado hoy» aparecía —porque pagoHoy era cierto— con la
             suma de ANTES de este cobro. Sin red, el cobrador veía menos plata
             de la que acababa de recibir. */
          pagos: [pagoOffline, ...(prestamo.pagos ?? [])],
          estado: saldoNuevo <= 0 ? 'completado' : prestamo.estado,
        } : prestamo
        setPagoGuardado(pagoOffline)
        setPrestamoAct(prestamoActualizado)
        setExitoso(true)
        setError('')
        onSuccess?.(prestamoActualizado, pagoOffline)
        return true
      } catch (err) {
        setError(err?.soloLectura ? err.message : 'No se pudo guardar el pago offline.')
        return false
      }
    }

    /* EL REPARTO A MANO DE UN ABIERTO: dos pagos con su tipo (ver
       `repartoAbierto`). Va en línea y nada más: la cola sin señal guarda un
       pago por entrada, y partir uno a medias en el teléfono es justo el
       descuadre que esto viene a evitar. Sin señal se dice y se puede cobrar
       con el reparto automático, que sí se encola. */
    /* EL COBRO QUE ENTRA JUSTO DESPUÉS DEL CORTE (8 nov 2026): también son dos pagos.
       En un solo «completo», el abono baja el capital con que empieza el mes y a la
       vez ese mes se cobra del mismo pago: la hoja, la ficha y el interés siguiente
       daban tres capitales distintos ($700.000 sobre $2.000.000 al 10 %: 1,7 M,
       1,65 M y 1,5 M). Separado da 1,5 M en los tres. No toca lo que ya está guardado. */
    const interesDeEste = repartoAbierto ? Math.min(repartoAbierto.interes, m) : 0
    const capitalDeEste = repartoAbierto ? m - interesDeEste : 0
    const separarAlCorte = !!repartoAbierto?.separar && capitalDeEste > 0

    /* La pregunta de cifra rara solo la hace el servidor en un «completo»: al separarlo
       se le quedaría callada, así que aquí se pregunta con la misma regla. */
    if (separarAlCorte && !repartoAbierto.aMano && !respuestaMonto) {
      const previos = (prestamo?.pagos ?? [])
        .filter((x) => ['completo', 'parcial', 'capital', 'intereses'].includes(x.tipo))
        .map((x) => Number(x.montoPagado) || 0)
      const raro = cobroRaro({
        monto: m, cuota: cuotaDiaria, saldo: saldoPendiente,
        minimo: previos.length ? Math.min(...previos) : null,
        maximo: previos.length ? Math.max(...previos) : null,
      })
      if (raro) {
        setLoading(false)
        setMontoRaro(raro)
        return
      }
    }

    // El que reemplaza a un anulado va entero, en un solo pago: el servidor exige su monto.
    if (!reemplazo.reemplazaAnulado && (repartoAbierto?.aMano || separarAlCorte || repartoAbierto?.sobranteACapital)) {
      const partes = [
        { tipo: 'intereses', monto: interesDeEste, clave: nuevaClaveCobro() },
        { tipo: 'capital', monto: capitalDeEste, clave: nuevaClaveCobro() },
      ].filter((x) => x.monto > 0)
      const guardados = []
      const guionReparto = entraAlFajo(metodoPago, metodoPagoId, new Set(metodosPago.filter((x) => x.esDelCobrador).map((x) => x.id))) ? 'cobro' : 'cobroEnCuenta'
      try {
        await conPantalla(guionReparto, async () => {
          coords = await obtenerCoordsRapido()
          for (const parte of partes) {
            const res = await fetch(`/api/prestamos/${prestamoId}/pagos`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ claveCobro: parte.clave, montoPagado: parte.monto, ...(respuestaMonto && parte === partes[0] ? camposDePregunta(respuestaMonto) : {}), tipo: parte.tipo, nota, metodoPago, ...(metodoPagoId ? { metodoPagoId } : {}), plataforma, ...(coords ?? {}) }),
            })
            if (res.status === 503 && !navigator.onLine) throw new Error('Sin señal')
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw Object.assign(new Error(data.error || 'No se pudo registrar el pago'), { delServidor: true })
            guardados.push({ parte, data })
          }
        })
      } catch (e) {
        /* Sin señal, lo que falta va a la cola, cada parte con su clave. Si el servidor
           ya guardó una y no alcanzó a contestar, no se crea otra vez. El cobrador no se
           queda sin registrar: el reparto a mano sí pide señal, este no lo eligió él. */
        if (!e?.delServidor && !repartoAbierto.aMano) {
          await encolarOffline(partes.slice(guardados.length).map((x) => ({ claveCobro: x.clave, montoPagado: x.monto, tipo: x.tipo })))
          setLoading(false)
          return
        }
        const motivo = e?.delServidor ? e.message : 'Sin señal no se puede repartir a mano. Cóbralo con el reparto automático o espera la señal.'
        if (!guardados.length) {
          setError(motivo)
        } else {
          // El interés entró y el capital no: se deja listo para cobrarlo con un toque.
          const falta = partes[guardados.length]
          setError(`Se guardaron ${formatMoney(guardados[0].parte.monto)} a interés, pero no los ${formatMoney(falta.monto)} a capital. ${e?.delServidor ? motivo : 'Se cortó la señal.'} Cóbralos en «Capital».`)
          setInteresManual(null)
          setTipo('capital')
          fijarMonto(String(falta.monto))
        }
        setLoading(false)
        return
      }
      /* Un cobro, un comprobante: el «antes debía» es el de ANTES del primer
         pago y el reparto es el que se eligió, pegado al id del último. */
      const ultimo = guardados[guardados.length - 1]
      const pagoId = ultimo.data.saldoAntesDelPagoId ?? null
      const pagoParaWA = { id: pagoId, montoPagado: m, tipo: 'completo', fechaPago: new Date().toISOString(), metodoPago, metodoPagoId, plataforma, conUbicacion: Boolean(coords), cuotaEsperada: null }
      const prestamoFinal = {
        ...ultimo.data,
        saldoAntesDelPago: guardados[0].data.saldoAntesDelPago ?? null,
        saldoAntesDelPagoId: pagoId,
        repartoDelPago: { interes: interesDeEste, capital: capitalDeEste },
        repartoDelPagoId: pagoId,
      }
      setPagoGuardado(pagoParaWA)
      setPrestamoAct(prestamoFinal)
      setExitoso(true)
      setLoading(false)
      onSuccess?.(prestamoFinal, pagoParaWA)
      return
    }

    try {
      const qs = confirmarDuplicado ? '?confirmarDuplicado=1' : ''
      // Un recargo o un descuento no es un cobro: no mueve plata ni lleva
      // comprobante, así que dice «Guardando» y no «Registrando el cobro».
      const guion = !necesitaGeo ? 'guardando'
        : entraAlFajo(metodoPago, metodoPagoId, new Set(metodosPago.filter((x) => x.esDelCobrador).map((x) => x.id))) ? 'cobro' : 'cobroEnCuenta'
      const res  = await conPantalla(guion, async () => {
        coords = necesitaGeo ? await obtenerCoordsRapido() : null
        return fetch(`/api/prestamos/${prestamoId}/pagos${qs}`, {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ claveCobro, montoPagado: m, ...camposDePregunta(respuestaMonto), tipo, nota, diasAbonados, metodoPago, ...(metodoPagoId ? { metodoPagoId } : {}), plataforma, ...(coords ?? {}), ...(puedeAplazar && aplazar ? { aplazarUnPeriodo: true } : {}), ...reemplazo }),
        })
      })
      // Fix #6: el Service Worker puede responder 503 cuando no hay red en vez
      // de dejar fallar el fetch. Tratarlo igual que offline.
      if (res.status === 503 && !navigator.onLine) {
        await encolarOffline()
        return
      }
      const data = await res.json()
      if (res.status === 409 && data?.montoRaro) {
        // ¿$30 o $30.000? Nada se guardó: se pregunta aquí mismo, encima de la hoja.
        setLoading(false)
        setMontoRaro(data.montoRaro)
        return
      }
      if (res.status === 409 && data?.duplicado) {
        setLoading(false)
        const hace = Math.round((Date.now() - new Date(data.pagoReciente.fechaPago).getTime()) / 1000)
        const ok = window.confirm(
          `Ya se registró un pago idéntico hace ${hace}s.\n\n¿Confirmas que este es un pago adicional y no un duplicado?`
        )
        if (ok) {
          return handleSubmit({ confirmarDuplicado: true, respuestaMonto, montoForzado })
        }
        return
      }
      if (!res.ok) { setError(data.error ?? 'Error al registrar el pago'); return }

      /* EL ID DEL PAGO QUE SE ACABA DE CREAR, dicho por el servidor. `pagos[0]`
         se ordena por `fechaPago desc` y dos cobros del mismo segundo pueden
         salir al revés; el comprobante ata su «Antes debía» a este id, así que
         equivocarlo borra la fila del recibo. */
      const pagoId = data.saldoAntesDelPagoId ?? data.pagos?.[0]?.id ?? null
      if (necesitaGeo && !coords) {
        completarUbicacionDelPago(pagoId).then((ok) => { if (ok) setPagoGuardado((g) => (g ? { ...g, conUbicacion: true } : g)) })
      }
      /* ⚠ EL TIPO VIAJA CON EL PAGO. Sin él, el recibo no sabe si titular
         «Abono a capital» o «Pago de intereses», y la guarda de tres líneas más
         abajo —que no manda WhatsApp por un recargo o un descuento— nunca
         disparaba con red porque `pagoGuardado.tipo` llegaba `undefined`. */
      const pagoParaWA = { id: pagoId, montoPagado: m, tipo, fechaPago: fechaDelRecibo, metodoPago, metodoPagoId, plataforma, conUbicacion: Boolean(coords), cuotaEsperada: data.cuotaEsperadaDelPago ?? null, ...(reemplazo.reemplazaAnulado ? { reemplazaAnulado: true } : {}) }
      setPagoGuardado(pagoParaWA)
      setPrestamoAct(data)
      setExitoso(true)
      onSuccess?.(data, pagoParaWA)
    } catch {
      // Si el fetch se cayo, el pago se encola SIEMPRE. Antes esto dependia de
      // navigator.onLine, que solo dice si hay interfaz de red, no si hay
      // internet: con una barra de senal, EDGE o portal cautivo devuelve true,
      // el fetch falla igual, y el cobrador perdia una cuota que ya tenia en el
      // bolsillo. Encolar de mas es inofensivo (el servidor deduplica); encolar
      // de menos es plata perdida.
      try {
        await encolarOffline()
        return
      } catch {
        setError('No se pudo guardar el pago. Intenta de nuevo.')
      }
    } finally {
      setLoading(false)
    }
  }

  const guardarCamposCliente = async (campos) => {
    if (!cliente?.id) return
    setCamposLocal(campos)
    try {
      await fetch(`/api/clientes/${cliente.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ camposRecibo: campos }),
      })
    } catch {}
  }

  const subirFotoEvidencia = async (file) => {
    if (!pagoGuardado?.id || subiendoFoto) return
    setSubiendoFoto(true)
    try {
      const fd = new FormData()
      fd.append('foto', file)
      const res = await fetch(`/api/pagos/${pagoGuardado.id}/foto`, { method: 'POST', body: fd })
      if (res.ok) {
        const { fotoUrl } = await res.json()
        setFotoEvidencia(fotoUrl)
      }
    } catch {} finally {
      setSubiendoFoto(false)
    }
  }

  const handleCerrar = () => {
    setExitoso(false)
    setPagoGuardado(null)
    setPrestamoAct(null)
    setFotoEvidencia(null)
    // La MISMA regla otra vez: era la tercera copia de `min(cuota, saldo)` en
    // este fichero, y cada copia es una vía que se queda sin arreglar.
    setMonto(String(montoInicial))
    setTipo('completo')
    setMetodoPago('efectivo')
    setPlataforma('')
    setNota('')
    setInteresManual(null)
    setSobranteA('capital')
    setDiasAbonados(null)
    setError('')
    onClose?.()
  }

  const handleAbonoDias = (dias) => {
    const montoAbono = Math.min(Math.round(cuotaDiaria * dias), Math.round(saldoPendiente ?? 0))
    fijarMonto(String(montoAbono))
    setDiasAbonados(dias)
    setError('')
  }

  // ── Lógica siguiente cliente en ruta ────────────────────────
  const getNextInRuta = () => {
    if (!rutaNav || !cliente) return null
    const idx = rutaNav.clientes.findIndex(c => c.id === cliente.id)
    if (idx < 0) return null
    const isLast = idx >= rutaNav.clientes.length - 1
    return { idx, isLast, next: isLast ? null : rutaNav.clientes[idx + 1] }
  }

  const navigateNextInRuta = () => {
    const info = getNextInRuta()
    if (!info) return
    const getDate = () => new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)

    const getRutaCobroUrl = (clienteRuta) => {
      const prestamosIds = Array.isArray(clienteRuta?.prestamosActivosIds)
        ? clienteRuta.prestamosActivosIds.filter(Boolean)
        : (clienteRuta?.prestamoActivo ? [clienteRuta.prestamoActivo] : [])

      if (prestamosIds.length === 1) {
        return `/prestamos/${prestamosIds[0]}?openPago=1&fromRuta=1`
      }
      return `/clientes/${clienteRuta.id}?fromRuta=1`
    }

    if (info.isLast) {
      sessionStorage.removeItem('cf-ruta-nav')
      const url = `/rutas/${rutaNav.rutaId}`
      navigator.onLine ? router.push(url) : (window.location.href = url)
    } else {
      const newNav = { ...rutaNav, currentIndex: info.idx + 1 }
      sessionStorage.setItem('cf-ruta-nav', JSON.stringify(newNav))
      localStorage.setItem(`cf-ruta-progress-${rutaNav.rutaId}`, JSON.stringify({
        clienteId: info.next.id, clienteNombre: info.next.nombre, index: info.idx + 1, date: getDate(),
      }))
      const url = getRutaCobroUrl(info.next)
      navigator.onLine ? router.push(url) : (window.location.href = url)
    }
  }

  // EL INTERRUPTOR HACE LO QUE DICE. Lo había dejado como estado y nada lo
  // consumía: un control que se mueve y no pasa nada, que es el patrón que ya
  // llevaba siete apariciones en este rediseño (el FAB, la campana, las props de la
  // barra lateral, `sinMargen`, mis propios enlaces de filtro, la barra de acción de
  // la ficha, el aviso de la tabla).
  //
  // Lo que hace es ABRIR EL BORRADOR del recibo, el mismo que arma el botón «Enviar
  // por WhatsApp» de la pantalla de éxito. No envía nada: quien pulsa enviar es el
  // usuario, dentro de WhatsApp. Y solo con teléfono y en un pago de verdad —de un
  // recargo no se manda recibo, porque no hubo cobro.
  useEnlaceTarjeta(cliente?.id ?? prestamo?.clienteId, Boolean(open) && reciboCliente !== 'nada')
  const reciboDisparadoRef = useRef(false)
  useEffect(() => {
    if (!exitoso || !pagoGuardado) { reciboDisparadoRef.current = false; return }
    if (reciboDisparadoRef.current) return
    if (!enviarRecibo) return
    if (reciboCliente === 'nada') return
    if (!cliente?.telefono) return
    if (['recargo', 'descuento'].includes(pagoGuardado.tipo)) return
    reciboDisparadoRef.current = true
    const tel = formatearTelefono(cliente.telefono)
    if (!tel) return
    const abrir = (tarjetaUrl) => {
      const texto = generarTextoPlantilla('pago_confirmacion', {
        cliente, prestamo: prestamoAct ?? prestamo, pago: pagoGuardado,
        orgNombre, ocultarSaldo: ocultarSaldoWA, camposRecibo: camposLocal, tarjetaUrl,
      }, organizationId)
      abrirWhatsApp(`https://wa.me/${tel}?text=${encodeURIComponent(texto)}`)
    }
    /* El enlace se pidió de antemano al abrir la hoja (`useEnlaceTarjeta`, arriba):
       aquí sale en el acto. Un pago sin señal va sin enlace, porque la tarjeta
       todavía no lo mostraría. */
    if (pagoLlevaEnlace(pagoGuardado) && pagoGuardado.id != null) {
      pedirEnlaceTarjeta(cliente?.id ?? prestamo?.clienteId).then(abrir)
    } else {
      abrir(null)
    }
  }, [exitoso, pagoGuardado, enviarRecibo, cliente, prestamoAct, prestamo,
      orgNombre, ocultarSaldoWA, camposLocal, organizationId, reciboCliente])

  // ── Vista comprobante (segundo paso desde éxito) ──────────────
  if (exitoso && pagoGuardado && vistaComprobante) {
    const prestamoWA = prestamoAct ?? prestamo

    return (
      <Modal
        open={open}
        onClose={() => setVistaComprobante(false)}
        title="Generar comprobante"
      >
        <div className="space-y-4">
          <p className="text-xs text-[var(--cf-ink-3)]">
            Selecciona los campos que aparecen en el comprobante impreso de este cliente.
          </p>

          <ChecklistCamposRecibo
            campos={camposLocal}
            onChange={(newCampos) => guardarCamposCliente(newCampos)}
          />

          <div className="pt-2 border-t border-[var(--cf-border)] flex gap-2">
            <BotonCompartirRecibo cliente={cliente} prestamo={prestamoWA} pago={pagoGuardado} orgNombre={orgNombre} camposRecibo={camposLocal} label="Compartir" />
            <BotonImprimirRecibo cliente={cliente} prestamo={prestamoWA} pago={pagoGuardado} orgNombre={orgNombre} camposRecibo={camposLocal} />
          </div>
        </div>
      </Modal>
    )
  }

  // ══ EL COMPROBANTE, UNO SOLO PARA LOS TRES CAMINOS ═════════════════════════
  //
  // Aquí había una versión escrita a mano, y en el cobro desde la ruta salía
  // `components/pantallas/Recibo`. El dueño lo reportó: «el modal de pago
  // registrado es diferente en varios lugares… necesito consistencia y no tener
  // dos modales de pago registrado».
  //
  // La migración a las pantallas del rediseño ya se había hecho para la CAPTURA
  // del pago (`RegistrarCobro`, `AbonoPorDias`, `Gestion`) y se quedó a medias:
  // la pantalla de éxito nunca se cambió. Es el mismo desajuste que ya se
  // corrigió con Recargo/Descuento (ver `prestamos/[id]/page.jsx:2202`), donde
  // «se pulsaba una fila del menú rediseñado y encima aparecía la pantalla
  // vieja».
  //
  // ⚠ LO QUE LA VIEJA HACÍA Y LA NUEVA NO. Se llevaron las cuatro al `Recibo`,
  // porque un rediseño que se lleva funciones por delante ya rompió una vez el
  // modo abreviado sin que nadie se enterara:
  //
  //   · el título por tipo — un recargo no es «Pago registrado»
  //   · el aviso de guardado sin señal — con visto verde, el cobrador cree que
  //     ya subió; es el más importante de los cuatro
  //   · el medio de pago — desde que la caja se discrimina por Nequi/efectivo,
  //     es lo que ata el recibo con el cuadre
  //   · la foto de evidencia
  //
  // Lo que NO se lleva: la tarjeta de «Cuota N de M / Saldo / Progreso». El
  // saldo ya está dentro del troquelado del `Recibo` y el resto es información
  // del préstamo, que está a un toque en su ficha — repetirla aquí era llenar el
  // comprobante de cosas que el cliente no se lleva.
  if (exitoso && pagoGuardado) {
    const prestamoWA = prestamoAct ?? prestamo
    const rutaInfo = getNextInRuta()
    const off = Boolean(pagoGuardado.offline)

    // «Efectivo» o «Transferencia · Nequi». En un recargo o un descuento no hay
    // medio: no entró ni salió dinero.
    const medioPago = (!off && !['recargo', 'descuento'].includes(tipo) && pagoGuardado.metodoPago)
      ? (pagoGuardado.metodoPago === 'transferencia'
          ? (pagoGuardado.plataforma ? `Transferencia · ${pagoGuardado.plataforma}` : 'Transferencia')
          : 'Efectivo')
      : null

    /* A PANTALLA COMPLETA, no dentro del `Modal` genérico. El `Recibo` ya trae
       su propia cabecera y su botonera, así que el `Modal` le pondría un título
       encima del suyo y un pie debajo del suyo. Y es como se monta en la ruta
       (`rutas/[id]/page.jsx:1527`), que es justo la mitad que se veía bien: si
       uno sale a pantalla completa y el otro en una ventanita, siguen siendo dos
       pantallas distintas aunque compartan componente.

       `--cf-surface`, no `--cf-bg`: ese token NO EXISTE, y un nombre inventado
       no da error — la capa sale transparente. Lo caza `tokens-existen`. */
    if (!open || typeof document === 'undefined') return null

    return createPortal(
      <div data-recibo="1" className={CAPA_RECIBO.className} style={CAPA_RECIBO.style}>
        <div style={{ minHeight: '100%', display: 'flex', flexDirection: 'column' }}>
          <Recibo
            /* `capital` e `intereses` se alcanzan desde el propio «¿A qué se
               aplica?» de la hoja. `recargo` y `descuento` HOY NO llegan aquí
               —la ficha los abre por `Gestion.jsx` con su propia hoja, ver
               `prestamos/[id]/page.jsx:941`—, pero el componente sigue
               aceptando `tabInicial='recargo'`, así que las dos ramas se quedan:
               el día que alguien vuelva a entrar por ahí, el comprobante no
               dirá «Pago registrado» de un recargo. */
            titulo={
              tipo === 'recargo' ? 'Recargo aplicado' :
              tipo === 'descuento' ? 'Descuento aplicado' :
              tipo === 'capital' ? 'Abono a capital' :
              tipo === 'intereses' ? 'Pago de interés' :
              tipo === 'liquidacion' ? 'Préstamo cerrado' :
              'Pago registrado'
            }
            offline={off}
            ubicacion={Boolean(pagoGuardado.conUbicacion)}
            monto={formatMoney(pagoGuardado.montoPagado)}
            cliente={cliente?.nombre ?? '—'}
            medioPago={medioPago}
            frenteACuota={frenteACuotaDe(pagoGuardado, formatMoney)}
            saldoAntes={saldoAntesDeEstePago(prestamoWA, pagoGuardado) != null
              ? formatMoney(saldoAntesDeEstePago(prestamoWA, pagoGuardado)) : null}
            saldo={prestamoWA?.saldoPendiente != null
              ? formatMoney(Math.round(prestamoWA.saldoPendiente)) : null}
            proximoCobro={prestamoWA?.proximoCobro
              ? formatFechaCobroRelativa(prestamoWA.proximoCobro) : null}
            negocio={orgNombre}
            cuando={pagoGuardado.reemplazaAnulado ? anuladoReciente?.delDia : new Date().toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })}
            telefono={cliente?.telefono ?? null}
            /* La misma barra que ya salía aquí: la cifra viene de la foto de
               `sessionStorage`, así que hay que SUMARLE el pago recién hecho o
               la barra se queda atrás justo en el cobro que se está mirando. */
            progresoDia={(rutaNav?.esperadoHoy > 0 && !off && !['recargo', 'descuento'].includes(tipo))
              ? (() => {
                  const llevo = Math.round((rutaNav.recaudadoHoy ?? 0) + (pagoGuardado.montoPagado ?? 0))
                  const meta = Math.round(rutaNav.esperadoHoy)
                  return {
                    texto: `${formatMoney(llevo)} de ${formatMoney(meta)}`,
                    porcentaje: Math.max(2, Math.min(100, Math.round((llevo / meta) * 100))),
                    // Los números, para que el total gire y la billetera se llene.
                    antes: Math.round(rutaNav.recaudadoHoy ?? 0),
                    ahora: llevo,
                    meta,
                    formatear: (n) => formatMoney(n),
                    /* Billetes solo si la plata va al bolsillo: lo decide
                       `entraAlFajo`, con las cuentas que el negocio marcó como
                       del cobrador. Una transferencia a la oficina no llena la
                       billetera de billetes que no están en ella. */
                    efectivo: entraAlFajo(pagoGuardado.metodoPago, pagoGuardado.metodoPagoId,
                      new Set(metodosPago.filter((x) => x.esDelCobrador).map((x) => x.id))),
                  }
                })()
              : null}
            /* FUERA DE UN RECORRIDO (la ficha, las listas, el QR) no hay cifra del
               día a mano: el recibo la pide después de guardar, del resumen del
               inicio. «Llevas hoy» tiene que salir en TODO cobro, no solo en la
               ruta (el dueño, 19 sep). Mismas dos excepciones que arriba: sin
               señal no cuenta todavía, y un recargo o descuento no es plata. */
            cargarProgresoDia={(!(rutaNav?.esperadoHoy > 0) && !off && !['recargo', 'descuento'].includes(tipo))
              ? async () => {
                  const d = await cargarDiaCobrado(pagoGuardado.montoPagado)
                  return d && {
                    ...d,
                    formatear: (n) => formatMoney(n),
                    efectivo: entraAlFajo(pagoGuardado.metodoPago, pagoGuardado.metodoPagoId,
                      new Set(metodosPago.filter((x) => x.esDelCobrador).map((x) => x.id))),
                  }
                }
              : undefined}
            /* Sin `id` en el servidor no hay dónde colgar la foto, así que el
               pago guardado sin señal no la ofrece. */
            evidencia={(pagoGuardado?.id && !off) ? {
              url: fotoEvidencia,
              subiendo: subiendoFoto,
              onAdjuntar: () => fotoInputRef.current?.click(),
            } : null}
            onWhatsApp={reciboCliente === 'nada' ? null : () => setModalWA(true)}
            /* Los dos hacen la acción de verdad, no abren un paso intermedio. El
               checklist de «qué campos salen en el impreso» sigue existiendo,
               pero es configuración del cliente y no tiene por qué interponerse
               cada vez que alguien quiere el papel. */
            /* Abre la VISTA PREVIA, no la hoja del teléfono. El cobrador ve
               el papel antes de que salga hacia el chat del cliente. */
            onGuardarImagen={() => setPrevioAbierto(true)}
            onImprimir={() => imprimirRecibo({
              cliente, prestamo: prestamoWA, pago: pagoGuardado, orgNombre, camposRecibo: camposLocal,
            })}
            onSiguiente={rutaInfo ? navigateNextInRuta : null}
            siguienteNombre={rutaInfo && !rutaInfo.isLast ? rutaInfo.next?.nombre : null}
            onCerrar={handleCerrar}
          />
        </div>

        <input
          ref={fotoInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) subirFotoEvidencia(f)
            e.target.value = ''
          }}
        />

        {/* Montada SIEMPRE, no dentro de un `&&`: ver [[hoja_inferior_primer_cuadro]]. */}
        <HojaReciboPrevio
          sinCompartir={reciboCliente === 'nada'}
          abierta={previoAbierto}
          onCerrar={() => setPrevioAbierto(false)}
          dibujar={dibujarRecibo}
          cliente={cliente}
          prestamo={prestamoWA}
          pago={pagoGuardado}
          orgNombre={orgNombre}
          camposRecibo={camposLocal}
        />

        <HojaWhatsApp
          open={modalWA}
          onClose={() => setModalWA(false)}
          cliente={cliente}
          prestamo={prestamoWA}
          pago={pagoGuardado}
          orgNombre={orgNombre}
          ocultarSaldo={ocultarSaldoWA}
          organizationId={organizationId}
          camposRecibo={camposLocal}
        />
      </div>,
      document.body,
    )
  }

  // «cuota 13 de 24». Dice A QUIÉN se le cobra y por dónde va: con la ficha tapada
  // detrás de la hoja, sin esto el cobrador teclea a ciegas.
  const contextoCuota = (() => {
    const porPeriodo = { diario: 1, semanal: 7, quincenal: 15, mensual: 30 }[prestamo?.frecuencia] ?? 1
    const total = prestamo?.cuotasAmortizacion?.length
      || (prestamo?.diasPlazo ? Math.round(prestamo.diasPlazo / porPeriodo) : 0)
    const pendientes = Number(prestamo?.cuotasPendientes ?? 0)
    if (!(total > 0) || !(pendientes > 0) || pendientes > total) return null
    return `cuota ${total - pendientes + 1} de ${total}`
  })()

  // ¿En ESTE préstamo el pago de interés sube la deuda? Es la pregunta que
  // separa «paga lo que ya debía» de «compra tiempo», y de ella cuelgan el
  // texto de la hoja, la proyección del saldo y lo que hace el servidor.
  //
  // La hoja siempre recibe el préstamo con `cuotasAmortizacion` cargadas (la
  // ficha las incluye), así que el guardia de `elInteresSubeLaDeuda` no salta.
  const subeLaDeuda = elInteresSubeLaDeuda(prestamo ?? {})
  // Con tabla, el abono a capital rehace las cuotas: otro texto y sin «ahorro» (#32).
  const conTablaAbono = tieneTablaAmortizacion(prestamo ?? {})
  /* ── EL PRÉSTAMO ABIERTO: EL INTERÉS NO BAJA EL CAPITAL ──
     Cobrar el interés por encima de lo ya debido asienta el mes que corre (lo
     hace el servidor, `periodoEnCursoAbierto`). La hoja tiene que contarlo o
     enseña el capital bajando. */
  const esAbierto = esAbiertoConDevengo(prestamo ?? {})
  const capitalAbierto = esAbierto
    ? Math.round(Number(prestamo?.capitalRestante ?? calcularCapitalRestante(prestamo ?? {})) || 0) : 0
  const interesQueNace = (() => {
    if (!esAbierto || !['intereses', 'completo'].includes(tipo)) return 0
    const debido = Math.max(0, Math.round(Number(saldoPendiente ?? 0) - capitalAbierto))
    /* Un «completo» también asienta el mes que corre cuando pasa de lo vencido
       (el servidor, 5 nov 2026). Repartido a mano, lo que cuenta es la parte de
       interés: esa es la que entra como «intereses». */
    const aInteres = tipo === 'completo' && interesManual != null ? Number(interesManual) : Number(monto)
    /* Con lo que sobra a capital (lo que viene marcado), el cobro no pasa de lo
       vencido como interés: el período que corre no se adelanta. */
    if (tipo === 'completo' && interesManual == null && sobranteA === 'capital') return 0
    if (!(Math.round(aInteres || 0) > debido)) return 0
    const enCurso = periodoEnCursoAbierto(prestamo)
    if (!enCurso || (prestamo?.devengos ?? []).some((d) => d.periodo === enCurso.periodo)) return 0
    return enCurso.interesPeriodo
  })()

  /* ── LO QUE CUESTA COMPRAR UN PERÍODO ─────────────────────────────────────
   *
   * «Le compra tiempo» abre con el campo VACÍO a propósito —heredar la cuota
   * subía la deuda $175.000 de un toque— pero eso dejaba al cobrador teclear de
   * memoria, en la puerta, la única cifra que ahí significa algo. El sistema
   * sabe la tasa, la frecuencia y el capital que queda vivo.
   *
   * ⚠ SIGUE SIN RELLENARSE SOLO. El servidor lo dice desde agosto: «el monto lo
   *   pone el prestamista porque es lo que pactó con ESE cliente; adivinarlo
   *   sería inventar una cifra». Esto no lo adivina: lo OFRECE con su nombre, y
   *   hay que tocarlo. Quien pactó otra cosa escribe otra cosa.
   *
   * Y por eso el rótulo dice «Interés de una quincena» y no «pago mínimo»: no
   * hay mínimo pactado en ninguna parte: hay lo que la tasa de este préstamo da
   * por un período. */
  const interesDelPeriodo = subeLaDeuda ? interesQueCompraUnPeriodo(prestamo) : null

  /* ══ COBRAR EL INTERÉS Y APLAZAR, EN EL MISMO GESTO ══════════════════════
   *
   * «Yo tengo clientes que en la quincena no me pueden dar la cuota, pero me
   *  dan el interés. Lo que hago es recibir el interés hoy y la cuota queda
   *  para la próxima quincena, pero sigue siendo igual.»
   *   — un prestamista, 16 ago 2026, explicando por qué seguía en Excel.
   *
   * El cobro del interés ya hacía su parte —la cuota no baja y la deuda sube—
   * pero mover la fecha era irse a otra pantalla. Aquí se ofrece en el mismo
   * sitio, y el servidor hace las dos cosas en la misma petición: si se hiciera
   * en dos, la segunda podía fallar y dejar el interés cobrado sin el aplazo.
   *
   * ⚠ ENCENDIDO POR DEFECTO, PERO A LA VISTA Y CON LA FECHA ESCRITA. Cobrar
   *   solo el interés en modo clásico ES comprar tiempo: si no se aplaza, el
   *   cliente aparece debiendo mañana lo mismo que hoy. Se apaga con un toque
   *   para el caso contrario —«me paga el interés y mañana trae la cuota»—.
   *
   * ⚠ SOLO donde el interés sube la deuda. Con tabla de amortización el interés
   *   ya estaba pactado y aplazar movería un calendario que nadie renegoció. */
  /* ⚠ `aplazar` NO SE DECLARA AQUÍ: es un hook y arriba hay dos salidas.
   *
   * Estaba en esta línea y rompía la pantalla justo al guardar el pago.
   * Reportado el 16 ago 2026: «estoy tratando de pasar los pagos y no se le va
   * el comprobante al cliente». Medido en producción: 15 caídas en una hora, en
   * 4 negocios, 4 usuarios y 3 clases de teléfono distintos.
   *
   * El orden es el fallo: mientras se escribe el pago, `exitoso` es falso y este
   * hook se ejecuta. Al guardarlo, `exitoso` pasa a true y el componente sale
   * ANTES por el `return` del comprobante (línea ~564), así que el hook ya no
   * corre. React cuenta un hook menos que en el render anterior y revienta con
   * el error #300 — y el prestamista ve la pantalla de «no podemos conectarnos»
   * EN LUGAR del recibo. El pago sí quedó guardado; lo que se cae es enseñarlo.
   *
   * La declaración se fue arriba con los demás `useState`. Aquí solo quedan los
   * valores derivados, que son cuentas y pueden ir donde sea. */
  const puedeAplazar = tipo === 'intereses' && subeLaDeuda && Boolean(prestamo?.proximoCobro)

  /* La fecha que se anuncia es LA MISMA que va a guardar el servidor: el préstamo
     con un período comprado más (lib/dinero/tiempo-comprado.js). Solo se puede
     cuando llega el préstamo entero (la ficha); las tarjetas de la ruta y de
     Cobros de hoy no traen `periodosComprados` y siguen con el salto de siempre,
     que en los calendarios normales da lo mismo (20 nov 2026). */
  const fechaAplazada = puedeAplazar
    ? ((typeof prestamo?.periodosComprados === 'number' && prestamo?.fechaInicio && prestamo?.cuotaDiaria > 0
        ? calcularProximoCobro({ ...prestamo, periodosComprados: prestamo.periodosComprados + 1, proximoCobroManual: null, proximoCobroPorInteres: false })
        : null)
      ?? siguientePeriodo(prestamo.proximoCobro, prestamo?.frecuencia, prestamo?.diaCobroMes, prestamo))
    : null

  // «¿A qué se aplica?» — las tres de la lámina.
  //
  // «Interés» SALE SIEMPRE desde el 2 ago 2026. Antes se escondía en cuota fija
  // con este argumento: «el interés ya viene dentro del total y no hay nada que
  // pagar por separado». La premisa era cierta y la conclusión no: en la calle el
  // cliente SÍ le paga a veces solo el interés, y el modo clásico son 2.886 de los
  // 5.134 préstamos vivos. El botón faltaba justo donde más se necesitaba.
  //
  // Lo que cambia es lo que SIGNIFICA, no si se puede:
  //   · CON tabla → paga el interés que ya debía. La deuda no sube.
  //   · SIN tabla → compra tiempo. El capital no baja y el total SUBE.
  // Lo decide `elInteresSubeLaDeuda`, y la hoja lo explica antes de confirmar.
  /* ⚠ SIN TABLA, «SOLO INTERÉS» SUBE LA DEUDA, y eso pide el permiso de
     gestionar préstamos (el servidor lo exige). Se ofrecía a todos y el
     cobrador sin permiso se enteraba DESPUÉS de deslizar —y sin señal el cobro
     quedaba en la cola rebotando— (decisión del dueño, DETALLES-PRESTAMOS #38).
     Con tabla el interés ya se debía: ese sí lo cobra cualquiera. */
  const puedeCobrarSoloInteres = !subeLaDeuda || puedeGestionarPrestamos
  const aplicacionesDePago = [
    { id: 'completo', etiqueta: 'Cuota' },
    { id: 'capital', etiqueta: 'Capital' },
    ...(puedeCobrarSoloInteres ? [{ id: 'intereses', etiqueta: 'Interés' }] : []),
  ]

  // ── Vista formulario ──────────────────────────────────────────
  const tituloModal =
    tipo === 'recargo' ? 'Agregar recargo' :
    tipo === 'descuento' ? 'Aplicar descuento' :
    tipo === 'capital' ? 'Abono a capital' :
    // «Pago a intereses» describe el caso CON tabla: paga el interés que ya
    // debía. Sin tabla el título tiene que decir lo otro, que es lo que de
    // verdad pasa — el capital no baja y el préstamo se alarga.
    tipo === 'intereses' ? (subeLaDeuda ? 'Solo interés' : 'Pago a intereses') :
    'Registrar pago'
  const labelBoton =
    tipo === 'recargo' ? 'Aplicar recargo' :
    tipo === 'descuento' ? 'Aplicar descuento' :
    tipo === 'capital' ? 'Confirmar abono' :
    tipo === 'intereses' ? 'Confirmar pago' :
    'Confirmar pago'

  // Aviso de excedente: en modos simples (cuota fija/clasico) pagar mas que la
  // cuota adelanta cuotas SIN perdonar interes (el interes ya viene en el total).
  // Si el prestamista queria reducir capital, debe usar "A capital". El cliente
  // reporto que no podia distinguir el destino del excedente: este aviso lo hace
  // explicito y ofrece la eleccion. En modos con tabla la semantica es otra (no aplica).
  const esModoSimpleExcedente = !['lineal', 'lineal_dinamico', 'solo_interes', 'saldo'].includes(prestamo?.modoInteres)
  // Contra lo que debe HOY, no contra una cuota: ponerse al día no es «de más» (#61).
  const cuotaRefExcedente = Math.max(Math.round(cuotaDiaria ?? 0), Math.round(montoAlDia || 0))
  const excedentePago = Math.round(Number(monto) || 0) - cuotaRefExcedente
  const mostrarAvisoExcedente =
    esModoSimpleExcedente &&
    (tipo === 'completo' || tipo === 'parcial') &&
    cuotaRefExcedente > 0 &&
    excedentePago > 100 &&
    Math.round(Number(monto) || 0) < Math.round(saldoPendiente ?? 0)

  // Lo que el formulario viejo explicaba en sus dos recuadros de color, para que
  // baje a la hoja. Es la única pieza que capital e interés tenían y la hoja no:
  // sin ella, «Capital» y «Cuota» se ven igual y nadie sabe qué cambia al elegir.
  // El ahorro en intereses se calcula IGUAL que en el formulario (era su única
  // cuenta propia); no se inventa nada nuevo.
  /* ══ CUÁNTO VA A INTERÉS Y CUÁNTO A CAPITAL, EN UN ABIERTO (5 nov 2026) ═══
   *
   * Inversiones Jk: «que el cliente quiera asignar una parte de ese dinero a
   * intereses y otra a capital, y que él pueda decidir cuánto». Juan Carlos lo
   * hacía en dos cobros —uno «Interés», otro «Capital»— y al rehacerlos se le
   * descuadró el préstamo de Yaneris Díaz.
   *
   * Sin tocar nada, el reparto es el del servidor (lib/dinero/recorrido-abierto.js):
   * primero el interés que hay por cobrar —lo vencido y el mes que corre—, el
   * resto a capital; se guarda UN «completo», como siempre. Si se cambia, se
   * guardan dos pagos con su tipo: «intereses» y «capital». El interés no puede
   * pasar de lo cobrable: el servidor tampoco lo acepta. */
  const repartoAbierto = (() => {
    if (!esAbierto || tipo !== 'completo') return null
    const total = Math.round(Number(monto) || 0)
    if (!(total > 0)) return null
    const { tope: topeDeInteres, separar, vencido = topeDeInteres } = interesDeUnCobroAbierto(prestamo)
    const tope = Math.min(total, topeDeInteres)
    const manual = interesManual != null
      ? Math.min(tope, Math.max(0, Math.round(Number(interesManual) || 0)))
      : null
    /* ¿Trae más que lo vencido, y eso iría a adelantar el período que corre?
       Entonces se pregunta (`sobranteA`). Con «A capital», solo lo vencido es
       interés y el resto se guarda aparte como capital. */
    const preguntaSobrante = manual == null && !separar && total > vencido && topeDeInteres > vencido
    const sobranteACapital = preguntaSobrante && sobranteA === 'capital'
    const interes = manual ?? (sobranteACapital ? Math.min(total, vencido) : tope)
    return {
      total, tope, interes, capital: total - interes, aMano: manual != null && manual !== tope, separar,
      vencido, preguntaSobrante, sobranteACapital, sobra: Math.max(0, total - vencido),
    }
  })()

  const explicacionAplicacion = (() => {
    if (repartoAbierto) {
      return {
        titulo: 'Así se reparte',
        texto: repartoAbierto.capital > 0 && repartoAbierto.interes <= 0
          ? `Todo a capital: queda en ${formatMoney(Math.max(0, capitalAbierto - repartoAbierto.capital))}.`
          : repartoAbierto.capital > 0
          ? `${formatMoney(repartoAbierto.interes)} a interés y ${formatMoney(repartoAbierto.capital)} a capital: el capital queda en ${formatMoney(Math.max(0, capitalAbierto - repartoAbierto.capital))}.`
          : `Todo a interés. El capital sigue en ${formatMoney(capitalAbierto)}.`,
        cifra: null,
      }
    }
    if (tipo === 'capital') {
      /* ⚠ CON TABLA NO «TERMINA ANTES»: el servidor rehace las cuotas que faltan
         desde el saldo, con el mismo número y las mismas fechas. Bajan las
         cuotas y el final se queda. Y el ahorro de la fórmula de los préstamos
         sin tabla ahí no vale (DETALLES-PRESTAMOS #32): se calla antes que mentir. */
      if (conTablaAbono) {
        return {
          titulo: 'Abono a capital',
          texto: 'Baja el capital y con él las próximas cuotas. El préstamo termina en la misma fecha.',
          cifra: null,
        }
      }
      /* En un abierto el abono no «ahorra» nada este mes: baja el capital y con
         él el interés de los meses que vienen (lib/dinero/abono-capital.js). */
      if (esAbierto) {
        const queda = Math.max(0, Math.round(capitalAbierto - (Number(monto) || 0)))
        return {
          titulo: 'Abono a capital',
          texto: `Baja el capital a ${formatMoney(queda)}. Desde el próximo período el interés se cobra sobre ese capital.`,
          cifra: null,
        }
      }
      const ahorro = interesQueAhorraUnAbono({
        monto, tasaInteres: prestamo?.tasaInteres, diasPlazo: prestamo?.diasPlazo, fechaInicio: prestamo?.fechaInicio,
      })
      /* ⚠ EN CLÁSICO EL ABONO CUENTA COMO CUOTAS ADELANTADAS (DETALLES-PRESTAMOS
         #63, decisión de Carlos del 18 oct: la regla se queda). La hoja decía
         «el préstamo termina antes» y lo que pasa es otra cosa: descuenta el
         interés y el cliente no paga las próximas cuotas que cubre ese monto.
         El recibo enseña el próximo cobro: aquí no se calcula otra fecha. */
      if (prestamo?.modoInteres === 'fijo') {
        const cuota = Math.round(cuotaDiaria ?? 0)
        const pagado = Math.round(prestamo?.totalPagado ?? 0)
        const m = Math.round(Number(monto) || 0)
        const cubre = cuota > 0 ? Math.floor((pagado + m) / cuota) - Math.floor(pagado / cuota) : 0
        return {
          titulo: 'Abono a capital',
          texto: cubre > 0
            ? `Descuenta el interés que ahorra y cubre ${cubre === 1 ? 'la próxima cuota' : `las próximas ${cubre} cuotas`}: hasta entonces no le toca cobro.`
            : 'Descuenta el interés que ahorra. No alcanza a cubrir una cuota: el próximo cobro sigue igual.',
          cifra: ahorro > 0 ? { etiqueta: 'Ahorro en intereses', valor: formatMoney(ahorro) } : null,
        }
      }
      return {
        titulo: 'Abono a capital',
        texto: 'Reduce el capital y los intereses sobre ese monto. El préstamo termina antes.',
        cifra: ahorro > 0 ? { etiqueta: 'Ahorro en intereses', valor: formatMoney(ahorro) } : null,
      }
    }
    if (tipo === 'intereses' && esAbierto) {
      // Un préstamo abierto no tiene cuotas de capital que se venzan: el texto
      // de la tabla («el capital de la cuota sigue vencido… queda en mora») le
      // decía a Inversiones Jk algo que no pasa.
      return {
        titulo: 'Pago a intereses',
        texto: `Paga el interés del ${PERIODO_DEL[prestamo?.frecuencia] ?? 'mes'}. El capital no baja: sigue en ${formatMoney(capitalAbierto)}. `
          + 'Si además abona capital, regístralo aparte en «Capital».',
        cifra: null,
      }
    }
    if (tipo === 'intereses') {
      // Las dos cosas que puede significar «me pagó el interés» son DISTINTAS y
      // el texto tiene que decir cuál es. Con la frase de la tabla en un préstamo
      // clásico, el prestamista leería «cubre las cuotas vencidas» y lo que de
      // verdad pasa es que la deuda SUBE. Eso no se puede descubrir después de
      // guardar.
      if (subeLaDeuda) {
        const m = Math.round(Number(monto) || 0)
        return {
          titulo: 'Le compra tiempo',
          texto: 'El capital NO baja: el cliente paga la ganancia y sigue debiendo lo mismo. '
            + 'El préstamo se alarga y ese interés es tuyo.',
          // El SALDO no se mueve —sube el total y baja lo pagado, en la misma
          // cantidad— así que enseñarlo no dice nada. Lo que cambia, y es lo que
          // el dueño quiere ver, es lo que se gana por la espera.
          cifra: m > 0 ? { etiqueta: 'Tu ganancia sube', valor: formatMoney(m) } : null,
        }
      }
      /* ── ⚠ AQUÍ DECÍA «NO GENERA MORA ADICIONAL», Y ERA FALSO ──────────────
       *
       * Texto viejo: «Cubre solo los intereses de las cuotas vencidas. El
       * capital queda pendiente pero no genera mora adicional.»
       *
       * Sí la genera. En un préstamo CON TABLA la cuota es capital + interés:
       * pagar el interés deja el capital de esa cuota vencido, y el préstamo
       * sale en mora por esa parte en el mismo instante.
       *
       * Gustavo Figueroa (Inversiones Don Pacho) leyó esa frase y registró 36
       * pagos así —12 en Dinámico y 24 en Decreciente— antes de reportar que
       * «están quedando en mora y no deberían». Tenía razón: la app se lo dijo
       * mal. Su caso al peso, Marisol, 14 sep 2026:
       *
       *   cuota #1 = $325.000 · interés $75.000 + capital $250.000
       *   pagó los $75.000 → EN MORA · 1 día · $250.000
       *
       * 107 de sus 170 préstamos activos son Dinámicos, así que le iba a pasar
       * con todos. Y lo que él quiere —que el interés le compre tiempo— existe,
       * pero en los modos SIN tabla: por eso el texto lo manda ahí en vez de
       * dejarlo adivinando. Ver [[feature_interes_compra_tiempo]].
       */
      return {
        titulo: 'Pago a intereses',
        texto: 'Cubre el interés que ya debía. El capital de la cuota sigue vencido, '
          + 'así que el préstamo queda en mora por esa parte. Si lo que quieres es que el '
          + 'interés le compre tiempo y le corra la cuota, ese es el modo «Solo interés, '
          + 'capital al final».',
        cifra: null,
      }
    }
    return null
  })()

  // ── LAS HOJAS DE AJUSTE: T13-01 RECARGO Y T19-03 DESCUENTO ────────────────
  //
  // Mismo criterio que la hoja de pago: piel nueva, motor igual. El envío, la nota
  // obligatoria, el permiso de gestionar y la guardia de DESCUENTO_EXCESIVO siguen
  // siendo los de este archivo.
  //
  // El MOTIVO es obligatorio en los dos y ya lo era: se reutiliza `nota`, que es el
  // campo que el endpoint espera. Sin motivo no se puede confirmar, y eso se dice
  // apagando el botón en vez de dejar que el servidor lo rechace después.
  /* ⚠ VA EN LAS DOS SALIDAS: la hoja de cobro de abajo Y el formulario completo. Con
     una sola en el archivo, las pruebas pasaban y en la hoja nunca salía. */
  const preguntaMonto = (
    <PreguntaMontoRaro pregunta={montoRaro} formatMoney={formatMoney}
      onResponder={(valor, respuesta) => {
        setMontoRaro(null)
        fijarMonto(String(valor))
        handleSubmit({ respuestaMonto: respuesta, montoForzado: valor })
      }}
      onCambiar={() => setMontoRaro(null)} />
  )

  if ((tipo === 'recargo' || tipo === 'descuento') && !verFormularioCompleto) {
    const esRecargo = tipo === 'recargo'
    const montoNum = Math.round(Number(monto) || 0)
    const base = { ...(prestamo ?? {}), saldoPendiente, cuotaDiaria }
    const atajos = esRecargo ? atajosDeRecargo(base) : atajosDeDescuento(base)
    const atajoActivo = atajos.find((a) => a.monto === montoNum)?.id ?? null
    const datos = esRecargo ? adaptarRecargo(base, montoNum) : adaptarDescuento(base, montoNum)
    const sinMotivo = !nota.trim()
    // El tope del descuento se dice ANTES, no después de que el dueño le prometió el
    // perdón al cliente: el servidor lo rechaza con DESCUENTO_EXCESIVO.
    const pasaDelTope = !esRecargo && Boolean(datos?.excede)

    return (
      <HojaInferior
        abierta={open}
        onCerrar={onClose}
        titulo={esRecargo ? 'Recargo por mora' : 'Perdonarle una parte'}
        subtitulo={[
          cliente?.nombre,
          Number(prestamo?.diasMora ?? 0) > 0
            ? `lleva ${prestamo.diasMora} ${prestamo.diasMora === 1 ? 'día' : 'días'} de atraso`
            : null,
        ].filter(Boolean).join(' · ') || null}
        accion={
          <PieGestion
            onCancelar={onClose}
            onAceptar={handleSubmit}
            textoAceptar={montoNum > 0
              ? `${esRecargo ? 'Aplicar' : 'Perdonar'} ${formatMoney(montoNum)}`
              : (esRecargo ? 'Aplicar' : 'Perdonar')}
            cifra={montoNum > 0 ? formatMoney(montoNum) : null}
            aceptando={loading}
            deshabilitado={!(montoNum > 0) || sinMotivo || pasaDelTope}
            error={error || (pasaDelTope
              ? `No puedes perdonar más de ${formatMoney(datos.tope)}: es todo lo que queda por cobrar.`
              : sinMotivo && montoNum > 0 ? 'Escribe el motivo: queda en el historial.' : null)}
            deslizar
          />
        }
      >
        {esRecargo ? (
          <Recargo
            monto={verMonto(monto)}
            onMonto={(v) => setMonto(leerMonto(v))}
            atajos={atajos}
            atajoActivo={atajoActivo}
            onAtajo={(a) => { if (a.monto) fijarMonto(String(a.monto)) }}
            motivo={nota}
            onMotivo={setNota}
            {...(datos ?? {})}
          />
        ) : (
          <Descuento
            monto={verMonto(monto)}
            onMonto={(v) => setMonto(leerMonto(v))}
            atajos={atajos}
            atajoActivo={atajoActivo}
            onAtajo={(a) => { if (a.monto) fijarMonto(String(a.monto)) }}
            motivo={nota}
            onMotivo={setNota}
            {...(datos ?? {})}
          />
        )}
      </HojaInferior>
    )
  }

  // ── LA HOJA DE T02-04 / T08-01 ─────────────────────────────────────────────
  //
  // Es el camino del 90%: un pago normal. Lo RARO —recargo, descuento y abono por
  // días— sigue detrás del enlace, que es lo que dice el pie de la lámina.
  //
  // CAPITAL E INTERÉS NO SON «LO RARO». La hoja los ofrece como botones de primera
  // fila en «¿A qué se aplica?», y mandarlos al formulario viejo desmontaba la hoja
  // debajo del dedo: el dueño lo reportó como «cambia por el modal viejo». Un botón
  // de esta hoja tiene que resolverse EN esta hoja. Lo que el formulario viejo sabía
  // hacer y aquí faltaba —explicar a dónde va la plata y dejar apuntar el motivo—
  // baja con la hoja; el envío es el mismo `handleSubmit` de siempre.
  const esPagoNormal = tipo === 'completo' || tipo === 'parcial'
    || tipo === 'capital' || tipo === 'intereses'
  // ── EL ENLACE DICE LO QUE DE VERDAD ABRE ──
  // Decía «Recargo, descuento y abono por días» y abría el FORMULARIO
  // VIEJO, el de antes del rediseño. Reportado con captura: «abre el modal
  // viejo, creo que eso está mal».
  //
  // El recargo y el descuento YA tienen sus hojas nuevas —se llega por
  // «Gestión»—, así que nombrarlos aquí mandaba al sitio viejo por un camino
  // que ya existe mejor. Lo que NO se rehízo es el ABONO POR DÍAS: su
  // deslizador solo vive en ese formulario.
  //
  // El enlace se queda —quitarlo perdería el abono por días— pero deja de
  // prometer recargo y descuento.
  if (esPagoNormal && !verFormularioCompleto) {
    const medios = mediosParaHoja(metodosPago, (nombre) => getPlataformaInfo(nombre)?.color)
    // Qué casilla está marcada. En la DB `metodoPago` solo dice
    // efectivo/transferencia; la cuenta concreta la dice `metodoPagoId`. Son dos
    // campos y confundirlos descuadra la caja por cuenta.
    const medioElegido = metodoPago === 'transferencia' && metodoPagoId ? metodoPagoId : 'efectivo'
    const elegido = medioAGuardar(medios, medioElegido)

    const montoNum = Math.round(Number(monto) || 0)
    // Lo mismo que la Ruta: más que el saldo no se confirma (#29).
    const pasaDelSaldo = !['recargo', 'descuento'].includes(tipo) && montoNum > Math.round(saldoPendiente ?? 0)
    // `montoAlDia` y `cancelarHoy` los manda la pagina: el primero lo calcula
    // el servidor con los festivos de la organizacion, el segundo viene del
    // endpoint de liquidacion. Si no llegan, esos dos atajos no salen.
    //
    // Y SOLO EN UN COBRO NORMAL. Los tres —«Cuota», «Al día», «Cancelar hoy»—
    // responden a la pregunta de la cuota, y en un abono a capital ninguno
    // significa nada: la gracia del abono es que el dueño elige cuánto. Ofrecer
    // «Cuota» ahí sugiere una cifra que no es la del tipo elegido, y esta es la
    // pantalla donde una cifra sugerida termina cobrada.
    //
    // La excepción es «Interés» cuando compra tiempo: ahí la pregunta SÍ tiene
    // una respuesta que el sistema conoce —lo que la tasa da por un período— y
    // es un atajo suyo, no uno de la cuota. Sale solo, sin los otros tres.
    const conAtajos = tipo === 'completo' || tipo === 'parcial'
    const atajos = conAtajos
      ? atajosDeMonto({ saldoPendiente, cuotaDiaria, montoAlDia, cancelarHoy: onCancelarHoy ? cancelarHoy : 0 })
      : tipo === 'intereses' && interesDelPeriodo
        ? [{
            id: 'interesperiodo',
            etiqueta: `${interesDelPeriodo.etiqueta} ${formatMoney(interesDelPeriodo.monto)}`,
            monto: interesDelPeriodo.monto,
          }]
        : []
    const atajoActivo = atajos.find((a) => a.monto === montoNum)?.id ?? null

    /* ¿Se queda corto o paga de más frente a la cuota? Con la MISMA regla que
       guarda el servidor (`cuotaDeReferencia`), para que lo que se ve aquí sea
       lo que después dice el historial. Solo en un cobro de cuota. */
    const refServidor = Math.round(Number(cuotaQueToca ?? cuotaSrv) || 0)
    const refCuota = !conAtajos ? null
      : refServidor > 0 ? Math.min(refServidor, Math.round(saldoPendiente ?? refServidor))
        : cuotaDeReferencia({ cuota: cuotaDiaria, saldo: saldoPendiente, alDia: montoAlDia })
    const comoVa = refCuota && montoNum > 0 ? comoFueElPago({ tipo: 'completo', montoPagado: montoNum, cuotaEsperada: refCuota }) : null
    /* ⚠ LO ATRASADO NO ES «DE MÁS» (DETALLES-PRESTAMOS #61). La cuota de
       referencia tiene tope de UNA cuota aunque deba diez, así que ponerse al
       día salía «paga $120.000 de más… Cambiar a abono a capital»: la hoja
       empujaba a registrar como abono a capital lo que era pagar lo vencido.
       De más es solo lo que pasa de lo que debe HOY (`montoAlDia`). */
    const debeHoy = Math.max(refCuota ?? 0, Math.round(montoAlDia || 0))
    const pagaLoAtrasado = comoVa?.clase === 'extra' && debeHoy > (refCuota ?? 0) && montoNum <= debeHoy
    const notaDeCuota = comoVa?.clase === 'parcial'
      ? { tono: 'parcial', texto: `Pago parcial: le tocaba ${formatMoney(refCuota)} y quedan faltando ${formatMoney(-comoVa.diferencia)}.` }
      : pagaLoAtrasado
        ? { tono: 'parcial', texto: montoNum === debeHoy
            ? `Paga lo atrasado: con ${formatMoney(montoNum)} queda al día.`
            : `Paga parte de lo atrasado: para quedar al día le faltan ${formatMoney(debeHoy - montoNum)}.` }
        : comoVa?.clase === 'extra'
          ? notaDePagoDeMas(prestamo?.modoInteres, debeHoy, montoNum - debeHoy, montoNum < Math.round(saldoPendiente ?? 0)
            ? () => { setTipo('capital'); setDiasAbonados(null) }
            : null, formatMoney, { alDia: debeHoy > (refCuota ?? 0), abierto: esAbierto })
          : null

    const { filas } = adaptarDespuesDelPago(
      { ...(prestamo ?? {}), saldoPendiente, cuotaDiaria },
      {
        monto: montoNum,
        tipo,
        // Si el interés SUBE la deuda, el saldo no se mueve: entra la plata y a
        // la vez crece el total. El adaptador no puede saberlo solo.
        interesSubeLaDeuda: subeLaDeuda,
        deudaQueNace: interesQueNace,
        // El interés que perdona el abono a capital, con la cuenta del servidor (#64).
        deudaQueSeVa: tipo === 'capital' && !conTablaAbono && montoNum > 0
          ? interesQueAhorraUnAbono({ monto: montoNum, tasaInteres: prestamo?.tasaInteres, diasPlazo: prestamo?.diasPlazo, fechaInicio: prestamo?.fechaInicio, abierto: esAbierto })
          : 0,
        metodoPago,
        nombreCuenta: elegido.nombreCuenta,
        enFajo: entraAlFajo(metodoPago, metodoPagoId, new Set(metodosPago.filter((x) => x.esDelCobrador).map((x) => x.id))),
        /* ⚠ EL PRÓXIMO COBRO DESPUÉS DEL PAGO SOLO SE SABE SI SE APLAZA.
           Se pintaba `prestamo.proximoCobro`, que es la fecha de ANTES de pagar:
           «Próximo cobro: hoy» justo encima del botón que paga hoy, y con el
           aplazo encendido una fecha distinta a la del interruptor
           (DETALLES-PRESTAMOS #33). No se recalcula aquí —ya hay tres funciones
           que responden a eso—: sin aplazo la fila se calla; con aplazo dice la
           fecha que el propio interruptor promete. */
        proximoCobroTexto: puedeAplazar && aplazar && fechaAplazada ? formatFechaCobroRelativa(fechaAplazada) : null,
        proximoCobroFuturo: Boolean(puedeAplazar && aplazar && fechaAplazada),
      },
    )

    // ── LO QUE NECESITA LA HOJA DE «ABONAR POR DÍAS» ──
    // `cuota × días`, con tope el saldo: pedir 30 días cuando quedan 12 no
    // puede proponer más de lo que se debe.
    const cuotaDia = Math.max(1, Math.round(cuotaDiaria ?? 1))
    const techo = Math.round(saldoPendiente ?? 0)
    const diasParaHoja = diasAbonados || 1
    const montoDeLosDias = Math.min(cuotaDia * diasParaHoja, techo)

    // Cuántos días representa un monto, para que el deslizador acompañe al
    // atajo en vez de quedarse en 1 mientras el monto dice otra cosa.
    const diasDeMonto = (m) => Math.min(30, Math.max(1, Math.round((Number(m) || 0) / cuotaDia)))

    const atajosDeDias = [
      Number(prestamo?.montoEnMora) > 0 && {
        id: 'mora', tono: 'mora', montoExacto: true,
        texto: Number(prestamo?.cuotasEnMora) > 0
          ? `Pagar mora · ${prestamo.cuotasEnMora} ${prestamo.cuotasEnMora === 1 ? 'cuota' : 'cuotas'}`
          : 'Pagar mora',
        monto: Math.min(Math.round(prestamo.montoEnMora), techo),
        dias: diasDeMonto(Math.min(Math.round(prestamo.montoEnMora), techo)),
      },
      Number(prestamo?.montoParaPonerseAlDia) > 0
        && Number(prestamo?.montoParaPonerseAlDia) !== Number(prestamo?.montoEnMora) && {
        id: 'aldia', montoExacto: true,
        texto: 'Ponerse al día',
        monto: Math.min(Math.round(prestamo.montoParaPonerseAlDia), techo),
        dias: diasDeMonto(Math.min(Math.round(prestamo.montoParaPonerseAlDia), techo)),
      },
    ].filter(Boolean)

    // Las próximas pendientes, solo en los modos que llevan tabla. El faltante
    // de una cuota no suele ser un número redondo de días: por eso se pone tal
    // cual en vez de pasarlo por el deslizador.
    const cuotasPendientesHoja = (
      ['lineal', 'lineal_dinamico', 'solo_interes'].includes(prestamo?.modoInteres)
        && Array.isArray(prestamo?.cuotasAmortizacion)
        ? [...prestamo.cuotasAmortizacion]
            .sort((a, b) => a.numeroPeriodo - b.numeroPeriodo)
            .filter((f) => (f.pagado || 0) < f.cuotaTotal)
            .slice(0, 3)
            .map((f) => ({
              id: f.numeroPeriodo,
              rotulo: `${({ diario: 'Día', semanal: 'Sem', quincenal: 'Qna', mensual: 'Mes' })[prestamo.frecuencia] || 'Per'} ${f.numeroPeriodo}`,
              monto: Math.round(Math.max(0, f.cuotaTotal - (f.pagado || 0))),
              vencida: Boolean(f.fechaEsperada && new Date(f.fechaEsperada) < new Date()),
              globo: prestamo.modoInteres === 'solo_interes' && f.numeroPeriodo === prestamo.cuotasAmortizacion.length,
            }))
        : []
    )

    return (
      <>
      <HojaInferior
        abierta={open}
        onCerrar={onClose}
        // El título lo decide el tipo, que ya lo sabía `tituloModal`: con
        // «Registrar pago» fijo, elegir «Capital» dejaba la hoja diciendo lo
        // mismo que antes de elegir y no había forma de saber qué se iba a hacer.
        titulo={tituloModal}
        subtitulo={[cliente?.nombre, contextoCuota].filter(Boolean).join(' · ') || null}
        accion={
          <PieRegistrarCobro
            // En un cobro normal es «Confirmar $27.500», tal cual la lámina. En
            // capital e interés el verbo importa —«Confirmar abono $50.000»—
            // porque es lo único que distingue lo que está a punto de pasar.
            textoConfirmar={(() => {
              const verbo = tipo === 'capital' ? 'Confirmar abono' : 'Confirmar'
              return montoNum > 0 ? `${verbo} ${formatMoney(montoNum)}` : verbo
            })()}
            onConfirmar={handleSubmit}
            cifra={montoNum > 0 ? formatMoney(montoNum) : null}
            confirmando={loading}
            deshabilitado={!(montoNum > 0) || pasaDelSaldo}
            error={error || (pasaDelSaldo ? `Es más de lo que debe (${formatMoney(Math.round(saldoPendiente ?? 0))}).` : null)}
            recibo={enviarRecibo}
            onRecibo={reciboCliente === 'nada' ? null : cambiarRecibo}
            deslizar
          />
        }
      >
        <RegistrarCobro
          fmtAtajo={formatMoney}
          // Si el teléfono no va a dar la ubicación, se dice ANTES de cobrar.
          // Un recargo o un descuento no llevan ubicación: tampoco su aviso.
          aviso={<>{preguntaAnulado}<AvisoUbicacion activo={open && !['recargo', 'descuento'].includes(tipo)} /></>}
          notaPrestamo={prestamo?.nota || null}
          // Se VE agrupado y se GUARDA crudo: el estado va al servidor con
          // `Number(monto)`, y con puntos dentro eso daría NaN. El campo enseñaba
          // «20000», y con seis cifras seguidas —«1250000»— nadie distingue un
          // millón doscientos cincuenta mil de ciento veinticinco mil.
          monto={verMonto(monto)}
          onMonto={(v) => setMonto(leerMonto(v))}
          notaCuota={notaDeCuota}
          atajos={atajos}
          atajoActivo={atajoActivo}
          onAtajo={(a) => {
            if (a.id === 'cancelar' && onCancelarHoy) { onCancelarHoy(); return }
            fijarMonto(String(a.monto))
          }}
          aplicaciones={aplicacionesDePago}
          aplicacion={tipo}
          // La hoja NO se desmonta al cambiar de aplicación: las tres opciones
          // que pinta se resuelven aquí dentro.
          onAplicacion={(a) => {
            /* ⚠ AL PASAR A «INTERÉS» EL MONTO SE VACÍA, no se hereda la cuota.
               La hoja llega con la cuota puesta —$175.000— porque el caso normal
               es cobrarla. En «Solo interés» esa herencia es peligrosa: el
               bloque decía «Tu ganancia sube $175.000» y un toque de más subía
               la deuda esa cantidad, y ahora además aplazaría el cobro.

               Y contradecía lo que el propio servidor dice de este pago: «el
               monto lo pone el prestamista porque es lo que pactó con ESE
               cliente; adivinarlo sería inventar una cifra». Vaciarlo es
               obligar a escribir los $50.000 que se pactaron. */
            if (a.id === 'intereses') {
              /* ⚠ Y CON TABLA SE PONE LO COBRABLE, que antes no se ponía nada.
                 La casilla se quedaba con la CUOTA heredada —$266.667— y el
                 servidor solo acepta el interés —$100.000—: el cobrador leía
                 una cifra, confirmaba, y le salía un error. Aquí sí se puede
                 proponer un número porque las filas lo dicen; en los modos sin
                 tabla no existe y por eso ese camino vacía. */
              if (subeLaDeuda) fijarMonto('')
              else fijarMonto(String(Math.round(interesCobrableAhora(prestamo))))
            }
            setTipo(a.id)
          }}
          explicacion={explicacionAplicacion}
          // La nota solo en capital e interés: en un cobro normal es un campo más
          // que estorba en la pantalla que se opera de pie.
          nota={nota}
          onNota={explicacionAplicacion ? setNota : undefined}
          medios={medios}
          medio={medioElegido}
          onMedio={(m) => {
            const g = medioAGuardar(medios, m.id)
            setMetodoPago(g.metodoPago)
            setMetodoPagoId(g.metodoPagoId)
            setPlataforma(g.nombreCuenta || '')
          }}
          extraExplicacion={repartoAbierto ? (
            <div style={{ marginTop: 9, paddingTop: 11, borderTop: '1px solid var(--cf-border)', display: 'flex', flexDirection: 'column', gap: 9 }}>
              {/* ── LO QUE SOBRA DEL INTERÉS VENCIDO: SE PREGUNTA ──
                  Créditos pete, 18 nov 2026. Antes iba solo a adelantar el
                  interés del período que corre; él quería abonar a capital. */}
              {repartoAbierto.preguntaSobrante && (() => {
                const corte = periodoEnCursoAbierto(prestamo)?.periodo
                const opciones = [
                  { id: 'capital', texto: 'A capital', linea: `El capital queda en ${formatMoney(Math.max(0, capitalAbierto - repartoAbierto.sobra))}` },
                  { id: 'adelanto', texto: `Adelanto del interés${corte ? ` del ${fechaCortaDe(`${corte}T05:00:00.000Z`)}` : ''}`, linea: 'El capital no baja' },
                ]
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--cf-ink)' }}>
                      {repartoAbierto.vencido > 0
                        ? `Los ${formatMoney(repartoAbierto.sobra)} que pasan del interés vencido, ¿a dónde van?`
                        : `No debe interés todavía. Los ${formatMoney(repartoAbierto.sobra)}, ¿a dónde van?`}
                    </span>
                    <div role="radiogroup" aria-label="A dónde va lo que sobra" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      {opciones.map((o) => {
                        const activo = sobranteA === o.id
                        return (
                          <button key={o.id} type="button" role="radio" aria-checked={activo} onClick={() => setSobranteA(o.id)}
                            style={{
                              textAlign: 'left', padding: '10px 12px', borderRadius: 12, cursor: 'pointer', font: 'inherit', minHeight: 56,
                              background: activo ? 'var(--cf-ink)' : 'var(--cf-card)', color: activo ? 'var(--cf-card)' : 'var(--cf-ink)',
                              border: `1px solid ${activo ? 'var(--cf-ink)' : 'var(--cf-border)'}`,
                            }}>
                            <span style={{ display: 'block', fontSize: 14, fontWeight: 700 }}>{o.texto}</span>
                            <span style={{ display: 'block', fontSize: 12, opacity: 0.75, marginTop: 2 }}>{o.linea}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })()}
              {interesManual == null ? (
                <button type="button" onClick={() => setInteresManual(String(repartoAbierto.interes))}
                  style={{ alignSelf: 'flex-start', minHeight: 44, padding: '0 2px', background: 'none', border: 0, color: 'var(--cf-gold-dark)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                  Repartir distinto
                </button>
              ) : (
                <>
                  <MoneyInput
                    label={`A interés (hasta ${formatMoney(repartoAbierto.tope)})`}
                    value={interesManual}
                    onChange={(e) => setInteresManual(e.target.value)}
                  />
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
                    <span style={{ fontSize: 13, color: 'var(--cf-ink-2)' }}>A capital</span>
                    <span className="cf-fig" style={{ fontSize: 16, color: 'var(--cf-ink)' }}>{formatMoney(repartoAbierto.capital)}</span>
                  </div>
                  {Number(interesManual) > repartoAbierto.tope && (
                    <span style={{ fontSize: 12, color: 'var(--cf-red-dark)' }}>
                      De interés se le puede recibir hasta {formatMoney(repartoAbierto.tope)}; lo demás va a capital.
                    </span>
                  )}
                  <button type="button" onClick={() => setInteresManual(null)}
                    style={{ alignSelf: 'flex-start', minHeight: 44, padding: '0 2px', background: 'none', border: 0, color: 'var(--cf-gold-dark)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                    Volver al reparto automático
                  </button>
                </>
              )}
            </div>
          ) : puedeAplazar && fechaAplazada ? (
            <div style={{ marginTop: 9, paddingTop: 11, borderTop: '1px solid var(--cf-border)' }}>
              <FilaInterruptor
                etiqueta="Aplazar el próximo cobro"
                explicacion={`La cuota de ${formatMoney(Math.round(cuotaDiaria ?? 0))} queda para ${paraCuando(formatFechaCobroRelativa(fechaAplazada))}. No cambia de monto.`}
                encendido={aplazar}
                onCambiar={setAplazar}
              />
            </div>
          ) : null}
          despues={filas}
          textoLoRaro="Abonar por días"
          /* Abre con los días que ya representa el monto puesto (#62): con
             «Al día» en $132.000 decía «1 día de cuota · $132.000». */
          onLoRaro={() => {
            const d = montoNum > 0 ? diasDeMonto(montoNum) : 1
            setDiasAbonados(d)
            setSliderVisual(d)
            setVerAbonoDias(true)
          }}
        />
        </HojaInferior>

        {/* ── ABONAR POR DÍAS ──
            Va FUERA de la hoja de cobro y con su propia `HojaInferior`, no
            dentro: dos hojas anidadas comparten el velo y el gesto de cerrar,
            y cerrar la de arriba se llevaba la de abajo. Se apila encima. */}
        <HojaInferior
          abierta={verAbonoDias}
          onCerrar={() => setVerAbonoDias(false)}
          titulo="Abonar por días"
          subtitulo={[cliente?.nombre, `cuota ${formatMoney(Math.round(cuotaDiaria ?? 0))}`].filter(Boolean).join(' · ')}
          accion={
            <PieRegistrarCobro
              // La cifra del botón sale de `monto`, NO de recalcular los días:
              // si se pulsó «Pagar mora» el monto es exacto ($47.300) y no un
              // múltiplo de la cuota. Recalcular aquí lo pisaría.
              textoConfirmar={montoNum > 0 ? `Poner ${formatMoney(montoNum)}` : 'Poner el monto'}
              onConfirmar={() => {
                // NO cobra: deja el monto puesto y devuelve a la hoja de cobro,
                // que es donde se elige el medio y se confirma. Cobrar desde
                // aquí saltaría la pregunta de «¿cómo te pagó?».
                setTipo(montoNum >= (cuotaDiaria ?? 0) ? 'completo' : 'parcial')
                setVerAbonoDias(false)
              }}
              deshabilitado={!(montoNum > 0)}
            />
          }
        >
          <AbonoPorDias
            dias={diasParaHoja}
            visual={sliderVisual}
            // Lo que hay escrito, por lo mismo que el botón: tras «Pagar mora»
            // la cifra es la de la mora, no `cuota × días`.
            monto={montoNum > 0 ? montoNum : montoDeLosDias}
            onDias={handleAbonoDias}
            atajos={atajosDeDias}
            // El monto del atajo es EXACTO (la mora son $47.300, no «7 días»).
            // El deslizador se mueve solo para acompañar, pero manda la cifra:
            // por eso se fija después de `handleAbonoDias`, que la redondearía
            // a días enteros.
            onAtajo={(a) => {
              handleAbonoDias(a.dias)
              fijarMonto(String(Math.round(a.monto)))
              setSliderVisual(a.dias)
            }}
            cuotas={cuotasPendientesHoja}
            onCuota={(c) => {
              fijarMonto(String(Math.round(c.monto)))
              setTipo(c.monto >= (cuotaDiaria ?? 0) ? 'completo' : 'parcial')
              setDiasAbonados(null)
              setVerAbonoDias(false)
            }}
          />
        </HojaInferior>
      {preguntaMonto}
      </>
    )
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tituloModal}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>Cancelar</Button>
          <Button onClick={handleSubmit} loading={loading}>{labelBoton}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {preguntaAnulado}
        {error && (
          <div className="flex items-center gap-2 bg-[var(--cf-red-pill-bg)] border border-[color-mix(in_srgb,var(--cf-red-dark)_30%,transparent)] text-[var(--cf-red-dark)] text-sm rounded-[10px] px-4 py-3">
            {error}
          </div>
        )}

        <div className="flex justify-between items-center text-sm">
          <span className="text-[var(--cf-ink-3)]">Cuota</span>
          <span className="font-semibold text-[var(--cf-ink)] font-mono-display">{formatMoney(cuotaDiaria)}</span>
        </div>
        <div className="flex justify-between items-center text-sm">
          <span className="text-[var(--cf-ink-3)]">Saldo pendiente</span>
          <span className="font-semibold text-[var(--cf-ink)] font-mono-display">{formatMoney(saldoPendiente)}</span>
        </div>

        {/* Desglose de cuotas pendientes para modos con tabla de amortización */}
        {['lineal', 'lineal_dinamico', 'solo_interes'].includes(prestamo?.modoInteres) && prestamo?.cuotasAmortizacion?.length > 0 && (() => {
          const filas = [...prestamo.cuotasAmortizacion]
            .sort((a, b) => a.numeroPeriodo - b.numeroPeriodo)
            .filter(f => (f.pagado || 0) < f.cuotaTotal)
            .slice(0, 3)
          if (!filas.length) return null
          const totalFilas = prestamo.cuotasAmortizacion.length
          const LABEL_FREQ = { diario: 'Dia', semanal: 'Sem', quincenal: 'Qna', mensual: 'Mes' }
          const labelP = LABEL_FREQ[prestamo.frecuencia] || 'Per'
          return (
            <div className="rounded-[10px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-2.5 space-y-1.5">
              <p className="text-[15px] font-semibold text-[var(--cf-ink-3)]">
                Próximas cuotas pendientes
              </p>
              {filas.map(f => {
                const faltante = Math.round(Math.max(0, f.cuotaTotal - (f.pagado || 0)))
                const esBalloon = prestamo.modoInteres === 'solo_interes' && f.numeroPeriodo === totalFilas
                const vencida = f.fechaEsperada && new Date(f.fechaEsperada) < new Date()
                return (
                  <button
                    key={f.numeroPeriodo}
                    type="button"
                    onClick={() => {
                      fijarMonto(String(faltante))
                      setTipo(faltante >= (cuotaDiaria ?? 0) ? 'completo' : 'parcial')
                      setDiasAbonados(null)
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[var(--cf-fill)] transition-colors text-left"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[10px] font-medium" style={{ color: vencida ? 'var(--cf-red-dark)' : 'var(--cf-ink-3)' }}>
                        {labelP} {f.numeroPeriodo}
                      </span>
                      {esBalloon && (
                        <span className="text-[11px] font-bold px-1 py-px rounded-full" style={{ background: 'rgba(239,68,68,0.12)', color: 'var(--cf-red-dark)' }}>
                          Globo
                        </span>
                      )}
                      {vencida && (
                        <span className="text-[11px] font-bold px-1 py-px rounded-full" style={{ background: 'rgba(239,68,68,0.12)', color: 'var(--cf-red-dark)' }}>
                          Vencida
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-semibold font-mono-display" style={{ color: 'var(--cf-gold)' }}>
                      {formatMoney(faltante)}
                    </span>
                  </button>
                )
              })}
            </div>
          )
        })()}

        {/* Atajos para no recalcular mora / ponerse al dia manualmente.
            Al pulsar, calculamos cuantos dias equivale el monto y movemos
            tambien el slider de abono rapido para que el usuario vea visualmente
            el progreso. Si supera 30 dias (max del slider), se capea en 30. */}
        {tipo !== 'capital' && tipo !== 'recargo' && tipo !== 'descuento' && tipo !== 'intereses' && (() => {
          const cuota = Math.max(1, Math.round(cuotaDiaria ?? 1))
          const diasParaMonto = (m) => Math.min(30, Math.max(1, Math.round((Number(m) || 0) / cuota)))
          return (
          <div className="grid grid-cols-1 gap-2">
            {Number(prestamo?.montoEnMora) > 0 && (
              <button
                type="button"
                onClick={() => {
                  const montoFinal = Math.min(Math.round(prestamo.montoEnMora), Math.round(saldoPendiente ?? 0))
                  const dias = diasParaMonto(montoFinal)
                  fijarMonto(String(montoFinal))
                  setTipo('completo')
                  setDiasAbonados(dias)
                  setSliderVisual(dias)
                }}
                className="h-11 rounded-[12px] border border-[rgba(239,68,68,0.25)] bg-[rgba(239,68,68,0.08)] text-[var(--cf-red-dark)] text-sm font-semibold hover:bg-[rgba(239,68,68,0.15)] transition-colors"
              >
                Pagar mora
                {Number(prestamo?.cuotasEnMora) > 0 ? ` (${prestamo.cuotasEnMora} cuota${prestamo.cuotasEnMora === 1 ? '' : 's'})` : ''}
                {' · '}
                {formatMoney(prestamo.montoEnMora)}
              </button>
            )}

            {Number(prestamo?.montoParaPonerseAlDia) > 0 && Number(prestamo?.montoParaPonerseAlDia) !== Number(prestamo?.montoEnMora) && (
              <button
                type="button"
                onClick={() => {
                  const montoFinal = Math.min(Math.round(prestamo.montoParaPonerseAlDia), Math.round(saldoPendiente ?? 0))
                  const dias = diasParaMonto(montoFinal)
                  fijarMonto(String(montoFinal))
                  setTipo('completo')
                  setDiasAbonados(dias)
                  setSliderVisual(dias)
                }}
                className="h-11 rounded-[12px] border border-[rgba(245,197,24,0.3)] bg-[rgba(245,197,24,0.1)] text-[var(--cf-gold)] text-sm font-semibold hover:bg-[rgba(245,197,24,0.18)] transition-colors"
              >
                Ponerse al día · {formatMoney(prestamo.montoParaPonerseAlDia)}
              </button>
            )}
          </div>
          )
        })()}

        {/* Slider de abono rápido por días */}
        {tipo !== 'capital' && tipo !== 'recargo' && tipo !== 'descuento' && tipo !== 'intereses' && (() => {
          const val = diasAbonados || 1
          // Valor mostrado en el slider (puede ser fraccional durante la animacion)
          const visual = sliderVisual
          const SNAPS = [7, 15, 30]
          const isSnap = SNAPS.includes(val)
          const snapLabel = val === 7 ? '1 sem' : val === 15 ? 'Quinc.' : val === 30 ? '1 mes' : null
          const pctVisual = ((visual - 1) / 29 * 100)
          return (
          <div className="border-t border-[var(--cf-border)] pt-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-[15px] font-semibold text-[var(--cf-ink-3)]">
                Abono rápido por días
              </p>
              {diasAbonados && (
                <span className={`text-sm font-bold font-mono-display transition-colors ${isSnap ? 'text-[var(--cf-gold)]' : 'text-[var(--cf-green-dark)]'}`}>
                  {diasAbonados} {diasAbonados === 1 ? 'día' : 'días'}
                  {snapLabel && <span className="text-[10px] font-normal text-[var(--cf-ink-3)] ml-1">({snapLabel})</span>}
                  {' — '}{formatMoney(Number(monto))}
                </span>
              )}
            </div>
            {/* Track visual + thumb animado. Usamos un contenedor relative con
                un track de fondo, fill animado y thumb posicionado por porcentaje.
                El input range nativo va encima invisible para capturar el drag. */}
            <div className="relative h-6 flex items-center select-none">
              {/* Track de fondo */}
              <div className="absolute inset-x-0 h-2 rounded-full" style={{ background: 'var(--cf-fill)' }} />
              {/* Fill verde animado */}
              <div
                className="absolute h-2 rounded-full"
                style={{
                  width: `${pctVisual}%`,
                  background: 'linear-gradient(to right, color-mix(in srgb, var(--cf-green-dark) 85%, black), var(--cf-green-dark))',
                  boxShadow: pctVisual > 5 ? '0 0 6px rgba(34, 197, 94, 0.25)' : 'none',
                }}
              />
              {/* Thumb */}
              <div
                className="absolute w-5 h-5 rounded-full pointer-events-none"
                style={{
                  left: `calc(${pctVisual}% - 10px)`,
                  background: 'var(--cf-green-dark)',
                  border: '3px solid var(--cf-surface)',
                  boxShadow: '0 1px 4px rgba(0,0,0,0.3), 0 0 0 1px rgba(34, 197, 94, 0.3)',
                }}
              />
              {/* Input range invisible para drag manual */}
              <input
                type="range"
                min={1}
                max={30}
                value={val}
                onChange={(e) => handleAbonoDias(Number(e.target.value))}
                className="absolute inset-0 w-full opacity-0 cursor-pointer"
                style={{ height: '24px' }}
              />
            </div>
            {/* Tick marks */}
            <div className="relative h-5 mt-1">
              <span className="absolute left-0 text-[10px] text-[var(--cf-ink-3)]">1</span>
              {SNAPS.map((s) => {
                const pct = ((s - 1) / 29 * 100)
                const active = val === s
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleAbonoDias(s)}
                    className={`absolute -translate-x-1/2 text-[10px] font-medium transition-all cursor-pointer ${active ? 'text-[var(--cf-gold)] scale-110' : 'text-[var(--cf-ink-3)] hover:text-[var(--cf-ink-2)]'}`}
                    style={{ left: `${pct}%` }}
                  >
                    {s}
                  </button>
                )
              })}
            </div>
          </div>
          )
        })()}

        <div className="border-t border-[var(--cf-border)] pt-4 space-y-4">
          <MoneyInput
            label="Monto del pago *"
            value={monto}
            onChange={(e) => {
              fijarMonto(e.target.value)
              setError('')
              // Si el usuario edita manualmente el monto, limpiar diasAbonados
              // para evitar que el backend recalcule monto = cuotaDiaria * dias.
              if (diasAbonados !== null) setDiasAbonados(null)
            }}
          />

          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-[var(--cf-ink-2)]">Tipo</span>
            <div className="grid grid-cols-3 gap-2">
              {[
                { key: 'completo', label: 'Completo',  color: 'var(--cf-gold)' },
                { key: 'parcial',  label: 'Parcial',   color: 'var(--cf-gold)' },
                { key: 'capital',  label: 'A capital',  color: 'var(--cf-ink-2)' },
                { key: 'recargo',  label: 'Recargo',   color: 'var(--cf-gold-dark)' },
                // Sale en TODOS los modos, igual que en la hoja nueva. Esta lista
                // decía tres modos y la de la hoja cuatro: en `saldo` la pastilla
                // aparecía en un sitio y en el otro no.
                ...(puedeCobrarSoloInteres ? [{ key: 'intereses', label: 'Intereses', color: 'var(--cf-gold-dark)' }] : []),
                // Descuento solo visible si el usuario tiene el permiso (riesgo: reduce saldo).
                ...(puedeAplicarDescuentos ? [{ key: 'descuento', label: 'Descuento', color: 'var(--cf-green-dark)' }] : []),
              ].map(({ key, label, color }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setTipo(key)
                    if (key === 'capital' || key === 'recargo' || key === 'descuento' || key === 'intereses') {
                      setDiasAbonados(null)
                      if (key === 'intereses') {
                        // La misma función que el servidor. Ver arriba.
                        /* ⚠ `fijarMonto`, NO `setMonto`: lo dice el comentario de su
                           definición. `monto` guarda la cifra real y `montoTecleado` el texto
                           que se escribió; quien fija una cifra desde un atajo tiene que
                           olvidar lo tecleado, o el campo sigue pintando lo viejo. Con
                           `setMonto` a secas, elegir «Interés» cambiaba el valor por dentro
                           y en pantalla seguía la cuota: lo vi en el espejo, no en el JSX. */
                        fijarMonto(String(Math.round(interesCobrableAhora(prestamo))))
                      } else {
                        fijarMonto('')
                      }
                    }
                  }}
                  className={[
                    'h-11 rounded-[10px] border text-xs font-medium transition-all cursor-pointer',
                    tipo === key
                      ? `border-[${color}] text-[${color}]`
                      : 'bg-transparent border-[var(--cf-border)] text-[var(--cf-ink-3)] hover:bg-[var(--cf-surface)]',
                  ].join(' ')}
                  style={tipo === key ? { backgroundColor: `color-mix(in srgb, ${color} 8%, transparent)`, borderColor: color, color } : undefined}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Aviso de excedente sobre la cuota (modos simples): explicar destino */}
          {mostrarAvisoExcedente && (
            <div
              className="px-3 py-2.5 rounded-[10px] border text-xs"
              style={{ background: 'color-mix(in srgb, var(--cf-ink-2) 8%, transparent)', borderColor: 'color-mix(in srgb, var(--cf-ink-2) 25%, transparent)' }}
            >
              <p className="font-medium mb-1" style={{ color: 'var(--cf-ink-2)' }}>
                Estás cobrando {formatMoney(excedentePago)} más {Math.round(montoAlDia || 0) > Math.round(cuotaDiaria ?? 0) ? 'de lo que necesita para quedar al día' : 'que la cuota'}
              </p>
              <p className="text-[var(--cf-ink-3)] mb-2">
                Así como está, ese excedente <strong>adelanta las próximas cuotas</strong> (el interés ya viene incluido en el total, no se descuenta nada). Si querías que <strong>reduzca el capital y perdone parte del interés</strong>, cámbialo a abono a capital.
              </p>
              <button
                type="button"
                onClick={() => { setTipo('capital'); setDiasAbonados(null) }}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] text-[11px] font-semibold transition-all cursor-pointer"
                style={{ background: 'color-mix(in srgb, var(--cf-ink-2) 12%, transparent)', color: 'var(--cf-ink-2)', border: '1px solid color-mix(in srgb, var(--cf-ink-2) 30%, transparent)' }}
              >
                Cambiar a abono a capital
              </button>
            </div>
          )}

          {/* Preview para recargo/descuento */}
          {(tipo === 'recargo' || tipo === 'descuento') && Number(monto) > 0 && (
            <div
              className="px-3.5 py-2.5 rounded-[12px] border"
              style={{
                background: tipo === 'recargo' ? 'var(--cf-gold-tint)' : 'var(--cf-green-pill-bg)',
                borderColor: tipo === 'recargo' ? 'var(--cf-gold-border)' : 'var(--cf-green-pill-border)',
              }}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-[var(--cf-ink-3)]">
                  {tipo === 'recargo' ? 'Recargo' : 'Descuento'}
                </span>
                <span
                  className="text-sm font-semibold font-mono-display"
                  style={{ color: tipo === 'recargo' ? 'var(--cf-gold-dark)' : 'var(--cf-green-dark)' }}
                >
                  {tipo === 'recargo' ? '+' : '−'}{formatMoney(Number(monto))}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-[var(--cf-ink-3)]">Nuevo saldo</span>
                <span className="text-sm font-bold text-[var(--cf-ink)] font-mono-display">
                  {formatMoney(tipo === 'recargo'
                    ? saldoPendiente + Number(monto)
                    : Math.max(0, saldoPendiente - Number(monto)))}
                </span>
              </div>
            </div>
          )}

          {tipo === 'capital' && (
            <div className="rounded-[12px] px-3.5 py-2.5 text-xs border" style={{ background: 'var(--cf-fill)', borderColor: 'var(--cf-border)' }}>
              <p className="font-semibold text-[var(--cf-ink)] mb-1">Abono a capital</p>
              <p className="text-[var(--cf-ink-3)]">
                {/* El mismo texto que la hoja (#63): un solo sitio dice qué hace el abono. */}
                {explicacionAplicacion?.texto ?? (conTablaAbono
                  ? 'Baja el capital y con él las próximas cuotas. El préstamo termina en la misma fecha.'
                  : 'Reduce el capital y los intereses sobre ese monto. El préstamo termina antes.')}
                {!conTablaAbono && !esAbierto && monto && Number(monto) > 0 && prestamo?.tasaInteres > 0 && (() => {
                  const ahorro = interesQueAhorraUnAbono({ monto, tasaInteres: prestamo.tasaInteres, diasPlazo: prestamo.diasPlazo, fechaInicio: prestamo.fechaInicio })
                  return (
                    <> Ahorro en intereses: <span className="text-[var(--cf-ink-2)] font-medium font-mono-display">
                      {formatMoney(ahorro)}
                    </span></>
                  )
                })()}
              </p>
            </div>
          )}

          {/* ⚠ LA MISMA FRASE ESTABA AQUÍ TAMBIÉN, Y SE ARREGLÓ UNA SOLA VEZ.
              El aviso de la hoja nueva vive en `avisoDelTipo`; este es el del
              formulario completo, la otra vía. Cazado por su prueba, no
              leyendo. Ver [[feedback_arreglar_una_via_y_dejar_la_otra]].

              Y aquí sí se distinguen los dos casos, como en la hoja: con tabla
              el capital sigue vencido; sin ella, el interés compra tiempo. */}
          {tipo === 'intereses' && (
            <div className="rounded-[12px] px-3.5 py-2.5 text-xs border" style={{ background: 'var(--cf-gold-tint)', borderColor: 'var(--cf-gold-border)' }}>
              <p className="font-semibold text-[var(--cf-gold-dark)] mb-1">
                {subeLaDeuda ? 'Le compra tiempo' : 'Pago a intereses'}
              </p>
              <p className="text-[var(--cf-ink-3)]">
                {esAbierto
                  ? `Paga el interés del ${PERIODO_DEL[prestamo?.frecuencia] ?? 'mes'}. El capital no baja: sigue en ${formatMoney(capitalAbierto)}. Si además abona capital, regístralo aparte en «Capital».`
                  : subeLaDeuda
                  ? 'El capital NO baja: el cliente paga la ganancia y sigue debiendo lo mismo. El préstamo se alarga y ese interés es tuyo.'
                  : 'Cubre el interés que ya debía. El capital de la cuota sigue vencido, así que el préstamo queda en mora por esa parte. Si lo que quieres es que el interés le compre tiempo y le corra la cuota, ese es el modo «Solo interés, capital al final».'}
              </p>
            </div>
          )}

          {/* Método de pago — solo para pagos reales, no ajustes */}
          {!['recargo', 'descuento'].includes(tipo) && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-[var(--cf-ink-2)]">Método de pago</span>
              <MetodoPagoSelector
                metodosPago={metodosPago}
                compact
                value={{ metodoPago, metodoPagoId }}
                onSelect={({ metodoPago: mp, metodoPagoId: mpId, plataforma: pl }) => {
                  setMetodoPago(mp)
                  setMetodoPagoId(mpId)
                  setPlataforma(pl || '')
                }}
              />
            </div>
          )}

          <Input
            label={(tipo === 'recargo' || tipo === 'descuento') ? 'Motivo (obligatorio)' : 'Nota (opcional)'}
            placeholder={
              tipo === 'recargo' ? 'Ej: Multa por 5 días de atraso' :
              tipo === 'descuento' ? 'Ej: Pago anticipado, devolucion' :
              'Ej: Pago adelantado'
            }
            value={nota}
            onChange={(e) => setNota(e.target.value)}
          />
        </div>
      </div>
      {preguntaMonto}
    </Modal>
  )
}
