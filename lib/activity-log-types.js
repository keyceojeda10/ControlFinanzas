// lib/activity-log-types.js — cómo se lee cada acción del historial.
//
// ── POR QUÉ ESTÁN TODAS ────────────────────────────────────────────────────
//
// La pantalla cae al CÓDIGO CRUDO cuando la acción no está aquí
// (`actividad/page.jsx:369`: `ACCIONES[item.accion] || { label: item.accion }`),
// así que el dueño leía «registrar_aporte», «crear_socio» y «renovar_prestamo»
// en su historial. Lo reportó viendo la pantalla.
//
// Y no eran tres: el sistema escribe **48 códigos** distintos y aquí había
// **15**. Los otros 33 salían en crudo, con guiones bajos, esperando a que
// alguien tropezara con cada uno.
//
// La regla de este archivo: **si el código se escribe en algún sitio, aquí
// tiene su frase**. En el idioma del dueño y en pasado, que es como se lee un
// historial: «Creó préstamo», no «crear_prestamo».
//
// ⚠ Al añadir una acción nueva en un endpoint, añadirla TAMBIÉN aquí. Lo caza
// `lib/__tests__/acciones-con-nombre.test.js`, que compara este mapa contra los
// `accion: '...'` que hay en el código.
//
// Los iconos disponibles los pinta `actividad/page.jsx`: banknotes, user-plus,
// pencil, trash, map, calculator, arrows, receipt. Uno que no esté ahí no se
// dibuja — y una fila sin icono se lee peor que una con el genérico.
export const ACCIONES = {
  crear_prestamo:    { label: 'Creó préstamo',        icon: 'banknotes',   color: '#22c55e' },
  editar_prestamo:   { label: 'Editó préstamo',       icon: 'pencil',      color: '#f59e0b' },
  eliminar_prestamo: { label: 'Eliminó préstamo',     icon: 'trash',       color: '#ef4444' },
  registrar_pago:    { label: 'Registró pago',        icon: 'check',       color: '#22c55e' },
  editar_pago:       { label: 'Editó fecha de pago',  icon: 'pencil',      color: '#f59e0b' },
  anular_pago:       { label: 'Anuló pago',           icon: 'trash',       color: '#ef4444' },
  reemplazar_pago_anulado: { label: 'Registró de nuevo un pago anulado', icon: 'pencil', color: '#f59e0b' },
  crear_cliente:     { label: 'Creó cliente',          icon: 'user-plus',   color: '#3b82f6' },
  editar_cliente:    { label: 'Editó cliente',         icon: 'pencil',      color: '#f59e0b' },
  eliminar_cliente:  { label: 'Eliminó cliente',       icon: 'trash',       color: '#ef4444' },
  calificar_cliente: { label: 'Calificó cliente',      icon: 'star',        color: '#f59e0b' },
  crear_ruta:        { label: 'Creó ruta',             icon: 'map',         color: '#8b5cf6' },
  // Quién le cambió el cobrador, el nombre o la borró (DETALLES-RUTAS #37).
  asignar_cobrador_ruta: { label: 'Cambió el cobrador de una ruta', icon: 'map', color: '#8b5cf6' },
  renombrar_ruta:    { label: 'Renombró ruta',         icon: 'pencil',      color: '#f59e0b' },
  cuenta_ruta:       { label: 'Cambió la cuenta de una ruta', icon: 'pencil', color: '#f59e0b' },
  eliminar_ruta:     { label: 'Eliminó ruta',          icon: 'trash',       color: '#ef4444' },
  // La corrección del 18 oct 2026: cobros que se guardaron dos veces por el corte de 8 s.
  corregir_cobro_duplicado: { label: 'Corrección del sistema: cobro duplicado', icon: 'trash', color: '#ef4444' },
  crear_cobrador:    { label: 'Creó cobrador',         icon: 'user-plus',   color: '#8b5cf6' },
  cierre_caja:       { label: 'Cerró caja',            icon: 'calculator',  color: '#f59e0b' },
  // Con verbo, como todas: tras el nombre se leía «Sofía Restrepo movimiento de
  // capital» (QA, 19 oct 2026). Una fila suelta casi nunca la usa —lleva la
  // frase de su tipo, «metió plata al capital» (`leerSuceso`)—; la usa la tanda:
  // «hizo 2 movimientos de capital».
  movimiento_capital:{ label: 'Hizo movimiento de capital', icon: 'arrows', color: '#3b82f6' },
  registrar_gasto:   { label: 'Registró gasto',        icon: 'receipt',     color: '#ef4444' },
  editar_configuracion: { label: 'Cambió configuración', icon: 'pencil',    color: '#8b5cf6' },
  unir_rutas:        { label: 'Unió dos rutas',        icon: 'map',       color: '#3b82f6' },
  adicionales_cambiados: { label: 'Cambió cobradores o rutas adicionales', icon: 'pencil', color: '#8b5cf6' },
  adicionales_comprados: { label: 'Compró cobradores o rutas adicionales', icon: 'user-plus', color: '#22c55e' },

  // ── PRÉSTAMOS ──
  renovar_prestamo:  { label: 'Renovó préstamo',       icon: 'banknotes',  color: '#22c55e' },
  // Renovar sin entregar plata: la deuda más el interés pactado, desde hoy. Ver lib/financiar.js.
  financiar_prestamo: { label: 'Financió el saldo',    icon: 'banknotes',  color: '#22c55e' },
  ver_como_cobrador: { label: 'Vio la app como su cobrador', icon: 'eye', color: '#3298d4' },
  // Estas tres van escritas en un ternario —`accion: marcar ? 'x' : 'y'`— y por
  // eso se me escaparon en el primer barrido. «Clavo» es la palabra del dueño
  // para la tarjeta que ya no se recupera; no se traduce a otra cosa.
  solicitar_prestamo: { label: 'Solicitó préstamo',    icon: 'banknotes',  color: '#f59e0b' },
  marcar_clavo:      { label: 'Marcó tarjeta clavo',   icon: 'trash',      color: '#ef4444' },
  desmarcar_clavo:   { label: 'Quitó de tarjetas clavo', icon: 'banknotes', color: '#22c55e' },
  aprobar_prestamo:  { label: 'Aprobó préstamo',       icon: 'check',      color: '#22c55e' },
  // Lucas o el dueño corrigen de qué cuenta salió la plata de un préstamo de hoy (5 dic 2026).
  cambiar_cuenta_desembolso: { label: 'Cambió la cuenta del préstamo', icon: 'pencil', color: '#3b82f6' },
  rechazar_prestamo: { label: 'Rechazó préstamo',      icon: 'trash',      color: '#ef4444' },
  pago_aprobado:     { label: 'Aprobó pago',           icon: 'check',      color: '#22c55e' },
  anular_pago_fallo: { label: 'No pudo anular el pago', icon: 'trash',     color: '#ef4444' },

  // ── SOCIOS ──
  crear_socio:       { label: 'Creó socio',            icon: 'user-plus',  color: '#8b5cf6' },
  editar_socio:      { label: 'Editó socio',           icon: 'pencil',     color: '#f59e0b' },
  eliminar_socio:    { label: 'Eliminó socio',         icon: 'trash',      color: '#ef4444' },
  asignar_socio_prestamo: { label: 'Puso socio al préstamo',   icon: 'user-plus', color: '#8b5cf6' },
  quitar_socio_prestamo:  { label: 'Quitó socio del préstamo', icon: 'user-plus', color: '#ef4444' },
  // El aporte y el retiro NO se dicen igual aunque compartan endpoint: uno mete
  // plata al negocio y el otro la saca.
  registrar_aporte:  { label: 'Registró aporte',       icon: 'arrows',     color: '#22c55e' },
  registrar_retiro_socio: { label: 'Registró retiro de socio', icon: 'arrows', color: '#ef4444' },
  eliminar_aporte:   { label: 'Eliminó aporte',        icon: 'trash',      color: '#ef4444' },
  repartir_utilidades: { label: 'Repartió utilidades', icon: 'arrows',     color: '#22c55e' },

  // ── CAJA Y CAPITAL ──
  ajuste_cierre_caja: { label: 'Ajustó el cierre de caja', icon: 'calculator', color: '#f59e0b' },
  confirmar_cuadre:  { label: 'Confirmó el cuadre',    icon: 'calculator', color: '#22c55e' },
  movimiento_caja_manual: { label: 'Hizo movimiento de caja a mano', icon: 'arrows', color: '#3b82f6' },
  // Deshacer una corrección metida a mano. Se anota aparte de ponerla: en el
  // historial hay que poder ver quién la quitó y cuándo, no solo quién la puso.
  // Con verbo: tras el nombre se leía «Sofía corrección de caja deshecha».
  movimiento_caja_deshecho: { label: 'Deshizo corrección de caja', icon: 'arrows', color: '#3b82f6' },
  editar_movimiento_capital: { label: 'Editó movimiento de capital', icon: 'pencil', color: '#f59e0b' },
  eliminar_movimiento_capital: { label: 'Eliminó movimiento de capital', icon: 'trash', color: '#ef4444' },
  traslado_entre_cuentas: { label: 'Pasó plata entre cuentas', icon: 'arrows', color: '#3b82f6' },
  cuadre_de_cuentas: { label: 'Cuadró sus cuentas con lo que tiene', icon: 'arrows', color: '#3b82f6' },
  configurar_capital: { label: 'Configuró el capital', icon: 'calculator', color: '#8b5cf6' },
  eliminar_gasto:    { label: 'Eliminó gasto',         icon: 'trash',      color: '#ef4444' },
  // Lo que el dueño decide sobre el gasto de un cobrador (`/api/gastos/[id]`).
  // No se anotaba: el Historial no tenía cómo decir quién rechazó qué.
  aprobar_gasto:     { label: 'Aprobó gasto',          icon: 'check',      color: '#22c55e' },
  rechazar_gasto:    { label: 'Rechazó gasto',         icon: 'trash',      color: '#ef4444' },
  gasto_a_pendiente: { label: 'Devolvió gasto a pendiente', icon: 'arrows', color: '#f59e0b' },

  // ── OTRA CARTULINA A QUIEN YA DEBE (lib/dinero/permiso-prestamo.js) ──
  solicitud_permiso_prestamo: { label: 'Pidió permiso para prestar', icon: 'check', color: '#f59e0b' },
  // El orden de la ruta (19 nov 2026, lib/rutas/orden-de-ruta.js). `editar_ruta` lo
  // escribió soporte a mano al devolverle a INVERSIONESJYM el orden del respaldo.
  optimizar_ruta:          { label: 'Optimizó una ruta', icon: 'map', color: '#8b5cf6' },
  pedir_optimizar_ruta:    { label: 'Pidió optimizar una ruta', icon: 'map', color: '#f59e0b' },
  aprobar_optimizar_ruta:  { label: 'Aprobó optimizar una ruta', icon: 'check', color: '#22c55e' },
  rechazar_optimizar_ruta: { label: 'No aprobó optimizar una ruta', icon: 'trash', color: '#ef4444' },
  volver_orden_ruta:       { label: 'Volvió una ruta a su orden anterior', icon: 'arrows', color: '#3b82f6' },
  reordenar_ruta:          { label: 'Cambió el orden de una ruta', icon: 'arrows', color: '#8b5cf6' },
  editar_ruta:             { label: 'Cambió el orden de una ruta', icon: 'map', color: '#8b5cf6' },
  aprobar_permiso_prestamo:   { label: 'Dio permiso para prestar',   icon: 'check', color: '#22c55e' },
  rechazar_permiso_prestamo:  { label: 'No dio permiso para prestar', icon: 'trash', color: '#ef4444' },
  aviso_cliente_ya_registrado: { label: 'Avisó de un cliente que ya existía', icon: 'check', color: '#f59e0b' },

  // ── REAPERTURA DEL CIERRE ──
  // Son cuatro pasos del mismo trámite y se leen como tales: quién la pide,
  // quién la aprueba o la rechaza, y cuándo se abrió de verdad.
  solicitud_reapertura_cierre_caja: { label: 'Pidió reabrir la caja', icon: 'calculator', color: '#f59e0b' },
  aprobacion_reapertura_cierre_caja: { label: 'Aprobó reabrir la caja', icon: 'calculator', color: '#22c55e' },
  rechazo_reapertura_cierre_caja: { label: 'Rechazó reabrir la caja', icon: 'calculator', color: '#ef4444' },
  reapertura_cierre_caja: { label: 'Reabrió la caja',  icon: 'calculator', color: '#f59e0b' },
  deshacer_cierre_caja: { label: 'Deshizo el cierre de caja', icon: 'calculator', color: '#ef4444' },
  // La fila va a nombre del COBRADOR (el aviso lo manda la app y le llega a él):
  // «Camilo recordó cerrar la caja» decía que lo había hecho él.
  push_recordatorio_cierre: { label: 'Recibió aviso de cerrar la caja', icon: 'calculator', color: '#3b82f6' },

  // ── CLIENTES Y CRM ──
  reactivar_cliente: { label: 'Reactivó cliente',      icon: 'user-plus',  color: '#22c55e' },
  inactivar:         { label: 'Inactivó',              icon: 'trash',      color: '#ef4444' },
  reagendar_visita:  { label: 'Reagendó la visita',    icon: 'pencil',     color: '#f59e0b' },
  // El cobrador cerró la visita de hoy y luego el cliente sacó más plata. Deja
  // rastro a propósito: es una anotación borrada, y el dueño tiene que poder
  // ver por qué un cliente que constaba como visitado dejó de constarlo.
  reabrir_visita:    { label: 'Volvió a abrir la visita', icon: 'pencil',   color: '#f59e0b' },
  crm_nota:          { label: 'Dejó una nota',         icon: 'pencil',     color: '#3b82f6' },
  crm_email:         { label: 'Envió un correo',       icon: 'receipt',    color: '#3b82f6' },
  crm_actualizar:    { label: 'Actualizó el seguimiento', icon: 'pencil',  color: '#3b82f6' },

  // ── CUENTA Y DATOS ──
  carga_masiva:      { label: 'Importó clientes',      icon: 'user-plus',  color: '#3b82f6' },
  editar_organizacion: { label: 'Editó el negocio',    icon: 'pencil',     color: '#8b5cf6' },
  reiniciar_cuenta:  { label: 'Reinició la cuenta',    icon: 'trash',      color: '#ef4444' },
  revertir_demo:     { label: 'Quitó los datos de prueba', icon: 'trash',  color: '#ef4444' },

  /* No la hizo el dueño: la anota el sistema al crear clientes desde un lote de
     fotos, para saber si el OCR acierta. Sale en el historial porque ahí es
     donde se ve qué pasó ese día, y una fila sin frase saldría en crudo. */
  ocr_precision:     { label: 'Leyó cartulinas con IA', icon: 'user-plus', color: '#3b82f6' },

  // ── LAS QUE NO SON ACCIONES ──
  // `ninguna` y `test` existen en el código pero no describen nada que el dueño
  // haya hecho. Se nombran igual: sin frase salían en crudo, y «test» en el
  // historial de un negocio real da más miedo que información.
  ninguna:           { label: 'Sin cambios',           icon: 'pencil',     color: '#94a3b8' },
  test:              { label: 'Prueba del sistema',    icon: 'pencil',     color: '#94a3b8' },
}
