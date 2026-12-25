'use client'
// components/ui/AiTipBanner.jsx — Reusable AI tip banner for any page

import { useState, useEffect } from 'react'

export default function AiTipBanner({ tip, pageKey }) {
  const [dismissed, setDismissed] = useState(false)

  // Reset dismiss when tip changes
  useEffect(() => { setDismissed(false) }, [tip])

  // Check sessionStorage for dismiss state
  useEffect(() => {
    if (pageKey && typeof window !== 'undefined') {
      const key = `ai-tip-dismiss-${pageKey}`
      if (sessionStorage.getItem(key) === tip) setDismissed(true)
    }
  }, [tip, pageKey])

  if (!tip || dismissed) return null

  const handleDismiss = () => {
    setDismissed(true)
    if (pageKey && typeof window !== 'undefined') {
      sessionStorage.setItem(`ai-tip-dismiss-${pageKey}`, tip)
    }
  }

  return (
    <div
      className="rounded-[14px] px-4 py-3 flex items-start gap-3"
      style={{
        background: 'var(--cf-gold-tint)',
        border: '1px solid var(--cf-gold-border)',
      }}
    >
      <span
        className="w-6 h-6 rounded-[8px] flex items-center justify-center shrink-0 mt-0.5"
        style={{ background: 'var(--cf-ink)', color: 'var(--cf-gold)' }}
      >
        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2 L13.5 10.5 L22 12 L13.5 13.5 L12 22 L10.5 13.5 L2 12 L10.5 10.5 Z" />
        </svg>
      </span>
      <p className="text-[13px] flex-1 leading-snug font-medium" style={{ color: 'var(--cf-ink)' }}>
        {tip}
      </p>
      <button
        type="button"
        onClick={handleDismiss}
        className="shrink-0 w-6 h-6 flex items-center justify-center rounded-[8px] transition-colors"
        style={{ color: 'var(--cf-ink-3)' }}
        aria-label="Cerrar tip"
      >
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  )
}
