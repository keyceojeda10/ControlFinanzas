'use client'
import { conPantalla } from '@/components/cf/Procesando'
import { useState, useMemo, useEffect, useCallback } from 'react'
import { Renovar } from '@/components/pantallas/Renovar'
import { useRouter } from 'next/navigation'
import { Modal }    from '@/components/ui/Modal'
import { Button }   from '@/components/ui/Button'
import { Input }    from '@/components/ui/Input'
import { Toggle }   from '@/components/ui/Toggle'
import { calcularPrestamo } from '@/lib/calculos'
import { soloDecimal } from '@/lib/i18n'
import { useAuth } from '@/hooks/useAuth'
import { montoCrudo, montoCrudoConModo, montoParaMostrarConModo } from '@/lib/adaptadores/pago'
import MetodoPagoSelector from '@/components/pagos/MetodoPagoSelector'
import ModoInteresSelector from '@/components/prestamos/ModoInteresSelector'
import { useCountry } from '@/hooks/useCountry'
import DeslizarParaConfirmar from '@/components/cf/DeslizarParaConfirmar'
import PrestamoEntregado from '@/components/cf/PrestamoEntregado'
import { useTactil } from '@/lib/tactil'
import { planDelPrestamo, totalTraeGanancia, cargarCarteraActiva } from '@/lib/prestamo-entregado'
import { formatearTasa } from '@/lib/adaptadores/prestamos'
import { MODOS_CUOTA_PAREJA } from '@/lib/dinero/interes-en-pesos'
import { useCuotaEnPesos } from '@/hooks/useCuotaEnPesos'
import { SelectorPorcentajePesos, FilaRotulo, CampoCuotaEnPesos, NotaCuotaEnPesos, rotuloCuotaEnPesos } from '@/components/prestamos/InteresEnPesos'
import FechaALaVista from '@/components/cf/FechaALaVista'
import { efectivoDeLaRenovacion } from '@/lib/dinero/efectivo-renovacion'
import { enviarConfirmandoPerdidos } from '@/lib/confirmar-perdidos'

const getColombiaDate = () => new Date(Date.now() - 5 * 60 * 60 * 1000)
const hoyISO = () => getColombiaDate().toISOString().slice(0, 10)

const DIAS_POR_PERIODO = { diario: 1, semanal: 7, quincenal: 15, mensual: 30 }
const LABEL_PLAZO      = { diario: 'Plazo (días)', semanal: 'Plazo (semanas)', quincenal: 'Plazo (quincenas)', mensual: 'Plazo (meses)' }
const DEFAULT_PLAZO    = { diario: '30', semanal: '8', quincenal: '4', mensual: '2' }

function diasAUnidades(dias, frecuencia) {
  const d = DIAS_POR_PERIODO[frecuencia] || 1
  return String(Math.round((Number(dias) || 30) / d))
}

export default function RenovarPrestamo({
  /* La flecha de volver al menú de Gestión, si se llegó desde ahí. */
  onVolver,
  prestamoId,
  saldoPendiente,
  /* ⚠ LA CIFRA LA DECIDE EL SERVIDOR, NO ESTA PANTALLA.
     Aquí se calculaba a mano —«si hay capital restante, ese; si no, el
     saldo»— y esa regla dejó de ser la del servidor el 5 ago 2026. Desde
     entonces la pantalla ofrecía entregar de más en el 86,6 % de los
     préstamos, y el prestamista descubría la diferencia al confirmar.
     `minimoRenovacion` sale de `minimoParaRenovar`, la misma función que usa
     el endpoint que guarda. */
  minimoRenovacion,
  // Lo que de ese mínimo es interés vencido de la tabla (#18). Del servidor.
  interesVencidoRenovacion = 0,
  prestamoAnterior,
  clienteNombre,
  montoMaximoPrestamo,
  // Las cuentas de la organización (Nequi, Bancolombia, Daviplata…). La ficha
  // del préstamo ya las carga: aquí solo se reciben.
  metodosPago = [],
  /* ⚠ LA MISMA HOJA, OTRA PREGUNTA.
   *
   * «Una persona tiene un préstamo en modo Globo, o sea paga solo intereses.
   *  Pero este cliente ha decidido comenzar a pagar por cuotas e interés a la
   *  vez, o sea modo banco, intereses sobre saldos. ¿Desde ahí donde está
   *  creado puedo hacerles el cambio?»            — un prestamista, 31 ago 2026
   *
   * No se puede cambiar sobre el préstamo vivo, y no por pereza: el mismo % vale
   * cosas distintas en cada modo —entre el más caro y el más barato hay 6,6x— y
   * los pagos ya hechos se repartieron con la regla vieja. Cambiar la etiqueta
   * dejaría cifras calculadas con una regla dentro de un préstamo que dice otra.
   *
   * Lo que sí vale es lo que él mismo pidió: «coger el capital de la persona y
   * solo cambiar el modo». Eso es EXACTAMENTE lo que ya hace renovar —cierra el
   * viejo, abre uno con el capital, los deja enlazados, no crea pago falso y no
   * mueve caja si no entregas nada—. Solo faltaba poder elegir el modo.
   *
   * Con `soloModo` la hoja se presenta como lo que es: sin atajos de «préstale
   * más», con el total ya puesto en el capital y con el selector arriba. */
  soloModo = false,
  /* Cuando se abre desde la pastilla «Listo para renovar», llega prellenado con el mismo crédito. */
  montoInicial = null,
  open,
  onClose,
}) {
  const router = useRouter()
  const { formatMoney } = useCountry()
  const tactil = useTactil()
  // La renovación hecha, con el préstamo nuevo tal como lo devuelve el servidor.
  // El componente sigue montado cuando el modal se cierra, así que puede pintar
  // «Préstamo renovado» encima de la ficha.
  const [renovado, setRenovado] = useState(null)

  const saldoTotal = Math.max(0, Number(saldoPendiente) || 0)
  /* Con tabla de amortización el servidor liquida el capital (el interés futuro
     no está devengado); sin ella, la deuda entera. Aquí no se decide: llega
     hecho. Si falta —una ficha vieja en caché— se usa la deuda, que es el caso
     del 94 % de la cartera y el que nunca entrega de más. */
  const saldo = minimoRenovacion != null ? Math.max(0, Number(minimoRenovacion)) : saldoTotal
  const freqInicial = prestamoAnterior?.frecuencia ?? 'diario'
  const cuotaAnterior = prestamoAnterior?.cuotaDiaria ?? 0
  const montoAnterior = prestamoAnterior?.montoPrestado ?? 0

  const [monto,       setMonto]       = useState('')
  const [modoEntrada, setModoEntrada] = useState('total') // 'total' | 'mano'
  const [manoTecleado, setManoTecleado] = useState(null)
  // ── EL MODO ABREVIADO EN LA RENOVACIÓN ─────────────────────────────────
  // «40» son $40.000 con el interruptor puesto. `monto` guarda SIEMPRE pesos
  // reales —de ahí sale el préstamo nuevo— y `montoTecleado` es lo que se ve.
  // ⚠ Los atajos («Solo el saldo», «El doble») ponen cifras EXACTAS: van por
  // `fijarMonto`, que olvida lo tecleado, no por la conversión.
  const { modoAbreviado } = useAuth()
  const [montoTecleado, setMontoTecleado] = useState(null)
  /* POR DÓNDE SE ENTREGA LA DIFERENCIA.
     `null` = efectivo, que es el caso normal en gota a gota. Si se elige una
     cuenta, esa plata NO sale del fajo del cobrador y la caja tiene que saberlo:
     hasta ahora la renovación no mandaba el método y todo se contaba como
     efectivo, pidiéndole al cobrador un fajo que nunca tuvo.

     Guarda el objeto entero que devuelve `MetodoPagoSelector`
     —`{metodoPago, metodoPagoId, plataforma}`— porque ese es su contrato y
     además es lo que hace falta para pintar el rótulo con el nombre real. */
  const [cuentaEntrega, setCuentaEntrega] = useState(null)
  const fijarMonto = (v) => { setMontoTecleado(null); setManoTecleado(null); setMonto(v) }
  const [tasa,        setTasa]        = useState(String(prestamoAnterior?.tasaInteres ?? '20'))
  const [plazoUnidades, setPlazoUnidades] = useState(
    prestamoAnterior?.diasPlazo
      ? diasAUnidades(prestamoAnterior.diasPlazo, freqInicial)
      : DEFAULT_PLAZO[freqInicial] ?? '30'
  )
  const [frecuencia,  setFrecuencia]  = useState(freqInicial)
  const [fechaInicio, setFechaInicio] = useState(hoyISO())
  const [seguro,      setSeguro]      = useState(false)
  const [montoSeguro, setMontoSeguro] = useState('')
  const [loading,     setLoading]     = useState(false)
  const [error,       setError]       = useState('')
  const [masOpciones, setMasOpciones] = useState(false)
  const [cuotaManual, setCuotaManual] = useState('')
  const cuotaManualActiva = cuotaManual !== '' && Number(cuotaManual) > 0

  const montoNum = Number(monto) || 0
  const montoSeguroNum = seguro ? (Number(montoSeguro) || 0) : 0
  /* Si el negocio descuenta el seguro de lo que entrega (Configuración, 30 nov
     2026, lib/dinero/seguro.js). Si no, va aparte, como desde el 17 oct. */
  const [seguroSeDescuenta, setSeguroSeDescuenta] = useState(false)
  useEffect(() => {
    let vivo = true
    fetch('/api/configuracion/organizacion', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (vivo) setSeguroSeDescuenta(!!(d?.org ?? d)?.seguroSeDescuenta) })
      .catch(() => {})
    return () => { vivo = false }
  }, [])
  /* Lo que se entrega en billetes, con la MISMA cuenta que el servidor: al
     centenar hacia arriba (DETALLES-PRESTAMOS #18). La resta exacta decía
     «$119.355» y la caja registraba $119.400. */
  const efectivoRen = efectivoDeLaRenovacion({ monto: montoNum, deuda: saldo, seguro: seguroSeDescuenta ? montoSeguroNum : 0 })
  const enMano = efectivoRen.entrega
  const diasPlazo = (Number(plazoUnidades) || 0) * (DIAS_POR_PERIODO[frecuencia] || 1)

  const modoHeredado = ['fijo', 'unico', 'saldo', 'manual', 'solo_interes', 'lineal', 'lineal_dinamico'].includes(prestamoAnterior?.modoInteres)
    ? prestamoAnterior.modoInteres : 'fijo'

  /* El modo del préstamo NUEVO. Arranca en el del viejo —renovar hereda, y eso
     no cambia— pero ahora se puede mover. La API ya lo aceptaba: lo que lo
     clavaba era esta pantalla. */
  const [modo, setModo] = useState(modoHeredado)
  const modoUsaTabla = ['solo_interes', 'lineal', 'lineal_dinamico'].includes(modo)
  const cambiaDeModo = modo !== modoHeredado

  /* Al abrir en «cambiar el modo» el total ya viene puesto en el capital: es la
     respuesta a la pregunta, no algo que haya que teclear. Y el modo se vuelve a
     sincronizar con el del préstamo por si la hoja se abrió antes de que
     cargara. */
  useEffect(() => {
    if (!open) return
    setModo(modoHeredado)
    setModoEntrada('total')
    setManoTecleado(null)
    if (soloModo && saldo > 0) { setMontoTecleado(null); setMonto(String(Math.round(saldo))) }
    else if (!soloModo && montoInicial > 0 && montoInicial >= saldo) {
      setMontoTecleado(null)
      setMonto(String(Math.round(montoInicial)))
    }
  }, [open, soloModo, saldo, modoHeredado, montoInicial])

  /* El cálculo como función de la tasa: lo usan la vista previa y el buscador
     de la cuota en pesos (hooks/useCuotaEnPesos.js), con los mismos datos. */
  const calcularConTasa = useCallback((t) => {
    if (!montoNum || !diasPlazo) return null
    try {
      const usarManual = cuotaManualActiva && !modoUsaTabla && modo !== 'saldo'
      return calcularPrestamo({
        interesPorMes: !!prestamoAnterior?.interesPorMes && modo === 'lineal' && frecuencia === 'quincenal',
        montoPrestado: montoNum,
        tasaInteres:   t,
        diasPlazo,
        fechaInicio,
        frecuencia,
        modoInteres:   usarManual ? 'manual' : modo,
        ...(usarManual && { cuotaManual: Number(cuotaManual) }),
        ...(modo === 'saldo' && cuotaManualActiva && { cuotaManual: Number(cuotaManual) }),
        ...(modo === 'solo_interes' && { interesAdelantado: !!prestamoAnterior?.interesAdelantado }),
      })
    } catch { return null }
  }, [montoNum, diasPlazo, fechaInicio, frecuencia, modo, modoUsaTabla, cuotaManual, cuotaManualActiva, prestamoAnterior?.interesAdelantado])
  const calculo = useMemo(() => (tasa ? calcularConTasa(Number(tasa)) : null), [tasa, calcularConTasa])

  /* La cuota en pesos. Renovar nunca deja un préstamo sin vencimiento, así que
     aquí siempre es la cuota pareja; con su propia cuota escrita no hay % que buscar. */
  const puedeEnPesos = MODOS_CUOTA_PAREJA.includes(modo) && !cuotaManualActiva
  const pesos = useCuotaEnPesos({
    calcular: calcularConTasa, monto: montoNum, modo, tasa, setTasa,
    habilitado: puedeEnPesos, listo: diasPlazo > 0, cuotaActual: calculo?.cuotaDiaria,
  })

  const handleSubmit = async () => {
    if (montoNum <= 0) { setError('Ingresa el total del nuevo préstamo'); return }
    if (montoNum < saldo) {
      setError(`El total debe cubrir al menos el saldo actual (${formatMoney(saldo)})`)
      return
    }
    if (!tasa || Number(tasa) < 0) { setError('Tasa inválida'); return }
    if (pesos.imposible) { setError('Esa cuota no alcanza a devolver el total: súbela o sube el número de cuotas'); return }
    if (!plazoUnidades || diasPlazo <= 0) { setError('Plazo inválido'); return }
    // EL TOPE DEL CLIENTE. Estaba solo como `disabled` en el boton viejo, y ese
    // boton ya no existe: `Renovar` pinta el suyo. Sin esto se podia renovar por
    // encima del tope con solo pulsar.
    if (montoMaximoPrestamo > 0 && montoNum > montoMaximoPrestamo) {
      setError(`Supera el tope de ${formatMoney(montoMaximoPrestamo)} para este cliente`)
      return
    }

    setLoading(true)
    setError('')
    try {
      // Renovar son dos viajes seguidos (renovar y leer el préstamo nuevo para la
      // pantalla de «Préstamo renovado»): la pantalla de «estoy en eso» los cubre.
      await conPantalla(soloModo ? 'guardando' : 'renovar', async () => {
      const res = await enviarConfirmandoPerdidos((confirmado) => fetch(`/api/prestamos/${prestamoId}/renovar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...(confirmado ? { confirmarClienteEnPerdidos: true } : {}),
          montoPrestado: montoNum,
          tasaInteres:   Number(tasa),
          diasPlazo,
          fechaInicio,
          frecuencia,
          modoInteres:   (cuotaManualActiva && !modoUsaTabla && modo !== 'saldo') ? 'manual' : modo,
          ...((cuotaManualActiva && !modoUsaTabla && modo !== 'saldo') && { cuotaManual: Number(cuotaManual) }),
          ...(modo === 'saldo' && cuotaManualActiva && { cuotaManual: Number(cuotaManual) }),
          ...(seguro && montoSeguroNum > 0 && { seguro: true, montoSeguro: montoSeguroNum }),
          ...(modo === 'solo_interes' && prestamoAnterior?.interesAdelantado && { interesAdelantado: true }),
          ...(prestamoAnterior?.interesPorMes && modo === 'lineal' && frecuencia === 'quincenal' && { interesPorMes: true }),
          ...(soloModo && { soloCambioDeModo: true }),
          // Por dónde sale la diferencia. Sin elegir nada = efectivo.
          ...(cuentaEntrega?.metodoPago === 'transferencia' && {
            metodoPago: 'transferencia', metodoPagoId: cuentaEntrega.metodoPagoId,
          }),
        }),
      }))
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Error al renovar')
      }
      const r = await res.json()
      const nuevoId = r.id
      /* «PRÉSTAMO RENOVADO» (aprobado el 19 sep). Cambiar el modo de cobro no
         mueve plata: ése sigue yendo directo a la ficha. Si no se puede leer el
         préstamo nuevo, también: la renovación ya está hecha. */
      if (!soloModo) {
        try {
          const g = await fetch(`/api/prestamos/${nuevoId}`, { cache: 'no-store' })
          if (!g.ok) throw new Error('sin préstamo')
          const p = await g.json()
          // Billetes solo si la diferencia salió en efectivo (no por transferencia).
          setRenovado({ p, r, efectivo: cuentaEntrega?.metodoPago !== 'transferencia' })
          handleClose()
          return
        } catch { /* a la ficha, como siempre */ }
      }
      handleClose()
      router.push(`/prestamos/${nuevoId}`)
      })
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const handleClose = () => {
    setMonto('')
    setMontoTecleado(null)
    setManoTecleado(null)
    setModoEntrada('total')
    setModo(modoHeredado)
    setSeguro(false)
    setMontoSeguro('')
    setCuotaManual('')
    setError('')
    setMasOpciones(false)
    /* Al cerrar vuelve a las condiciones DEL PRÉSTAMO, no a las de por defecto:
       se abría la segunda vez con otro plazo (DETALLES-PRESTAMOS #18). */
    setFrecuencia(freqInicial)
    setTasa(String(prestamoAnterior?.tasaInteres ?? '20'))
    setPlazoUnidades(prestamoAnterior?.diasPlazo
      ? diasAUnidades(prestamoAnterior.diasPlazo, freqInicial)
      : DEFAULT_PLAZO[freqInicial] ?? '30')
    onClose?.()
  }

  const seguroDesc = seguroSeDescuenta ? montoSeguroNum : 0
  const pasoMano = montoAnterior >= 400000 ? 200000 : (montoAnterior >= 150000 ? 100000 : 50000)
  const atajosRenovar = []
  if (montoAnterior > saldo) {
    atajosRenovar.push({
      etiqueta: `Mismo (${formatMoney(montoAnterior).replace('$', '')})`,
      valor: String(Math.round(montoAnterior)),
      activo: Math.round(montoNum) === Math.round(montoAnterior),
    })
  }
  const totalMasMano = Math.round(saldo + seguroDesc + pasoMano)
  atajosRenovar.push({
    etiqueta: `+${formatMoney(pasoMano).replace('$', '')} mano`,
    valor: String(totalMasMano),
    activo: Math.round(montoNum) === totalMasMano,
  })
  const totalSoloSaldo = Math.round(saldo)
  atajosRenovar.push({
    etiqueta: 'Solo saldo',
    valor: String(totalSoloSaldo),
    activo: montoNum > 0 && Math.round(montoNum) === totalSoloSaldo,
  })

  const valorEnCampo = modoEntrada === 'mano' && !soloModo
    ? (manoTecleado != null ? manoTecleado : (montoNum > 0 ? montoParaMostrarConModo(String(Math.max(0, Math.round(enMano))), modoAbreviado, undefined) : ''))
    : (montoTecleado != null ? montoTecleado : montoParaMostrarConModo(monto, modoAbreviado, undefined))

  const manejarCambioEntrada = (v) => {
    const crudo = montoCrudo(v)
    if (modoEntrada === 'mano') {
      setManoTecleado(crudo)
      setMontoTecleado(null)
      const enManoPesos = Number(montoCrudoConModo(crudo, modoAbreviado)) || 0
      setMonto(crudo === '' ? '' : String(Math.round(saldo + seguroDesc + enManoPesos)))
    } else {
      setMontoTecleado(crudo)
      setManoTecleado(null)
      setMonto(montoCrudoConModo(crudo, modoAbreviado))
    }
  }

  return (
    <>
    {/* El título va en la CABECERA del modal, no dentro del cuerpo. Mientras
       estuvo dentro, el modal no tenía cabecera y se le pintaba una X
       flotante que al deslizar caía encima del capital adeudado. */}
    <Modal
      onVolver={onVolver}
      open={open}
      onClose={handleClose}
      title={soloModo ? 'Cambiar el modo de cobro' : 'Renovar el préstamo'}
      subtitle={soloModo
        ? 'Se cierra este préstamo y se abre uno con el mismo capital. No sale ni entra dinero.'
        : (clienteNombre ? `Cierra el de ${clienteNombre} y abre uno nuevo` : 'Cierra el actual y abre uno nuevo')}
      /* ⚠ LOS BOTONES VAN EN EL PIE FIJO, como en los demás modales de gestión.
         Estaban al final del cuerpo desplazable —el de «Renovar» lo pintaba el
         propio formulario y «Cancelar» iba detrás— y había que bajar hasta el
         fondo para encontrarlos. El dueño: «tiene los botones dentro del mismo
         modal y hay que desplazarse hacia abajo para verlo... no es igual que
         los otros modales. Los botones estáticos abajo son lo bueno». Las dos
         hojas de este componente —renovar y cambiar de modo— eran las dos que
         fallaban. El botón sigue repitiendo la cifra que se entrega. */
      footer={
        /* RENOVAR Y ENTREGAR ES PLATA QUE SALE: en el teléfono se desliza, como
           cobrar y prestar. Si no sale efectivo (solo cubre el saldo) o es
           cambiar el modo, no se mueve un peso y queda el botón. */
        (tactil && !soloModo && enMano > 0) ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
            <DeslizarParaConfirmar
              texto="Desliza para entregar"
              cifra={formatMoney(enMano)}
              confirmando={loading}
              onConfirmar={handleSubmit}
            />
            <button type="button" onClick={handleClose} disabled={loading}
              style={{ height: 40, border: 0, background: 'none', cursor: 'pointer', font: 'inherit', fontSize: 14, fontWeight: 700, color: 'var(--cf-ink-3)' }}>
              Cancelar
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
              <Button variant="secondary" onClick={handleClose}>Cancelar</Button>
              <Button onClick={handleSubmit} loading={loading}>
                {soloModo
                  ? 'Cambiar el modo de cobro'
                  : (montoNum > 0 && enMano > 0 ? `Renovar y entregar ${formatMoney(enMano)}` : 'Renovar')}
              </Button>
            </div>
          </div>
        )
      }
    >
      <div className="space-y-4">

        {/* -- T05-02, MONTADA --
            Lo de arriba eran cuatro bloques sueltos: un aviso naranja, un
            resumen del prestamo actual, el campo del total y un desglose. Y el
            campo se explicaba con un EJEMPLO ESCRITO -«debe $1.000.000, le
            prestas $1.000.000 mas = total $2.000.000»- que es la señal de que
            la resta se estaba haciendo de cabeza, con el cliente delante y la
            plata en la mano.

            `Renovar` deja la cifra que de verdad importa calculada y en negro,
            y el boton la repite: «Renovar y entregar $369.500». Las condiciones
            del prestamo -tasa, plazo, frecuencia, seguro- siguen enteras, ahora
            dentro del componente. */}
        <Renovar
          titulo={null}
          ayuda={null}
          saldoEtiqueta={modoUsaTabla
            ? (interesVencidoRenovacion > 0 ? 'Capital e interés vencido' : 'Capital adeudado')
            : 'Saldo pendiente'}
          saldo={formatMoney(saldo)}
          saldoNota={`Se absorbe en el nuevo y el anterior queda como completado.${interesVencidoRenovacion > 0 ? ` Incluye ${formatMoney(interesVencidoRenovacion)} de interés de cuotas vencidas sin pagar.` : ''} Prestó ${formatMoney(montoAnterior)} · cuota ${formatMoney(cuotaAnterior)}.`}
          modoEntrada={modoEntrada}
          onModoEntrada={soloModo ? undefined : (m) => { setModoEntrada(m); setMontoTecleado(null); setManoTecleado(null) }}
          total={valorEnCampo}
          /* Al cambiar el modo el capital no se escribe: es el que pasa (#19). */
          totalEtiqueta={soloModo
            ? 'Capital que pasa al nuevo'
            : (modoEntrada === 'mano' ? '¿Cuánta plata le vas a pasar en la mano?' : '¿De cuánto queda el crédito nuevo?')}
          onTotal={soloModo ? undefined : manejarCambioEntrada}
          simbolo="$"
          atajos={saldo > 0 && !soloModo ? atajosRenovar : []}
          onAtajo={(v) => fijarMonto(v)}
          incluye={soloModo
            ? `Es lo que debe y pasa entero al préstamo nuevo. Para prestarle más, usa «Renovar».`
            : (modoEntrada === 'mano'
              ? `Le sumamos automáticamente su saldo actual (${formatMoney(saldo)}) para calcular el nuevo crédito.`
              : `El total INCLUYE lo que ya debe (${formatMoney(saldo)}). Si prefieres escribir solo lo que le pasas, cambia a «Plata en mano».`)}
          antesDespues={calculo && cuotaAnterior > 0 ? {
            etiqueta: 'La cuota, antes y después',
            concepto: 'Cuota',
            antes: formatMoney(cuotaAnterior),
            despues: formatMoney(calculo.cuotaDiaria),
            tono: calculo.cuotaDiaria > cuotaAnterior ? 'empeora' : 'mejora',
          } : null}
          /* El rótulo sigue a la cuenta elegida: decir «en efectivo» cuando se
             entregó por Nequi es lo que descuadraba el fajo del cobrador. */
          entregaEtiqueta={cuentaEntrega?.metodoPago === 'transferencia'
            ? `Le entregas por ${cuentaEntrega.plataforma ?? 'transferencia'}`
            : 'Le entregas en efectivo'}
          /* ⚠ NADA QUE ENTREGAR NO ES ENTREGAR CERO. Renovando por lo justo del
             saldo no sale un peso, y el botón decía «Renovar y entregar $0». */
          entrega={montoNum > 0 && enMano > 0 ? formatMoney(enMano) : null}
          botonTexto={soloModo ? 'Cambiar el modo de cobro' : undefined}
          gananciaEtiqueta="Ganancia del nuevo"
          ganancia={calculo && calculo.totalAPagar > montoNum
            ? formatMoney(Math.round(calculo.totalAPagar - montoNum)) : null}
          ecuacion={!soloModo && montoNum >= saldo && montoNum > 0 ? {
            credito: formatMoney(montoNum),
            saldo: formatMoney(saldo),
            saldoEtiqueta: modoUsaTabla ? 'Cancela capital adeudado' : 'Cancela saldo pendiente',
            seguroDescontado: seguroDesc > 0 ? formatMoney(seguroDesc) : null,
            seguroAparte: (!seguroSeDescuenta && montoSeguroNum > 0) ? formatMoney(montoSeguroNum) : null,
            cuotaEtiqueta: calculo ? `Nueva cuota ${frecuencia === 'diario' ? 'diaria' : frecuencia}` : null,
            cuotaAntes: cuotaAnterior > 0 ? formatMoney(cuotaAnterior) : null,
            cuotaDespues: calculo ? formatMoney(calculo.cuotaDiaria) : null,
            totalAPagar: calculo ? formatMoney(calculo.totalAPagar) : null,
            ultimaCuota: (calculo?.ultimaCuota && calculo.ultimaCuota !== calculo.cuotaDiaria && calculo.numPeriodos > 1)
              ? formatMoney(calculo.ultimaCuota) : null,
            onEditarCuota: (calculo && !cuotaManualActiva && !modoUsaTabla)
              ? () => setCuotaManual(String(Math.round(calculo.cuotaDiaria))) : null,
          } : null}
          onRenovar={handleSubmit}
          renovando={loading}
          sinBoton
        >

        {/* ══ CÓMO SE VA A COBRAR ═══════════════════════════════════════════
            Se reusa `ModoInteresSelector`, el mismo de crear un préstamo, y no
            una lista propia: es el ÚNICO sitio que dice qué significa el % en
            cada modo —«por mes», «de todo el préstamo», «por cada cobro»— y esa
            frase es la que evita el error de 6,6x. Una segunda lista aquí se
            desincronizaría el día que cambie un modo.

            En una renovación normal va dentro de «Más opciones»: quien renueva
            casi nunca quiere cambiar de modo, y sacarlo a la vista sería
            ofrecerle una decisión que no venía a tomar. */}
        {soloModo && (
          <div className="space-y-2">
            <ModoInteresSelector
              modoInteres={modo}
              onChange={setModo}
              calculo={calculo}
              monto={montoNum}
              tasa={Number(tasa) || 0}
              frecuencia={frecuencia}
              diasPlazo={diasPlazo}
            />
            {/* ⚠ LO QUE SE CAPITALIZA, DICHO ANTES DE PULSAR.
                En un Globo ABIERTO el saldo es capital + el interés que ya
                corrió y no se ha pagado, y ese interés pasa a ser capital del
                préstamo nuevo: a partir de ahí genera interés él también. En un
                Globo con plazo no ocurre —ahí se arrastra el capital pelado—
                pero cuando ocurre hay que decirlo, no descubrirlo después. */}
            {Math.round(saldo) === Math.round(saldoTotal) && saldoTotal > 0 && (
              <p className="text-[11px] leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
                Pasan {formatMoney(saldoTotal)}: el capital más el interés que ya
                se causó y no está pagado. Ese interés queda como capital del
                préstamo nuevo.
              </p>
            )}
            {cambiaDeModo && (
              <p className="text-[11px] leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
                El préstamo de ahora queda como completado y su historial se
                conserva, enlazado desde el nuevo.
              </p>
            )}
          </div>
        )}

        {/* ── POR DÓNDE SALE LA DIFERENCIA ──────────────────────────────────
            Solo aparece si de verdad hay algo que entregar: renovar por lo
            justo del saldo no mueve un peso, y un selector ahí sería ruido.

            Sin esto la renovación no mandaba método y TODO se contaba como
            efectivo: si el prestamista pagaba por Nequi, la cuenta del día le
            pedía al cobrador un fajo que nunca tuvo. */}
        {metodosPago.length > 0 && enMano > 0 && (
          <div>
            <label className="block mb-1.5 text-[13px] font-semibold text-[var(--cf-ink-2)]" style={{ color: 'var(--cf-ink-2)' }}>
              ¿Por dónde le entregas los {formatMoney(enMano)}?
            </label>
            <MetodoPagoSelector
              metodosPago={metodosPago}
              value={cuentaEntrega ?? { metodoPago: 'efectivo', metodoPagoId: null, plataforma: null }}
              onSelect={setCuentaEntrega}
              compact
            />
          </div>
        )}

        {/* El aviso de que no llega al saldo se queda: es plata mal puesta. */}
        {montoNum > 0 && montoNum < saldo && (
          <p className="text-xs font-medium" style={{ color: 'var(--cf-red-dark)' }}>
            El total debe ser al menos {formatMoney(saldo)} (el saldo actual)
          </p>
        )}

        {/* Tasa + Plazo */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <FilaRotulo accion={puedeEnPesos && <SelectorPorcentajePesos enPesos={pesos.enPesos} onElegir={pesos.elegir} />}>
              <label className="text-[12px] font-bold tracking-[0.01em]" style={{ color: 'var(--cf-ink-2)' }}>
                {pesos.enPesos ? rotuloCuotaEnPesos(frecuencia, false) : 'Tasa (%)'}
              </label>
            </FilaRotulo>
            {pesos.enPesos ? (
              <CampoCuotaEnPesos conNota={false} pesos={pesos} monto={montoNum} tasa={tasa} modo={modo}
                total={calculo?.totalAPagar} cuotas={calculo?.numPeriodos ?? plazoUnidades} />
            ) : (
              <Input
                type="text"
                inputMode="decimal"
                value={tasa}
                onChange={(e) => setTasa(soloDecimal(e.target.value))}
              />
            )}
          </div>
          <div>
            <FilaRotulo>
              <label className="text-[12px] font-bold tracking-[0.01em]" style={{ color: 'var(--cf-ink-2)' }}>
                {LABEL_PLAZO[frecuencia]}
              </label>
            </FilaRotulo>
            <Input
              aria-label={LABEL_PLAZO[frecuencia]}
              type="number"
              inputMode="numeric"
              value={plazoUnidades}
              onChange={(e) => setPlazoUnidades(e.target.value)}
            />
            {frecuencia !== 'diario' && plazoUnidades && (
              <p className="text-[10px] mt-1 px-0.5" style={{ color: 'var(--cf-ink-3)' }}>= {diasPlazo} días</p>
            )}
          </div>
        </div>
        {pesos.enPesos && (
          <NotaCuotaEnPesos abierto={false} monto={montoNum} cuota={pesos.cuota} tasa={tasa} buscada={pesos.buscada}
            modo={modo} total={calculo?.totalAPagar} cuotas={calculo?.numPeriodos ?? plazoUnidades} />
        )}

        {/* Frecuencia */}
        <div>
          <label className="block mb-1.5 text-[13px] font-semibold text-[var(--cf-ink-2)]" style={{ color: 'var(--cf-ink-2)' }}>
            Frecuencia de cobro
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {['diario', 'semanal', 'quincenal', 'mensual'].map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => { setFrecuencia(f); setPlazoUnidades(DEFAULT_PLAZO[f] ?? '30') }}
                className="h-9 rounded-[10px] border text-xs font-medium capitalize transition-all cursor-pointer"
                style={frecuencia === f
                  ? { background: 'rgba(245,197,24,0.12)', borderColor: 'var(--cf-gold)', color: 'var(--cf-gold)' }
                  : { background: 'transparent', borderColor: 'var(--cf-border)', color: 'var(--cf-ink-3)' }
                }
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {/* ── LA FECHA DEL RENOVE, COMO UNA SECCIÓN MÁS (17 oct 2026) ──
            Estuvo en «Más opciones» (no la encontraban: «el renove lo dejé
            ayer») y después en el pie, pegada a los botones fijos. El dueño:
            «no creo que esa sea la posición correcta». Va aquí, en el orden en
            que se piensa —cuánto, a qué tasa, cada cuánto, cuándo— y se sigue
            viendo sin bajar. El pie queda solo para Cancelar y Renovar. */}
        {!soloModo && (
          <div>
            <label className="block mb-1.5 text-[13px] font-semibold text-[var(--cf-ink-2)]" style={{ color: 'var(--cf-ink-2)' }}>
              Fecha del renove
            </label>
            <FechaALaVista rotulo="Fecha del renove" mostrarRotulo={false} valor={fechaInicio} hoy={hoyISO()} onCambiar={setFechaInicio} />
          </div>
        )}

        {/* Mas opciones colapsable */}
        <button
          type="button"
          onClick={() => setMasOpciones(!masOpciones)}
          className="w-full flex items-center justify-center gap-1.5 text-xs font-medium py-1.5 transition-colors"
          style={{ color: 'var(--cf-ink-3)' }}
        >
          <svg className={`w-3.5 h-3.5 transition-transform ${masOpciones ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
          {masOpciones ? 'Menos opciones' : 'Más opciones'}
        </button>

        {masOpciones && (
          <div className="space-y-3">
            {!soloModo && (
              <ModoInteresSelector
                modoInteres={modo}
                onChange={setModo}
                calculo={calculo}
                monto={montoNum}
                tasa={Number(tasa) || 0}
                frecuencia={frecuencia}
                diasPlazo={diasPlazo}
              />
            )}
            {/* La fecha ya no va aquí: es una sección a la vista, justo encima
                de «Más opciones» (`FechaALaVista`). Escondida aquí, no la encontraban. */}
            <div className="rounded-xl p-3" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
              <Toggle
                checked={seguro}
                onChange={setSeguro}
                label="Cobrar seguro"
                description={seguroSeDescuenta ? 'Se descuenta de lo que le entregas' : 'Va aparte del total del crédito'}
              />
              {seguro && (
                <div className="mt-3">
                  <Input
                    label="Monto del seguro"
                    type="number"
                    inputMode="numeric"
                    placeholder="Ej: 10.000"
                    value={montoSeguro}
                    onChange={(e) => setMontoSeguro(e.target.value)}
                    prefix="$"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Resumen compacto al cambiar de modo (aquí no sale efectivo, así que no va la ecuación de entrega) */}
        {soloModo && calculo && (
          <div className="rounded-[14px] p-3.5 space-y-1.5" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: 'var(--cf-ink-3)' }}>Nueva cuota {frecuencia === 'diario' ? 'diaria' : frecuencia}</span>
              <span className="cf-fig text-sm font-bold" style={{ color: 'var(--cf-ink)' }}>
                {formatMoney(calculo.cuotaDiaria)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs pt-1" style={{ borderTop: '1px solid var(--cf-hairline)' }}>
              <span style={{ color: 'var(--cf-ink-3)' }}>Total a pagar</span>
              <span className="cf-fig text-sm font-bold" style={{ color: 'var(--cf-ink)' }}>
                {formatMoney(calculo.totalAPagar)}
              </span>
            </div>
          </div>
        )}

        {/* Editor de cuota manual (cuando el prestamista tocó «editar» en el bloque obsidiana) */}
        {cuotaManualActiva && !modoUsaTabla && (
          <div className="rounded-xl p-3 flex items-center justify-between gap-2" style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
            <span className="text-xs font-semibold" style={{ color: 'var(--cf-ink-2)' }}>Cuota manual {frecuencia}</span>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-medium" style={{ color: 'var(--cf-ink-3)' }}>$</span>
              <input
                type="text"
                inputMode="numeric"
                value={cuotaManual ? Number(String(cuotaManual).replace(/\D/g, '')).toLocaleString('es-CO') : ''}
                onChange={(e) => setCuotaManual(e.target.value.replace(/\D/g, ''))}
                className="w-28 h-9 px-2.5 text-right text-base font-bold rounded-lg outline-none font-mono-display"
                style={{ background: 'var(--cf-surface)', border: '1.5px solid var(--cf-gold)', color: 'var(--cf-ink)' }}
                autoFocus
              />
              <button
                type="button"
                onClick={() => setCuotaManual('')}
                className="ml-1 text-xs font-semibold underline cursor-pointer"
                style={{ color: 'var(--cf-ink-3)' }}
              >
                auto
              </button>
            </div>
          </div>
        )}

        {/* Aviso si el plazo se alarga para cubrir el interés */}
        {calculo?.plazoExtendido && montoNum >= saldo && (
          <div
            className="rounded-[12px] p-3"
            style={{
              background: 'var(--cf-gold-tint)',
              border: '1px solid var(--cf-gold-border)',
            }}
          >
            <p className="text-[12px] font-semibold" style={{ color: 'var(--cf-gold-text)' }}>
              El plazo se alarga para cubrir el interés
            </p>
            <p className="text-[11px] mt-1" style={{ color: 'var(--cf-ink-2)' }}>
              Con una cuota de {formatMoney(calculo.cuotaDiaria)} y una tasa del {formatearTasa(tasa)}%, se necesitan{' '}
              <span className="font-semibold">{calculo.periodosReales} cobros</span> ({calculo.diasReales} días)
              en vez de los {calculo.periodosPedidos} que pediste. Por eso el total es{' '}
              {formatMoney(calculo.totalAPagar)} y no {formatMoney(calculo.totalSinExtender)}.
            </p>
            <p className="text-[10px] mt-1.5" style={{ color: 'var(--cf-ink-3)' }}>
              Si querías {formatMoney(calculo.totalSinExtender)} en {calculo.periodosPedidos} cobros, baja la tasa.
              Si querías terminar en ese plazo, sube la cuota.
            </p>
          </div>
        )}

        {montoMaximoPrestamo > 0 && montoNum > montoMaximoPrestamo && (
          <p className="text-xs font-semibold" style={{ color: 'var(--cf-red-dark)' }}>
            Supera el tope de {formatMoney(montoMaximoPrestamo)} para este cliente
          </p>
        )}

        {error && <p className="text-sm" style={{ color: 'var(--cf-red-dark)' }}>{error}</p>}

        </Renovar>

      </div>
    </Modal>

    {renovado && (
      <PrestamoEntregado
        cliente={{ nombre: renovado.p.cliente?.nombre ?? clienteNombre, fotoUrl: renovado.p.cliente?.fotoUrl }}
        entregado={renovado.r.diferenciaEntregada > 0 ? renovado.r.diferenciaEntregada : renovado.p.montoPrestado}
        renovacion={{
          debia: Math.round(renovado.r.deudaLiquidada ?? renovado.r.saldoLiquidado ?? 0),
          credito: renovado.p.montoPrestado,
          enMano: Math.max(0, Math.round(renovado.r.diferenciaEntregada ?? 0)),
          redondeado: Boolean(renovado.r.efectivoRedondeado),
          numero: renovado.r.renovacionNumero,
        }}
        prestado={renovado.p.montoPrestado}
        total={renovado.p.totalAPagar}
        conGanancia={totalTraeGanancia(renovado.p.modoInteres)}
        billetes={renovado.efectivo && (renovado.r.diferenciaEntregada ?? 0) > 0}
        plan={planDelPrestamo(renovado.p, (n) => formatMoney(n))}
        /* Lo que sube la cartera activa: el saldo del préstamo nuevo menos el del
           viejo, que deja de estar activo. Las dos con `calcularSaldoPendiente`,
           la misma cuenta que suma el inicio. */
        subeCartera={Math.round((renovado.p.saldoPendiente ?? renovado.p.totalAPagar) - (renovado.r.saldoLiquidado ?? 0))}
        cargarCartera={() => cargarCarteraActiva(new Date(renovado.p.createdAt).getTime())}
        formatear={(n) => formatMoney(n)}
        onWhatsApp={() => router.push(`/prestamos/${renovado.p.id}?nuevo=1`)}
        onVer={() => router.push(`/prestamos/${renovado.p.id}`)}
      />
    )}
    </>
  )
}
