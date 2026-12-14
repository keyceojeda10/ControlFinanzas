// app/api/pagos/[id]/route.js — Anular pago (solo owner)
import { getServerSession } from 'next-auth'
import { authOptions }      from '@/lib/auth'
import { marcaDeFecha } from '@/lib/dinero/reemplazo-anulado'
import { prisma }           from '@/lib/prisma'
import { calcularEstadoCliente, calcularSaldoPendiente, deshacerPagoDeInteres, tieneTablaAmortizacion, esAbiertoConDevengo } from '@/lib/calculos'
import { obtenerDiasSinCobro } from '@/lib/dias-sin-cobro'
import { getUtcOffset, getLocalDateStr, getLocalDayRange } from '@/lib/i18n'
import { registrarMovimientoCapital } from '@/lib/capital'
import { sincronizarTabla } from '@/lib/dinero/tabla-sync'
import { refrescarTotalesPrestamo } from '@/lib/prisma-pago-helpers'
import { logActividad } from '@/lib/activity-log'
import { reajustarDevengosTrasCambio } from '@/lib/dinero/devengar'
import { motivoParaNoDeshacerAbono, motivoParaNoDeshacerLiquidacion } from '@/lib/dinero/deshacer-abono'
import { elInteresSubeLaDeuda } from '@/lib/dinero/modos'
import { interesQueAhorraUnAbono } from '@/lib/dinero/abono-capital'
import { esDelDiaAbierto } from '@/lib/dinero/reverso-del-dia'

// ─── PATCH /api/pagos/[id] — Editar fecha del pago (solo owner) ──
export async function PATCH(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }
  if (session.user.rol !== 'owner') {
    return Response.json({ error: 'Solo el administrador puede editar pagos' }, { status: 403 })
  }

  const { id: pagoId } = await params
  const { organizationId } = session.user
  const { fechaPago } = await request.json()

  if (!fechaPago) {
    return Response.json({ error: 'La fecha es requerida' }, { status: 400 })
  }

  const nuevaFecha = new Date(fechaPago)
  if (isNaN(nuevaFecha.getTime())) {
    return Response.json({ error: 'Fecha inválida' }, { status: 400 })
  }

  const pago = await prisma.pago.findFirst({
    where: { id: pagoId, organizationId },
    include: { prestamo: { select: { clienteId: true } } },
  })
  if (!pago) return Response.json({ error: 'Pago no encontrado' }, { status: 404 })

  /* ⚠ NI AL FUTURO NI A UNA CAJA CERRADA (DETALLES-PRESTAMOS #37). Aceptaba
     cualquier fecha: un pago puesto mañana cuenta en una caja que no ha
     abierto, y moverlo a un día ya cerrado —o sacarlo de él— cambia lo que se
     entregó esa noche sin que nadie lo cuadre. Para eso se reabre esa caja. */
  const pais = session.user.country || 'co'
  const desfase = Math.abs(getUtcOffset(pais))
  const diaDe = (d) => new Date(new Date(d).getTime() - desfase * 3600e3).toISOString().slice(0, 10)
  const diaNuevo = diaDe(nuevaFecha)
  if (diaNuevo > getLocalDateStr(pais)) {
    return Response.json({ error: 'Un pago no puede quedar en un día que todavía no llega.' }, { status: 400 })
  }
  const diaViejo = diaDe(pago.fechaPago)
  if (diaNuevo !== diaViejo && pago.cobradorId) {
    for (const dia of [diaViejo, diaNuevo]) {
      const { inicio, fin } = getLocalDayRange(dia, pais)
      const cierre = await prisma.cierreCaja.findFirst({
        where: { organizationId, cobradorId: pago.cobradorId, fecha: { gte: inicio, lte: fin } },
        select: { reabiertoEn: true, cobrador: { select: { nombre: true } } },
      })
      if (cierre && !cierre.reabiertoEn) {
        return Response.json({
          error: `La caja de ${cierre.cobrador?.nombre ?? 'ese cobrador'} del ${dia} ya está cerrada. Reábrela en Caja antes de mover este pago.`,
        }, { status: 409 })
      }
    }
  }

  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { diasSinCobro: true },
  })

  const fechaAnterior = pago.fechaPago

  await prisma.$transaction(async (tx) => {
    await tx.pago.update({
      where: { id: pagoId },
      data: { fechaPago: nuevaFecha },
    })

    // Refrescar ultimoPagoAt (la fecha cambio).
    await refrescarTotalesPrestamo(tx, pago.prestamoId)

    /* En un préstamo abierto, mover un pago a una fecha anterior cambia el
       capital con que empezaron los meses de después, y su interés ya estaba
       asentado. Inversiones Jk carga así los pagos viejos: Frank Martínez quedó
       con septiembre cobrado sobre $1.200.000 en vez de $1.000.000. */
    await reajustarDevengosTrasCambio(tx, pago.prestamoId, (p) => ({
      ...p, pagos: p.pagos.map((x) => (x.id === pagoId ? { ...x, fechaPago: fechaAnterior } : x)),
    }))

    // Y la tabla: cambiar la FECHA de un pago cambia el orden de la cascada
    // —la cuota mas antigua se cubre primero— asi que el reparto sobre las
    // cuotas puede quedar distinto. Tampoco se tocaba aqui.
    await sincronizarTabla(tx, pago.prestamoId)

    // Recalcular estado del cliente: cambiar la fecha de un pago altera los
    // dias de mora del prestamo, y por lo tanto el estado agregado del cliente.
    const clienteId = pago.prestamo.clienteId
    const todosLosPrestamos = await tx.prestamo.findMany({
      where: { clienteId },
      include: { pagos: { select: { montoPagado: true, fechaPago: true, tipo: true } } },
    })
    const clienteCfg = await tx.cliente.findUnique({
      where: { id: clienteId },
      select: { diasSinCobro: true, ruta: { select: { diasSinCobro: true } } },
    })
    const diasExcluidos = obtenerDiasSinCobro(clienteCfg, clienteCfg?.ruta, org)
    const nuevoEstado = calcularEstadoCliente(todosLosPrestamos, diasExcluidos)
    await tx.cliente.update({ where: { id: clienteId }, data: { estado: nuevoEstado } })
  })

  logActividad({
    session,
    accion: 'editar_pago',
    entidadTipo: 'pago',
    entidadId: pagoId,
    detalle: `Fecha de pago cambiada de ${new Date(fechaAnterior).toISOString()} a ${nuevaFecha.toISOString()} (préstamo ${pago.prestamoId})`,
    ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
  })

  return Response.json({ ok: true })
}

// ─── DELETE /api/pagos/[id] — Anular pago (solo owner) ──────────
export async function DELETE(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.organizationId) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }
  const { id: pagoId } = await params
  const { organizationId, rol, id: userId } = session.user

  const pago = await prisma.pago.findFirst({
    where: { id: pagoId, organizationId },
    include: {
      prestamo: {
        include: {
          pagos: { select: { id: true, montoPagado: true, fechaPago: true, tipo: true, createdAt: true } },
          cliente: { select: { rutaId: true } },
          // Para deshacer lo que un pago de interés apuntó en la tabla.
          cuotasAmortizacion: { select: { numeroPeriodo: true, fechaEsperada: true, interesPagado: true } },
          /* Y los devengos con ella: quien trae la tabla de un préstamo tiene que
             traer también sus devengos, o un abierto sale «al día» estando en mora
             (lo vigila `abierto-devengos-en-todos-los-select.test.js`). */
          devengos: { select: { periodo: true, interes: true } },
        },
      },
    },
  })

  if (!pago) return Response.json({ error: 'Pago no encontrado' }, { status: 404 })

  // Cobradores pueden deshacer sus propios pagos dentro de 10 minutos.
  // Usa createdAt (no fechaPago): si el owner edita fechaPago a una fecha
  // reciente, el cobrador NO debe poder anular pagos antiguos.
  if (rol !== 'owner') {
    const esSuPago = pago.cobradorId === userId
    const minutos = (Date.now() - new Date(pago.createdAt).getTime()) / 60000
    if (!esSuPago || minutos > 10) {
      return Response.json({ error: 'Solo puedes deshacer tus pagos recientes (hasta 10 min)' }, { status: 403 })
    }
  }

  /* UN ABONO A CAPITAL EN UN PRÉSTAMO CON TABLA SE DESHACE CON SU FOTO, o no se
     deshace. Ver `lib/dinero/deshacer-abono.js`. */
  const abonoConTabla = pago.tipo === 'capital' && tieneTablaAmortizacion(pago.prestamo)
  if (abonoConTabla) {
    const motivo = motivoParaNoDeshacerAbono(pago, pago.prestamo)
    if (motivo) return Response.json({ error: motivo }, { status: 409 })
  }
  const esLiquidacion = pago.tipo === 'liquidacion'
  if (esLiquidacion) {
    const motivo = motivoParaNoDeshacerLiquidacion(pago)
    if (motivo) return Response.json({ error: motivo }, { status: 409 })
  }

  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { diasSinCobro: true },
  })

  /* ⚠ UN COBRO DE UN DÍA CERRADO NO SE QUITA DE LA CAJA DE HOY (18 nov 2026).
     Es la regla de `lib/dinero/reverso-del-dia.js` —«vale para los dos lados:
     el desembolso que se devuelve y el recaudo que se quita»—, que ya cumplían
     borrar y anular un préstamo. Esta vía se había quedado sin ella.

     Lo destapó Crediya: renovó un préstamo entregando $200.000 y con esos
     $200.000 liquidó otro del mismo cliente («Uni una sola cuenta»). Al
     deshacerlo días después, anular la renovación NO devolvía los $200.000
     (salieron otro día) pero anular la liquidación SÍ los quitaba hoy: la caja
     quedaba $200.000 por debajo sin que se moviera un peso. Cada día responde
     por lo suyo, en las tres vías. */
  const pais = session.user.country || 'co'
  const entroHoy = esDelDiaAbierto(pago.createdAt ?? pago.fechaPago, pais)
  const quitaDelCapital = !['recargo', 'descuento'].includes(pago.tipo)
  const capitalNoQuitado = quitaDelCapital && !entroHoy ? Math.round(Number(pago.montoPagado) || 0) : 0

  try {
    await prisma.$transaction(async (tx) => {
    const prestamo = pago.prestamo

    // 1. Eliminar el pago
    await tx.pago.delete({ where: { id: pagoId } })

    // Anular un pago de un abierto devuelve el capital con que empezaron los
    // meses de después: su interés ya asentado se corrige (ver el PATCH).
    await reajustarDevengosTrasCambio(tx, pago.prestamoId, (p) => ({
      ...p, pagos: [...p.pagos, { id: pago.id, tipo: pago.tipo, montoPagado: pago.montoPagado, fechaPago: pago.fechaPago }],
    }))

    // 1b. Refrescar totalPagado/ultimoPagoAt despues de borrar.
    await refrescarTotalesPrestamo(tx, pago.prestamoId)

    /* 1a'. EL INTERÉS QUE ESTE PAGO ADELANTÓ SE VA CON ÉL (18 nov 2026). Un
       «completo» o un «intereses» en un abierto asienta el período que corre;
       anulado el pago, ese interés se quedaba cobrado antes de tiempo. Se quita
       solo si el período TODAVÍA NO CERRÓ (después lo asienta el cron, como a
       todos) y si este era el último pago: otro posterior podría contar con él. */
    const adelantado = !esLiquidacion ? pago.tablaAntes?.devengoAdelantado : null
    if (adelantado?.periodo) {
      const hoyBogota = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10)
      const otroDespues = await tx.pago.count({ where: { prestamoId: pago.prestamoId, createdAt: { gt: pago.createdAt } } })
      if (adelantado.periodo > hoyBogota && otroDespues === 0) {
        // La cifra de AHORA: `reajustarDevengosTrasCambio`, justo arriba, pudo cambiarla.
        const dev = await tx.devengoInteres.findFirst({ where: { prestamoId: pago.prestamoId, periodo: adelantado.periodo } })
        if (dev) {
          await tx.devengoInteres.delete({ where: { id: dev.id } })
          await tx.prestamo.update({ where: { id: pago.prestamoId }, data: { totalAPagar: { decrement: Number(dev.interes) || 0 } } })
        }
      }
    }

    /* 1b'. LIQUIDACIÓN: la deuda vuelve a la de antes de cerrar, y en un abierto
       se borra el período que asentó al liquidar (si no, la clave única le
       impide al cron asentarlo entero). Ver `motivoParaNoDeshacerLiquidacion`. */
    if (esLiquidacion) {
      if (pago.tablaAntes.devengo) {
        await tx.devengoInteres.deleteMany({ where: { prestamoId: prestamo.id, periodo: pago.tablaAntes.devengo } })
      }
      await tx.prestamo.update({ where: { id: prestamo.id }, data: { totalAPagar: pago.tablaAntes.totalAPagar } })
    }

    // 1b. Si era abono a capital, reversar la reducción de totalAPagar
    // Debe replicar EXACTAMENTE la formula del POST (pagos/route.js) para que
    // el totalAPagar regrese al valor exacto antes del abono.
    // POST usa: ahora = new Date(Date.now() - 5h); inicio = new Date(fechaInicio).
    // Aqui usamos pago.fechaPago con la misma resta de 5h — asi `diasTrans` coincide.
    if (abonoConTabla) {
      // Cuotas y deuda, como estaban antes del abono. `sincronizarTabla` de
      // abajo vuelve a repartir lo pagado sobre ellas.
      for (const f of pago.tablaAntes.filas) {
        await tx.cuotaAmortizacion.update({
          where: { prestamoId_numeroPeriodo: { prestamoId: prestamo.id, numeroPeriodo: f.numeroPeriodo } },
          data: {
            capital: f.capital, interes: f.interes, cuotaTotal: f.cuotaTotal,
            saldoRestante: f.saldoRestante, fechaEsperada: new Date(f.fechaEsperada),
          },
        })
      }
      await tx.prestamo.update({ where: { id: prestamo.id }, data: { totalAPagar: pago.tablaAntes.totalAPagar } })
    } else if (pago.tipo === 'capital') {
      // La MISMA cuenta que el cobro, con la fecha del pago (ver `interesQueAhorraUnAbono`).
      const ahorroInteres = interesQueAhorraUnAbono({
        monto: pago.montoPagado, tasaInteres: prestamo.tasaInteres, diasPlazo: prestamo.diasPlazo,
        fechaInicio: prestamo.fechaInicio, ahora: pago.fechaPago, offsetHoras: getUtcOffset(session.user.country ?? 'co'),
        abierto: esAbiertoConDevengo(prestamo),
      })
      /* ⚠ `increment`, NUNCA `prestamo.totalAPagar + …` (5 nov 2026). `prestamo`
         se leyó ANTES de la transacción, y `reajustarDevengosTrasCambio` (arriba)
         ya movió el total dentro de ella: escribir el valor viejo borraba ese
         ajuste. Inversiones Jk anuló un abono de un abierto y el préstamo quedó
         debiendo $30.000 de menos. Lo mismo para recargo y descuento. */
      if (ahorroInteres) {
        await tx.prestamo.update({
          where: { id: prestamo.id },
          data: { totalAPagar: { increment: ahorroInteres } },
        })
      }
    }

    // 1c. Reversar recargo: reducir totalAPagar
    if (pago.tipo === 'recargo') {
      await tx.prestamo.update({
        where: { id: prestamo.id },
        data: { totalAPagar: { decrement: pago.montoPagado } },
      })
    }

    // 1d. Reversar descuento: incrementar totalAPagar
    if (pago.tipo === 'descuento') {
      await tx.prestamo.update({
        where: { id: prestamo.id },
        data: { totalAPagar: { increment: pago.montoPagado } },
      })
    }

    /* 1d''. «SOLO INTERÉS» SIN TABLA: el cobro subió la deuda lo mismo que entró
       (el interés compra tiempo, ver el POST). Anularlo restaba lo pagado y
       dejaba la subida: el cliente quedaba debiendo ese interés DE MÁS.
       Misma pregunta que el POST, con el préstamo de antes de borrar.
       (DETALLES-PRESTAMOS #6.) */
    if (pago.tipo === 'intereses' && elInteresSubeLaDeuda(prestamo)) {
      await tx.prestamo.update({
        where: { id: prestamo.id },
        data: { totalAPagar: { decrement: pago.montoPagado } },
      })
    }

    /* 1d'. REVERSAR UN PAGO DE INTERÉS: quitarlo de la tabla.
       Registrarlo lo apunta en `interesPagado`; borrarlo no lo quitaba, y
       `sincronizarTabla` de abajo solo reparte `pagado`. La cuota se quedaba
       con el interés dado por pagado y sin la plata detrás: la app dejaba de
       pedirlo. Visto en producción el 21 sep 2026 en un préstamo cancelado. */
    if (pago.tipo === 'intereses' && Array.isArray(prestamo.cuotasAmortizacion)) {
      const filaDe = new Map(prestamo.cuotasAmortizacion.map((f) => [f.numeroPeriodo, f]))
      for (const { numeroPeriodo, quitar } of deshacerPagoDeInteres(prestamo, pago.montoPagado)) {
        await tx.cuotaAmortizacion.update({
          where: { prestamoId_numeroPeriodo: { prestamoId: prestamo.id, numeroPeriodo } },
          data: { interesPagado: Math.max(0, (filaDe.get(numeroPeriodo)?.interesPagado || 0) - quitar) },
        })
      }
    }

    // ── 1e. LA TABLA, AL DIA CON LOS PAGOS QUE QUEDAN ──────────────────────
    //
    // Esto NO estaba, y es el fallo que mas filas malas genera hoy.
    //
    // Registrar un pago si actualizaba la tabla de amortizacion. Borrarlo no.
    // Asi que en un prestamo con tabla —Decreciente, Globo, Sobre saldo— las
    // cuotas quedaban marcadas como si el pago siguiera ahi, y nada las volvia
    // a tocar nunca. La mora, el proximo cobro y el desglose de interes salen
    // de esa tabla: los tres se quedaban mintiendo.
    //
    // Medido: los reversos de pago pasaron de 17 en abril a 258 en julio —ocho
    // al dia— y los prestamos desincronizados que hay son TODOS de julio.
    //
    // Va DESPUES de refrescar totales y de reversar el abono, porque recalcula
    // a partir de lo que hay ahora.
    await sincronizarTabla(tx, prestamo.id)

    // 2. Si el préstamo estaba completado, reactivarlo
    const pagosRestantes = prestamo.pagos.filter((p) => p.id !== pagoId && !['recargo', 'descuento'].includes(p.tipo))
    const prestamoActual = await tx.prestamo.findUnique({ where: { id: prestamo.id } })
    const saldoSinPago = (prestamoActual?.totalAPagar ?? prestamo.totalAPagar) - pagosRestantes.reduce((a, p) => a + p.montoPagado, 0)

    if (prestamo.estado === 'completado' && saldoSinPago > 0) {
      await tx.prestamo.update({ where: { id: prestamo.id }, data: { estado: 'activo' } })
    }

    // 3. Recalcular estado del cliente
    const todosLosPrestamos = await tx.prestamo.findMany({
      where: { clienteId: prestamo.clienteId },
      include: { pagos: { select: { montoPagado: true, fechaPago: true, tipo: true } } },
    })
    const clienteCfg = await tx.cliente.findUnique({
      where: { id: prestamo.clienteId },
      select: { diasSinCobro: true, ruta: { select: { diasSinCobro: true } } },
    })
    const diasExcluidos = obtenerDiasSinCobro(clienteCfg, clienteCfg?.ruta, org)
    const nuevoEstado = calcularEstadoCliente(todosLosPrestamos, diasExcluidos)
    await tx.cliente.update({ where: { id: prestamo.clienteId }, data: { estado: nuevoEstado } })

    // 4. Reversar movimiento de capital
    // Pagos reales (completo, parcial, capital): se registro recaudo (ingreso) → reverso con egreso
    // Descuento: se registro ajuste egreso → reverso con ingreso
    // Recargo: no toca capital
    // rutaId del cliente: el reverso debe descontar de la MISMA sub-bolsa de
    // ruta donde el pago original sumo capital. Sin esto, el saldoCapital de la
    // ruta no baja y la caja del cobrador (modo capital=efectivo) deja el monto
    // anulado como "fantasma".
    const rutaIdReverso = prestamo.cliente?.rutaId || null
    if (quitaDelCapital && entroHoy) {
      await registrarMovimientoCapital(tx, {
        organizationId,
        tipo: 'ajuste',
        monto: pago.montoPagado,
        direccion: 'egreso',
        descripcion: `Reverso pago anulado - préstamo`,
        referenciaId: prestamo.id,
        referenciaTipo: 'pago',
        rutaId: rutaIdReverso,
        /* ⚠ POR LA MISMA CUENTA POR LA QUE ENTRÓ.
           Iba sin cuenta, y sin cuenta el libro lo trata como efectivo: anular
           un cobro por Nequi le bajaba el efectivo al cobrador y le dejaba un
           faltante de caja que no existía. También descuadraba la vista de
           «Cuentas», que reparte por aquí. */
        metodoPago: pago.metodoPago || null,
        metodoPagoId: pago.metodoPagoId || null,
        creadoPorId: session.user.id,
      })
    } else if (pago.tipo === 'descuento') {
      await registrarMovimientoCapital(tx, {
        organizationId,
        tipo: 'ajuste',
        monto: pago.montoPagado,
        direccion: 'ingreso',
        descripcion: `Reverso descuento anulado - préstamo`,
        referenciaId: prestamo.id,
        referenciaTipo: 'pago',
        rutaId: rutaIdReverso,
        creadoPorId: session.user.id,
        /* A la par con el descuento: si aquél no mueve la caja, deshacerlo
           tampoco puede meter una plata que nunca salió. */
        noMueveCapital: true,
      })
    }

    // 5. La liquidación apuntó «Interés perdonado»: anularla lo deshace, igual
    //    sin mover la caja (ese interés nunca estuvo en ella).
    if (esLiquidacion && Number(pago.tablaAntes.interesPerdonado) > 0) {
      await registrarMovimientoCapital(tx, {
        organizationId,
        tipo: 'ajuste',
        monto: Number(pago.tablaAntes.interesPerdonado),
        direccion: 'ingreso',
        descripcion: 'Reverso interés perdonado (cierre anulado) - préstamo',
        referenciaId: prestamo.id,
        referenciaTipo: 'pago',
        rutaId: rutaIdReverso,
        creadoPorId: session.user.id,
        noMueveCapital: true,
      })
    }
    }, {
      /* El mismo límite que el cobro (ver prestamos/[id]/pagos). En producción
         no se define y se queda en los 5 s de Prisma; en el espejo, con la base
         al otro lado de un túnel SSH, 5 s no llegan y el borrado daba 500. */
      timeout: Number(process.env.PRISMA_TX_TIMEOUT_MS) || 5000,
    })
  } catch (err) {
    // La transaccion hace rollback automatico, pero el cliente recibia un 500
    // generico sin saber que update fallo. Loggeamos detalle + dejamos rastro
    // en ActividadLog para que soporte pueda investigar al recibir queja.
    console.error('[DELETE /api/pagos/[id]]', {
      pagoId,
      tipoOriginal: pago.tipo,
      organizationId,
      userId,
      error: err.message,
      stack: err.stack?.split('\n').slice(0, 5).join('\n'),
    })
    logActividad({
      session,
      accion: 'anular_pago_fallo',
      entidadTipo: 'pago',
      entidadId: pagoId,
      detalle: `Fallo al anular pago (${pago.tipo}): ${err.message}`,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    })
    return Response.json({
      error: 'No se pudo anular el pago. El equipo de soporte fue notificado.',
    }, { status: 500 })
  }

  logActividad({
    session,
    accion: 'anular_pago',
    entidadTipo: 'pago',
    entidadId: pagoId,
    detalle: `Anuló pago de ${pago.montoPagado} (${pago.tipo}) del préstamo ${pago.prestamoId}`
      /* SIN CIFRA con «$»: el Historial saca el importe de la columna del texto
         (`montoDeDetalle`, que toma la ÚNICA cifra con «$») y esta nota lo ponía
         a la derecha como si fuera plata que se movió. El monto ya va al principio.
         Y la lee `leerAnulacion` (lib/adaptadores/actividad.js): cambiar esta
         frase sin cambiar aquella la deja en crudo, con el id del préstamo. */
      + (capitalNoQuitado > 0
        /* La fecha del cobro va al final: si lo vuelven a registrar, el nuevo
           regresa a ese día y no entra dos veces (lib/dinero/reemplazo-anulado.js). */
        ? '. NO se quitó del capital: el cobro entró otro día y esa caja ya se cuadró' + marcaDeFecha(pago.fechaPago)
        : ''),
    ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
  })

  return Response.json({ ok: true, capitalNoQuitado: capitalNoQuitado || null })
}
