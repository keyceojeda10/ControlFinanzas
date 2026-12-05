/* ══ LA MARCA DE LUCAS: «LA VOZ» ═════════════════════════════════════════════
 *
 * Carlos, 5 dic 2026: «no hay que darle una cara como tal a Lucas, porque es
 * una función de IA. Pero sí hay que darle un sentido». Cuatro barras que forman
 * una «L» y, a la vez, una onda de voz que baja: le hablas como a una persona y
 * él pone orden. La última, dorada, es el resultado: el único dorado de la marca
 * (como el signo del botón + carbón). Spec 2026-12-05-lucas-identidad-design.
 *
 * Estados = movimiento de las MISMAS barras, nunca otro dibujo:
 *   quieto  → respira (`cf-lucas-respira`)
 *   trabaja → ecualizador, piensa o escucha (`cf-lucas-ecualiza`)
 *   listo   → quietas
 * Con «reducir movimiento» no se mueven (app/globals.css).
 *
 * Para iconos chicos y estáticos del sistema está `Icono ruta="/asistente"`
 * (components/armazon/iconos.jsx), con la misma geometría a escala 24.
 */

// [x, y, alto] en un lienzo de 64, apoyadas en y = 54.
const BARRAS = [[10, 10, 44], [22, 34, 20], [34, 42, 12], [46, 46, 8]]

export default function MarcaLucas({ tam = 24, estado = 'quieto', sobreOscuro = false, conNombre = false, style }) {
  const tinta = sobreOscuro ? '#F3F3F6' : 'var(--cf-ink)'
  const dorado = sobreOscuro ? '#F5B824' : 'var(--cf-gold)'
  const clase = estado === 'trabaja' ? 'cf-lucas-ecualiza' : estado === 'quieto' ? 'cf-lucas-respira' : ''
  const simbolo = (
    <svg width={tam} height={tam} viewBox="0 0 64 64" aria-hidden="true" style={{ flex: 'none', overflow: 'visible' }}>
      {BARRAS.map(([x, y, h], i) => (
        <rect key={i} className={clase ? `${clase} cf-lucas-b${i}` : undefined}
          x={x} y={y} width={9} height={h} rx={4.5}
          fill={i === 3 ? dorado : tinta}
          style={{ transformOrigin: `${x + 4.5}px 54px`, transformBox: 'view-box' }} />
      ))}
    </svg>
  )
  if (!conNombre) return simbolo
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: Math.round(tam * 0.28), ...style }}>
      {simbolo}
      <span style={{
        fontFamily: 'var(--font-space-grotesk), system-ui', fontWeight: 700, letterSpacing: '-.01em',
        fontSize: Math.round(tam / 1.3), lineHeight: 1, color: sobreOscuro ? '#F3F3F6' : 'var(--cf-ink)',
      }}>
        Lucas
      </span>
    </span>
  )
}
