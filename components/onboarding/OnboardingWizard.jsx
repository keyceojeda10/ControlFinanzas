'use client'

import { useState, useCallback, useEffect } from 'react'
import WizardProgress   from './wizard/WizardProgress'
import WizardWelcome    from './wizard/WizardWelcome'
import LoteFotos       from '@/components/migrador/LoteFotos'
import TraerCartera from '@/components/pantallas/TraerCartera'
import { ListoParaCobrar } from '@/components/pantallas/Onboarding'
import { formatMoney } from '@/lib/i18n'
import WizardMetodoCarga from './wizard/WizardMetodoCarga'
import WizardExcel from './wizard/WizardExcel'
import WizardElegirPlan from './wizard/WizardElegirPlan'
import WizardExito      from './wizard/WizardExito'
import WizardAyuda      from './wizard/WizardAyuda'
import { useCabecera } from '@/components/armazon/Armazon'
import { VideoBienvenida, AvisoClase } from '@/components/cf/VideoBienvenida'
import { useSilencioProfe } from '@/components/tutoriales/ProfeProvider'
import { debeAbrirseSola } from '@/lib/video-bienvenida'
import { PLANES_CONFIG } from '@/lib/planes'
import { escaleraPara } from '@/lib/adaptadores/planes'
import { pasoInicial } from '@/components/onboarding/paso-inicial'
import { useModoSencillo } from '@/components/providers/ModoSencilloProvider'

/*
  Onboarding v4

  Step 0: Welcome + solo/equipo
  Step 1: Capital inicial (cuánto dinero disponible para prestar)
  Step 2: Importar cartulina (foto → IA → cliente+préstamo automático)
  Step 3: Éxito

  Capital se agrega porque sin él el dashboard arranca en negativo
  desde el primer préstamo. Skipeable, pero con advertencia clara.
*/

const persistStep = (step, flujo) => {
  fetch('/api/onboarding/progreso', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'progress', step, flujo }),
  }).catch(() => {})
}

/* ⚠ LO QUE `onboardingStep` NO PUEDE CONTAR.
 *
 * En la base se ve en qué paso quedó cada uno, y eso ya dijo lo importante: de
 * los 29 que entraron con la campaña nueva, 17 no pasaron de «traer tu
 * cartera» —nueve ahí y ocho saltándola— y solo uno terminó el arranque.
 *
 * Pero el paso 2 son TRES pantallas seguidas —planes, elegir método, y la foto
 * o el Excel— y en la base son el mismo número. Así no se sabe si se van en la
 * pantalla de planes, ante las tres opciones, o intentando la foto.
 *
 * Se apunta SOLO eso: las bifurcaciones que el número no distingue. Nada
 * decorativo —cada evento contesta una pregunta que hoy no tiene respuesta y
 * que decide qué se rehace—. */
const marcar = (evento, extra) => {
  fetch('/api/analytics/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ evento, pagina: '/onboarding', metadata: extra }),
  }).catch(() => {})
}

export default function OnboardingWizard({
  nombre,
  onComplete,
  onMinimize,
  initialStep = 0,
  initialFlujo = null,
  // El plan ya se eligió al registrarse (como antes del 16 jul 2026): no se repite.
  planYaElegido = false,
  plan = 'basic',
}) {
  /* ⚠ EL PASO 1 (EL CAPITAL) YA NO EXISTE (Carlos, 4 dic 2026). La plata se
     pregunta al entregar el primer préstamo nuevo, cuando hace falta y la
     persona la sabe (plan 2026-12-04-capital-correcto). La numeración está
     guardada en la base, así que no se renumera: quien quedó en el 1 entra al 2. */
  const [step,          setStep]          = useState(() => pasoInicial(initialStep, initialFlujo))
  const [flujo,         setFlujo]         = useState(initialFlujo)
  const [currentPlan,   setCurrentPlan]   = useState(plan)
  const [importResult,  setImportResult]  = useState(null)
  const [showBounce,    setShowBounce]    = useState(false)
  /* La clase de 2 minutos, ANTES del primer paso y una sola vez por persona
     (lo sabe el servidor, así vale en cualquier teléfono). El asistente ya es
     solo del dueño. Si la consulta falla, no sale: nunca bloquea. */
  const [clase, setClase] = useState(false)
  useEffect(() => {
    if (initialStep !== 0) return
    let vivo = true
    fetch('/api/video-bienvenida')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (vivo && d && debeAbrirseSola({ rol: 'owner', paso: 0, visto: d.visto })) setClase(true) })
      .catch(() => {})
    return () => { vivo = false }
  }, [initialStep])

  /* ⚠ ESTO ES UNA TAREA, NO UNA PANTALLA DE NAVEGACIÓN — y sin decirlo, la
   * pastilla se sentaba ENCIMA del botón «Continuar» del primer paso a 360x640,
   * el teléfono más barato y más común aquí. Quien tocaba ahí no continuaba: se
   * iba a otra pantalla. A 390 y 412 quedaba libre, y por eso no se veía
   * probando en un teléfono normal.
   *
   * El asistente se pinta dentro de `/dashboard`, que es navegación, así que
   * heredaba su pastilla. `armazon.js` ya dice que una tarea no la lleva
   * —«salirse a medias pierde datos»—; solo faltaba declararlo. */
  useCabecera({ tarea: true })
  /* Y SIN LOS VIDEOS DEL INICIO (14 nov 2026). El asistente vive en /dashboard
   * y heredaba su pastilla del profe con «3 videos por ver», más una lección
   * en cada paso. Al que crea su cuenta solo se le señala la clase de 2
   * minutos (`AvisoClase`, en el primer paso), sin abrírsela. */
  useSilencioProfe()

  // El método de carga es un SUB-ESTADO del paso 2, no un paso nuevo. Meter un
  // paso corre la numeración y deja a medias a quien tenga progreso guardado
  // («step: 2» pasaría a significar otra pantalla de la que dejó).
  const [metodo, setMetodo] = useState(null)
  /* ══ «ELIGE TU PLAN», COMO ANTES DEL 1 AGO (14 nov 2026) ══════════════════
   * El paso 0 vuelve a ser lo que era: «¿quién cobra?» y en seguida ELEGIR EL
   * PLAN, con su precio. Es un sub-estado del paso 0, no un paso nuevo: la
   * numeración guardada (`onboardingStep`) sigue significando lo mismo.
   * Sustituye a la pantalla «Empieza sin pagar nada» que iba antes de la
   * cartera (WizardPlan): ver `WizardElegirPlan` y la memoria
   * `quiebre_conversion_1ago`. */
  const [perfilPendiente, setPerfilPendiente] = useState(null)

  const bounce = (cb) => {
    setShowBounce(true)
    setTimeout(() => { setShowBounce(false); cb() }, 700)
  }

  const { activarSencillo, activarCompleto } = useModoSencillo()

  // Step 0: Welcome
  const handleWelcomeDone = useCallback((tipo, nuevoPlan) => {
    setFlujo(tipo)
    if (tipo === 'solo') activarSencillo()
    else activarCompleto()
    if (nuevoPlan) setCurrentPlan(nuevoPlan)
    /* ⚠ «TENGO COBRADORES» TIENE QUE DAR UN PLAN CON COBRADORES. La cuenta nace
     * en Inicial (cero cobradores) y el plan solo cambiaba si se TOCABA una
     * tarjeta en la pantalla del plan: Crecimiento salía marcada, pero marcada
     * en pantalla, no guardada. Medido el 14 oct 2026 (60 días): de 54 que
     * contestaron «tengo cobradores», 45 seguían en Inicial y NINGUNO de esos
     * 45 tenía un cobrador. Y con «Explorar la app primero» se puede salir
     * antes de ver los planes. Se guarda aquí, al contestar; solo sube, nunca
     * baja a quien ya eligió uno con cobradores. */
    /* ⚠ Con el plan RECIÉN ELEGIDO, no con el de antes: con `currentPlan` (aún
       sin actualizar) quien eligiera Profesional bajaba a Crecimiento. */
    const sinCobradores = (PLANES_CONFIG[nuevoPlan ?? currentPlan]?.maxUsuarios ?? 1) <= 1
    if (tipo === 'equipo' && sinCobradores) {
      const plan = escaleraPara('equipo')[0]
      setCurrentPlan(plan)
      fetch('/api/onboarding/cambiar-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      }).catch(() => {})
    }
    persistStep(2, tipo)
    setStep(2)
  }, [currentPlan, activarSencillo, activarCompleto])

  // Step 2: Cartulina importada
  const handleCartullinaDone = useCallback((result) => {
    setImportResult(result)
    persistStep(3, flujo)
    bounce(() => setStep(3))
  }, [flujo])

  // Step 2: Cartulina saltada
  const handleCartulinaSkip = useCallback(() => {
    marcar('onb_cartera_saltada', { flujo, metodo })
    persistStep(3, flujo)
    setStep(3)
  }, [flujo, metodo])

  // Step 3: Finish
  // Paso 50 = "ya vio el wizard" — apaga el wizard pero ENCIENDE la lista de
  // misiones. Antes esto marcaba 99 (onboarding terminado para siempre), asi
  // que quien salia del wizard sin haber creado nada quedaba sin ninguna guia.
  // El 99 real lo pone la API sola cuando ya hay cliente + prestamo + pago.
  const handleFinish = useCallback(() => {
    persistStep(50, flujo)
    onComplete?.()
  }, [flujo, onComplete])

  /* ── «EXPLORAR LA APP PRIMERO» ──
   * El asistente es una tarea y no lleva menú, y desde el paso 2 solo dejaba ir
   * adelante (cargar clientes) o atrás. Al recargar volvía a caer en él. Medido
   * el 14 oct 2026 sobre los negocios de los últimos 30 días: 53 seguían dentro
   * del asistente, 35 sin un solo cliente, y de los 53 volvió otro día UNO. El
   * dueño: «queda como bugueado, entre ir hacia adelante o atrás».
   *
   * Esta salida no deja suelto a nadie: el paso 50 apaga el asistente pero el
   * Inicio, sin clientes, ES «Trae tu cartera» (con el menú), hasta el primero.
   * Se apunta desde qué pantalla se usa, para ver dónde se cansa la gente. */
  const [saliendo, setSaliendo] = useState(false)
  const explorar = useCallback(async () => {
    setSaliendo(true)
    marcar('onb_explorar', { step, pantalla: step === 2 ? (metodo || 'traer_cartera') : 'bienvenida', flujo })
    await fetch('/api/onboarding/progreso', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'progress', step: 50, flujo }),
    }).catch(() => {})
    onComplete?.()
  }, [step, metodo, flujo, onComplete])

  // Back
  const handleBack = useCallback(() => {
    if (step === 2) {
      setStep(0)
      setFlujo(null)
      persistStep(0, null)
    }
  }, [step])

  // Progress: «Paso 2 de 3» en la cartera (perfil, cartera, listo). Desde el
  // 4 dic 2026 el capital no está aquí: se pregunta al entregar el primer préstamo.
  // «Paso 3 de 4» en el diseño: perfil, capital, cartera y listo. Antes decía
  // «de 2» porque solo contaba capital y cartulina, así que el asistente
  // prometía terminar dos pantallas antes de terminar.
  /* ⚠ «VISTA» ADEMÁS DE «SIGUIÓ». De 17 registros de septiembre, 4 quedaron en
     el paso 2 sin ningún evento: no se sabe si vieron la pantalla del plan y
     se fueron, o si cerraron antes de que cargara. Sin eso no se puede
     decidir si esa pantalla sobra. Un evento al mostrarse, una vez por
     pantalla, y la cuenta sale sola: vistos − siguieron = los que se van ahí. */
  useEffect(() => {
    if (step === 0 && perfilPendiente) marcar('onb_plan_visto', { flujo: perfilPendiente })
  }, [step, perfilPendiente])
  useEffect(() => {
    if (step === 2 && flujo && !metodo) marcar('onb_cartera_vista', { flujo })
  }, [step, flujo, metodo])

  const progressInfo = step <= 2 ? { current: step === 0 ? 1 : 2, total: 3 } : null

  if (showBounce) {
    return (
      <div className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
        <div style={{ animation: 'wizardBounce 0.6s ease' }}>
          <div className="w-20 h-20 rounded-full flex items-center justify-center"
            style={{ background: 'rgba(245,197,24,0.15)' }}>
            <svg className="w-10 h-10" fill="none" stroke="var(--cf-gold)" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
          </div>
        </div>
        <style>{`
          @keyframes wizardBounce {
            0%   { transform: scale(0.5); opacity: 0; }
            60%  { transform: scale(1.15); opacity: 1; }
            100% { transform: scale(1); opacity: 1; }
          }
        `}</style>
      </div>
    )
  }

  // En el paso 2 «Volver» deshace primero la elección de método; si no, salta
  // a «¿quién cobra?» y se pierde la pantalla que se acaba de contestar.
  const volver = () => {
    if (step === 2 && metodo)  { setMetodo(null);  return }
    handleBack()
  }

  const BackButton = step === 2 ? (
    <button
      onClick={volver}
      className="flex items-center gap-1 text-[12px] transition-colors cursor-pointer"
      style={{ color: 'var(--cf-ink-3)' }}>
      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
      </svg>
      Volver
    </button>
  ) : null

  return (
    <div className="max-w-lg mx-auto wizard-step-enter">
      {progressInfo && (
        <WizardProgress step={progressInfo.current} totalSteps={progressInfo.total} />
      )}

      {/* «Volver» y, a la derecha, la lección del video que toca a ESTA
          pantalla: quien se traba en el capital no tiene que acordarse de lo
          que dijo la clase del principio, ve sus 26 segundos y sigue. */}
      {BackButton && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
          {BackButton}
        </div>
      )}

      {/* La única ayuda de video del arranque: la clase de 2 minutos, señalada
          unos segundos y nunca abierta sola (el dueño, 14 nov 2026). */}
      {step === 0 && (
        <div style={{ marginBottom: 18 }}>
          <AvisoClase origen="asistente_paso_0" />
        </div>
      )}

      {clase && <VideoBienvenida origen="primera_entrada" solo onCerrar={() => setClase(false)} />}

      {step === 0 && !perfilPendiente && (
        <WizardWelcome
          nombre={nombre}
          inicial={flujo}
          plan={currentPlan}
          /* Con el plan elegido en el registro, «¿quién cobra?» sigue directo
             a la cartera, como en julio: «Elige tu plan» sería preguntarlo dos
             veces. (Quien dice «tengo cobradores» con un plan sin cobradores
             sube al primero de equipo en `handleWelcomeDone`, como siempre.) */
          onSelect={(perfil) => (planYaElegido ? handleWelcomeDone(perfil) : setPerfilPendiente(perfil))}
          onMinimize={onMinimize}
        />
      )}

      {/* «Elige tu plan»: tocar la tarjeta guarda el plan y sigue a la cartera. */}
      {step === 0 && perfilPendiente && (
        <WizardElegirPlan
          perfil={perfilPendiente}
          onVolver={() => setPerfilPendiente(null)}
          onElegido={(plan) => {
            marcar('onb_plan_seguir', { flujo: perfilPendiente, plan })
            const perfil = perfilPendiente
            setPerfilPendiente(null)
            handleWelcomeDone(perfil, plan)
          }}
          onPagar={() => {
            // Se van del asistente a pagar desde ya.
            marcar('onb_plan_pagar', { flujo: perfilPendiente })
            window.location.href = '/configuracion/plan'
          }}
        />
      )}


      {/* «Hoy el migrador pregunta manual o foto EN CADA CLIENTE. Aquí se
          decide una vez.» Por eso va antes de la cartulina, no dentro. */}
      {/* ── T22-00 · LA MISMA PANTALLA QUE AL ATERRIZAR ──
          `WizardMetodoCarga` hacia ESTA MISMA PREGUNTA —foto, Excel o de cero—
          asi que se preguntaba dos veces: una aqui dentro y otra al salir del
          asistente con la cartera en cero. Ahora es la misma pantalla en los dos
          sitios, con las mismas palabras y el mismo orden.

          Y aqui gana algo que dentro del asistente no habia: la columna derecha.
          «Cuando termines vas a ver» enseña el panel que va a tener, y «lo que
          ya hiciste» dice que capital y plan ya estan — que es cierto, porque
          para llegar a este paso hay que haberlos pasado.

          Foto y Excel SE QUEDAN DENTRO del asistente: quien sale de un flujo de
          tres minutos para aterrizar en otra pantalla no vuelve. Solo «empezar
          de cero» sale, porque ahi el trabajo es crear el primer prestamo. */}
      {step === 2 && flujo && !metodo && (
        <TraerCartera
          nombre={nombre}
          onFoto={() => { marcar('onb_metodo', { metodo: 'foto', flujo }); setMetodo('foto') }}
          onExcel={() => { marcar('onb_metodo', { metodo: 'excel', flujo }); setMetodo('excel') }}
          onCero={() => {
            /* ⚠ PASO 50, NO 2. Quien elige empezar de cero SE VA del asistente
             * a crear su primer cliente: no se quedó atascado, avanzó por otra
             * puerta. Guardando 2 quedaba marcado como detenido para siempre,
             * y al volver aterrizaba otra vez en la pantalla de planes.
             *
             * Medido el 28 ago 2026: de las 88 organizaciones «detenidas en el
             * paso 2», 19 tienen entre 1 y 5 clientes cargados — son éstas. El
             * 60% de quienes eligen método eligen éste, así que el número que
             * mide si el arranque funciona venía inflado por su propia gente.
             *
             * 50 es «ya vio el asistente»: lo apaga y enciende la lista de
             * misiones, que es exactamente lo que necesita quien se va a cargar
             * su cartera a mano. */
            marcar('onb_metodo', { metodo: 'cero', flujo })
            persistStep(50, flujo)
            /* Directo al formulario (4 dic 2026): ya eligió «Escribe tu primer
               cliente» aquí; caía en otra pantalla con cinco maneras de crearlo. */
            window.location.href = '/clientes/nuevo?metodo=manual'
          }}
          /* Dictárselo a Lucas (5 dic 2026): otra puerta, como «de cero» y el
             asesor; mismo paso 50. Lucas abre con el cuaderno empezado. */
          onLucas={() => {
            marcar('onb_metodo', { metodo: 'lucas', flujo })
            persistStep(50, flujo)
            window.location.href = '/asistente?cuaderno=1'
          }}
          /* La carga con asesor (bloque 4): quien la pide tampoco se quedó
             atascado, se fue por otra puerta. Mismo paso 50 que «de cero». */
          onEscribirnos={() => {
            marcar('onb_metodo', { metodo: 'asesor', flujo })
            persistStep(50, flujo)
            window.location.href = '/cargar-cartera'
          }}
          pasos={[
            { texto: 'Crear tu cuenta', hecho: true },
            // Cierto: para estar en el paso 2 hay que haber pasado por el registro.
            { texto: 'Traer tu cartera', actual: true },
            { texto: 'Salir a cobrar' },
          ]}
        />
      )}

      {step === 2 && flujo && metodo === 'excel' && (
        <WizardExcel
          onComplete={handleCartullinaDone}
          onSkip={handleCartulinaSkip}
        />
      )}

      {/* ── ⚠ LA TARJETA PROMETÍA UN LECTOR Y LLEVABA AL OTRO ─────────────
          Hay DOS lectores de fotos y hacen cosas distintas:

            leer-cartulina        UN cliente, hasta 5 fotos que se FUSIONAN
            leer-cartulinas-lote  30 fotos, hasta 30 clientes

          La tarjeta dice «si tienes 40 préstamos en una libreta, unos 20
          minutos» —y colgaba del primero, que no puede devolver más de uno—.
          Cuarenta préstamos por ahí son cuarenta vueltas, no veinte minutos.

          Medido en producción el 15 ago 2026, esto explica la contradicción
          entre las dos cifras del proyecto: el 97% carga de a poco PORQUE la
          vía en ráfaga nunca estuvo en el arranque —vive en /migrador, al que
          llegan 104 de 483—. Y quien logra cargar rápido paga el 51%, el
          segmento que mejor convierte de todos.

          ⚠ NO se cambia el orden de la pantalla anterior: «escribe tu primer
          cliente» sigue primera y dorada. De los 104 que abren el migrador
          solo 29 (28%) consiguen cargar; poner ese paso de primeras sería
          mudar el muro, no quitarlo. Lo que se arregla es que quien ELIGE la
          foto reciba el lector que cumple lo que la tarjeta le prometió. */}
      {step === 2 && flujo && metodo === 'foto' && (
        <LoteFotos
          onSalir={handleCartulinaSkip}
          /* `quedanFilas` es «algunas no se guardaron y siguen en pantalla»:
             ahí NO se avanza, o el usuario pierde las filas con su motivo y
             tendría que volver a fotografiarlas. */
          onListo={({ creados, quedanFilas }) => {
            if (quedanFilas) return
            handleCartullinaDone({
              clientesCreados: creados?.length ?? 0,
              prestamosCreados: creados?.length ?? 0,
              fallos: [],
            })
          }}
        />
      )}

      {/* ⚠ LA SALIDA QUE TRAÍA EL LECTOR VIEJO Y EL DE TANDA NO TIENE.
          `WizardCartulina` remataba con dos escapes: «Tengo un Excel o CSV» y
          «quiero registrar manualmente». El de tanda solo trae el segundo
          —«Prefiero escribirlos a mano», y solo mientras no haya subido nada—.
          Sin esto, quien entra por la foto y se acuerda de que tiene el Excel
          se queda sin puerta, que es cómo un rediseño pierde funciones sin que
          nadie lo note. Va al paso de Excel del propio asistente, no a
          /carga-masiva: salir del arranque es de donde no se vuelve. */}
      {step === 2 && flujo && metodo === 'foto' && (
        <button
          type="button"
          onClick={() => { marcar('onb_metodo', { metodo: 'excel', flujo, desde: 'foto' }); setMetodo('excel') }}
          style={{
            alignSelf: 'center', marginTop: 14, background: 'none', border: 'none',
            padding: '8px 4px', cursor: 'pointer', font: 'inherit',
            fontSize: 13, color: 'var(--cf-ink-2)', textDecoration: 'underline',
          }}
        >Tengo un Excel o CSV</button>
      )}

      {/* ── T22-00 · EL CIERRE DEL ARCO ──
          La pantalla de la cartera vacia prometia «cuando termines vas a ver»
          con las cifras en gris y a cero. Esta es la misma promesa CUMPLIDA: la
          cartera en oro sobre carbon, que es la cifra que convence, y debajo lo
          que de verdad se cargo.

          Y el paso siguiente es EL COBRO, no «finalizar». Quien acaba de subir
          su cartera a las diez de la noche no sale a cobrar hoy, pero quien la
          sube a las siete de la manana si — y el boton tiene que llevarlo ahi,
          no a un panel que todavia no sabe leer. */}
      {step === 3 && (() => {
        const clientes  = importResult?.clientesCreados  ?? 0
        const prestamos = importResult?.prestamosCreados ?? 0
        const cobrosHoy = importResult?.cobrosHoy ?? null
        const faltantes = importResult?.faltantes ?? []
        return (
          <ListoParaCobrar
            // Va dentro del panel, no a pantalla completa: sin la barra blanca.
            embebido
            titulo="Ya tienes tu cartera adentro"
            subtitulo={prestamos > 0
              ? `${prestamos} ${prestamos === 1 ? 'préstamo' : 'préstamos'} de ${clientes} ${clientes === 1 ? 'cliente' : 'clientes'}`
              : null}
            cartera={importResult?.cartera ? formatMoney(Math.round(importResult.cartera)) : null}
            cifras={[
              { etiqueta: 'Clientes', valor: String(clientes) },
              { etiqueta: 'Préstamos', valor: String(prestamos) },
              // «A cobrar hoy» solo si de verdad toca alguno: un «0 de 0» al
              // final de la carga se lee como que algo salio mal.
              ...(cobrosHoy > 0 ? [{ etiqueta: 'A cobrar hoy', valor: String(cobrosHoy) }] : []),
            ]}
            // LO QUE FALTA, «CUANDO PUEDAS». No es una lista de errores: es lo
            // que la lectura no pudo sacar y se puede completar despues. Sin ese
            // «cuando puedas», una cartera cargada al 95% se siente fallida.
            falta={faltantes}
            faltaNota={faltantes.length > 0
              ? 'La app funciona igual sin esto. Lo puedes completar cuando lo tengas a mano.'
              : null}
            cobrosHoy={cobrosHoy}
            onVerCobros={() => { window.location.href = '/cobros-hoy' }}
            onPanel={handleFinish}
          />
        )
      })()}

      {(step === 1 || step === 2) && (
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 18 }}>
          <button type="button" onClick={explorar} disabled={saliendo} style={{
            background: 'none', border: 0, padding: '8px 4px', cursor: saliendo ? 'progress' : 'pointer', font: 'inherit',
            fontSize: 13, color: 'var(--cf-ink-3)', textDecoration: 'underline', textUnderlineOffset: 3,
          }}>
            {saliendo ? 'Abriendo la app…' : 'Explorar la app primero'}
          </button>
        </div>
      )}

      {step < 3 && <WizardAyuda />}
    </div>
  )
}
