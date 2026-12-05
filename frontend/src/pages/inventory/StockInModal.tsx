import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { splitFormErrors } from '../../api/errors'
import { inventoryApi } from '../../api/inventory'
import { Button } from '../../components/common/Button'
import { Modal } from '../../components/common/Modal'
import { Alert } from '../../components/common/States'
import { Field } from '../../components/forms/Field'
import { BranchSelect, MedicineSelect } from '../../components/forms/selects'
import { useCurrentUser } from '../../hooks/useAuth'
import { useToast } from '../../hooks/useToast'
import type { StockInPayload } from '../../types/api'
import { addDays, toISODate } from '../../utils/format'
import { isSuperAdmin } from '../../utils/roles'

const FIELDS = [
  'branch',
  'medicine',
  'batch_number',
  'expiry_date',
  'quantity',
  'purchase_price',
  'selling_price',
  'remarks',
] as const
type FormValues = Record<(typeof FIELDS)[number], string>

export function StockInModal({ onClose }: { onClose: () => void }) {
  const user = useCurrentUser()
  const queryClient = useQueryClient()
  const toast = useToast()
  const chooseBranch = isSuperAdmin(user)

  const [values, setValues] = useState<FormValues>({
    branch: '',
    medicine: '',
    batch_number: '',
    expiry_date: '',
    quantity: '',
    purchase_price: '',
    selling_price: '',
    remarks: '',
  })
  const [clientErrors, setClientErrors] = useState<Partial<FormValues>>({})

  const mutation = useMutation({
    mutationFn: (payload: StockInPayload) => inventoryApi.stockIn(payload),
    onSuccess: (batch) => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['movements'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success(`Stock added. Batch ${batch.batch_number} now has ${batch.quantity} units.`)
      onClose()
    },
  })

  const { fieldErrors, formError } = splitFormErrors(mutation.error, FIELDS)
  const errorFor = (field: keyof FormValues) => clientErrors[field] ?? fieldErrors[field]
  const set = (field: keyof FormValues) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [field]: event.target.value }))

  const [tomorrow] = useState(() => toISODate(addDays(new Date(), 1)))

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const errors: Partial<FormValues> = {}
    if (chooseBranch && !values.branch) errors.branch = 'Choose the branch receiving the stock.'
    if (!values.medicine) errors.medicine = 'Choose a medicine.'
    if (!values.batch_number.trim()) errors.batch_number = 'Batch number is required.'
    if (!values.expiry_date) errors.expiry_date = 'Expiry date is required.'
    else if (values.expiry_date < tomorrow) errors.expiry_date = 'Expired stock cannot be added.'
    const quantity = Number(values.quantity)
    if (!Number.isInteger(quantity) || quantity < 1) errors.quantity = 'Enter a whole number of at least 1.'
    if (values.purchase_price !== '' && !(Number(values.purchase_price) >= 0)) {
      errors.purchase_price = 'Enter a price of 0 or more.'
    }
    if (values.selling_price !== '' && !(Number(values.selling_price) > 0)) {
      errors.selling_price = 'Enter a price greater than 0, or leave it empty.'
    }
    setClientErrors(errors)
    if (Object.keys(errors).length) return

    mutation.mutate({
      branch: chooseBranch ? Number(values.branch) : undefined,
      medicine: Number(values.medicine),
      batch_number: values.batch_number.trim(),
      expiry_date: values.expiry_date,
      quantity,
      purchase_price: values.purchase_price !== '' ? Number(values.purchase_price).toFixed(2) : undefined,
      selling_price: values.selling_price ? Number(values.selling_price).toFixed(2) : undefined,
      remarks: values.remarks.trim(),
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Add stock"
      description={
        chooseBranch
          ? 'Receive a batch into a branch. An existing batch number is topped up.'
          : `Receive a batch into ${user.branch_name}. An existing batch number is topped up.`
      }
      footer={
        <>
          <Button onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="stock-in-form" variant="primary" loading={mutation.isPending}>
            Add stock
          </Button>
        </>
      }
    >
      <form id="stock-in-form" onSubmit={handleSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
        {formError && (
          <div className="sm:col-span-2">
            <Alert>{formError}</Alert>
          </div>
        )}
        {chooseBranch && (
          <Field label="Branch" htmlFor="si-branch" required error={errorFor('branch')} className="sm:col-span-2">
            <BranchSelect id="si-branch" placeholder="Select branch" value={values.branch} onChange={set('branch')} />
          </Field>
        )}
        <Field label="Medicine" htmlFor="si-medicine" required error={errorFor('medicine')} className="sm:col-span-2">
          <MedicineSelect id="si-medicine" placeholder="Select medicine" value={values.medicine} onChange={set('medicine')} />
        </Field>
        <Field label="Batch number" htmlFor="si-batch" required error={errorFor('batch_number')}>
          <input id="si-batch" className="input uppercase" value={values.batch_number} onChange={set('batch_number')} />
        </Field>
        <Field label="Expiry date" htmlFor="si-expiry" required error={errorFor('expiry_date')}>
          <input id="si-expiry" type="date" className="input" min={tomorrow} value={values.expiry_date} onChange={set('expiry_date')} />
        </Field>
        <Field label="Quantity" htmlFor="si-qty" required error={errorFor('quantity')}>
          <input id="si-qty" type="number" min="1" step="1" className="input" value={values.quantity} onChange={set('quantity')} />
        </Field>
        <Field label="Purchase price" htmlFor="si-purchase" error={errorFor('purchase_price')} hint="Per unit, optional">
          <input id="si-purchase" type="number" min="0" step="0.01" className="input" value={values.purchase_price} onChange={set('purchase_price')} />
        </Field>
        <Field
          label="Selling price override"
          htmlFor="si-selling"
          error={errorFor('selling_price')}
          hint="Leave empty to use the medicine's price"
          className="sm:col-span-2"
        >
          <input id="si-selling" type="number" min="0.01" step="0.01" className="input" value={values.selling_price} onChange={set('selling_price')} />
        </Field>
        <Field label="Remarks" htmlFor="si-remarks" error={errorFor('remarks')} className="sm:col-span-2">
          <input id="si-remarks" className="input" placeholder="e.g. Supplier invoice #" value={values.remarks} onChange={set('remarks')} />
        </Field>
      </form>
    </Modal>
  )
}
