'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import Link from 'next/link'
import Avatar from '@/components/ui/Avatar'

const ESTADO_COLORS = {
  pendiente: 'var(--cf-gold)', contactado: 'var(--cf-blue)', interesado: 'var(--cf-green-dark)',
  no_interesado: 'var(--cf-ink-3)', cerrado: 'var(--cf-blue)', bloqueado: 'var(--cf-red-dark)',
}

const FILTROS = [
  { id: 'todos', label: 'Todos' },
  { id: 'calientes', label: 'Calientes' },
  { id: 'sin_contestar', label: 'Sin contestar' },
  { id: 'bot_off', label: 'Bot apagado' },
]

function horaCorta(d) {
  if (!d) return ''
  const date = new Date(d)
  const hoy = new Date()
  const mismaFecha = date.toDateString() === hoy.toDateString()
  if (mismaFecha) return date.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
  return date.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit' })
}

function textoVentana(ms) {
  if (!ms || ms <= 0) return null
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

function previewTexto(um) {
  if (!um) return 'Sin mensajes'
  const pref = um.rol === 'lead' ? '' : (um.rol === 'admin' ? 'Tú: ' : 'Bot: ')
  if (um.tipoMensaje === 'image') return pref + 'Imagen'
  if (um.tipoMensaje === 'audio') return pref + 'Audio'
  if (um.tipoMensaje === 'call') return 'Llamada'
  return pref + (um.texto || '')
}

export default function ChatsPage() {
  const [chats, setChats] = useState([])
  const [filtro, setFiltro] = useState('todos')
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(true)
  const [activo, setActivo] = useState(null) // lead seleccionado

  const cargarChats = useCallback(() => {
    const params = new URLSearchParams({ filtro })
    if (q) params.set('q', q)
    fetch(`/api/admin/whatsapp-bot/chats?${params}`)
      .then(r => r.json())
      .then(d => setChats(d.chats || []))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [filtro, q])

  useEffect(() => {
    cargarChats()
    const t = setInterval(cargarChats, 8000)
    return () => clearInterval(t)
  }, [cargarChats])

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-[25px] font-semibold text-[var(--cf-ink)]">Chats</h1>
          <p className="text-sm text-[var(--cf-ink-3)] mt-0.5">Conversaciones del bot comercial</p>
        </div>
        <Link href="/admin/whatsapp-bot" className="text-xs text-[var(--cf-blue)] hover:underline">Ver panel</Link>
      </div>

      <div className="flex gap-4 h-[calc(100vh-180px)] min-h-[500px]">
        {/* LISTA DE CHATS */}
        <div className={`${activo ? 'hidden md:flex' : 'flex'} flex-col w-full md:w-[340px] shrink-0 border border-[var(--cf-border)] rounded-[20px] bg-[var(--cf-card)] overflow-hidden`}>
          {/* Buscador */}
          <div className="p-2 border-b border-[var(--cf-border)]">
            <input
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Buscar nombre o teléfono"
              className="w-full px-3 py-2 rounded-[8px] bg-[rgba(255,255,255,0.04)] text-sm text-[var(--cf-ink)] placeholder:text-[var(--cf-ink-3)] outline-none"
            />
          </div>
          {/* Filtros */}
          <div className="flex gap-1 p-2 border-b border-[var(--cf-border)] overflow-x-auto">
            {FILTROS.map(f => (
              <button
                key={f.id}
                onClick={() => setFiltro(f.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] whitespace-nowrap transition-all ${
                  filtro === f.id ? 'bg-[var(--cf-gold)] text-black font-medium' : 'bg-[rgba(255,255,255,0.06)] text-[var(--cf-ink-3)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          {/* Lista */}
          <div className="flex-1 overflow-y-auto divide-y divide-[var(--cf-border)]">
            {loading && <p className="p-4 text-sm text-[var(--cf-ink-3)]">Cargando...</p>}
            {!loading && chats.length === 0 && <p className="p-4 text-sm text-[var(--cf-ink-3)] text-center">Sin chats</p>}
            {chats.map(c => (
              <button
                key={c.id}
                onClick={() => setActivo(c)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-[rgba(255,255,255,0.03)] transition-all ${activo?.id === c.id ? 'bg-[rgba(245,197,24,0.08)]' : ''}`}
              >
                <div className="relative shrink-0">
                  <Avatar nombre={c.nombre} size={42} />
                  {c.botActivo && <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[var(--cf-green-dark)] border-2 border-[var(--cf-card)]" title="Bot activo" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm text-[var(--cf-ink)] font-medium truncate">{c.nombre}</span>
                    <span className="text-[10px] text-[var(--cf-ink-3)] shrink-0">{horaCorta(c.ultimaActividad)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] text-[var(--cf-ink-3)] truncate">{previewTexto(c.ultimoMensaje)}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      {textoVentana(c.ventanaMs) && (
                        <span className={`text-[11px] px-1.5 py-0.5 rounded-full font-medium ${
                          c.ventanaMs > 6 * 3600000 ? 'bg-[rgba(16,185,129,0.15)] text-[var(--cf-green-dark)]'
                          : c.ventanaMs > 2 * 3600000 ? 'bg-[rgba(245,197,24,0.15)] text-[var(--cf-gold)]'
                          : 'bg-[rgba(239,68,68,0.15)] text-[var(--cf-red-dark)]'
                        }`} title="Ventana WhatsApp restante">
                          {textoVentana(c.ventanaMs)}
                        </span>
                      )}
                      {c.registrado && <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-[rgba(16,185,129,0.15)] text-[var(--cf-green-dark)] font-medium">Cliente</span>}
                      {c.temperatura >= 60 && <span className="w-1.5 h-1.5 rounded-full bg-[var(--cf-red-dark)]" title={`Temp ${c.temperatura}`} />}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* PANEL DE CHAT */}
        <div className={`${activo ? 'flex' : 'hidden md:flex'} flex-col flex-1 border border-[var(--cf-border)] rounded-[20px] bg-[var(--cf-card)] overflow-hidden`}>
          {activo
            ? <ChatPanel lead={activo} onBack={() => setActivo(null)} onUpdate={cargarChats} />
            : <div className="flex-1 flex items-center justify-center text-sm text-[var(--cf-ink-3)]">Selecciona un chat</div>}
        </div>
      </div>
    </div>
  )
}

function useVentanaCountdown(ventanaMsInicial) {
  const [ms, setMs] = useState(ventanaMsInicial || 0)
  useEffect(() => { setMs(ventanaMsInicial || 0) }, [ventanaMsInicial])
  useEffect(() => {
    if (ms <= 0) return
    const t = setInterval(() => setMs(p => Math.max(0, p - 60000)), 60000)
    return () => clearInterval(t)
  }, [ms > 0])
  return ms
}

function ChatPanel({ lead, onBack, onUpdate }) {
  const [mensajes, setMensajes] = useState([])
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [botActivo, setBotActivo] = useState(lead.botActivo)
  const [aviso, setAviso] = useState('')
  const [grabando, setGrabando] = useState(false)
  const ventanaMs = useVentanaCountdown(lead.ventanaMs)
  const chatRef = useRef(null)
  const fileRef = useRef(null)
  const mediaRecRef = useRef(null)
  const cancelarRef = useRef(false)
  const cargaInicial = useRef(true)
  const scrollBloqueado = useRef(false)

  const cargar = useCallback(() => {
    fetch(`/api/admin/whatsapp-bot/leads/${lead.id}/conversacion`)
      .then(r => r.json())
      .then(setMensajes)
      .catch(() => {})
  }, [lead.id])

  useEffect(() => {
    setBotActivo(lead.botActivo)
    setAviso('')
    cargaInicial.current = true
    scrollBloqueado.current = false
    cargar()
    const t = setInterval(cargar, 6000)
    return () => clearInterval(t)
  }, [lead.id, lead.botActivo, cargar])

  useEffect(() => {
    const el = chatRef.current
    if (!el || mensajes.length === 0) return
    if (cargaInicial.current) {
      el.scrollTop = el.scrollHeight
      cargaInicial.current = false
      return
    }
    if (!scrollBloqueado.current) {
      el.scrollTop = el.scrollHeight
    }
  }, [mensajes])

  function handleChatScroll() {
    const el = chatRef.current
    if (!el) return
    scrollBloqueado.current = (el.scrollHeight - el.scrollTop - el.clientHeight) > 80
  }

  async function toggleBot() {
    const nuevo = !botActivo
    setBotActivo(nuevo)
    await fetch(`/api/admin/whatsapp-bot/leads/${lead.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ botActivo: nuevo }),
    }).catch(() => {})
    onUpdate?.()
  }

  async function enviar() {
    const t = texto.trim()
    if (!t || enviando) return
    setEnviando(true); setAviso('')
    try {
      const res = await fetch(`/api/admin/whatsapp-bot/leads/${lead.id}/send`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto: t }),
      })
      const r = await res.json()
      if (!res.ok) {
        setAviso(r.mensaje || r.error || 'No se pudo enviar')
      } else {
        setTexto('')
        cargar()
      }
    } catch {
      setAviso('Error de red')
    } finally {
      setEnviando(false)
    }
  }

  async function enviarBlob(blob, filename) {
    setEnviando(true); setAviso('')
    try {
      const fd = new FormData()
      fd.append('file', blob, filename)
      const res = await fetch(`/api/admin/whatsapp-bot/leads/${lead.id}/send`, { method: 'POST', body: fd })
      const r = await res.json()
      if (!res.ok) setAviso(r.mensaje || r.error || 'No se pudo enviar')
      else cargar()
    } catch {
      setAviso('Error de red')
    } finally {
      setEnviando(false)
    }
  }

  async function enviarArchivo(e) {
    const file = e.target.files?.[0]
    if (!file) return
    await enviarBlob(file, file.name)
    if (fileRef.current) fileRef.current.value = ''
  }

  async function toggleGrabacion() {
    // Si esta grabando -> detener y enviar
    if (grabando) {
      cancelarRef.current = false
      mediaRecRef.current?.stop()
      return
    }
    // Iniciar grabacion
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      cancelarRef.current = false
      // WhatsApp/Meta acepta audio/ogg (opus) y audio/mp4; usamos lo que soporte el navegador
      const mime = MediaRecorder.isTypeSupported('audio/ogg;codecs=opus') ? 'audio/ogg;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus'
        : 'audio/mp4'
      const rec = new MediaRecorder(stream, { mimeType: mime })
      const chunks = []
      rec.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data) }
      rec.onstop = async () => {
        stream.getTracks().forEach(t => t.stop())
        setGrabando(false)
        if (cancelarRef.current) return // cancelada: descartar sin enviar
        // Mandar el audio con su tipo NATIVO (webm/ogg/mp4). El servidor lo
        // convierte a ogg/opus con ffmpeg antes de enviarlo a Meta.
        const tipoNativo = mime.split(';')[0]
        const ext = tipoNativo.includes('ogg') ? 'ogg' : tipoNativo.includes('mp4') ? 'm4a' : 'webm'
        const blob = new Blob(chunks, { type: tipoNativo })
        await enviarBlob(blob, `nota-voz.${ext}`)
      }
      mediaRecRef.current = rec
      rec.start()
      setGrabando(true)
      setAviso('')
    } catch {
      setAviso('No se pudo acceder al microfono. Revisa los permisos del navegador.')
    }
  }

  function cancelarGrabacion() {
    cancelarRef.current = true
    mediaRecRef.current?.stop()
  }

  return (
    <>
      {/* Cabecera */}
      <div className="flex items-center gap-3 px-3 py-2.5 border-b border-[var(--cf-border)]">
        <button onClick={onBack} className="md:hidden text-[var(--cf-ink-3)]">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
        </button>
        <Avatar nombre={lead.nombre} size={38} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm text-[var(--cf-ink)] font-medium truncate">{lead.nombre}</span>
            {lead.registrado && <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-[rgba(16,185,129,0.15)] text-[var(--cf-green-dark)] font-medium">Cliente registrado</span>}
          </div>
          <span className="text-[11px] text-[var(--cf-ink-3)] flex items-center gap-1.5">
            {lead.telefono} · temp {lead.temperatura}
            {ventanaMs > 0 && (
              <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium ${
                ventanaMs > 6 * 3600000 ? 'bg-[rgba(16,185,129,0.15)] text-[var(--cf-green-dark)]'
                : ventanaMs > 2 * 3600000 ? 'bg-[rgba(245,197,24,0.15)] text-[var(--cf-gold)]'
                : 'bg-[rgba(239,68,68,0.15)] text-[var(--cf-red-dark)]'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${
                  ventanaMs > 6 * 3600000 ? 'bg-[var(--cf-green-dark)]'
                  : ventanaMs > 2 * 3600000 ? 'bg-[var(--cf-gold)]'
                  : 'bg-[var(--cf-red-dark)]'
                }`} />
                Ventana {textoVentana(ventanaMs)}
              </span>
            )}
            {!ventanaMs && <span className="text-[10px] text-[var(--cf-ink-3)] opacity-50">Sin ventana</span>}
          </span>
        </div>
        {/* Toggle bot */}
        <button
          onClick={toggleBot}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium transition-all ${
            botActivo ? 'bg-[rgba(16,185,129,0.15)] text-[var(--cf-green-dark)]' : 'bg-[rgba(136,136,136,0.15)] text-[var(--cf-ink-3)]'
          }`}
          title="Prender/apagar el bot para este chat"
        >
          <span className={`w-2 h-2 rounded-full ${botActivo ? 'bg-[var(--cf-green-dark)]' : 'bg-[var(--cf-ink-3)]'}`} />
          Bot {botActivo ? 'ON' : 'OFF'}
        </button>
        <a href={`https://wa.me/${(lead.telefono || '').replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="text-[var(--cf-ink-3)] hover:text-[var(--cf-ink)]" title="Abrir en WhatsApp">
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg>
        </a>
      </div>

      {/* Mensajes */}
      <div ref={chatRef} onScroll={handleChatScroll} className="flex-1 overflow-y-auto px-3 py-3 space-y-2 bg-[rgba(0,0,0,0.15)]">
        {mensajes.map(m => <Burbuja key={m.id} m={m} leadId={lead.id} />)}
        {mensajes.length === 0 && <p className="text-center text-sm text-[var(--cf-ink-3)] mt-6">Sin mensajes aún</p>}
      </div>

      {/* Aviso ventana cerrada */}
      {aviso && <div className="px-3 py-2 text-[11px] text-[var(--cf-gold)] bg-[rgba(245,197,24,0.08)] border-t border-[var(--cf-border)]">{aviso}</div>}

      {/* Input */}
      <div className="flex items-center gap-2 p-2 border-t border-[var(--cf-border)]">
        <input ref={fileRef} type="file" accept="image/*,audio/*,application/pdf" onChange={enviarArchivo} className="hidden" />
        {grabando ? (
          <>
            <button onClick={cancelarGrabacion} className="text-[var(--cf-red-dark)] hover:opacity-80 p-1.5" title="Cancelar nota de voz">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
            </button>
            <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-[20px] bg-[rgba(239,68,68,0.12)]">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--cf-red-dark)] animate-pulse" />
              <span className="text-sm text-[var(--cf-red-dark)] flex-1">Grabando...</span>
              <span className="text-[11px] text-[var(--cf-ink-3)]">Cancelar o enviar</span>
            </div>
          </>
        ) : (
          <>
            <button onClick={() => fileRef.current?.click()} disabled={enviando} className="text-[var(--cf-ink-3)] hover:text-[var(--cf-ink)] p-1.5" title="Adjuntar">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" /></svg>
            </button>
            <input
              value={texto}
              onChange={e => setTexto(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar() } }}
              placeholder="Escribe un mensaje..."
              className="flex-1 px-3 py-2 rounded-[20px] bg-[rgba(255,255,255,0.05)] text-sm text-[var(--cf-ink)] placeholder:text-[var(--cf-ink-3)] outline-none"
            />
          </>
        )}
        {/* Boton: si hay texto -> enviar; si no -> grabar/parar nota de voz */}
        {texto.trim() && !grabando ? (
          <button onClick={enviar} disabled={enviando} className="bg-[var(--cf-green-dark)] disabled:opacity-40 text-[var(--cf-ink)] rounded-full p-2" title="Enviar">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>
          </button>
        ) : (
          <button onClick={toggleGrabacion} disabled={enviando} className={`rounded-full p-2 text-[var(--cf-ink)] disabled:opacity-40 ${grabando ? 'bg-[var(--cf-red-dark)]' : 'bg-[var(--cf-green-dark)]'}`} title={grabando ? 'Detener y enviar' : 'Grabar nota de voz'}>
            {grabando ? (
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11a7 7 0 01-14 0m7 7v3m0-3a4 4 0 01-4-4V7a4 4 0 018 0v4a4 4 0 01-4 4z" /></svg>
            )}
          </button>
        )}
      </div>
    </>
  )
}

function Burbuja({ m, leadId }) {
  const esLead = m.rol === 'lead'
  const align = esLead ? 'items-start' : 'items-end'
  const color = esLead
    ? 'bg-[rgba(255,255,255,0.07)] text-white'
    : (m.rol === 'admin' ? 'bg-[var(--cf-gold)] text-black' : 'bg-[var(--cf-green-dark)] text-white')
  const mediaUrl = m.mediaPath ? `/api/admin/whatsapp-bot/media/${m.mediaPath}` : null

  return (
    <div className={`flex flex-col ${align}`}>
      <div className={`max-w-[78%] rounded-[12px] px-3 py-2 ${color}`}>
        {m.rol === 'admin' && <p className="text-[11px] opacity-70 mb-0.5">Tú (manual)</p>}
        {m.tipoMensaje === 'image' && mediaUrl && (
          <a href={mediaUrl} target="_blank" rel="noreferrer">
            <img src={mediaUrl} alt="imagen" className="rounded-[8px] max-w-full max-h-[240px] mb-1" />
          </a>
        )}
        {m.tipoMensaje === 'audio' && mediaUrl && (
          <audio controls src={mediaUrl} className="max-w-full mb-1" />
        )}
        {m.tipoMensaje === 'call' && (
          <span className="flex items-center gap-1.5 text-[13px]">
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.2.2 2.4.6 3.6.1.4 0 .8-.3 1l-2.2 2.2z"/></svg>
            Llamada entrante
          </span>
        )}
        {m.texto && !['[nota de voz]', '[imagen no legible]'].includes(m.texto) && (
          <p className="text-[13px] whitespace-pre-wrap break-words">{m.texto}</p>
        )}
      </div>
      <span className="text-[11px] text-[var(--cf-ink-3)] mt-0.5 px-1 flex items-center gap-1">
        {new Date(m.createdAt).toLocaleString('es-CO', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
        {!esLead && <EstadoEntrega m={m} />}
      </span>
    </div>
  )
}

// Indicador de entrega para mensajes salientes (bot/admin), basado en los
// acks de Meta (value.statuses[] del webhook -> BotConversacion.estadoEntrega).
function EstadoEntrega({ m }) {
  if (m.estadoEntrega === 'fallido') {
    return (
      <span className="text-[var(--cf-red-dark)] flex items-center gap-0.5" title={m.errorEntrega || 'No entregado'}>
        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd"/></svg>
        No entregado
      </span>
    )
  }
  if (m.estadoEntrega === 'leido') {
    return <svg className="w-3.5 h-3.5 text-[#53bdeb]" fill="currentColor" viewBox="0 0 16 11"><path d="M11.071.653a.5.5 0 0 1 .063.704l-6.5 8a.5.5 0 0 1-.74.036L.653 6.073a.5.5 0 1 1 .694-.72l2.946 2.844 6.16-7.58a.5.5 0 0 1 .618-.064zM15.071.653a.5.5 0 0 1 .063.704l-6.5 8a.5.5 0 0 1-.74.036l-1-.96a.5.5 0 1 1 .694-.72l.61.587 6.16-7.58a.5.5 0 0 1 .618-.064z"/></svg>
  }
  if (m.estadoEntrega === 'entregado') {
    return <svg className="w-3.5 h-3.5 opacity-60" fill="currentColor" viewBox="0 0 16 11"><path d="M11.071.653a.5.5 0 0 1 .063.704l-6.5 8a.5.5 0 0 1-.74.036L.653 6.073a.5.5 0 1 1 .694-.72l2.946 2.844 6.16-7.58a.5.5 0 0 1 .618-.064zM15.071.653a.5.5 0 0 1 .063.704l-6.5 8a.5.5 0 0 1-.74.036l-1-.96a.5.5 0 1 1 .694-.72l.61.587 6.16-7.58a.5.5 0 0 1 .618-.064z"/></svg>
  }
  if (m.estadoEntrega === 'enviado') {
    return <svg className="w-3.5 h-3.5 opacity-50" fill="currentColor" viewBox="0 0 16 11"><path d="M11.071.653a.5.5 0 0 1 .063.704l-6.5 8a.5.5 0 0 1-.74.036L.653 6.073a.5.5 0 1 1 .694-.72l2.946 2.844 6.16-7.58a.5.5 0 0 1 .618-.064z"/></svg>
  }
  return null
}
