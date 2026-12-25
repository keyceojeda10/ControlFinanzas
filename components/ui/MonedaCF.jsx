// components/ui/MonedaCF.jsx — Medallón editorial de Control Finanzas (2026).
// SVG puro con la marca oficial CF (3 barras ascendentes + flecha curva).
// Conserva las 5 poses originales para empty states y feedback en 12 pantallas:
//   feliz    — medallón dorado acuñado con brillo sutil (default)
//   vacia    — medallón sobrio en papel/tinta suave con aro arquitectónico
//   celebra  — medallón Obsidiana & Oro con insignia verde de logro
//   busca    — medallón con lupa geométrica Obsidiana & Oro
//   guia     — medallón dorado con insignia direccional (CTAs / onboarding)

import { useId } from 'react'

function MarcaCF({ barra = '#141519', flecha = '#141519', opacity = 1 }) {
  return (
    <g opacity={opacity}>
      <rect x="34" y="54" width="6.5" height="12" rx="2" fill={barra} />
      <rect x="44" y="47" width="6.5" height="19" rx="2" fill={barra} />
      <rect x="54" y="38" width="6.5" height="28" rx="2" fill={barra} />
      <path d="M33 48 C42 46 51 40 62 31" stroke={flecha} strokeWidth="2.8" strokeLinecap="round" fill="none" />
      <path d="M55.5 30.5 L63.5 30 L62.5 38" stroke={flecha} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </g>
  )
}

export default function MonedaCF({ pose = 'feliz', size = 96, className = '' }) {
  const rawId = useId()
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '')

  if (pose === 'vacia') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" aria-hidden="true" className={className}>
        <ellipse cx="50" cy="92" rx="24" ry="3.5" fill="rgba(20,21,25,0.06)" />
        <circle cx="50" cy="48" r="38" fill="var(--cf-surface)" stroke="var(--cf-border-strong)" strokeWidth="1.8" />
        <circle cx="50" cy="48" r="31" fill="none" stroke="var(--cf-ink-4)" strokeWidth="1.2" strokeDasharray="3 4" opacity="0.65" />
        <circle cx="50" cy="48" r="24" fill="var(--cf-card)" stroke="var(--cf-border)" strokeWidth="1" />
        <MarcaCF barra="var(--cf-ink-4)" flecha="var(--cf-gold)" opacity={0.9} />
      </svg>
    )
  }

  if (pose === 'celebra') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" aria-hidden="true" className={className}>
        <defs>
          <radialGradient id={`${uid}-obs`} cx="50%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#272930" />
            <stop offset="100%" stopColor="#141519" />
          </radialGradient>
          <linearGradient id={`${uid}-rim`} x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F5C518" />
            <stop offset="100%" stopColor="#C88A00" />
          </linearGradient>
        </defs>
        <ellipse cx="50" cy="92" rx="26" ry="4" fill="rgba(20,21,25,0.14)" />
        <circle cx="50" cy="48" r="38" fill={`url(#${uid}-obs)`} stroke={`url(#${uid}-rim)`} strokeWidth="2.6" />
        <circle cx="50" cy="48" r="31.5" fill="none" stroke="#F5C518" strokeWidth="1" strokeDasharray="2 3.5" opacity="0.45" />
        <MarcaCF barra="#F5C518" flecha="#FFFFFF" opacity={0.96} />
        <circle cx="77" cy="24" r="11" fill="#16A34A" stroke="var(--cf-card)" strokeWidth="2.4" />
        <path d="M72.5 24 L75.7 27.2 L82 20.8" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <path d="M16 25 L17.6 20.5 L19.2 25 L23.5 26.5 L19.2 28 L17.6 32.5 L16 28 L11.5 26.5 Z" fill="#E7A400" />
        <circle cx="85" cy="68" r="2.6" fill="#E7A400" opacity="0.75" />
      </svg>
    )
  }

  if (pose === 'busca') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" aria-hidden="true" className={className}>
        <ellipse cx="50" cy="92" rx="24" ry="3.5" fill="rgba(20,21,25,0.07)" />
        <circle cx="46" cy="46" r="34" fill="var(--cf-card)" stroke="var(--cf-ink)" strokeWidth="2" />
        <circle cx="46" cy="46" r="27" fill="var(--cf-surface)" stroke="var(--cf-border)" strokeWidth="1.2" />
        <g transform="translate(-4 -2)">
          <MarcaCF barra="var(--cf-ink-3)" flecha="var(--cf-gold)" opacity={0.82} />
        </g>
        <circle cx="74" cy="70" r="14" fill="#141519" stroke="var(--cf-card)" strokeWidth="2.5" />
        <circle cx="72.5" cy="68.5" r="5" fill="none" stroke="#F5C518" strokeWidth="2.2" />
        <path d="M76.2 72.2 L80 76" stroke="#F5C518" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    )
  }

  if (pose === 'guia') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" aria-hidden="true" className={className}>
        <defs>
          <linearGradient id={`${uid}-guia`} x1="15" y1="12" x2="85" y2="88" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F7CA2B" />
            <stop offset="100%" stopColor="#DD9B00" />
          </linearGradient>
        </defs>
        <ellipse cx="50" cy="92" rx="25" ry="3.8" fill="rgba(20,21,25,0.1)" />
        <circle cx="48" cy="48" r="36" fill={`url(#${uid}-guia)`} stroke="#141519" strokeWidth="2.2" />
        <circle cx="48" cy="48" r="29.5" fill="none" stroke="#141519" strokeWidth="1.1" strokeDasharray="2.5 3.5" opacity="0.28" />
        <g transform="translate(-2 0)">
          <MarcaCF barra="#141519" flecha="#141519" opacity={0.94} />
        </g>
        <circle cx="78" cy="72" r="12" fill="#141519" stroke="var(--cf-card)" strokeWidth="2.4" />
        <path d="M74 68 L81 75 M76 75 L81 75 L81 70" stroke="#F5C518" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    )
  }

  // pose === 'feliz' (default)
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={`${uid}-oro`} x1="16" y1="12" x2="84" y2="88" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8CE38" />
          <stop offset="55%" stopColor="#E7A400" />
          <stop offset="100%" stopColor="#C98A00" />
        </linearGradient>
      </defs>
      <ellipse cx="50" cy="92" rx="25" ry="3.8" fill="rgba(20,21,25,0.1)" />
      <circle cx="50" cy="48" r="37" fill={`url(#${uid}-oro)`} stroke="#141519" strokeWidth="2.2" />
      <circle cx="50" cy="48" r="30.5" fill="none" stroke="#141519" strokeWidth="1.1" strokeDasharray="2.5 3.5" opacity="0.28" />
      <path d="M26 28 A30 30 0 0 1 68 22" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" opacity="0.45" fill="none" />
      <MarcaCF barra="#141519" flecha="#141519" opacity={0.95} />
    </svg>
  )
}
