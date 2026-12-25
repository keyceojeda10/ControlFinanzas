'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import AuthInput  from '@/components/auth/AuthInput'
import AuthButton from '@/components/auth/AuthButton'
import CuentasGuardadas from '@/components/auth/CuentasGuardadas'
import PinDeCuatro from '@/components/auth/PinDeCuatro'
import { leerCuentasGuardadas, guardarCuentaEnTelefono, quitarCuentaDelTelefono } from '@/lib/cuentas-guardadas-cliente'
import { esMensajeDeCuentaMuerta } from '@/lib/cuentas-guardadas-textos'
import { hayHuella, paseConHuella, activarHuella, huellaDeEsteTelefono, huellaEsDe, tocaOfrecerHuella, noOfrecerHuellaPorAhora } from '@/lib/huella-cliente'

// ── Showcase cards (decorative, hardcoded data) ─────────────────
function ShowcasePanel() {
  const today = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase()

  return (
    <div
      className="cf-showcase hidden lg:flex flex-col justify-between relative overflow-hidden p-10 xl:p-14"
      style={{ background: '#0c0d11' }}
    >
      {/* Status bar */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[.07em]" style={{ color: '#8a8e98' }}>
            EN VIVO · {today}
          </p>
          <p className="text-[12.5px] mt-1" style={{ color: '#a3a8b2' }}>
            Plataforma operando con normalidad
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#2fbe6a' }} />
          <span className="text-[12px] font-semibold" style={{ color: '#2fbe6a' }}>Sistemas activos</span>
        </div>
      </div>

      {/* Floating cards */}
      <div className="relative flex-1 my-10 min-h-[420px]">
        {/* Card 1: Recaudo */}
        <div
          className="absolute rounded-[20px] p-5"
          style={{
            top: '4%', left: '4%', width: '280px',
            background: '#16171c', border: '1px solid rgba(255,255,255,0.08)',
            boxShadow: '0 1px 2px rgba(20,20,30,.04), 0 10px 30px rgba(20,20,30,.12)',
            transform: 'rotate(-2deg)',
          }}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-extrabold uppercase tracking-[.07em]" style={{ color: '#8a8e98' }}>RECAUDO DE HOY</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(47,190,106,0.12)', color: '#2fbe6a' }}>+12%</span>
          </div>
          <p className="font-mono-display text-[28px] font-bold" style={{ color: '#f3f3f6' }}>
            <span className="text-[12px]" style={{ color: '#8a8e98' }}>$</span>38<span style={{ color: '#8a8e98' }}>.420.000</span>
          </p>
          <div className="flex items-end gap-[3px] mt-3 h-[28px]">
            {[8,12,10,14,11,16,13,18,15,20,17,22,19,24,28,26].map((h,i) => (
              <div key={i} className="flex-1 rounded-[1px]" style={{ height: `${h * 1.1}px`, background: i === 14 ? '#f5b824' : '#1e2027' }} />
            ))}
          </div>
        </div>

        {/* Card 2: Pago */}
        <div
          className="absolute rounded-[20px] p-5"
          style={{
            top: '46%', right: '2%', width: '300px',
            background: '#16171c', border: '1px solid rgba(255,255,255,0.08)',
            boxShadow: '0 1px 2px rgba(20,20,30,.04), 0 10px 30px rgba(20,20,30,.12)',
            transform: 'rotate(1.5deg)',
          }}
        >
          <div className="flex items-center gap-2.5 mb-3">
            <div className="w-9 h-9 rounded-[12px] flex items-center justify-center text-[12px] font-bold shrink-0" style={{ background: 'rgba(231,164,0,0.18)', border: '1px solid rgba(231,164,0,0.4)', color: '#F5C518' }}>MR</div>
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-extrabold" style={{ color: '#f3f3f6' }}>Marisol Ramirez</p>
              <p className="text-[11px] font-medium" style={{ color: '#8a8e98' }}>Cuota 7/24 · PR-1209</p>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0" style={{ background: 'rgba(245,184,36,0.12)', color: '#f5b824' }}>Pagado</span>
          </div>
          <div className="grid grid-cols-3 gap-4 pt-3" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[.07em]" style={{ color: '#8a8e98' }}>MONTO</p>
              <p className="font-mono-display text-[14px] mt-0.5" style={{ color: '#f3f3f6' }}>$ 850.000</p>
            </div>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[.07em]" style={{ color: '#8a8e98' }}>VIA</p>
              <p className="text-[13px] font-medium mt-0.5" style={{ color: '#f3f3f6' }}>Nequi</p>
            </div>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[.07em]" style={{ color: '#8a8e98' }}>HORA</p>
              <p className="font-mono-display text-[13px] mt-0.5" style={{ color: '#f3f3f6' }}>14:32</p>
            </div>
          </div>
        </div>

        {/* Card 3: Ruta */}
        <div
          className="absolute rounded-[20px] p-5"
          style={{
            bottom: '2%', left: '10%', width: '260px',
            background: '#16171c', border: '1px solid rgba(255,255,255,0.08)',
            boxShadow: '0 1px 2px rgba(20,20,30,.04), 0 10px 30px rgba(20,20,30,.12)',
            transform: 'rotate(-1deg)',
          }}
        >
          <p className="text-[11px] font-extrabold uppercase tracking-[.07em] mb-2.5" style={{ color: '#8a8e98' }}>RUTA HOY · DIEGO ORTIZ</p>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[10px] flex items-center justify-center font-mono-display text-[13px] font-bold shrink-0" style={{ background: 'rgba(245,184,36,0.1)', color: '#f5b824' }}>8</div>
            <div>
              <p className="text-[13px] font-semibold" style={{ color: '#f3f3f6' }}>8 visitas programadas</p>
              <p className="text-[11px]" style={{ color: '#8a8e98' }}>Cra 43 → Belen → Estadio</p>
            </div>
          </div>
        </div>
      </div>

      {/* Testimonial */}
      <div>
        <blockquote
          className="text-[22px] xl:text-[26px] leading-snug"
          style={{ color: '#a3a8b2', fontFamily: 'var(--font-space-grotesk)' }}
        >
          &ldquo;Pasamos de Excel a Control Finanzas y nuestra mora bajo del 14% al 5.2% en cuatro meses.&rdquo;
        </blockquote>
        <p className="text-[12.5px] mt-4 font-medium" style={{ color: '#8a8e98' }}>
          Ricardo Tovar · Prestamos del Valle · 800+ clientes activos
        </p>
      </div>
    </div>
  )
}

// Codigos internos de NextAuth. Cuando `authorize` devuelve null (correo que no
// existe, clave que no coincide) llega 'CredentialsSignin'; el resto son fallos
// de configuracion o de flujos OAuth que no usamos. Para todos ellos el mensaje
// correcto al usuario es el generico.
const CODIGOS_NEXTAUTH = new Set([
  'CredentialsSignin', 'Signin', 'Callback', 'Default', 'Configuration',
  'AccessDenied', 'Verification', 'SessionRequired', 'EmailSignin',
  'OAuthSignin', 'OAuthCallback', 'OAuthCreateAccount', 'OAuthAccountNotLinked',
  'EmailCreateAccount',
])

// Antes esto era una lista blanca de dos palabras ('desactivada', 'suspendida'),
// asi que cualquier mensaje nuevo de lib/auth.js nacia roto: se mostraba como
// "Correo o contraseña incorrectos". Eso se tragaba dos avisos que el usuario
// necesita para saber que hacer:
//
//   · "Demasiados intentos de inicio de sesion. Intenta en 15 minutos."
//   · "Tu cuenta de cobrador excede el limite del plan actual."
//
// En ambos casos la clave estaba BIEN, y decirle lo contrario lo empuja a
// resetear una contrasena correcta o a seguir intentando y extender el bloqueo.
//
// Ahora la regla es al reves: los codigos internos caen al generico y todo lo
// demas -- que solo puede venir de un `throw` nuestro, escrito en espanol para
// el usuario -- se muestra tal cual. Un mensaje nuevo en lib/auth.js ya no
// necesita tocar esta pantalla.
function esCodigoInterno(msg) {
  if (!msg) return true
  if (CODIGOS_NEXTAUTH.has(msg)) return true
  // Red de seguridad: los codigos son un solo token sin espacios; nuestros
  // mensajes son frases. Evita filtrar un codigo nuevo de NextAuth a la pantalla.
  return !msg.includes(' ')
}

// ── Main login page ─────────────────────────────────────────────
export default function LoginPage() {
  const [email,    setEmail]    = useState('')
  const [password, setPassword] = useState('')
  const [error,    setError]    = useState('')
  const [loading,  setLoading]  = useState(false)
  const [verClave, setVerClave] = useState(false)
  const [recordar, setRecordar] = useState(true)
  const [cuentas, setCuentas] = useState([])
  // null (decidiendo) · 'cuentas' (tarjetas) · 'formulario' · 'pin' (entrar con PIN) · 'crear-pin' (tras entrar con clave)
  // Arranca en null: leer localStorage es síncrono pero el efecto corre un
  // tick después del primer render, así que arrancar en 'formulario' pintaba
  // el formulario un instante antes de cambiar a las tarjetas — el flash que
  // se ve en la app instalada, sin red de por medio, cada vez que abre.
  const [modo, setModo] = useState(null)
  const [cuentaPin, setCuentaPin] = useState(null)
  const [cargandoId, setCargandoId] = useState(null)
  const [destino, setDestino] = useState('/dashboard')
  const [pinNuevo, setPinNuevo] = useState('')   // crear-pin: el primero, esperando la confirmación
  const router = useRouter()

  useEffect(() => {
    const lista = leerCuentasGuardadas()
    setCuentas(lista)
    // Siempre decide, incluso con la lista vacía (localStorage bloqueado en
    // modo privado, por ejemplo): si no, `modo` se queda en null y no pinta
    // ni el formulario ni las tarjetas.
    setModo(lista.length ? 'cuentas' : 'formulario')
  }, [])

  const irAlPanel = (url) => { window.location.href = url }

  /* ENTRAR CON HUELLA O CARA (3 oct 2026). El botón sale SOLO en el teléfono
     donde se activó: saliendo en todos, Android contestaba «No hay llaves de
     acceso disponibles» (el dueño: «realmente no sirve»). La activación se
     ofrece al entrar con la contraseña (`alEntrar`). Ver lib/huella.js. */
  const [puedeHuella, setPuedeHuella] = useState(false)
  const [cargandoHuella, setCargandoHuella] = useState(false)
  const [errorHuella, setErrorHuella] = useState('')
  useEffect(() => { if (huellaDeEsteTelefono()) hayHuella().then(setPuedeHuella) }, [])

  /* Toda entrada con éxito pasa por aquí: si el teléfono puede y no la tiene
     (ni dijo «Ahora no» hace poco), se le pregunta una vez antes del panel. */
  async function alEntrar(url) {
    if (tocaOfrecerHuella() && await hayHuella()) { setDestino(url); setErrorHuella(''); setModo('ofrecer-huella'); return }
    irAlPanel(url)
  }

  async function activarHuellaAqui() {
    setErrorHuella(''); setCargandoHuella(true)
    const r = await activarHuella()
    setCargandoHuella(false)
    if (r.ok) { irAlPanel(destino); return }
    if (r.error) setErrorHuella(r.error)
  }

  /* `alFallar`: desde una tarjeta guardada, si la huella se cancela o falla se
     sigue con el PIN de esa cuenta, como antes. */
  async function entrarConHuella({ alFallar } = {}) {
    setErrorHuella(''); setError(''); setCargandoHuella(true)
    try {
      const r = await paseConHuella()
      if (r.cancelado) { alFallar?.(null); return }
      if (r.error) { if (alFallar) alFallar(r.error); else setErrorHuella(r.error); return }
      const s = await signIn('huella', { pase: r.pase, redirect: false })
      if (s?.error) {
        setErrorHuella(s.error === 'VERIFY_EMAIL'
          ? 'Tu correo no está verificado. Entra con tu correo y contraseña para verificarlo.'
          : (esCodigoInterno(s.error) ? 'No se pudo entrar con la huella. Vuelve a intentarlo.' : s.error))
        return
      }
      // Igual que con la contraseña: la sesión ya está; esto solo elige el panel.
      let url = '/dashboard'
      try { const ses = await (await fetch('/api/auth/session')).json(); if (ses?.user?.rol === 'superadmin') url = '/admin/inicio' } catch {}
      irAlPanel(url)
    } finally {
      setCargandoHuella(false)
    }
  }

  async function entrarConCuenta(cuenta, pin) {
    setError('')
    setCargandoId(cuenta.id)
    try {
      const r = await signIn('cuenta-guardada', { id: cuenta.id, llave: cuenta.llave, pin, redirect: false })
      if (r?.error) {
        const msg = r.error
        if (esMensajeDeCuentaMuerta(msg)) {
          quitarCuentaDelTelefono(cuenta.id)
          const lista = leerCuentasGuardadas()
          setCuentas(lista)
          setModo(lista.length ? 'cuentas' : 'formulario')
          setError(msg)
          return
        }
        // Igual que el formulario: VERIFY_EMAIL manda a verificar, y ningún
        // código interno crudo de NextAuth se enseña tal cual.
        if (msg === 'VERIFY_EMAIL') {
          if (cuenta.email) {
            router.push(`/verificar-email?email=${encodeURIComponent(cuenta.email)}`)
          } else {
            setError('Tu correo no está verificado. Entra con tu correo y contraseña para verificarlo.')
          }
          return
        }
        setError(esCodigoInterno(msg) ? 'Correo o contraseña incorrectos' : msg)
        return
      }
      await alEntrar(cuenta.rol === 'superadmin' ? '/admin/inicio' : '/dashboard')
    } catch {
      setError('Sin conexión. Intenta de nuevo.')
    } finally {
      setCargandoId(null)
    }
  }

  function tocarCuenta(cuenta) {
    /* Si la huella de este teléfono es de ESTA cuenta, la tarjeta pide la huella
       y no el PIN. El dueño, 3 oct 2026: «cerré sesión, volví a entrar y no me
       pidió ni huella ni cara, me pidió el PIN». El PIN queda de respaldo. */
    if (huellaEsDe(cuenta.userId)) {
      entrarConHuella({
        alFallar: (msg) => {
          if (cuenta.conPin) { setCuentaPin(cuenta); setModo('pin'); setError(msg ? `${msg} Usa tu PIN.` : '') }
          else entrarConCuenta(cuenta)
        },
      })
      return
    }
    if (cuenta.conPin) { setCuentaPin(cuenta); setError(''); setModo('pin'); return }
    entrarConCuenta(cuenta)
  }

  function quitarCuenta(cuenta) {
    fetch(`/api/cuentas-guardadas/${cuenta.id}`, {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ llave: cuenta.llave }),
    }).catch(() => {})
    quitarCuentaDelTelefono(cuenta.id)
    const lista = leerCuentasGuardadas()
    setCuentas(lista)
    if (!lista.length) setModo('formulario')
  }

  async function guardarEsteTelefono(pin) {
    try {
      const res = await fetch('/api/cuentas-guardadas', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pin ? { pin } : {}),
      })
      if (!res.ok) return
      const nueva = await res.json()
      // Esta persona ya tenía una fila en el servidor para este teléfono (cada
      // entrada con la casilla marcada crea una): sin borrarla queda huérfana
      // ahí para siempre, aunque la tarjeta local ya la reemplazó, y llena
      // «Teléfonos con su cuenta guardada» de aparatos fantasma.
      const vieja = leerCuentasGuardadas().find((c) => c.userId === nueva.userId)
      if (vieja) {
        fetch(`/api/cuentas-guardadas/${vieja.id}`, {
          method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ llave: vieja.llave }),
        }).catch(() => {})
      }
      guardarCuentaEnTelefono(nueva)
    } catch { /* guardar es un extra: si falla, igual entra */ }
  }

  // Crear el PIN: se escribe dos veces. Si no coinciden, se vuelve a empezar.
  async function alEscribirPinNuevo(pin) {
    if (!pinNuevo) { setPinNuevo(pin); setError(''); return }
    if (pin !== pinNuevo) {
      setPinNuevo('')
      setError('Los dos PIN no coinciden. Escríbelo otra vez.')
      return
    }
    setLoading(true)
    await guardarEsteTelefono(pin)
    await alEntrar(destino)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      const result = await signIn('credentials', {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      })

      if (result?.error) {
        const msg = result.error
        if (msg === 'VERIFY_EMAIL') {
          router.push(`/verificar-email?email=${encodeURIComponent(email.trim().toLowerCase())}`)
          return
        }
        setError(esCodigoInterno(msg) ? 'Correo o contraseña incorrectos' : msg)
        return
      }

      // Llegar aqui significa que signIn ACERTO: la persona ya esta dentro.
      // Esta consulta solo decide a que panel mandarla, asi que si falla —red
      // lenta, peticion abortada, respuesta a medias— NO es motivo para decirle
      // que no pudo entrar. Se va al panel normal, que es el caso de casi
      // todos, y el propio dashboard resuelve el rol.
      let esSuperadmin = false
      let rolDeSesion = null
      try {
        const sessionRes = await fetch('/api/auth/session')
        const session    = await sessionRes.json()
        esSuperadmin = session?.user?.rol === 'superadmin'
        rolDeSesion = session?.user?.rol ?? null
      } catch {
        esSuperadmin = false
      }

      const url = esSuperadmin ? '/admin/inicio' : '/dashboard'
      // «Guardar esta cuenta en este teléfono». Al dueño y al superadmin se les
      // pide antes un PIN; al cobrador no.
      if (recordar) {
        if (rolDeSesion === 'owner' || rolDeSesion === 'superadmin') {
          setDestino(url)
          setModo('crear-pin')
          return
        }
        await guardarEsteTelefono()
      }
      await alEntrar(url)
    } catch {
      setError('Error al iniciar sesión. Intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-2" style={{ background: 'var(--color-bg-base)' }}>
      {/* ── Left panel: Form ── */}
      <div className="flex flex-col justify-center items-center px-6 py-10 lg:px-12 xl:px-20 min-h-screen lg:min-h-0">
        <div className="w-full max-w-sm">
          {/* Logo */}
          <div className="mb-8">
            <div className="flex items-center gap-3">
              <img src="/logo-icon.svg" alt="Control Finanzas" width={36} height={36} />
              <span className="flex flex-col leading-[1.1]" style={{ fontFamily: 'var(--font-space-grotesk)', color: 'var(--color-text-primary)' }}>
                <span className="text-[15px] font-bold tracking-[-0.01em]">Control</span>
                <span className="text-[13px] font-medium tracking-[0.02em]" style={{ color: 'var(--color-text-secondary)' }}>Finanzas</span>
              </span>
            </div>
          </div>

          {/* El copy del turno 4. "Bienvenido de vuelta" no dice nada del
              producto; esto sí dice a qué vuelves. */}
          <h1
            className="text-[28px] lg:text-[32px] leading-[1.12] font-semibold mb-2"
            style={{ color: 'var(--cf-ink)', fontFamily: 'var(--font-space-grotesk)', letterSpacing: '-.025em' }}
          >
            Entra a tu cartera
          </h1>
          <p className="text-[14px] mb-7" style={{ color: 'var(--cf-ink-2)' }}>
            Tus clientes, tus rutas y tu caja, donde los dejaste.
          </p>

          {modo === 'cuentas' && (
            <>
              {error && <p className="text-[13px] mb-3" style={{ color: 'var(--cf-red-darker)' }}>{error}</p>}
              <CuentasGuardadas cuentas={cuentas} cargandoId={cargandoId}
                onEntrar={tocarCuenta} onQuitar={quitarCuenta} onOtra={() => { setError(''); setModo('formulario') }} />
            </>
          )}

          {modo === 'pin' && cuentaPin && (
            <div className="flex flex-col gap-4">
              <PinDeCuatro titulo={`PIN de ${cuentaPin.nombre}`} error={error} cargando={cargandoId === cuentaPin.id}
                onCompleto={(pin) => entrarConCuenta(cuentaPin, pin)} />
              {/* Sin esto, quien olvidó el PIN solo tenía «Volver». Entra con su
                  correo y contraseña (y ahí está «La olvidé»); al entrar puede
                  volver a guardar el teléfono con un PIN nuevo. */}
              <button type="button" onClick={() => { setError(''); setEmail(cuentaPin.email || ''); setModo('formulario') }}
                className="text-[14px] font-semibold"
                style={{ background: 'none', border: 0, color: 'var(--cf-ink)', cursor: 'pointer' }}>
                Olvidé mi PIN
              </button>
              <button type="button" onClick={() => { setError(''); setModo('cuentas') }} className="text-[14px] font-semibold"
                style={{ background: 'none', border: 0, color: 'var(--cf-ink-2)', cursor: 'pointer' }}>
                Volver
              </button>
            </div>
          )}

          {modo === 'crear-pin' && (
            <div className="flex flex-col gap-4">
              {/* `key` remonta el campo entre el primer PIN y la confirmación: vacío y con el foco. */}
              <PinDeCuatro key={pinNuevo ? 'confirmar' : 'crear'} error={error} cargando={loading}
                titulo={pinNuevo ? 'Escríbelo otra vez para confirmarlo' : 'Crea un PIN de 4 números para entrar con un toque'}
                onCompleto={alEscribirPinNuevo} />
              <button type="button" onClick={() => alEntrar(destino)} className="text-[14px] font-semibold"
                style={{ background: 'none', border: 0, color: 'var(--cf-ink-2)', cursor: 'pointer' }}>
                Ahora no
              </button>
            </div>
          )}

          {modo === 'ofrecer-huella' && (
            <div className="flex flex-col gap-4">
              <div>
                <p className="text-[18px] font-bold" style={{ color: 'var(--cf-ink)' }}>¿Entrar con tu huella o tu cara la próxima vez?</p>
                <p className="text-[14px] mt-1" style={{ color: 'var(--cf-ink-2)' }}>
                  Sin escribir la contraseña. Tu huella no sale del teléfono: él la revisa y nos avisa que eres tú.
                </p>
              </div>
              {errorHuella && <p className="text-[13px]" style={{ color: 'var(--cf-red-darker)' }}>{errorHuella}</p>}
              <button type="button" onClick={activarHuellaAqui} disabled={cargandoHuella}
                style={{
                  height: 'var(--cf-h-btn)', borderRadius: 'var(--cf-r-control)',
                  background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)',
                  border: 0, cursor: cargandoHuella ? 'default' : 'pointer',
                  fontSize: 15, fontWeight: 700, opacity: cargandoHuella ? 0.6 : 1,
                }}>
                {cargandoHuella ? 'Esperando al teléfono…' : 'Activar huella o cara'}
              </button>
              <button type="button" onClick={() => { noOfrecerHuellaPorAhora(); irAlPanel(destino) }} className="text-[14px] font-semibold"
                style={{ background: 'none', border: 0, color: 'var(--cf-ink-2)', cursor: 'pointer' }}>
                Ahora no
              </button>
            </div>
          )}

          {modo === 'formulario' && (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {error && (
              <div className="flex items-start gap-2.5 text-[13px] rounded-[12px] px-4 py-3"
                style={{
                  background: 'var(--cf-red-bg)',
                  border: '1px solid var(--cf-red-border)',
                  color: 'var(--cf-red-darker)',
                }}
              >
                <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="9" /><path strokeLinecap="round" d="M12 8v5M12 16h.01" />
                </svg>
                {error}
              </div>
            )}

            {/* Campos de 56px, etiqueta ARRIBA y 16px de fuente: por debajo de
                16px iOS hace zoom al enfocar y saca al usuario de la pantalla. */}
            <label className="flex flex-col gap-1.5">
              <span className="text-[12.5px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
                Correo
              </span>
              <input
                type="text"
                inputMode="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                style={{
                  height: 56, padding: '0 16px', borderRadius: 'var(--cf-r-control)',
                  background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
                  outline: 'none', fontSize: 16, color: 'var(--cf-ink)',
                }}
              />
            </label>

            <label className="flex flex-col gap-1.5">
              {/* "La olvidé" va en la fila de la etiqueta, no debajo del campo:
                  se busca ANTES de escribir mal la clave, no después. */}
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-[12.5px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
                  Contraseña
                </span>
                <Link href="/forgot-password" className="text-[12.5px] font-semibold hover:underline"
                  style={{ color: 'var(--cf-gold-dark)' }}>
                  La olvidé
                </Link>
              </span>
              <span className="relative flex items-center">
                <input
                  type={verClave ? 'text' : 'password'}
                  autoComplete="current-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  style={{
                    width: '100%', height: 56, padding: '0 52px 0 16px',
                    borderRadius: 'var(--cf-r-control)',
                    background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
                    outline: 'none', fontSize: 16, color: 'var(--cf-ink)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setVerClave((v) => !v)}
                  aria-label={verClave ? 'Ocultar la contraseña' : 'Ver la contraseña'}
                  className="absolute right-2 inline-flex items-center justify-center"
                  // z-index: sin él el icono queda DEBAJO del fondo del campo en
                  // Safari iOS y no se ve.
                  style={{ width: 40, height: 40, borderRadius: 12, background: 'none', border: 0, zIndex: 2, color: 'var(--cf-ink-3)' }}
                >
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    {verClave
                      ? <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>
                      : <><path d="M3 3l18 18M10.6 10.7a3 3 0 004.2 4.2" /><path d="M9.4 5.8A9.5 9.5 0 0112 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 01-3 3.8M6.3 7.3A17 17 0 002.5 12S6 18.5 12 18.5c1 0 1.9-.2 2.8-.5" /></>}
                  </svg>
                </button>
              </span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={recordar}
                onChange={(e) => setRecordar(e.target.checked)}
                style={{ width: 18, height: 18, accentColor: 'var(--cf-gold)' }}
              />
              <span className="text-[13px]" style={{ color: 'var(--cf-ink-2)' }}>
                Guardar esta cuenta en este teléfono
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              style={{
                height: 'var(--cf-h-btn)', borderRadius: 'var(--cf-r-control)',
                background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)',
                border: 0, cursor: loading ? 'default' : 'pointer',
                fontSize: 15, fontWeight: 700, opacity: loading ? 0.6 : 1,
              }}
            >
              {loading ? 'Entrando…' : 'Entrar'}
            </button>
            {/* Llegar aquí desde las cuentas guardadas («Entrar con otra cuenta»,
                «Olvidé mi PIN») era un camino sin vuelta: no había cómo regresar
                a las tarjetas sin recargar la página. */}
            {cuentas.length > 0 && (
              <button type="button" onClick={() => { setError(''); setModo('cuentas') }} className="text-[14px] font-semibold"
                style={{ background: 'none', border: 0, color: 'var(--cf-ink-2)', cursor: 'pointer' }}>
                Volver a mis cuentas
              </button>
            )}
          </form>
          )}

          {puedeHuella && (modo === 'cuentas' || modo === 'formulario') && (
            <div className="mt-4 flex flex-col gap-2">
              <button type="button" onClick={() => entrarConHuella()} disabled={cargandoHuella}
                className="flex items-center justify-center gap-2"
                style={{
                  height: 'var(--cf-h-btn-2)', borderRadius: 'var(--cf-r-control)',
                  background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
                  fontSize: 15, fontWeight: 700, color: 'var(--cf-ink)', cursor: cargandoHuella ? 'default' : 'pointer',
                  opacity: cargandoHuella ? 0.6 : 1,
                }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M7.86 4.42A9 9 0 0 1 21 12c0 1.37-.1 2.7-.3 4M3.3 8.6A9 9 0 0 0 3 11c0 2.5.5 4.9 1.4 7M12 7a5 5 0 0 1 5 5c0 2.6-.3 5.1-.9 7.5M7 12a5 5 0 0 1 2-4M7.4 16.5A13 13 0 0 0 9 21M12 11v1c0 3.3-.5 6.5-1.6 9.4" />
                </svg>
                {cargandoHuella ? 'Esperando al teléfono…' : 'Entrar con huella o cara'}
              </button>
              {errorHuella && <p className="text-[13px]" style={{ color: 'var(--cf-red-darker)' }}>{errorHuella}</p>}
            </div>
          )}

          {/* Con la sesión ya abierta (ofrecer la huella, crear el PIN) no tiene sentido
              «Crear cuenta» ni el portal del deudor. */}
          {(modo === 'cuentas' || modo === 'formulario' || modo === 'pin') && (<>
          <div className="flex items-center gap-3 my-6">
            <span className="flex-1 h-px" style={{ background: 'var(--cf-divider)' }} />
            <span className="text-[12px]" style={{ color: 'var(--cf-ink-3)' }}>o</span>
            <span className="flex-1 h-px" style={{ background: 'var(--cf-divider)' }} />
          </div>

          <Link
            href="/registro"
            className="flex items-center justify-center"
            style={{
              height: 'var(--cf-h-btn-2)', borderRadius: 'var(--cf-r-control)',
              background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
              fontSize: 14.5, fontWeight: 700, color: 'var(--cf-ink)',
            }}
          >
            Crear cuenta gratis
          </Link>

          {/* La salida al portal del deudor, que hoy NO EXISTE desde el login:
              el cliente final llega aquí buscando su préstamo y se queda sin
              entender qué hacer, porque esta pantalla pide un correo que él
              nunca tuvo. */}
          <p className="text-[13px] mt-6 text-center leading-relaxed" style={{ color: 'var(--cf-ink-3)' }}>
            ¿Eres cliente y quieres ver tu préstamo?{' '}
            <Link href="/portal" className="font-semibold hover:underline" style={{ color: 'var(--cf-gold-dark)' }}>
              Entra con tu cédula
            </Link>
          </p>
          </>)}

          {/* Compliance footer */}
          <div className="flex items-center justify-center gap-4 mt-10 text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
            <span>Cifrado SSL</span>
            <span>·</span>
            <span>Colombia</span>
            <span>·</span>
            <span>v 4.2</span>
          </div>
        </div>
      </div>

      {/* ── Right panel: Showcase (desktop only) ── */}
      <ShowcasePanel />
    </div>
  )
}
