'use client'
import { useEffect, useState, useRef } from 'react'
import { useRouter }   from 'next/navigation'
import { useAuth }     from '@/hooks/useAuth'
import ClienteForm     from '@/components/clientes/ClienteForm'
import { planTieneFotos } from '@/lib/planes'
import { useCabecera } from '@/components/armazon/Armazon'
import { formatMoney } from '@/lib/i18n'
import PlanExcedido from '@/components/pantallas/PlanExcedido'
import { adaptarPlanExcedido } from '@/lib/adaptadores/planes'

export default function NuevoClientePage() {
  const router = useRouter()
  const { session, puedeCrearClientes, esOwner, loading } = useAuth()
  const [datosCartulina, setDatosCartulina] = useState(null)
  const [metodo, setMetodo] = useState('manual') // 'manual' directo | 'foto' (revisión OCR)
  const [mostrarVarios, setMostrarVarios] = useState(false)
  const [mostrarOpcionesFoto, setMostrarOpcionesFoto] = useState(false)
  const [ocrLoading, setOcrLoading] = useState(false)
  const [ocrError, setOcrError] = useState('')
  // A dónde mandarle cuando la foto no es para este lector.
  const [ocrIrA, setOcrIrA] = useState('')
  const [ocrAdvertencias, setOcrAdvertencias] = useState([])
  const fotoInputRef = useRef(null)
  const fotoCameraRef = useRef(null)

  // La cabecera cambia con la vista: el selector, la revisión del OCR o el
  // formulario. Va AQUÍ —después del estado que lee y antes de cualquier
  // `return`— por dos motivos que ya me mordieron esta tanda:
  //   · `useCabecera` es un HOOK: detrás de un return temprano no se ejecuta,
  //     y la cabecera sale con la X y sin una palabra (pasó en el migrador).
  //   · Puesto ANTES de `const [metodo]`, lee una variable que todavía no
  //     existe y la pantalla entera queda en blanco.
  useCabecera({
    titulo: metodo === 'foto' ? 'Revisa los datos' : 'Nuevo cliente',
    subtitulo: metodo === null
      ? '¿Cómo quieres registrar al cliente?'
      : metodo === 'foto'
        ? 'Datos extraídos de la foto. Verifica y completa.'
        : 'Registra los datos del cliente',
  })

  // ── SE PASÓ DEL PLAN: SE DICE, NO SE DEVUELVE EN SILENCIO ──
  //
  // Estaba `router.replace('/clientes')`: pulsabas «cliente nuevo» y la app te
  // escupía de vuelta a la lista SIN UNA PALABRA. T35-03 existe para esto y
  // llevaba construida sin montar.
  /* ⚠ DOS COSAS DISTINTAS QUE AQUÍ SE MEZCLABAN (17 oct 2026):
   *   · `puedeCrearClientes` es el PERMISO del cobrador, no el plan. Sin él se
   *     enseñaba la pantalla de subir de plan —y como no llegaban los datos,
   *     en realidad rebotaba a la lista sin decir nada—.
   *   · El TOPE del plan no se miraba aquí: el dueño llenaba el formulario
   *     entero y se enteraba al tocar «Crear cliente». Ahora se pregunta antes
   *     (`/api/plan/uso`, el mismo tope que bloquea en el servidor). */
  const [usoPlan, setUsoPlan] = useState(null)
  useEffect(() => {
    if (loading || !puedeCrearClientes) return
    let vivo = true
    fetch('/api/plan/uso')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (vivo && d) setUsoPlan(d) })
      .catch(() => {})
    return () => { vivo = false }
  }, [loading, puedeCrearClientes])
  const enElTope = Boolean(usoPlan?.clientes && Number.isFinite(usoPlan.clientes.limite)
    && usoPlan.clientes.usado >= usoPlan.clientes.limite)

  /* «Crear «X»» desde el buscador de la lista manda `?nombre=X`. Nadie lo leía:
     salía el selector de método y había que volver a escribirlo. Se lee de
     `window.location` (sin `useSearchParams`, que pediría un Suspense). */
  const [nombreInicial, setNombreInicial] = useState('')
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search)
      const n = q.get('nombre')
      if (n && n.trim()) { setNombreInicial(n.trim()); setMetodo('manual') }
      // `?metodo=manual`: quien ya eligió escribirlo (el asistente) no vuelve a elegir.
      else if (q.get('metodo') === 'manual') setMetodo('manual')
    } catch {}
  }, [])

  const handleFotoUpload = async (e) => {
    const archivos = Array.from(e.target.files ?? [])
    if (!archivos.length) return
    if (fotoInputRef.current) fotoInputRef.current.value = ''

    setOcrLoading(true)
    setOcrError('')
    setOcrAdvertencias([])

    const fd = new FormData()
    archivos.forEach(f => fd.append('fotos', f))

    try {
      const res = await fetch('/api/herramientas/leer-cartulina', { method: 'POST', body: fd })
      const json = await res.json()

      if (!res.ok) {
        setOcrError(json.error ?? 'No pudimos leer la foto')
        /* ⚠ SI LA FOTO ERA UNA LISTA, SE DA EL CAMINO, NO SOLO LA MALA NOTICIA.
           Este lector registra de uno en uno; una tabla de cuarenta préstamos
           tiene su propio lector. Decir «aquí no» sin decir «allí sí» deja al
           prestamista con la foto en la mano y sin salida. */
        setOcrIrA(json.codigo === 'ES_LISTA' ? (json.irA ?? '/migrador') : '')
        setOcrLoading(false)
        return
      }

      if (json.advertencias?.length) setOcrAdvertencias(json.advertencias)
      setDatosCartulina(json.datos)
      setMetodo('foto')
      window.scrollTo({ top: 0, behavior: 'instant' })
    } catch {
      setOcrError('Error de conexión. Intenta de nuevo.')
    } finally {
      setOcrLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-40">
        <svg className="animate-spin w-6 h-6 text-[var(--cf-gold)]" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      </div>
    )
  }

  // Un cobrador sin el permiso: se le dice, con a quién pedírselo.
  if (!loading && !puedeCrearClientes) {
    return (
      <div className="max-w-md mx-auto py-16 px-4 text-center flex flex-col items-center gap-3">
        <p className="text-[18px] font-bold" style={{ color: 'var(--cf-ink)' }}>No tienes permiso para crear clientes</p>
        <p className="text-[14px]" style={{ color: 'var(--cf-ink-2)' }}>
          Pídele al administrador del negocio que te lo active en Cobradores.
        </p>
        <button type="button" onClick={() => router.push('/clientes')}
          className="mt-2 h-11 px-5 rounded-[12px] text-[14px] font-semibold"
          style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)', color: 'var(--cf-ink)' }}>
          Volver a clientes
        </button>
      </div>
    )
  }

  // El dueño en el tope de su plan: antes de llenar nada. Enseña qué plan le
  // sirve —solo por encima del suyo— y una salida que no es pagar.
  if (enElTope) {
    const info = adaptarPlanExcedido({
      plan: usoPlan.plan,
      clientes: usoPlan.clientes.usado,
      carteraPorCobrar: 0,
      pais: session?.user?.country,
    }, (n) => formatMoney(n, session?.user?.country))
    if (info) {
      return (
        <PlanExcedido
          {...info}
          onElegirPlan={() => router.push('/configuracion/plan')}
          onSubir={() => router.push('/configuracion/plan')}
          onSeguir={() => router.push('/clientes')}
        />
      )
    }
    // Ya está en el plan más alto: no hay qué venderle, pero sí qué decirle.
    return (
      <div className="max-w-md mx-auto py-16 px-4 text-center flex flex-col items-center gap-3">
        <p className="text-[18px] font-bold" style={{ color: 'var(--cf-ink)' }}>Llegaste al tope de clientes de tu plan</p>
        <p className="text-[14px]" style={{ color: 'var(--cf-ink-2)' }}>
          Tienes {usoPlan.clientes.usado} de {usoPlan.clientes.limite}. Escríbenos y te ampliamos el cupo.
        </p>
        <button type="button" onClick={() => router.push('/clientes')}
          className="mt-2 h-11 px-5 rounded-[12px] text-[14px] font-semibold"
          style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)', color: 'var(--cf-ink)' }}>
          Volver a clientes
        </button>
      </div>
    )
  }

  // Pantalla selector
  if (!metodo) {
    return (
      <div className="max-w-lg mx-auto">
        <input ref={fotoInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFotoUpload} />
        <input ref={fotoCameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFotoUpload} />

        {/* Ni flecha ni titulo propios: los dos los pone el armazon, y aqui
            salian JUSTO debajo. */}

        <div className="space-y-3">
          {/* Opcion principal: Manual */}
          <button
            type="button"
            onClick={() => { setMetodo('manual'); window.scrollTo({ top: 0, behavior: 'instant' }) }}
            disabled={ocrLoading}
            className="w-full text-left rounded-2xl p-5 transition-all active:scale-[0.98] disabled:opacity-60"
            style={{
              background: 'linear-gradient(135deg, color-mix(in srgb, var(--cf-gold) 8%, var(--cf-card)), var(--cf-card))',
              border: '1.5px solid color-mix(in srgb, var(--cf-gold) 30%, var(--cf-border))',
            }}
          >
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: 'color-mix(in srgb, var(--cf-gold) 15%, transparent)', color: 'var(--cf-gold)' }}>
                <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487z" />
                </svg>
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold" style={{ color: 'var(--cf-ink)' }}>Crear manual</h3>
                <p className="text-sm mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>
                  Escribe los datos del cliente paso a paso.
                </p>
              </div>
            </div>
          </button>

          {/* Opcion secundaria: Foto (galeria o camara) */}
          {ocrLoading ? (
            <div className="w-full text-left rounded-2xl p-4"
              style={{ background: 'var(--cf-card)', border: '1.5px solid var(--cf-border)' }}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: 'color-mix(in srgb, var(--cf-ink-2) 12%, transparent)', color: 'var(--cf-ink-2)' }}>
                  <svg className="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                </div>
                <div className="flex-1">
                  <h3 className="text-sm font-semibold" style={{ color: 'var(--cf-ink)' }}>Leyendo foto...</h3>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>Extrayendo datos...</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl overflow-hidden"
              style={{ background: 'var(--cf-card)', border: '1.5px solid var(--cf-border)' }}>
              <div className="px-4 pt-3.5 pb-2">
                <h3 className="text-sm font-semibold" style={{ color: 'var(--cf-ink)' }}>Desde foto</h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>La IA lee la cartulina o libreta</p>
              </div>
              <div className="grid grid-cols-2 gap-0" style={{ borderTop: '1px solid var(--cf-border)' }}>
                <button
                  type="button"
                  onClick={() => fotoInputRef.current?.click()}
                  className="flex items-center justify-center gap-2 py-3 text-sm font-medium transition-all active:scale-[0.97]"
                  style={{ color: 'var(--cf-ink-2)', borderRight: '1px solid var(--cf-border)' }}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0022.5 18.75V5.25A2.25 2.25 0 0020.25 3H3.75A2.25 2.25 0 001.5 5.25v13.5A2.25 2.25 0 003.75 21z" />
                  </svg>
                  Galería
                </button>
                <button
                  type="button"
                  onClick={() => fotoCameraRef.current?.click()}
                  className="flex items-center justify-center gap-2 py-3 text-sm font-medium transition-all active:scale-[0.97]"
                  style={{ color: 'var(--cf-ink-2)' }}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z" />
                  </svg>
                  Cámara
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ══ MUCHOS DE UNA VEZ (19 nov 2026) ══════════════════════════════════
            Esta es la pantalla que más gente distinta abre (158 en 30 días) y lo
            primero que hace quien llega. Solo ofrecía «uno por uno», con media
            pantalla vacía, y pasar la cartera es el muro de la activación: los
            mismos tres caminos que «Trae tu cartera» del Inicio. Solo el dueño
            (los tres son suyos). */}
        {esOwner && !ocrLoading && (
          <div style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--cf-ink-3)' }}>¿Tienes muchos? Pásalos de una vez</span>
            <div style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)', borderRadius: 'var(--cf-r-card)', overflow: 'hidden' }}>
              {[
                { href: '/migrador', titulo: 'Fotos del cuaderno o las cartulinas', ayuda: 'Varias fotos a la vez y la app los lee.',
                  icono: <><path d="M4 4.5A1.5 1.5 0 015.5 3H18a1 1 0 011 1v16a1 1 0 01-1 1H5.5A1.5 1.5 0 014 19.5z" /><path d="M4 17.5h15M8 3v18" /></> },
                { href: '/carga-masiva', titulo: 'Ya lo tengo en Excel', ayuda: 'Sube tu archivo y emparejamos las columnas.',
                  icono: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M4 9h16M4 15h16M10 3v18" /></> },
                { href: '/cargar-cartera', titulo: 'Manda todo junto', ayuda: 'Fotos, Excel o PDF: lo leemos y tú lo revisas y lo cargas.',
                  icono: <><circle cx="9" cy="8" r="3.4" /><path d="M2.5 20a6.5 6.5 0 0113 0" /><path d="M17 4.5l1.6 1.6L22 2.7" /></> },
              ].map((o, i) => (
                <button key={o.href} type="button" onClick={() => router.push(o.href)} style={{
                  display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 64, padding: '12px 16px',
                  background: 'none', border: 0, borderTop: i === 0 ? 'none' : '1px solid var(--cf-hairline)',
                  textAlign: 'left', font: 'inherit', cursor: 'pointer',
                }}>
                  <span aria-hidden style={{ width: 36, height: 36, flex: 'none', borderRadius: 10, display: 'grid', placeItems: 'center', background: 'var(--cf-fill)', color: 'var(--cf-ink-2)' }}>
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{o.icono}</svg>
                  </span>
                  <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--cf-ink)' }}>{o.titulo}</span>
                    <span style={{ fontSize: 13, lineHeight: 1.4, color: 'var(--cf-ink-3)' }}>{o.ayuda}</span>
                  </span>
                  <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--cf-chevron)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}><path d="M9 5l7 7-7 7" /></svg>
                </button>
              ))}
            </div>
          </div>
        )}

        {ocrError && (
          <div className="mt-4 flex items-center gap-2 px-4 py-3 rounded-xl text-sm"
            style={{ background: 'var(--cf-red-pill-bg)', color: 'var(--cf-red-dark)', border: '1px solid color-mix(in srgb, var(--cf-red-dark) 30%, transparent)' }}>
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
            {ocrError}
          </div>
        )}

        {ocrIrA && (
          <button type="button" onClick={() => router.push(ocrIrA)}
            className="mt-2 w-full px-4 py-3 rounded-xl text-sm font-bold"
            style={{ background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)', border: 0 }}>
            Llevarme a «Pasar mi cartera»
          </button>
        )}

        {ocrAdvertencias.length > 0 && (
          <div className="mt-3 space-y-1">
            {ocrAdvertencias.map((a, i) => (
              <p key={i} className="text-[11px]" style={{ color: 'var(--cf-gold-dark)' }}>{a}</p>
            ))}
          </div>
        )}
      </div>
    )
  }

  // Wizard del formulario (directo, con barra compacta Obsidiana arriba para foto/varios)
  return (
    <div className="max-w-2xl lg:max-w-3xl mx-auto">
      <input ref={fotoInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFotoUpload} />
      <input ref={fotoCameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFotoUpload} />

      {/* Barra compacta Obsidiana y Oro: foto cartulina IA o pasar varios en 1 toque sin paso intermedio */}
      {metodo !== 'foto' && (
        <div
          className="mb-4 rounded-[16px] p-3.5"
          style={{ background: '#141519', border: '1px solid rgba(245,197,24,0.28)' }}
        >
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em]" style={{ color: '#F5C518' }}>
              ¿Ya lo tienes en papel o Excel?
            </span>
            {ocrLoading && (
              <span className="text-[11px] font-semibold" style={{ color: 'rgba(255,255,255,0.72)' }}>
                Leyendo foto…
              </span>
            )}
          </div>
          <div className={`grid gap-2 ${esOwner ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <button
              type="button"
              disabled={ocrLoading}
              onClick={() => { setMostrarOpcionesFoto((v) => !v); setMostrarVarios(false) }}
              className="h-10 px-3 rounded-[10px] text-[12.5px] font-bold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-60"
              style={{ background: '#F5C518', color: '#1A1400', border: 0 }}
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z" />
              </svg>
              Foto cartulina (IA)
            </button>
            {esOwner && (
              <button
                type="button"
                disabled={ocrLoading}
                onClick={() => { setMostrarVarios((v) => !v); setMostrarOpcionesFoto(false) }}
                className="h-10 px-3 rounded-[10px] text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-60"
                style={{ background: 'rgba(255,255,255,0.08)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.16)' }}
              >
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 010 3.75H5.625a1.875 1.875 0 010-3.75z" />
                </svg>
                Pasar varios
              </button>
            )}
          </div>

          {mostrarOpcionesFoto && !ocrLoading && (
            <div className="grid grid-cols-2 gap-2 mt-2.5 pt-2.5" style={{ borderTop: '1px solid rgba(255,255,255,0.1)' }}>
              <button
                type="button"
                onClick={() => { setMostrarOpcionesFoto(false); fotoCameraRef.current?.click() }}
                className="h-9 rounded-[10px] text-xs font-semibold flex items-center justify-center gap-1.5"
                style={{ background: 'rgba(255,255,255,0.09)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.14)' }}
              >
                Tomar foto
              </button>
              <button
                type="button"
                onClick={() => { setMostrarOpcionesFoto(false); fotoInputRef.current?.click() }}
                className="h-9 rounded-[10px] text-xs font-semibold flex items-center justify-center gap-1.5"
                style={{ background: 'rgba(255,255,255,0.09)', color: '#FFFFFF', border: '1px solid rgba(255,255,255,0.14)' }}
              >
                Subir de galería
              </button>
            </div>
          )}

          {mostrarVarios && esOwner && (
            <div className="mt-2.5 pt-2.5 space-y-1.5" style={{ borderTop: '1px solid rgba(255,255,255,0.1)' }}>
              {[
                { href: '/migrador', titulo: 'Fotos del cuaderno o cartulinas', ayuda: 'Varias fotos a la vez y la app los lee.' },
                { href: '/carga-masiva', titulo: 'Ya lo tengo en Excel', ayuda: 'Sube tu archivo y emparejamos las columnas.' },
                { href: '/cargar-cartera', titulo: 'Manda todo junto', ayuda: 'Fotos, Excel o PDF: lo leemos y tú lo revisas.' },
              ].map((o) => (
                <button
                  key={o.href}
                  type="button"
                  onClick={() => router.push(o.href)}
                  className="w-full text-left px-3 py-2 rounded-[10px] flex items-center justify-between gap-2 transition-colors"
                  style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}
                >
                  <span className="min-w-0">
                    <span className="block text-xs font-bold" style={{ color: '#FFFFFF' }}>{o.titulo}</span>
                    <span className="block text-[11px]" style={{ color: 'rgba(255,255,255,0.62)' }}>{o.ayuda}</span>
                  </span>
                  <svg className="w-4 h-4 shrink-0" style={{ color: '#F5C518' }} fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              ))}
            </div>
          )}

          {ocrError && (
            <div className="mt-2.5 rounded-[10px] px-3 py-2 text-xs font-medium" style={{ background: 'rgba(239,68,68,0.16)', color: '#FCA5A5' }}>
              {ocrError}
              {ocrIrA && (
                <button
                  type="button"
                  onClick={() => router.push(ocrIrA)}
                  className="block mt-1.5 font-bold underline"
                  style={{ color: '#F5C518' }}
                >
                  Llevarme a «Pasar mi cartera»
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {metodo === 'foto' && (
        <div className="mb-4 flex justify-end">
          <button
            onClick={() => { setMetodo('manual'); setDatosCartulina(null); setOcrError(''); setOcrAdvertencias([]) }}
            className="flex items-center gap-1.5 text-[13px] font-semibold transition-colors"
            style={{ color: 'var(--cf-ink-3)' }}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Limpiar datos de foto
          </button>
        </div>
      )}

      {/* ⚠ LOS AVISOS DE LA FOTO SE VEN AQUÍ, encima de lo leído. Solo se
          pintaban en el selector, y una lectura buena cambia de pantalla: «dos
          préstamos en la cartulina», «los montos no cuadran» y las fotos que no
          se pudieron leer se perdían siempre (agente de los tutoriales, 17 oct
          2026). Son cosas que hay que revisar ANTES de guardar. */}
      {metodo === 'foto' && ocrAdvertencias.length > 0 && (
        <div role="status" className="mb-4 rounded-[12px] px-4 py-3 flex flex-col gap-1"
          style={{ background: 'var(--cf-gold-tint)', border: '1px solid var(--cf-gold-border)' }}>
          <p className="text-[13px] font-bold" style={{ color: 'var(--cf-gold-text)' }}>Revisa esto antes de guardar</p>
          {ocrAdvertencias.map((a, i) => (
            <p key={i} className="text-[13px]" style={{ color: 'var(--cf-gold-text)' }}>{a}</p>
          ))}
        </div>
      )}

      <ClienteForm
        plan={session?.user?.plan ?? 'starter'}
        puedeSubirFoto={planTieneFotos(session?.user?.plan)}
        datosIniciales={datosCartulina}
        esOwner={esOwner}
        nombreInicial={nombreInicial}
      />
    </div>
  )
}
