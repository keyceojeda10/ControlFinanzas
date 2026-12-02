'use client'

import { formatMoney, soloDecimal } from '@/lib/i18n'
import Configuracion from '@/components/pantallas/Configuracion'
import TuNegocio from '@/components/pantallas/config/TuNegocio'
import ComoPrestas from '@/components/pantallas/config/ComoPrestas'
import PlanYPagos from '@/components/pantallas/config/PlanYPagos'
import IndiceNuevo, { TarjetaNegocio } from '@/components/pantallas/config/IndiceNuevo'
import { CabeceraDetalle } from '@/components/armazon/CabeceraInicio'
import { PastillaProfe } from '@/components/tutoriales/PiezasProfe'
import { useCabecera } from '@/components/armazon/Armazon'
import { valoresIndice, filasIndice, seccionesConfig } from '@/lib/adaptadores/configuracion'
import { useState, useEffect, Suspense } from 'react'
import { useSession } from 'next-auth/react'
import Link                    from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import { useAuth }             from '@/hooks/useAuth'
import { Card }                from '@/components/ui/Card'
import { Button }              from '@/components/ui/Button'
import { Badge }               from '@/components/ui/Badge'
import { Skeleton }            from '@/components/ui/Skeleton'
import { PLANES_CONFIG }       from '@/lib/planes'
import { AVATARS, AVATAR_CATEGORIES } from '@/lib/avatars'
import Avatar                  from '@/components/ui/Avatar'
import { Modal }               from '@/components/ui/Modal'
import { ConfirmModal }        from '@/components/ui/ConfirmModal'
import DiasSinCobroSelector    from '@/components/ui/DiasSinCobroSelector'
import FestivosManager         from '@/components/ui/FestivosManager'
import MetodoPagoAdmin         from '@/components/pagos/MetodoPagoAdmin'
import ThemeToggle             from '@/components/ui/ThemeToggle'
import { Toggle }              from '@/components/ui/Toggle'
import { useTheme }             from '@/lib/theme/ThemeProvider'
import { getCountryList, COUNTRIES } from '@/lib/countries'
import { ChecklistCamposRecibo } from '@/components/recibos/CamposReciboEditor'
import { puedeRetroceder } from '@/lib/armazon'
import PreferenciasAvisos from '@/components/avisos/PreferenciasAvisos'
import TelefonosGuardados from '@/components/cuentas/TelefonosGuardados'
import EntrarConHuella from '@/components/configuracion/EntrarConHuella'
import AyudaProfe from '@/components/tutoriales/AyudaProfe'
import { useProfe } from '@/components/tutoriales/ProfeProvider'
import { EnlaceProfe } from '@/components/tutoriales/PiezasProfe'
import { pedirInstalar } from '@/components/layout/PuertaInstalacion'

const PAISES_LIST = getCountryList()
const WHATSAPP_SOPORTE = '573011993001'

const planBadge  = { starter: 'gray', basic: 'blue', growth: 'yellow', standard: 'purple', professional: 'green' }
const PRECIOS    = Object.fromEntries(Object.entries(PLANES_CONFIG).map(([k, v]) => [k, v.precio]))
const PLAN_NAMES = Object.fromEntries(Object.entries(PLANES_CONFIG).map(([k, v]) => [k, v.nombre]))

function Alerta({ tipo = 'success', children }) {
  const styles = {
    success: { background: 'var(--cf-green-pill-bg)', borderColor: 'var(--cf-green)', color: 'var(--cf-green-dark)' },
    error:   { background: 'var(--cf-red-pill-bg)',  borderColor: 'var(--cf-red-border)',  color: 'var(--cf-red-dark)' },
    warning: { background: 'var(--cf-gold-tint)', borderColor: 'var(--cf-gold-border)', color: 'var(--cf-gold-dark)' },
  }
  return (
    <div className="border rounded-[12px] px-4 py-3 text-sm" style={styles[tipo] ?? styles.success}>
      {children}
    </div>
  )
}

const inputClass =
  'cf-input w-full max-w-[560px] h-11 px-3 rounded-[12px] border border-[var(--cf-border)] bg-[var(--cf-fill)] text-sm text-[var(--cf-ink)] focus:outline-none focus:border-[var(--cf-gold)] transition-all disabled:opacity-50 disabled:cursor-not-allowed'

// ══════════════════════════════════════════════════════════════
// TAB 1 — MI PERFIL
// ══════════════════════════════════════════════════════════════
function TabPerfil() {
  const { session, updateSession } = useAuth()

  const [perfil,  setPerfil]  = useState(null)
  const [loading, setLoading] = useState(true)
  const [nombre,       setNombre]       = useState('')
  const [guardandoNom, setGuardandoNom] = useState(false)
  const [msgNom,       setMsgNom]       = useState(null)
  const [pwActual,    setPwActual]    = useState('')
  const [pwNuevo,     setPwNuevo]     = useState('')
  const [pwConfirmar, setPwConfirmar] = useState('')
  const [guardandoPw, setGuardandoPw] = useState(false)
  const [msgPw,       setMsgPw]       = useState(null)
  const [avatarSeleccionado, setAvatarSeleccionado] = useState(null)
  const [guardandoAvatar, setGuardandoAvatar] = useState(false)
  const [msgAvatar, setMsgAvatar] = useState(null)
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false)
  const [telefono,       setTelefono]       = useState('')

  useEffect(() => {
    fetch('/api/configuracion/perfil')
      .then((r) => r.json())
      .then((d) => { setPerfil(d); setNombre(d.nombre ?? ''); setAvatarSeleccionado(d.avatarId ?? null); setTelefono(d.telefono ?? '') })
      .finally(() => setLoading(false))
  }, [])

  /* ══ UN SOLO GUARDADO PARA LA TARJETA ══════════════════════════════════
     Habia DOS botones aqui: «Guardar WhatsApp» justo debajo del telefono y
     «Guardar nombre» cinco elementos mas abajo, detras del Rol —que ni siquiera
     se edita—. Reportado tal cual: «esos botones de guardado estan extranos y
     aparte hasta de tamano diferente son».

     Y de tamano distinto porque cada uno se ajustaba a su texto: «Guardar
     WhatsApp» es mas largo que «Guardar nombre».

     Es UNA tarjeta con DOS campos editables: se guarda entera. El endpoint ya
     aceptaba los dos campos en la misma llamada, asi que no hay nada nuevo del
     lado del servidor.

     ⚠ El telefono solo se manda si hay algo escrito. Vaciarlo mandaba `null`, y
     el API convierte eso en una cadena vacia que no pasa su propia validacion de
     longitud: respondia «Ingresa un numero valido» a quien solo queria borrarlo.
     Sin mandarlo, el numero se queda como estaba en vez de dar un error que no
     explica nada. */
  const guardarDatos = async () => {
    setGuardandoNom(true); setMsgNom(null)
    const limpio = telefono.replace(/\D/g, '')
    if (limpio && (limpio.length < 7 || limpio.length > 15)) {
      setMsgNom({ tipo: 'error', texto: 'Ingresa un número de WhatsApp válido' })
      setGuardandoNom(false); return
    }
    try {
      const res  = await fetch('/api/configuracion/perfil', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre, ...(limpio && { telefono: limpio }) }),
      })
      const data = await res.json()
      if (res.ok) {
        if (limpio) setPerfil(p => ({ ...p, telefono: limpio }))
        setMsgNom({ tipo: 'success', texto: 'Datos actualizados' })
      } else {
        setMsgNom({ tipo: 'error', texto: data.error ?? 'Error al guardar' })
      }
    } catch {
      setMsgNom({ tipo: 'error', texto: 'Error de conexión' })
    } finally { setGuardandoNom(false) }
  }

  const guardarAvatar = async (id) => {
    setAvatarSeleccionado(id)
    setGuardandoAvatar(true); setMsgAvatar(null)
    try {
      const res = await fetch('/api/configuracion/perfil', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatarId: id || null }),
      })
      if (res.ok) {
        setMsgAvatar({ tipo: 'success', texto: 'Avatar actualizado' })
        // Forzar refresh del JWT para que Header/Sidebar lo muestren al instante
        if (updateSession) await updateSession()
      } else {
        setMsgAvatar({ tipo: 'error', texto: 'Error al guardar avatar' })
      }
    } catch {
      setMsgAvatar({ tipo: 'error', texto: 'Error de conexión' })
    } finally { setGuardandoAvatar(false) }
  }

  const cambiarPassword = async () => {
    setMsgPw(null)
    if (!pwActual || !pwNuevo || !pwConfirmar) {
      setMsgPw({ tipo: 'error', texto: 'Todos los campos son obligatorios' }); return
    }
    if (pwNuevo.length < 6) {
      setMsgPw({ tipo: 'error', texto: 'La nueva contraseña debe tener al menos 6 caracteres' }); return
    }
    if (pwNuevo !== pwConfirmar) {
      setMsgPw({ tipo: 'error', texto: 'Las contraseñas no coinciden' }); return
    }
    setGuardandoPw(true)
    try {
      const res  = await fetch('/api/configuracion/perfil', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passwordActual: pwActual, nuevoPassword: pwNuevo }),
      })
      const data = await res.json()
      if (res.ok) {
        setMsgPw({ tipo: 'success', texto: 'Contraseña actualizada correctamente' })
        setPwActual(''); setPwNuevo(''); setPwConfirmar('')
      } else {
        setMsgPw({ tipo: 'error', texto: data.error ?? 'Error al cambiar contraseña' })
      }
    } catch {
      setMsgPw({ tipo: 'error', texto: 'Error de conexión' })
    } finally { setGuardandoPw(false) }
  }

  if (loading) return (
    <div className="space-y-3">
      <Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-2/3" />
    </div>
  )

  return (
    <div className="space-y-5">
      <Card>
        <p className="text-[15px] font-semibold text-[var(--cf-ink-3)] mb-4">Información personal</p>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--cf-ink-3)]">Nombre</label>
            <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} className={inputClass} />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--cf-ink-3)]">Email</label>
            <input type="email" value={perfil?.email ?? ''} readOnly disabled className={inputClass} />
            <p className="text-[10px] text-[var(--cf-ink-3)]">El email no se puede cambiar</p>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--cf-ink-3)]">Número de WhatsApp</label>
            <input
              type="tel"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              placeholder="Ej: 3001234567"
              className={inputClass}
            />
            <p className="text-[10px] text-[var(--cf-ink-3)]">Lo usamos para enviarte códigos de verificación. Si lo cambias, usa el nuevo número para iniciar sesión.</p>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--cf-ink-3)]">Rol</label>
            <div className="flex items-center gap-2">
              <Badge variant={session?.user?.rol === 'owner' ? 'blue' : 'gray'}>
                {{ owner: 'Administrador', cobrador: 'Cobrador', superadmin: 'Super Admin' }[session?.user?.rol] ?? 'Usuario'}
              </Badge>
            </div>
          </div>
          {msgNom && <Alerta tipo={msgNom.tipo}>{msgNom.texto}</Alerta>}
          {/* A todo el ancho: un boton que se ajusta a su texto cambia de tamano
              segun lo que diga, y al lado de otro se ve descuadrado. */}
          <Button onClick={guardarDatos} loading={guardandoNom} size="sm" className="w-full">
            Guardar cambios
          </Button>
        </div>
      </Card>

      <Card>
        <p className="text-[15px] font-semibold text-[var(--cf-ink-3)] mb-3">Avatar de perfil</p>
        <p className="text-[11px] text-[var(--cf-ink-3)] mb-4">
          Se mostrará en el menú y en el sidebar.
        </p>

        {/* Preview actual + acciones */}
        <div className="flex items-center gap-3">
          <Avatar nombre={nombre || perfil?.nombre} avatarId={avatarSeleccionado} size={56} fontSize={20} />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold truncate" style={{ color: 'var(--cf-ink)' }}>{nombre || perfil?.nombre}</p>
            <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--cf-ink-3)' }}>
              {avatarSeleccionado ? AVATARS.find(a => a.id === avatarSeleccionado)?.nombre ?? 'Avatar seleccionado' : 'Usando iniciales del nombre'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setAvatarPickerOpen(true)}
              className="text-[11px] px-3 py-1.5 rounded-full transition-colors font-medium"
              style={{ color: 'var(--cf-gold)', background: 'var(--cf-gold-tint)', border: '1px solid color-mix(in srgb, var(--cf-gold) 25%, transparent)' }}
            >
              Cambiar
            </button>
            {avatarSeleccionado && (
              <button
                onClick={() => guardarAvatar(null)}
                disabled={guardandoAvatar}
                className="text-[11px] px-3 py-1.5 rounded-full transition-colors font-medium"
                style={{ color: 'var(--cf-red-dark)', background: 'color-mix(in srgb, var(--cf-red-dark) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--cf-red-dark) 20%, transparent)' }}
              >
                Quitar
              </button>
            )}
          </div>
        </div>
        {msgAvatar && <div className="mt-3"><Alerta tipo={msgAvatar.tipo}>{msgAvatar.texto}</Alerta></div>}
      </Card>

      <Modal open={avatarPickerOpen} onClose={() => setAvatarPickerOpen(false)} title="Elige tu avatar" size="lg">
        <div className="space-y-5 max-h-[70dvh] overflow-y-auto pr-1" style={{ scrollbarWidth: 'thin' }}>
          {AVATAR_CATEGORIES.map(cat => {
            const catAvatars = AVATARS.filter(a => a.categoria === cat.id)
            if (!catAvatars.length) return null
            return (
              <div key={cat.id}>
                <p className="text-[15px] font-semibold text-[var(--cf-ink-3)] mb-2.5">{cat.nombre}</p>
                <div className="grid grid-cols-5 sm:grid-cols-8 gap-2.5">
                  {catAvatars.map((av) => {
                    const selected = avatarSeleccionado === av.id
                    return (
                      <button
                        key={av.id}
                        onClick={() => { guardarAvatar(av.id); setAvatarPickerOpen(false) }}
                        disabled={guardandoAvatar}
                        className="group relative rounded-full overflow-hidden transition-all hover:scale-110 active:scale-95"
                        style={{
                          aspectRatio: '1',
                          boxShadow: selected ? '0 0 0 3px var(--cf-gold), 0 0 0 5px color-mix(in srgb, var(--cf-gold) 20%, transparent)' : 'none',
                          transform: selected ? 'scale(1.08)' : undefined,
                        }}
                        title={av.nombre}
                      >
                        {/* `loading="lazy"`: son 96 y el selector abre con
                            cuatro filas a la vista. Sin esto se piden los 96 de
                            golpe en una red de barrio. */}
                        <img src={av.src} alt={av.nombre} loading="lazy" decoding="async" className="w-full h-full" />
                        {selected && (
                          <div className="absolute inset-0 flex items-end justify-center pb-1">
                            <div className="w-4 h-4 rounded-full flex items-center justify-center" style={{ background: 'var(--cf-gold)' }}>
                              <svg className="w-2.5 h-2.5" fill="none" stroke="var(--cf-gold-ink)" strokeWidth={2.5} viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                              </svg>
                            </div>
                          </div>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}

          {/* ⚠ ESTA LÍNEA ES UNA OBLIGACIÓN, NO UN ADORNO.
              Ocho de las doce secciones no piden nada (CC0, MIT, Apache 2.0).
              CUATRO son CC BY 4.0 —Gestos, Sonrisas, Garabatos y Retratos— y
              se pueden usar y vender a cambio de decir de quién son, donde se
              vea. Esto es «donde se vea».

              Si algún día alguien borra esta línea, lo correcto es quitar esas
              cuatro secciones, no la línea. Hay una prueba que lo vigila. La
              lista completa está en `public/avatars/LICENCIAS.txt`. */}
          <p className="text-[10px] leading-relaxed pt-1" style={{ color: 'var(--cf-ink-4)' }}>
            Ilustraciones de <a href="https://dicebear.com" target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline' }}>DiceBear</a>,
            Bootstrap y Google. Gestos por Lisa Wischofsky, Sonrisas por Ashley Seo,
            Garabatos por vijay verma y Retratos por Micah Lanier (CC BY 4.0).
          </p>
        </div>
      </Modal>

      <Card>
        <p className="text-[15px] font-semibold text-[var(--cf-ink-3)] mb-4">Cambiar contraseña</p>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--cf-ink-3)]">Contraseña actual</label>
            <input type="password" value={pwActual} onChange={(e) => setPwActual(e.target.value)} placeholder="Tu contraseña actual" className={inputClass} />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--cf-ink-3)]">Nueva contraseña</label>
            <input type="password" value={pwNuevo} onChange={(e) => setPwNuevo(e.target.value)} placeholder="Mínimo 6 caracteres" className={inputClass} />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--cf-ink-3)]">Confirmar nueva contraseña</label>
            <input type="password" value={pwConfirmar} onChange={(e) => setPwConfirmar(e.target.value)} placeholder="Repite la nueva contraseña" className={inputClass} />
          </div>
          {msgPw && <Alerta tipo={msgPw.tipo}>{msgPw.texto}</Alerta>}
          <Button onClick={cambiarPassword} loading={guardandoPw} size="sm">Cambiar contraseña</Button>
        </div>
      </Card>

      {/* Entrar con huella o cara (3 oct 2026). Al cambiar la contraseña de
          arriba, se quitan de todos los teléfonos. */}
      <EntrarConHuella />
    </div>
  )
}

// ══════════════════════════════════════════════════════════════
// TAB 2 — MI ORGANIZACIÓN
// ══════════════════════════════════════════════════════════════

/* ══ QUÉ RECIBE EL CLIENTE AL PAGAR ══════════════════════════════════════════
   Lo decide el dueño y vale para todos sus cobradores: «hay algunos administradores
   que no les gusta mucho que el cliente sepa sus cuentas». */
const OPCIONES_RECIBO_CLIENTE = [
  { id: 'tarjeta', titulo: 'El comprobante con su tarjeta',
    texto: 'El recibo lleva un enlace donde ve sus pagos, lo que le falta y su próxima cuota. Si un pago no aparece, te avisa a ti.' },
  { id: 'comprobante', titulo: 'Solo el comprobante', texto: 'El recibo de siempre, sin enlace.' },
  { id: 'nada', titulo: 'Nada', texto: 'No se ofrece mandarle el recibo. Se puede seguir imprimiendo.' },
]

/* ══ EL MENSAJE QUE SALE PRIMERO EN «COBRO» (2 dic 2026) ══
   PRESTA MIL: «que cuando uno ingrese al chat del cliente aparezca ese [Pedir
   comprobante] de primero». Vale para el dueño y todos sus cobradores, en todos
   los teléfonos (lib/adaptadores/plantillas-wa.js, PRIMERAS_DE_COBRO). */
const OPCIONES_PRIMERA_COBRO = [
  { id: null, titulo: 'El orden de siempre', texto: 'Sale primero el recordatorio, o el último que mandaste desde ese teléfono.' },
  { id: 'comprobante', titulo: 'Pedir comprobante', texto: 'Pide la foto del pago, con la cuenta de la ruta para transferir.' },
  { id: 'recordatorio', titulo: 'Recordatorio amable', texto: 'La cuota de hoy, el saldo y el próximo pago.' },
  { id: 'visita', titulo: 'Confirmar visita', texto: 'Avisa que hoy pasas a cobrar.' },
  { id: 'historial', titulo: 'Historial completo', texto: 'Todos los pagos del crédito.' },
]

function PrimeraDeCobro({ valor, onCambiar }) {
  const { update: refrescarSesion } = useSession()
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const elegir = async (id) => {
    if (id === (valor ?? null) || guardando) return
    setGuardando(true)
    setError('')
    try {
      const res = await fetch('/api/configuracion/organizacion', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ waPrimeraCobro: id }),
      })
      if (!res.ok) { setError('No se pudo guardar. Inténtalo de nuevo.'); return }
      onCambiar(id)
      // La hoja lo lee de la sesión: sin esto, en este teléfono seguiría el anterior.
      refrescarSesion?.().catch?.(() => {})
    } catch {
      setError('Sin conexión. Inténtalo de nuevo.')
    } finally { setGuardando(false) }
  }
  return (
    <div data-seccion="primera-de-cobro" role="radiogroup" aria-label="Mensaje que sale primero en Cobro" style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--cf-ink)' }}>Mensaje que sale primero en «Cobro»</span>
      <span style={{ fontSize: 13, lineHeight: 1.4, color: 'var(--cf-ink-2)' }}>
        Al abrir el WhatsApp de un cliente. Vale para ti y para todos tus cobradores.
      </span>
      {OPCIONES_PRIMERA_COBRO.map((o) => {
        const activa = (valor ?? null) === o.id
        return (
          <button key={o.id ?? 'siempre'} type="button" role="radio" aria-checked={activa} disabled={guardando} onClick={() => elegir(o.id)} style={{
            display: 'flex', alignItems: 'flex-start', gap: 10, width: '100%', minHeight: 44, padding: '12px 14px', textAlign: 'left',
            borderRadius: 14, cursor: 'pointer', font: 'inherit', opacity: guardando ? .6 : 1,
            background: activa ? 'var(--cf-gold-tint)' : 'var(--cf-card)',
            border: `1px solid ${activa ? 'var(--cf-gold)' : 'var(--cf-border-strong)'}`,
          }}>
            <span aria-hidden style={{
              width: 18, height: 18, flex: 'none', marginTop: 1, borderRadius: 999, boxSizing: 'border-box',
              border: activa ? '5px solid var(--cf-gold-dark)' : '2px solid var(--cf-border-strong)',
            }} />
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--cf-ink)' }}>{o.titulo}</span>
              <span style={{ fontSize: 13, lineHeight: 1.4, color: 'var(--cf-ink-2)' }}>{o.texto}</span>
            </span>
          </button>
        )
      })}
      {error && <span role="alert" style={{ fontSize: 13, color: 'var(--cf-red-dark)' }}>{error}</span>}
    </div>
  )
}

function QueRecibeElCliente({ valor, ocultarSaldo, onCambiar }) {
  /* La sesión guarda la opción y se refresca cada 15 min (5 el cobrador). Sin este
     `update`, el dueño la cambiaba y en su propio teléfono seguía viendo la anterior. */
  const { update: refrescarSesion } = useSession()
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const elegir = async (id) => {
    if (id === valor || guardando) return
    setGuardando(true)
    setError('')
    try {
      const res = await fetch('/api/configuracion/organizacion', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reciboCliente: id }),
      })
      if (!res.ok) { setError('No se pudo guardar. Inténtalo de nuevo.'); return }
      onCambiar(id)
      refrescarSesion?.().catch?.(() => {})
    } catch {
      setError('Sin conexión. Inténtalo de nuevo.')
    } finally { setGuardando(false) }
  }
  return (
    <div data-seccion="recibo-cliente" role="radiogroup" aria-label="Qué recibe el cliente al pagar" style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--cf-ink)' }}>Qué recibe el cliente al pagar</span>
      {OPCIONES_RECIBO_CLIENTE.map((o) => {
        const activa = valor === o.id
        return (
          <button key={o.id} type="button" role="radio" aria-checked={activa} disabled={guardando} onClick={() => elegir(o.id)} style={{
            display: 'flex', alignItems: 'flex-start', gap: 10, width: '100%', minHeight: 44, padding: '12px 14px', textAlign: 'left',
            borderRadius: 14, cursor: 'pointer', font: 'inherit', opacity: guardando ? .6 : 1,
            background: activa ? 'var(--cf-gold-tint)' : 'var(--cf-card)',
            border: `1px solid ${activa ? 'var(--cf-gold)' : 'var(--cf-border-strong)'}`,
          }}>
            <span aria-hidden style={{
              width: 18, height: 18, flex: 'none', marginTop: 1, borderRadius: 999, boxSizing: 'border-box',
              border: activa ? '5px solid var(--cf-gold-dark)' : '2px solid var(--cf-border-strong)',
            }} />
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--cf-ink)' }}>{o.titulo}</span>
              <span style={{ fontSize: 13, lineHeight: 1.4, color: 'var(--cf-ink-2)' }}>{o.texto}</span>
            </span>
          </button>
        )
      })}
      {valor === 'tarjeta' && ocultarSaldo && (
        <span style={{ fontSize: 13, lineHeight: 1.4, color: 'var(--cf-ink-2)' }}>
          Como tienes «Ocultar saldo pendiente», la tarjeta muestra sus pagos y la próxima cuota, sin el saldo.
        </span>
      )}
      {error && <span role="alert" style={{ fontSize: 13, color: 'var(--cf-red-dark)' }}>{error}</span>}
      <a href="/t/ejemplo" target="_blank" rel="noopener noreferrer" style={{
        alignSelf: 'flex-start', minHeight: 44, display: 'inline-flex', alignItems: 'center',
        fontSize: 14, fontWeight: 700, color: 'var(--cf-gold-dark)', textDecoration: 'underline',
      }}>Ver cómo se ve la tarjeta</a>
    </div>
  )
}

function TabOrganizacion({ bloques, tema, onTema }) {
  // ── UN MEGA-PANEL PARTIDO EN BLOQUES ──
  //
  // `TabOrganizacion` llevaba dentro TRECE tarjetas: los datos del negocio, los
  // dias sin cobro, cuatro interruptores de comportamiento, los intereses
  // moratorios, los mensajes de WhatsApp, los campos del recibo, los festivos, el
  // plan y la zona de peligro. Todo eso caia en «Tu negocio», asi que esa seccion
  // eran 3.912 pixeles y las demas quedaban vacias — el menu parecia navegar y en
  // realidad no habia a donde ir.
  //
  // Ahora cada tarjeta declara A QUE SECCION pertenece y el panel pinta solo las
  // suyas. `bloques` sin valor las pinta todas, que es el comportamiento de
  // antes: ningun sitio que lo use hoy se rompe.
  const quiere = (clave) => !bloques || bloques.includes(clave)

  const { updateSession } = useAuth()
  const [data,     setData]     = useState(null)
  const [loading,  setLoading]  = useState(true)
  const [nombre,   setNombre]   = useState('')
  const [telefono, setTelefono] = useState('')
  const [ciudad,   setCiudad]   = useState('')
  const [country,  setCountryState] = useState('co')
  const [diasSinCobro, setDiasSinCobro] = useState([])
  const [guardando, setGuardando] = useState(false)
  const [guardandoDSC, setGuardandoDSC] = useState(false)
  const [msg, setMsg] = useState(null)
  const [msgDSC, setMsgDSC] = useState(null)
  const [festivos, setFestivos] = useState([])
  const [festivosLoading, setFestivosLoading] = useState(false)
  const [tasaMoratorio, setTasaMoratorio] = useState(0)
  const [diasGraciaMoratorio, setDiasGraciaMoratorio] = useState(5)
  const [guardandoMora, setGuardandoMora] = useState(false)
  const [msgMora, setMsgMora] = useState(null)
  const [ocultarSaldoWA, setOcultarSaldoWA] = useState(false)
  const [guardandoSaldoWA, setGuardandoSaldoWA] = useState(false)
  const [camposRecibo, setCamposRecibo] = useState([])
  const [guardandoCampos, setGuardandoCampos] = useState(false)
  const [msgCampos, setMsgCampos] = useState(null)

  const guardarCamposRecibo = async (campos) => {
    setGuardandoCampos(true); setMsgCampos(null)
    try {
      const res = await fetch('/api/configuracion/organizacion', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ camposRecibo: campos }),
      })
      if (res.ok) {
        setData(prev => ({ ...prev, org: { ...prev.org, camposRecibo: campos } }))
        setMsgCampos({ tipo: 'success', texto: 'Campos del recibo actualizados' })
        if (updateSession) await updateSession()
      } else {
        setMsgCampos({ tipo: 'error', texto: 'Error al guardar' })
      }
    } catch { setMsgCampos({ tipo: 'error', texto: 'Error de conexion' }) }
    finally { setGuardandoCampos(false) }
    setTimeout(() => setMsgCampos(null), 3000)
  }

  const [descargandoBackup, setDescargandoBackup] = useState(false)
  const [confirmReinicio, setConfirmReinicio] = useState(false)
  const [reiniciando, setReiniciando] = useState(false)
  const [msgReinicio, setMsgReinicio] = useState(null)

  useEffect(() => {
    fetch('/api/configuracion/organizacion')
      .then((r) => r.json())
      .then((d) => {
        setData(d)
        setNombre(d.org?.nombre ?? '')
        setTelefono(d.org?.telefono ?? '')
        setCiudad(d.org?.ciudad ?? '')
        setCountryState(d.org?.country ?? 'co')
        setTasaMoratorio(d.org?.tasaMoratorio ?? 0)
        setDiasGraciaMoratorio(d.org?.diasGraciaMoratorio ?? 5)
        setOcultarSaldoWA(d.org?.ocultarSaldoWA ?? false)
        setCamposRecibo(Array.isArray(d.org?.camposRecibo) ? d.org.camposRecibo : [])
        try { setDiasSinCobro(JSON.parse(d.org?.diasSinCobro || '[]')) } catch { setDiasSinCobro([]) }
      })
      .finally(() => setLoading(false))

    fetch('/api/festivos')
      .then((r) => r.ok ? r.json() : null)
      .then((d) => { if (d) setFestivos(d.festivos ?? []) })
      .catch(() => {})
  }, [])

  const agregarFestivo = async (fecha, nombre) => {
    setFestivosLoading(true)
    try {
      const res = await fetch('/api/festivos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fecha, nombre }),
      })
      const data = await res.json()
      if (!res.ok) {
        setMsg({ tipo: 'error', texto: data.error || 'Error al agregar festivo' })
        return
      }
      setFestivos(prev => [...prev, data.festivo].sort((a, b) => new Date(a.fecha) - new Date(b.fecha)))
    } catch {
      setMsg({ tipo: 'error', texto: 'Error de conexión' })
    } finally {
      setFestivosLoading(false)
    }
  }

  const eliminarFestivo = async (id) => {
    setFestivosLoading(true)
    try {
      const res = await fetch(`/api/festivos/${id}`, { method: 'DELETE' })
      if (!res.ok) {
        const data = await res.json()
        setMsg({ tipo: 'error', texto: data.error || 'Error al eliminar festivo' })
        return
      }
      setFestivos(prev => prev.filter(f => f.id !== id))
    } catch {
      setMsg({ tipo: 'error', texto: 'Error de conexión' })
    } finally {
      setFestivosLoading(false)
    }
  }

  const guardar = async () => {
    setGuardando(true); setMsg(null)
    try {
      const res  = await fetch('/api/configuracion/organizacion', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre, telefono, ciudad }),
      })
      const d = await res.json()
      setMsg(res.ok
        ? { tipo: 'success', texto: 'Organización actualizada correctamente' }
        : { tipo: 'error',   texto: d.error ?? 'Error al guardar' })
    } catch {
      setMsg({ tipo: 'error', texto: 'Error de conexión' })
    } finally { setGuardando(false) }
  }

  const guardarDSC = async () => {
    setGuardandoDSC(true); setMsgDSC(null)
    try {
      const res = await fetch('/api/configuracion/organizacion', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ diasSinCobro }),
      })
      const d = await res.json()
      setMsgDSC(res.ok
        ? { tipo: 'success', texto: 'Días sin cobro guardados' }
        : { tipo: 'error',   texto: d.error ?? 'Error al guardar' })
    } catch {
      setMsgDSC({ tipo: 'error', texto: 'Error de conexión' })
    } finally { setGuardandoDSC(false) }
  }

  if (loading) return (
    <div className="space-y-3">
      <Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" />
    </div>
  )

  const { org, suscripcion, diasRestantes, clientes } = data ?? {}
  const vencida   = diasRestantes !== null && diasRestantes !== undefined && diasRestantes <= 0
  const porVencer = diasRestantes !== null && diasRestantes !== undefined && diasRestantes > 0 && diasRestantes <= 7

  return (
    <div className="space-y-5">
      {/* ── «Datos del negocio» → TuNegocio (T09-01) ──
          Sustituye al formulario anterior, que era el que se veia: `TuNegocio`
          estaba importado arriba y no se renderizaba en ningun sitio.

          Se conservan los dos datos que el componente NO tenia y el formulario
          viejo si —`ciudad` y el enlace para cambiar de pais—, porque la lamina
          enseña la seccion pero no autoriza a perder un campo.

          Los otros tres bloques de `negocio` (dias sin cobro, el de abajo y
          MetodoPagoAdmin) NO se tocan: siguen igual detras de este. */}
      {quiere('negocio') && (
        <TuNegocio
          sinTitulo
          inicial={{
            nombre, telefono, ciudad,
            paisNombre: COUNTRIES[country]?.name ?? 'Colombia',
            ejemploMonto: formatMoney(1500000, country),
          }}
          tema={tema}
          onTema={onTema}
          enlacePais={`https://wa.me/${WHATSAPP_SOPORTE}?text=${encodeURIComponent(`Hola, soy ${nombre || 'usuario'} y quiero cambiar el pais de mi cuenta. Actualmente esta en ${COUNTRIES[country]?.name ?? 'Colombia'}.`)}`}
          onGuardar={(org) => {
            // El componente ya guarda solo; esto solo refresca lo que la
            // pantalla tiene en la mano, para que el resto de bloques no se
            // queden con el nombre anterior.
            if (org?.nombre !== undefined) setNombre(org.nombre ?? '')
            if (org?.telefono !== undefined) setTelefono(org.telefono ?? '')
            if (org?.ciudad !== undefined) setCiudad(org.ciudad ?? '')
          }}
        />
      )}

      {quiere('negocio') && (
      <Card>
        <p className="text-[15px] font-semibold text-[var(--cf-ink-3)] mb-3">Días sin cobro</p>
        <p className="text-[11px] text-[var(--cf-ink-3)] leading-snug mb-3">
          Los días que marques no generarán mora para ningún cliente. Puedes configurar días diferentes por ruta o por cliente.
        </p>
        <DiasSinCobroSelector value={diasSinCobro} onChange={setDiasSinCobro} />
        {diasSinCobro.length > 0 && (
          <p className="text-[10px] text-[var(--cf-gold-dark)] mt-2">
            {diasSinCobro.length === 1 ? '1 día' : `${diasSinCobro.length} días`} sin cobro configurados para toda la organización
          </p>
        )}
        {msgDSC && <Alerta tipo={msgDSC.tipo}>{msgDSC.texto}</Alerta>}
        <Button onClick={guardarDSC} loading={guardandoDSC} size="sm" className="mt-3">Guardar días sin cobro</Button>
      </Card>
      )}

      {/* Toggle capital = efectivo en mano */}
      {quiere('prestas') && (
      <Card>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-[var(--cf-ink)]">Capital en ruta = efectivo en mano</p>
            <p className="text-[11px] text-[var(--cf-ink-3)] leading-snug mt-1">
              Activa si entregas el capital de la ruta como plata física al cobrador. El sistema usará ese valor para calcular el dinero en mano y el cuadre de caja.
            </p>
          </div>
          <Toggle
            checked={!!org?.capitalEsEfectivo}
            onChange={async (nuevoValor) => {
              try {
                const res = await fetch('/api/configuracion/organizacion', {
                  method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ capitalEsEfectivo: nuevoValor }),
                })
                if (res.ok) setData(prev => ({ ...prev, org: { ...prev.org, capitalEsEfectivo: nuevoValor } }))
              } catch {}
            }}
          />
        </div>
      </Card>
      )}

      {/* Toggle vista bruta de renovaciones en la caja */}
      {quiere('prestas') && (
      <Card>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-[var(--cf-ink)]">Contar renovaciones en el cobrado</p>
            <p className="text-[11px] text-[var(--cf-ink-3)] leading-snug mt-1">
              Al renovar, el saldo que el cliente ya debía se absorbe en el préstamo nuevo. Activa esto si quieres verlo sumado en <strong>Cobrado</strong> y en <strong>Prestado</strong> a la vez, como si el cliente hubiera pagado la cartulina vieja. El efectivo del día es el mismo en ambos casos; solo cambia si ese movimiento se ve o no.
            </p>
          </div>
          <Toggle
            checked={!!org?.renovacionesEnCobrado}
            onChange={async (nuevoValor) => {
              try {
                const res = await fetch('/api/configuracion/organizacion', {
                  method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ renovacionesEnCobrado: nuevoValor }),
                })
                if (res.ok) setData(prev => ({ ...prev, org: { ...prev.org, renovacionesEnCobrado: nuevoValor } }))
              } catch {}
            }}
          />
        </div>
      </Card>
      )}

      {/* ══ EL SEGURO: APARTE O DESCONTADO (30 nov 2026) ══
          Inversiones fénix: «la plata del seguro siempre me toca tenerla en
          cuenta, como quien dice mental en la noche». PRESTA MIL lo cobra
          aparte y lo separa; él lo descuenta de lo que entrega. Cada negocio
          dice cómo, y solo cuenta para los préstamos que se hagan desde que lo
          cambia (lib/dinero/seguro.js). */}
      {quiere('prestas') && (
      <Card>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-[var(--cf-ink)]">El seguro se descuenta de lo que entregas</p>
            <p className="text-[11px] text-[var(--cf-ink-3)] leading-snug mt-1">
              Actívalo si del préstamo le entregas al cliente el monto menos el seguro: de 200.000 con 10.000 de seguro, le das 190.000. La caja resta solo lo que entregaste y el seguro se queda en ella. Apagado, el seguro va aparte: no entra a la caja. El cliente debe el monto completo en los dos casos. Vale para los préstamos que hagas desde ahora.
            </p>
          </div>
          <Toggle
            checked={!!org?.seguroSeDescuenta}
            onChange={async (nuevoValor) => {
              try {
                const res = await fetch('/api/configuracion/organizacion', {
                  method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ seguroSeDescuenta: nuevoValor }),
                })
                if (res.ok) setData(prev => ({ ...prev, org: { ...prev.org, seguroSeDescuenta: nuevoValor } }))
              } catch {}
            }}
          />
        </div>
      </Card>
      )}

      {/* Toggle modo abreviado de montos */}
      {quiere('negocio') && (
      <Card>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-[var(--cf-ink)]">Modo abreviado de montos</p>
            <p className="text-[11px] text-[var(--cf-ink-3)] leading-snug mt-1">
              Escribe montos sin los últimos tres ceros. Por ejemplo, 100 se convierte en 100.000 y 1.500 en 1.500.000.
            </p>
          </div>
          <Toggle
            checked={!!org?.modoAbreviado}
            onChange={async (nuevoValor) => {
              try {
                const res = await fetch('/api/configuracion/organizacion', {
                  method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ modoAbreviado: nuevoValor }),
                })
                if (res.ok) {
                  setData(prev => ({ ...prev, org: { ...prev.org, modoAbreviado: nuevoValor } }))
                  if (updateSession) await updateSession()
                }
              } catch {}
            }}
          />
        </div>
      </Card>
      )}

      {/* Toggle aprobación de préstamos */}
      {quiere('prestas') && (
      <Card>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-[var(--cf-ink)]">Aprobar préstamos del cobrador</p>
            <p className="text-[11px] text-[var(--cf-ink-3)] leading-snug mt-1">
              Cuando un cobrador crea un préstamo, queda pendiente hasta que lo apruebes. Sin esta opción, los préstamos se activan de inmediato.
            </p>
          </div>
          <Toggle
            checked={!!org?.requiereAprobacionPrestamos}
            onChange={async (nuevoValor) => {
              try {
                const res = await fetch('/api/configuracion/organizacion', {
                  method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ requiereAprobacionPrestamos: nuevoValor }),
                })
                if (res.ok) setData(prev => ({ ...prev, org: { ...prev.org, requiereAprobacionPrestamos: nuevoValor } }))
              } catch {}
            }}
          />
        </div>
      </Card>
      )}

      {/* Toggle permiso para prestarle a quien ya debe (28 oct 2026, PRESTA MIL).
          Existía por cobrador desde cf-v1214, abierto por defecto, y nadie lo
          apagó: los cobradores le hacían otra cartulina a quien ya debía en vez
          de renovar. Aquí se cierra para todos de una vez. */}
      {quiere('prestas') && (
      <Card>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-[var(--cf-ink)]">Pedir permiso para prestarle a quien ya debe</p>
            <p className="text-[11px] text-[var(--cf-ink-3)] leading-snug mt-1">
              Si el cliente ya tiene un préstamo activo, el cobrador no puede hacerle otro sin tu permiso: te llega la solicitud y la apruebas con un toque. Renovar sí puede, sin pedir nada.
            </p>
          </div>
          <Toggle
            checked={!!org?.permisoParaPrestarConDeuda}
            onChange={async (nuevoValor) => {
              try {
                const res = await fetch('/api/configuracion/organizacion', {
                  method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ permisoParaPrestarConDeuda: nuevoValor }),
                })
                if (res.ok) setData(prev => ({ ...prev, org: { ...prev.org, permisoParaPrestarConDeuda: nuevoValor } }))
              } catch {}
            }}
          />
        </div>
      </Card>
      )}

      {/* Toggle portal de clientes — datos completos */}
      {quiere('portal') && (
      <Card>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-[var(--cf-ink)]">Portal: mostrar datos completos</p>
            <p className="text-[11px] text-[var(--cf-ink-3)] leading-snug mt-1">
              Cuando el cliente ingresa al portal, ve monto prestado, total a pagar, tasa de interés y demás detalles financieros. Si desactivas esto, solo verá saldo, cuota y fecha de pago.
            </p>
          </div>
          <Toggle
            checked={!!org?.portalDatosCompletos}
            onChange={async (nuevoValor) => {
              try {
                const res = await fetch('/api/configuracion/organizacion', {
                  method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ portalDatosCompletos: nuevoValor }),
                })
                if (res.ok) setData(prev => ({ ...prev, org: { ...prev.org, portalDatosCompletos: nuevoValor } }))
              } catch {}
            }}
          />
        </div>
      </Card>
      )}

      {/* Intereses moratorios */}
      {quiere('prestas') && (
      <Card>
        <div className="flex items-center gap-2 mb-1">
          <svg className="w-4 h-4 text-[var(--cf-gold-dark)] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <h3 className="font-medium text-white text-sm">Intereses moratorios</h3>
        </div>
        <p className="text-xs text-[var(--cf-ink-3)] mb-4">
          Cuando un cliente lleva varios días sin pagar, el sistema calcula un interés adicional. Tú decides si aplicarlo o no desde cada préstamo.
        </p>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--cf-ink-3)]">Tasa moratoria mensual (%)</label>
            <input
              type="text"
              inputMode="decimal"
              value={tasaMoratorio}
              onChange={(e) => setTasaMoratorio(soloDecimal(e.target.value))}
              placeholder="0 = desactivado"
              className={inputClass}
            />
            <p className="text-[10px] text-[var(--cf-ink-3)] leading-snug px-0.5">
              Porcentaje mensual sobre el monto en mora. Ej: 3 = 3% mensual. Dejalo en 0 para desactivar.
            </p>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--cf-ink-3)]">Días de gracia</label>
            <input
              type="number"
              min="0"
              max="90"
              step="1"
              value={diasGraciaMoratorio}
              onChange={(e) => setDiasGraciaMoratorio(e.target.value)}
              className={inputClass}
            />
            {/* ⚠ ANTES DECÍA lo mismo pero era MENTIRA: el cálculo subía este
                número según la frecuencia —15 días en mensual— sin avisar.
                Rincón puso CERO, se le aplicaban QUINCE, y el moratorio no le
                salía nunca: «aunque tiene intereses moratorio, no se puede
                aplicar». El suelo oculto ya no existe; ahora vale lo que se
                escriba aquí. */}
            <p className="text-[10px] text-[var(--cf-ink-3)] leading-snug px-0.5">
              Días que deben pasar en mora antes de calcular el interés. Vale igual para todas
              las frecuencias: con 0, el moratorio aparece desde el primer día de atraso.
            </p>
          </div>
          {/* El atajo va AQUÍ, donde se configura, y no en la barra de abajo:
              se entra a esto desde «acabo de poner la tasa, ¿a quién le toca?».
              La barra de navegación no se toca. */}
          {/* ⚠ `<Link>` y no `router.push`: este bloque vive en
              `TabOrganizacion`, que no tiene `router`. Lo escribí con
              `router.push` y habría reventado al pulsarlo — «router is not
              defined»—. No lo cazó el build ni el lint; lo cazó encender
              `no-undef`, que hasta hoy estaba apagado. */}
          <Link
            href="/prestamos/moratorio"
            className="w-full flex items-center gap-3 text-left"
            style={{
              padding: '12px 14px', borderRadius: 'var(--cf-r-control)',
              background: 'var(--cf-fill)', border: '1px solid var(--cf-border)',
              textDecoration: 'none',
            }}
          >
            <span className="flex-1 min-w-0">
              <span className="block text-[13px] font-bold" style={{ color: 'var(--cf-ink)' }}>
                Ver a quién le tocaría
              </span>
              <span className="block text-[11px]" style={{ color: 'var(--cf-ink-3)' }}>
                La lista completa, y aplicarlo de una vez
              </span>
            </span>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--cf-ink-3)"
              strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </Link>

          {msgMora && <Alerta tipo={msgMora.tipo}>{msgMora.texto}</Alerta>}
          <Button
            onClick={async () => {
              setGuardandoMora(true); setMsgMora(null)
              try {
                const res = await fetch('/api/configuracion/organizacion', {
                  method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ tasaMoratorio: Number(tasaMoratorio), diasGraciaMoratorio: Number(diasGraciaMoratorio) }),
                })
                const d = await res.json()
                setMsgMora(res.ok
                  ? { tipo: 'success', texto: 'Configuración de moratorios guardada' }
                  : { tipo: 'error', texto: d.error ?? 'Error al guardar' })
                if (res.ok) {
                  setData(prev => ({ ...prev, org: { ...prev.org, tasaMoratorio: Number(tasaMoratorio), diasGraciaMoratorio: Number(diasGraciaMoratorio) } }))
                }
              } catch {
                setMsgMora({ tipo: 'error', texto: 'Error de conexión' })
              } finally { setGuardandoMora(false) }
            }}
            loading={guardandoMora}
            size="sm"
          >
            Guardar moratorios
          </Button>
        </div>
      </Card>
      )}

      {/* Mensajes de WhatsApp */}
      {/* ── LA ADVERTENCIA QUE EVITA EL SILENCIO (T38-02) ──
          Va PRIMERA en la sección, antes que cualquier ajuste. Se activan los
          avisos por WhatsApp y a quien no tiene número guardado no le llega
          nada: sin error, sin rebote, sin rastro. Es el fallo que parece que
          funciona, y por eso hay que verlo antes de encender nada.

          El enlace lleva a la lista ya filtrada (`sinTelefono=1` en
          /api/clientes) — una cifra sin el «quiénes son» deja al dueño
          buscándolos uno por uno. */}
      {quiere('whatsapp') && clientes?.sinTelefono > 0 && (
      <Card>
        <div className="flex items-start gap-3">
          <svg className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--cf-gold)' }} fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
          </svg>
          <div className="min-w-0">
            <p className="text-sm font-semibold" style={{ color: 'var(--cf-ink)' }}>
              Antes de mandar avisos solos
            </p>
            <p className="text-xs mt-1 leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
              <span className="cf-fig font-bold" style={{ color: 'var(--cf-ink-2)' }}>
                {clientes.sinTelefono}
              </span>{' '}
              de tus <span className="cf-fig">{clientes.total}</span>{' '}
              {clientes.sinTelefono === 1
                ? 'clientes no tiene número guardado. A él no le va a llegar nada.'
                : 'clientes no tienen número guardado. A ellos no les va a llegar nada.'}
            </p>
            {/* `Link`, no `router.push`: en ESTE componente no hay `router`
                —se declara en el armazón de abajo, no aquí— y usarlo habría
                reventado la sección entera al pintarla. */}
            <Link
              href="/clientes?sinTelefono=1"
              className="inline-block text-xs font-semibold mt-2 rounded-[8px] px-2.5 py-1 transition-all"
              style={{
                color: 'var(--cf-gold)',
                background: 'color-mix(in srgb, var(--cf-gold) 12%, transparent)',
                border: '1px solid color-mix(in srgb, var(--cf-gold) 25%, transparent)',
              }}
            >
              Ver quiénes son
            </Link>
          </div>
        </div>
      </Card>
      )}

      {quiere('whatsapp') && (
      <Card>
        <div className="flex items-center gap-2 mb-1">
          <svg className="w-4 h-4 text-[#25d366] shrink-0" fill="currentColor" viewBox="0 0 24 24">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893A11.821 11.821 0 0020.885 3.488"/>
          </svg>
          <h3 className="font-medium text-white text-sm">Mensajes de WhatsApp</h3>
        </div>
        <p className="text-xs text-[var(--cf-ink-3)] mb-4">
          Configura qué información se incluye en los mensajes que se envían a los clientes por WhatsApp.
        </p>
        <Toggle
          checked={ocultarSaldoWA}
          disabled={guardandoSaldoWA}
          label="Ocultar saldo pendiente"
          description="No mostrar el saldo pendiente, total a pagar ni porcentaje de progreso en los mensajes de WhatsApp (comprobantes, mora, recordatorios). Útil si no quieres que el cliente vea el monto total con intereses."
          onChange={async (nuevo) => {
            setOcultarSaldoWA(nuevo)
            setGuardandoSaldoWA(true)
            try {
              await fetch('/api/configuracion/organizacion', {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ocultarSaldoWA: nuevo }),
              })
              setData(prev => ({ ...prev, org: { ...prev.org, ocultarSaldoWA: nuevo } }))
            } catch {}
            setGuardandoSaldoWA(false)
          }}
        />
        <QueRecibeElCliente
          valor={org?.reciboCliente ?? 'comprobante'}
          ocultarSaldo={ocultarSaldoWA}
          onCambiar={(reciboCliente) => setData(prev => ({ ...prev, org: { ...prev.org, reciboCliente } }))}
        />
        <PrimeraDeCobro
          valor={org?.waPrimeraCobro ?? null}
          onCambiar={(waPrimeraCobro) => setData(prev => ({ ...prev, org: { ...prev.org, waPrimeraCobro } }))}
        />
      </Card>
      )}

      {/* Campos personalizados en recibos — plantilla por defecto */}
      {quiere('whatsapp') && (
      <Card>
        <div className="flex items-center gap-2 mb-1">
          <svg className="w-4 h-4 text-[var(--cf-gold)] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <h3 className="font-medium text-white text-sm">Campos del recibo (plantilla)</h3>
        </div>
        {/* ⚠ DECIR QUE VALE PARA LAS DOS. El dueño lo leyó como «esto es del
            impreso» y pidió una opción aparte para la imagen: es la misma, y no
            saberlo hace buscar un ajuste que no existe. */}
        <p className="text-xs text-[var(--cf-ink-3)] mb-4">
          Vale para el recibo en imagen y para el impreso. También puedes tocarlo al ver un recibo, o cambiarlo para un cliente concreto desde la página del préstamo.
        </p>

        <ChecklistCamposRecibo
          campos={camposRecibo}
          onChange={(next) => {
            setCamposRecibo(next)
            guardarCamposRecibo(next)
          }}
        />

        {msgCampos && <div className="mt-3"><Alerta tipo={msgCampos.tipo}>{msgCampos.texto}</Alerta></div>}
      </Card>
      )}

      {/* Festivos */}
      {quiere('prestas') && (
      <Card>
        <div className="flex items-center gap-2 mb-1">
          <svg className="w-4 h-4 text-[var(--cf-gold)] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <h3 className="font-medium text-white text-sm">Festivos y días sin cobro específicos</h3>
        </div>
        <p className="text-xs text-[var(--cf-ink-3)] mb-4">
          Fechas concretas en las que no se realiza cobro. No generan mora ese día.
        </p>
        <FestivosManager
          festivos={festivos}
          onAdd={agregarFestivo}
          onDelete={eliminarFestivo}
          loading={festivosLoading}
        />
      </Card>
      )}

      {/* LA TERCERA TARJETA DE PLAN, FUERA.
          Repetia el nombre del plan, el precio y el vencimiento —que ya estan en
          la de arriba— y su boton «Cambiar plan» va al mismo sitio que «Ver
          planes». Tres tarjetas seguidas contando lo mismo con tres tipografias
          distintas es lo que hacia que la seccion pareciera un desorden. */}
      {/* Los medios de transferencia van con «Tu negocio»: son las cuentas a las
          que TE pagan, no un ajuste de cobro ni de seguridad. Sin envolverlo se
          colaba en las tres secciones a la vez. */}
      {quiere('negocio') && <MetodoPagoAdmin />}

      {/* Zona de peligro */}
      {quiere('peligro') && (
      <Card style={{ border: '1px solid color-mix(in srgb, var(--cf-red-dark) 30%, var(--cf-border))' }}>
        <div className="flex items-center gap-2 mb-1">
          <svg className="w-4 h-4 shrink-0" style={{ color: 'var(--cf-red-dark)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
          </svg>
          <h3 className="font-medium text-sm" style={{ color: 'var(--cf-red-dark)' }}>Zona de peligro</h3>
        </div>
        <p className="text-xs mb-4" style={{ color: 'var(--cf-ink-3)' }}>
          Descarga un respaldo completo de tu cuenta o reinicia todos los datos para empezar de cero.
        </p>

        <div className="space-y-3">
          <div
            className="flex items-center justify-between gap-3 p-3 rounded-[12px]"
            style={{ background: 'color-mix(in srgb, var(--cf-gold) 6%, transparent)', border: '1px solid color-mix(in srgb, var(--cf-gold) 15%, transparent)' }}
          >
            <div className="min-w-0">
              <p className="text-[13px] font-medium" style={{ color: 'var(--cf-ink)' }}>Descargar respaldo</p>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>
                Descarga toda la información de tu cuenta en un archivo JSON.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              loading={descargandoBackup}
              onClick={async () => {
                setDescargandoBackup(true)
                try {
                  const res = await fetch('/api/cuenta/backup')
                  if (!res.ok) throw new Error('Error al generar respaldo')
                  const blob = await res.blob()
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement('a')
                  a.href = url
                  a.download = res.headers.get('Content-Disposition')?.split('filename="')?.[1]?.replace('"', '') || 'backup.json'
                  document.body.appendChild(a)
                  a.click()
                  a.remove()
                  URL.revokeObjectURL(url)
                } catch {
                  alert('No se pudo generar el respaldo. Intenta de nuevo.')
                } finally {
                  setDescargandoBackup(false)
                }
              }}
            >
              Descargar
            </Button>
          </div>

          <div
            className="flex items-center justify-between gap-3 p-3 rounded-[12px]"
            style={{ background: 'color-mix(in srgb, var(--cf-red-dark) 6%, transparent)', border: '1px solid color-mix(in srgb, var(--cf-red-dark) 15%, transparent)' }}
          >
            <div className="min-w-0">
              <p className="text-[13px] font-medium" style={{ color: 'var(--cf-red-dark)' }}>Reiniciar mi cuenta</p>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>
                Elimina todos los clientes, préstamos, pagos, rutas, socios y cobradores. Tu cuenta y suscripción se mantienen.
              </p>
            </div>
            <Button
              variant="danger"
              size="sm"
              onClick={() => setConfirmReinicio(true)}
            >
              Reiniciar
            </Button>
          </div>

          {msgReinicio && <Alerta tipo={msgReinicio.tipo}>{msgReinicio.texto}</Alerta>}
        </div>
      </Card>
      )}

      <ConfirmModal
        open={confirmReinicio}
        onClose={() => setConfirmReinicio(false)}
        title="Reiniciar toda la cuenta"
        message="Se eliminarán TODOS los datos: clientes, préstamos, pagos, rutas, socios, cobradores, capital y configuraciones de cobro. Solo se conserva tu cuenta de usuario y la suscripción. Esta acción NO se puede deshacer. Te recomendamos descargar un respaldo antes de continuar."
        confirmLabel="Reiniciar todo"
        color="danger"
        loading={reiniciando}
        onConfirm={async () => {
          setReiniciando(true)
          setMsgReinicio(null)
          try {
            const res = await fetch('/api/cuenta/reiniciar', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ confirmacion: 'REINICIAR' }),
            })
            const d = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(d.error || 'Error al reiniciar')
            setConfirmReinicio(false)
            setMsgReinicio({ tipo: 'success', texto: 'Cuenta reiniciada. La pagina se recargara en unos segundos.' })
            setTimeout(() => window.location.href = '/dashboard', 3000)
          } catch (e) {
            setMsgReinicio({ tipo: 'error', texto: e.message })
            setConfirmReinicio(false)
          } finally {
            setReiniciando(false)
          }
        }}
      />
    </div>
  )
}

// ══════════════════════════════════════════════════════════════
// TAB 3 — SUSCRIPCIÓN
// ══════════════════════════════════════════════════════════════
function TabSuscripcion() {
  const [data,    setData]    = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/configuracion/organizacion')
      .then((r) => r.json())
      .then(setData)
      .finally(() => setLoading(false))
  }, [])

  if (loading) return (
    <div className="space-y-3">
      <Skeleton className="h-32 w-full" /><Skeleton className="h-20 w-full" />
    </div>
  )

  const { org, suscripcion, diasRestantes, historial } = data ?? {}

  const barColor = diasRestantes === null || diasRestantes === undefined ? 'var(--cf-ink-3)'
    : diasRestantes > 15 ? 'var(--cf-green-dark)'
    : diasRestantes > 7  ? 'var(--cf-gold-dark)'
    : 'var(--cf-red-dark)'

  const barPct = (diasRestantes == null) ? 0 : Math.max(0, Math.min(100, (diasRestantes / 30) * 100))

  return (
    <div className="space-y-5">
      <Card
        style={{
          background: `linear-gradient(135deg, color-mix(in srgb, var(--cf-gold) 4%, transparent) 0%, var(--cf-card) 40%, var(--cf-card) 70%, color-mix(in srgb, var(--cf-gold) 2%, transparent) 100%)`,
          boxShadow: `0 0 30px color-mix(in srgb, var(--cf-gold) 3%, transparent), 0 1px 2px rgba(0,0,0,0.3)`,
        }}
      >
        {/* EL NOMBRE DEL PLAN, EL PRECIO Y EL BOTON YA ESTAN ARRIBA, en la
            tarjeta del rediseño. Aqui se repetian con otra tipografia y otro
            boton que va al mismo sitio: dos tarjetas contando lo mismo, y la de
            arriba salia con rayas porque nunca recibio la fecha. Esta se queda
            con LO QUE NO ESTA ARRIBA: las fechas exactas y cuanto falta. */}
        <p className="text-[15px] font-semibold text-[var(--cf-ink-3)] mb-4">
          Detalle de la suscripción
        </p>

        {suscripcion ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-[var(--cf-ink-3)]">Inicio</p>
                <p className="text-[var(--cf-ink-3)] mt-0.5">{new Date(suscripcion.fechaInicio).toLocaleDateString('es-CO')}</p>
              </div>
              <div>
                <p className="text-[var(--cf-ink-3)]">Vencimiento</p>
                <p className="text-[var(--cf-ink-3)] mt-0.5">{new Date(suscripcion.fechaVencimiento).toLocaleDateString('es-CO')}</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--cf-ink-3)]">Tiempo restante</span>
                <span className="font-medium" style={{ color: barColor }}>
                  {diasRestantes != null
                    ? diasRestantes > 0
                      ? `${diasRestantes} días`
                      : `Vencida hace ${Math.abs(diasRestantes)} días`
                    : '—'}
                </span>
              </div>
              <div className="h-2 bg-[var(--cf-border)] rounded-full overflow-hidden">
                <div className="h-full rounded-full transition-all" style={{ width: `${barPct}%`, background: barColor }} />
              </div>
            </div>

            {diasRestantes != null && diasRestantes <= 0 && (
              <Alerta tipo="error">
                Tu suscripción venció.{' '}
                <Link href="/configuracion/plan" className="underline font-medium">Renueva ahora</Link> para seguir usando la plataforma.
              </Alerta>
            )}
            {diasRestantes != null && diasRestantes > 0 && diasRestantes <= 7 && (
              <Alerta tipo="warning">
                Solo quedan {diasRestantes} días.{' '}
                <Link href="/configuracion/plan" className="underline font-medium">Renueva tu plan</Link> para no perder el acceso.
              </Alerta>
            )}
          </div>
        ) : (
          <p className="text-sm text-[var(--cf-ink-3)]">No hay información de suscripción disponible.</p>
        )}
      </Card>

      {historial?.length > 0 && (
        <Card>
          <p className="text-[15px] font-semibold text-[var(--cf-ink-3)] mb-4">Historial de suscripciones</p>
          <div className="space-y-0">
            <div className="hidden sm:grid grid-cols-4 gap-2 text-[10px] text-[var(--cf-ink-3)] font-medium uppercase pb-2 border-b border-[var(--cf-border)]">
              <span>Período</span>
              <span className="text-center">Plan</span>
              <span className="text-center">Estado</span>
              <span className="text-right">Monto</span>
            </div>
            {historial.map((h) => (
              <div key={h.id} className="grid grid-cols-2 sm:grid-cols-4 gap-2 py-2.5 border-b border-[var(--cf-border)] last:border-0 items-center">
                <p className="text-xs text-[var(--cf-ink-3)]">
                  {new Date(h.fechaInicio).toLocaleDateString('es-CO', { month: 'short', year: '2-digit' })}
                  {' → '}
                  {new Date(h.fechaVencimiento).toLocaleDateString('es-CO', { month: 'short', year: '2-digit' })}
                </p>
                <div className="text-center"><Badge variant={planBadge[h.plan]}>{PLAN_NAMES[h.plan] ?? h.plan}</Badge></div>
                <div className="text-center">
                  <Badge variant={h.estado === 'activa' ? 'green' : h.estado === 'vencida' ? 'red' : 'gray'}>
                    {h.estado}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--cf-ink-3)] text-right">
                  {h.montoCOP > 0 ? <span className="font-mono-display">{formatMoney(h.montoCOP)}</span> : 'Gratis'}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}

// ══════════════════════════════════════════════════════════════
// TAB 4 — REFERIDOS
// ══════════════════════════════════════════════════════════════
function TabReferidos() {
  const [data,    setData]    = useState(null)
  const [loading, setLoading] = useState(true)
  const [copiado, setCopiado] = useState(false)

  useEffect(() => {
    fetch('/api/configuracion/referidos')
      .then((r) => r.json())
      .then((d) => setData(d.data ?? d))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) return (
    <div className="space-y-3">
      <Skeleton className="h-32 w-full" /><Skeleton className="h-20 w-full" />
    </div>
  )

  const codigo = data?.codigoReferido
  const referidos = data?.referidos ?? []
  const link = codigo ? `https://app.control-finanzas.com/registro?ref=${codigo}` : ''

  const copiarLink = () => {
    if (!link) return
    navigator.clipboard.writeText(link).then(() => {
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    })
  }

  const compartirWhatsApp = () => {
    if (!link) return
    const msg = encodeURIComponent(`Prueba Control Finanzas, la mejor app para gestionar préstamos y cobros. Regístrate gratis: ${link}`)
    window.open(`https://wa.me/?text=${msg}`, '_blank')
  }

  return (
    <div className="space-y-5">
      <Card>
        <p className="text-[15px] font-semibold text-[var(--cf-ink-3)] mb-4">Tu link de referido</p>
        <div className="space-y-4">
          <div className="bg-[var(--cf-fill)] border border-[var(--cf-border)] rounded-[12px] px-4 py-3">
            <p className="text-xs text-[var(--cf-ink-3)] mb-1">Código</p>
            <p className="text-lg font-bold font-mono text-[var(--cf-gold)]">{codigo ?? 'Sin código'}</p>
          </div>

          {link && (
            <div className="bg-[var(--cf-fill)] border border-[var(--cf-border)] rounded-[12px] px-4 py-3">
              <p className="text-xs text-[var(--cf-ink-3)] mb-1">Link de registro</p>
              <p className="text-xs text-[var(--cf-ink-3)] break-all">{link}</p>
            </div>
          )}

          <div className="flex gap-2 flex-wrap">
            <Button onClick={copiarLink} size="sm" variant={copiado ? 'success' : 'primary'}>
              {copiado ? 'Copiado' : 'Copiar link'}
            </Button>
            <Button onClick={compartirWhatsApp} size="sm" variant="secondary">
              Compartir por WhatsApp
            </Button>
          </div>

          <div className="bg-[rgba(34,197,94,0.08)] border border-[rgba(34,197,94,0.15)] rounded-[12px] px-4 py-3">
            <p className="text-sm text-[var(--cf-green-dark)] font-medium">Por cada referido que pague su primer plan, ganas 1 mes gratis en tu suscripción.</p>
          </div>
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between mb-4">
          <p className="text-[15px] font-semibold text-[var(--cf-ink)]">Referidos</p>
          <Badge variant="green">{referidos.length}</Badge>
        </div>
        {referidos.length === 0 ? (
          <p className="text-sm text-[var(--cf-ink-3)]">Aún no tienes referidos. Comparte tu link para empezar a ganar meses gratis.</p>
        ) : (
          <div className="space-y-0">
            {referidos.map((r) => (
              <div key={r.id} className="flex items-center justify-between py-2.5 border-b border-[var(--cf-border)] last:border-0">
                <div>
                  <p className="text-sm font-medium text-white">{r.nombre}</p>
                  <p className="text-[10px] text-[var(--cf-ink-3)]">{new Date(r.createdAt).toLocaleDateString('es-CO')}</p>
                </div>
                <Badge variant={r.pagado ? 'green' : 'gray'}>{r.pagado ? '+30 días' : 'Pendiente'}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════
// PÁGINA PRINCIPAL
// ══════════════════════════════════════════════════════════════
function ConfiguracionContent() {
  const { session, esOwner } = useAuth()
  const { setTheme: setThemeGlobal } = useTheme()
  const searchParams = useSearchParams()
  const tabParam = searchParams.get('tab')
  const [tab, setTab] = useState(tabParam || 'perfil')

  useEffect(() => {
    if (tabParam) setTab(tabParam)
  }, [tabParam])

  const rol = session?.user?.rol ?? 'cobrador'
  // «Ayuda» solo donde están los videos del profe (`profeHabilitado`).
  const profe = useProfe()

  // ── Nombres como piensa el dueño, no como se llama el módulo ──
  //
  // «Ocho secciones nombradas como el dueño piensa —cómo prestas, avisos por
  // WhatsApp, tus datos— en vez de por módulo técnico» (nota del diseño en
  // «01 · Configuración»). Organización, Suscripción y Notificaciones son
  // nombres de tablas: ningún prestamista habla así de su negocio.
  //
  // «Plan y pagos» y no «Suscripción» es el cambio que más se nota: suscripción
  // es lo que la app le cobra a él; plan y pagos es lo que él viene a mirar.
  //
  // Las CLAVES no se tocan a propósito — el contenido de cada pestaña cuelga de
  // ellas y renombrarlas rompería la página sin ganar nada.
  //
  // El orden y la regla de ocultar viven en lib/adaptadores/configuracion.js,
  // con sus pruebas. Aquí se aplica sobre las pestañas que ya existen.
  //
  // ⚠ FALTAN DOS de las ocho del diseño, y necesitan panel propio, no un
  // renombre: «Cómo prestas» —los valores que prellenan el formulario de nuevo
  // préstamo— y «Seguridad y datos». Anotadas para la siguiente tanda.
  const tabs = [
    { key: 'organizacion',   label: 'Tu negocio',          visible: rol === 'owner' },
    { key: 'notificaciones', label: 'Avisos por WhatsApp', visible: true },
    { key: 'suscripcion',    label: 'Plan y pagos',        visible: rol === 'owner' },
    { key: 'perfil',         label: 'Tus datos',           visible: true },
    { key: 'apariencia',     label: 'Apariencia',          visible: true },
    // Referidos no está entre las ocho del diseño. Se queda porque existe y
    // funciona, pero va al final: no es algo que se venga a configurar.
    { key: 'referidos',      label: 'Referidos',           visible: rol === 'owner' },
  ].filter((t) => t.visible)

  // La cabecera y los paneles nuevos necesitan la organización y el uso del
  // plan. Los paneles viejos siguen trayéndose lo suyo por su cuenta: no se
  // tocan, y duplicar una petición es más barato que reescribirlos hoy.
  const [org, setOrg] = useState(null)
  const [uso, setUso] = useState(null)
  const [diasParaRenovar, setDiasParaRenovar] = useState(null)
  const [vencimiento, setVencimiento] = useState(null)
  const [tema, setTema] = useState('system')
  useEffect(() => {
    let vivo = true
    fetch('/api/configuracion/organizacion', { cache: 'no-store' }).then((r) => r.json())
      .then((d) => {
        if (!vivo) return
        setOrg(d?.org ?? null)
        // Ya venía en la misma respuesta y se estaba tirando. Es el valor de la
        // fila «Plan y pagos» del índice.
        setDiasParaRenovar(Number.isFinite(d?.diasRestantes) ? d.diasRestantes : null)
        // «renueva el 12 de agosto» dice mas que «en 13 días»: la fecha se
        // apunta en la cabeza, el contador hay que volver a mirarlo mañana.
        setVencimiento(d?.suscripcion?.fechaVencimiento
          ? new Date(d.suscripcion.fechaVencimiento).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })
          : null)
      }).catch(() => {})
    fetch('/api/plan/uso', { cache: 'no-store' }).then((r) => r.json())
      .then((d) => { if (vivo) setUso(d ?? null) }).catch(() => {})
    try { setTema(localStorage.getItem('theme') || 'system') } catch {}
    return () => { vivo = false }
  }, [])

  // La detección del ancho va en un EFECTO, no en el primer render: leer
  // matchMedia al pintar hace que el servidor diga una cosa y el cliente otra, y
  // React tira el árbol entero.
  const [anchaPantalla, setAnchaPantalla] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const leer = () => setAnchaPantalla(mq.matches)
    leer()
    mq.addEventListener('change', leer)
    return () => mq.removeEventListener('change', leer)
  }, [])

  const router = useRouter()

  // LA SECCION SE LEE DESPUES DE MONTAR, no en el primer render.
  //
  // El servidor no ve `?s=` y renderiza la seccion por defecto; el cliente si lo
  // ve. Que los dos primeros renders pinten lo mismo es lo correcto, y es el
  // mismo patron que el ancho de pantalla tres lineas mas abajo.
  //
  // ⚠ CORRECCION DE UNA MEDICION MIA: culpe a este parametro de un
  // «Hydration failed» que NO ES SUYO. Compare una carga sin el parametro contra
  // ocho con el, y lo que cambiaba no era el parametro sino el numero de carga:
  // la PRIMERA carga de cualquier ruta da cero avisos y la segunda en adelante da
  // uno — /dashboard incluido, que no toque. Es de toda la app y viene del tema
  // guardado en localStorage, que el servidor no puede saber. Queda anotado
  // aparte; esto no lo arregla y no pretende arreglarlo.
  const [montado, setMontado] = useState(false)
  useEffect(() => { setMontado(true) }, [])
  const seccionParam = montado ? searchParams.get('s') : null
  const cobradores = Math.max(0, (uso?.usuarios?.usado ?? 1) - 1)

  /* ── LA FLECHA TIENE QUE TERMINAR SALIENDO ────────────────────────────────
     Dentro de una sección vuelve al ÍNDICE; en el índice sale de configuración.
     Eso estaba bien pensado y mal implementado: volvía al índice con `push`, o
     sea AÑADIENDO una entrada al historial. Después, desde el índice, la flecha
     hace `back()` — y `back()` caía justo en la entrada anterior, que era la
     sección de la que se acababa de salir. Volvías a entrar, pulsabas, volvías
     a entrar: un ping-pong del que no se sale.

     Reproducido en el espejo antes de tocarlo: seis toques seguidos y las seis
     veces la ruta se quedaba en `/configuracion`.

     Salir de la sección es RETROCEDER, no avanzar. Con `back()` el historial se
     consume de verdad —sección → índice → de donde vino— y el último toque
     termina en el inicio, que es lo que uno espera al machacar la flecha. Si no
     hay nada detrás (se entró por enlace directo a `?s=`), se reemplaza la
     entrada en vez de apilar otra. */
  useCabecera({
    titulo: 'Configuración',
    onVolver: seccionParam
      ? () => { if (puedeRetroceder()) router.back(); else router.replace('/configuracion') }
      : undefined,
  })

  const paisCfg = COUNTRIES[org?.country] ?? null
  const valores = valoresIndice({
    org, uso, cobradores, diasParaRenovar,
    pais: paisCfg ? { nombre: paisCfg.name, moneda: paisCfg.currency } : null,
  })
  const filas = filasIndice({ rol, cobradores, ayuda: Boolean(profe?.activo) }, valores)

  // La nota del negocio: plan y consumo de clientes, los dos leídos del API.
  // Nunca escritos a mano — en el intento anterior puse «hasta 20 clientes»
  // cuando el plan Inicial son 100, y eso vende el producto cinco veces peor.
  const notaNegocio = [
    org?.plan ? `Plan ${PLAN_NAMES[org.plan] ?? org.plan}` : null,
    valores.clientesNota,
  ].filter(Boolean).join(' · ') || null

  const inicialesNegocio = (org?.nombre ?? '')
    .trim().split(/\s+/).filter(Boolean).slice(0, 2)
    .map((p) => p[0]).join('').toUpperCase() || '$'

  // Por `setTheme` del proveedor, no escribiendo en localStorage a mano: el
  // proveedor es quien pone el atributo en <html>, y escribiendo la clave por
  // fuera el tema cambia en disco pero la pantalla se queda igual hasta recargar.
  const cambiarTema = (t) => { setTema(t); setThemeGlobal(t) }

  // ── El armazón del rediseño, con los paneles viejos DENTRO ──
  //
  // Los paneles que todavía no se han rehecho (TabOrganizacion, TabSuscripcion,
  // TabNotificaciones, TabPerfil…) NO se tocan ni se sustituyen por huecos: se
  // meten en la sección que les corresponde. Montar el armazón nuevo dejando
  // cinco pantallas que hoy funcionan como cajas de «sin construir» sería un
  // retroceso, no un avance.
  //
  // Según se vaya rehaciendo cada panel, se cambia su línea aquí y ya está.
  // ── CADA BLOQUE A SU SECCION ──
  //
  // Antes «Tu negocio» se llevaba las trece tarjetas y tres secciones —Portal,
  // Seguridad y media Como prestas— eran una nota diciendo «sin rehacer
  // todavia». El menu prometia ocho sitios y solo uno tenia algo.
  const panel = (id) => {
    switch (id) {
      // Los datos que identifican el negocio, y nada mas.
      case 'negocio':
        return esOwner ? <TabOrganizacion bloques={['negocio']} tema={tema} onTema={cambiarTema} /> : null

      // Los valores por defecto del prestamo MAS lo que cambia como se cobra:
      // moratorios, festivos, si la renovacion cuenta como cobrado y si el
      // cobrador necesita aprobacion. Todo eso vivia en «Tu negocio».
      case 'comoPrestas':
        return (
          <>
            {/* ── EL `key` NO ES DECORATIVO ──
                `ComoPrestas` siembra su estado con `useState(inicial.…)`, que
                solo mira el valor la PRIMERA vez. El armazón lo monta antes de
                que llegue `org` —no tiene guarda de carga, al revés que
                `TabOrganizacion`—, así que se sembraba en vacío y los valores
                que llegaban después no entraban nunca.

                Se veía como que la configuración no se guardaba: el dueño
                elegía «Diario · 20% · Cuota fija», se guardaba de verdad en la
                base, y al recargar la pantalla decía «Sin preferencia». Los
                préstamos nuevos SÍ salían con esos valores; era la pantalla la
                que mentía, que es peor que no guardar —lleva a ponerlo otra vez.

                Cambiar la `key` cuando llegan los datos rehace el componente con
                la semilla correcta. */}
            <ComoPrestas
              key={org?.id ?? 'cargando'}
              inicial={{
                frecuenciaDefault: org?.frecuenciaDefault ?? '',
                tasaDefault: org?.tasaDefault ?? null,
                modoInteresDefault: org?.modoInteresDefault ?? '',
                diasSinCobro: org?.diasSinCobro ?? '[]',
                interesMesCompletoDefault: !!org?.interesMesCompletoDefault,
              }}
              pais={org?.country}
            />
            {esOwner && <TabOrganizacion bloques={['prestas']} />}
          </>
        )

      case 'plan':
        return (
          <>
            <PlanYPagos
              plan={org?.plan ? PLAN_NAMES[org.plan] ?? org.plan : null}
              precio={org?.plan ? formatMoney(PRECIOS[org.plan]) : null}
              // `renueva` existia en el componente y NUNCA se pasaba, asi que la
              // fecha —que es la mitad de lo que uno viene a mirar aqui— salia
              // vacia mientras la tarjeta vieja de abajo si la tenia.
              // El componente ya escribe «renueva el », asi que aqui va SOLO la
              // fecha. Con «en 13 días» salia «renueva el en 13 días».
              renueva={org?.plan && Number.isFinite(diasParaRenovar) && vencimiento
                ? vencimiento
                : undefined}
              clientes={uso?.clientes?.usado}
              limite={uso?.clientes?.limite}
              onVerPlanes={() => { window.location.href = '/configuracion/plan' }}
            />
            {esOwner && <TabSuscripcion />}
            {esOwner && <TabReferidos />}
          </>
        )

      // Ya no es un remite: el interruptor del portal estaba escondido dentro de
      // «Tu negocio».
      case 'portal':
        return esOwner
          ? <TabOrganizacion bloques={['portal']} />
          : <Remite nombre="Portal del cliente" nota="Lo que ve tu cliente cuando entra con su cédula." destino="/configuracion" accion="Solo el administrador" />

      case 'avisos':
        return <PreferenciasAvisos />

      case 'whatsapp':
        return esOwner ? <TabOrganizacion bloques={['whatsapp']} /> : null

      // Tampoco es un remite: la zona de peligro estaba al final de «Tu negocio»,
      // debajo de todo lo demas, que es el peor sitio para poner lo irreversible.
      case 'seguridad':
        return (
          <>
            <Card><TelefonosGuardados /></Card>
            {esOwner
              ? <TabOrganizacion bloques={['peligro']} />
              : <Remite nombre="Seguridad" nota="Tu contraseña se cambia desde «Tus datos»." destino="/configuracion?s=datos" accion="Ir a Tus datos" />}
          </>
        )

      case 'datos':
        return (
          <>
            <TabPerfil />
            {/* Solo en escritorio: en móvil vive en el índice, junto al tema. */}
            {anchaPantalla && <InstallSection />}
          </>
        )

      case 'ayuda':     return <AyudaProfe esOwner={rol === 'owner'} />

      case 'equipo':    return <Remite nombre="Equipo" nota="Los cobradores y sus permisos se manejan en su propia pantalla." destino="/cobradores" accion="Ir a Cobradores" />

      default: return null
    }
  }

  // ── EN MÓVIL, EL ÍNDICE LLEVA A PANTALLAS; EN PC, TODO APILADO ──
  //
  // Son DOS diseños distintos y hasta ahora se estaba pintando solo el de PC en
  // los dos anchos. En un teléfono eso daba UNA PÁGINA DE 15.510 PÍXELES —nueve
  // pantallas seguidas— con los ocho nombres arriba haciendo de anclas. Se
  // pulsaba «Seguridad» y saltaba a un punto de un rollo interminable, sin forma
  // de volver ni de saber dónde acababa una sección y empezaba otra.
  //
  // T10-01 es un ÍNDICE y T10-02..07 son SEIS PANTALLAS. En PC sí van apiladas a
  // la derecha con el menú a la izquierda —«configuración es tarea de PC»— y eso
  // es lo que `Configuracion` ya hacía bien.
  //
  // La sección abierta va en la URL (`?s=`), no en un estado: así el botón de
  // atrás del teléfono sale de la sección en vez de sacarte de configuración, y
  // un enlace a «Cómo prestas» abre «Cómo prestas».
  const visibles = seccionesConfig({ rol, cobradores, ayuda: Boolean(profe?.activo) })
  const abierta = visibles.find((s) => s.id === seccionParam) ?? null

  if (!anchaPantalla) {
    if (abierta) {
      return (
        /* SIN FLECHA PROPIA. La cabecera del armazon ya pinta una, y salian dos
           seguidas con destinos distintos: la de arriba salia de configuracion y
           la de abajo volvia al indice. Ahora hay una sola y va al indice, que es
           lo que espera quien entro desde ahi. */
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 24 }}>
          {/* El nombre de la sección va en la banda negra (19 nov 2026); la flecha
              vuelve al índice, como hacía la cabecera del armazón. */}
          <CabeceraDetalle titulo={abierta.nombre} profe={<PastillaProfe />}
            onVolver={() => { if (puedeRetroceder()) router.back(); else router.replace('/configuracion') }} />
          <div style={{ paddingTop: 4 }}>{panel(abierta.id)}</div>
        </div>
      )
    }

    /* ── EL ÍNDICE, ESTILO «MI CUENTA» (17 nov 2026) ──
       Tarjetas destacadas arriba, la lista a todo el ancho con lo que hay dentro
       de cada sección, «En este teléfono» (tema e instalar) y «Salir» aparte.
       Reemplaza a `IndiceConfiguracion` + `InstallSection` en el móvil: lo que
       hacía la tarjeta de instalar (decir si ya está instalada, el video del
       profe) va dentro. Ver components/pantallas/config/IndiceNuevo.jsx. */
    return (
      <>
      {/* La banda negra con el negocio adentro, como las fichas (19 nov 2026). */}
      <CabeceraDetalle titulo="Configuración" profe={<PastillaProfe />}
        enLaBanda={<TarjetaNegocio oscuro negocio={org?.nombre ?? 'Tu negocio'} iniciales={inicialesNegocio}
          plan={org?.plan ? PLAN_NAMES[org.plan] ?? org.plan : null} clientesNota={valores.clientesNota}
          onIr={(id) => router.push(`/configuracion?s=${id}`)} />} />
      <IndiceNuevo
        negocioEnLaBanda
        negocio={org?.nombre ?? 'Tu negocio'}
        iniciales={inicialesNegocio}
        plan={org?.plan ? PLAN_NAMES[org.plan] ?? org.plan : null}
        clientesNota={valores.clientesNota}
        filas={filas.map((f) => ({ ...f, onIr: () => router.push(`/configuracion?s=${f.id}`) }))}
        onIr={(id) => router.push(`/configuracion?s=${id}`)}
        esOwner={esOwner}
        tema={tema}
        temas={[
          { id: 'light', etiqueta: 'Claro' },
          { id: 'dark', etiqueta: 'Oscuro' },
          { id: 'system', etiqueta: 'Auto' },
        ]}
        onTema={cambiarTema}
      />
      </>
    )
  }

  return (
    <div className="max-w-2xl lg:max-w-6xl mx-auto">
      {/* LA MISMA SECCION EN LOS DOS ANCHOS, y en la URL.
          Antes el escritorio apilaba las ocho y el menu llevaba a un ancla; ahora
          navega, igual que el movil. `?s=` es la misma clave, asi que un enlace a
          «Como prestas» abre «Como prestas» venga de donde venga, y el boton de
          atras sale de la seccion en vez de sacarte de configuracion. */}
      <Configuracion
        rol={rol}
        cobradores={cobradores}
        ayuda={Boolean(profe?.activo)}
        negocio={org?.nombre}
        plan={org?.plan ? PLAN_NAMES[org.plan] ?? org.plan : null}
        clientes={uso?.clientes?.usado}
        limiteClientes={uso?.clientes?.limite}
        activa={abierta?.id ?? visibles[0]?.id}
        onSeccion={(id) => router.push(`/configuracion?s=${id}`)}
      >
        {(id) => panel(id)}
      </Configuracion>
    </div>
  )
}

/** Sección aún sin rehacer: dice dónde está su contenido hoy, no un hueco. */
function Remite({ nombre, nota, destino, accion }) {
  return (
    <section style={{
      padding: '20px 22px', borderRadius: 'var(--cf-r-card)',
      background: 'var(--cf-card)', border: '1px solid var(--cf-border)',
    }}>
      <span style={{
        display: 'block', fontSize: 15, fontWeight: 600, letterSpacing: '-.01em',
        color: 'var(--cf-ink-3)',
      }}>{nombre}</span>
      <p style={{ fontSize: 13, color: 'var(--cf-ink-2)', margin: '8px 0 0', lineHeight: 1.5 }}>{nota}</p>
      <a href={destino} style={{
        display: 'inline-flex', alignItems: 'center', height: 38, padding: '0 15px',
        marginTop: 12, borderRadius: 'var(--cf-r-control)',
        background: 'var(--cf-card)', border: '1px solid var(--cf-border-strong)',
        fontSize: 13.5, fontWeight: 700, color: 'var(--cf-ink)', textDecoration: 'none',
      }}>{accion}</a>
    </section>
  )
}

function InstallSection() {
  const [installed, setInstalled] = useState(true)

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
    setInstalled(standalone)
    // Si la instala desde aquí, la tarjeta se va sin recargar.
    const instalada = () => setInstalled(true)
    window.addEventListener('cf:instalada', instalada)
    return () => window.removeEventListener('cf:instalada', instalada)
  }, [])

  // Por el timbre único (PuertaInstalacion): de un toque si el navegador ya
  // avisó al cargar —este componente llegaba tarde a oírlo y caía siempre en
  // los pasos—; si no, la guía del camino que toque.
  const handleInstall = () => pedirInstalar('configuracion')

  return (
    <Card>
      <div className="p-5 space-y-4">
        <div>
          <h3 className="text-base font-semibold" style={{ color: 'var(--cf-ink)' }}>Instalar la app</h3>
          <p className="text-sm mt-1" style={{ color: 'var(--cf-ink-2)' }}>
            Instálala en tu teléfono para abrirla de un toque y usarla sin internet.
          </p>
        </div>

        {installed ? (
          <div
            className="flex items-center gap-3 p-3 rounded-[12px]"
            style={{ background: 'color-mix(in srgb, var(--cf-green-dark) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--cf-green-dark) 20%, transparent)' }}
          >
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="var(--cf-green-dark)" viewBox="0 0 24 24" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-[13px]" style={{ color: 'var(--cf-green-dark)' }}>Ya está instalada en este teléfono</p>
          </div>
        ) : (
          <button
            onClick={handleInstall}
            className="flex items-center gap-3 w-full p-3 rounded-[12px] text-left transition-all active:scale-[0.99]"
            style={{
              background: 'color-mix(in srgb, var(--cf-gold) 8%, transparent)',
              border: '1px solid color-mix(in srgb, var(--cf-gold) 20%, transparent)',
            }}
          >
            <div
              className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
              style={{ background: 'color-mix(in srgb, var(--cf-gold) 15%, transparent)' }}
            >
              <svg className="w-4.5 h-4.5" fill="none" stroke="var(--cf-gold)" viewBox="0 0 24 24" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold" style={{ color: 'var(--cf-gold)' }}>Instalar en este dispositivo</p>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--cf-ink-3)' }}>Te mostramos los pasos según tu navegador</p>
            </div>
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="var(--cf-ink-3)" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        )}
        {/* El video del profe, por si los pasos no bastan (Adenda 6, B). */}
        {!installed && (
          <EnlaceProfe id="inicio-instalar" junto="Instalar en este dispositivo" pregunta="¿Cómo se instala?" style={{ margin: '4px 0 -10px -8px' }} />
        )}
      </div>
    </Card>
  )
}

function TabApariencia() {
  const { theme, resolvedTheme } = useTheme()
  return (
    <div className="space-y-5">
      <Card>
        <div className="p-5 space-y-4">
          <div>
            <h3 className="text-base font-semibold" style={{ color: 'var(--cf-ink)' }}>Tema de la aplicación</h3>
            <p className="text-sm mt-1" style={{ color: 'var(--cf-ink-2)' }}>
              Elige como se ve Control Finanzas. El modo sistema sigue la preferencia de tu dispositivo.
            </p>
          </div>
          <ThemeToggle variant="segmented" />
          <p className="text-xs" style={{ color: 'var(--cf-ink-3)' }}>
            Modo actual: <strong style={{ color: 'var(--cf-ink)' }}>{theme}</strong>
            {theme === 'system' && ` (resuelto a ${resolvedTheme})`}
          </p>
        </div>
      </Card>
    </div>
  )
}

export default function ConfiguracionPage() {
  return (
    <Suspense fallback={<><CabeceraDetalle titulo="Configuración" profe={<PastillaProfe />} /><div className="max-w-2xl mx-auto pt-4 lg:pt-0"><Skeleton className="h-10 w-full" /></div></>}>
      <ConfiguracionContent />
    </Suspense>
  )
}

