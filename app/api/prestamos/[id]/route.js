// app/api/prestamos/[id]/route.js

import { esSemanaPorMedio, primerCobroElegido, fechaDePeriodo, primerCorteMesCompleto } from '@/lib/dinero/calendario'
import { parejaDeLaEdicion } from '@/lib/dinero/editar-monto'
import { seguroADescontar, seguroDelAsiento, marcaSeguroDescontado, ERROR_SEGURO_EXCEDE } from '@/lib/dinero/seguro'
import { pagosEnOrden } from '@/lib/dinero/orden-de-pagos'
import { normalizarPorcentajeSocio } from '@/lib/dinero/socios-cuenta'
import { getServerSession }    from 'next-auth'
import { authOptions }         from '@/lib/auth'
import { prisma }              from '@/lib/prisma'
import {
  calcularDiasMora,
  calcularSaldoPendiente,
  calcularPorcentajePagado,
  calcularProximoCobro,
  calcularCuotasPendientes,
  calcularCuotasEnMora,
  calcularMontoEnMora,
  calcularMontoParaPonerseAlDia,
  calcularCuotaQueToca,
  calcularInteresMoratorio,
  esAbiertoConDevengo,
  calcularPrestamo,
  calcularCapitalRestante,
  minimoParaRenovar,
  interesVencidoSinPagarTabla,
  pagoHoy,
  prestamoDevuelveMenosDeLoPrestado,
  mensajePrestamoConPerdida,
  primerCobroMensual,
} from '@/lib/calculos'
import { obtenerDiasSinCobro, validarDiasSinCobro, nombresDias } from '@/lib/dias-sin-cobro'
import { logActividad } from '@/lib/activity-log'
import { registrarMovimientoCapital } from '@/lib/capital'
import { revivirPrestamoRenovado, efectivoQueSalio, capitalYaDevuelto, vuelveACajaAlAnular, queHaceAnular, pasarLoCobradoDeMasAlAnterior } from '@/lib/dinero/revertir-renovacion'
import { esDelDiaAbierto } from '@/lib/dinero/reverso-del-dia'
import { esDesembolsoCorregido } from '@/lib/dinero/corregir-prestamo'
import { esAbonoPrevio } from '@/lib/dinero/abono-previo'
import { limpiarNota } from '@/lib/prestamos/nota'
import { getLocalDayRange, getLocalDateStr, getUtcOffset } from '@/lib/i18n'
import { getCachedMutation, setCachedMutation, buildMutationKey } from '@/lib/mutation-idempotency'
import { numerosDeClientes, camposDeNumero } from '@/lib/prestamos/numero'
import { cuentaDelDesembolso } from '@/lib/dinero/cuenta-del-desembolso'
import { periodosDeMas, tasaMensualPactada } from '@/lib/dinero/mora-a-mano'
import { conTiempoComprado } from '@/lib/dinero/tiempo-comprado'
import { terminosQueCambian, MENSAJE_TERMINOS_CON_PAGOS } from '@/lib/prestamos/edicion'

const REF_REVERSO_CANCELACION_DESEMBOLSO = 'prestamo_cancelado_reverso_desembolso'
const REF_REVERSO_CANCELACION_RECAUDO = 'prestamo_cancelado_reverso_recaudo'
const REF_CANCELACION_DEVOLVER_TODO = 'prestamo_cancelado_devolver_todo'
const REF_CANCELACION_DEVOLVER_RESTANTE = 'prestamo_cancelado_devolver_restante'

async function obtenerPrestamo(id, session) {
  const p = await prisma.prestamo.findFirst({
    where: { id, organizationId: session.user.organizationId },
    include: {
      cliente: { select: { id: true, nombre: true, cedula: true, telefono: true, fotoUrl: true, rutaId: true, diasSinCobro: true, montoMaximoPrestamo: true, camposRecibo: true, ruta: { select: { diasSinCobro: true } } } },
      pagos: {
        orderBy: { fechaPago: 'desc' },
        include: {
          cobrador: { select: { id: true, nombre: true } },
        },
      },
      cuotasAmortizacion: { orderBy: { numeroPeriodo: 'asc' } },
      /* Los devengos de un préstamo abierto: sin ellos `interesCobrableAhora`
         no sabe cuánto se debe y el botón dice «está todo pagado» sobre un
         préstamo que sí debe. Ver [[feedback_verificar_prisma_select]]: pedir
         de menos no da error, da una decisión mal tomada en silencio. */
      devengos: { select: { periodo: true, interes: true, capitalBase: true }, orderBy: { periodo: 'asc' } },
      socio: { select: { id: true, nombre: true } },
    },
  })
  if (!p) return null
  // El mismo día, el interés antes que el capital (lib/dinero/orden-de-pagos.js).
  p.pagos = pagosEnOrden(p.pagos, { reciente: true, offsetHoras: getUtcOffset(session.user.country ?? 'co') })
  // Cobrador solo puede ver préstamos de clientes de su ruta
  if (session.user.rol === 'cobrador' && !(session.user.rutaIds ?? []).includes(p.cliente.rutaId)) return null
  if (p.creadoPorId) {
    const u = await prisma.user.findUnique({ where: { id: p.creadoPorId }, select: { id: true, nombre: true } })
    p.creadoPor = u || null
  }
  return p
}

async function cobradorPuedeGestionarPrestamos(userId) {
  const cobrador = await prisma.user.findUnique({
    where: { id: userId },
    select: { puedeGestionarPrestamos: true, puedeCrearPrestamos: true },
  })
  return Boolean(cobrador?.puedeGestionarPrestamos ?? cobrador?.puedeCrearPrestamos)
}

// ─── GET /api/prestamos/[id] ────────────────────────────────────
export async function GET(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }

  const { id } = await params
  const p = await obtenerPrestamo(id, session)
  if (!p) return Response.json({ error: 'Préstamo no encontrado' }, { status: 404 })

  // Resolver días sin cobro + festivos
  const [org, festivos] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: session.user.organizationId },
      select: { diasSinCobro: true, tasaMoratorio: true, diasGraciaMoratorio: true },
    }),
    prisma.festivo.findMany({
      where: { organizationId: session.user.organizationId },
      select: { fecha: true },
    }),
  ])
  /* ⚠ EL CUARTO ARGUMENTO ES EL PRÉSTAMO, y faltaba.
     `obtenerDiasSinCobro` resuelve la jerarquía Préstamo > Cliente > Ruta >
     Organización, y aquí se le pasaban solo tres: los días sin cobro propios
     del préstamo NO GANABAN. La pantalla tiene un control para ponerlos
     —«Días sin cobro», dentro de Gestión— así que se podían configurar y no
     hacían nada en esta pantalla.

     Y peor: `/api/clientes/[id]` y `/api/cobros-hoy` SÍ los pasan, así que el
     mismo préstamo podía enseñar un próximo cobro distinto según por dónde se
     mirara. */
  const diasExcluidos = obtenerDiasSinCobro(p.cliente, p.cliente?.ruta, org, p)

  const moratorio = calcularInteresMoratorio(p, diasExcluidos, festivos, org?.tasaMoratorio ?? 0, org?.diasGraciaMoratorio ?? 5)

  /* COBRAR MORA (21 nov 2026, lib/dinero/mora-a-mano.js). A todo dueño: es la
     única puerta de la mora en la ficha, con o sin tasa configurada. Las piezas del moratorio con tasa 1 (los días, la base, el tope y lo
     ya aplicado no dependen de la tasa); la pantalla multiplica por la que se
     elija con `montoMoratorioCon`. Y los períodos de más para la otra forma. */
  let moraAMano = null
  if (p.estado === 'activo' && session.user.rol === 'owner') {
    const piezas = calcularInteresMoratorio(p, diasExcluidos, festivos, 1, org?.diasGraciaMoratorio ?? 5)
    // Con el tiempo que compró pagando intereses: su fecha final se corre (cf-v1309).
    const periodos = periodosDeMas(conTiempoComprado(p), { esAbierto: esAbiertoConDevengo(p) })
    if (piezas.diasMoraEfectivos > 0 || periodos.disponible) {
      moraAMano = {
        porTasa: piezas.diasMoraEfectivos > 0
          ? { diasMoraEfectivos: piezas.diasMoraEfectivos, montoBase: piezas.montoBase, tope: piezas.tope, yaAplicado: piezas.yaAplicado ?? 0 }
          : null,
        diasGracia: org?.diasGraciaMoratorio ?? 5,
        periodos,
        // La de Configuración (0 = no tiene) y la de este préstamo, sacada de lo pactado.
        tasaConfigurada: org?.tasaMoratorio > 0 ? org.tasaMoratorio : 0,
        tasaDelPrestamo: tasaMensualPactada(p),
      }
    }
  }

  // El número de este crédito entre los del cliente (lib/prestamos/numero.js):
  // lo dicen las plantillas de WhatsApp y el comprobante.
  const numeros = await numerosDeClientes(prisma, { organizationId: session.user.organizationId, clienteIds: [p.clienteId] })
  const saldoPendiente = calcularSaldoPendiente(p)
  // Lo que haría «Anular», con la misma cuenta del PATCH (DETALLES-PRESTAMOS #16).
  const alAnular = p.estado === 'activo' && session.user.rol === 'owner'
    ? await queHaceAnular(prisma, p, saldoPendiente)
    : null

  return Response.json({
    ...p,
    ...camposDeNumero(numeros, p.id),
    totalPagado:      p.pagos.filter(x => !['recargo', 'descuento'].includes(x.tipo)).reduce((a, x) => a + x.montoPagado, 0),
    saldoPendiente,
    capitalRestante:  calcularCapitalRestante(p),
    alAnular,
    /* ⚠ Lo que se liquida AL RENOVAR no es el capital: en los modos sin tabla
       —el 94 % de la cartera— es la deuda. La pantalla de renovar decidía por
       su cuenta y se separó del servidor; ahora recibe la cifra ya hecha. */
    minimoRenovacion: minimoParaRenovar(p),
    // La parte de ese mínimo que es interés vencido de la tabla (#18): se dice.
    interesVencidoRenovacion: interesVencidoSinPagarTabla(p),
    porcentajePagado: calcularPorcentajePagado(p),
    diasMora:         calcularDiasMora(p, diasExcluidos, festivos),
    cuotasPendientes: calcularCuotasPendientes(p),
    cuotasEnMora:     calcularCuotasEnMora(p, diasExcluidos, festivos),
    montoEnMora:      calcularMontoEnMora(p, diasExcluidos, festivos),
    montoParaPonerseAlDia: calcularMontoParaPonerseAlDia(p, diasExcluidos, festivos),
    // La cuota que toca ahora, contando lo adelantado (lib/calculos.js): la usan
    // la hoja de pago y el aviso de «faltan» de la ficha.
    cuotaQueToca: calcularCuotaQueToca(p, diasExcluidos, festivos),
    pagoHoy:          pagoHoy(p),
    proximoCobro:     calcularProximoCobro(p, diasExcluidos, festivos),
    /* Los días resueltos, para que la pantalla pueda DECIR qué días se cobra.
       Se calculaban aquí y se tiraban; la pantalla solo tenía el campo crudo
       del préstamo, sin la herencia del cliente, la ruta ni la organización. */
    diasExcluidos,
    moratorio,
    moraAMano,
  })
}

// ─── PATCH /api/prestamos/[id] ──────────────────────────────────
export async function PATCH(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }

  const { id } = await params

  // Idempotencia: si viene X-Mutation-Id y ya procesamos esta mutacion, devolver cache
  const mutationId = request.headers.get('x-mutation-id')
  const idempKey = mutationId ? buildMutationKey(session, mutationId, id) : null
  if (idempKey) {
    const cached = getCachedMutation(idempKey)
    if (cached) return Response.json(cached)
  }

  const p = await obtenerPrestamo(id, session)
  if (!p) return Response.json({ error: 'Préstamo no encontrado' }, { status: 404 })

  const ifUnmodifiedSince = request.headers.get('x-if-unmodified-since')
  if (ifUnmodifiedSince && p.updatedAt) {
    const baseMs = Date.parse(ifUnmodifiedSince)
    const actualMs = new Date(p.updatedAt).getTime()
    if (!isNaN(baseMs) && actualMs > baseMs + 1000) {
      return Response.json({ error: 'Conflicto: el registro fue modificado en el servidor.' }, { status: 412 })
    }
  }

  const body = await request.json()
  const { estado, modo, fechaFin: nuevaFechaFinRaw, diasExtra } = body

  // ─── Modo: asignar / cambiar socio y porcentaje (solo dueño) ─────
  if (modo === 'socio') {
    if (session.user.rol !== 'owner') {
      return Response.json({ error: 'Solo el administrador puede asignar socios a un préstamo' }, { status: 403 })
    }
    const orgId = session.user.organizationId
    const nuevoSocioId = body.socioId ? String(body.socioId).trim() : null
    let socioNombre = null
    if (nuevoSocioId) {
      const socio = await prisma.socio.findFirst({
        where: { id: nuevoSocioId, organizationId: orgId },
        select: { id: true, nombre: true, porcentajeDefault: true },
      })
      if (!socio) {
        return Response.json({ error: 'Socio no encontrado en tu negocio' }, { status: 404 })
      }
      socioNombre = socio.nombre
      const pct = body.socioPorcentaje !== undefined
        ? normalizarPorcentajeSocio(body.socioPorcentaje)
        : (socio.porcentajeDefault ?? null)
      const actualizado = await prisma.prestamo.update({
        where: { id },
        data: { socioId: socio.id, socioPorcentaje: pct },
      })
      logActividad({
        session,
        accion: 'asignar_socio_prestamo',
        entidadTipo: 'prestamo',
        entidadId: id,
        detalle: `Préstamo asignado al socio ${socioNombre}${pct != null ? ` (${pct}%)` : ''}`,
        ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
      })
      return Response.json(actualizado)
    }
    const actualizado = await prisma.prestamo.update({
      where: { id },
      data: { socioId: null, socioPorcentaje: null },
    })
    logActividad({
      session,
      accion: 'quitar_socio_prestamo',
      entidadTipo: 'prestamo',
      entidadId: id,
      detalle: 'Socio removido del préstamo',
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    })
    return Response.json(actualizado)
  }

  // ─── Modo: marcar / desmarcar TARJETA CLAVO ─────────────────────
  if (typeof body.esClavo === 'boolean') {
    if (session.user.rol !== 'owner') {
      return Response.json({ error: 'Solo el administrador puede marcar tarjetas clavo' }, { status: 403 })
    }
    if (p.estado !== 'activo') {
      return Response.json({ error: 'Solo se pueden marcar como clavo los préstamos activos' }, { status: 400 })
    }

    const marcar = body.esClavo === true
    const conPerdida = marcar && body.clavoPerdida === true
    const orgId = session.user.organizationId

    // Capital aun no recuperado (lo que falta volver a caja de lo prestado)
    const pagosReales = p.pagos.filter(pg => !['recargo', 'descuento'].includes(pg.tipo))
    const totalPagosReales = pagosReales.reduce((a, pg) => a + Number(pg.montoPagado || 0), 0)
    const capitalNoRecuperado = Math.max(0, Number(p.montoPrestado) - totalPagosReales)

    const REF_CLAVO_PERDIDA = 'clavo_perdida'

    const actualizado = await prisma.$transaction(async (tx) => {
      // Si se marca con perdida: registrar el capital no recuperado como egreso/ajuste
      if (conPerdida && capitalNoRecuperado > 0) {
        const yaRegistrado = await tx.movimientoCapital.findFirst({
          where: { organizationId: orgId, referenciaId: id, referenciaTipo: REF_CLAVO_PERDIDA },
          select: { id: true },
        })
        if (!yaRegistrado) {
          await registrarMovimientoCapital(tx, {
            organizationId: orgId,
            tipo: 'ajuste',
            monto: capitalNoRecuperado,
            descripcion: `Tarjeta clavo - pérdida de capital`,
            referenciaId: id,
            referenciaTipo: REF_CLAVO_PERDIDA,
            rutaId: p.cliente?.rutaId || null,
            creadoPorId: session.user.id,
            direccion: 'egreso',
          })
        }
      }
      // Si se DESMARCA y antes se registro perdida: revertir ese ajuste (ingreso)
      if (!marcar) {
        const perdidaPrevia = await tx.movimientoCapital.findFirst({
          where: { organizationId: orgId, referenciaId: id, referenciaTipo: REF_CLAVO_PERDIDA },
          orderBy: { createdAt: 'desc' },
          select: { id: true, monto: true },
        })
        if (perdidaPrevia) {
          await registrarMovimientoCapital(tx, {
            organizationId: orgId,
            tipo: 'ajuste',
            monto: perdidaPrevia.monto,
            descripcion: `Reverso pérdida tarjeta clavo (desmarcado)`,
            referenciaId: id,
            referenciaTipo: 'clavo_perdida_reverso',
            rutaId: p.cliente?.rutaId || null,
            creadoPorId: session.user.id,
            direccion: 'ingreso',
          })
        }
      }
      return tx.prestamo.update({
        where: { id },
        data: {
          esClavo: marcar,
          clavoAt: marcar ? new Date() : null,
          clavoPerdida: conPerdida,
        },
      })
    })

    logActividad({
      session,
      accion: marcar ? 'marcar_clavo' : 'desmarcar_clavo',
      entidadTipo: 'prestamo',
      entidadId: id,
      detalle: marcar
        ? `Marcado como tarjeta clavo${conPerdida ? ` (pérdida $${Math.round(capitalNoRecuperado).toLocaleString('es-CO')})` : ''} - ${p.cliente?.nombre || ''}`
        : `Quitado de tarjetas clavo - ${p.cliente?.nombre || ''}`,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    })

    return Response.json({ ok: true, esClavo: marcar, clavoPerdida: conPerdida })
  }

  // ─── Modo 1: cambio de estado (cancelar) ────────────────────────
  if (estado) {
    if (session.user.rol !== 'owner') {
      return Response.json({ error: 'Solo el administrador puede cambiar el estado del préstamo' }, { status: 403 })
    }
    if (!['cancelado'].includes(estado)) {
      return Response.json({ error: 'Estado no válido' }, { status: 400 })
    }

    if (p.estado === 'cancelado') {
      return Response.json({ error: 'Este préstamo ya está cancelado' }, { status: 400 })
    }

    const pagosReales = p.pagos.filter(pg => !['recargo', 'descuento'].includes(pg.tipo))
    const totalPagosReales = pagosReales.reduce((acc, pg) => acc + Number(pg.montoPagado || 0), 0)
    // Saldo aún no recuperado en caja: se acota por el saldo pendiente real del préstamo
    // (que ya considera abonos a capital que reducen totalAPagar). Así si el cliente abonó
    // $100k a capital, esa plata ya volvió a caja y no se cuenta como "restante a devolver".
    const saldoPendienteRestante = calcularSaldoPendiente(p)

    /* ══ CON COBROS REGISTRADOS SOLO SE PUEDE DEVOLVER LO PENDIENTE ══════════
     *
     * Reportado por Crediya el 16 ago 2026: escribió $1.000.001 donde iban
     * $100.000, anuló el préstamo, y la caja se quedó con el millón.
     *
     * No es una preferencia, es aritmética. Anular deja los pagos vivos —a
     * propósito, son plata que entró—, así que devolver ADEMÁS el desembolso
     * entero cuenta la misma plata dos veces:
     *
     *     salió 2.119.000 · entró 1.000.001 · devuelve 2.119.000 = +1.000.001
     *
     * La opción existía en la pantalla y decía «conserva los cobros ya
     * registrados y regresa el monto completo prestado», que es literalmente el
     * doble conteo escrito como si fuera una función.
     *
     * Medido en producción ese día: **$22.088.226 de más repartidos en 120
     * préstamos anulados**. Con el otro modo el neto da cero, que es lo
     * correcto.
     *
     * ⚠ SE FUERZA AQUÍ, no solo en la pantalla. La app se usa sin señal y con
     *   el service worker sirviendo pantallas viejas: una versión anterior
     *   seguiría mandando `devolver_todo` y nadie se enteraría.
     *
     * Para deshacer el préstamo ENTERO —el caso de un pago mal escrito— la vía
     * es ELIMINARLO: el `DELETE` de aquí abajo sí reversa los pagos.
     */
    const modoPedido = body?.modoReversionCapital === 'devolver_todo'
      ? 'devolver_todo'
      : body?.modoReversionCapital === 'devolver_restante'
        ? 'devolver_restante'
        : (totalPagosReales > 0 ? 'devolver_restante' : 'devolver_todo')

    const modoReversionSolicitado = (totalPagosReales > 0 && modoPedido === 'devolver_todo')
      ? 'devolver_restante'
      : modoPedido
    if (modoReversionSolicitado !== modoPedido) {
      console.warn(`[prestamos/${id}] pidieron devolver_todo con ${totalPagosReales} ya cobrados: se devuelve solo lo pendiente`)
    }

    // Se calculan dentro de la transacción (necesitan leer el movimiento real).
    let montoReversion = 0
    let saldoNoRecuperado = 0
    let revivido = null
    /* Lo que NO volvió al capital porque el préstamo salió un día ya cerrado. Se
       guarda para DECIRLO: el prestamista tiene que saber por qué su capital no
       subió al anular, igual que al borrar. */
    let capitalNoDevuelto = 0
    // Lo cobrado de más en la renovación que pasa al anterior como abono (#16).
    let pasadoAlAnterior = 0

    const referenciaTipoCancelacion = modoReversionSolicitado === 'devolver_todo'
      ? REF_CANCELACION_DEVOLVER_TODO
      : REF_CANCELACION_DEVOLVER_RESTANTE

    const { actualizado, reversoAplicado } = await prisma.$transaction(async (tx) => {
      const reversoExistente = await tx.movimientoCapital.findFirst({
        where: {
          organizationId: session.user.organizationId,
          referenciaId: id,
          referenciaTipo: {
            in: [
              REF_REVERSO_CANCELACION_DESEMBOLSO,
              REF_REVERSO_CANCELACION_RECAUDO,
              REF_CANCELACION_DEVOLVER_TODO,
              REF_CANCELACION_DEVOLVER_RESTANTE,
            ],
          },
        },
        select: { id: true },
      })

      /* ⚠ CANCELAR UNA RENOVACIÓN TAMBIÉN LE DEVUELVE EL SALDO AL VIEJO.
         Es la otra mitad del mismo fallo que borrar: el dueño «quita el
         préstamo» por cualquiera de las dos vías y espera lo mismo. Medido en
         producción: 14 renovaciones canceladas, y los 14 préstamos anteriores
         quedaron en saldo cero. Ver lib/dinero/revertir-renovacion.js. */
      revivido = await revivirPrestamoRenovado(tx, p)

      /* Lo que salió de la caja por este préstamo: en una renovación es solo la
         diferencia entregada, no el monto. Devolver el monto entero inflaba el
         capital por el saldo que la renovación absorbió y que nunca salió. */
      const salio = await efectivoQueSalio(tx, p)
      saldoNoRecuperado = vuelveACajaAlAnular({ salio, cobrado: totalPagosReales, saldoPendiente: saldoPendienteRestante })

      /* ⚠ LO COBRADO DE MÁS ES ABONO AL ANTERIOR (DETALLES-PRESTAMOS #16).
         Lo cobrado devuelve primero el efectivo que se entregó; si el cliente
         pagó más, el excedente abona la deuda que la renovación absorbió. Sin
         esto el anterior revivía con la deuda entera y se le cobraba dos veces.
         Ver `pasarLoCobradoDeMasAlAnterior`: mueve pagos, no toca el libro. */
      if (revivido?.devuelto > 0) {
        const exceso = Math.round(totalPagosReales - salio)
        if (exceso > 0) {
          pasadoAlAnterior = await pasarLoCobradoDeMasAlAnterior(tx, {
            nuevo: p, anteriorId: revivido.id, monto: Math.min(exceso, revivido.devuelto),
          })
        }
      }

      /* ⚠ Y SOLO SI LA PLATA SALIÓ HOY — la misma regla que el borrado de abajo.
         Anular es la OTRA vía de quitar el préstamo, y devolvía al capital de hoy
         un desembolso de hace semanas exactamente igual. En PRESTA MIL hay tres
         así: $153.000 en la ruta 8, $174.000 en la 6 y $100.000 en la 7, todos de
         préstamos entregados el 24 de junio.

         Arreglar una vía y dejar la otra es el error que ya costó dos días con el
         comprobante. Ver lib/dinero/reverso-del-dia.js. */
      const desembolsoMov = await tx.movimientoCapital.findFirst({
        where: {
          organizationId: session.user.organizationId,
          referenciaId: id,
          referenciaTipo: 'prestamo',
          tipo: 'desembolso',
        },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true, descripcion: true },
      })
      // El corregido no salió hoy: salió con el préstamo que reemplazó.
      const salioHoy = !esDesembolsoCorregido(desembolsoMov)
        && esDelDiaAbierto(desembolsoMov?.createdAt ?? p.createdAt, session.user.country || 'co')

      const devolveria = modoReversionSolicitado === 'devolver_todo' ? salio : saldoNoRecuperado
      montoReversion = salioHoy ? devolveria : 0
      if (!salioHoy) capitalNoDevuelto = Math.round(devolveria)

      const actualizadoPrestamo = await tx.prestamo.update({
        where: { id },
        data: { estado },
      })

      let aplicoReverso = false

      if (!reversoExistente && montoReversion > 0) {
        await registrarMovimientoCapital(tx, {
          organizationId: session.user.organizationId,
          tipo: 'ajuste',
          monto: montoReversion,
          direccion: 'ingreso',
          descripcion: modoReversionSolicitado === 'devolver_todo'
            ? `Cancelación préstamo - devuelve todo a caja (${p.cliente.nombre})`
            : `Cancelación préstamo - devuelve solo pendiente (${p.cliente.nombre})`,
          referenciaId: id,
          referenciaTipo: referenciaTipoCancelacion,
          /* ⚠ SIN ESTO EL DINERO VUELVE A LA CAJA GLOBAL PERO NO A SU RUTA.
             Faltaba, y las otras llamadas de este mismo fichero sí lo pasan
             (`:176`, `:197`, `:900`, `:911`) — era un olvido, no un criterio.

             Cada cancelación dejaba el capital de esa ruta desviado PARA
             SIEMPRE: el saldo global subía y la sub-bolsa de la ruta se quedaba
             igual. Medido en PRESTA MIL: hasta el 1 de agosto el capital de casi
             todas las rutas cuadraba al peso con la base que el dueño contaba
             cada noche, y desde el 3 no volvió a cuadrar ni un día. Una sola
             cancelación de $4.000.000 (TATIANA SERPA, 6 ago) entró así. */
          rutaId: p.cliente?.rutaId || null,
          creadoPorId: session.user.id,
          // Y a la CUENTA de la que salió (cuenta-del-desembolso.js).
          ...(await cuentaDelDesembolso(tx, { organizationId: session.user.organizationId, prestamoId: id })),
        })
        aplicoReverso = true
      }

      return { actualizado: actualizadoPrestamo, reversoAplicado: aplicoReverso }
    })

    logActividad({
      session,
      accion: 'editar_prestamo',
      entidadTipo: 'prestamo',
      entidadId: id,
      detalle: reversoAplicado
        ? `Estado cambiado a ${estado} con reverso de capital (${modoReversionSolicitado === 'devolver_todo' ? 'devolver todo' : 'devolver restante'}) por $${Math.round(montoReversion).toLocaleString('es-CO')}`
        : capitalNoDevuelto > 0
          ? `Estado cambiado a ${estado}. NO se devolvieron $${capitalNoDevuelto.toLocaleString('es-CO')} al capital: el préstamo se entregó otro día y esa plata ya salió de la caja`
          : `Estado cambiado a ${estado} (reverso de capital ya existente)`,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    })
    if (pasadoAlAnterior > 0) {
      logActividad({
        session,
        accion: 'editar_prestamo',
        entidadTipo: 'prestamo',
        entidadId: revivido.id,
        detalle: `Renovación anulada: $${pasadoAlAnterior.toLocaleString('es-CO')} cobrados de más en ella pasan como abono a este préstamo`,
        ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
      })
    }

    const respuesta = {
      ...actualizado,
      reversoCapitalAplicado: reversoAplicado,
      modoReversionCapitalAplicado: modoReversionSolicitado,
      montoReversionCapital: Math.round(montoReversion),
      capitalNoDevuelto: capitalNoDevuelto || null,
      totalPagadoReal: Math.round(totalPagosReales),
      saldoNoRecuperado: Math.round(saldoNoRecuperado),
      // Para que la pantalla pueda decir «volvió el préstamo anterior con $X».
      prestamoAnteriorRevivido: revivido
        ? { id: revivido.id, saldoDevuelto: revivido.devuelto, abonado: pasadoAlAnterior, saldo: revivido.devuelto - pasadoAlAnterior }
        : null,
    }
    if (idempKey) setCachedMutation(idempKey, respuesta)
    return Response.json(respuesta)
  }

  // ─── Modo 2: modificar plazo (extender o corregir fecha) ───────
  if (modo === 'extender' || modo === 'corregir') {
    const puedeGestionar = session.user.rol === 'owner'
      ? true
      : (session.user.rol === 'cobrador' && await cobradorPuedeGestionarPrestamos(session.user.id))

    if (!puedeGestionar) {
      return Response.json({ error: 'No tienes permiso para modificar el plazo del préstamo' }, { status: 403 })
    }

    if (p.estado !== 'activo') {
      return Response.json({ error: 'Solo se puede modificar el plazo de préstamos activos' }, { status: 400 })
    }
    /* ⚠ EXTENDER YA NO PASA POR AQUÍ. Repartía el saldo entre los períodos «que
       quedan» por calendario: al atrasado le SUBÍA la cuota y al que iba al día
       le saltaba el próximo cobro. Desde el 17 oct 2026 extender es financiar
       con $0 de interés (`/renovar`, `financiar: true`). Esta rama solo queda
       para una app vieja o un cambio encolado sin señal: se rechaza con motivo
       en vez de guardar una cuota que nadie vio. (DETALLES-PRESTAMOS #4.) */
    if (modo === 'extender') {
      return Response.json({
        error: 'Extender el plazo cambió: ahora arranca de cero desde hoy. Actualiza la app y vuelve a hacerlo desde «Modificar el plazo».',
      }, { status: 409 })
    }
    if (!nuevaFechaFinRaw) {
      return Response.json({ error: 'La nueva fecha de finalización es requerida' }, { status: 400 })
    }

    // Rechazar cambio de frecuencia: el recalculo se basa en p.frecuencia actual.
    // Cambiar frecuencia a mitad de prestamo requeriria redistribuir pagos pasados.
    if (body?.frecuencia && body.frecuencia !== p.frecuencia) {
      return Response.json({
        error: `No se puede cambiar la frecuencia al extender. El préstamo es ${p.frecuencia}.`,
      }, { status: 400 })
    }

    const fechaInicio = new Date(p.fechaInicio)
    const nuevaFechaFin = new Date(nuevaFechaFinRaw)
    if (isNaN(nuevaFechaFin.getTime())) {
      return Response.json({ error: 'Fecha inválida' }, { status: 400 })
    }
    if (nuevaFechaFin <= fechaInicio) {
      return Response.json({ error: 'La nueva fecha debe ser posterior a la fecha de inicio' }, { status: 400 })
    }

    // Días totales del nuevo plazo
    const nuevoDiasPlazo = Math.round((nuevaFechaFin - fechaInicio) / (1000 * 60 * 60 * 24))
    if (nuevoDiasPlazo <= 0) {
      return Response.json({ error: 'El plazo debe ser mayor a 0 días' }, { status: 400 })
    }

    const diasPorPeriodo = { diario: 1, semanal: 7, quincenal: 15, mensual: 30 }[p.frecuencia] || 1
    const totalPeriodosNuevos = Math.ceil(nuevoDiasPlazo / diasPorPeriodo)

    const dataUpdate = {
      diasPlazo: nuevoDiasPlazo,
      fechaFin:  nuevaFechaFin,
    }
    let detalleLog = ''

    if (modo === 'extender') {
      // Recalcular cuota redistribuyendo SOLO el saldo pendiente en los periodos restantes.
      // p.totalAPagar puede haber sido ya reducido por abonos a capital / descuentos;
      // ese valor es la fuente de verdad. La nueva cuota se calcula sobre el saldo
      // pendiente real para no cobrarle de mas al cliente.
      if (totalPeriodosNuevos <= 0) {
        return Response.json({ error: 'Plazo muy corto' }, { status: 400 })
      }

      const totalPagadoReal = p.pagos
        .filter(pg => !['recargo', 'descuento'].includes(pg.tipo))
        .reduce((a, pg) => a + pg.montoPagado, 0)
      const saldoPendienteActual = Math.max(0, p.totalAPagar - totalPagadoReal)

      // Periodos ya transcurridos desde fechaInicio hasta hoy (aproximado por calendario).
      const hoyUtc = new Date()
      const diasTranscurridos = Math.max(0, Math.floor((hoyUtc - fechaInicio) / (1000 * 60 * 60 * 24)))
      const periodosYaTranscurridos = Math.min(totalPeriodosNuevos, Math.floor(diasTranscurridos / diasPorPeriodo))
      const periodosRestantes = Math.max(1, totalPeriodosNuevos - periodosYaTranscurridos)

      const cuotaBase = saldoPendienteActual / periodosRestantes
      const nuevaCuota = Math.max(50, Math.round(cuotaBase / 50) * 50)
      // Nuevo total a pagar = lo ya pagado + cuotas futuras. No se puede bajar
      // del total pagado (evita pedirle al cliente devolver dinero).
      const nuevoTotalAPagar = Math.max(totalPagadoReal, totalPagadoReal + nuevaCuota * periodosRestantes)

      dataUpdate.cuotaDiaria = nuevaCuota
      dataUpdate.totalAPagar = nuevoTotalAPagar
      detalleLog = `Plazo extendido: ${p.diasPlazo}→${nuevoDiasPlazo} días, cuota ${Math.round(p.cuotaDiaria).toLocaleString('es-CO')}→${nuevaCuota.toLocaleString('es-CO')}`
    } else {
      // Corregir: solo cambia fechas, no toca cuota ni total
      detalleLog = `Fecha fin corregida: ${new Date(p.fechaFin).toISOString().slice(0,10)}→${nuevaFechaFin.toISOString().slice(0,10)}`
    }

    const actualizado = await prisma.prestamo.update({
      where: { id },
      data: dataUpdate,
    })

    logActividad({
      session,
      accion: 'editar_prestamo',
      entidadTipo: 'prestamo',
      entidadId: id,
      detalle: detalleLog,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    })
    if (idempKey) setCachedMutation(idempKey, actualizado)
    return Response.json(actualizado)
  }

  // ─── Modo 2b: corregir fecha de INICIO (mantiene el plazo) ─────
  // Mueve fechaInicio y desplaza fechaFin la misma cantidad de dias para
  // conservar diasPlazo. NO toca cuota, total ni pagos. La mora / proximo
  // cobro / estado se recalculan solos al leer el prestamo.
  if (modo === 'corregirInicio') {
    /* ⚠ EN UN ABIERTO CON INTERÉS YA DEVENGADO, LA FECHA DE INICIO NO SE MUEVE.
     *
     * Lo destapó mi propia prueba del espejo. El período devengado se identifica
     * por su FECHA, y esa fecha sale del calendario que arranca en `fechaInicio`.
     * Al moverla, los períodos ya asentados dejan de coincidir con su clave y el
     * cron los vuelve a devengar con otra fecha: el cliente pagaría dos veces el
     * mismo mes. En la prueba se vio como $628.000 donde tocaban $539.000.
     *
     * No se arregla «recalculando las claves»: eso reescribiría plata ya
     * cobrada. Se bloquea y se dice por qué. */
    const devengados = await prisma.devengoInteres.count({ where: { prestamoId: id } })
    if (p.sinPlazo && devengados > 0) {
      return Response.json({
        error: `No se puede mover la fecha de inicio: este préstamo abierto ya tiene ${devengados} ${devengados === 1 ? 'mes de interés cobrado' : 'meses de interés cobrados'}. Mover la fecha volvería a cobrarlos.`,
      }, { status: 400 })
    }

    const puedeGestionar = session.user.rol === 'owner'
      ? true
      : (session.user.rol === 'cobrador' && await cobradorPuedeGestionarPrestamos(session.user.id))
    if (!puedeGestionar) {
      return Response.json({ error: 'No tienes permiso para corregir la fecha de inicio' }, { status: 403 })
    }
    if (p.estado !== 'activo') {
      return Response.json({ error: 'Solo se puede corregir la fecha de inicio de préstamos activos' }, { status: 400 })
    }

    const nuevaFechaInicioRaw = body.fechaInicio
    if (!nuevaFechaInicioRaw) {
      return Response.json({ error: 'La nueva fecha de inicio es requerida' }, { status: 400 })
    }
    // Mismo convenio que al crear y al renovar: medianoche de Bogota (T05:00Z).
    // `new Date('2026-07-05')` a secas es medianoche UTC, o sea las 7pm del dia
    // ANTERIOR en Bogota, y ahi todo el sistema (mora, proximo cobro, caja) lee
    // el prestamo como si hubiera arrancado un dia antes del que eligio el usuario.
    const nuevaFechaInicio = new Date(`${String(nuevaFechaInicioRaw).slice(0, 10)}T05:00:00.000Z`)
    if (isNaN(nuevaFechaInicio.getTime())) {
      return Response.json({ error: 'Fecha inválida' }, { status: 400 })
    }

    // No permitir fecha futura (la org en su timezone).
    const country = session.user.country || 'co'
    const { fin: finHoy } = getLocalDayRange(getLocalDateStr(country), country)
    if (nuevaFechaInicio >= finHoy) {
      return Response.json({ error: 'La fecha de inicio no puede ser futura' }, { status: 400 })
    }

    const inicioAnterior = new Date(p.fechaInicio)
    // Desplazar fechaFin la misma cantidad de dias (conserva diasPlazo).
    const deltaMs = nuevaFechaInicio.getTime() - inicioAnterior.getTime()
    const nuevaFechaFin = new Date(new Date(p.fechaFin).getTime() + deltaMs)

    const actualizado = await prisma.prestamo.update({
      where: { id },
      data: {
        fechaInicio: nuevaFechaInicio,
        fechaFin: nuevaFechaFin,
        // diasPlazo se mantiene; cuota/total/pagos intactos.
      },
    })

    logActividad({
      session,
      accion: 'editar_prestamo',
      entidadTipo: 'prestamo',
      entidadId: id,
      detalle: `Fecha de inicio corregida: ${inicioAnterior.toISOString().slice(0,10)}→${nuevaFechaInicio.toISOString().slice(0,10)} (fin: ${new Date(p.fechaFin).toISOString().slice(0,10)}→${nuevaFechaFin.toISOString().slice(0,10)})`,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    })
    if (idempKey) setCachedMutation(idempKey, actualizado)
    return Response.json(actualizado)
  }

  // ─── Modo: cambiar fecha de próximo cobro manualmente ──────────
  // ─── Modo: días sin cobro de ESTE préstamo ─────────────────────
  // La hoja de la ficha mandaba `{ diasSinCobro }` sin modo y ninguna rama lo
  // recibía: «Operación no válida», siempre (DETALLES-PRESTAMOS #2, 17 oct 2026).
  // Vacío = hereda del cliente, la ruta o el negocio (null), como dice la hoja.
  /* La nota del crédito (15 nov 2026): se escribe al prestar y se cambia
     cuando haga falta, con pagos o sin ellos. No toca ninguna cifra. */
  if (modo === 'nota') {
    const puedeGestionar = session.user.rol === 'owner'
      ? true
      : (session.user.rol === 'cobrador' && await cobradorPuedeGestionarPrestamos(session.user.id))
    if (!puedeGestionar) {
      return Response.json({ error: 'No tienes permiso para cambiar la nota' }, { status: 403 })
    }
    const nota = limpiarNota(body.nota)
    const actualizado = await prisma.prestamo.update({ where: { id }, data: { nota } })
    logActividad({
      session,
      accion: 'editar_prestamo',
      entidadTipo: 'prestamo',
      entidadId: id,
      detalle: nota ? `Nota del préstamo: «${nota.slice(0, 120)}»` : 'Nota del préstamo borrada',
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    })
    if (idempKey) setCachedMutation(idempKey, actualizado)
    return Response.json(actualizado)
  }

  if (modo === 'diasSinCobro') {
    const puedeGestionar = session.user.rol === 'owner'
      ? true
      : (session.user.rol === 'cobrador' && await cobradorPuedeGestionarPrestamos(session.user.id))
    if (!puedeGestionar) {
      return Response.json({ error: 'No tienes permiso para cambiar los días sin cobro' }, { status: 403 })
    }
    if (p.estado !== 'activo') {
      return Response.json({ error: 'Solo se pueden cambiar los días sin cobro de préstamos activos' }, { status: 400 })
    }
    let valor
    try {
      const lista = Array.isArray(body.diasSinCobro) ? body.diasSinCobro : null
      if (lista === null && body.diasSinCobro != null) throw new Error('Debe ser una lista de días')
      valor = lista && lista.length > 0 ? validarDiasSinCobro(lista) : null
    } catch (e) {
      return Response.json({ error: e.message || 'Días inválidos' }, { status: 400 })
    }
    const actualizado = await prisma.prestamo.update({ where: { id }, data: { diasSinCobro: valor } })
    logActividad({
      session,
      accion: 'editar_prestamo',
      entidadTipo: 'prestamo',
      entidadId: id,
      detalle: valor ? `Días sin cobro del préstamo: ${nombresDias(JSON.parse(valor))}` : 'Días sin cobro del préstamo: los del cliente o la ruta',
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    })
    if (idempKey) setCachedMutation(idempKey, actualizado)
    return Response.json(actualizado)
  }

  if (modo === 'proximoCobro') {
    const puedeGestionar = session.user.rol === 'owner'
      ? true
      : (session.user.rol === 'cobrador' && await cobradorPuedeGestionarPrestamos(session.user.id))
    if (!puedeGestionar) {
      return Response.json({ error: 'No tienes permiso para cambiar la fecha de cobro' }, { status: 403 })
    }
    if (p.estado !== 'activo') {
      return Response.json({ error: 'Solo se puede cambiar la fecha de cobro de préstamos activos' }, { status: 400 })
    }

    const fechaRaw = body.proximoCobro
    if (fechaRaw === null) {
      const actualizado = await prisma.prestamo.update({
        where: { id },
        data: { proximoCobroManual: null, proximoCobroPorInteres: false },
      })
      logActividad({
        session,
        accion: 'editar_prestamo',
        entidadTipo: 'prestamo',
        entidadId: id,
        detalle: `Próximo cobro restaurado a automático`,
        ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
      })
      if (idempKey) setCachedMutation(idempKey, actualizado)
      return Response.json(actualizado)
    }

    const fecha = new Date(`${fechaRaw}T12:00:00Z`)
    if (isNaN(fecha.getTime())) {
      return Response.json({ error: 'Fecha inválida' }, { status: 400 })
    }

    const actualizado = await prisma.prestamo.update({
      where: { id },
      // Aplazar sin plata: el atraso sigue contando (ver `fechaInicioMora`).
      data: { proximoCobroManual: fecha, proximoCobroPorInteres: false },
    })

    logActividad({
      session,
      accion: 'editar_prestamo',
      entidadTipo: 'prestamo',
      entidadId: id,
      detalle: `Próximo cobro cambiado manualmente a ${fecha.toISOString().slice(0, 10)}`,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    })
    if (idempKey) setCachedMutation(idempKey, actualizado)
    return Response.json(actualizado)
  }

  // ─── Modo 3: editar dia de cobro (ancla) ───────────────────────
  if (modo === 'diaCobro') {
    const puedeGestionar = session.user.rol === 'owner'
      ? true
      : (session.user.rol === 'cobrador' && await cobradorPuedeGestionarPrestamos(session.user.id))
    if (!puedeGestionar) {
      return Response.json({ error: 'No tienes permiso para editar el día de cobro' }, { status: 403 })
    }
    if (p.estado !== 'activo') {
      return Response.json({ error: 'Solo se puede editar el día de cobro de préstamos activos' }, { status: 400 })
    }

    /* ⚠ EL ABIERTO, CON LAS MISMAS REGLAS QUE AL CREARLO (10 nov 2026).
     *   · Con meses de interés ya asentados no se mueve el calendario: los
     *     períodos guardados quedan fuera de las fechas nuevas y el siguiente
     *     corte se cobra encima o deja un hueco. Medido en producción: el único
     *     abierto al que se le puso día por aquí tenía un mes asentado el 15 y
     *     quedó con día 25 (está cancelado). Es la regla de mover la fecha de
     *     inicio, más arriba.
     *   · Sin «Mes completo» no lleva día de corte: el POST lo rechaza porque el
     *     primer mes no se prorratea en el abierto, y esta vía lo dejaba pasar. */
    // Guardar el diálogo sin tocar nada no es un cambio: no se le pone traba.
    const comoDia = (v) => (v === undefined ? undefined : (v === null || v === '' ? null : Number(v)))
    const cambiaElDia = ['diaCobroMes', 'diaCobroMes2', 'diaCobroSemana']
      .some((k) => comoDia(body?.[k]) !== undefined && comoDia(body?.[k]) !== (p[k] ?? null))
    if (cambiaElDia && p.sinPlazo === true && p.modoInteres === 'solo_interes') {
      const asentados = Array.isArray(p.devengos)
        ? p.devengos.length
        : await prisma.devengoInteres.count({ where: { prestamoId: id } })
      if (asentados > 0) {
        return Response.json({
          error: `No se puede cambiar el día de cobro: este préstamo abierto ya tiene ${asentados} ${asentados === 1 ? 'mes de interés asentado' : 'meses de interés asentados'}, y cambiarlo los volvería a cobrar o dejaría un hueco.`,
        }, { status: 400 })
      }
      const pideDia = (body?.diaCobroMes != null && body.diaCobroMes !== '') || (body?.diaCobroMes2 != null && body.diaCobroMes2 !== '')
      // Quincenal «Mes completo»: los dos días o ninguno, como al crearlo.
      const dosDias = body?.diaCobroMes != null && body.diaCobroMes !== '' && body?.diaCobroMes2 != null && body.diaCobroMes2 !== ''
      const admiteDia = p.interesMesCompleto === true
        && ((p.frecuencia || 'diario') === 'mensual' || ((p.frecuencia || 'diario') === 'quincenal' && dosDias))
      if (pideDia && p.interesMesCompleto === true && (p.frecuencia || 'diario') === 'quincenal' && !dosDias) {
        return Response.json({ error: 'En quincenal pon los dos días de cobro (por ejemplo el 5 y el 20), o ninguno.' }, { status: 400 })
      }
      if (pideDia && !admiteDia) {
        return Response.json({
          error: 'Un préstamo abierto por días cobra cada mes desde el día en que se prestó. Para cobrar siempre el mismo día, el préstamo tiene que ser «Mes completo».',
        }, { status: 400 })
      }
    }

    const freq = p.frecuencia || 'diario'
    const dataUpdate = {}

    if (freq === 'semanal' || freq === 'quincenal') {
      // Semanal/quincenal acepta dia de la semana O dia del mes (mutuamente excluyentes)
      if (body?.diaCobroMes !== undefined && body?.diaCobroMes !== null) {
        const v = Number(body.diaCobroMes)
        if (body.diaCobroMes === '' || body.diaCobroMes === null) {
          dataUpdate.diaCobroMes = null
          dataUpdate.diaCobroMes2 = null
          dataUpdate.diaCobroSemana = null
        } else if (!Number.isInteger(v) || v < 1 || v > 31) {
          return Response.json({ error: 'Día del mes inválido (1-31)' }, { status: 400 })
        } else {
          dataUpdate.diaCobroMes = v
          dataUpdate.diaCobroSemana = null
          if (freq === 'quincenal' && body?.diaCobroMes2 !== undefined) {
            if (body.diaCobroMes2 === null || body.diaCobroMes2 === '') {
              dataUpdate.diaCobroMes2 = null
            } else {
              const v2 = Number(body.diaCobroMes2)
              if (!Number.isInteger(v2) || v2 < 1 || v2 > 31) {
                return Response.json({ error: 'Segundo día del mes inválido (1-31)' }, { status: 400 })
              }
              dataUpdate.diaCobroMes2 = v2
            }
          }
          /* Quincenal con un solo día del mes = cada 15 días desde ese día, igual
             que al crearlo (POST /api/prestamos, 20 nov 2026). El abierto no. */
          const abierto = p.sinPlazo === true && p.modoInteres === 'solo_interes'
          const segundo = body?.diaCobroMes2 === undefined ? (p.diaCobroMes2 ?? null) : (dataUpdate.diaCobroMes2 ?? null)
          if (freq === 'quincenal' && !abierto && !Number.isInteger(segundo)) {
            const otro = v <= 15 ? v + 15 : v - 15
            dataUpdate.diaCobroMes = Math.min(v, otro)
            dataUpdate.diaCobroMes2 = Math.max(v, otro)
          }
        }
      } else {
        const raw = body?.diaCobroSemana
        if (raw === null || raw === '' || raw === undefined) {
          dataUpdate.diaCobroSemana = null
          dataUpdate.diaCobroMes = null
          dataUpdate.diaCobroMes2 = null
        } else {
          const v = Number(raw)
          if (!Number.isInteger(v) || v < 0 || v > 6) {
            return Response.json({ error: 'Día de la semana inválido (0-6)' }, { status: 400 })
          }
          dataUpdate.diaCobroSemana = v
          dataUpdate.diaCobroMes = null
          dataUpdate.diaCobroMes2 = null
        }
      }
    } else if (freq === 'mensual') {
      const raw = body?.diaCobroMes
      if (raw === null || raw === '' || raw === undefined) {
        dataUpdate.diaCobroMes = null
      } else {
        const v = Number(raw)
        if (!Number.isInteger(v) || v < 1 || v > 31) {
          return Response.json({ error: 'Día del mes inválido (1-31)' }, { status: 400 })
        }
        dataUpdate.diaCobroMes = v
      }
      dataUpdate.diaCobroSemana = null
      dataUpdate.diaCobroMes2 = null
    } else {
      return Response.json({ error: 'La frecuencia diaria no admite día ancla' }, { status: 400 })
    }

    // El dia ancla pasa a ser la fuente de verdad. Limpiar cualquier
    // proximoCobroManual viejo que estuviera pisando el calculo: sin esto,
    // cambiar el dia de cobro NO movia la fecha mostrada porque
    // calcularProximoCobro devuelve proximoCobroManual antes que el ancla
    // (bug reportado: dia del mes 27 pero seguia saliendo "12 de ago").
    dataUpdate.proximoCobroManual = null
    dataUpdate.proximoCobroPorInteres = false

    // Prestamos con tabla de amortizacion (solo_interes/lineal/saldo): la tabla
    // es la fuente de fechas, no el ancla en vivo. Hay que correr la fechaEsperada
    // de las cuotas NO pagadas al nuevo dia. Solo aplica al ancla por dia del mes
    // (mensual/quincenal), que es lo que calcularPrestamo sabe reprogramar.
    const usaTabla = ['lineal', 'solo_interes', 'lineal_dinamico', 'saldo'].includes(p.modoInteres)
      && Array.isArray(p.cuotasAmortizacion) && p.cuotasAmortizacion.length > 0
    // MENSUAL se reprograma SIEMPRE, tenga dia fijo o quede en "Auto".
    //
    // Antes se exigia un dia del mes explicito, asi que un prestamista con el
    // campo en Auto podia entrar a esta pantalla, guardar, y las fechas se
    // quedaban igual de mal. Y en Auto era justamente donde vivia el bug de las
    // fechas corridas, porque la rama con dia fijo ya calculaba meses de
    // calendario. O sea: los unicos que necesitaban el arreglo eran los unicos
    // que no lo recibian.
    //
    // En Auto, calcularPrestamo usa el dia de la fechaInicio — que es lo que el
    // prestamista da por hecho ("presto el 5, cobro los 5").
    const anclaPorDiaMes = freq === 'mensual'
      || (freq === 'quincenal' && Number.isInteger(dataUpdate.diaCobroMes))
    const anclaPorDiaSemana = Number.isInteger(dataUpdate.diaCobroSemana)
      && (freq === 'semanal' || freq === 'quincenal')

    const sinPagosAun = (Number(p.totalPagado) || 0) <= 0

    let fechaPorPeriodo = null
    if (usaTabla && anclaPorDiaMes) {
      const recalc = calcularPrestamo({
        montoPrestado: p.montoPrestado,
        tasaInteres:   p.tasaInteres,
        diasPlazo:     p.diasPlazo,
        fechaInicio:   new Date(p.fechaInicio),
        frecuencia:    freq,
        modoInteres:   p.modoInteres,
        interesPorMes: !!p.interesPorMes,
        ...(p.modoInteres === 'saldo' && p.cuotaDiaria > 0 && { cuotaManual: p.cuotaDiaria }),
        interesAdelantado: p.interesAdelantado,
        diaCobroMes:   dataUpdate.diaCobroMes,
        ...(Number.isInteger(dataUpdate.diaCobroMes2) && { diaCobroMes2: dataUpdate.diaCobroMes2 }),
        ...(Array.isArray(p.capitalExtra) && p.capitalExtra.length > 0 && { capitalExtra: p.capitalExtra }),
        // Un prestamo que ya recibio plata NO estrena calendario: su primera
        // cuota esta en el pasado y probablemente cobrada, y derivarla otra vez
        // la mandaria hacia atras. Sin pagos todavia si se recalcula entera, que
        // es lo que el prestamista espera al cambiar el dia de cobro.
        ...(sinPagosAun ? {} : { primerCobro: p.primerCobro ?? null }),
      })
      // Se guarda junto a las filas para que «proximo cobro» y la tabla no
      // puedan contarse dos historias distintas.
      if (sinPagosAun) dataUpdate.primerCobro = recalc.primerCobro ?? null
      fechaPorPeriodo = new Map(
        (recalc.tablaAmortizacion || []).map((r) => [r.numeroPeriodo, r.fechaEsperada])
      )
    } else if (freq === 'mensual' && !usaTabla && sinPagosAun) {
      // Los modos sin tabla (`fijo`, `unico`, `manual`) derivan sus fechas al
      // LEER, asi que aqui no hay filas que correr: basta con dejar la columna
      // en su sitio y el calendario sale solo.
      /* El abierto «mes completo» corta en el PRÓXIMO día de corte, igual que al
         crearlo (ver POST /api/prestamos). Los demás, con su medio período. */
      const mesCompleto = p.sinPlazo === true && p.modoInteres === 'solo_interes' && p.interesMesCompleto === true
      dataUpdate.primerCobro = Number.isInteger(dataUpdate.diaCobroMes)
        ? (mesCompleto
            ? primerCorteMesCompleto(new Date(p.fechaInicio), dataUpdate.diaCobroMes)
            : primerCobroMensual(new Date(p.fechaInicio), dataUpdate.diaCobroMes))
        : null
    }

    /* UN SÁBADO SÍ Y OTRO NO. Quincenal con día de la semana sin pagos todavía:
       estrena su ciclo de 14 días desde el primer cobro (elegido o el de siempre).
       Con pagos encima y ya en ese ciclo, solo se corre al nuevo día de la semana.
       Los viejos con pagos (primerCobro null) se quedan como estaban. Y si deja el
       día de la semana, el quincenal no usa `primerCobro`: se limpia. */
    // ⚠ El abierto no entra: cobra interés por período (ver POST /api/prestamos).
    if (freq === 'quincenal' && !(p.sinPlazo === true && p.modoInteres === 'solo_interes')) {
      const eraPorMedio = esSemanaPorMedio(p)
      if (anclaPorDiaSemana && sinPagosAun) {
        dataUpdate.primerCobro = primerCobroElegido(new Date(p.fechaInicio), dataUpdate.diaCobroSemana, body?.primerCobro)
        // Con tabla, sus filas salen del mismo calendario nuevo.
        if (usaTabla) {
          const args = { freq, diaCobroSemana: dataUpdate.diaCobroSemana, primerCobro: dataUpdate.primerCobro }
          fechaPorPeriodo = new Map(p.cuotasAmortizacion.map((f) => [f.numeroPeriodo, fechaDePeriodo(f.numeroPeriodo, args)]))
        }
      } else if (anclaPorDiaSemana && eraPorMedio) {
        const f = new Date(p.primerCobro)
        f.setUTCDate(f.getUTCDate() + ((dataUpdate.diaCobroSemana - f.getUTCDay() + 7) % 7))
        dataUpdate.primerCobro = f
      } else if (!anclaPorDiaSemana && eraPorMedio) {
        dataUpdate.primerCobro = null
      }
    }

    if (!fechaPorPeriodo && usaTabla && anclaPorDiaSemana) {
      // Dia de la semana en modo con tabla: calcularPrestamo no reprograma por
      // dia de la semana, asi que corremos cada fila FUTURA al dia objetivo
      // (0=dom..6=sab), moviendola hacia adelante. Las fechas se guardan a las
      // 05:00 UTC (medianoche Colombia), por eso getUTCDay da el dia calendario.
      const DIA_MS = 24 * 60 * 60 * 1000
      const target = ((dataUpdate.diaCobroSemana % 7) + 7) % 7
      fechaPorPeriodo = new Map()
      for (const fila of p.cuotasAmortizacion) {
        const f = new Date(fila.fechaEsperada)
        const delta = (target - f.getUTCDay() + 7) % 7
        if (delta !== 0) fechaPorPeriodo.set(fila.numeroPeriodo, new Date(f.getTime() + delta * DIA_MS))
      }
    }

    const actualizado = await prisma.$transaction(async (tx) => {
      const updated = await tx.prestamo.update({ where: { id }, data: dataUpdate })
      if (fechaPorPeriodo) {
        for (const fila of p.cuotasAmortizacion) {
          // No tocar cuotas ya pagadas: su fecha historica se conserva.
          const yaPagada = (fila.pagado || 0) >= fila.cuotaTotal
          const nuevaFecha = fechaPorPeriodo.get(fila.numeroPeriodo)
          if (!yaPagada && nuevaFecha) {
            await tx.cuotaAmortizacion.update({
              where: { id: fila.id },
              data: { fechaEsperada: nuevaFecha },
            })
          }
        }
      }
      return updated
    })

    logActividad({
      session,
      accion: 'editar_prestamo',
      entidadTipo: 'prestamo',
      entidadId: id,
      detalle: `Día de cobro actualizado (${freq})`,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    })
    if (idempKey) setCachedMutation(idempKey, actualizado)
    return Response.json(actualizado)
  }

  // ─── Modo 4: editar préstamo completo (mismo día) ─────────────────
  if (modo === 'editar') {
    const puedeGestionar = session.user.rol === 'owner'
      ? true
      : (session.user.rol === 'cobrador' && await cobradorPuedeGestionarPrestamos(session.user.id))
    if (!puedeGestionar) {
      return Response.json({ error: 'No tienes permiso para editar este préstamo' }, { status: 403 })
    }
    if (p.estado !== 'activo') {
      return Response.json({ error: 'Solo se pueden editar préstamos activos' }, { status: 400 })
    }

    // Ventana de edición: owner puede siempre, cobrador solo el mismo día.
    if (session.user.rol !== 'owner') {
      const country = session.user.country || 'co'
      const hoyLocal = getLocalDateStr(country)
      const { inicio: inicioDia, fin: finDia } = getLocalDayRange(hoyLocal, country)
      const creadoAt = new Date(p.createdAt)
      if (creadoAt < inicioDia || creadoAt >= finDia) {
        return Response.json({
          error: 'Solo se puede editar un préstamo el mismo día que se creó. Pasado ese día, cancela y crea uno nuevo.',
        }, { status: 400 })
      }
    }

    const {
      montoPrestado: nuevoMonto,
      tasaInteres,
      diasPlazo,
      fechaInicio: fechaInicioRaw,
      frecuencia,
      modoInteres,
      cuotaManual,
      diaCobroSemana,
      diaCobroMes,
      diaCobroMes2,
      seguro,
      montoSeguro,
      nombreProducto,
      diasSinCobro: nuevosDiasSinCobro,
      socioId: nuevoSocioId,
      socioPorcentaje: nuevoSocioPorcentaje,
      capitalExtra: nuevoCapitalExtra,
    } = body

    const hayPagos = p.pagos.filter(pg => !['recargo', 'descuento'].includes(pg.tipo)).length > 0
    const montoAnterior = Number(p.montoPrestado)
    const montoNuevo = nuevoMonto != null ? Number(nuevoMonto) : montoAnterior
    const montoCambia = Math.abs(montoNuevo - montoAnterior) > 0.01

    if (montoCambia && hayPagos) {
      return Response.json({
        error: 'Este préstamo ya tiene pagos, así que el monto no se cambia aquí. Si quedó mal anotado, usa «Corregir el préstamo».',
      }, { status: 400 })
    }
    if (montoNuevo <= 0) {
      return Response.json({ error: 'El monto debe ser mayor a 0' }, { status: 400 })
    }

    // ⚠️ Prestamo CON pagos: solo se corrigen datos que NO cambian el calculo.
    // Recalcular monto/tasa/plazo/frecuencia/modo con pagos hechos re-cobraba
    // interes sobre el interes (usaba saldoPendiente como capital nuevo) e inflaba
    // la deuda —un no-op edit en un globo pasaba de $1.9M a $3.43M— y ademas dejaba
    // la tabla de amortizacion desincronizada. Para cambiar los terminos con pagos
    // existen: abono a capital, renovacion, o cancelar y crear de nuevo.
    if (hayPagos) {
      /* No callar lo que no se guarda (14 dic 2026): contestaba «guardado» y la
         tasa o el plazo seguían iguales (lib/prestamos/edicion.js). */
      const cambian = terminosQueCambian(p, body)
      if (cambian.length) return Response.json({ error: MENSAJE_TERMINOS_CON_PAGOS(cambian) }, { status: 400 })
      const dataCosmetico = {
        seguro:         seguro !== undefined ? Boolean(seguro) : p.seguro,
        montoSeguro:    montoSeguro != null ? Number(montoSeguro) : p.montoSeguro,
        nombreProducto: nombreProducto !== undefined ? nombreProducto : p.nombreProducto,
        diasSinCobro:   nuevosDiasSinCobro !== undefined ? nuevosDiasSinCobro : p.diasSinCobro,
        ...(nuevoSocioId !== undefined && {
          socioId: nuevoSocioId || null,
          ...(!nuevoSocioId ? { socioPorcentaje: null } : {}),
        }),
        ...(nuevoSocioPorcentaje !== undefined && (nuevoSocioId !== '' && (nuevoSocioId || p.socioId)) && {
          socioPorcentaje: normalizarPorcentajeSocio(nuevoSocioPorcentaje),
        }),
      }
      const actualizado = await prisma.prestamo.update({ where: { id }, data: dataCosmetico })
      logActividad({
        session,
        accion: 'editar_prestamo',
        entidadTipo: 'prestamo',
        entidadId: id,
        detalle: 'Préstamo editado (solo datos, ya tiene pagos)',
        ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
      })
      if (idempKey) setCachedMutation(idempKey, actualizado)
      return Response.json(actualizado)
    }

    // Recalcular cuota y total con los nuevos parámetros.
    // Mismo convenio que al crear y al renovar: medianoche de Bogota (T05:00Z).
    // Esta variable ademas se GUARDA en la base, asi que si aca se usara
    // `new Date(string)` (medianoche UTC) el prestamo quedaria almacenado con un
    // convenio distinto al de creacion y el sistema lo leeria un dia antes.
    const fechaInicioUsar = fechaInicioRaw
      ? new Date(`${String(fechaInicioRaw).slice(0, 10)}T05:00:00.000Z`)
      : new Date(p.fechaInicio)
    const diasPlazoUsar   = diasPlazo ?? p.diasPlazo
    const frecuenciaUsar  = frecuencia ?? p.frecuencia
    const modoInteresUsar = modoInteres ?? p.modoInteres
    const cuotaManualUsar = cuotaManual != null ? Number(cuotaManual) : undefined

    // Si ya hay pagos, recalculamos sobre el saldo pendiente (igual que "extender").
    // Si no hay pagos, calculamos desde el monto completo.
    const montoParaCalculo = hayPagos ? calcularSaldoPendiente(p) : montoNuevo

    const diaCobroMesUsar = diaCobroMes !== undefined ? diaCobroMes : p.diaCobroMes
    const diaCobroMes2Usar = diaCobroMes2 !== undefined ? diaCobroMes2 : p.diaCobroMes2

    // Sigue valiendo mientras siga siendo Decreciente quincenal.
    const interesPorMesUsar = !!p.interesPorMes && modoInteresUsar === 'lineal' && frecuenciaUsar === 'quincenal'
    const calc = calcularPrestamo({
      interesPorMes: interesPorMesUsar,
      montoPrestado: montoParaCalculo,
      tasaInteres:   tasaInteres ?? p.tasaInteres,
      // El plazo PEDIDO es la entrada del calculo. El plazo REAL (que con cuota
      // manual se auto-extiende) sale del resultado y se guarda mas abajo en
      // dataUpdate. Leer `calc` aca dentro es leerlo antes de existir.
      diasPlazo:     diasPlazoUsar,
      fechaInicio:   fechaInicioUsar,
      frecuencia:    frecuenciaUsar,
      modoInteres:   modoInteresUsar,
      cuotaManual:   cuotaManualUsar,
      diaCobroMes:   diaCobroMesUsar,
      diaCobroMes2:  diaCobroMes2Usar,
      interesAdelantado: p.interesAdelantado,
      /* ⚠ UN ABIERTO SE RECALCULA COMO ABIERTO. Sin la bandera, el cálculo cae
       * en el Globo CON plazo y devuelve otra cosa: la cuota deja de ser el
       * interés del período y pasa a ser capital + interés, y el total estrena
       * un mes que nadie devengó — que el cron vuelve a cobrar al cerrar el
       * período, o sea dos meses por uno corrido.
       *
       * No es hipotético: en la cuenta de un cliente había 9 préstamos así,
       * $830.000, cortando entre el 1 y el 24 de septiembre. En su registro se
       * ve la pelea — creaba, editaba, borraba y volvía a crear el mismo
       * préstamo durante una hora, porque al tocarlo la cuota le saltaba de
       * $100.000 a $1.100.000. */
      sinPlazo: p.sinPlazo,
      ...(Array.isArray(nuevoCapitalExtra) && nuevoCapitalExtra.length > 0 && { capitalExtra: nuevoCapitalExtra }),
    })

    // Ver la guardia equivalente en POST /api/prestamos: una cuota que no cubre
    // el interes del primer periodo hace que el prestamo nunca amortice.
    if (calc.cuotaInsuficiente) {
      return Response.json({
        error: `Esa cuota no alcanza a cubrir el interés. El primer período genera $${calc.interesPrimerPeriodo.toLocaleString('es-CO')} de interés, así que con una cuota menor la deuda nunca baja. Cuota mínima: $${calc.cuotaMinima.toLocaleString('es-CO')}. Para terminar de pagar en el plazo elegido: $${calc.cuotaSugerida.toLocaleString('es-CO')}.`,
        cuotaInsuficiente: true,
      }, { status: 400 })
    }

    // Aca se compara contra `montoParaCalculo`, no contra el monto original:
    // si el prestamo ya tiene pagos, el calculo se rehace sobre el saldo
    // pendiente, y lo que queda por cobrar tiene que cubrir al menos ese saldo.
    if (prestamoDevuelveMenosDeLoPrestado({ totalAPagar: calc.totalAPagar, montoPrestado: montoParaCalculo })) {
      return Response.json({
        error: mensajePrestamoConPerdida({
          totalAPagar: calc.totalAPagar, montoPrestado: montoParaCalculo,
          numPeriodos: calc.numPeriodos, frecuencia: frecuenciaUsar,
        }),
        prestamoConPerdida: true,
        totalAPagar: calc.totalAPagar,
        montoPrestado: montoParaCalculo,
        numPeriodos: calc.numPeriodos,
      }, { status: 400 })
    }

    /* Lo ya devengado, para devolvérselo al total: ver la nota en `totalAPagar`.
       Fuera del abierto siempre es 0 y la suma no cambia nada. */
    const devengadoAbierto = (p.sinPlazo && modoInteresUsar === 'solo_interes')
      ? Math.round((p.devengos ?? []).reduce((a, d) => a + (Number(d.interes) || 0), 0))
      : 0

    const dataUpdate = {
      montoPrestado: montoNuevo,
      tasaInteres:   tasaInteres ?? p.tasaInteres,
      // Plazo REAL del calculo, no el pedido: con cuota manual se auto-extiende.
      // Ver el comentario extenso en renovar/route.js.
      diasPlazo:     calc.numPeriodos * calc.diasPeriodo,
      fechaInicio:   fechaInicioUsar,
      fechaFin:      calc.fechaFin,
      frecuencia:    frecuenciaUsar,
      modoInteres:   modoInteresUsar,
      cuotaDiaria:   calc.cuotaDiaria,
      // Si hay pagos, el total es lo ya pagado + el nuevo saldo recalculado.
      /* ⚠ EL INTERÉS YA DEVENGADO NO SE RECALCULA: SE CONSERVA. En un abierto
       * el cálculo devuelve solo el capital, porque el interés no nace del
       * plazo sino de los períodos que fueron cerrando. Ese interés ya está
       * asentado, con su fecha y su clave única, y algunos meses ya se
       * cobraron. Dejarlo salir de `calc` borraría de un plumazo los $2.400.000
       * de un préstamo de mayo por corregirle el nombre del producto. */
      totalAPagar:   (hayPagos
        ? (p.totalPagado || 0) + calc.totalAPagar
        : calc.totalAPagar) + devengadoAbierto,
      diaCobroSemana: diaCobroSemana !== undefined ? diaCobroSemana : p.diaCobroSemana,
      diaCobroMes:    diaCobroMes    !== undefined ? diaCobroMes    : p.diaCobroMes,
      diaCobroMes2:   diaCobroMes2   !== undefined ? diaCobroMes2   : p.diaCobroMes2,
      seguro:         seguro !== undefined ? Boolean(seguro) : p.seguro,
      montoSeguro:    montoSeguro != null ? Number(montoSeguro) : p.montoSeguro,
      nombreProducto: nombreProducto !== undefined ? nombreProducto : p.nombreProducto,
      diasSinCobro:   nuevosDiasSinCobro !== undefined ? nuevosDiasSinCobro : p.diasSinCobro,
      // La edicion recalcula el calendario completo (frecuencia, plazo, fecha,
      // dia ancla). Un proximoCobroManual viejo pisaria ese nuevo calendario y
      // dejaria "la fecha de proximo pago completamente equivocada" — se limpia.
      proximoCobroManual: null,
      proximoCobroPorInteres: false,
      ...(nuevoSocioId !== undefined && {
        socioId: nuevoSocioId || null,
        ...(!nuevoSocioId ? { socioPorcentaje: null } : {}),
      }),
      ...(nuevoSocioPorcentaje !== undefined && (nuevoSocioId !== '' && (nuevoSocioId || p.socioId)) && {
        socioPorcentaje: normalizarPorcentajeSocio(nuevoSocioPorcentaje),
      }),
      ...(Array.isArray(calc.capitalExtra) && calc.capitalExtra.length > 0
        ? { capitalExtra: calc.capitalExtra }
        : nuevoCapitalExtra !== undefined ? { capitalExtra: null } : {}),
    }

    // Si el monto cambió, reversar el desembolso anterior y registrar el nuevo.
    const orgId = session.user.organizationId
    const rutaId = p.cliente?.rutaId || null
    /* En una renovación, la pareja habla de BILLETES, no del monto: ver
       `lib/dinero/editar-monto.js`. Lo que salió es el último desembolso del
       libro (el original o el de la edición anterior); la reserva de ruta no
       es plata entregada y no cuenta. */
    // Lo que salió de verdad es el último desembolso del libro, también fuera
    // de las renovaciones. El seguro solo toca la plata en el negocio que lo
    // descuenta de lo que entrega (lib/dinero/seguro.js).
    const orgSeguro = await prisma.organization.findUnique({ where: { id: orgId }, select: { seguroSeDescuenta: true } })
    const seguroNuevoNum = seguroADescontar({
      seguroSeDescuenta: orgSeguro?.seguroSeDescuenta,
      seguro: seguro !== undefined ? Boolean(seguro) : p.seguro,
      montoSeguro: montoSeguro != null ? montoSeguro : p.montoSeguro,
    })
    const ultimoDesembolso = montoCambia || orgSeguro?.seguroSeDescuenta
      ? await prisma.movimientoCapital.findFirst({
          where: { organizationId: orgId, referenciaId: id, referenciaTipo: 'prestamo', tipo: 'desembolso', ajusteArranqueRuta: false },
          orderBy: { createdAt: 'desc' },
          select: { monto: true, descripcion: true },
        })
      : null
    const seguroAnteriorNum = seguroDelAsiento(ultimoDesembolso?.descripcion)
    /* Solo cuando el seguro CAMBIA en esta edición: un préstamo hecho antes de
       activar el descuento no puede meter su seguro a la caja porque le
       corrigieron la tasa. */
    const seguroAntes = p.seguro ? Math.round(Number(p.montoSeguro) || 0) : 0
    const seguroDespues = (seguro !== undefined ? Boolean(seguro) : p.seguro)
      ? Math.round(Number(montoSeguro != null ? montoSeguro : p.montoSeguro) || 0) : 0
    const seguroCambia = !!orgSeguro?.seguroSeDescuenta && !!ultimoDesembolso
      && seguroAntes !== seguroDespues && seguroNuevoNum !== seguroAnteriorNum
    if (seguroNuevoNum > 0 && seguroNuevoNum >= montoNuevo) {
      return Response.json({ error: ERROR_SEGURO_EXCEDE }, { status: 400 })
    }
    // Sin efectivo en mano, lo absorbido sale del préstamo viejo: ver editar-monto.js.
    const viejo = p.renovadoDeId && ultimoDesembolso && Number(ultimoDesembolso.monto) <= 0
      ? await prisma.prestamo.findFirst({
          where: { id: p.renovadoDeId, organizationId: orgId },
          select: { totalAPagar: true, totalAPagarPrevio: true },
        })
      : null
    const pareja = parejaDeLaEdicion({
      montoAnterior, montoNuevo,
      efectivoAnterior: ultimoDesembolso?.monto ?? null,
      esRenovacion: Boolean(p.renovadoDeId),
      absorbidoDelViejo: viejo?.totalAPagarPrevio != null ? viejo.totalAPagarPrevio - viejo.totalAPagar : null,
      seguroNuevo: seguroNuevoNum,
      seguroAnterior: seguroAnteriorNum,
    })
    // Si los billetes no cambian (bajar una renovación sin efectivo), no hay asiento.
    const parejaMueve = (montoCambia || seguroCambia) && Math.round(pareja.devuelve) !== Math.round(pareja.sale)
    // Los dos asientos de la pareja, por la cuenta del préstamo: sin ella el
    // «Desembolso actualizado» salía sin cuenta y un préstamo por Nequi pasaba
    // a contarse como efectivo (cuenta-del-desembolso.js).
    const cuentaPareja = parejaMueve ? await cuentaDelDesembolso(prisma, { organizationId: orgId, prestamoId: id }) : null

    const actualizado = await prisma.$transaction(async (tx) => {
      if (parejaMueve) {
        // Reversar desembolso original.
        await registrarMovimientoCapital(tx, {
          organizationId: orgId,
          tipo: 'ajuste',
          direccion: 'ingreso',
          monto: pareja.devuelve,
          descripcion: `Reverso desembolso - edición préstamo (anterior $${Math.round(pareja.devuelve).toLocaleString('es-CO')})`,
          referenciaId: id,
          referenciaTipo: 'prestamo',
          rutaId,
          creadoPorId: session.user.id,
          ...cuentaPareja,
        })
        // Registrar nuevo desembolso.
        await registrarMovimientoCapital(tx, {
          organizationId: orgId,
          tipo: 'desembolso',
          monto: pareja.sale,
          descripcion: `Desembolso actualizado - edición préstamo ($${Math.round(pareja.sale).toLocaleString('es-CO')})${marcaSeguroDescontado(pareja.sale > 0 ? seguroNuevoNum : 0)}`,
          referenciaId: id,
          referenciaTipo: 'prestamo',
          rutaId,
          creadoPorId: session.user.id,
          ...cuentaPareja,
        })
      }
      const updated = await tx.prestamo.update({ where: { id }, data: dataUpdate })

      // Regenerar tabla de amortizacion. Aca ya no hay pagos (el caso con pagos
      // retorna antes). Limpiamos SIEMPRE la tabla vieja y creamos la nueva solo
      // si el modo la usa — asi, cambiar de un modo con tabla a uno sin tabla
      // (ej. solo_interes -> fijo) no deja filas huerfanas.
      await tx.cuotaAmortizacion.deleteMany({ where: { prestamoId: id } })
      if (Array.isArray(calc.tablaAmortizacion) && calc.tablaAmortizacion.length > 0) {
        await tx.cuotaAmortizacion.createMany({
          data: calc.tablaAmortizacion.map((row) => ({
            prestamoId: id,
            numeroPeriodo: row.numeroPeriodo,
            capital: row.capital,
            interes: row.interes,
            cuotaTotal: row.cuotaTotal,
            saldoRestante: row.saldoRestante,
            fechaEsperada: row.fechaEsperada,
            pagado: 0,
          })),
        })
      }

      return updated
    })

    const cambiosMonto = montoCambia ? ` monto ${Math.round(montoAnterior).toLocaleString('es-CO')}→${Math.round(montoNuevo).toLocaleString('es-CO')}` : ''
    logActividad({
      session,
      accion: 'editar_prestamo',
      entidadTipo: 'prestamo',
      entidadId: id,
      detalle: `Préstamo editado.${cambiosMonto} cuota→${Math.round(calc.cuotaDiaria).toLocaleString('es-CO')}`,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    })
    if (idempKey) setCachedMutation(idempKey, actualizado)
    return Response.json(actualizado)
  }

  return Response.json({ error: 'Operación no válida' }, { status: 400 })
}

// ─── DELETE /api/prestamos/[id] ────────────────────────────────────
export async function DELETE(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }
  if (session.user.rol !== 'owner') {
    return Response.json({ error: 'Solo el administrador puede eliminar préstamos' }, { status: 403 })
  }

  const { id } = await params
  const p = await obtenerPrestamo(id, session)
  if (!p) return Response.json({ error: 'Préstamo no encontrado' }, { status: 404 })

  const { organizationId } = session.user

  // Reversar capital y eliminar pagos + préstamo en transacción.
  // Cuánto hay que devolver NO se decide por el estado: se le pregunta al libro
  // cuánto volvió ya. Ver `capitalYaDevuelto`.

  /* ⚠ LA RUTA DEL CLIENTE, EN LOS TRES REVERSOS DE ABAJO.
     Ninguno la pasaba: el dinero volvía a la caja global pero no a la sub-bolsa
     de la ruta, y el capital de esa ruta quedaba desviado para siempre. Medido
     en PRESTA MIL: hasta el 1 de agosto el capital de casi todas las rutas
     cuadraba al peso con la base contada cada noche; desde el 3 —cuando
     empiezan los reversos— no volvió a cuadrar ni un día. */
  const rutaDelCliente = p.cliente?.rutaId || null

  let renovacionRevivida = null
  /* Lo que NO se le devolvió al capital porque salió un día ya cerrado. Se
     guarda para poder DECIRLO: el prestamista tiene que saber por qué su
     capital no subió al borrar. */
  let noSeDevolvio = 0
  /* El país decide dónde corta el día. Se lee de la sesión, como en las otras
     dos veces que este archivo lo necesita (líneas 558 y 838): `obtenerPrestamo`
     NO trae la organización, así que `p.organization?.country` habría sido
     siempre `undefined` — el fallo silencioso de siempre, y aquí habría dejado
     el corte en Colombia para todo el mundo sin avisar. */
  const pais = session.user.country || 'co'

  await prisma.$transaction(async (tx) => {
    /* ⚠ EL SALDO VIEJO VUELVE ANTES DE QUE EL PRÉSTAMO NUEVO DESAPAREZCA.
       Si esto es una renovación, el préstamo anterior está en cero porque esta
       renovación se lo absorbió. Borrarla sin devolvérselo hacía desaparecer una
       deuda que el cliente sigue debiendo. */
    renovacionRevivida = await revivirPrestamoRenovado(tx, p)

    /* 1. Devolver a la caja lo que salió y AÚN NO ha vuelto.
       Lo que salió es lo que salió, no lo que dice el préstamo: en una
       renovación solo salió la diferencia entregada en mano, y devolver
       `montoPrestado` entero metía en la caja el saldo absorbido.

       ⚠ Y SE RESTA LO QUE YA VOLVIÓ. Aquí había un `if (!estabaCancelado)` que
       no devolvía NADA si el préstamo ya estaba cancelado, dando por hecho que
       cancelar había devuelto todo. Dejó de ser cierto el 15 de agosto, cuando
       se quitó la opción «devolver todo» —la que inflaba las cajas $22M—: ahora
       cancelar devuelve solo lo no recuperado, así que al borrar faltaba
       justamente lo cobrado. Medido en el espejo con el caso de Crediya: la
       caja quedaba $1.000.001 por debajo.

       Preguntándole al libro cuánto volvió ya, los tres casos salen solos.
       Ver `capitalYaDevuelto`. */
    /* ⚠ Y SOLO SI LA PLATA SALIÓ HOY. Reportado por PRESTA MIL el 21 ago 2026:
       su ruta 8 decía $775.000 y el cobrador entregaba $589.000. La diferencia
       eran los $186.000 de un préstamo desembolsado el 24 de JUNIO y borrado esa
       noche: el reverso devolvía al capital de hoy un dinero que salió hace dos
       meses y que no está en ninguna parte.

       Los días cerrados ya se contaron y se entregaron. Ver
       `lib/dinero/reverso-del-dia.js`, que lleva la regla y las medidas. */
    const desembolso = await tx.movimientoCapital.findFirst({
      where: { organizationId, referenciaId: id, referenciaTipo: 'prestamo', tipo: 'desembolso' },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true, descripcion: true },
    })
    /* El préstamo CORREGIDO nace hoy, pero su plata salió con el que reemplazó,
       otro día: borrarlo no la devuelve (lib/dinero/corregir-prestamo.js). */
    const salioHoy = !esDesembolsoCorregido(desembolso)
      && esDelDiaAbierto(desembolso?.createdAt ?? p.createdAt, pais)

    const salio = await efectivoQueSalio(tx, p)
    const yaDevuelto = await capitalYaDevuelto(tx, p)
    const faltaDevolver = salioHoy ? Math.max(0, Math.round(salio - yaDevuelto)) : 0
    if (!salioHoy) noSeDevolvio = Math.max(0, Math.round(salio - yaDevuelto))
    if (faltaDevolver > 0) {
      await registrarMovimientoCapital(tx, {
        organizationId,
        tipo: 'ajuste',
        monto: faltaDevolver,
        direccion: 'ingreso',
        descripcion: `Reverso desembolso - préstamo eliminado (${p.cliente.nombre})`,
        referenciaId: id,
        referenciaTipo: 'prestamo',
        rutaId: rutaDelCliente,
        creadoPorId: session.user.id,
        // A la cuenta de la que salió (cuenta-del-desembolso.js).
        ...(await cuentaDelDesembolso(tx, { organizationId, prestamoId: id })),
      })
    }

    // Reversar pagos reales y descuentos SIEMPRE que existan. Al cancelar un
    // prestamo solo se reversa el desembolso no recuperado, pero los recaudos
    // por pagos permanecen. Si luego se elimina el prestamo, los pagos se
    // borran pero sus MovimientoCapital quedan huerfanos inflando el capital
    // permanentemente. Aqui los reversamos.
    /* La MISMA regla para el otro lado: un pago de un día cerrado ya entró en la
       caja de ese día. Quitarlo hoy le baja el capital al prestamista por plata
       que sí recibió. Si el préstamo es de junio y le entró un pago hoy, se
       quita el pago de hoy y no se devuelve el desembolso de junio. */
    /* El abono previo de un CORREGIDO nació sin mover la bolsa (esos cobros
       entraron con el préstamo que reemplazó): quitarlo no devuelve nada. */
    const corregido = esDesembolsoCorregido(desembolso)
    const pagosReales = p.pagos
      .filter(pg => !['recargo', 'descuento'].includes(pg.tipo))
      .filter(pg => !(corregido && esAbonoPrevio(pg)))
      .filter(pg => esDelDiaAbierto(pg.createdAt ?? pg.fechaPago, pais))
    for (const pg of pagosReales) {
      await registrarMovimientoCapital(tx, {
        organizationId,
        tipo: 'ajuste',
        monto: pg.montoPagado,
        direccion: 'egreso',
        descripcion: `Reverso recaudo - préstamo eliminado`,
        referenciaId: id,
        referenciaTipo: 'pago',
        rutaId: rutaDelCliente,
        creadoPorId: session.user.id,
        // Sale de la cuenta por la que entró, como al anular un cobro.
        metodoPago: pg.metodoPago ?? null,
        metodoPagoId: pg.metodoPagoId ?? null,
      })
    }

    const descuentos = p.pagos
      .filter(pg => pg.tipo === 'descuento')
      .filter(pg => esDelDiaAbierto(pg.createdAt ?? pg.fechaPago, pais))
    for (const pg of descuentos) {
      await registrarMovimientoCapital(tx, {
        organizationId,
        tipo: 'ajuste',
        monto: pg.montoPagado,
        direccion: 'ingreso',
        descripcion: `Reverso descuento - préstamo eliminado`,
        referenciaId: id,
        referenciaTipo: 'pago',
        rutaId: rutaDelCliente,
        creadoPorId: session.user.id,
        /* A la par con el descuento: si aquél no mueve la caja, deshacerlo
           tampoco puede meter una plata que nunca salió. */
        noMueveCapital: true,
      })
    }

    // 3. Eliminar pagos y préstamo
    await tx.pago.deleteMany({ where: { prestamoId: id } })
    await tx.prestamo.delete({ where: { id } })
  })

  logActividad({
    session,
    accion: 'eliminar_prestamo',
    entidadTipo: 'prestamo',
    entidadId: id,
    detalle: [
      `Préstamo de ${p.cliente.nombre} eliminado`,
      renovacionRevivida
        ? `era una renovación: al anterior (${renovacionRevivida.id}) se le devolvió su saldo de $${renovacionRevivida.devuelto.toLocaleString('es-CO')}`
        : null,
      noSeDevolvio > 0
        ? `NO se devolvieron $${noSeDevolvio.toLocaleString('es-CO')} al capital: ese desembolso es de un día ya cerrado`
        : null,
    ].filter(Boolean).join(' — '),
    ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
  })
  return Response.json({
    ok: true,
    message: [
      'Préstamo eliminado',
      renovacionRevivida
        ? `Volvió el anterior con su saldo de $${renovacionRevivida.devuelto.toLocaleString('es-CO')}`
        : null,
      /* Se dice, no se calla: el capital no sube y hay que saber por qué. */
      noSeDevolvio > 0
        ? `Los $${noSeDevolvio.toLocaleString('es-CO')} no vuelven al capital porque salieron un día que ya se cuadró`
        : null,
    ].filter(Boolean).join('. '),
    capitalNoDevuelto: noSeDevolvio || null,
    // Para que la pantalla pueda decirlo sin adivinar.
    prestamoAnteriorRevivido: renovacionRevivida
      ? { id: renovacionRevivida.id, saldoDevuelto: renovacionRevivida.devuelto }
      : null,
  })
}
