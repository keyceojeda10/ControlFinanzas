'use client'

import { useState } from 'react'
import { useCabecera } from '@/components/armazon/Armazon'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import MoneyInput from '@/components/ui/MoneyInput'

const ATAJOS_PCT = [20, 30, 50, 100]

export default function NuevoSocioPage() {
  useCabecera({ titulo: 'Nuevo socio' })

  const router = useRouter()
  const { esOwner, loading: authLoading } = useAuth()
  const [form, setForm] = useState({
    nombre: '',
    cedula: '',
    telefono: '',
    notas: '',
    porcentajeDefault: '',
    aporteInicial: '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleChange = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.nombre.trim()) return setError('El nombre es obligatorio')

    setLoading(true)
    setError('')
    try {
      const payload = {
        nombre: form.nombre.trim(),
        cedula: form.cedula.trim() || undefined,
        telefono: form.telefono.trim() || undefined,
        notas: form.notas.trim() || undefined,
        ...(form.porcentajeDefault !== '' && { porcentajeDefault: Number(form.porcentajeDefault) }),
      }
      const res = await fetch('/api/socios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error al crear socio')

      // Si indicó capital inicial, se registra por el flujo único de aportes.
      const montoInicial = Number(form.aporteInicial) || 0
      if (montoInicial > 0 && data?.id) {
        await fetch(`/api/socios/${data.id}/aportes`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tipo: 'aporte', monto: montoInicial, nota: 'Aporte inicial' }),
        })
      }

      router.push('/socios')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  if (authLoading) return null

  if (!esOwner) {
    return (
      <div className="p-4 text-center" style={{ color: 'var(--cf-ink-3)' }}>
        No tienes acceso.
      </div>
    )
  }

  return (
    <div className="pb-28 max-w-xl mx-auto">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div
          className="rounded-[20px] p-4 space-y-4"
          style={{ background: 'var(--cf-card)', border: '1px solid var(--cf-border)' }}
        >
          <Input
            label="Nombre completo"
            value={form.nombre}
            onChange={handleChange('nombre')}
            placeholder="Ej: Andrés Gómez"
            required
          />
          <Input
            label="WhatsApp / Teléfono"
            value={form.telefono}
            onChange={handleChange('telefono')}
            placeholder="Para mandarle su estado de cuenta (opcional)"
          />
          <Input
            label="Cédula"
            value={form.cedula}
            onChange={handleChange('cedula')}
            placeholder="Número de cédula (opcional)"
          />

          {/* % habitual al asignar préstamos */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
                % habitual de intereses (opcional)
              </label>
              {form.porcentajeDefault !== '' && (
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, porcentajeDefault: '' }))}
                  className="text-[12px] font-semibold"
                  style={{ color: 'var(--cf-ink-3)' }}
                >
                  Limpiar
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {ATAJOS_PCT.map((v) => {
                const activa = form.porcentajeDefault !== '' && Math.abs(Number(form.porcentajeDefault) - v) < 0.05
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, porcentajeDefault: String(v) }))}
                    style={{
                      flex: 1, height: 38, borderRadius: 10, cursor: 'pointer',
                      font: 'inherit', fontSize: 12, fontWeight: 700,
                      background: activa ? '#141519' : 'var(--cf-surface)',
                      color: activa ? '#F5C518' : 'var(--cf-ink-2)',
                      border: activa ? '1px solid #141519' : '1px solid var(--cf-border)',
                    }}
                  >
                    {v}%
                  </button>
                )
              })}
              <input
                type="number"
                inputMode="decimal"
                min="1"
                max="100"
                step="any"
                value={form.porcentajeDefault}
                onChange={handleChange('porcentajeDefault')}
                placeholder="%"
                className="w-16 h-[38px] px-2 rounded-[10px] text-center text-xs font-bold cf-num"
                style={{ background: 'var(--cf-surface)', border: '1px solid var(--cf-border)', color: 'var(--cf-ink)' }}
              />
            </div>
            <p className="text-[12px] leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
              Se pre-llena automáticamente cuando le asignas un préstamo nuevo (siempre puedes cambiarlo en cada crédito).
            </p>
          </div>

          {/* Aporte inicial opcional */}
          <div
            className="rounded-[16px] p-3.5 space-y-2"
            style={{
              background: 'color-mix(in srgb, var(--cf-gold) 10%, var(--cf-card))',
              border: '1px solid color-mix(in srgb, var(--cf-gold-dark) 30%, var(--cf-border))',
            }}
          >
            <MoneyInput
              label="¿Cuánto capital pone hoy? (opcional)"
              value={form.aporteInicial}
              onChange={handleChange('aporteInicial')}
              placeholder="Ej: 5000000"
            />
            <p className="text-[12px] leading-snug" style={{ color: 'var(--cf-ink-3)' }}>
              Si ya entregó dinero, entra de una vez al capital del negocio y calcula su participación al instante.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-semibold" style={{ color: 'var(--cf-ink-2)' }}>
              Notas
            </label>
            <textarea
              value={form.notas}
              onChange={handleChange('notas')}
              placeholder="Acuerdo, día de liquidación u otras notas (opcional)"
              rows={3}
              className="px-3 py-2 rounded-[12px] text-sm resize-none"
              style={{
                background: 'var(--cf-surface)',
                border: '1px solid var(--cf-border)',
                color: 'var(--cf-ink)',
              }}
            />
          </div>
        </div>

        {error && (
          <div className="rounded-[12px] p-3 text-sm" style={{ background: 'color-mix(in srgb, var(--cf-red-dark) 10%, transparent)', color: 'var(--cf-red-dark)' }}>
            {error}
          </div>
        )}

        <div className="flex gap-3">
          <Button type="button" variant="secondary" onClick={() => router.back()} className="flex-1">
            Cancelar
          </Button>
          <Button type="submit" loading={loading} className="flex-1">
            Crear socio
          </Button>
        </div>
      </form>
    </div>
  )
}
