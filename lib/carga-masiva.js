// lib/carga-masiva.js — Lógica de parseo y validación para carga masiva
//
// Una cédula puede aparecer varias veces (un cliente con múltiples préstamos).
// Cada fila es: datos del cliente + (opcionalmente) un préstamo.
// Al importar se agrupan por cédula: se crea el cliente UNA vez y N préstamos.

import { calcularPrestamo } from '@/lib/calculos'
import { deducirCondiciones } from '@/lib/importar/deducir-condiciones'

// ⚠ Todo campo de ALIAS_COLUMNAS tiene que estar aqui: aplicarMapeo solo copia
// los de esta lista. El 21 jul se separo `numeroCuotas` de `diasPlazo` en los
// alias y no aqui, y desde entonces todo archivo con cuotas en vez de dias
// fallaba entero ("Plazo en dias (o numero de cuotas) debe ser mayor a 0"):
// la columna se detectaba, se enseñaba asignada, y se tiraba al aplicar.
const COLUMNAS = [
  'nombre', 'cedula', 'telefono', 'direccion', 'referencia',
  'tipo', 'montoPrestado', 'tasaInteres', 'diasPlazo', 'numeroCuotas', 'valorCuota', 'frecuencia',
  'modoInteres', 'fechaInicio', 'abonadoHasta', 'saldoActual', 'nota', 'diaCobroMes', 'rutaId',
]

const FRECUENCIAS_VALIDAS = ['diario', 'semanal', 'quincenal', 'mensual']
const TIPOS_VALIDOS = ['prestamo', 'mercancia']
const MODOS_VALIDOS = ['fijo', 'unico', 'saldo', 'lineal', 'lineal_dinamico', 'solo_interes', 'manual']

const ALIAS_COLUMNAS = {
  nombre: [
    'nombre', 'nombres', 'name', 'cliente', 'nombre del cliente', 'nombre completo',
    'nombres y apellidos', 'nombre cliente', 'razon social', 'titular',
    'nombre_cliente', 'nombrecliente', 'full name', 'deudor', 'prestatario',
  ],
  cedula: [
    'cedula', 'cédula', 'cc', 'documento', 'doc', 'identificacion', 'identificación',
    'nit', 'numero de documento', 'num documento', 'id', 'dni', 'rut',
    'numero documento', 'cedula cliente', 'num cedula', 'no documento',
    'numero de cedula', 'número de cédula', 'documento de identidad',
    'id cliente', 'identificador cliente', 'numero cliente', 'codigo cliente',
  ],
  telefono: [
    'telefono', 'teléfono', 'tel', 'celular', 'movil', 'móvil', 'phone', 'cell',
    'numero celular', 'numero de celular', 'num celular', 'whatsapp', 'wsp', 'wp',
    'numero de telefono', 'contacto', 'cel', 'telefono celular', 'telefono cliente',
  ],
  direccion: [
    'direccion', 'dirección', 'dir', 'domicilio', 'address', 'ubicacion', 'ubicación',
    'barrio', 'sector', 'direccion cliente', 'lugar', 'residencia',
  ],
  referencia: [
    'referencia', 'ref', 'referencia personal', 'nota', 'notas', 'observacion',
    'observaciones', 'comentario', 'garante', 'fiador', 'codeudor',
  ],
  tipo: [
    'tipo', 'tipo prestamo', 'tipo de prestamo', 'modalidad', 'clase',
    'tipo credito', 'tipo de credito',
  ],
  montoPrestado: [
    'montoprestado', 'monto prestado', 'monto', 'valor', 'capital', 'plata prestada',
    'plata', 'amount', 'valor prestado', 'prestamo', 'préstamo', 'cuanto se presto',
    'monto del prestamo', 'monto credito', 'valor del prestamo', 'desembolso',
    'valor prestamo', 'monto prestamo', 'dinero prestado', 'monto total',
    'capital prestado', 'valor credito', 'precio', 'precio de venta',
  ],
  tasaInteres: [
    'tasainteres', 'tasa interes', 'tasa de interes', 'tasa', 'interes', 'interés',
    'interest', 'porcentaje', 'tasa %', '% interes', 'rate', 'tasa mensual',
    'interes mensual', 'porcentaje interes', 'tasa de interés', 'porciento',
  ],
  // OJO: "dias" y "cuotas" NO son lo mismo y antes compartian este campo.
  // calcularPrestamo hace numPeriodos = ceil(dias / diasPeriodo), asi que un
  // Excel con "Cuotas: 20" + "semanal" generaba ceil(20/7) = 3 cuotas en vez
  // de 20: la cuota y el total quedaban mal por un factor de 7 (o 15, o 30).
  // Para cobro diario coincidia de casualidad, por eso paso desapercibido.
  diasPlazo: [
    'diasplazo', 'dias plazo', 'dias', 'plazo', 'dias de plazo', 'term',
    'plazo dias', 'plazo en dias', 'duracion', 'duración', 'periodo', 'tiempo',
  ],
  numeroCuotas: [
    'cuotas', 'numero de cuotas', 'num cuotas', 'cantidad de cuotas',
    'no cuotas', 'cantidad cuotas', 'cant cuotas', 'total cuotas', 'n cuotas',
  ],
  // El valor de CADA cuota, en plata. Si el archivo lo trae, manda: el prestamo
  // se crea con esa cuota y el total es cuota x numero de cuotas, identico al de
  // la app de donde viene. Solo alias de varias palabras: un "cuota" suelto
  // haria que "Cuotas pagadas" (un conteo) cayera aqui por subcadena.
  valorCuota: [
    'valor cuota', 'valor de cuota', 'valor de la cuota', 'valor cuota diaria',
    'monto cuota', 'monto de la cuota', 'cuota diaria', 'cuota fija', 'valor abono',
  ],
  frecuencia: [
    'frecuencia', 'freq', 'periodicidad', 'frequency', 'cada cuanto', 'cobro',
    'tipo cobro', 'periodo de cobro', 'forma de pago', 'frecuencia de pago',
    'frecuencia cobro', 'modalidad de pago',
  ],
  fechaInicio: [
    'fechainicio', 'fecha inicio', 'fecha de inicio', 'fecha', 'start date',
    'inicio', 'fecha prestamo', 'fecha del prestamo', 'fecha credito',
    'fecha desembolso', 'cuando se presto', 'date', 'f inicio', 'desde',
  ],
  abonadoHasta: [
    'abonadohasta', 'abonado hasta', 'abonado', 'ya pago', 'ya pagado',
    'pagado', 'total pagado', 'monto pagado', 'abono', 'abonos', 'paid',
    'cuanto ha pagado', 'pago previo', 'pagos previos', 'saldo pagado',
  ],
  saldoActual: [
    'saldo actual', 'saldo pendiente', 'saldo', 'balance', 'debe',
    'deuda actual', 'deuda', 'saldo deuda', 'monto pendiente',
    'balance pendiente', 'por cobrar', 'pendiente',
  ],
  modoInteres: [
    'modo interes', 'modo de interes', 'tipo interes', 'tipo de interes',
    'sistema interes', 'modalidad interes', 'como cobra',
  ],
  nota: [
    'nota prestamo', 'notas prestamo', 'observacion prestamo', 'comentario prestamo',
  ],
}

// Mismo mapa que obtenerDiasPorPeriodo en lib/calculos.js
const DIAS_POR_PERIODO = { diario: 1, semanal: 7, quincenal: 15, mensual: 30 }

function normalizar(str) {
  return String(str).trim().toLowerCase()
    .replace(/[áàäâã]/g, 'a').replace(/[éèëê]/g, 'e').replace(/[íìïî]/g, 'i')
    .replace(/[óòöôõ]/g, 'o').replace(/[úùüû]/g, 'u').replace(/ñ/g, 'n')
    .replace(/[_\-\.#*]+/g, ' ').replace(/\s+/g, ' ').trim()
}

/**
 * Convierte a numero respetando el separador de miles del archivo.
 *
 * La version anterior hacia `s.replace(',', '.')` — solo la PRIMERA coma — y
 * eso destrozaba el formato con coma de miles, que es lo que sale al exportar
 * de Google Sheets o de apps en locale US:
 *     "500,000"    -> "500.000"  -> 500        (mil veces mas chico)
 *     "1,500,000"  -> "1.500000" -> 1.5
 * El prestamista subia su cartera, veia montos absurdos y se iba.
 *
 * Regla: si hay ambos separadores, el ULTIMO es el decimal. Si hay uno solo,
 * es de miles cuando parte el numero en grupos exactos de 3.
 */
function parsearNumero(valor) {
  if (valor == null || valor === '') return 0
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : 0

  const bruto = String(valor).trim()
  // Negativo por signo o por notacion contable "(1.200)"
  const negativo = /^-/.test(bruto) || /^\(.*\)$/.test(bruto)

  let s = bruto.replace(/[^\d.,]/g, '')
  if (!s) return 0

  const ultPunto = s.lastIndexOf('.')
  const ultComa = s.lastIndexOf(',')

  if (ultPunto >= 0 && ultComa >= 0) {
    const dec = Math.max(ultPunto, ultComa)
    const separadorMiles = dec === ultPunto ? /,/g : /\./g
    s = s.slice(0, dec).replace(separadorMiles, '') + '.' + s.slice(dec + 1)
  } else if (ultComa >= 0) {
    s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(/,/g, '.')
  } else if (ultPunto >= 0) {
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  }

  const n = Number(s)
  if (!Number.isFinite(n)) return 0
  return negativo ? -Math.abs(n) : n
}

/**
 * Detecta automáticamente a qué campo interno corresponde cada columna del Excel.
 * Retorna { mapeo: { headerOriginal: campoInterno }, sinMapear: [...] }
 */
export function detectarColumnas(headersOriginales) {
  const mapeo = {}
  const usados = new Set()
  const sinMapear = []

  // Pass 1: exact matches only (prevents substring from stealing slots)
  for (const header of headersOriginales) {
    const norm = normalizar(header)
    if (!norm) continue
    for (const [campo, aliases] of Object.entries(ALIAS_COLUMNAS)) {
      if (usados.has(campo)) continue
      if (aliases.some(a => normalizar(a) === norm)) {
        mapeo[header] = campo
        usados.add(campo)
        break
      }
    }
  }

  // Pass 2: substring matches for remaining headers (skip short aliases)
  for (const header of headersOriginales) {
    if (mapeo[header]) continue
    const norm = normalizar(header)
    if (!norm) continue
    for (const [campo, aliases] of Object.entries(ALIAS_COLUMNAS)) {
      if (usados.has(campo)) continue
      if (aliases.some(a => {
        const na = normalizar(a)
        if (na.length < 4) return false
        return norm.includes(na) || na.includes(norm)
      })) {
        mapeo[header] = campo
        usados.add(campo)
        break
      }
    }
    if (!mapeo[header]) sinMapear.push(header)
  }

  return { mapeo, sinMapear }
}

export function corregirMapeoConDatos(mapeo, filasMuestra) {
  if (!filasMuestra || filasMuestra.length === 0) return mapeo
  const nuevo = { ...mapeo }

  const headerDiasPlazo = Object.entries(nuevo).find(([, c]) => c === 'diasPlazo')?.[0]
  if (headerDiasPlazo && !Object.values(nuevo).includes('frecuencia')) {
    const valores = filasMuestra.slice(0, 10).map(f => String(f[headerDiasPlazo] || '').trim().toLowerCase())
    const frecTextos = ['diario', 'semanal', 'quincenal', 'mensual', 'daily', 'weekly', 'monthly']
    if (valores.filter(Boolean).some(v => frecTextos.includes(v))) {
      nuevo[headerDiasPlazo] = 'frecuencia'
      // Si el archivo ya trae el plazo en otra columna ("Cantidad cuotas"), no
      // hay nada que buscar. Antes se buscaba igual y "Valor cuota" (42.800,
      // plata) acababa TAMBIEN como numero de cuotas.
      const yaHayPlazo = Object.values(nuevo).some(c => c === 'numeroCuotas' || c === 'diasPlazo')
      const headersLibres = yaHayPlazo ? [] : Object.keys(filasMuestra[0] || {}).filter(h => !nuevo[h])
      // Fuera las columnas de plata ("Valor cuota", "Saldo") y los conteos
      // parciales ("Cuotas pagadas", "Cuotas pendientes"): no son el plazo.
      const NO_ES_EL_PLAZO = ['valor', 'monto', 'saldo', 'pagad', 'pendiente', 'restante', 'vencid']
      const candidatos = headersLibres
        .map(h => ({ h, norm: normalizar(h) }))
        .filter(({ norm }) => norm.includes('cuota') || norm.includes('cantidad') || norm.includes('plazo'))
        .filter(({ norm }) => !NO_ES_EL_PLAZO.some(p => norm.includes(p)))
        .sort((a, b) => {
          const pa = a.norm.includes('cantidad') || a.norm.includes('numero') || a.norm.includes('total') ? 0 : 1
          const pb = b.norm.includes('cantidad') || b.norm.includes('numero') || b.norm.includes('total') ? 0 : 1
          return pa - pb
        })
      for (const { h } of candidatos) {
        const vals = filasMuestra.slice(0, 5).map(f => Number(f[h]))
        if (vals.some(v => v > 0 && Number.isFinite(v))) {
          // Si el encabezado habla de cuotas, va al campo de cuotas: validarFila
          // lo convierte a dias segun la frecuencia.
          nuevo[h] = normalizar(h).includes('cuota') ? 'numeroCuotas' : 'diasPlazo'
          break
        }
      }
    }
  }

  /* ⚠ «CUOTA» A SECAS ES EL VALOR DE LA CUOTA SI SUS NÚMEROS SON PLATA
     (DETALLES-CARTERA #3). Por el título caía en «Número de cuotas» y el
     préstamo salía de 16.000 cuotas. Nadie presta a mil cuotas: si la mitad de
     los valores pasa de 1.000, es la cuota en pesos. */
  const headerCuotas = Object.entries(nuevo).find(([, c]) => c === 'numeroCuotas')?.[0]
  if (headerCuotas && !Object.values(nuevo).includes('valorCuota')) {
    const vals = filasMuestra.slice(0, 20).map(f => parsearNumero(f[headerCuotas])).filter(v => v > 0).sort((a, b) => a - b)
    if (vals.length && vals[Math.floor(vals.length / 2)] >= 1000) nuevo[headerCuotas] = 'valorCuota'
  }

  return nuevo
}

const CAMPOS_LABELS = {
  nombre: 'Nombre',
  cedula: 'Cédula / Documento',
  telefono: 'Teléfono',
  direccion: 'Dirección',
  referencia: 'Referencia',
  tipo: 'Tipo (préstamo/mercancía)',
  montoPrestado: 'Monto prestado',
  tasaInteres: 'Tasa de interés (%)',
  diasPlazo: 'Plazo en días',
  numeroCuotas: 'Número de cuotas',
  valorCuota: 'Valor de la cuota',
  frecuencia: 'Frecuencia de cobro',
  fechaInicio: 'Fecha de inicio',
  abonadoHasta: 'Ya pagado / abonado',
  saldoActual: 'Saldo actual (debe)',
  modoInteres: 'Modo de interés',
  nota: 'Nota del préstamo',
}

export { CAMPOS_LABELS }

/**
 * Aplica el mapeo de columnas a las filas crudas del Excel.
 * Retorna filas con las claves internas (nombre, cedula, etc.)
 */
export function aplicarMapeo(filasCrudas, mapeo) {
  const invertido = {}
  for (const [headerOriginal, campoInterno] of Object.entries(mapeo)) {
    invertido[campoInterno] = headerOriginal
  }

  return filasCrudas.map(fila => {
    const obj = {}
    for (const campo of COLUMNAS) {
      const headerOriginal = invertido[campo]
      if (headerOriginal && fila[headerOriginal] !== undefined) {
        obj[campo] = fila[headerOriginal]
      } else {
        obj[campo] = ''
      }
    }
    return obj
  }).filter(obj => String(obj.nombre || '').trim() || String(obj.cedula || '').trim())
}

/**
 * Normaliza una fecha en varios formatos a YYYY-MM-DD.
 */
export function normalizarFecha(valor) {
  if (!valor) return null
  const s = String(valor).trim()

  // Número de serie de Excel, también con decimales. «2026-10-06» llegaba como
  // 46300,79 desde un CSV (DETALLES-CARTERA #3): la medianoche del 6 corrida
  // por la zona del navegador al 5 a las 7 p. m. Se redondea al día más
  // cercano: así vuelve al 6, y una celda de solo fecha (entera) no cambia.
  if (/^\d{5}([.,]\d+)?$/.test(s)) {
    const d = new Date((Math.round(Number(s.replace(',', '.'))) - 25569) * 86400000)
    return d.toISOString().slice(0, 10)
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/^(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})$/)
  if (dmy) {
    const [, dd, mm, yyyy] = dmy
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`
  }

  // YYYY-MM-DD or YYYY/MM/DD
  const ymd = s.match(/^(\d{4})[/\-](\d{1,2})[/\-](\d{1,2})$/)
  if (ymd) {
    const [, yyyy, mm, dd] = ymd
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`
  }

  return null
}

/**
 * Normaliza la frecuencia (acepta variantes comunes)
 */
function normalizarFrecuencia(valor) {
  if (!valor) return 'diario'
  const s = String(valor).trim().toLowerCase()
  const alias = {
    diario: 'diario', d: 'diario', dia: 'diario', daily: 'diario',
    semanal: 'semanal', s: 'semanal', semana: 'semanal', weekly: 'semanal',
    quincenal: 'quincenal', q: 'quincenal', quincena: 'quincenal',
    mensual: 'mensual', m: 'mensual', mes: 'mensual', monthly: 'mensual',
  }
  return alias[s] || null
}

/**
 * Normaliza el tipo de préstamo
 */
function normalizarTipo(valor) {
  if (!valor) return 'prestamo'
  const s = String(valor).trim().toLowerCase()
  const alias = {
    prestamo: 'prestamo', préstamo: 'prestamo', p: 'prestamo', dinero: 'prestamo',
    mercancia: 'mercancia', mercancía: 'mercancia', m: 'mercancia', articulo: 'mercancia',
  }
  return alias[s] || null
}

export function normalizarModoInteres(valor) {
  if (!valor) return 'fijo'
  const s = normalizar(valor)
  if (MODOS_VALIDOS.includes(s)) return s
  const alias = {
    clasico: 'fijo', 'cuota fija': 'fijo', fijo: 'fijo',
    unico: 'unico', 'de una vez': 'unico', 'tasa unica': 'unico',
    'sobre saldo': 'saldo', frances: 'saldo', saldo: 'saldo',
    lineal: 'lineal', decreciente: 'lineal',
    'decreciente dinamico': 'lineal_dinamico', 'lineal dinamico': 'lineal_dinamico',
    'solo interes': 'solo_interes', 'solo intereses': 'solo_interes', globo: 'solo_interes', abierto: 'solo_interes',
    manual: 'manual',
  }
  return alias[s] || null
}

/**
 * El calculo de un prestamo importado. Lo usan la validacion (lo que ve el
 * prestamista antes de importar) y el API que lo crea: tienen que dar LO MISMO.
 */
export function calcularPrestamoImportado({ montoPrestado, tasaInteres, diasPlazo, fechaInicio, frecuencia, valorCuota, modoInteres = 'fijo' }) {
  const modo = normalizarModoInteres(modoInteres) || 'fijo'
  const cuota = Number(valorCuota) || 0
  if (cuota > 0 && (modo === 'fijo' || modo === 'manual')) {
    return calcularPrestamo({
      montoPrestado, tasaInteres: 0, diasPlazo, fechaInicio, frecuencia,
      cuotaManual: cuota, modoInteres: 'manual',
    })
  }
  return calcularPrestamo({
    montoPrestado, tasaInteres, diasPlazo, fechaInicio, frecuencia,
    modoInteres: modo,
    ...(cuota > 0 && modo === 'saldo' ? { cuotaManual: cuota } : {}),
  })
}

/* ══ LA HUELLA DE UN PRÉSTAMO: PARA NO CREARLO DOS VECES ═══════════════════
 *
 * 23 sep 2026. Un prestamista importó su archivo (83 préstamos), dos filas se
 * quedaron fuera por error y volvió a subir EL MISMO archivo para rescatarlas.
 * La revisión le decía «Cliente X ya existe. Se agregarán los préstamos al
 * cliente existente» en las 83 y le ofrecía «Importar 83 clientes»: el botón
 * habría creado los 83 préstamos OTRA VEZ, con sus desembolsos y sus abonos
 * previos. Nada lo impedía.
 *
 * Añadir un préstamo NUEVO a un cliente que ya existe está bien —para eso está
 * el aviso—; lo que no puede pasar es volver a crear EL MISMO. Mismo cliente,
 * mismo monto, misma fecha de inicio y misma frecuencia es el mismo préstamo.
 * La fecha va como YYYY-MM-DD: en la base es la medianoche de Bogotá (T05:00Z) y
 * en la fila, el texto que ya normalizó `normalizarFecha`.
 */
export function huellaPrestamo({ montoPrestado, fechaInicio, frecuencia }) {
  const f = fechaInicio instanceof Date ? fechaInicio.toISOString() : String(fechaInicio ?? '')
  return `${Math.round(Number(montoPrestado) || 0)}|${f.slice(0, 10)}|${frecuencia || 'diario'}`
}

/* ══ LA CÉDULA DE UNA FILA — I5, 24 sep 2026 ═════════════════════════════════
 *
 * La misma cuenta que `validarFila` hacía suelta: la trimeada sin puntos ni
 * espacios, o el `SIN-<NOMBRE>` generado si no trae cédula pero sí nombre.
 * `validarCartera` la necesita ANTES de validar, para preguntarle a la base
 * qué clientes ya existen — y tiene que preguntar con la MISMA llave que
 * `validarFila` va a mirar, o los `SIN-<NOMBRE>` de un PDF nunca se encuentran
 * (la planilla de Crossbox no trae cédula: sin esto, cada reintento del mismo
 * archivo se veía como clientes nuevos, y `excedePlan` podía bloquear sin
 * motivo). Antes `validarCartera` sacaba la cédula con `.replace(/\D/g, '')`
 * (solo dígitos) mientras esta función limpiaba puntos y espacios: dos llaves
 * distintas para el mismo cliente.
 */
export function cedulaDeFila(fila) {
  const nombre = String(fila.nombre ?? '').trim()
  const cedula = String(fila.cedula ?? '').trim().replace(/[.\s]/g, '')
  if (cedula) return cedula
  if (!nombre) return ''
  return 'SIN-' + nombre.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]/g, '-').replace(/-+/g, '-').slice(0, 30)
}

/**
 * Valida una fila individual.
 * cedulasExistentes = Map<cedula, { id, nombre, estado }>
 * huellasExistentes = Map<cedula, Set<huellaPrestamo>> — los préstamos que ese
 *   cliente YA tiene; una fila con la misma huella sale `repetido` y no se crea.
 * (no validamos duplicados internos — se permite repetir cédula para N préstamos)
 */
export function validarFila(fila, indice, cedulasExistentes, huellasExistentes = new Map(), opciones = {}) {
  const errores = []
  const erroresPorCampo = {}
  const addError = (campo, msg) => {
    errores.push(msg)
    if (campo && !erroresPorCampo[campo]) erroresPorCampo[campo] = msg
  }
  const advertencias = []

  /* LA FILA SIN TASA NI PLAZO, CON SALDO Y CUOTA (la planilla de Crossbox, 24 sep
     2026): se deducen tasa, cuotas y frecuencia. Ver lib/importar/deducir-condiciones.js. */
  let deduccion = null
  const sinCondiciones = (fila.tasaInteres == null || fila.tasaInteres === '') && !Number(fila.numeroCuotas) && !Number(fila.diasPlazo)
  if (fila.fechaCorte && sinCondiciones) {
    deduccion = deducirCondiciones({
      ...fila,
      montoPrestado: parsearNumero(fila.montoPrestado),
      saldoActual: parsearNumero(fila.saldoActual),
      valorCuota: parsearNumero(fila.valorCuota),
    }, { sinDomingos: opciones.sinDomingos !== false })
    if (deduccion.ok) {
      fila = {
        ...fila,
        tasaInteres: deduccion.tasaInteres,
        numeroCuotas: deduccion.numeroCuotas,
        frecuencia: deduccion.frecuencia,
        valorCuota: deduccion.valorCuota,
        /* Solo cuando el total deducido ES el saldo del archivo (deduccion.totalEsSaldo):
           nada de abono previo, ni siquiera los pesos del redondeo. Un «Nunca» que cayó en
           la otra rama (saldo por debajo del capital, fila 46 de la planilla real) SÍ tiene
           un saldo que dice cuánto se abonó, y no se puede borrar: se inventaría deuda que
           no existe. */
        ...(deduccion.totalEsSaldo ? { saldoActual: '' } : {}),
      }
      advertencias.push(deduccion.aviso)
    }
  }

  // --- Nombre ---
  const nombre = String(fila.nombre ?? '').trim()
  if (!nombre) addError('nombre', 'Nombre es requerido')

  // --- Cédula (opcional — se auto-genera si falta) ---
  let existente = null
  // La cédula cruda (sin la generación de SIN-<NOMBRE>) decide qué aviso dar;
  // `cedula` —la que de verdad se guarda— sale de `cedulaDeFila`, la MISMA
  // cuenta que usa `validarCartera` para preguntarle a la base. Ver su comentario.
  const cedulaCruda = String(fila.cedula ?? '').trim().replace(/[.\s]/g, '')
  let cedula = cedulaDeFila(fila)
  if (!cedulaCruda) {
    if (!nombre) {
      addError('cedula', 'Necesitas al menos el nombre o la cédula')
    } else {
      advertencias.push('Sin cédula: se le pone un identificador automático')
    }
  } else if (cedulaCruda.length > 20) {
    addError('cedula', 'La cédula puede tener máximo 20 caracteres')
  } else {
    // El aviso de «ya existe» se decide abajo: si el préstamo también es el
    // mismo, no se le agrega nada y decirlo sería falso.
    existente = cedulasExistentes.get(cedula) ?? null
  }

  // --- Teléfono (opcional) ---
  const telefono = fila.telefono ? String(fila.telefono).replace(/\D/g, '') : null
  if (telefono && (telefono.length < 7 || telefono.length > 15)) {
    advertencias.push('Teléfono debe tener entre 7 y 15 dígitos')
  }

  // --- Dirección, referencia, nota y ruta opcional por fila ---
  const direccion = fila.direccion ? String(fila.direccion).trim().slice(0, 200) : null
  const referencia = fila.referencia ? String(fila.referencia).trim().slice(0, 100) : null
  const nota = fila.nota ? String(fila.nota).trim().slice(0, 300) : null
  const rutaIdFila = fila.rutaId ? String(fila.rutaId).trim() : null
  const diaCobroRaw = Number(fila.diaCobroMes)
  const diaCobroMes = Number.isInteger(diaCobroRaw) && diaCobroRaw >= 1 && diaCobroRaw <= 31 ? diaCobroRaw : null

  // --- Tipo ---
  const tipo = normalizarTipo(fila.tipo)
  if (fila.tipo && !tipo) {
    addError('tipo', `Tipo "${fila.tipo}" no válido. Usa: préstamo o mercancía`)
  }
  const tipoFinal = tipo || 'prestamo'

  // --- Modo de interés ---
  const modoRaw = fila.modoInteres ? normalizarModoInteres(fila.modoInteres) : 'fijo'
  if (fila.modoInteres && !modoRaw) {
    addError('modoInteres', `Modo de interés "${fila.modoInteres}" no válido`)
  }
  const modoInteresFinal = tipoFinal === 'mercancia' ? 'manual' : (modoRaw || 'fijo')

  // --- Préstamo (grupo opcional) ---
  const monto = parsearNumero(fila.montoPrestado)
  let tasa = fila.tasaInteres != null && fila.tasaInteres !== '' ? parsearNumero(fila.tasaInteres) : null
  const diasCrudos = Number(fila.diasPlazo) || 0
  const cuotasCrudas = Number(fila.numeroCuotas) || 0
  let valorCuota = Math.round(parsearNumero(fila.valorCuota))
  let dias = diasCrudos
  const fechaRaw = fila.fechaInicio
  let abonado = parsearNumero(fila.abonadoHasta)

  // Mercancía: tasa default 0 si no se especifica
  if (tipoFinal === 'mercancia' && tasa === null) tasa = 0

  const tienePrestamo = monto > 0 || diasCrudos > 0 || cuotasCrudas > 0 || fechaRaw

  let calculado = null
  let frecuencia = 'diario'
  let fechaInicio = null
  let repetido = false
  /* El arreglo de UN TOQUE para la fila que no cuadra, si el propio archivo lo
     trae: ver abajo. La pantalla lo ofrece como botón; no se aplica solo. */
  let correccion = null
  const erroresAntesDelPrestamo = errores.length

  if (tienePrestamo) {
    if (monto <= 0) addError('montoPrestado', 'Monto debe ser mayor a 0')
    if (tasa === null || tasa < 0) addError('tasaInteres', 'Tasa de interés es requerida y no puede ser negativa')

    // La frecuencia se resuelve ANTES del plazo: si el archivo trae cuotas en
    // vez de dias, hace falta para convertir.
    frecuencia = normalizarFrecuencia(fila.frecuencia)
    if (!frecuencia) addError('frecuencia', `Frecuencia "${fila.frecuencia}" no válida. Usa: diario, semanal, quincenal, mensual`)
    frecuencia = frecuencia || 'diario'

    if (!diasCrudos && cuotasCrudas > 0) {
      dias = cuotasCrudas * DIAS_POR_PERIODO[frecuencia]
    }
    /* SOLO LA CUOTA, SIN EL NÚMERO DE CUOTAS (DETALLES-CARTERA #3): el Excel
       del cobrador trae «Préstamo 400.000 · Cuota 16.000» y nada más. Con la
       tasa (la del archivo o la que se pone una vez para todos) salen las
       cuotas: 400.000 + 20 % = 480.000 ÷ 16.000 = 30. La fila lo dice. */
    if (dias <= 0 && valorCuota > 0 && monto > 0 && tasa != null && tasa >= 0) {
      const n = Math.max(1, Math.round((monto * (1 + tasa / 100)) / valorCuota))
      dias = n * DIAS_POR_PERIODO[frecuencia]
      advertencias.push(`${n} ${n === 1 ? 'cuota' : 'cuotas'} de $${valorCuota.toLocaleString('es-CO')}: salen del monto con el ${tasa} % de interés`)
    }
    if (dias <= 0) addError('numeroCuotas', 'Plazo en días (o número de cuotas) debe ser mayor a 0')

    if (!fechaRaw || !String(fechaRaw).trim()) {
      // Sin fecha en el archivo: usar hoy (Bogotá -5h) y avisar para que pueda
      // ajustarla por fila en PasoRevisar en vez de bloquear toda la importación.
      fechaInicio = new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10)
      advertencias.push('Sin fecha de inicio en el archivo: se usa hoy. Cámbiala si el préstamo empezó antes.')
    } else {
      fechaInicio = normalizarFecha(fechaRaw)
      if (!fechaInicio) addError('fechaInicio', 'Fecha de inicio no válida. Usa DD/MM/YYYY o YYYY-MM-DD')
    }

    // Una "cuota" que no cuadra ni de lejos con el capital es casi seguro una
    // columna mal asignada (p. ej. un conteo de cuotas pagadas): mejor parar la
    // fila que crear un prestamo de 33.000 cuotas.
    const periodos = Math.ceil(dias / DIAS_POR_PERIODO[frecuencia])
    const pesos = n => '$' + n.toLocaleString('es-CO')

    /* ⚠ LA «CUOTA» QUE ES LO QUE FALTA POR PAGAR (24 sep 2026). El «Reporte
       general de créditos activos» de la otra app, cuando al préstamo le queda
       MENOS DE UNA CUOTA, pone en «Valor cuota» lo que falta —el saldo—, no la
       cuota. Medido en el archivo real: 81 filas cuadran al peso (cuota × cuotas =
       capital con el interés) y las 4 que no, traen «Valor cuota» IGUAL al saldo:
         $400.000 al 20 %, «cuota» $12.000 × 30  → son 30 de $16.000 (le faltan 0,75)
         $300.000 al 20 %, «cuota» $60.000 × 4   → son 4 de $90.000 (le faltan 0,67)
         $300.000 al 20 %, «cuota» $10.000 × 30  → 300.000 = el capital: entraba
                                                   CALLADA con $60.000 de menos
         $1.000.000 al 20 %, «cuota» $1.170.000 × 1 → entraba con $30.000 de menos
       Se corrige SOLO —el dueño lo decidió así— y la fila lo dice en su aviso. Se
       conserva el número de cuotas: con él cuadran el vencimiento y las «cuotas
       pendientes» del archivo. Solo cuando el saldo es MENOR que la cuota real: si
       es una cuota entera, puede ser la cuota de verdad con otro tipo de interés
       (mensual), y no se toca. */
    const saldoArchivo = fila.saldoActual != null && String(fila.saldoActual).trim() !== ''
      ? Math.round(parsearNumero(fila.saldoActual)) : null
    if (tasa !== null && tasa >= 0 && valorCuota > 0 && monto > 0 && periodos > 0 && saldoArchivo === valorCuota) {
      const totalConTasa = Math.round(monto * (1 + tasa / 100))
      const cuotaReal = Math.ceil(totalConTasa / periodos)
      if (Math.abs(valorCuota * periodos - totalConTasa) > periodos && saldoArchivo < cuotaReal) {
        advertencias.push(`En «Valor cuota» el archivo trae lo que le falta pagar (${pesos(valorCuota)}), no la cuota: con el ${tasa} % son ${periodos} cuotas de ${pesos(cuotaReal)} (total ${pesos(cuotaReal * periodos)})`)
        valorCuota = cuotaReal
      }
    }

    if (valorCuota > 0 && monto > 0 && dias > 0) {
      const totalArchivo = valorCuota * periodos
      const faltante = monto - totalArchivo
      if (totalArchivo < monto * 0.5 || totalArchivo > monto * 3) {
        addError('valorCuota', `La cuota del archivo (${pesos(valorCuota)} x ${periodos} = ${pesos(totalArchivo)}) no cuadra con el capital (${pesos(monto)}). Revisa la columna del valor de la cuota`)
      } else if (faltante > 0 && faltante <= periodos) {
        // Redondeo de la otra app (34 cuotas de 11.764 = 399.976 sobre 400.000):
        // la cuota sube 1 peso y cubre el capital.
        const ajustada = Math.ceil(monto / periodos)
        advertencias.push(`Cuota ajustada de ${pesos(valorCuota)} a ${pesos(ajustada)} por redondeo, para cubrir el capital`)
        valorCuota = ajustada
      } else if (faltante > 0) {
        // Cobraria menos de lo prestado. Alargar el plazo inflaria el abono
        // previo (total - saldo), que entra a la caja como recaudo: plata que
        // no existe. Mejor que el prestamista lo mire.
        addError('numeroCuotas', `La cuota x cuotas del archivo (${pesos(totalArchivo)}) es menor que el capital (${pesos(monto)}): cobraria menos de lo prestado. Revisa esta fila`)
        if (tasa !== null && tasa >= 0) {
          const totalConTasa = monto * (1 + tasa / 100)
          let n = Math.round(totalConTasa / valorCuota)
          if (n * valorCuota < monto) n = Math.ceil(monto / valorCuota)
          if (n > periodos) {
            correccion = { numeroCuotas: n, valorCuota, total: n * valorCuota, tasa, frecuencia }
          }
        }
      }
    }

    if (monto > 0 && tasa !== null && tasa >= 0 && dias > 0 && fechaInicio && errores.length === 0) {
      calculado = calcularPrestamoImportado({
        montoPrestado: monto, tasaInteres: tasa, diasPlazo: dias, fechaInicio, frecuencia, valorCuota,
        modoInteres: modoInteresFinal,
      })

      if (abonado === 0 && fila.saldoActual != null && String(fila.saldoActual).trim()) {
        const saldo = parsearNumero(fila.saldoActual)
        if (saldo >= 0 && saldo <= calculado.totalAPagar) {
          abonado = Math.round(calculado.totalAPagar - saldo)
        }
      }

      // ¿Este mismo préstamo ya lo tiene el cliente? Entonces no se vuelve a crear.
      if (huellasExistentes.get(cedula)?.has(huellaPrestamo({ montoPrestado: monto, fechaInicio, frecuencia }))) {
        repetido = true
      }

      if (abonado > calculado.totalAPagar) {
        addError('abonadoHasta', `Abonado ($${abonado.toLocaleString('es-CO')}) mayor al total a pagar ($${calculado.totalAPagar.toLocaleString('es-CO')})`)
      } else if (abonado > 0) {
        advertencias.push(`Abono previo de $${abonado.toLocaleString('es-CO')}`)
      }
    }
  }

  // Si no se pudo deducir, UN motivo en vez de «tasa requerida», «plazo»…
  if (deduccion && !deduccion.ok) {
    errores.splice(erroresAntesDelPrestamo, errores.length - erroresAntesDelPrestamo, deduccion.motivo)
  }

  if (existente && !repetido) {
    advertencias.unshift(`Cliente "${existente.nombre}" ya existe. Se agregaran los prestamos al cliente existente.`)
  }
  if (repetido && errores.length === 0) {
    advertencias.length = 0
    advertencias.push('Este préstamo ya está en el sistema (mismo monto, fecha y frecuencia): no se vuelve a crear.')
  }
  const estado = errores.length > 0 ? 'error'
    : repetido ? 'repetido'
    : advertencias.length > 0 ? 'advertencia' : 'valido'

  return {
    indice,
    estado,
    errores,
    erroresPorCampo,
    advertencias,
    datos: {
      nombre, cedula, telefono, direccion, referencia, nota, rutaId: rutaIdFila, diaCobroMes,
      tipo: tipoFinal,
      modoInteres: modoInteresFinal,
      montoPrestado: monto,
      tasaInteres: tasa,
      diasPlazo: dias,
      valorCuota,
      frecuencia,
      fechaInicio,
      abonadoHasta: abonado,
      tienePrestamo,
    },
    calculado,
    correccion,
  }
}

/**
 * Agrupa filas validadas por cédula para la importación.
 * Retorna Map<cedula, { cliente, prestamos[] }>
 */
export function agruparPorCliente(filasValidadas) {
  const grupos = new Map()
  for (const fila of filasValidadas) {
    // Ni las filas con error ni las que ya están importadas: ver `huellaPrestamo`.
    if (fila.estado === 'error' || fila.estado === 'repetido') continue
    const { cedula } = fila.datos
    if (!grupos.has(cedula)) {
      grupos.set(cedula, {
        cliente: {
          nombre: fila.datos.nombre,
          cedula: fila.datos.cedula,
          telefono: fila.datos.telefono,
          direccion: fila.datos.direccion,
          referencia: fila.datos.referencia,
          rutaId: fila.datos.rutaId || null,
        },
        prestamos: [],
      })
    }
    if (fila.datos.tienePrestamo) {
      grupos.get(cedula).prestamos.push({
        tipo: fila.datos.tipo,
        modoInteres: fila.datos.modoInteres || 'fijo',
        nota: fila.datos.nota || null,
        diaCobroMes: fila.datos.diaCobroMes || null,
        montoPrestado: fila.datos.montoPrestado,
        tasaInteres: fila.datos.tasaInteres,
        diasPlazo: fila.datos.diasPlazo,
        valorCuota: fila.datos.valorCuota || 0,
        frecuencia: fila.datos.frecuencia,
        fechaInicio: fila.datos.fechaInicio,
        abonadoHasta: fila.datos.abonadoHasta,
        calculado: fila.calculado,
      })
    }
  }
  return grupos
}

/**
 * Parsea texto pegado (TSV / separado por tabs o punto y coma).
 */
export function parsearTexto(texto) {
  const lineas = texto.trim().split('\n').filter(l => l.trim())
  if (lineas.length < 2) return []

  const sep = lineas[0].includes('\t') ? '\t' : ';'
  const headers = lineas[0].split(sep).map(h => h.trim().toLowerCase()
    .replace(/[áàä]/g, 'a').replace(/[éèë]/g, 'e').replace(/[íìï]/g, 'i')
    .replace(/[óòö]/g, 'o').replace(/[úùü]/g, 'u').replace(/ñ/g, 'n')
    .replace(/\s+/g, '')
    .replace('montoprestado', 'montoPrestado')
    .replace('tasainteres', 'tasaInteres')
    .replace('diasplazo', 'diasPlazo')
    .replace('numerocuotas', 'numeroCuotas')
    .replace('valorcuota', 'valorCuota')
    .replace('fechainicio', 'fechaInicio')
    .replace('abonadohasta', 'abonadoHasta')
  )

  return lineas.slice(1).map(linea => {
    const valores = linea.split(sep)
    const obj = {}
    headers.forEach((h, i) => {
      if (COLUMNAS.includes(h)) obj[h] = valores[i]?.trim() ?? ''
    })
    return obj
  }).filter(obj => obj.nombre || obj.cedula)
}

export { COLUMNAS, FRECUENCIAS_VALIDAS, TIPOS_VALIDOS, parsearNumero }

/**
 * Extrae `{ headers, filas, sinCabeceras, matrizLimpia }` desde una matriz 2D
 * (Excel, CSV o texto pegado).
 * - Salta filas iniciales vacías o de título único («REPORTE CARTERA OCTUBRE»).
 * - Detecta automáticamente archivos SIN fila de encabezados para no comerse
 *   al primer cliente como si fuera un título de columna.
 * - Soporta `forzarSinCabeceras` (true/false) para que el usuario pueda
 *   invertir la detección con un clic en PasoMapear.
 */
export function extraerTablaDeMatriz(matrizRaw, { forzarSinCabeceras = null } = {}) {
  const filasNoVacias = (Array.isArray(matrizRaw) ? matrizRaw : [])
    .map((row) => (Array.isArray(row) ? row.map((c) => (c == null ? '' : String(c).trim())) : []))
    .filter((row) => row.some((c) => c !== ''))

  if (filasNoVacias.length === 0) {
    return { headers: [], filas: [], sinCabeceras: false, matrizLimpia: [] }
  }

  // Saltar filas de título/banner al inicio (p. ej. "CARTERA OCTUBRE" en 1 celda
  // cuando las filas de abajo tienen 2+ columnas llenas).
  let inicio = 0
  const maxColsCuerpo = filasNoVacias
    .slice(0, 15)
    .reduce((m, r) => Math.max(m, r.filter(Boolean).length), 0)
  while (
    inicio < Math.min(8, filasNoVacias.length - 1) &&
    maxColsCuerpo >= 2 &&
    filasNoVacias[inicio].filter(Boolean).length === 1
  ) {
    inicio++
  }

  const matrizLimpia = filasNoVacias.slice(inicio)
  const primera = matrizLimpia[0] || []
  const numCols = matrizLimpia.reduce((m, r) => Math.max(m, r.length), 0)

  let sinCabeceras
  if (typeof forzarSinCabeceras === 'boolean') {
    sinCabeceras = forzarSinCabeceras
  } else {
    const { mapeo } = detectarColumnas(primera)
    const coincidencias = Object.keys(mapeo).length
    const llenas = primera.filter(Boolean)
    const celdasNumericasOFecha = llenas.filter((v) => {
      if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(v) || /^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(v)) return true
      const limpio = v.replace(/[$\s.,%-]/g, '')
      return limpio.length > 0 && /^\d+$/.test(limpio)
    }).length
    // Si ninguna celda coincide con un título conocido y al menos una es un número/fecha,
    // la primera fila ya trae un cliente real (no cabeceras).
    sinCabeceras = coincidencias === 0 && celdasNumericasOFecha >= 1
  }

  let headers = []
  let filasDatos = []

  if (sinCabeceras) {
    headers = Array.from({ length: numCols }, (_, i) => `Columna ${i + 1}`)
    filasDatos = matrizLimpia
  } else {
    const vistos = new Map()
    headers = Array.from({ length: numCols }, (_, i) => {
      const base = primera[i] || `Columna ${i + 1}`
      const n = (vistos.get(base) || 0) + 1
      vistos.set(base, n)
      return n === 1 ? base : `${base} (${n})`
    })
    filasDatos = matrizLimpia.slice(1)
  }

  const filas = filasDatos
    .map((row) => {
      const obj = {}
      headers.forEach((h, i) => {
        obj[h] = row[i] ?? ''
      })
      return obj
    })
    .filter((obj) => Object.values(obj).some((v) => String(v).trim() !== ''))

  return { headers, filas, sinCabeceras, matrizLimpia }
}

/**
 * Infiere columnas no mapeadas analizando el contenido real de las filas.
 * Solo rellena campos libres (nunca pisa un mapeo ya detectado por encabezado).
 */
export function inferirMapeoPorContenido(headers, filasMuestra, mapeoBase = {}) {
  const nuevo = { ...mapeoBase }
  if (!Array.isArray(headers) || !Array.isArray(filasMuestra) || filasMuestra.length === 0) return nuevo

  const usados = new Set(Object.values(nuevo))
  const libres = headers.filter((h) => !nuevo[h])
  const muestra = filasMuestra.slice(0, 20)

  const asignar = (header, campo) => {
    if (!header || nuevo[header] || usados.has(campo)) return false
    nuevo[header] = campo
    usados.add(campo)
    return true
  }

  // 1. Frecuencia, modo de interés y fechas (patrones inequívocos)
  for (const h of libres) {
    const vals = muestra.map((f) => String(f[h] ?? '').trim()).filter(Boolean)
    if (!vals.length) continue

    if (!usados.has('frecuencia')) {
      const hits = vals.filter((v) => normalizarFrecuencia(v) !== null).length
      if (hits >= Math.ceil(vals.length * 0.6)) { asignar(h, 'frecuencia'); continue }
    }
    if (!usados.has('modoInteres')) {
      const hits = vals.filter((v) => !/^\d+$/.test(v) && normalizarModoInteres(v) !== null).length
      if (hits >= Math.ceil(vals.length * 0.6)) { asignar(h, 'modoInteres'); continue }
    }
    if (!usados.has('fechaInicio')) {
      const hits = vals.filter((v) =>
        /^\d{4}-\d{1,2}-\d{1,2}/.test(v) || /^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(v)
      ).length
      if (hits >= Math.ceil(vals.length * 0.5)) { asignar(h, 'fechaInicio'); continue }
    }
  }

  // 2. Nombre (texto con letras, sin dígitos predominantes)
  if (!usados.has('nombre')) {
    const candNombre = libres.find((h) => {
      if (nuevo[h]) return false
      const vals = muestra.map((f) => String(f[h] ?? '').trim()).filter(Boolean)
      if (!vals.length) return false
      const textoLimpio = vals.filter((v) => /[a-zA-ZáéíóúÁÉÍÓÚñÑ]{2,}/.test(v) && !/\d{4,}/.test(v)).length
      return textoLimpio >= Math.ceil(vals.length * 0.6)
    })
    if (candNombre) asignar(candNombre, 'nombre')
  }

  // 3. Teléfono (10 dígitos empezando en 3 o formato +57 / celular) y Cédula (6-11 dígitos sin separadores de dinero)
  for (const h of libres) {
    if (nuevo[h]) continue
    const vals = muestra.map((f) => String(f[h] ?? '').trim()).filter(Boolean)
    if (!vals.length) continue
    const soloDig = vals.map((v) => v.replace(/[\s\-()+]/g, ''))
    const parecenCel = soloDig.filter((d) => /^(57)?3\d{9}$/.test(d)).length
    if (!usados.has('telefono') && parecenCel >= Math.ceil(vals.length * 0.5)) {
      asignar(h, 'telefono')
      continue
    }
    const parecenId = vals.filter((v) => /^\d{6,11}$/.test(v) && !/^0/.test(v)).length
    if (!usados.has('cedula') && parecenId >= Math.ceil(vals.length * 0.6)) {
      // Evitar confundir un monto redondo (ej. 500000, 1000000) con una cédula
      const redondos = vals.filter((v) => Number(v) % 10000 === 0).length
      if (redondos < vals.length) {
        asignar(h, 'cedula')
      }
    }
  }

  // 4. Columnas numéricas restantes: la más grande (>= 1000) es capital;
  // entre las chicas, priorizar «%» y menor mediana para tasa vs cuotas.
  const numCols = libres
    .filter((h) => !nuevo[h])
    .map((h, orden) => {
      const rawVals = muestra.map((f) => String(f[h] ?? '').trim()).filter(Boolean)
      const tienePorcentaje = rawVals.some((v) => v.includes('%'))
      const vals = rawVals
        .filter((v) => /^[$€\s\d.,%-]+$/.test(v))
        .map((v) => parsearNumero(v))
        .filter((n) => Number.isFinite(n) && n > 0)
        .sort((a, b) => a - b)
      if (vals.length < Math.ceil(muestra.length * 0.4)) return null
      return { h, orden, tienePorcentaje, mediana: vals[Math.floor(vals.length / 2)], max: vals[vals.length - 1] }
    })
    .filter(Boolean)

  const candMonto = [...numCols].sort((a, b) => b.mediana - a.mediana).find((c) => c.mediana >= 1000)
  if (candMonto && !usados.has('montoPrestado')) asignar(candMonto.h, 'montoPrestado')

  const chicas = numCols
    .filter((c) => !nuevo[c.h])
    .sort((a, b) => (a.tienePorcentaje === b.tienePorcentaje ? (a.mediana - b.mediana || a.orden - b.orden) : (a.tienePorcentaje ? -1 : 1)))

  for (const col of chicas) {
    if (!usados.has('tasaInteres') && col.mediana >= 1 && col.max <= 100) {
      asignar(col.h, 'tasaInteres')
      continue
    }
    if (!usados.has('numeroCuotas') && col.mediana >= 1 && col.max <= 365) {
      asignar(col.h, 'numeroCuotas')
      continue
    }
  }

  return nuevo
}

/** El texto de un CSV: UTF-8 si lo es (sin la marca BOM), si no Windows-1252. */
export function textoDelCsv(buffer) {
  const bytes = new Uint8Array(buffer)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '')
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}
