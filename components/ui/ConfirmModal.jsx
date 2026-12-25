'use client'
// components/ui/ConfirmModal.jsx — Diálogo de confirmación canónico.
// Construido sobre Modal + Button (ver DESIGN.md).
// Botones táctiles de ancho parejo en móvil + señal visual del tono de la acción.

import { Modal } from './Modal'
import { Button } from './Button'

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  confirmColor = 'red', // 'red' | 'blue' | 'green'
  color,                // alias aceptado ('danger' | 'primary' | 'success')
  loading = false,
  onConfirm,
  onCancel,
  onClose,
}) {
  const cerrar = onCancel || onClose
  const variantMap = {
    red: 'danger',
    danger: 'danger',
    blue: 'primary',
    primary: 'primary',
    green: 'success',
    success: 'success',
  }
  const variant = variantMap[color || confirmColor] ?? 'danger'
  const tonoIcono = variant === 'danger'
    ? { bg: 'color-mix(in srgb, var(--cf-red-dark) 12%, transparent)', fg: 'var(--cf-red-dark)' }
    : variant === 'success'
      ? { bg: 'color-mix(in srgb, var(--cf-green-dark) 12%, transparent)', fg: 'var(--cf-green-dark)' }
      : { bg: 'color-mix(in srgb, var(--cf-gold-dark) 14%, transparent)', fg: 'var(--cf-gold-dark)' }

  return (
    <Modal open={open} onClose={cerrar} title={title} size="sm">
      <div className="space-y-5">
        {message && (
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="w-10 h-10 rounded-[12px] shrink-0 flex items-center justify-center"
              style={{ background: tonoIcono.bg, color: tonoIcono.fg }}
            >
              {variant === 'success' ? (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                </svg>
              )}
            </span>
            <p className="text-sm leading-relaxed pt-0.5" style={{ color: 'var(--cf-ink-2)' }}>
              {message}
            </p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={cerrar} className="w-full">
            {cancelLabel}
          </Button>
          <Button variant={variant} loading={loading} onClick={onConfirm} className="w-full">
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
