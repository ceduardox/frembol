import { describe, expect, it } from 'vitest'
import { updateServiceSchema } from '@/features/vehicles/Schema/serviceSchema'

describe('service O.T. number', () => {
  it('accepts letters and numbers in the editable otNumber field', () => {
    const parsed = updateServiceSchema.parse({ id: 'sr-1', otNumber: 'OT-2026-ABC 123' })
    expect(parsed.otNumber).toBe('OT-2026-ABC 123')
  })

  it('allows clearing the otNumber with an empty string', () => {
    const parsed = updateServiceSchema.parse({ id: 'sr-1', otNumber: '' })
    expect(parsed.otNumber).toBe('')
  })

  it('keeps otNumber out when the save did not touch it', () => {
    const parsed = updateServiceSchema.parse({ id: 'sr-1', invoiceNumber: '2026-1001' })
    expect(parsed.otNumber).toBeUndefined()
  })
})
