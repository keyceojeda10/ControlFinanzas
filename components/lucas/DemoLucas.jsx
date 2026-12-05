'use client'
/* ══ EL VIDEO DE LUCAS: «MIRA LO QUE HACE» ═════════════════════════════════════
 *
 * Carlos, 5 dic 2026: «que vayan pasando como si fuera una diapositiva, más
 * moderna… como un pequeño video de las conversaciones, lo que se va
 * escribiendo, lo que se va pidiendo, cómo Lucas va contestando… que la gente
 * diga wow, voy a usar esto». No se toca nada: se mira.
 *
 * Cada escena, en orden: el titular entra; la persona escribe en la barra (letra
 * a letra) y lo manda; Lucas «piensa»; contesta con la MISMA pieza del chat; un
 * toque resuelve (Confirmar, el botón del modo, Descargar) y sale el resultado.
 * Arriba, barras de progreso como en las historias. Al terminar la sexta vuelve
 * a la primera. Datos de ejemplo: lib/lucas/regalo-demos.js.
 */
import { useEffect, useMemo, useState } from 'react'
import { DEMOS } from '@/lib/lucas/regalo-demos'
import FilaLucas from '@/components/asistente/FilaLucas'

const LETRA = 38, ANTES = 350, ENVIO = 260, PIENSA = 950, ANTES_TOQUE = 1300, TOQUE = 480, SOSTIENE = 1900, SIN_TOQUE = 2700

/** Cuánto dura una escena, para que la barra de progreso se llene a la par. */
export function duracionDe(d) {
  const base = ANTES + d.dice.length * LETRA + ENVIO + PIENSA
  return base + (d.final ? ANTES_TOQUE + TOQUE + SOSTIENE : SIN_TOQUE)
}

const BOTON = (texto, tocado) => (
  <span className={tocado ? 'cf-demo-toque' : undefined} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 12, height: 40, borderRadius: 12, background: 'var(--cf-gold)', color: 'var(--cf-gold-ink)', fontWeight: 700, fontSize: 14 }}>{texto}</span>
)

function Respuesta({ d, tocado }) {
  const r = d.respuesta
  const burbuja = (hijos) => (
    <div className="text-sm" style={{ display: 'inline-block', maxWidth: '100%', padding: '9px 12px', background: 'var(--cf-card)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink)', borderRadius: '6px 16px 16px 16px', lineHeight: 1.45 }}>{hijos}</div>
  )
  if (r.tipo === 'tarjeta') {
    return (
      <div className="cf-tarjeta-lucas" style={{ padding: 14 }}>
        <p className="cf-tarjeta-lucas-ceja">{r.ceja}</p>
        <p className="cf-tarjeta-lucas-titulo" style={{ fontSize: 15 }}>{r.titulo}</p>
        <p className="cf-fig" style={{ margin: '8px 0 0', fontSize: 26, lineHeight: 1, letterSpacing: '-.03em', color: 'var(--cf-ink)' }}>{r.cifra}</p>
        <dl style={{ margin: '10px 0 0', borderTop: '1px solid var(--cf-border)' }}>
          {r.filas.map(([a, b]) => (
            <div key={a} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '7px 0', borderBottom: '1px solid var(--cf-border)' }}>
              <dt className="text-xs" style={{ color: 'var(--cf-ink-3)' }}>{a}</dt>
              <dd className="text-xs font-semibold cf-num" style={{ margin: 0, color: 'var(--cf-ink)' }}>{b}</dd>
            </div>
          ))}
        </dl>
        {BOTON(r.boton, tocado)}
      </div>
    )
  }
  if (r.tipo === 'texto') {
    return burbuja(<>
      {r.texto}
      {r.lista.map(([n, m], k) => (
        <span key={n} className="cf-demo-entra" style={{ display: 'flex', gap: 8, marginTop: 4, animationDelay: `${200 + k * 220}ms` }}>
          <span className="cf-num" style={{ color: 'var(--cf-ink-3)', minWidth: 12 }}>{k + 1}</span>
          <span style={{ flex: 1 }}>{n}</span><span className="cf-num font-semibold">{m}</span>
        </span>
      ))}
    </>)
  }
  if (r.tipo === 'botones') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {burbuja(r.texto)}
        {r.opciones.map((o, k) => (
          <span key={o.texto} className={tocado && k === d.toca ? 'cf-demo-toque' : undefined} style={{
            display: 'block', padding: '8px 12px', borderRadius: 14, background: 'var(--cf-card)',
            border: `1.5px solid ${tocado && k === d.toca ? 'var(--cf-ink)' : 'var(--cf-border-strong)'}`,
          }}>
            <span className="block text-sm font-semibold" style={{ color: 'var(--cf-ink)' }}>{o.texto}</span>
            <span className="block text-xs" style={{ color: 'var(--cf-ink-3)' }}>{o.detalle}</span>
          </span>
        ))}
      </div>
    )
  }
  if (r.tipo === 'cuaderno' || r.tipo === 'archivo') {
    return (
      <div className="cf-tarjeta-lucas" style={{ padding: 14 }}>
        <p className="cf-tarjeta-lucas-ceja">{r.tipo === 'archivo' ? 'Archivo para bajar' : 'Tu cartera'}</p>
        <p className="cf-tarjeta-lucas-titulo" style={{ fontSize: 15 }}>{r.titulo}</p>
        <p className="text-xs" style={{ margin: '2px 0 0', color: 'var(--cf-ink-3)' }}>{r.detalle}</p>
        {BOTON(r.boton, tocado)}
      </div>
    )
  }
  return (
    <div className="cf-tarjeta-lucas" style={{ padding: 14 }}>
      <p className="cf-tarjeta-lucas-ceja">Para aprender</p>
      <p className="cf-tarjeta-lucas-titulo" style={{ fontSize: 15 }}>{r.titulo}</p>
      {r.filas.map((f, k) => (
        <span key={f} className="cf-demo-entra" style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, padding: '8px 10px', borderRadius: 12, background: 'var(--cf-fill)', fontSize: 13, fontWeight: 600, color: 'var(--cf-ink)', animationDelay: `${250 + k * 250}ms` }}>
          <span aria-hidden="true" style={{ width: 26, height: 26, borderRadius: 999, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: k === 0 ? '#15161A' : 'var(--cf-card)', color: k === 0 ? '#fff' : 'var(--cf-ink)', border: k === 0 ? 0 : '1px solid var(--cf-border)' }}>
            {k === 0
              ? <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11.04-6.86a1 1 0 0 0 0-1.72L9.5 4.28A1 1 0 0 0 8 5.14Z" /></svg>
              : <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 5h7v14H4zM13 5h7v14h-7z" /></svg>}
          </span>
          {f}
        </span>
      ))}
    </div>
  )
}

/** `demos`: las escenas (las del dueño por defecto; el cobrador tiene las suyas). */
export default function DemoLucas({ demos = DEMOS }) {
  const [actual, setActual] = useState(0)
  const [fase, setFase] = useState('escribe') // escribe · piensa · contesta · toca · final
  const [letras, setLetras] = useState(0)
  const d = demos[actual] ?? demos[0]
  const quieto = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, [])

  // La línea de tiempo de la escena.
  useEffect(() => {
    const ts = []
    const en = (ms, f) => ts.push(setTimeout(f, ms))
    setFase('escribe'); setLetras(quieto ? d.dice.length : 0)
    let t = ANTES
    if (!quieto) for (let i = 1; i <= d.dice.length; i++) en(t + i * LETRA, () => setLetras(i))
    t += d.dice.length * LETRA + ENVIO
    en(t, () => setFase('piensa'))
    t += PIENSA
    en(t, () => setFase('contesta'))
    if (d.final) {
      t += ANTES_TOQUE; en(t, () => setFase('toca'))
      t += TOQUE; en(t, () => setFase('final'))
      t += SOSTIENE
    } else {
      t += SIN_TOQUE
    }
    en(t, () => setActual((i) => (i + 1) % demos.length))
    return () => ts.forEach(clearTimeout)
  }, [actual, d, quieto, demos.length])

  const enviado = fase !== 'escribe'
  const tocado = fase === 'toca' || fase === 'final'

  return (
    <div>
      {/* LAS BARRAS DE LAS HISTORIAS: la de esta escena se llena en lo que dura. */}
      <div aria-hidden="true" style={{ display: 'flex', gap: 4, marginBottom: 12 }}>
        {demos.map((x, i) => (
          <span key={x.id} style={{ flex: 1, height: 3, borderRadius: 999, background: 'rgba(255,255,255,.18)', overflow: 'hidden' }}>
            <span key={i === actual ? `${x.id}-${actual}` : x.id} className={i === actual ? 'cf-demo-barra' : undefined}
              style={{ display: 'block', height: '100%', background: '#F5B824', width: i < actual ? '100%' : 0, animationDuration: `${duracionDe(x)}ms` }} />
          </span>
        ))}
      </div>

      <p key={`t-${d.id}`} className="cf-demo-titular" aria-live="polite" style={{ margin: '0 0 12px', fontFamily: 'var(--font-space-grotesk), system-ui', fontSize: 20, fontWeight: 600, letterSpacing: '-.02em', lineHeight: 1.25, color: '#F3F3F6', minHeight: 50 }}>
        {d.titular}
      </p>

      <div style={{ position: 'relative', borderRadius: 18, background: 'var(--cf-surface)', overflow: 'hidden', border: '1px solid rgba(255,255,255,.08)', display: 'flex', flexDirection: 'column', height: 400 }}>
        <span style={{ position: 'absolute', top: 10, right: 12, zIndex: 1, fontSize: 10, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--cf-ink-4)' }}>Ejemplo</span>

        {/* Lo más viejo se va por arriba difuminado, como un chat que sube (una respuesta
            alta cortaba en seco el mensaje de la persona). */}
        <div key={d.id} className="cf-demo-escena" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 10, padding: '28px 12px 10px', overflow: 'hidden', WebkitMaskImage: 'linear-gradient(to bottom, transparent 0, #000 44px)', maskImage: 'linear-gradient(to bottom, transparent 0, #000 44px)' }}>
          {enviado && (
            <div className="cf-demo-entra" style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <div className="text-sm" style={{ maxWidth: '86%', padding: '9px 12px', background: 'var(--cf-ink)', color: 'var(--cf-card)', borderRadius: '16px 16px 6px 16px', lineHeight: 1.45 }}>
                {d.foto && <span aria-hidden="true" style={{ display: 'block', width: 120, height: 64, marginBottom: 6, borderRadius: 8, background: 'repeating-linear-gradient(180deg, #F4EBD3 0 10px, #E5D9B8 10px 11px)' }} />}
                {d.dice}
              </div>
            </div>
          )}
          {fase === 'piensa' && (
            <div className="cf-demo-entra">
              <FilaLucas primero>
                <span style={{ display: 'inline-flex', gap: 4, padding: '12px 14px', borderRadius: '6px 16px 16px 16px', background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}>
                  <span className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ background: 'var(--cf-ink-3)' }} />
                  <span className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ background: 'var(--cf-ink-3)', animationDelay: '150ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ background: 'var(--cf-ink-3)', animationDelay: '300ms' }} />
                </span>
              </FilaLucas>
            </div>
          )}
          {(fase === 'contesta' || tocado) && (
            <div className="cf-demo-entra"><FilaLucas primero><Respuesta d={d} tocado={tocado} /></FilaLucas></div>
          )}
          {fase === 'final' && d.final && (
            <div className="cf-demo-entra" style={{ display: 'flex', justifyContent: 'center' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 999, background: 'color-mix(in srgb, var(--cf-green-dark) 14%, var(--cf-card))', color: 'var(--cf-green-dark)', fontSize: 13, fontWeight: 700 }}>
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                {d.final}
              </span>
            </div>
          )}
        </div>

        {/* La barra de escribir de verdad, en chico: aquí se ve escribir la frase. */}
        <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderTop: '1px solid var(--cf-border)', background: 'var(--cf-card)' }}>
          <span style={{ flex: 1, minWidth: 0, height: 38, display: 'flex', alignItems: 'center', padding: '0 12px', borderRadius: 12, border: '1.5px solid var(--cf-border-strong)', fontSize: 14, color: fase === 'escribe' && letras ? 'var(--cf-ink)' : 'var(--cf-ink-4)', whiteSpace: 'nowrap', overflow: 'hidden' }}>
            {fase === 'escribe' && letras ? <>{d.dice.slice(0, letras)}<span className="cf-demo-cursor" aria-hidden="true" /></> : 'Escríbele…'}
          </span>
          <span aria-hidden="true" style={{ width: 38, height: 38, flex: 'none', borderRadius: 999, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'var(--cf-ink)', color: 'var(--cf-card)' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z" /></svg>
          </span>
        </div>
      </div>
    </div>
  )
}
