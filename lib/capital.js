// lib/capital.js — Helpers para registrar movimientos de capital
import { esReversoDeGasto } from '@/lib/dinero/conciliacion'
import { ultimasPuestasEnCero } from '@/lib/rutas/capital-propio'

async function getOrCreateCapital(tx, organizationId) {
  let capital = await tx.capital.findUnique({ where: { organizationId } })
  if (!capital) {
    capital = await tx.capital.create({
      data: { organizationId, saldo: 0 },
    })
  }
  return capital
}

/* ══ LA FILA DEL CAPITAL SE CREA ANTES, FUERA DE LA TRANSACCIÓN ═════════════
 *
 * Un negocio nuevo no tiene fila en `Capital` hasta su primer movimiento (203
 * de 811 en producción el 18 oct 2026). La transacción de un préstamo empieza
 * con `SELECT … FOR UPDATE` sobre esa fila; si no existe, MariaDB bloquea el
 * HUECO, y dos préstamos a la vez que luego intentan crearla se traban:
 * `P2034 · write conflict or deadlock`. Es lo que vio el agente al «Pasar todo
 * el cuaderno»: de 5 clientes, 2 sin préstamo (DETALLES-CARTERA #1), y pasó
 * 3 veces en producción.
 *
 * Creada aquí, sin transacción, dos a la vez no se traban: una la crea y la
 * otra recibe «ya existe» (P2002) y sigue. Llamarla ANTES de abrir la
 * transacción en cada entrada que pueda ser el primer movimiento de plata. */
export async function asegurarCapital(db, organizationId) {
  if (!organizationId) return
  const hay = await db.capital.findUnique({ where: { organizationId }, select: { id: true } })
  if (hay) return
  try {
    await db.capital.create({ data: { organizationId, saldo: 0 } })
  } catch (e) {
    if (e?.code !== 'P2002') throw e
  }
}

async function getOrCreateCapitalLocked(tx, organizationId) {
  // Bloqueo pesimista de fila: evita que dos transacciones concurrentes lean el mismo
  // saldo y escriban saldos derivados distintos (race condition de capital).
  const rows = await tx.$queryRaw`
    SELECT id, saldo FROM Capital WHERE organizationId = ${organizationId} FOR UPDATE
  `
  if (Array.isArray(rows) && rows.length > 0) {
    return { id: rows[0].id, saldo: Number(rows[0].saldo) }
  }
  const creado = await tx.capital.create({ data: { organizationId, saldo: 0 } })
  return { id: creado.id, saldo: Number(creado.saldo) }
}

/** Los tipos con que una ruta nace con capital «del existente»: marcados de
 *  arranque porque no mueven el total del negocio, pero a la ruta le ENTRAN. */
const ENTRA_A_LA_RUTA_AL_NACER = new Set(['inyeccion', 'capital_inicial'])

function esIngresoMovimiento(mov) {
  if (mov.tipo === 'ajuste') {
    return mov.saldoNuevo >= mov.saldoAnterior
  }
  if (['capital_inicial', 'inyeccion', 'recaudo'].includes(mov.tipo)) return true
  if (['retiro', 'desembolso', 'gasto'].includes(mov.tipo)) return false
  return mov.saldoNuevo >= mov.saldoAnterior
}

export async function recalcularSaldosCapital(tx, { organizationId }) {
  const capital = await getOrCreateCapital(tx, organizationId)

  const movimientos = await tx.movimientoCapital.findMany({
    where: { organizationId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      tipo: true,
      monto: true,
      saldoAnterior: true,
      saldoNuevo: true,
      rutaId: true,
      ajusteArranqueRuta: true,
      /* Sin pedirla llega `undefined`, la guarda de abajo no acierta nunca y el
         recálculo vuelve a inventar capital, en silencio. */
      noMueveCapital: true,
    },
  })

  let saldo = 0
  // Acumulador de saldo por ruta (sub-bolsa denormalizada).
  const saldoPorRuta = new Map()

  for (const mov of movimientos) {
    /* ⚠ EL QUE SE APUNTA PERO NO MUEVE EL SALDO NO SE RECALCULA.
     *
     * Un descuento o un interés perdonado bajan la CARTERA, no la caja:
     * perdonar deuda no saca un billete de ningún sitio. Se asientan con las
     * dos fotos iguales, y aquí `esIngresoMovimiento` los leía como INGRESO
     * —porque `saldoNuevo >= saldoAnterior`— y les sumaba el monto al capital.
     *
     * La columna cubre los nuevos; LA FOTO cubre a los que se escribieron antes
     * de que la columna existiera, que es la mayoría. Las dos, a propósito.
     * `ajusteArranqueRuta` queda fuera: ése sí mueve la bolsa de la ruta. */
    const quieto = mov.noMueveCapital
      || (!mov.ajusteArranqueRuta
          && typeof mov.saldoAnterior === 'number' && typeof mov.saldoNuevo === 'number'
          && Math.round(mov.saldoAnterior) === Math.round(mov.saldoNuevo)
          && Math.round(mov.monto) !== 0)
    if (quieto) {
      // Se le refresca la foto al saldo que va corriendo, pero no lo mueve.
      if (Math.round(mov.saldoAnterior) !== Math.round(saldo) || Math.round(mov.saldoNuevo) !== Math.round(saldo)) {
        await tx.movimientoCapital.update({
          where: { id: mov.id }, data: { saldoAnterior: saldo, saldoNuevo: saldo },
        })
      }
      continue
    }

    const esIngreso = esIngresoMovimiento(mov)

    // Saldo global: los ajustes de "arranque de ruta" NO afectan el global
    // (solo corrigen la sub-bolsa de la ruta para reflejar prestamos ya hechos).
    if (!mov.ajusteArranqueRuta) {
      const saldoAnterior = saldo
      const saldoNuevo = esIngreso ? saldoAnterior + mov.monto : saldoAnterior - mov.monto
      if (mov.saldoAnterior !== saldoAnterior || mov.saldoNuevo !== saldoNuevo) {
        await tx.movimientoCapital.update({
          where: { id: mov.id },
          data: { saldoAnterior, saldoNuevo },
        })
      }
      saldo = saldoNuevo
    }

    /* ⚠ AL ARRANQUE DE RUTA TAMBIÉN HAY QUE REFRESCARLE LA FOTO.
     *
     * No mueve el saldo global —por eso queda fuera del bloque de arriba— pero
     * SÍ guarda su par de fotos, y si no se le refrescan se quedan congeladas
     * en el saldo que había el día que se escribieron. La cadena deja de ser
     * contigua, y `resumirLibro` lee `apertura` del primer asiento y `cierre`
     * del último: los dos mienten, y la banda descuadra un día entero por una
     * fila que no movió nada.
     *
     * Medido el 27 ago 2026: 33 reservas rancias dejaban 9 org-días con el
     * aviso rojo en 4 negocios, $14.543.500. Uno de ellos tenía la cadena rota
     * por $1.688.000 y su última foto decía $430.900 donde el capital real era
     * $2.118.900. */
    if (mov.ajusteArranqueRuta
        && (Math.round(mov.saldoAnterior ?? 0) !== Math.round(saldo)
            || Math.round(mov.saldoNuevo ?? 0) !== Math.round(saldo))) {
      await tx.movimientoCapital.update({
        where: { id: mov.id },
        data: { saldoAnterior: saldo, saldoNuevo: saldo },
      })
    }

    // Saldo por ruta: TODOS los movimientos con rutaId cuentan. El ajuste de
    // arranque es egreso de la sub-bolsa (descuenta prestamos ya hechos); su
    // direccion NO se puede inferir de los saldos globales porque esos quedan
    // iguales (no toca el global), por eso se fuerza aqui.
    //
    // ⚠ SALVO EL CAPITAL CON QUE NACE LA RUTA «del capital existente»
    // (DETALLES-RUTAS #3). Se guarda como inyección marcada de arranque: no
    // mueve el total del negocio, pero a la ruta le ENTRA. Forzado a egreso, el
    // primer recálculo la volteaba de +X a −X. Al registrarse ya se contaba como
    // entrada (`registrarMovimientoCapital`); el recálculo dice ahora lo mismo.
    if (mov.rutaId) {
      const prev = saldoPorRuta.get(mov.rutaId) || 0
      const ingresoRuta = mov.ajusteArranqueRuta ? ENTRA_A_LA_RUTA_AL_NACER.has(mov.tipo) : esIngreso
      saldoPorRuta.set(mov.rutaId, ingresoRuta ? prev + mov.monto : prev - mov.monto)
    }
  }

  const capitalActualizado = await tx.capital.update({
    where: { id: capital.id },
    data: { saldo },
  })

  // Persistir saldoCapital de cada ruta (las que tienen movimientos quedan con
  // su acumulado; las que no, en 0).
  const rutas = await tx.ruta.findMany({
    where: { organizationId },
    select: { id: true, saldoCapital: true },
  })
  for (const r of rutas) {
    const nuevoSaldo = Math.round((saldoPorRuta.get(r.id) || 0))
    if (Math.round(r.saldoCapital || 0) !== nuevoSaldo) {
      await tx.ruta.update({ where: { id: r.id }, data: { saldoCapital: nuevoSaldo } })
    }
  }

  return capitalActualizado
}

/**
 * Registra un movimiento de capital dentro de una transacción Prisma.
 * Si la organización no tiene Capital configurado, no hace nada (silencioso).
 *
 * @param {object} tx - Prisma transaction client
 * @param {object} params
 * @param {string} params.organizationId
 * @param {string} params.tipo - 'desembolso' | 'recaudo' | 'gasto'
 * @param {number} params.monto - Siempre positivo
 * @param {string} params.descripcion
 * @param {string} [params.referenciaId]
 * @param {string} [params.referenciaTipo] - 'prestamo' | 'pago' | 'gasto'
 * @param {string} [params.creadoPorId]
 */
/* ══ LO QUE EL LIBRO DEBE POR UN GASTO Y AÚN NO HA DEVUELTO ══════════════════
 *
 * ⚠ SE LE PREGUNTA AL LIBRO, NO AL ESTADO DEL GASTO.
 *
 * Antes, borrar o rechazar un gasto revertía el capital solo `if (gasto.estado
 * === 'aprobado')`. Si por cualquier vía el estado y el libro se separaban, el
 * movimiento se quedaba dentro para siempre: la caja de ese día decía que salió
 * una plata que ya no tiene ningún gasto detrás, y el prestamista veía «la
 * cuenta no cierra» sin nada que pudiera hacer.
 *
 * Medido en producción el 16 ago 2026: 3 casos así en 3 negocios, $2.020.000
 * —el mayor de $1.688.000, de julio—. Reportado por Oswaldo Castilla, que se
 * pasó la mañana registrando, ajustando, borrando y volviendo a registrar el
 * mismo gasto contra un descuadre que no era suyo.
 *
 * ⚠ Mi primera medición dijo 15 casos y $3.018.016: contaba como roto todo
 *   movimiento sin su gasto SIN mirar si ya tenía reverso. Doce lo tenían.
 *
 * El estado es una opinión; el libro es el hecho. */
export async function gastoAsentadoSinRevertir(tx, organizationId, gastoId) {
  const movs = await tx.movimientoCapital.findMany({
    where: { organizationId, referenciaId: gastoId, referenciaTipo: 'gasto' },
    select: { tipo: true, monto: true, descripcion: true, referenciaTipo: true },
  })
  const salio = movs
    .filter((m) => m.tipo === 'gasto')
    .reduce((a, m) => a + (m.monto || 0), 0)
  // El MISMO predicado que usa la conciliación: si se escribiera dos veces, un
  // día cambiaría uno y el libro y la caja dirían cosas distintas.
  const devuelto = movs
    .filter(esReversoDeGasto)
    .reduce((a, m) => a + (m.monto || 0), 0)
  // Nunca negativo: devolver de más sería inventar plata por el otro lado.
  return Math.max(0, Math.round(salio - devuelto))
}

export async function registrarMovimientoCapital(tx, {
  organizationId,
  tipo,
  monto,
  descripcion,
  referenciaId,
  referenciaTipo,
  creadoPorId,
  rutaId,    // opcional: ruta a la que pertenece el movimiento (sub-bolsa)
  ajusteArranqueRuta = false, // si true: solo afecta la sub-bolsa de la ruta, NO el saldo global
  /* ══ SE APUNTA, PERO NO MUEVE NI LA CAJA NI LA RUTA ═══════════════════════
   *
   * Hay cosas que hay que dejar escritas y que NO son plata que se movió. El
   * interés perdonado al liquidar un préstamo por anticipado es el caso: el
   * cliente devolvió el capital entero y el prestamista renunció a cobrar un
   * interés que NUNCA ESTUVO en la caja. Restarlo del saldo inventa una
   * pérdida.
   *
   * Lo cazó Crediya el 26 ago 2026 restando a mano. Su préstamo a Jose
   * Bermejo: prestó $900.000, le devolvieron $900.000, y el libro dejaba el
   * préstamo en −$306.973. Medido en el espejo: 43 asientos así en 8 negocios,
   * $25.427.487 de capital restado que nunca salió, desde el 5 de junio.
   *
   * ⚠ EL FALLO YA ESTABA ESCRITO EN EL REPO. `afectaCaja` lo dice con todas
   *   las letras —«bajan la CARTERA, no la bolsa; pero como
   *   `disponibleHoy = Capital.saldo`, la resta es permanente y acumulativa»—
   *   y se parcheó la conciliación sin tocar la raíz, que es esto.
   *
   * El asiento se escribe igual, con `saldoAnterior === saldoNuevo`, que es la
   * marca que `afectaCaja` ya reconoce para «no movió efectivo». Así el dueño
   * puede ver cuánto perdonó sin que le mienta el saldo. */
  noMueveCapital = false,
  direccion, // 'ingreso' | 'egreso' — opcional, para forzar dirección (ej. reversos con tipo 'ajuste')
  metodoPago = null,   // 'efectivo' | 'transferencia' — cuenta por la que se movio el dinero
  metodoPagoId = null, // FK MetodoPago cuando es transferencia a una cuenta especifica
  /* ⚠ CUÁNDO PASÓ, que no siempre es ahora.
     Un gasto se puede registrar con fecha de ayer —«se me olvidó cerrar
     anoche»—: el gasto guardaba esa fecha y su movimiento nacía con la de hoy.
     La conciliación compara día contra día, así que los dos días quedaban
     descuadrados a la vez y no había forma de arreglarlo desde la app.
     Sin `fecha` se comporta como siempre: la pone la base. */
  fecha = null,
}) {
  const capital = await getOrCreateCapitalLocked(tx, organizationId)

  const esIngreso = direccion
    ? direccion === 'ingreso'
    : ['capital_inicial', 'inyeccion', 'recaudo'].includes(tipo)
  const saldoAnterior = capital.saldo
  // Ni el ajuste de arranque de ruta ni lo que solo se apunta mueven el saldo.
  const saldoNuevo = (ajusteArranqueRuta || noMueveCapital)
    ? saldoAnterior
    : (esIngreso ? saldoAnterior + monto : saldoAnterior - monto)

  // En modo estricto, rechazar egresos que dejen el capital negativo.
  // Reversos por tipo 'ajuste' y ajustes de arranque de ruta siempre se permiten.
  if (!esIngreso && saldoNuevo < 0 && tipo !== 'ajuste' && !ajusteArranqueRuta) {
    const org = await tx.organization.findUnique({
      where: { id: organizationId },
      select: { capitalEstricto: true },
    })
    if (org?.capitalEstricto) {
      throw new Error('CAPITAL_INSUFICIENTE')
    }
  }

  await tx.movimientoCapital.create({
    data: {
      capitalId: capital.id,
      organizationId,
      tipo,
      monto,
      saldoAnterior,
      saldoNuevo,
      descripcion,
      referenciaId,
      referenciaTipo,
      rutaId: rutaId || null,
      ajusteArranqueRuta,
      /* ⚠ SE GUARDA, NO SOLO SE OBEDECE AQUÍ. Era un parámetro y no una
         columna, así que `recalcularSaldosCapital` —que corre al borrar o
         editar un movimiento, o al meter uno con fecha atrasada— no podía
         saberlo: leía la dirección con `saldoNuevo >= saldoAnterior`, veía los
         dos saldos iguales, lo tomaba por INGRESO y le SUMABA el monto al
         capital. Plata inventada, y de las que no revientan nada. */
      noMueveCapital,
      metodoPago: metodoPago || null,
      metodoPagoId: metodoPagoId || null,
      ...(fecha ? { createdAt: fecha } : {}),
      creadoPorId,
    },
  })

  await tx.capital.update({
    where: { id: capital.id },
    data: { saldo: saldoNuevo },
  })

  /* ⚠ Y TAMPOCO LA BOLSA DE LA RUTA. Si bajara el `saldoCapital` de la ruta,
     la caja del cobrador volvería a decir que le falta una plata que nadie se
     llevó — el mismo fallo, un piso más abajo. */
  if (rutaId && !noMueveCapital) {
    await tx.ruta.update({
      where: { id: rutaId },
      data: { saldoCapital: { [esIngreso ? 'increment' : 'decrement']: monto } },
    }).catch(() => {}) // si la ruta no existe, no romper el flujo principal
  }
}

/**
 * Registra un movimiento MANUAL de capital.
 *
 * Tipos permitidos: capital_inicial, inyeccion, retiro, ajuste.
 * Para ajuste, se requiere dirección explícita (ingreso/egreso).
 */
export async function registrarMovimientoManualCapital(tx, {
  organizationId,
  tipo,
  monto,
  descripcion,
  creadoPorId,
  referenciaId,
  referenciaTipo,
  rutaId,    // opcional: inyeccion/retiro dirigido a una ruta
  direccion,
  createdAt,
  permitirNegativo = false,
  metodoPago = null,   // cuenta por la que entra/sale el dinero
  metodoPagoId = null,
}) {
  const tiposPermitidos = ['capital_inicial', 'inyeccion', 'retiro', 'ajuste']
  if (!tiposPermitidos.includes(tipo)) {
    throw new Error('Tipo de movimiento manual no válido')
  }
  if (!Number.isFinite(monto) || monto <= 0) {
    throw new Error('El monto debe ser mayor a 0')
  }

  const capital = await getOrCreateCapitalLocked(tx, organizationId)

  const dirAjuste = direccion === 'egreso' ? 'egreso' : 'ingreso'
  const esIngreso = tipo === 'ajuste'
    ? dirAjuste === 'ingreso'
    : ['capital_inicial', 'inyeccion'].includes(tipo)

  const saldoAnterior = capital.saldo
  const saldoNuevo = esIngreso ? saldoAnterior + monto : saldoAnterior - monto

  /* ⚠ SOLO FRENA LO QUE EMPEORA LA CAJA.
   *
   * Antes bloqueaba cualquier movimiento que dejara el saldo bajo cero, y eso
   * incluye las ENTRADAS: con la caja ya en negativo, meter plata devolvía
   * «Saldo insuficiente para registrar este movimiento». O sea que la única
   * operación capaz de arreglarlo era justo la que no se dejaba hacer.
   *
   * Medido en producción el 17 ago 2026: **112 de 344 negocios (33%) tienen la
   * caja en negativo, y 111 de ellos con préstamos activos ahora mismo**. Un
   * saldo negativo casi nunca es un fallo —lo normal es que no registraran el
   * capital inicial, ver `capital_negativo_no_es_bug`— así que no es un caso
   * raro: es un tercio de la cartera sin poder inyectar ni corregir.
   *
   * Lo encontré reproduciendo en el espejo el caso del cliente que se fue.
   *
   * Un EGRESO que deja la caja en rojo sigue frenado, que es lo que la guarda
   * venía a proteger: no se puede sacar lo que no hay. */
  if (!permitirNegativo && !esIngreso && saldoNuevo < 0) {
    throw new Error('No hay saldo suficiente en caja para sacar esa cantidad')
  }

  const movimiento = await tx.movimientoCapital.create({
    data: {
      capitalId: capital.id,
      organizationId,
      tipo,
      monto,
      saldoAnterior,
      saldoNuevo,
      descripcion: descripcion?.trim() || null,
      referenciaId,
      referenciaTipo,
      rutaId: rutaId || null,
      metodoPago: metodoPago || null,
      metodoPagoId: metodoPagoId || null,
      creadoPorId,
      ...(createdAt ? { createdAt } : {}),
    },
  })

  let capitalActualizado = await tx.capital.update({
    where: { id: capital.id },
    data: { saldo: saldoNuevo },
  })

  // Sub-bolsa por ruta
  if (rutaId) {
    await tx.ruta.update({
      where: { id: rutaId },
      data: { saldoCapital: { [esIngreso ? 'increment' : 'decrement']: monto } },
    }).catch(() => {})
  }

  if (createdAt) {
    capitalActualizado = await recalcularSaldosCapital(tx, { organizationId })
  }

  return {
    movimiento,
    capital: capitalActualizado,
    direccion: esIngreso ? 'ingreso' : 'egreso',
  }
}

/**
 * Devuelve el desglose de capital por ruta de una organizacion.
 * - saldoCapital: sub-bolsa denormalizada de la ruta (Ruta.saldoCapital)
 * - inyectado/prestado/recaudado/retirado/gastos: agregados de MovimientoCapital
 *   con ese rutaId (opcionalmente en un rango de fechas).
 *
 * @param {object} prismaClient - prisma o tx
 * @param {string} organizationId
 * @param {object} [opts] - { desde, hasta } (Date) opcional
 */
/* ══ PASAR PLATA DE UNA CUENTA A OTRA ══════════════════════════════════════
 *
 * Préstamos Quintero Esteves, 21 oct 2026: «va a prestar un millón … tengo 400
 * en Nequi y 600 en Bancolombia … solamente me da la opción de escoger uno» y
 * Bancolombia quedaba en −$400.000 con Nequi guardando una plata que ya no
 * había. Antes de prestar pasa los $400.000 de Nequi a Bancolombia, y las dos
 * cuentas quedan como en el banco.
 *
 * Dos asientos `traslado`, uno que sale y otro que entra, con la misma
 * `referenciaId`. NO MUEVEN NADA MÁS: el capital del negocio es el mismo
 * (`noMueveCapital`, saldoAnterior === saldoNuevo, así `recalcularSaldosCapital`
 * y `loQueSeMovio` no los cuentan), ni la bolsa de ninguna ruta (sin `rutaId`).
 * Solo `getSaldosPorCuenta` los lee. Se escriben a mano y no con
 * `registrarMovimientoCapital` porque el modo estricto rechazaría el traslado
 * de un negocio con el capital ya en negativo, y aquí no sale plata de él. */
export const TRASLADO_SALE = 'traslado_sale'
export const TRASLADO_ENTRA = 'traslado_entra'

/** 'efectivo' o el id de un MetodoPago → las dos columnas de la cuenta. */
export function columnasDeCuenta(cuenta) {
  // El capital sin repartir no tiene cuenta: sale o entra sin columnas, y
  // `getSaldosPorCuenta` lo vuelve a juntar con el resto de lo sin cuenta.
  if (cuenta === 'sin_repartir') return { metodoPago: null, metodoPagoId: null }
  return cuenta === 'efectivo'
    ? { metodoPago: 'efectivo', metodoPagoId: null }
    : { metodoPago: 'transferencia', metodoPagoId: cuenta }
}

export async function pasarEntreCuentas(tx, { organizationId, desde, hacia, monto, descripcion, creadoPorId }) {
  const capital = await getOrCreateCapitalLocked(tx, organizationId)
  const referenciaId = crypto.randomUUID()
  const createdAt = new Date()
  const comun = {
    capitalId: capital.id, organizationId, tipo: 'traslado', monto,
    saldoAnterior: capital.saldo, saldoNuevo: capital.saldo, noMueveCapital: true,
    descripcion, referenciaId, creadoPorId, createdAt,
  }
  await tx.movimientoCapital.create({ data: { ...comun, referenciaTipo: TRASLADO_SALE, ...columnasDeCuenta(desde) } })
  await tx.movimientoCapital.create({ data: { ...comun, referenciaTipo: TRASLADO_ENTRA, ...columnasDeCuenta(hacia) } })
  return { referenciaId }
}

export async function getSaldosPorRuta(prismaClient, organizationId, opts = {}) {
  const { desde, hasta } = opts

  // Respetar el orden manual del dueño (`Ruta.orden`), igual que en Rutas.
  // Antes ordenaba por `nombre: 'asc'`, así que un doble espacio en el nombre
  // («RUTA.  #. 9» vs «RUTA. #. 2») subía la ruta 9 debajo de la 1.
  const rutas = await prismaClient.ruta.findMany({
    where: { organizationId },
    select: { id: true, nombre: true, activo: true, orden: true, saldoCapital: true, capitalHabilitado: true, cobrador: { select: { id: true, nombre: true } } },
    orderBy: [{ orden: 'asc' }, { nombre: 'asc' }],
  })

  const whereMov = {
    organizationId,
    rutaId: { not: null },
    ...((desde || hasta) && { createdAt: { ...(desde && { gte: desde }), ...(hasta && { lt: hasta }) } }),
  }

  // Agrupar por ruta + tipo + flag de arranque (para separar el ajuste de
  // arranque de los ajustes manuales normales).
  const movs = await prismaClient.movimientoCapital.groupBy({
    by: ['rutaId', 'tipo', 'ajusteArranqueRuta'],
    where: whereMov,
    _sum: { monto: true },
  })

  // Indexar agregados por ruta
  const porRuta = new Map()
  for (const r of rutas) {
    porRuta.set(r.id, {
      rutaId: r.id,
      nombre: r.nombre,
      activo: r.activo,
      cobrador: r.cobrador?.nombre || null,
      capitalHabilitado: !!r.capitalHabilitado,
      saldoCapital: Math.round(r.saldoCapital || 0),
      inyectado: 0, prestado: 0, recaudado: 0, retirado: 0, gastos: 0,
      arranqueAbsorbido: 0, // prestamos previos descontados al activar capital por ruta
    })
  }
  /* Las rutas que empezaron su capital propio desde cero (lib/rutas/capital-propio.js):
     sus reservas y descuentos de ANTES se hicieron sobre la cuenta interna, que
     se puso en cero, y no son un descuento de esta bolsa. Se cuentan aparte,
     solo desde esa marca. */
  const puestasEnCero = await ultimasPuestasEnCero(prismaClient, organizationId)
  for (const [rutaId, desdeCero] of puestasEnCero) {
    const acc = porRuta.get(rutaId)
    if (!acc) continue
    const gt = desde && desde > desdeCero ? desde : desdeCero
    const r = await prismaClient.movimientoCapital.aggregate({
      where: {
        organizationId, rutaId, ajusteArranqueRuta: true, tipo: { notIn: [...ENTRA_A_LA_RUTA_AL_NACER] },
        createdAt: { gt, ...(hasta && { lt: hasta }) },
      },
      _sum: { monto: true },
    })
    acc.arranqueAbsorbido = Math.round(r._sum?.monto || 0)
  }

  /* ⚠ Y EL DESGLOSE TAMBIÉN DESDE CERO (DETALLES-CAJA-Y-CAPITAL #43). El saldo
     de una ruta que empezó su capital propio cuenta desde esa marca, pero
     «Agregado / Prestado / Cobrado» se sumaban desde siempre: Zona Norte, con
     el capital activado hoy, decía «Cobrado: $341.000» de cobros de antes. Para
     esas rutas los cinco números salen de los asientos desde la marca (con
     `gte`: la entrada de plata nace en la misma transacción que la marca). */
  const desglosados = []
  for (const [rutaId, desdeCero] of puestasEnCero) {
    if (!porRuta.has(rutaId)) continue
    const gte = desde && desde > desdeCero ? desde : desdeCero
    const suyos = await prismaClient.movimientoCapital.groupBy({
      by: ['rutaId', 'tipo', 'ajusteArranqueRuta'],
      where: { organizationId, rutaId, createdAt: { gte, ...(hasta && { lt: hasta }) } },
      _sum: { monto: true },
    })
    desglosados.push(...suyos)
  }
  const desdeSiempre = movs.filter((m) => !puestasEnCero.has(m.rutaId))

  for (const m of [...desdeSiempre, ...desglosados]) {
    const acc = porRuta.get(m.rutaId)
    if (!acc) continue
    const v = Math.round(m._sum?.monto || 0)
    // El capital con que nació la ruta es «Agregado», no un descuento (#3).
    if (m.ajusteArranqueRuta && !ENTRA_A_LA_RUTA_AL_NACER.has(m.tipo)) {
      if (!puestasEnCero.has(m.rutaId)) acc.arranqueAbsorbido += v
      continue
    }
    if (m.tipo === 'inyeccion' || m.tipo === 'capital_inicial') acc.inyectado += v
    else if (m.tipo === 'desembolso') acc.prestado += v
    else if (m.tipo === 'recaudo') acc.recaudado += v
    else if (m.tipo === 'retiro') acc.retirado += v
    else if (m.tipo === 'gasto') acc.gastos += v
  }

  return Array.from(porRuta.values())
}

/**
 * Desglose de dinero POR CUENTA (efectivo, Nequi, Daviplata...).
 * Agrega MovimientoCapital por la cuenta con la que se movio el dinero.
 * No necesita saldo inicial: muestra ENTRO / SALIO / NETO del periodo.
 *
 * Cuenta (bucket):
 *   - 'efectivo'              -> metodoPago = 'efectivo'
 *   - <metodoPagoId>          -> metodoPago = 'transferencia' con cuenta especifica
 *   - 'transferencia'         -> transferencia sin cuenta especifica
 *   - 'sin_registrar'         -> movimientos historicos/sin cuenta (metodoPago null)
 *
 * Entradas: recaudo, inyeccion, capital_inicial.
 * Salidas:  desembolso, gasto, retiro.
 * Y los 'ajuste', cada uno con su signo (ver abajo).
 *
 * ⚠ LOS AJUSTES SÍ SON PLATA (DETALLES-CAJA #31, 19 oct 2026). Se dejaban fuera
 * «por no ser flujo de caja», y casi todos lo son: el reverso de un cobro
 * anulado devuelve los billetes, un préstamo borrado devuelve lo prestado, el
 * faltante de un cuadre es efectivo que no llegó. En el negocio de la grabación
 * «Tienes en total» decía $302.000 más que el saldo: tres cobros anulados en
 * efectivo y un faltante. Medido en producción: con los ajustes, Σ de todo
 * cuadra con el saldo del capital en 590 de 592 negocios; sin ellos, en 400.
 *   · Con cuenta (metodoPago) → a su cuenta. El cuadre → al efectivo (es el
 *     conteo de los billetes).
 *   · Sin cuenta → su propia fila, «Ajustes sin cuenta», con su nombre: una
 *     cifra que cambia el total sin salir en la lista es de donde salen las
 *     preguntas.
 * Ni la reserva de una ruta (`ajusteArranqueRuta`: solo su sub-bolsa) ni lo que
 * se apunta sin mover nada (`noMueveCapital`) entran: no movieron ninguna cuenta.
 *
 * @param {object} prismaClient
 * @param {string} organizationId
 * @param {object} [opts] - { desde, hasta } (Date)
 */
export async function getSaldosPorCuenta(prismaClient, organizationId, opts = {}) {
  const { desde, hasta } = opts

  const metodos = await prismaClient.metodoPago.findMany({
    where: { organizationId },
    select: { id: true, nombre: true, activo: true, orden: true },
    orderBy: [{ orden: 'asc' }, { nombre: 'asc' }],
  })

  const enElPeriodo = (desde || hasta) ? { createdAt: { ...(desde && { gte: desde }), ...(hasta && { lt: hasta }) } } : {}
  const [movs, ajustes, traslados] = await Promise.all([
    prismaClient.movimientoCapital.groupBy({
      by: ['metodoPago', 'metodoPagoId', 'tipo'],
      where: {
        organizationId,
        tipo: { in: ['recaudo', 'inyeccion', 'capital_inicial', 'desembolso', 'gasto', 'retiro'] },
        ajusteArranqueRuta: false,
        noMueveCapital: false,
        ...enElPeriodo,
      },
      _sum: { monto: true },
    }),
    // Uno por uno: el signo de un ajuste es si subió o bajó el saldo.
    prismaClient.movimientoCapital.findMany({
      where: { organizationId, tipo: 'ajuste', ajusteArranqueRuta: false, noMueveCapital: false, ...enElPeriodo },
      select: { monto: true, saldoAnterior: true, saldoNuevo: true, metodoPago: true, metodoPagoId: true, referenciaTipo: true },
    }),
    // De una cuenta a otra: llevan `noMueveCapital` (el negocio no cambia), así
    // que no salen en las dos de arriba. Aquí sí: a la cuenta le movieron plata.
    prismaClient.movimientoCapital.groupBy({
      by: ['metodoPago', 'metodoPagoId', 'referenciaTipo'],
      where: { organizationId, tipo: 'traslado', ...enElPeriodo },
      _sum: { monto: true },
    }),
  ])

  const ENTRADAS = new Set(['recaudo', 'inyeccion', 'capital_inicial'])
  const SALIDAS  = new Set(['desembolso', 'gasto', 'retiro'])

  const nuevoBucket = (key, nombre, tipoCuenta) => ({
    key, nombre, tipoCuenta,
    entradas: 0, salidas: 0, neto: 0,
    recaudado: 0, inyectado: 0, prestado: 0, gastos: 0, retirado: 0, ajustado: 0,
    trasladado: 0, // + lo que entró de otra cuenta, − lo que se pasó a otra
    // Las dos mitades de `trasladado`, por separado: la pantalla las resta de
    // «entró» y «salió» para no contar dos veces un traslado (14 nov 2026).
    trasladoEntra: 0, trasladoSale: 0,
  })

  const buckets = new Map()
  buckets.set('efectivo', nuevoBucket('efectivo', 'Efectivo', 'efectivo'))
  for (const m of metodos) {
    buckets.set(m.id, nuevoBucket(m.id, m.nombre, 'transferencia'))
  }

  const resolverKey = (metodoPago, metodoPagoId) => {
    if (metodoPago === 'efectivo') return 'efectivo'
    if (metodoPago === 'transferencia') {
      if (metodoPagoId && buckets.has(metodoPagoId)) return metodoPagoId
      return 'transferencia' // transferencia sin cuenta especifica / cuenta borrada
    }
    return 'sin_registrar'
  }

  for (const m of movs) {
    const key = resolverKey(m.metodoPago, m.metodoPagoId)
    if (!buckets.has(key)) {
      buckets.set(key, nuevoBucket(
        key,
        key === 'transferencia' ? 'Transferencia (sin cuenta)' : 'Sin registrar',
        key === 'transferencia' ? 'transferencia' : 'sin_registrar',
      ))
    }
    const acc = buckets.get(key)
    const v = Math.round(m._sum?.monto || 0)
    if (m.tipo === 'recaudo') acc.recaudado += v
    else if (m.tipo === 'inyeccion' || m.tipo === 'capital_inicial') acc.inyectado += v
    else if (m.tipo === 'desembolso') acc.prestado += v
    else if (m.tipo === 'gasto') acc.gastos += v
    else if (m.tipo === 'retiro') acc.retirado += v
    if (ENTRADAS.has(m.tipo)) acc.entradas += v
    else if (SALIDAS.has(m.tipo)) acc.salidas += v
  }

  for (const a of ajustes) {
    const v = Math.round((Number(a.saldoNuevo) >= Number(a.saldoAnterior) ? 1 : -1) * (Number(a.monto) || 0))
    if (!v) continue
    // El cuadre es el conteo de los billetes; el reverso de un gasto devuelve lo
    // que salió del efectivo (los gastos se asientan en efectivo).
    const key = a.referenciaTipo === 'cierre_cuadre' || a.referenciaTipo === 'gasto' ? 'efectivo'
      : a.metodoPago ? resolverKey(a.metodoPago, a.metodoPagoId)
      : 'sin_cuenta'
    if (!buckets.has(key)) {
      buckets.set(key, key === 'sin_cuenta'
        ? nuevoBucket('sin_cuenta', 'Ajustes sin cuenta', 'ajuste')
        : nuevoBucket(key, key === 'transferencia' ? 'Transferencia (sin cuenta)' : 'Sin registrar', key === 'transferencia' ? 'transferencia' : 'sin_registrar'))
    }
    const acc = buckets.get(key)
    acc.ajustado += v
    if (v > 0) acc.entradas += v
    else acc.salidas += -v
  }

  /* Entra en «entró» y «salió» como cualquier plata, para que Entró − Salió
     siga dando Quedó en cada cuenta; sumadas todas, se anulan. */
  for (const t of traslados) {
    const v = Math.round(t._sum?.monto || 0)
    if (!v) continue
    const key = resolverKey(t.metodoPago, t.metodoPagoId)
    if (!buckets.has(key)) {
      buckets.set(key, nuevoBucket(key, key === 'transferencia' ? 'Transferencia (sin cuenta)' : 'Sin registrar', key === 'transferencia' ? 'transferencia' : 'sin_registrar'))
    }
    const acc = buckets.get(key)
    if (t.referenciaTipo === TRASLADO_ENTRA) { acc.trasladado += v; acc.trasladoEntra += v; acc.entradas += v }
    else if (t.referenciaTipo === TRASLADO_SALE) { acc.trasladado -= v; acc.trasladoSale += v; acc.salidas += v }
  }

  for (const acc of buckets.values()) acc.neto = acc.entradas - acc.salidas

  // Ordenar: efectivo primero, luego cuentas con movimiento, sin_registrar al final.
  const orden = (b) => b.key === 'efectivo' ? 0 : b.key === 'sin_cuenta' ? 4 : b.key === 'sin_registrar' ? 3 : b.key === 'transferencia' ? 2 : 1
  return Array.from(buckets.values())
    .filter((b) => b.entradas !== 0 || b.salidas !== 0 || b.tipoCuenta !== 'sin_registrar')
    .sort((a, b) => orden(a) - orden(b) || b.entradas - a.entradas)
}
