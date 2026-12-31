/* ══ EL CATÁLOGO DE LUCAS ═════════════════════════════════════════════════════
 *
 * Carlos, 4 dic 2026: «que sea un super trabajador y sirva para literalmente
 * todo lo que se quiera hacer en el sistema».
 *
 * CADA HERRAMIENTA ES UNA RUTA API DE LA APP, llamada con la cookie del
 * usuario. Lucas no recalcula ni escribe por su cuenta:
 *   · la cifra de una consulta es la de la pantalla, por construcción;
 *   · permisos, plan, rutas del cobrador y reglas del dinero las pone la ruta.
 * Herramienta nueva = una entrada aquí.
 *
 * FUERA, A PROPÓSITO (Lucas dice en qué pantalla se hace, con `no_puedo`):
 * borrar cliente, préstamo, ruta o cobrador; la suscripción y los pagos del
 * plan; crear cobradores y claves; socios y reparto; borrar movimientos de
 * capital; reabrir cajas; configuración del negocio.
 *
 * Las 10 de antes (`lib/asistente-tools.js`) entran como `legada`: su ejecución
 * sigue en `acciones-legadas.js`, con el mismo comportamiento.
 * Plan 2026-12-04-lucas-super-empleado, Task 3. */
import { TOOLS_OWNER as DEFS_LEGADAS } from '@/lib/asistente-tools'
import { cuerpoDePrestamo } from '@/lib/lucas/crear-prestamo'
import { getLocalDateStr } from '@/lib/i18n'
import { DESCARGABLES } from '@/lib/lucas/archivos'
import { VIDEOS_VISIBLES, GUIAS } from '@/lib/lucas/ensenar'

const LEGADAS_DEL_COBRADOR = ['lookup_client', 'register_payment', 'register_expense']
const LEGADAS_CONSULTA = ['lookup_client']
/* Siguen ejecutándose (tarjetas viejas del historial), pero el modelo ya no las
   ve: `create_loan` mandaba 6 campos y creaba «fijo» a todos (Task 7). */
const LEGADAS_OCULTAS = ['create_loan']

/** Un id de la base (cuid). Lo que no lo sea no entra en una ruta. */
function id(v, campo) {
  const s = String(v ?? '')
  if (!/^[a-z0-9]{6,40}$/i.test(s)) throw new Error(`${campo} no es un id válido`)
  return s
}
/** Query string sin los vacíos. */
function qs(obj) {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v))
  const s = p.toString()
  return s ? `?${s}` : ''
}
const obj = (properties, required = []) => ({ type: 'object', properties, required })
const S = (description, extra = {}) => ({ type: 'string', description, ...extra })
const N = (description) => ({ type: 'number', description })
const B = (description) => ({ type: 'boolean', description })
const FECHA = S('Fecha YYYY-MM-DD (hoy si no se dice)')
const AMBOS = ['owner', 'cobrador']
const DUENO = ['owner']

/* ── CONSULTAS (GET) ───────────────────────────────────────────────────────── */
const CONSULTAS = [
  /* ⚠ Los filtros van COMO LOS LEE LA RUTA (revisión del 5 dic 2026): iban como
     'true' y /api/clientes lee `mora` en días y `sinPrestamo` como '1': se
     ignoraban en silencio. El orden lo pone el consultor sobre TODAS las filas
     (lib/lucas/consultar.js), antes de recortar a 30. */
  { nombre: 'buscar_clientes', roles: AMBOS,
    descripcion: 'Lista clientes con su préstamo activo, saldo, cuota y días de mora. Filtra por nombre/cédula, ruta, mora o sin préstamo, y los ORDENA (por saldo, de más a menos, si no dices otro). Úsala para encontrar a alguien o para listas («los de la ruta Norte», «quién me debe más», «los que no tienen préstamo»). Trae el total aunque solo veas 30.',
    parametros: obj({ buscar: S('Nombre o cédula (parte sirve)'), rutaId: S('Id de la ruta'), mora: B('Solo los que están en mora'), sinPrestamo: B('Solo los que no tienen préstamo activo'), orden: S('saldo = el que más debe primero (lo normal) · mora = el más atrasado primero · nombre = alfabético', { enum: ['saldo', 'mora', 'nombre'] }) }),
    llamada: (i) => ({ method: 'GET', path: `/api/clientes${qs({ buscar: i.buscar, rutaId: i.rutaId && id(i.rutaId, 'rutaId'), mora: i.mora ? 1 : undefined, sinPrestamo: i.sinPrestamo ? '1' : undefined })}` }) },
  { nombre: 'ficha_cliente', roles: AMBOS,
    descripcion: 'La ficha de un cliente: teléfono, dirección, cédula, ruta, sus préstamos y su comportamiento de pago.',
    parametros: obj({ clienteId: S('Id del cliente') }, ['clienteId']),
    llamada: (i) => ({ method: 'GET', path: `/api/clientes/${id(i.clienteId, 'clienteId')}` }) },
  { nombre: 'historial_cliente', roles: DUENO,
    descripcion: 'Todo lo que ha pasado con un cliente: préstamos anteriores, pagos, renovaciones.',
    parametros: obj({ clienteId: S('Id del cliente') }, ['clienteId']),
    llamada: (i) => ({ method: 'GET', path: `/api/clientes/${id(i.clienteId, 'clienteId')}/historial` }) },
  { nombre: 'ver_prestamo', roles: AMBOS,
    descripcion: 'Un préstamo con sus pagos (cada pago con su id), saldo, cuota, fechas, frecuencia y mora.',
    parametros: obj({ prestamoId: S('Id del préstamo') }, ['prestamoId']),
    llamada: (i) => ({ method: 'GET', path: `/api/prestamos/${id(i.prestamoId, 'prestamoId')}` }) },
  { nombre: 'cuota_que_toca', roles: AMBOS,
    descripcion: 'Cuánto le toca pagar hoy a un préstamo y cuánto para ponerse al día.',
    parametros: obj({ prestamoId: S('Id del préstamo') }, ['prestamoId']),
    llamada: (i) => ({ method: 'GET', path: `/api/prestamos/${id(i.prestamoId, 'prestamoId')}/cuota-que-toca` }) },
  { nombre: 'liquidacion', roles: DUENO,
    descripcion: 'Cuánto tendría que pagar HOY un cliente para saldar su préstamo. Trae DOS formas: mesCompleto.restanteHoy (cobra completo el mes ya empezado) y proporcional.restanteHoy (solo los días corridos); las dos ya descuentan lo pagado. Si trae porDefecto, esa es la del negocio; si no, di las dos con su nombre («mes completo» y «por días»). Usa restanteHoy tal cual: no la recalcules ni la expliques con otras cuentas.',
    parametros: obj({ prestamoId: S('Id del préstamo') }, ['prestamoId']),
    llamada: (i) => ({ method: 'GET', path: `/api/prestamos/${id(i.prestamoId, 'prestamoId')}/liquidacion` }) },
  { nombre: 'buscar_prestamos', roles: DUENO,
    descripcion: 'Lista préstamos con filtros: en mora (y desde cuántos días), por vencer en 7 días, listos para renovar, sin pagos hace N días, por frecuencia, por ruta o cliente. Los ORDENA (por saldo, de más a menos, si no dices otro) y trae el total aunque solo veas 30. Para «quién me debe más» usa orden saldo.',
    parametros: obj({ buscar: S('Nombre o cédula'), rutaId: S('Id de la ruta'), clienteId: S('Id del cliente'), soloMora: B('Solo en mora'), diasMoraMin: N('Mínimo de días en mora'), porVencer: B('Los que terminan en los próximos 7 días'), listosRenovar: B('Los listos para renovar'), sinPagosDias: N('Sin pagos hace al menos N días'), frecuencia: S('diario | semanal | quincenal | mensual'), estado: S('activo (por defecto) | completado | cancelado'), orden: S('saldo = el que más debe primero (lo normal) · mora = el más atrasado primero · monto = el préstamo más grande primero · recientes = los últimos creados', { enum: ['saldo', 'mora', 'monto', 'recientes'] }) }),
    llamada: (i) => ({ method: 'GET', path: `/api/prestamos${qs({ buscar: i.buscar, rutaId: i.rutaId && id(i.rutaId, 'rutaId'), clienteId: i.clienteId && id(i.clienteId, 'clienteId'), soloMora: i.soloMora ? '1' : undefined, diasMoraMin: i.diasMoraMin, porVencer: i.porVencer ? 7 : undefined, listosRenovar: i.listosRenovar ? '1' : undefined, sinPagosDias: i.sinPagosDias, frecuencia: i.frecuencia, estado: ['activo', 'completado', 'cancelado'].includes(i.estado) ? i.estado : 'activo' })}` }) },
  { nombre: 'cobros_de_hoy', roles: AMBOS,
    descripcion: 'La lista de cobro de HOY: a quién le toca, cuánto, quién ya pagó y quién falta (pagoHoy, faltaHoy, montoCobradoHoy). Para el cobrador, solo su ruta.',
    parametros: obj({}),
    llamada: () => ({ method: 'GET', path: '/api/cobros-hoy' }) },
  { nombre: 'clientes_en_mora', roles: AMBOS,
    descripcion: 'Los préstamos en mora agrupados por días de atraso, con saldo pendiente y teléfono.',
    parametros: obj({}),
    llamada: () => ({ method: 'GET', path: '/api/mora' }) },
  { nombre: 'caja_del_dia', roles: AMBOS,
    descripcion: 'La caja de un día: pagos recibidos, préstamos entregados, gastos y cierres. Es la misma caja que ve el cobrador.',
    parametros: obj({ fecha: FECHA, cobradorId: S('Id del cobrador (solo dueño)') }),
    llamada: (i) => ({ method: 'GET', path: `/api/caja${qs({ fecha: i.fecha, cobradorId: i.cobradorId && id(i.cobradorId, 'cobradorId') })}` }) },
  { nombre: 'caja_de_cobrador', roles: DUENO,
    descripcion: 'La caja de UN cobrador como la ve el administrador: lo cobrado, lo prestado, los gastos y lo que debe entregar.',
    parametros: obj({ cobradorId: S('Id del cobrador'), fecha: FECHA }, ['cobradorId']),
    llamada: (i) => ({ method: 'GET', path: `/api/caja/cobrador/${id(i.cobradorId, 'cobradorId')}${qs({ fecha: i.fecha })}` }) },
  { nombre: 'plata_por_cuenta', roles: DUENO,
    descripcion: 'Cuánta plata hay en cada cuenta: efectivo, Nequi, Bancolombia y las demás.',
    parametros: obj({ periodo: S('todo = cuánto hay ahora en cada cuenta (lo normal); hoy o mes = lo que se movió en ese tiempo', { enum: ['todo', 'hoy', 'mes'] }) }),
    llamada: (i) => ({ method: 'GET', path: `/api/caja/cuentas${qs({ periodo: ['hoy', 'mes'].includes(i.periodo) ? i.periodo : undefined })}` }) },
  { nombre: 'ver_rutas', roles: DUENO,
    descripcion: 'Las rutas con su id, nombre, cobrador y cuántos clientes tienen.',
    parametros: obj({}),
    llamada: () => ({ method: 'GET', path: '/api/rutas' }) },
  { nombre: 'ver_ruta', roles: DUENO,
    descripcion: 'Una ruta en detalle: sus clientes en orden, cartera y cobrador.',
    parametros: obj({ rutaId: S('Id de la ruta') }, ['rutaId']),
    llamada: (i) => ({ method: 'GET', path: `/api/rutas/${id(i.rutaId, 'rutaId')}` }) },
  { nombre: 'resumen_del_negocio', roles: DUENO,
    descripcion: 'Las cifras del Inicio: cobrado hoy y en el mes, lo que toca y falta hoy, cartera, capital en la calle, caja disponible, clientes en mora, interés ganado y gastos del mes.',
    parametros: obj({}),
    llamada: () => ({ method: 'GET', path: '/api/dashboard/resumen' }) },
  { nombre: 'ver_capital', roles: DUENO,
    descripcion: 'El capital: saldo, capital en la calle y el flujo del mes (desembolsado, recaudado, gastos, inyecciones, retiros).',
    parametros: obj({}),
    llamada: () => ({ method: 'GET', path: '/api/capital/resumen' }) },
  { nombre: 'movimientos_de_capital', roles: DUENO,
    descripcion: 'Los movimientos del libro de capital entre dos fechas (desembolsos, pagos, gastos, inyecciones, retiros, ajustes).',
    parametros: obj({ desde: FECHA, hasta: FECHA, tipo: S('Tipo de movimiento (opcional)') }),
    llamada: (i) => ({ method: 'GET', path: `/api/capital/movimientos${qs({ desde: i.desde, hasta: i.hasta, tipo: i.tipo, limit: 30 })}` }) },
  { nombre: 'ver_gastos', roles: DUENO,
    descripcion: 'Los gastos de hoy, de la semana (los últimos 7 días con hoy) o del mes en curso, o de un día con fecha. Con estado, solo pendientes, aprobados o rechazados.',
    parametros: obj({ periodo: S('Periodo', { enum: ['hoy', 'semana', 'mes'] }), fecha: FECHA, estado: S('Estado', { enum: ['pendiente', 'aprobado', 'rechazado'] }) }),
    llamada: (i, ctx = {}) => {
      // «Semana» la pone el código, no el modelo: /api/gastos no conoce ese periodo.
      if (i.periodo === 'semana') {
        const hoy = ctx.hoy ?? getLocalDateStr()
        const desde = new Date(Date.parse(`${hoy}T00:00:00Z`) - 6 * 864e5).toISOString().slice(0, 10)
        return { method: 'GET', path: `/api/gastos${qs({ desde, hasta: hoy, estado: i.estado })}` }
      }
      return { method: 'GET', path: `/api/gastos${qs({ periodo: i.periodo === 'mes' ? 'mes' : undefined, fecha: i.fecha, estado: i.estado })}` }
    } },
  { nombre: 'reporte_del_dia', roles: DUENO,
    descripcion: 'El reporte de un día: cobrado, prestado, gastos y resultado por ruta.',
    parametros: obj({ fecha: FECHA }),
    llamada: (i) => ({ method: 'GET', path: `/api/reportes/dia${qs({ fecha: i.fecha })}` }) },
  { nombre: 'cobros_del_mes', roles: DUENO,
    descripcion: 'Los cobros de un mes, día por día.',
    parametros: obj({ mes: N('Mes 1-12'), anio: N('Año, p. ej. 2026') }),
    llamada: (i) => ({ method: 'GET', path: `/api/reportes/cobros-mes${qs({ month: i.mes, year: i.anio })}` }) },
  { nombre: 'ingresos', roles: DUENO,
    descripcion: 'Lo que ENTRÓ en un periodo, día por día: lo recaudado y, de eso, cuánto fue interés y cuánto capital. No trae gastos: para la ganancia usa `ganancia`.',
    parametros: obj({ periodo: S('mes = desde el 1 de este mes; semana = los últimos 7 días; año = desde el 1 de enero', { enum: ['mes', 'semana', 'año'] }), desde: FECHA, hasta: FECHA }),
    // En la API `periodo` es la agrupación y sin fechas devuelve 30 días: el rango lo pone el código.
    llamada: (i, ctx = {}) => {
      const hoy = ctx.hoy ?? getLocalDateStr()
      if (i.desde && i.hasta) return { method: 'GET', path: `/api/reportes/ingresos${qs({ desde: i.desde, hasta: i.hasta })}` }
      const desde = i.periodo === 'semana' ? new Date(Date.parse(`${hoy}T00:00:00Z`) - 6 * 864e5).toISOString().slice(0, 10)
        : i.periodo === 'año' ? `${hoy.slice(0, 4)}-01-01`
        : `${hoy.slice(0, 7)}-01`
      return { method: 'GET', path: `/api/reportes/ingresos${qs({ desde, hasta: hoy })}` }
    } },
  /* 11 dic 2026, producción: «la ganancia del 1 de noviembre al 1 de diciembre» →
     Lucas llamó `ingresos`, que no trae gastos, y dijo que no podía. La cuenta
     es la del informe «Para el contador» de Reportes (lib/reportes/contador.js):
     la misma cifra que ve el dueño en la pantalla. */
  { nombre: 'ganancia', roles: DUENO,
    descripcion: 'La GANANCIA de un periodo o entre dos fechas, la misma del informe «Para el contador» de Reportes: utilidad = interés cobrado − gastos aprobados. Trae también lo recaudado, el capital recuperado y el desglose por mes. Úsala para «¿cuánto gané en noviembre / entre tal y tal fecha / este año?».',
    parametros: obj({ periodo: S('mes = desde el 1 de este mes; semana = los últimos 7 días; año = desde el 1 de enero', { enum: ['mes', 'semana', 'año'] }), desde: FECHA, hasta: FECHA }),
    llamada: (i, ctx = {}) => {
      const hoy = ctx.hoy ?? getLocalDateStr()
      if (i.desde && i.hasta) return { method: 'GET', path: `/api/reportes/contador${qs({ desde: i.desde, hasta: i.hasta })}` }
      const desde = i.periodo === 'semana' ? new Date(Date.parse(`${hoy}T00:00:00Z`) - 6 * 864e5).toISOString().slice(0, 10)
        : i.periodo === 'año' ? `${hoy.slice(0, 4)}-01-01`
        : `${hoy.slice(0, 7)}-01`
      return { method: 'GET', path: `/api/reportes/contador${qs({ desde, hasta: hoy })}` }
    } },
  { nombre: 'ver_clavos', roles: DUENO,
    descripcion: 'Los clavos: préstamos que el dueño marcó como difíciles de cobrar.',
    parametros: obj({}),
    llamada: () => ({ method: 'GET', path: '/api/clavos' }) },
  { nombre: 'calendario_de_cobros', roles: DUENO,
    descripcion: 'Lo que toca cobrar cada día de un mes (o un día concreto): sirve para «¿qué me toca mañana / la otra semana?».',
    parametros: obj({ mes: S('YYYY-MM'), dia: FECHA, rutaId: S('Id de la ruta') }),
    llamada: (i) => ({ method: 'GET', path: `/api/calendario${qs({ mes: i.mes, dia: i.dia, rutaId: i.rutaId && id(i.rutaId, 'rutaId') })}` }) },
  { nombre: 'ver_cobradores', roles: DUENO,
    descripcion: 'Los cobradores con su id, ruta y estado.',
    parametros: obj({}),
    llamada: () => ({ method: 'GET', path: '/api/cobradores' }) },
  { nombre: 'ver_socios', roles: DUENO,
    descripcion: 'Lista los socios del negocio con su id, porcentaje por defecto, capital invertido, capital en la calle, préstamos activos, lo ganado y cuánto se les debe.',
    parametros: obj({}),
    llamada: () => ({ method: 'GET', path: '/api/socios' }) },
  /* Task 12: no llama a ninguna ruta. La arma `prepararArchivo` y el chat pinta
     la tarjeta con el enlace a /api/reportes/descargar (ver lib/lucas/archivos). */
  { nombre: 'preparar_archivo', roles: DUENO,
    descripcion: `Deja en el chat un informe en PDF o Excel para bajar o compartir (al contador, a un socio). Úsala cuando pida «mándame», «pásame en PDF/Excel», «sácame un reporte». Tú NO escribes las cifras del archivo: las trae el archivo. Informes: ${DESCARGABLES.map((i) => `${i.id} = ${i.titulo} (${i.contesta.replace(/\.$/, '')})`).join('; ')}. Solo «El día» se separa por ruta; si pide otro por ruta, dile que ese sale de todo el negocio.`,
    parametros: obj({
      informe: S('El informe', { enum: DESCARGABLES.map((i) => i.id) }),
      formato: S('pdf o excel (pdf si no lo dice)', { enum: ['pdf', 'excel'] }),
      periodo: S('hoy | semana (los últimos 7 días) | mes (desde el 1) | trimestre | semestre | anio (desde el 1 de enero) | todo', { enum: ['hoy', 'semana', 'mes', 'trimestre', 'semestre', 'anio', 'todo'] }),
      desde: S('AAAA-MM-DD, para un tramo a mano («del 1 al 15 de noviembre»)'),
      hasta: S('AAAA-MM-DD'),
      fecha: S('AAAA-MM-DD, para «El día» (hoy si no se dice)'),
      mes: N('Para «Los cobros del mes»: 1-12'),
      anio: N('Para «Los cobros del mes»: el año'),
      rutaIds: S('Solo «El día»: ids de las rutas separados por coma (de ver_rutas)'),
      rutaNombre: S('El nombre de esa ruta, para la tarjeta'),
    }, ['informe', 'formato']) },
  /* Task 16: no llama a ninguna ruta. La arma `ensenar` (lib/lucas/ensenar) y el
     chat pinta la tarjeta con el video, la guía y el instalador de la app. */
  { nombre: 'ensenar', roles: AMBOS,
    descripcion: `Enseña a usar la app con lo que ella ya tiene: un video corto que se ve aquí mismo, una guía paso a paso con capturas, y el botón para instalar la app. Úsala SIEMPRE que pregunten cómo se hace algo, pidan un tutorial o un video, no entiendan algo, no sepan por dónde empezar, o quieran instalar o volver a entrar. Escoge el video y la guía que mejor contesten (pueden ir los dos). Videos: ${VIDEOS_VISIBLES.map((v) => `${v.id} = ${v.titulo}`).join('; ')}. Guías: ${GUIAS.map((g) => `${g.id} = ${g.title.replace(/^Cómo /, '')}`).join('; ')}.`,
    parametros: obj({
      video: S('Id del video', { enum: VIDEOS_VISIBLES.map((v) => v.id) }),
      guia: S('Id de la guía', { enum: GUIAS.map((g) => g.id) }),
      instalar: B('true si quiere instalar la app o tenerla en el celular'),
    }) },
  /* Task 18: no llama a ninguna ruta (salvo las cuentas, en el consultor). Arma los
     botones `armarOpciones` (lib/lucas/opciones) y el chat los pinta bajo la pregunta. */
  { nombre: 'ofrecer_opciones', roles: AMBOS,
    descripcion: 'Pon BOTONES bajo tu pregunta para que conteste tocando en vez de escribir. Úsala SIEMPRE que preguntes algo con respuestas conocidas: el modo de interés (tipo modo: salen «Como siempre» y los modos), de qué cuenta sale o entra la plata (tipo cuenta: salen Efectivo y sus cuentas), o cuál de varios (tipo libre: tú das de 2 a 6 opciones con lo que consultaste, p. ej. dos clientes con su cédula, varios préstamos con cuota y saldo, cada cuánto cobra, «¿500 mil?»). Luego escribe SOLO la pregunta, en una frase. NO la uses para pedir permiso («¿lo corrijo?», «¿lo registro?», sí/no): eso lo contesta la tarjeta con Confirmar.',
    parametros: obj({
      pregunta: S('La pregunta, en una frase'),
      tipo: S('modo | cuenta | libre', { enum: ['modo', 'cuenta', 'libre'] }),
      opciones: { type: 'array', description: 'Solo tipo libre: de 2 a 6', items: obj({ texto: S('Lo que dice el botón, corto (nombre, monto…)'), detalle: S('Una línea que lo distingue (cédula, cuota y saldo…), opcional') }, ['texto']) },
    }, ['pregunta', 'tipo']) },
  { nombre: 'no_puedo', roles: AMBOS,
    descripcion: 'Úsala cuando te piden algo para lo que NO tienes herramienta (borrar, cambiar el plan, editar cobradores o sus permisos, socios, reabrir cajas, configuración). Di en qué pantalla se hace. Queda anotado para mejorar.',
    parametros: obj({ pedido: S('Lo que pidió, en pocas palabras'), pantalla: S('Dónde se hace en la app, p. ej. «Clientes → ficha → Eliminar»') }, ['pedido', 'pantalla']) },
]

/* ── ACCIONES NUEVAS (escriben; siempre con tarjeta) ──────────────────────── */
const ACCIONES = [
  { nombre: 'edit_client', roles: DUENO,
    descripcion: 'Cambia datos de un cliente: nombre, cédula, teléfono, dirección, referencia o notas. Manda solo lo que cambia.',
    parametros: obj({ clienteId: S('Id del cliente'), clienteNombre: S('Nombre, para la tarjeta'), nombre: S('Nombre nuevo'), cedula: S('Cédula nueva'), telefono: S('Teléfono nuevo'), direccion: S('Dirección nueva'), referencia: S('Referencia'), notas: S('Notas') }, ['clienteId', 'clienteNombre']),
    llamada: (i) => ({ method: 'PATCH', path: `/api/clientes/${id(i.clienteId, 'clienteId')}`, body: Object.fromEntries(['nombre', 'cedula', 'telefono', 'direccion', 'referencia', 'notas'].filter((k) => i[k] != null).map((k) => [k, i[k]])) }),
    mensaje: (i) => `Datos de ${i.clienteNombre} actualizados.` },
  { nombre: 'quitar_de_ruta', roles: DUENO,
    descripcion: 'Saca a un cliente de una ruta (queda sin ruta).',
    parametros: obj({ rutaId: S('Id de la ruta'), rutaNombre: S('Nombre de la ruta'), clienteId: S('Id del cliente'), clienteNombre: S('Nombre del cliente') }, ['rutaId', 'clienteId', 'clienteNombre']),
    llamada: (i) => ({ method: 'DELETE', path: `/api/rutas/${id(i.rutaId, 'rutaId')}/clientes`, body: { clienteId: id(i.clienteId, 'clienteId') } }),
    mensaje: (i) => `${i.clienteNombre} salió de la ruta ${i.rutaNombre ?? ''}.`.replace(/ \.$/, '.') },
  { nombre: 'renovar_prestamo', roles: DUENO,
    descripcion: 'Renueva un préstamo activo: cierra el actual y entrega uno nuevo que descuenta lo que debía. Pide monto, tasa, plazo y frecuencia si no los dijo.',
    parametros: obj({ prestamoId: S('Id del préstamo a renovar'), clienteNombre: S('Nombre del cliente'), montoPrestado: N('Monto del préstamo nuevo'), tasaInteres: N('Tasa en %'), diasPlazo: N('Plazo en días'), frecuencia: S('diario | semanal | quincenal | mensual'), fechaInicio: FECHA }, ['prestamoId', 'clienteNombre', 'montoPrestado', 'tasaInteres', 'diasPlazo', 'frecuencia']),
    llamada: (i) => ({ method: 'POST', path: `/api/prestamos/${id(i.prestamoId, 'prestamoId')}/renovar`, body: { montoPrestado: i.montoPrestado, tasaInteres: i.tasaInteres, diasPlazo: i.diasPlazo, frecuencia: i.frecuencia, ...(i.fechaInicio ? { fechaInicio: i.fechaInicio } : {}) } }),
    mensaje: (i) => `Préstamo de ${i.clienteNombre} renovado.` },
  { nombre: 'anular_pago', roles: DUENO,
    descripcion: 'Anula (reversa) un pago mal registrado, sea de hoy o de un día anterior. Si era de un día anterior, ajusta el saldo del préstamo sin tocar la caja de hoy. Para CORREGIR el monto: anula el pago y registra uno nuevo con register_payment en el mismo plan. El pagoId sale de ver_prestamo.',
    parametros: obj({ pagoId: S('Id del pago'), clienteNombre: S('Nombre del cliente'), monto: N('Monto del pago que se anula, para la tarjeta') }, ['pagoId', 'clienteNombre']),
    llamada: (i) => ({ method: 'DELETE', path: `/api/pagos/${id(i.pagoId, 'pagoId')}` }),
    mensaje: (i) => `Pago de ${i.clienteNombre} anulado.` },
  { nombre: 'cambiar_fecha_pago', roles: DUENO,
    descripcion: 'Cambia la fecha de un pago ya registrado (cuando se anotó en el día equivocado).',
    parametros: obj({ pagoId: S('Id del pago'), clienteNombre: S('Nombre del cliente'), fechaPago: FECHA }, ['pagoId', 'clienteNombre', 'fechaPago']),
    llamada: (i) => ({ method: 'PATCH', path: `/api/pagos/${id(i.pagoId, 'pagoId')}`, body: { fechaPago: i.fechaPago } }),
    mensaje: (i) => `Fecha del pago de ${i.clienteNombre} cambiada.` },
  { nombre: 'aprobar_gasto', roles: DUENO,
    descripcion: 'Aprueba o rechaza un gasto que registró un cobrador. El gastoId sale de ver_gastos.',
    parametros: obj({ gastoId: S('Id del gasto'), descripcionGasto: S('Qué fue, para la tarjeta'), estado: S('aprobado | rechazado', { enum: ['aprobado', 'rechazado'] }) }, ['gastoId', 'estado']),
    llamada: (i) => ({ method: 'PATCH', path: `/api/gastos/${id(i.gastoId, 'gastoId')}`, body: { estado: i.estado } }),
    mensaje: (i) => `Gasto ${i.estado === 'aprobado' ? 'aprobado' : 'rechazado'}.` },
  { nombre: 'borrar_gasto', roles: DUENO,
    descripcion: 'Borra un gasto mal registrado. El gastoId sale de ver_gastos.',
    parametros: obj({ gastoId: S('Id del gasto'), descripcionGasto: S('Qué fue'), monto: N('Monto, para la tarjeta') }, ['gastoId']),
    llamada: (i) => ({ method: 'DELETE', path: `/api/gastos/${id(i.gastoId, 'gastoId')}` }),
    mensaje: () => 'Gasto borrado.' },
  { nombre: 'pasar_entre_cuentas', roles: DUENO,
    descripcion: 'Pasa plata de una cuenta a otra (p. ej. consignó efectivo en Nequi). «efectivo» o el id de la cuenta (sale de plata_por_cuenta).',
    parametros: obj({ desde: S('efectivo o id de la cuenta de origen'), desdeNombre: S('Nombre de la cuenta de origen'), hacia: S('efectivo o id de la cuenta destino'), haciaNombre: S('Nombre de la cuenta destino'), monto: N('Monto'), nota: S('Nota (opcional)') }, ['desde', 'hacia', 'monto']),
    llamada: (i) => ({ method: 'POST', path: '/api/caja/cuentas/traslado', body: { desde: i.desde, hacia: i.hacia, monto: i.monto, ...(i.nota ? { nota: i.nota } : {}) } }),
    mensaje: (i) => `Pasaste $${Math.round(i.monto).toLocaleString('es-CO')} de ${i.desdeNombre ?? 'una cuenta'} a ${i.haciaNombre ?? 'otra'}.` },
  { nombre: 'crear_cuenta_de_pago', roles: DUENO,
    descripcion: 'Crea una cuenta donde recibe plata (Nequi, Daviplata, Bancolombia…). esDelCobrador si la cuenta es del cobrador y lo que entra va a su fajo.',
    parametros: obj({ nombre: S('Nombre de la cuenta'), esDelCobrador: B('La cuenta es del cobrador') }, ['nombre']),
    llamada: (i) => ({ method: 'POST', path: '/api/metodos-pago', body: { nombre: i.nombre, ...(i.esDelCobrador ? { esDelCobrador: true } : {}) } }),
    mensaje: (i) => `Cuenta ${i.nombre} creada.` },
  { nombre: 'aprobar_prestamo', roles: DUENO,
    descripcion: 'Aprueba un préstamo que un cobrador dejó pendiente de aprobación.',
    parametros: obj({ prestamoId: S('Id del préstamo'), clienteNombre: S('Nombre del cliente') }, ['prestamoId', 'clienteNombre']),
    llamada: (i) => ({ method: 'POST', path: `/api/prestamos/${id(i.prestamoId, 'prestamoId')}/aprobar`, body: {} }),
    mensaje: (i) => `Préstamo de ${i.clienteNombre} aprobado.` },
  { nombre: 'rechazar_prestamo', roles: DUENO,
    descripcion: 'Rechaza un préstamo pendiente de aprobación, con el motivo.',
    parametros: obj({ prestamoId: S('Id del préstamo'), clienteNombre: S('Nombre del cliente'), motivo: S('Motivo') }, ['prestamoId', 'clienteNombre']),
    llamada: (i) => ({ method: 'POST', path: `/api/prestamos/${id(i.prestamoId, 'prestamoId')}/rechazar`, body: { motivo: i.motivo ?? '' } }),
    mensaje: (i) => `Préstamo de ${i.clienteNombre} rechazado.` },
  { nombre: 'marcar_festivo', roles: DUENO,
    descripcion: 'Marca un día como festivo o día sin cobro para el negocio.',
    parametros: obj({ fecha: FECHA, nombre: S('Nombre del festivo (opcional)') }, ['fecha']),
    llamada: (i) => ({ method: 'POST', path: '/api/festivos', body: { fecha: i.fecha, ...(i.nombre ? { nombre: i.nombre } : {}) } }),
    mensaje: (i) => `${i.fecha} marcado como día sin cobro.` },
  { nombre: 'crear_prestamo', roles: DUENO,
    descripcion: 'Crea un préstamo como lo hace ESE negocio: con su modo de interés, tasa, frecuencia, plazo, día de cobro, seguro y la cuenta de donde sale la plata. También pasa un préstamo del CUADERNO (empezó antes de hoy): fechaInicio pasada y yaAbonado = lo que ya le pagó. Si el cliente lo crea el mismo plan, clienteId "@pasoN".',
    parametros: obj({
      clienteId: S('Id del cliente (de lookup_client) o "@pasoN"'),
      clienteNombre: S('Nombre del cliente, para la tarjeta'),
      montoPrestado: N('Lo que se le presta, en pesos'),
      modoInteres: S('Cómo se cobra el interés. fijo = Clásico (el % es por mes, cuota pareja); unico = De una vez (el % es de todo el préstamo); solo_interes = Globo (paga interés cada cobro y el capital al final); saldo = Sobre saldo (el % por mes sobre lo que aún debe); manual = cuota que pone él; lineal / lineal_dinamico = decreciente.', { enum: ['fijo', 'unico', 'solo_interes', 'saldo', 'manual', 'lineal', 'lineal_dinamico'] }),
      tasaInteres: N('El %, tal cual lo dice el prestamista: «al 20 % diario a 30 días» = tasaInteres 20, frecuencia diario, diasPlazo 30. No lo cuestiones ni lo conviertas'),
      frecuencia: S('Cada cuánto se cobra', { enum: ['diario', 'semanal', 'quincenal', 'mensual'] }),
      diasPlazo: N('Plazo en días (30, 60…). No va en un globo abierto'),
      fechaInicio: S('AAAA-MM-DD. Hoy si es un préstamo nuevo; la fecha real si viene del cuaderno'),
      yaAbonado: N('Solo del cuaderno: cuánto le ha pagado ya, en pesos'),
      tipoAbonoPrevio: S('Solo globo abierto del cuaderno: a qué fue lo abonado', { enum: ['completo', 'capital', 'intereses', 'separado'] }),
      diaCobroSemana: N('Semanal o quincenal: 0=domingo, 1=lunes … 6=sábado'),
      diaCobroMes: N('Mensual o quincenal: día del mes (1-31)'),
      diaCobroMes2: N('Quincenal por días del mes: el segundo día'),
      sinPlazo: B('true = globo abierto, sin plazo (solo con modoInteres solo_interes)'),
      interesAdelantado: B('Globo con plazo: el interés se cobra por adelantado'),
      cuotaManual: N('Modo manual o sobre saldo: la cuota que pone él'),
      seguro: B('true si cobra seguro'),
      montoSeguro: N('El seguro, en pesos'),
      metodoPagoId: S('Si la plata sale de una cuenta (Nequi, banco…): su id, de plata_por_cuenta. Sin esto sale de efectivo'),
      cuentaNombre: S('Nombre de esa cuenta, para la tarjeta'),
      socioId: S('Si participa un socio: su id, de ver_socios'),
      socioNombre: S('Nombre del socio, para la tarjeta'),
      socioPorcentaje: N('Porcentaje de ganancia del socio en este préstamo (1-100, opcional: sin él usa el del socio)'),
      nota: S('Nota del préstamo (opcional)'),
    }, ['clienteId', 'clienteNombre', 'montoPrestado', 'modoInteres', 'tasaInteres', 'frecuencia']),
    llamada: (i, ctx = {}) => ({ method: 'POST', path: '/api/prestamos', body: cuerpoDePrestamo(i, ctx.hoy ?? getLocalDateStr()) }),
    mensaje: (i) => `Préstamo creado para ${i.clienteNombre}.` },
  /* Carlos, 5 dic 2026: «no salió en efectivo, salió por Nequi». Cambia la cuenta
     del desembolso: por defecto solo el día abierto; con permitirDiaAnterior=true
     también días anteriores si esa fecha no tiene caja cerrada sin reabrir. */
  { nombre: 'cambiar_cuenta_prestamo', roles: DUENO,
    descripcion: 'Corrige de qué cuenta salió la plata de un préstamo («no salió en efectivo, salió por Nequi»). Funciona para préstamos de hoy y también de días anteriores (pasando permitirDiaAnterior: true) siempre que la caja de ese día no esté cerrada. cuentaId = «efectivo» o el id de la cuenta (de plata_por_cuenta). Nunca anules ni recrees un préstamo para esto.',
    parametros: obj({ prestamoId: S('Id del préstamo'), clienteNombre: S('Nombre del cliente'), cuentaId: S('«efectivo» o el id de la cuenta'), cuentaNombre: S('Nombre de la cuenta, para la tarjeta'), permitirDiaAnterior: B('true si el préstamo es de un día anterior y el dueño confirmó cambiarle la cuenta') }, ['prestamoId', 'clienteNombre', 'cuentaId']),
    llamada: (i) => ({ method: 'PATCH', path: `/api/prestamos/${id(i.prestamoId, 'prestamoId')}/cuenta`, body: { cuenta: i.cuentaId === 'efectivo' ? 'efectivo' : id(i.cuentaId, 'cuentaId'), ...(i.permitirDiaAnterior ? { permitirDiaAnterior: true } : {}) } }),
    mensaje: (i) => `La plata del préstamo de ${i.clienteNombre} ahora sale de ${i.cuentaNombre ?? (i.cuentaId === 'efectivo' ? 'efectivo' : 'esa cuenta')}.` },
  /* Soporte autónomo (31 dic 2026): cuadrar capital y saldos por cuenta al peso exacto
     («déjame 21 millones en Bancolombia y el resto en cero»), cambiar cuenta de un pago
     mal asentado, y eliminar un préstamo duplicado reciente (<=48h y sin pagos). */
  { nombre: 'cuadrar_caja_por_cuenta', roles: DUENO,
    descripcion: 'Cuadra el capital disponible y el saldo exacto de cada cuenta del negocio (ej. «quiero que en caja me aparezcan 21 millones en Bancolombia y el resto en 0», «arregla mi caja negativa»). SIEMPRE consulta primero plata_por_cuenta para conocer los ids reales de las cuentas (efectivo + bancos). NO toca préstamos, pagos ni ganancias. La tarjeta enseña el Antes → Después de cada cuenta.',
    parametros: obj({
      cuentas: {
        type: 'array',
        description: 'Lista de cuentas con su saldo objetivo exacto',
        items: obj({
          cuenta: S('«efectivo» o el id exacto de la cuenta (de plata_por_cuenta)'),
          nombre: S('Nombre legible de la cuenta (Efectivo, Bancolombia, Nequi…)'),
          monto: N('Saldo objetivo en pesos (>= 0)'),
        }, ['cuenta', 'nombre', 'monto']),
      },
      restoEnCero: B('true si las demás cuentas que no se nombraron deben quedar en $0'),
      motivo: S('Resumen corto del cuadre (opcional)'),
    }, ['cuentas']),
    llamada: (i) => ({
      method: 'POST',
      path: '/api/capital/cuadrar-cuentas',
      body: {
        cuentas: (Array.isArray(i.cuentas) ? i.cuentas : []).map((c) => ({
          cuenta: c.cuenta === 'efectivo' ? 'efectivo' : id(c.cuenta, 'cuenta'),
          monto: Math.round(Number(c.monto) || 0),
        })),
        restoEnCero: Boolean(i.restoEnCero),
        motivo: i.motivo || '',
      },
    }),
    mensaje: () => 'Cuadre de capital y cuentas aplicado al peso exacto. Tus préstamos y ganancias quedaron intactos.' },
  { nombre: 'cambiar_cuenta_pago', roles: DUENO,
    descripcion: 'Cambia la cuenta donde entró un pago ya registrado («ese pago entró por Nequi, no en efectivo») sin anular el pago. El pagoId sale de ver_prestamo y cuentaId sale de plata_por_cuenta («efectivo» o id).',
    parametros: obj({
      pagoId: S('Id del pago (de ver_prestamo)'),
      clienteNombre: S('Nombre del cliente'),
      cuentaId: S('«efectivo» o id de la cuenta destino (de plata_por_cuenta)'),
      cuentaNombre: S('Nombre de la cuenta destino'),
      monto: N('Monto del pago, para mostrar en la tarjeta (opcional)'),
    }, ['pagoId', 'clienteNombre', 'cuentaId', 'cuentaNombre']),
    llamada: (i) => ({
      method: 'PATCH',
      path: `/api/pagos/${id(i.pagoId, 'pagoId')}/cuenta`,
      body: { cuenta: i.cuentaId === 'efectivo' ? 'efectivo' : id(i.cuentaId, 'cuentaId') },
    }),
    mensaje: (i) => `El pago de ${i.clienteNombre} quedó asignado a ${i.cuentaNombre}.` },
  { nombre: 'eliminar_prestamo_duplicado', roles: DUENO,
    descripcion: 'Elimina un préstamo creado por error o duplicado y revierte su desembolso. SOLO funciona para préstamos recientes (creados hace menos de 48 horas) y SIN pagos registrados. Para préstamos antiguos o con pagos usa no_puedo indicando Clientes → ficha del préstamo → Eliminar.',
    parametros: obj({
      prestamoId: S('Id del préstamo a eliminar (de ver_prestamo o lookup_client)'),
      clienteNombre: S('Nombre del cliente'),
      montoPrestado: N('Monto del préstamo, para mostrar en la tarjeta'),
      motivo: S('Motivo (ej. préstamo duplicado)'),
    }, ['prestamoId', 'clienteNombre']),
    llamada: (i) => ({ method: 'DELETE', path: `/api/prestamos/${id(i.prestamoId, 'prestamoId')}` }),
    mensaje: (i) => `Préstamo duplicado de ${i.clienteNombre} eliminado y desembolso revertido.` },
  { nombre: 'marcar_clavo', roles: DUENO,
    descripcion: 'Marca o desmarca un préstamo como clavo (difícil de cobrar). Nunca digas «perdido»: es un clavo.',
    parametros: obj({ prestamoId: S('Id del préstamo'), clienteNombre: S('Nombre del cliente'), esClavo: B('true para marcar, false para quitar') }, ['prestamoId', 'clienteNombre', 'esClavo']),
    llamada: (i) => ({ method: 'PATCH', path: `/api/prestamos/${id(i.prestamoId, 'prestamoId')}`, body: { esClavo: i.esClavo === true } }),
    mensaje: (i) => (i.esClavo ? `${i.clienteNombre} quedó como clavo.` : `${i.clienteNombre} ya no es clavo.`) },
  /* Carlos, 11 dic 2026: «si le piden que cree un cobrador… debería poder». La
     MISMA ruta de Más → Cobradores (cupo del plan, correo repetido, permisos por
     defecto). ⚠ LA CONTRASEÑA NO PASA POR EL CHAT: lo que se escribe en el chat
     lo lee el modelo y queda guardado en la conversación. La escribe el dueño en
     la tarjeta (`pideEnTarjeta`) y solo viaja al confirmar. */
  { nombre: 'crear_cobrador', roles: DUENO,
    descripcion: 'Crea un cobrador que entra a la app con su correo. Pide el nombre y el correo si no los dijo; el teléfono es opcional. NUNCA pidas ni escribas la contraseña: él la pone en la tarjeta de confirmar. Sale con los permisos de siempre (ver sus cobros y reportar gastos); cambiarlos o ponerlo en una ruta se hace en Más → Cobradores.',
    parametros: obj({ nombre: S('Nombre del cobrador'), email: S('Correo con el que va a entrar'), telefono: S('Teléfono (opcional)') }, ['nombre', 'email']),
    pideEnTarjeta: [{ campo: 'password', rotulo: 'Contraseña para que entre', tipo: 'password', minimo: 6 }],
    llamada: (i) => {
      const clave = String(i.password ?? '')
      if (!clave.trim()) throw new Error('Falta la contraseña: escríbela en la tarjeta.')
      if (clave.trim().length < 6) throw new Error('La contraseña tiene que tener al menos 6 caracteres.')
      return { method: 'POST', path: '/api/cobradores', body: { nombre: i.nombre, email: i.email, ...(i.telefono ? { telefono: i.telefono } : {}), password: clave } }
    },
    mensaje: (i) => `Cobrador ${i.nombre} creado. Entra con ${i.email} y la contraseña que pusiste.` },
  { nombre: 'asignar_cobrador_a_ruta', roles: DUENO,
    descripcion: 'Asigna o cambia el cobrador de una ruta (o la deja sin cobrador si cobradorId se omite o es vacío). Consulta primero ver_rutas y ver_cobradores para usar ids reales.',
    parametros: obj({
      rutaId: S('Id de la ruta (de ver_rutas)'),
      rutaNombre: S('Nombre de la ruta, para la tarjeta'),
      cobradorId: S('Id del cobrador (de ver_cobradores), o vacío para dejar sin cobrador'),
      cobradorNombre: S('Nombre del cobrador (o «Sin cobrador»)'),
    }, ['rutaId', 'rutaNombre']),
    llamada: (i) => ({
      method: 'PATCH',
      path: `/api/rutas/${id(i.rutaId, 'rutaId')}`,
      body: { cobradorId: i.cobradorId ? id(i.cobradorId, 'cobradorId') : null },
    }),
    mensaje: (i) => (i.cobradorId ? `${i.cobradorNombre || 'El cobrador'} ahora lleva la ruta ${i.rutaNombre}.` : `La ruta ${i.rutaNombre} quedó sin cobrador.`) },
  { nombre: 'editar_cobrador', roles: DUENO,
    descripcion: 'Activa o desactiva un cobrador, o cambia sus permisos básicos (crear préstamos, crear/editar clientes, reportar gastos, ver saldo de caja, ver capital, aplicar descuentos, gestionar rutas). NUNCA cambia contraseñas ni correo (eso es en Más → Cobradores). Consulta primero ver_cobradores.',
    parametros: obj({
      cobradorId: S('Id del cobrador (de ver_cobradores)'),
      cobradorNombre: S('Nombre del cobrador, para la tarjeta'),
      activo: B('true para activar al cobrador, false para desactivarlo'),
      puedeCrearPrestamos: B('Puede crear y gestionar préstamos'),
      puedeCrearClientes: B('Puede crear clientes'),
      puedeEditarClientes: B('Puede editar clientes'),
      puedeReportarGastos: B('Puede reportar gastos'),
      puedeVerSaldoCaja: B('Puede ver el saldo de caja'),
      puedeVerCapital: B('Puede ver el capital del negocio'),
      puedeVerCapitalRuta: B('Puede ver el capital de su ruta'),
      puedeAplicarDescuentos: B('Puede aplicar descuentos'),
      puedeGestionarRutas: B('Puede gestionar rutas'),
    }, ['cobradorId', 'cobradorNombre']),
    llamada: (i) => {
      const body = {}
      if (i.activo !== undefined) body.activo = Boolean(i.activo)
      const mapa = {
        puedeCrearPrestamos: 'crearPrestamos',
        puedeCrearClientes: 'crearClientes',
        puedeEditarClientes: 'editarClientes',
        puedeReportarGastos: 'reportarGastos',
        puedeVerSaldoCaja: 'verSaldoCaja',
        puedeVerCapital: 'verCapital',
        puedeVerCapitalRuta: 'verCapitalRuta',
        puedeAplicarDescuentos: 'aplicarDescuentos',
        puedeGestionarRutas: 'gestionarRutas',
      }
      const permisos = {}
      for (const [k, dest] of Object.entries(mapa)) {
        if (i[k] !== undefined) permisos[dest] = Boolean(i[k])
      }
      if (Object.keys(permisos).length) body.permisos = permisos
      return { method: 'PATCH', path: `/api/cobradores/${id(i.cobradorId, 'cobradorId')}`, body }
    },
    mensaje: (i) => `Cobrador ${i.cobradorNombre} actualizado.` },
  { nombre: 'crear_socio', roles: DUENO,
    descripcion: 'Crea un socio nuevo del negocio, con su porcentaje por defecto opcional (ej. 20 % para que al asignar préstamos se sugiera ese porcentaje).',
    parametros: obj({
      nombre: S('Nombre del socio'),
      porcentajeDefault: N('Porcentaje de participación por defecto en préstamos (1-100, opcional)'),
      cedula: S('Cédula (opcional)'),
      telefono: S('Teléfono (opcional)'),
      notas: S('Notas (opcional)'),
    }, ['nombre']),
    llamada: (i) => ({
      method: 'POST',
      path: '/api/socios',
      body: {
        nombre: i.nombre,
        ...(i.porcentajeDefault != null ? { porcentajeDefault: Number(i.porcentajeDefault) } : {}),
        ...(i.cedula ? { cedula: i.cedula } : {}),
        ...(i.telefono ? { telefono: i.telefono } : {}),
        ...(i.notas ? { notas: i.notas } : {}),
      },
    }),
    mensaje: (i) => `Socio ${i.nombre} creado.` },
  { nombre: 'asignar_socio_prestamo', roles: DUENO,
    descripcion: 'Asigna o cambia el socio y su porcentaje de ganancia en un préstamo ya creado (o quita el socio si socioId va vacío). Consulta primero ver_socios y ver_prestamo.',
    parametros: obj({
      prestamoId: S('Id del préstamo'),
      clienteNombre: S('Nombre del cliente, para la tarjeta'),
      socioId: S('Id del socio (de ver_socios), o vacío para quitar socio'),
      socioNombre: S('Nombre del socio (o «Sin socio»)'),
      socioPorcentaje: N('Porcentaje de ganancia del socio en este préstamo (1-100)'),
    }, ['prestamoId', 'clienteNombre']),
    llamada: (i) => ({
      method: 'PATCH',
      path: `/api/prestamos/${id(i.prestamoId, 'prestamoId')}`,
      body: {
        modo: 'socio',
        socioId: i.socioId ? id(i.socioId, 'socioId') : null,
        ...(i.socioId && i.socioPorcentaje != null ? { socioPorcentaje: Number(i.socioPorcentaje) } : {}),
      },
    }),
    mensaje: (i) => (i.socioId ? `Préstamo de ${i.clienteNombre} asignado al socio ${i.socioNombre || ''}${i.socioPorcentaje != null ? ` (${i.socioPorcentaje}%)` : ''}.` : `Se quitó el socio del préstamo de ${i.clienteNombre}.`) },
]

const LEGADAS = DEFS_LEGADAS.map((d) => ({
  nombre: d.function.name,
  tipo: LEGADAS_CONSULTA.includes(d.function.name) ? 'consulta' : 'accion',
  descripcion: d.function.description,
  parametros: d.function.parameters,
  roles: LEGADAS_DEL_COBRADOR.includes(d.function.name) ? AMBOS : DUENO,
  legada: true,
  ...(LEGADAS_OCULTAS.includes(d.function.name) && { oculta: true }),
}))

/** Lo que Lucas NO hace, a propósito, y dónde se hace (el prompt lo lee de aquí). */
export const FUERA_DEL_CATALOGO = [
  { que: 'Borrar un cliente', pantalla: 'Clientes → ficha del cliente → Eliminar cliente' },
  { que: 'Borrar un préstamo antiguo o que ya tiene pagos registrados', pantalla: 'la ficha del préstamo, en Clientes' },
  { que: 'Mandar recordatorios o mensajes de WhatsApp', pantalla: 'la ficha del cliente o su préstamo, botón de WhatsApp' },
  { que: 'Un informe que no está en Reportes (listas a la medida con otros filtros), o «Listado de cobros» y «Todo en bruto»', pantalla: 'Más → Reportes' },
  { que: 'Cerrar o reabrir la caja, corregir un cierre', pantalla: 'Más → Caja' },
  { que: 'Cambiar el plan o pagar la suscripción', pantalla: 'Más → Mi plan' },
  { que: 'Cambiar la contraseña o el correo de un cobrador, o eliminarlo', pantalla: 'Más → Cobradores' },
  { que: 'Repartir utilidades o registrar aportes/retiros de socios', pantalla: 'Más → Socios' },
  { que: 'Borrar un movimiento de capital', pantalla: 'Más → Capital' },
  { que: 'Configuración del negocio (mora, días sin cobro, notificaciones)', pantalla: 'Más → Configuración' },
]

export const CATALOGO = [
  ...LEGADAS,
  ...CONSULTAS.map((e) => ({ ...e, tipo: 'consulta' })),
  ...ACCIONES.map((e) => ({ ...e, tipo: 'accion' })),
]

const POR_NOMBRE = new Map(CATALOGO.map((e) => [e.nombre, e]))

/** La entrada del catálogo por nombre. */
export function entrada(nombre) {
  return POR_NOMBRE.get(nombre)
}

/** Las herramientas que ve el modelo, en formato OpenAI/DeepSeek. */
export function herramientasPara(rol) {
  return CATALOGO.filter((e) => e.roles.includes(rol) && !e.oculta).map((e) => ({
    type: 'function',
    function: { name: e.nombre, description: e.descripcion, parameters: e.parametros },
  }))
}
