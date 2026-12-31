'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { partirEventos } from '@/lib/lucas/sse'
import AccionCard from './AccionCard'
import PlanCard from './PlanCard'
import CarteraCard from './CarteraCard'
import ArchivoCard from './ArchivoCard'
import AyudaCard from './AyudaCard'
import FilaLucas from './FilaLucas'
import OpcionesLucas from './OpcionesLucas'
import ListaConversaciones from './ListaConversaciones'
import { alRestaurar } from '@/lib/lucas/conversaciones'
import { opcionesDeInformes, PREGUNTA_INFORMES } from '@/lib/lucas/informes-botones'
import { urlSoporteWhatsApp } from '@/lib/lucas/soporte-whatsapp'
import { useAuth } from '@/hooks/useAuth'
import VoiceInput from './VoiceInput'

import BandaLucas from '@/components/lucas/BandaLucas'
import { useAltoVisible } from '@/lib/alto-visible'
import { Hoja, Compositor, accesosDeLucas, accesosDeContexto } from '@/components/pantallas/Lucas'

// ── LA PANTALLA DE LUCAS (spec 2026-12-05-lucas-identidad-design, Task 10) ──
//
// Banda negra (`BandaLucas`) con lo que Lucas hizo hoy y lo que espera tu visto
// bueno; debajo la hoja (`Hoja`): los círculos de cada encargo, «Te lo hago ya»
// con las sugerencias reales de `/api/asistente/estado` y «Pregúntale». El
// compositor es el de `Lucas.jsx` con `VoiceInput` como botón de hablarle: el
// público de esta app teclea poco, y el dictado de verdad vive en `VoiceInput`.
//
// En PC: la conversación a la izquierda y la hoja en su columna a la derecha.

const SUGERENCIAS_DEFAULT = [
  '¿Cuánto estoy ganando realmente?',
  '¿Cuánto recaudé esta semana?',
  '¿Quién me debe más y cuánto?',
  '¿Cuántos clientes están en mora?',
  '¿Tengo capital disponible para prestar más?',
]

function generarSugerencias(alertas) {
  if (!alertas) return SUGERENCIAS_DEFAULT
  const s = []
  if (alertas.clientesMora > 0)
    /* Sin el número (6 dic 2026): lo cuenta otro camino que la herramienta y
       Lucas tenía que explicar por qué decía otro («10 préstamos…» → «estos son los 8»). */
    s.push('¿Quiénes están en mora?')
  if (alertas.clientesSinRuta > 0)
    s.push(`${alertas.clientesSinRuta} clientes sin ruta — ¿qué hacemos?`)
  if (alertas.prestamosSinPagos > 0)
    s.push('¿Qué préstamos llevan más de 7 días sin pagar?')
  if (alertas.diaSemana === 1)
    s.push('¿Cuánto recaudé el fin de semana?')
  if (typeof alertas.pctCobroHoy === 'number' && alertas.pctCobroHoy < 80)
    s.push(`Solo llevo ${alertas.pctCobroHoy}% de mi meta de hoy — ¿qué hago?`)
  s.push('¿Cuánto estoy ganando realmente?')
  return s.slice(0, 5)
}

// Convierte markdown básico (**negrita**, *cursiva*, saltos de línea) a JSX
/** Negrita e itálica dentro de un renglón. */
function enLinea(texto) {
  const parts = []
  const regex = /(\*\*(.+?)\*\*|\*(.+?)\*)/g
  let last = 0
  let m
  while ((m = regex.exec(texto)) !== null) {
    if (m.index > last) parts.push(texto.slice(last, m.index))
    if (m[0].startsWith('**')) parts.push(<strong key={m.index}>{m[2]}</strong>)
    else parts.push(<em key={m.index}>{m[3]}</em>)
    last = m.index + m[0].length
  }
  if (last < texto.length) parts.push(texto.slice(last))
  return parts
}

function renderMarkdown(text) {
  if (!text) return null
  return text.split('\n').map((line, li, arr) => {
    /* LAS LISTAS SON LISTAS (Task 17): «- Desde Cobrar hoy…» salía con el guion
       suelto en la burbuja. Viñeta o número, con sangría colgante. */
    const vineta = line.match(/^\s*([-•]|\d+[.)])\s+(.*)$/)
    if (vineta) {
      return (
        <span key={li} className="cf-lucas-lista" style={{ display: 'flex', gap: 8, margin: '2px 0' }}>
          <span aria-hidden="true" className="cf-num" style={{ flex: 'none', minWidth: 12, color: 'var(--cf-ink-3)' }}>{/\d/.test(vineta[1]) ? vineta[1] : '•'}</span>
          <span style={{ minWidth: 0 }}>{enLinea(vineta[2])}</span>
        </span>
      )
    }
    const parts = enLinea(line)
    const sigueLista = /^\s*([-•]|\d+[.)])\s+/.test(arr[li + 1] ?? '')
    return (
      <span key={li}>
        {parts}
        {li < arr.length - 1 && !sigueLista && <br />}
      </span>
    )
  })
}

/* Lo que Lucas recuerda de cada burbuja. Una tarjeta entra como una frase:
   sin ella, a «¿ya quedó?» no sabía que había dejado una y la volvía a proponer.
   Plan 2026-12-04-lucas-super-empleado, Task 6. */
function comoHistorial(m) {
  if (m.type === 'plan') {
    const cosas = (m.pasos ?? []).map(p => p.displayData?.titulo || p.tool).join(', ')
    return { role: 'assistant', content: m.cancelado ? `Cancelaste la tarjeta (${cosas}); no hice nada.` : `Te dejé la tarjeta para confirmar: ${cosas}. Queda hecho solo si tocas Confirmar.` }
  }
  if (m.type === 'action') {
    const t = m.actionData?.displayData?.titulo || m.actionData?.tool
    return { role: 'assistant', content: `Te dejé la tarjeta para confirmar: ${t}. Queda hecho solo si tocas Confirmar.` }
  }
  if (m.type === 'cancelled') return { role: 'assistant', content: 'Cancelaste la tarjeta; no hice nada.' }
  if (m.type === 'archivada') return { role: 'assistant', content: `Antes te dejé una tarjeta: ${m.titulo}. No sé si se confirmó: revísalo antes de repetirlo.` }
  /* Como NOTA, no como frase: con «Te di a escoger: …» el modelo la repetía tal cual
     en vez de seguir con lo que la persona tocó (examen b04, 5 dic 2026). */
  if (m.type === 'opciones') return { role: 'assistant', content: `[Nota: le mostré botones para escoger: ${(m.opciones ?? []).map((o) => o.texto).join(' · ')}. Lo que sigue es lo que tocó.]` }
  if (m.type === 'ayuda') return { role: 'assistant', content: `Te dejé para aprender: ${[m.ayuda?.instalar ? 'el botón de instalar la app' : null, m.ayuda?.video ? `el video «${m.ayuda.video.titulo}»` : null, m.ayuda?.guia ? `la guía «${m.ayuda.guia.titulo}»` : null].filter(Boolean).join(', ')}.` }
  if (m.type === 'archivo') return { role: 'assistant', content: `Te dejé el archivo «${m.archivo?.titulo}» (${m.archivo?.rotulo}) en ${m.archivo?.formato === 'excel' ? 'Excel' : 'PDF'} para bajar.` }
  if (m.type === 'cartera') return { role: 'assistant', content: `Recibí ${m.archivos?.length ?? 0} archivos de tu cartera para leerlos.` }
  return { role: m.role, content: m.content }
}

/* `enHoja`: dentro de una hoja o un panel angosto (fichas, panel del Inicio):
   una columna y la banda compacta. `contexto`: abierto desde la ficha de un
   cliente o un préstamo { tipo, id, nombre } (Task 19). */
/* Comprime una captura o foto del celular a JPEG <= 1280px (~120 KB) para que
   viaje rápido incluso en 4G sin saturar la memoria. */
async function comprimirImagen(file) {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new window.Image()
      img.onload = () => {
        const MAX = 1280
        let { width, height } = img
        if (width > MAX || height > MAX) {
          const escala = MAX / Math.max(width, height)
          width = Math.round(width * escala)
          height = Math.round(height * escala)
        }
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', 0.78))
      }
      img.onerror = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      img.src = reader.result
    }
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(file)
  })
}

export default function AsistenteChat({ onClose, comoPagina = false, enHoja = false, contexto = null, modoSoporte: modoSoporteProp = false }) {
  const { esOwner, session, orgNombre, plan, rol } = useAuth()
  const [modoSoporteUrl, setModoSoporteUrl] = useState(false)
  const modoSoporte = modoSoporteProp || modoSoporteUrl

  useEffect(() => {
    if (!comoPagina || typeof window === 'undefined') return
    if (new URLSearchParams(window.location.search).get('soporte') === '1') setModoSoporteUrl(true)
  }, [comoPagina])
  const archivoRef = useRef(null)
  const fotoRef = useRef(null)
  const [messages, setMessages] = useState([])
  const [imagenesAdjuntas, setImagenesAdjuntas] = useState([])
  const [menuAdjuntar, setMenuAdjuntar] = useState(false)
  const imagenesRef = useRef([])
  const visible = useAltoVisible()
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [planError, setPlanError] = useState(null)
  const [usageInfo, setUsageInfo] = useState(null) // { limite, usado, restantes, alertas }
  const [voiceRecording, setVoiceRecording] = useState(false)
  const bottomRef = useRef(null)
  const inputRef = useRef(null)
  const messagesRef = useRef([])
  const voiceRef = useRef(null) // ref al VoiceInput para llamar cancel/confirm
  /* LAS CONVERSACIONES SE GUARDAN (Carlos, 5 dic 2026: «retomar una conversación
     de ayer, o tener varias»). `conversacionRef`: la que está abierta; `huellaRef`:
     lo último guardado, para no reescribir (ni subir de puesto) una que solo se
     abrió. Ver lib/lucas/conversaciones.js. */
  const [verConversaciones, setVerConversaciones] = useState(false)
  const conversacionRef = useRef(null)
  const huellaRef = useRef('')

  useEffect(() => { imagenesRef.current = imagenesAdjuntas }, [imagenesAdjuntas])

  useEffect(() => {
    if (modoSoporte && messagesRef.current.length === 0) {
      setTimeout(() => inputRef.current?.focus(), 120)
    }
  }, [modoSoporte])

  useEffect(() => {
    if (loading || !messages.length) return undefined
    const huella = JSON.stringify(messages.map((m) => [m.role, m.type, m.content]))
    if (huella === huellaRef.current) return undefined
    const t = setTimeout(async () => {
      try {
        const id = conversacionRef.current
        // No guardar base64 de imágenes en la DB de conversaciones: solo la marca.
        const limpios = messages.map((m) => (m.images?.length ? { ...m, images: undefined, imageCount: m.images.length } : m))
        const r = await fetch(id ? `/api/asistente/conversaciones/${id}` : '/api/asistente/conversaciones', {
          method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mensajes: limpios }),
        })
        if (r.ok) {
          huellaRef.current = huella
          if (!id) conversacionRef.current = (await r.json())?.id ?? null
        }
      } catch { /* sin señal: se guarda en el siguiente mensaje */ }
    }, 700)
    return () => clearTimeout(t)
  }, [messages, loading])

  const abrirConversacion = async (id) => {
    setVerConversaciones(false)
    try {
      const r = await fetch(`/api/asistente/conversaciones/${id}`)
      if (!r.ok) return
      const d = await r.json()
      const ms = alRestaurar(d.mensajes ?? [])
      conversacionRef.current = id
      huellaRef.current = JSON.stringify(ms.map((m) => [m.role, m.type, m.content]))
      messagesRef.current = ms
      setMessages(alRestaurar(d.mensajes ?? []))
      setError(''); setInput('')
    } catch { /* sin señal */ }
  }

  useEffect(() => {
    messagesRef.current = messages
    // SOLO SI HAY CONVERSACION. Sin mensajes, bajar al final arrastraba la
    // pagina entera y metia el titulo del vacio —«Pregúntame lo que sea de tu
    // negocio»— DEBAJO de la cabecera pegajosa. Se entraba a Lucas y lo primero
    // que se leia era la segunda linea.
    // ⚠ `block: 'nearest'` — SIN ESTO SE MUEVE LA PÁGINA ENTERA.
    //
    // `scrollIntoView` a secas desplaza TODOS los ancestros que scrolleen, no
    // solo la lista de mensajes. El dueño lo describió exacto: «cuando Lucas
    // contesta, todo el dashboard se desplaza un poco hacia abajo… no afecta la
    // funcionalidad, pero se ve como un error». Con cada respuesta, otro
    // empujón. Con `nearest` solo se mueve el contenedor del chat, que es el
    // único que tiene que moverse.
    if (messages.length > 0) bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [messages])

  // Fetch uso + alertas al montar
  useEffect(() => {
    fetch('/api/asistente/uso')
      .then(r => r.json())
      .then(json => {
        const d = json.data ?? json
        setUsageInfo(d)
      })
      .catch(() => {})
  }, [])

  // Lo que la banda y la hoja dicen: encargos de hoy, lo que espera visto bueno
  // y las sugerencias con cifras reales. Se vuelve a pedir tras cada confirmación.
  const [estadoLucas, setEstadoLucas] = useState(null)
  const refrescarEstado = useCallback(() => {
    fetch('/api/asistente/estado')
      .then(r => (r.ok ? r.json() : null))
      .then(j => { if (j) setEstadoLucas(j) })
      .catch(() => {})
  }, [])
  useEffect(() => { refrescarEstado() }, [refrescarEstado])

  const refreshUsage = useCallback(() => {
    fetch('/api/asistente/uso')
      .then(r => r.json())
      .then(json => { const d = json.data ?? json; setUsageInfo(d) })
      .catch(() => {})
  }, [])

  const agregarFotosChat = async (files) => {
    const lista = [...(files ?? [])].filter((f) => f.type?.startsWith('image/')).slice(0, 3)
    if (!lista.length) return
    const procesadas = (await Promise.all(lista.map(async (f) => {
      const dataUrl = await comprimirImagen(f)
      return dataUrl ? { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, dataUrl, nombre: f.name } : null
    }))).filter(Boolean)
    if (procesadas.length) {
      setImagenesAdjuntas((prev) => [...prev, ...procesadas].slice(0, 3))
      setTimeout(() => inputRef.current?.focus(), 40)
    }
  }

  const sendMessage = useCallback(async (text) => {
    const msg = (text || input).trim()
    const imgs = imagenesRef.current
    if ((!msg && !imgs.length) || loading) return
    setInput('')
    setImagenesAdjuntas([])
    setMenuAdjuntar(false)
    setError('')

    const currentHistory = messagesRef.current
      .map(comoHistorial)
      .filter(m => m.content)
      .slice(-20)

    const userMsg = {
      role: 'user',
      content: msg || (imgs.length === 1 ? 'Te comparto esta imagen.' : `Te comparto ${imgs.length} imágenes.`),
      ...(imgs.length ? { images: imgs.map((x) => x.dataUrl) } : {}),
    }
    const assistantMsg = { role: 'assistant', content: '', type: 'text', ...(imgs.length ? { statusText: 'Leyendo imagen…' } : {}) }
    setMessages(prev => [...prev, userMsg, assistantMsg])
    setLoading(true)

    try {
      const res = await fetch('/api/asistente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: msg,
          history: currentHistory,
          ...(imgs.length ? { images: imgs.map((x) => x.dataUrl) } : {}),
          ...(contexto ? { contexto } : {}),
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        if (data.error === 'plan_upgrade_required') {
          setPlanError(data.message)
          setMessages(prev => prev.slice(0, -2))
          return
        }
        if (data.error === 'cupo_dia') {
          // Se acabó el cupo del día: fuera las dos burbujas y sale el aviso de abajo.
          setMessages(prev => prev.slice(0, -2))
          refreshUsage()
          return
        }
        if (data.error === 'rate_limit') {
          setMessages(prev => {
            const copy = [...prev]
            copy[copy.length - 1] = { ...copy[copy.length - 1], content: data.message }
            return copy
          })
          refreshUsage()
          return
        }
        throw new Error(data.error || 'Error del servidor')
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()

      /* Un evento puede llegar cortado entre dos trozos: lo incompleto espera al
         siguiente (lib/lucas/sse). Sin esto se perdía la tarjeta del préstamo. */
      let resto = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const lectura = partirEventos(resto, decoder.decode(value, { stream: true }))
        resto = lectura.resto
        for (const payload of lectura.eventos) {
          if (payload === '[DONE]') break
          try {
            const parsed = JSON.parse(payload)

            if (parsed.error) {
              setError(parsed.error)
              setMessages(prev => {
                const copy = [...prev]
                const last = copy[copy.length - 1]
                // Si el placeholder del asistente quedo vacio (ej. atascado en
                // "Buscando..."), quitarlo para no dejarlo colgado visualmente
                // — el error se muestra aparte.
                if (last?.role === 'assistant' && !last.content) return copy.slice(0, -1)
                return copy
              })
              break
            }

            if (parsed.type === 'status') {
              setMessages(prev => {
                const copy = [...prev]
                const last = copy[copy.length - 1]
                copy[copy.length - 1] = { ...last, statusText: parsed.text, content: '' }
                return copy
              })
            }

            if (parsed.token) {
              setMessages(prev => {
                const copy = [...prev]
                const last = copy[copy.length - 1]
                // Primer token real — limpiar statusText
                copy[copy.length - 1] = { ...last, statusText: undefined, content: last.content + parsed.token }
                return copy
              })
            }

            if (parsed.type === 'action_proposal') {
              setMessages(prev => {
                const copy = [...prev]
                copy[copy.length - 1] = {
                  role: 'assistant',
                  type: 'action',
                  content: '',
                  actionData: {
                    tool: parsed.tool,
                    input: parsed.input,
                    displayData: parsed.displayData,
                  },
                }
                return copy
              })
            }

            if (parsed.type === 'action_plan') {
              // Varias cosas de un mensaje: una sola tarjeta, un solo Confirmar.
              setMessages(prev => {
                const copy = [...prev]
                copy[copy.length - 1] = { role: 'assistant', type: 'plan', content: '', pasos: parsed.pasos }
                return copy
              })
            }

            if (parsed.type === 'opciones' && Array.isArray(parsed.opciones)) {
              // Bajo la pregunta de Lucas, como su propia fila (Task 18).
              setMessages(prev => [...prev, { role: 'assistant', type: 'opciones', content: '', opciones: parsed.opciones }])
            }

            if (parsed.type === 'ayuda' && parsed.ayuda) {
              setMessages(prev => [...prev, { role: 'assistant', type: 'ayuda', content: '', ayuda: parsed.ayuda }])
            }

            if (parsed.type === 'archivo' && parsed.archivo) {
              // Va DESPUÉS del texto de Lucas, como su propia burbuja (Task 12).
              setMessages(prev => [...prev, { role: 'assistant', type: 'archivo', content: '', archivo: parsed.archivo }])
            }

            if (parsed.type === 'lookup_result') {
              // No mostrar en el chat — Lucas lo procesa internamente y responde con texto limpio
            }
          } catch {}
        }
      }
      refreshUsage()
    } catch {
      setError('Error de conexión. Intenta de nuevo.')
      setMessages(prev => prev.slice(0, -2))
    } finally {
      setLoading(false)
    }
  }, [input, loading, refreshUsage, contexto])

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() }
  }

  const preguntas = generarSugerencias(usageInfo?.alertas)

  const restantes = usageInfo?.restantes ?? null
  const limite = usageInfo?.limite ?? null
  const sinMensajes = restantes !== null && restantes <= 0

  // OJO CON EL ORDEN: esto lee `restantes`, `limite` y `sinMensajes`. Un
  // `const` no se puede leer antes de su línea: ya tumbó esta pantalla una vez
  // («Cannot access 'restantes' before initialization»).
  const nuevaConversacion = () => {
    setMessages([]); messagesRef.current = []; setError(''); setInput('')
    conversacionRef.current = null; huellaRef.current = ''; setVerConversaciones(false)
  }
  const cupo = limite !== null && limite > 0
    ? { usado: Math.min(limite, usageInfo?.usado ?? Math.max(0, limite - (restantes ?? 0))), limite, regalo: !!usageInfo?.regalo, agotado: sinMensajes }
    : null

  // Cada círculo arranca su encargo en el campo: el dueño solo completa.
  const prellenar = (t) => {
    setInput(t)
    setTimeout(() => { const el = inputRef.current; if (el) { el.focus(); el.setSelectionRange(t.length, t.length) } }, 30)
  }
  /* «Informe»: la pregunta y los informes como botones, sin pasar por el modelo.
     Un toque manda la frase completa (lib/lucas/informes-botones). */
  const mostrarInformes = () => {
    setMessages((prev) => [...prev,
      { role: 'assistant', content: PREGUNTA_INFORMES },
      { role: 'assistant', type: 'opciones', content: '', opciones: opcionesDeInformes() },
    ])
  }
  /* «Díctaselo a Lucas» al traer la cartera (5 dic 2026): llega con ?cuaderno=1 y
     el campo ya empezado. Se lee en el cliente (sin useSearchParams: la página se
     prerenderiza y pediría un Suspense). */
  useEffect(() => {
    if (!comoPagina || typeof window === 'undefined') return
    if (new URLSearchParams(window.location.search).get('cuaderno')) prellenar('Te paso un préstamo de mi cuaderno: ')
  }, [comoPagina])
  const deFicha = contexto ? accesosDeContexto(contexto, { esOwner, onPrellenar: prellenar }) : null
  const accesos = deFicha ? deFicha.accesos : accesosDeLucas({ esOwner, onPrellenar: prellenar, onCuaderno: () => archivoRef.current?.click(), onInformes: mostrarInformes })
  const hoja = (
    <Hoja
      accesos={accesos}
      sugerencias={deFicha ? [] : (estadoLucas?.sugerencias ?? [])}
      preguntas={deFicha ? deFicha.preguntas : preguntas}
      onPedir={(t) => sendMessage(t)}
      onSoporte={!deFicha && esOwner ? () => prellenar('Necesito arreglar o cuadrar algo: ') : undefined}
      onCobroRapido={!deFicha ? () => prellenar('Anota un pago de ') : undefined}
    />
  )
  const conversando = messages.length > 0
  /* Con el teclado abierto, la banda compacta: la grande con sus cifras se comía
     media pantalla y entre ella y el teclado no quedaba nada (Carlos, 6 dic 2026,
     captura de iPhone). En PC no hay teclado que mida, así que no cambia. */
  const compacta = conversando || visible.teclado

  return (
    <div className="flex flex-col h-full" style={{ background: 'var(--cf-surface)', position: 'relative' }}>
      {verConversaciones && (
        <ListaConversaciones onNueva={nuevaConversacion} onAbrir={abrirConversacion} onCerrar={() => setVerConversaciones(false)} />
      )}
      {/* ── LA CABECERA ES DEL CHAT, SIEMPRE ──
          En iPhone, al salir el teclado, la cabecera del armazón se quedaba FUERA
          de la pantalla, sin forma de traerla. El dueño, 20 sep 2026: «el icono
          de cerrar Lucas no se ve, o sea no se puede cerrar». Banda, mensajes y
          campo son UNA sola caja que mide lo que de verdad se ve. */}
      <div className={enHoja ? '' : (compacta ? 'lg:hidden' : 'hidden')}>
        <BandaLucas compacta onConversaciones={() => setVerConversaciones(true)} onCerrar={onClose} comoPagina={comoPagina}
          cupo={cupo} pensando={loading} />
      </div>
      <div className={enHoja ? 'hidden' : (compacta ? 'hidden lg:block' : '')}>
        <BandaLucas onConversaciones={() => setVerConversaciones(true)} onCerrar={onClose} comoPagina={comoPagina}
          cupo={cupo} pensando={loading}
          encargosHoy={estadoLucas?.encargosHoy ?? null} esperanVistoBueno={estadoLucas?.esperanVistoBueno ?? null} />
      </div>

      {/* LA HOJA sube sobre la banda con radio 20 arriba. En PC, dos columnas que
          se acomodan solas (`flex-wrap`): la conversación y el panel de accesos. */}
      <div className={`cf-lucas-hoja flex-1 min-h-0 relative${conversando ? ' cf-conversa' : ''}${enHoja ? ' cf-en-hoja' : ''}`} style={{
        display: 'flex', flexWrap: 'wrap', alignItems: 'stretch',
        borderRadius: '26px 26px 0 0', background: 'var(--cf-surface)', overflow: 'hidden',
      }}>
        <section style={{ flex: '999 1 560px', minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column' }}>
          {planError && (
            <div className="mx-4 mt-4 p-3 rounded-[12px] text-sm"
              style={{
                background: 'var(--cf-gold-tint)',
                border: '1px solid color-mix(in srgb, var(--cf-gold) 30%, transparent)',
              }}>
              <p className="font-semibold mb-1" style={{ color: 'var(--cf-gold-dark)' }}>Asistente IA no disponible</p>
              <p style={{ color: 'var(--cf-ink-2)' }}>{planError}</p>
              <a href="/configuracion/plan" className="inline-block mt-2 text-xs font-bold px-3 py-1.5 rounded-lg"
                style={{ background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)' }}>
                Ver planes
              </a>
            </div>
          )}

          <div className="flex-1 overflow-y-auto space-y-3" style={{ padding: (conversando || modoSoporte) ? '16px 16px' : 0 }}>
            {modoSoporte && messages.length === 0 && !planError && (
              <div data-lucas-bienvenida-soporte="1" className="cf-tarjeta-lucas" style={{ maxWidth: 520, margin: '4px auto 0' }}>
                <p className="cf-tarjeta-lucas-ceja">Ayuda rápida con Lucas</p>
                <p className="cf-tarjeta-lucas-titulo" style={{ fontSize: 17 }}>¿Qué necesitas arreglar hoy?</p>
                <p style={{ margin: '6px 0 0', fontSize: 14, lineHeight: 1.45, color: 'var(--cf-ink-2)' }}>
                  Envíame una captura de pantalla, un comprobante o una nota de voz. Te ayudo a cuadrar caja, cuentas, pagos o préstamos en segundos.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                  <button
                    type="button"
                    onClick={() => fotoRef.current?.click()}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 14px',
                      borderRadius: 10, border: '1px solid var(--cf-border)', background: 'var(--cf-ink)',
                      color: 'var(--cf-card)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                    }}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                    Subir captura o foto
                  </button>
                  {esOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        setInput('Quiero cuadrar mis cuentas: tengo ')
                        setTimeout(() => inputRef.current?.focus(), 20)
                      }}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 14px',
                        borderRadius: 10, border: '1px solid var(--cf-border)', background: 'var(--cf-surface)',
                        color: 'var(--cf-ink)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
                      }}
                    >
                      Cuadrar mis cuentas
                    </button>
                  )}
                </div>
                <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--cf-border-soft)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 13, color: 'var(--cf-ink-3)' }}>¿Prefieres hablar con una persona?</span>
                  <a
                    data-lucas-escape-whatsapp="1"
                    href={urlSoporteWhatsApp({ desdeLucas: true, email: session?.user?.email, orgNombre, orgPlan: plan, rol })}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ fontSize: 13, fontWeight: 600, color: 'var(--cf-green-dark)', textDecoration: 'none' }}
                  >
                    Escribir por WhatsApp →
                  </a>
                </div>
              </div>
            )}
            {!modoSoporte && messages.length === 0 && !planError && (
              <div className={enHoja ? '' : 'lg:hidden'}>{hoja}</div>
            )}
            {!modoSoporte && messages.length === 0 && !planError && (
              <div className={enHoja ? 'hidden' : 'hidden lg:flex'} style={{ height: '100%', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
                <p className="text-center" style={{ fontSize: 15, color: 'var(--cf-ink-3)', maxWidth: 360, lineHeight: 1.5 }}>
                  Escríbele o háblale como a un empleado: «María me pagó 20 mil», «¿quién me debe más?». Tú confirmas lo que haga.
                </p>
              </div>
            )}

            {messages.map((msg, i) => {
              /* Todo lo de Lucas va en SU columna, con la marca solo en el primero de
                 cada tanda (Task 17). */
              const primeroDeTanda = messages[i - 1]?.role !== 'assistant'
              if (msg.type === 'archivada') {
                /* Una tarjeta de una conversación anterior: REGISTRO, sin Confirmar. */
                return (
                  <FilaLucas key={i} primero={primeroDeTanda}>
                    <div className="cf-tarjeta-lucas" style={{ opacity: 0.85 }}>
                      <p className="cf-tarjeta-lucas-ceja">De una conversación anterior</p>
                      <p className="cf-tarjeta-lucas-titulo" style={{ fontSize: 15 }}>{msg.titulo}</p>
                      {(msg.filas ?? []).map((f, k) => (
                        <p key={k} className="text-xs" style={{ margin: '4px 0 0', color: 'var(--cf-ink-3)' }}>{f.label}: <span className="cf-num" style={{ color: 'var(--cf-ink-2)' }}>{f.value}</span></p>
                      ))}
                      <p className="text-xs" style={{ margin: '8px 0 0', color: 'var(--cf-ink-3)' }}>Si hay que hacerlo, pídeselo de nuevo.</p>
                    </div>
                  </FilaLucas>
                )
              }
              if (msg.type === 'opciones' && Array.isArray(msg.opciones)) {
                return <FilaLucas key={i} primero={primeroDeTanda}><OpcionesLucas opciones={msg.opciones} activas={i === messages.length - 1 && !loading} onElegir={(o) => sendMessage(o.responde)} /></FilaLucas>
              }
              if (msg.type === 'ayuda' && msg.ayuda) {
                return <FilaLucas key={i} primero={primeroDeTanda}><AyudaCard ayuda={msg.ayuda} /></FilaLucas>
              }
              if (msg.type === 'archivo' && msg.archivo) {
                return <FilaLucas key={i} primero={primeroDeTanda}><ArchivoCard archivo={msg.archivo} /></FilaLucas>
              }
              if (msg.type === 'cartera' && Array.isArray(msg.archivos)) {
                return <FilaLucas key={i} primero={primeroDeTanda}><CarteraCard archivos={msg.archivos} /></FilaLucas>
              }
              if (msg.type === 'plan' && Array.isArray(msg.pasos)) {
                return (
                  <FilaLucas key={i} primero={primeroDeTanda}>
                  <PlanCard
                    pasos={msg.pasos}
                    onHecho={() => { refreshUsage(); refrescarEstado() }}
                    onCancel={() => {
                      setMessages(prev => {
                        const copy = [...prev]
                        copy[i] = { ...copy[i], cancelado: true }
                        return copy
                      })
                    }}
                  />
                  </FilaLucas>
                )
              }
              if (msg.type === 'action' && msg.actionData) {
                return (
                  <FilaLucas key={i} primero={primeroDeTanda}>
                  <AccionCard
                    tool={msg.actionData.tool}
                    input={msg.actionData.input}
                    displayData={msg.actionData.displayData}
                    onConfirm={(data) => {
                      if (data?.message) {
                        setMessages(prev => [...prev, { role: 'assistant', content: data.message, type: 'text' }])
                      }
                      refreshUsage()
                      refrescarEstado()
                    }}
                    onCancel={() => {
                      setMessages(prev => {
                        const copy = [...prev]
                        copy[i] = { ...copy[i], type: 'cancelled' }
                        return copy
                      })
                    }}
                  />
                  </FilaLucas>
                )
              }

              if (msg.type === 'cancelled') return null

              const contenido = (
                <>
                    {msg.content
                      ? (msg.role === 'assistant' ? renderMarkdown(msg.content) : msg.content)
                      : msg.statusText
                      ? (
                        <span className="flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full animate-bounce shrink-0" style={{ background: 'var(--cf-ink-3)', animationDelay: '0ms' }} />
                          <span className="w-1.5 h-1.5 rounded-full animate-bounce shrink-0" style={{ background: 'var(--cf-ink-3)', animationDelay: '150ms' }} />
                          <span className="text-xs italic" style={{ color: 'var(--cf-ink-3)' }}>{msg.statusText}</span>
                        </span>
                      )
                      : (msg.role === 'assistant' && loading && i === messages.length - 1
                        ? (
                          <span className="flex gap-1 items-center py-0.5">
                            <span className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ background: 'var(--cf-ink-3)', animationDelay: '0ms' }} />
                            <span className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ background: 'var(--cf-ink-3)', animationDelay: '150ms' }} />
                            <span className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ background: 'var(--cf-ink-3)', animationDelay: '300ms' }} />
                          </span>
                        ) : null
                      )
                    }
                </>
              )

              /* LA BURBUJA DEL USUARIO NO ES DORADA: el dorado es para la cifra
                 principal, la acción primaria y el foco (DESIGN.md · 1). */
              if (msg.role === 'user') {
                return (
                  <div key={i} className="flex justify-end">
                    <div className="max-w-[84%] whitespace-pre-wrap text-[15px] leading-[1.5]"
                      style={{ padding: '10px 14px', background: 'var(--cf-ink)', color: 'var(--cf-card)', borderRadius: '18px 18px 6px 18px', overflowWrap: 'anywhere' }}>
                      {Array.isArray(msg.images) && msg.images.length > 0 && (
                        <div className="flex gap-1.5 flex-wrap mb-2">
                          {msg.images.map((src, k) => (
                            <img key={k} src={src} alt="Adjunto" className="rounded-[10px] object-cover" style={{ width: 92, height: 92, border: '1px solid rgba(255,255,255,0.18)' }} />
                          ))}
                        </div>
                      )}
                      {msg.imageCount > 0 && !msg.images?.length && (
                        <span className="block text-[11px] mb-1 opacity-75">[{msg.imageCount === 1 ? '1 imagen adjunta' : `${msg.imageCount} imágenes adjuntas`}]</span>
                      )}
                      {contenido}
                    </div>
                  </div>
                )
              }
              return (
                <FilaLucas key={i} primero={primeroDeTanda}>
                  <div className="text-[15px] leading-[1.5]"
                    style={{ display: 'inline-block', maxWidth: '100%', padding: '10px 14px', background: 'var(--cf-card)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink)', borderRadius: primeroDeTanda ? '6px 18px 18px 18px' : 18, overflowWrap: 'anywhere' }}>
                    {contenido}
                  </div>
                </FilaLucas>
              )
            })}

            {error && (
              <p className="text-center text-xs" style={{ color: 'var(--cf-red-dark)' }}>{error}</p>
            )}
            <div ref={bottomRef} />
          </div>

          {/* CAPTURAS Y COMPROBANTES PARA LUCAS (visión con Gemini): dueño y cobrador */}
          <input ref={fotoRef} type="file" accept="image/*" multiple hidden
            onChange={(e) => {
              const elegidos = [...(e.target.files ?? [])]
              if (fotoRef.current) fotoRef.current.value = ''
              agregarFotosChat(elegidos)
            }} />

          {/* SUBIR LA CARTERA (Task 9): fotos del cuaderno, Excel, CSV o PDF, varios
              a la vez. Solo el dueño: /api/carga-asesor no acepta cobradores. Lo
              abren el menú del clip y el círculo «Cuaderno». */}
          {esOwner && (
            <input ref={archivoRef} type="file" accept="image/*,.xlsx,.xls,.csv,.pdf" multiple hidden
              onChange={(e) => {
                const elegidos = [...(e.target.files ?? [])]
                if (archivoRef.current) archivoRef.current.value = ''
                if (!elegidos.length) return
                setMessages(prev => [...prev, { role: 'assistant', type: 'cartera', content: '', archivos: elegidos }])
              }} />
          )}

          {!planError && (sinMensajes ? (
            /* CUPO DEL DÍA AGOTADO (Task 2). Lo que pasa y cuándo vuelve; a quien
               está en Inicial o Básico, cuánto da Crecimiento. */
            <div className="px-3 pt-3 shrink-0" style={{
              background: 'var(--cf-card)', borderTop: '1px solid var(--cf-border)',
              paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
            }}>
              <div className="rounded-[12px] px-4 py-3 text-center"
                style={{
                  background: 'color-mix(in srgb, var(--cf-gold-dark) 10%, var(--cf-fill))',
                  border: '1px solid color-mix(in srgb, var(--cf-gold-dark) 30%, transparent)',
                }}>
                <p className="text-sm font-semibold mb-1" style={{ color: 'var(--cf-ink)' }}>
                  {usageInfo?.regalo
                    ? `Por hoy llegaste al tope de protección de ${limite} mensajes. Mañana sigues sin límite.`
                    : `Ya usaste tus ${limite} mensajes de hoy. Mañana tienes ${limite} más.`}
                </p>
                {['starter', 'basic'].includes(usageInfo?.plan) && (
                  <>
                    <p className="text-xs mb-2" style={{ color: 'var(--cf-ink-2)' }}>En Crecimiento son 20 al día.</p>
                    <a href="/configuracion/plan"
                      className="inline-block text-xs font-bold px-4 py-1.5 rounded-lg"
                      style={{ background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)' }}>
                      Ver planes
                    </a>
                  </>
                )}
              </div>
            </div>
          ) : (
            <Compositor
              valor={input}
              onCambiar={setInput}
              onEnviar={() => sendMessage()}
              onKeyDown={handleKeyDown}
              campoRef={inputRef}
              deshabilitado={loading}
              grabando={voiceRecording}
              tieneAdjuntos={imagenesAdjuntas.length > 0}
              adjuntos={(menuAdjuntar || imagenesAdjuntas.length > 0) ? (
                <div className="mb-2 space-y-2">
                  {menuAdjuntar && (
                    <div
                      data-menu-adjuntar-lucas="1"
                      className="rounded-[14px] overflow-hidden"
                      style={{
                        background: 'var(--cf-surface)',
                        border: '1px solid var(--cf-border-strong)',
                        boxShadow: '0 8px 24px rgba(15,16,22,0.12)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => { setMenuAdjuntar(false); fotoRef.current?.click() }}
                        className="w-full text-left px-3.5 py-2.5 flex items-center gap-2.5"
                      >
                        <span className="w-8 h-8 rounded-[10px] shrink-0 flex items-center justify-center" style={{ background: 'var(--cf-gold-tint)', color: 'var(--cf-gold-dark)' }}>
                          <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 19.5h16.5A2.25 2.25 0 0022.5 17.25V6.75A2.25 2.25 0 0020.25 4.5H3.75A2.25 2.25 0 001.5 6.75v10.5A2.25 2.25 0 003.75 19.5z" />
                          </svg>
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[13px] font-bold" style={{ color: 'var(--cf-ink)' }}>Mostrar captura o comprobante</span>
                          <span className="block text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>Caja, error en pantalla o comprobante Nequi / banco</span>
                        </span>
                      </button>
                      {esOwner && (
                        <button
                          type="button"
                          onClick={() => { setMenuAdjuntar(false); archivoRef.current?.click() }}
                          className="w-full text-left px-3.5 py-2.5 flex items-center gap-2.5"
                          style={{ borderTop: '1px solid var(--cf-border)' }}
                        >
                          <span className="w-8 h-8 rounded-[10px] shrink-0 flex items-center justify-center" style={{ background: 'var(--cf-fill)', color: 'var(--cf-ink-2)' }}>
                            <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                            </svg>
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[13px] font-bold" style={{ color: 'var(--cf-ink)' }}>Subir cuaderno o Excel</span>
                            <span className="block text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>Importar varios clientes y préstamos en lote</span>
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                  {imagenesAdjuntas.length > 0 && (
                    <div className="flex items-center gap-2 flex-wrap px-0.5">
                      {imagenesAdjuntas.map((im) => (
                        <div key={im.id} className="relative">
                          <img src={im.dataUrl} alt={im.nombre || 'Captura'} className="w-14 h-14 rounded-[10px] object-cover" style={{ border: '1px solid var(--cf-border-strong)' }} />
                          <button
                            type="button"
                            aria-label="Quitar imagen"
                            onClick={() => setImagenesAdjuntas((prev) => prev.filter((x) => x.id !== im.id))}
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-[6px] flex items-center justify-center text-[11px] font-bold"
                            style={{ background: 'var(--cf-ink)', color: 'var(--cf-card)' }}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      <span className="text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>
                        Escribe o graba un audio y envía todo junto
                      </span>
                    </div>
                  )}
                </div>
              ) : null}
              clip={(
                <span className="shrink-0 inline-flex items-center gap-0.5">
                  <button
                    type="button"
                    data-btn-captura-lucas="1"
                    aria-label="Enviar captura o comprobante"
                    title="Mostrar captura o comprobante"
                    disabled={loading}
                    onClick={() => { setMenuAdjuntar(false); fotoRef.current?.click() }}
                    className="shrink-0 inline-flex items-center justify-center"
                    style={{
                      width: 36, height: 36, borderRadius: 10, border: 0, cursor: 'pointer',
                      background: 'var(--cf-gold-tint)', color: 'var(--cf-gold-dark)',
                    }}
                  >
                    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 19.5h16.5A2.25 2.25 0 0022.5 17.25V6.75A2.25 2.25 0 0020.25 4.5H3.75A2.25 2.25 0 001.5 6.75v10.5A2.25 2.25 0 003.75 19.5z" />
                    </svg>
                  </button>
                  {esOwner && (
                    <button type="button" aria-label="Adjuntar captura, comprobante o cartera" disabled={loading}
                      onClick={() => setMenuAdjuntar((v) => !v)}
                      className="shrink-0 inline-flex items-center justify-center"
                      style={{ width: 36, height: 36, borderRadius: 10, border: 0, background: menuAdjuntar ? 'var(--cf-fill)' : 'transparent', color: 'var(--cf-ink-2)', cursor: 'pointer' }}>
                      <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M18.38 12.74l-7.2 7.2a4.5 4.5 0 01-6.37-6.37L15.42 2.97a3 3 0 014.24 4.24L9.06 17.8a1.5 1.5 0 01-2.12-2.12l7.94-7.94" />
                      </svg>
                    </button>
                  )}
                </span>
              )}
              voz={(
                <VoiceInput
                  ref={voiceRef}
                  disabled={loading}
                  onRecordingStart={() => setVoiceRecording(true)}
                  onRecordingEnd={() => setVoiceRecording(false)}
                  onConfirm={(text) => {
                    setVoiceRecording(false)
                    setInput(text)
                    setTimeout(() => inputRef.current?.focus(), 50)
                  }}
                  onCancel={() => setVoiceRecording(false)}
                  onSend={(text) => { setVoiceRecording(false); sendMessage(text) }}
                />
              )}
            />
          ))}
        </section>

        {/* PC: la hoja vive al lado, siempre, para pedir otra cosa sin perder la conversación. */}
        <aside className={enHoja ? 'hidden' : 'hidden lg:flex'} style={{
          flex: '1 1 380px', maxWidth: 440, minWidth: 0, height: '100%', flexDirection: 'column',
          overflowY: 'auto', borderLeft: '1px solid var(--cf-border)',
        }}>
          {hoja}
        </aside>
      </div>
    </div>
  )
}
