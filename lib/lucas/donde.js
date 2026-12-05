/* Dónde NO sale Lucas por fuera (formularios donde el flotante estorba). Una
   sola lista para el flotante y el botón de antes. */
export const RUTAS_SIN_LUCAS = ['/clientes/nuevo', '/prestamos/nuevo']
export const PATRON_SIN_LUCAS = /^\/clientes\/[^/]+\/editar/
