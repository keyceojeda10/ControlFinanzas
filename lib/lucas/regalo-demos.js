/* ══ EL VIDEO DE LA PRESENTACIÓN DE LUCAS ═════════════════════════════════════
 *
 * Carlos, 5 dic 2026: «que vayan pasando como si fuera una diapositiva… como un
 * pequeño video de las conversaciones, lo que se va escribiendo, lo que se va
 * pidiendo, cómo Lucas va contestando… que la gente diga wow, voy a usar esto».
 *
 * Seis escenas que pasan solas, como historias. En cada una: un titular, la
 * persona escribe, Lucas piensa y contesta con la MISMA pieza del chat (tarjeta
 * blanca, botones, archivo, ayuda), y se ve el toque que lo resuelve. Nombres y
 * cifras inventados, y la pantalla dice «Ejemplo»: no se enseña plata de nadie.
 */
export const DEMOS = [
  {
    id: 'cobrar', titular: 'Anota los cobros con una frase',
    dice: 'María me pagó 20 mil',
    respuesta: { tipo: 'tarjeta', ceja: 'Para confirmar', titulo: 'Registrar pago', cifra: '$20.000', filas: [['Cliente', 'María Ruiz'], ['Le queda debiendo', '$180.000']], boton: 'Confirmar' },
    final: 'Listo: pago de María anotado',
  },
  {
    id: 'preguntar', titular: 'Pregúntale lo que sea de tu negocio',
    dice: '¿Quién me debe más?',
    respuesta: { tipo: 'texto', texto: 'Los que más te deben:', lista: [['Pedro Gómez', '$1.250.000'], ['Ana Torres', '$860.000'], ['Luis Mejía', '$540.000']] },
    final: null,
  },
  {
    id: 'prestar', titular: 'Presta sin equivocarte',
    dice: 'Préstale 500 mil a Juan al 20 % semanal',
    respuesta: { tipo: 'botones', texto: '¿Cómo le cobras el interés?', opciones: [{ texto: 'Como siempre', detalle: 'Como presta tu negocio' }, { texto: 'Clásico', detalle: 'El % es por mes; cuota pareja' }, { texto: 'De una vez', detalle: 'El % una sola vez sobre todo el préstamo' }] },
    toca: 1,
    final: 'Préstamo listo para confirmar',
  },
  {
    id: 'cuaderno', titular: 'Pasa tu cuaderno con una foto',
    dice: 'Te mando mi cuaderno',
    foto: true,
    respuesta: { tipo: 'cuaderno', titulo: 'Leí 12 clientes', detalle: '$4.800.000 prestados · a 2 les falta la tasa', boton: 'Revisar y cargar' },
    final: null,
  },
  {
    id: 'informe', titular: 'Pídele informes en PDF o Excel',
    dice: 'Mándame en PDF lo que entró esta semana',
    respuesta: { tipo: 'archivo', titulo: 'Lo que entró', detalle: 'Semana · PDF', boton: 'Descargar PDF' },
    final: 'PDF listo para mandar a tu contador',
  },
  {
    id: 'aprender', titular: 'Y te enseña a usar la app',
    dice: '¿Cómo creo una ruta?',
    respuesta: { tipo: 'ayuda', titulo: 'Cómo crear una ruta', filas: ['Ver el video · 1 min', 'Leer la guía paso a paso'] },
    final: null,
  },
]

/* El cobrador no presta, no pide informes ni pasa el cuaderno: su video enseña
   lo que SÍ hace con Lucas en la calle (sus herramientas: LEGADAS_DEL_COBRADOR). */
export const DEMOS_COBRADOR = [
  DEMOS[0],
  {
    id: 'gasto', titular: 'Anota tus gastos sin parar',
    dice: 'Gasté 15 mil en gasolina',
    respuesta: { tipo: 'tarjeta', ceja: 'Para confirmar', titulo: 'Registrar gasto', cifra: '$15.000', filas: [['Descripción', 'Gasolina'], ['Fecha', 'Hoy']], boton: 'Confirmar' },
    final: 'Listo: gasto anotado',
  },
  {
    id: 'faltan', titular: 'Sabe a quién te falta cobrar',
    dice: '¿A quién me falta cobrar hoy?',
    respuesta: { tipo: 'texto', texto: 'Te faltan 3 de hoy:', lista: [['Rosa Díaz', '$20.000'], ['Jorge Peña', '$15.000'], ['Elena Ruiz', '$12.000']] },
    final: null,
  },
  {
    id: 'aprender', titular: 'Y te enseña a usar la app',
    dice: '¿Cómo registro un pago?',
    respuesta: { tipo: 'ayuda', titulo: 'Cómo registrar un pago', filas: ['Ver el video · 1 min', 'Leer la guía paso a paso'] },
    final: null,
  },
]

/** Dónde lo encuentra, con las palabras de cada sitio. */
export const DONDE_ESTA = [
  { id: 'flotante', titulo: 'El botón redondo', detalle: 'Abajo a la derecha, en casi todas las pantallas' },
  { id: 'mas', titulo: 'En el +', detalle: 'Arriba del todo: «Pregúntale a Lucas»' },
  { id: 'fichas', titulo: 'En cada cliente y préstamo', detalle: '«Pregúntale a Lucas»: ya sabe de quién hablas' },
]
