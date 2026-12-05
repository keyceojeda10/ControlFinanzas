// Spec 2026-12-05-lucas-identidad-design, «Por dentro»: banda negra, hoja con
// accesos y «Te lo hago ya», y la voz como botón. Plan Task 10.
// Anclado en JSX y expresiones, nunca en comentarios (los de este repo citan a
// los clientes y una prueba que mira prosa pasa con el fallo puesto).
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')

describe('BandaLucas', () => {
  const src = sinComentarios(leer('components/lucas/BandaLucas.jsx'))
  it('pinta la marca y los dos rótulos', () => {
    expect(src).toMatch(/<MarcaLucas/)
    expect(src).toMatch(/>\s*Hoy te hizo\s*</)
    expect(src).toMatch(/>\s*Esperan tu visto bueno\s*</)
  })
  it('el cero se dice: solo null (no aplica o cargando) no pinta la cifra', () => {
    expect(src).toMatch(/esperanVistoBueno != null/)
    expect(src).not.toMatch(/encargosHoy > 0 &&|esperanVistoBueno > 0 &&/)
  })
  it('la marca trabaja mientras Lucas piensa', () => {
    expect(src).toMatch(/estado=\{pensando \? 'trabaja' : 'quieto'\}/)
  })
  it('el chip: «Sin límite hasta el 31» en diciembre, «usado de límite hoy» el resto del año', () => {
    expect(src).toMatch(/Sin límite hasta el 31/)
    expect(src).toMatch(/`\$\{cupo\.usado\} de \$\{cupo\.limite\} hoy`/)
  })
  it('las cifras ruedan como en el cobro', () => {
    expect(src).toMatch(/rodarContador/)
    expect(src).toMatch(/CSS_RODILLOS/)
  })
  it('conserva la salida y «empezar de nuevo»', () => {
    expect(src).toMatch(/<BotonBanda etiqueta="Volver" onClick=\{onCerrar\}>/)
    // El lápiz («empezar de nuevo») pasó a «Conversaciones» (Carlos, 5 dic): ver lucas-conversaciones.test.js.
    expect(src).toMatch(/<BotonBanda etiqueta="Conversaciones" onClick=\{onConversaciones\}>/)
    expect(src).toMatch(/aria-label=\{etiqueta\}/)
  })
})

describe('la hoja', () => {
  const src = sinComentarios(leer('components/pantallas/Lucas.jsx'))
  it('usa los círculos con Cobro, Préstamo, Gasto, Cuaderno e Informe; Cobro en dorado', () => {
    expect(src).toMatch(/<AccesosCirculos/)
    for (const t of ['Cobro', 'Préstamo', 'Gasto', 'Cuaderno', 'Informe']) expect(src).toContain(`texto: '${t}'`)
    expect(src).toMatch(/id: 'cobro',[^}]*dorado: true/)
  })
  it('«Te lo hago ya» sale de las sugerencias reales, hasta 3', () => {
    expect(src).toMatch(/>\s*Te lo hago ya\s*</)
    expect(src).toMatch(/sugerencias\.slice\(0, 3\)/)
  })
  it('una sugerencia roja pinta su detalle en rojo', () => {
    expect(src).toMatch(/s\.rojo \? 'var\(--cf-red-dark\)'/)
  })
})

describe('el chat', () => {
  const chat = sinComentarios(leer('components/asistente/AsistenteChat.jsx'))
  it('ya no hay lista fija de acciones', () => {
    expect(chat).not.toMatch(/ACCIONES_BASE/)
  })
  it('lee el estado de Lucas y lo pasa a la banda y a la hoja', () => {
    expect(chat).toMatch(/fetch\('\/api\/asistente\/estado'\)/)
    expect(chat).toMatch(/<BandaLucas/)
    expect(chat).toMatch(/<Hoja/)
  })
  it('con conversación la hoja se pliega en el teléfono', () => {
    expect(chat).toMatch(/messages\.length === 0 && !planError && \(\s*<div className=\{enHoja \? '' : 'lg:hidden'\}/)
  })
  it('en PC, dos columnas con flex-wrap: la conversación y el panel', () => {
    expect(chat).toMatch(/flexWrap: 'wrap'/)
    expect(chat).toMatch(/flex: '999 1 560px'/)
    expect(chat).toMatch(/<aside className=\{enHoja \? 'hidden' : 'hidden lg:flex'\}/)
  })
  it('las burbujas siguen pintando PlanCard, AccionCard y CarteraCard', () => {
    expect(chat).toMatch(/<PlanCard/)
    expect(chat).toMatch(/<AccionCard/)
    expect(chat).toMatch(/<CarteraCard/)
  })
  it('el campo «Escríbele…» lleva el clip adentro', () => {
    const lucas = sinComentarios(leer('components/pantallas/Lucas.jsx'))
    expect(lucas).toMatch(/placeholder="Escríbele…"/)
    expect(lucas).toMatch(/\{clip\}\s*<textarea/)
  })
})

describe('la voz es el botón', () => {
  const voz = sinComentarios(leer('components/asistente/VoiceInput.jsx'))
  it('círculo con un MICRÓFONO, no la marca (Carlos, 5 dic: «la gente no va a entender que habla ahí»)', () => {
    expect(voz).toMatch(/aria-label="Háblale a Lucas"/)
    expect(voz).toMatch(/<IconoMicrofono tam=\{24\} \/>/)
    expect(voz).not.toMatch(/<MarcaLucas tam=\{30\}/)
  })
  it('mientras graba, la marca trabaja', () => {
    expect(voz).toMatch(/<MarcaLucas tam=\{22\} estado="trabaja"/)
  })
  // «Toca para hablarle» se fue con el micrófono (Task 17): ver lucas-pulido.test.js.
})

describe('GET /api/asistente/estado', () => {
  const r = sinComentarios(leer('app/api/asistente/estado/route.js'))
  it('pide sesión', () => {
    expect(r).toMatch(/getServerSession/)
    expect(r).toMatch(/status: 401/)
  })
  it('cuenta los encargos hechos hoy por quien mira, desde el inicio del día del país', () => {
    expect(r).toMatch(/evento: 'lucas_accion'/)
    expect(r).toMatch(/createdAt: \{ gte: inicioDelDiaLocal\(country\) \}/)
    expect(r).toMatch(/metadata: \{ contains: '"ok":true' \}/)
    expect(r).toMatch(/userId: session\.user\.id/)
  })
  it('esperan visto bueno = gastos pendientes + préstamos por aprobar (solo el dueño aprueba)', () => {
    expect(r).toMatch(/esperanVistoBueno: esDueno \? \(gastos\?\._count\?\._all \?\? 0\) \+ porAprobar : null/)
  })
})

describe('la pantalla pinta su propia cabecera negra', () => {
  it('/asistente está en la lista de la franja', () => {
    expect(leer('lib/franja.js')).toMatch(/CON_CABECERA_PROPIA = \[[^\]]*'\/asistente'/)
  })
})

describe('PC y la hoja, medidos en el espejo', () => {
  it('la hoja sube 20 sobre la banda; conversando en el teléfono, no', () => {
    const css = leer('app/globals.css')
    // Carlos, 5 dic (producción): conversando, la hoja perdía su subida redondeada.
    // Ahora sube 26 (RADIO_HOJA, el de las cabeceras de la app) también al conversar.
    expect(css).toMatch(/\.cf-lucas-hoja \{ margin-top: -26px; \}/)
    expect(css).not.toMatch(/\.cf-lucas-hoja\.cf-conversa \{ margin-top: 0; \}/)
    expect(sinComentarios(leer('components/asistente/AsistenteChat.jsx'))).toMatch(/className=\{`cf-lucas-hoja flex-1 min-h-0 relative\$\{conversando \? ' cf-conversa' : ''\}\$\{enHoja \? ' cf-en-hoja' : ''\}`\}/)
  })
  it('en PC la caja mide lo que queda de la ventana (la barra de escribir no se corta)', () => {
    const pag = sinComentarios(leer('app/(dashboard)/asistente/page.jsx'))
    expect(pag).toMatch(/el\.style\.setProperty\('--cf-alto-pc', `\$\{Math\.max\(420, window\.innerHeight - arriba\)\}px`\)/)
    expect(pag).toMatch(/cf-lucas-caja-pc/)
    // Medido el 5 dic (Task 17): el aviso «Falta verificar tu correo» llega DESPUÉS de la
    // primera medida, empuja la caja 40 px y la barra de escribir quedaba cortada.
    expect(pag).toMatch(/const ro = new ResizeObserver\(medir\)/)
    expect(pag).toMatch(/ro\.observe\(document\.documentElement\)/)
    expect(pag).not.toMatch(/useCabecera\(/)
  })
})

describe('en PC el flotante no tapa la última fila', () => {
  it('donde sale el flotante, el contenido reserva su hueco abajo en PC', () => {
    // Medido en el espejo (1440×900): sin esto, la última fila de Clientes y de
    // Préstamos quedaba debajo del botón de Lucas al llegar al final.
    expect(leer('components/armazon/Armazon.jsx')).toMatch(/className=\{hayPastilla \? 'cf-hueco-flotante-pc' : undefined\}/)
    expect(leer('app/globals.css')).toMatch(/@media \(min-width: 1024px\) \{ \.cf-hueco-flotante-pc \{ padding-bottom: 88px; \} \}/)
  })
})

describe('el chip nunca dice más que el tope', () => {
  it('usado se acota al límite («500 de 500», no «595 de 500»)', () => {
    expect(sinComentarios(leer('components/asistente/AsistenteChat.jsx'))).toMatch(/usado: Math\.min\(limite, usageInfo\?\.usado \?\? Math\.max\(0, limite - \(restantes \?\? 0\)\)\)/)
  })
})

describe('la banda de Lucas usa el brillo y el radio de las cabeceras de la app (5 dic)', () => {
  const b = sinComentarios(leer('components/lucas/BandaLucas.jsx'))
  it('el brillo nace a la altura de los botones: arriba, negro como la barra del teléfono', () => {
    expect(b).toMatch(/background: `\$\{BRILLO_FRANJA\}, \$\{NEGRO_FRANJA\}`/)
    expect(b).not.toMatch(/top: -120, right: -100/)
  })
  it('compacta, deja debajo el radio de la hoja para que suba redondeada', () => {
    expect(b).toMatch(/compacta \? 10 \+ RADIO_HOJA : 34 \+ RADIO_HOJA - 20/)
  })
})
