/* La tarjeta de confirmar de una acción NUEVA del catálogo: título y lo que va
   a pasar, con nombres y montos, nunca ids. Las 10 de antes siguen con
   `buildDisplayData` de la ruta del chat. Plan 2026-12-04-lucas-super-empleado. */

const TITULOS = {
  edit_client: 'Cambiar datos del cliente', quitar_de_ruta: 'Sacar de la ruta', renovar_prestamo: 'Renovar préstamo',
  anular_pago: 'Anular pago', cambiar_fecha_pago: 'Cambiar fecha del pago', aprobar_gasto: 'Revisar gasto',
  borrar_gasto: 'Borrar gasto', pasar_entre_cuentas: 'Pasar plata entre cuentas', crear_cuenta_de_pago: 'Crear cuenta',
  aprobar_prestamo: 'Aprobar préstamo', rechazar_prestamo: 'Rechazar préstamo', marcar_festivo: 'Día sin cobro',
  marcar_clavo: 'Clavo', crear_cobrador: 'Crear cobrador',
  cambiar_cuenta_prestamo: 'Cambiar cuenta del préstamo',
  cambiar_cuenta_pago: 'Cambiar cuenta del pago',
  cuadrar_caja_por_cuenta: 'Cuadrar capital y cuentas',
  eliminar_prestamo_duplicado: 'Eliminar préstamo duplicado',
  asignar_cobrador_a_ruta: 'Asignar cobrador a ruta',
  editar_cobrador: 'Actualizar cobrador',
  crear_socio: 'Crear socio',
  asignar_socio_prestamo: 'Asignar socio al préstamo',
}
const ETIQUETAS = {
  clienteNombre: 'Cliente', nombre: 'Nombre', cedula: 'Cédula', telefono: 'Teléfono', direccion: 'Dirección',
  referencia: 'Referencia', notas: 'Notas', rutaNombre: 'Ruta', montoPrestado: 'Monto', monto: 'Monto',
  tasaInteres: 'Interés', diasPlazo: 'Plazo', frecuencia: 'Frecuencia', fechaInicio: 'Desde', fechaPago: 'Fecha',
  descripcionGasto: 'Gasto', estado: 'Queda', desdeNombre: 'Sale de', haciaNombre: 'Entra a', nota: 'Nota',
  motivo: 'Motivo', fecha: 'Fecha', esDelCobrador: 'Del cobrador', esClavo: 'Clavo', yaAbonado: 'Ya pagó',
  email: 'Correo para entrar', cuentaNombre: 'Cuenta',
  cobradorNombre: 'Cobrador', activo: 'Activo', socioNombre: 'Socio', socioPorcentaje: 'Participación',
  porcentajeDefault: 'Porcentaje por defecto',
  puedeCrearPrestamos: 'Puede crear préstamos', puedeCrearClientes: 'Puede crear clientes',
  puedeEditarClientes: 'Puede editar clientes', puedeReportarGastos: 'Puede reportar gastos',
  puedeVerSaldoCaja: 'Puede ver saldo de caja', puedeVerCapital: 'Puede ver capital',
  puedeVerCapitalRuta: 'Puede ver capital de ruta', puedeAplicarDescuentos: 'Puede aplicar descuentos',
  puedeGestionarRutas: 'Puede gestionar rutas',
}
const COLORES = { anular_pago: 'warning', borrar_gasto: 'warning', rechazar_prestamo: 'warning', marcar_clavo: 'warning', eliminar_prestamo_duplicado: 'warning', cuadrar_caja_por_cuenta: 'success' }
const pesos = (n) => `$${Math.round(Number(n) || 0).toLocaleString('es-CO')}`

function valor(k, v) {
  if (/^monto|yaAbonado/.test(k)) return pesos(v)
  if (k === 'tasaInteres' || k === 'socioPorcentaje' || k === 'porcentajeDefault') return `${v} %`
  if (k === 'diasPlazo') return `${v} días`
  if (typeof v === 'boolean') return v ? 'Sí' : 'No'
  return String(v)
}

/** @returns {{ titulo: string, fields: {label:string,value:string}[], color: string, pide?: object[] }} */
export function tarjetaGenerica(e, input = {}) {
  const fields = Object.entries(input)
    .filter(([k, v]) => ETIQUETAS[k] && v !== undefined && v !== null && v !== '')
    .map(([k, v]) => ({ label: ETIQUETAS[k], value: valor(k, v) }))
  // Lo que se escribe EN la tarjeta (una contraseña): ver `pideEnTarjeta` en el catálogo.
  return { titulo: TITULOS[e?.nombre] ?? 'Confirmar', fields, color: COLORES[e?.nombre] ?? 'info', ...(e?.pideEnTarjeta ? { pide: e.pideEnTarjeta } : {}) }
}

/** La entrada sin lo que se pide en la tarjeta: si el modelo lo puso, no se guarda ni se muestra. */
export function sinLoQuePideLaTarjeta(e, input = {}) {
  if (!e?.pideEnTarjeta) return input
  const fuera = new Set(e.pideEnTarjeta.map((c) => c.campo))
  return Object.fromEntries(Object.entries(input).filter(([k]) => !fuera.has(k)))
}
