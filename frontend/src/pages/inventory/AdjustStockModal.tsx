import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Minus, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { splitFormErrors } from '../../api/errors'
import { inventoryApi } from '../../api/inventory'
import { Button } from '../../components/common/Button'
import { Modal } from '../../components/common/Modal'
import { Alert } from '../../components/common/States'
import { Field } from '../../components/forms/Field'
import { useToast } from '../../hooks/useToast'
import type { Batch, StockAdjustmentPayload } from '../../types/api'
import { formatDate } from '../../utils/format'

const FIELDS = ['quantity_change', 'remarks'] as const

export function AdjustStockModal({ batch, onClose }: { batch: Batch; onClose: () => void }) {
  const queryClient = useQueryClient()
  const toast = useToast()

  const [direction, setDirection] = useState<'remove' | 'add'>('remove')
  const [amount, setAmount] = useState('')
  const [remarks, setRemarks] = useState('')
  const [clientErrors, setClientErrors] = useState<{ quantity_change?: string; remarks?: string }>({})

  const mutation = useMutation({
    mutationFn: (payload: StockAdjustmentPayload) => inventoryApi.adjust(payload),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['movements'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success(`Batch ${updated.batch_number} adjusted to ${updated.quantity} units.`)
      onClose()
    },
  })

  const quantity = Number(amount)
  const validAmount = Number.isInteger(quantity) && quantity > 0
  const change = direction === 'add' ? quantity : -quantity
  const preview = validAmount ? batch.quantity + change : null

  const { fieldErrors, formError } = splitFormErrors(mutation.error, FIELDS)
  const quantityError = clientErrors.quantity_change ?? fieldErrors.quantity_change
  const remarksError = clientErrors.remarks ?? fieldErrors.remarks

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const errors: typeof clientErrors = {}
    if (!validAmount) errors.quantity_change = 'Enter a whole number of at least 1.'
    else if (preview !== null && preview < 0) errors.quantity_change = `Only ${batch.quantity} units are in this batch.`
    if (!remarks.trim()) errors.remarks = 'Give a reason so the change can be traced later.'
    setClientErrors(errors)
    if (Object.keys(errors).length) return

    mutation.mutate({ batch: batch.id, quantity_change: change, remarks: remarks.trim() })
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Adjust stock"
      description="For damage, count corrections or returns to supplier. Every adjustment is recorded."
      footer={
        <>
          <Button onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="adjust-form" variant="primary" loading={mutation.isPending}>
            Save adjustment
          </Button>
        </>
      }
    >
      <div className="mb-4 grid grid-cols-3 gap-3 rounded-md bg-slate-50 p-3 text-xs">
        <div>
          <p className="text-slate-500">Medicine</p>
          <p className="mt-0.5 font-medium text-navy">{batch.medicine_name}</p>
        </div>
        <div>
          <p className="text-slate-500">Batch · Expiry</p>
          <p className="mt-0.5 font-medium text-navy">
            {batch.batch_number} · {formatDate(batch.expiry_date)}
          </p>
        </div>
        <div>
          <p className="text-slate-500">Current quantity</p>
          <p className="mt-0.5 font-medium text-navy">{batch.quantity}</p>
        </div>
      </div>

      <form id="adjust-form" onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError && <Alert>{formError}</Alert>}

        <div className="flex gap-3">
          <div className="inline-flex rounded-md border border-slate-300 p-0.5" role="radiogroup" aria-label="Direction">
            {(['remove', 'add'] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={direction === option}
                onClick={() => setDirection(option)}
                className={`flex items-center gap-1 rounded px-3 py-1.5 text-sm ${
                  direction === option ? 'bg-navy text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {option === 'remove' ? <Minus className="size-3.5" /> : <Plus className="size-3.5" />}
                {option === 'remove' ? 'Remove' : 'Add'}
              </button>
            ))}
          </div>
          <Field label="Units" htmlFor="adj-amount" error={quantityError} className="flex-1">
            <input
              id="adj-amount"
              type="number"
              min="1"
              step="1"
              className="input"
              autoFocus
              value={amount}
              aria-invalid={!!quantityError}
              onChange={(event) => setAmount(event.target.value)}
            />
          </Field>
        </div>

        <Field label="Reason" htmlFor="adj-remarks" required error={remarksError}>
          <input
            id="adj-remarks"
            className="input"
            placeholder="e.g. Damaged strips found during count"
            value={remarks}
            aria-invalid={!!remarksError}
            onChange={(event) => setRemarks(event.target.value)}
          />
        </Field>

        {preview !== null && (
          <p className={`text-sm ${preview < 0 ? 'text-red-600' : 'text-slate-600'}`}>
            New quantity: <strong>{batch.quantity}</strong> → <strong>{preview}</strong>
          </p>
        )}
      </form>
    </Modal>
  )
}
