import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { splitFormErrors } from '../../api/errors'
import { medicinesApi } from '../../api/medicines'
import { Button } from '../../components/common/Button'
import { Modal } from '../../components/common/Modal'
import { Alert } from '../../components/common/States'
import { Field } from '../../components/forms/Field'
import { CategorySelect } from '../../components/forms/selects'
import { useToast } from '../../hooks/useToast'
import type { Medicine, MedicinePayload } from '../../types/api'

const FIELDS = ['name', 'generic_name', 'category', 'manufacturer', 'selling_price', 'description'] as const
type FormValues = Record<(typeof FIELDS)[number], string>

interface Props {
  medicine?: Medicine
  onClose: () => void
}

/** Mounted only while open, so the form always starts from fresh values. */
export function MedicineFormModal({ medicine, onClose }: Props) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const isEdit = !!medicine

  const [values, setValues] = useState<FormValues>({
    name: medicine?.name ?? '',
    generic_name: medicine?.generic_name ?? '',
    category: medicine ? String(medicine.category) : '',
    manufacturer: medicine?.manufacturer ?? '',
    selling_price: medicine?.selling_price ?? '',
    description: medicine?.description ?? '',
  })
  const [clientErrors, setClientErrors] = useState<Partial<FormValues>>({})

  const mutation = useMutation({
    mutationFn: (payload: MedicinePayload) =>
      medicine ? medicinesApi.update(medicine.id, payload) : medicinesApi.create(payload),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['medicines'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success(isEdit ? `${saved.name} updated.` : `${saved.name} added to the catalog.`)
      onClose()
    },
  })

  const { fieldErrors, formError } = splitFormErrors(mutation.error, FIELDS)
  const errorFor = (field: keyof FormValues) => clientErrors[field] ?? fieldErrors[field]
  const set = (field: keyof FormValues) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [field]: event.target.value }))

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const errors: Partial<FormValues> = {}
    if (!values.name.trim()) errors.name = 'Name is required.'
    if (!values.category) errors.category = 'Choose a category.'
    const price = Number(values.selling_price)
    if (values.selling_price === '' || Number.isNaN(price) || price <= 0) {
      errors.selling_price = 'Enter a price greater than 0.'
    }
    setClientErrors(errors)
    if (Object.keys(errors).length) return

    mutation.mutate({
      name: values.name.trim(),
      generic_name: values.generic_name.trim(),
      category: Number(values.category),
      manufacturer: values.manufacturer.trim(),
      selling_price: price.toFixed(2),
      description: values.description.trim(),
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? 'Edit medicine' : 'Add medicine'}
      description="The catalog is shared by all branches. Stock is added separately per branch."
      footer={
        <>
          <Button onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="medicine-form" variant="primary" loading={mutation.isPending}>
            {isEdit ? 'Save changes' : 'Add medicine'}
          </Button>
        </>
      }
    >
      <form id="medicine-form" onSubmit={handleSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
        {formError && (
          <div className="sm:col-span-2">
            <Alert>{formError}</Alert>
          </div>
        )}
        <Field label="Name" htmlFor="med-name" required error={errorFor('name')} className="sm:col-span-2">
          <input id="med-name" className="input" autoFocus value={values.name} onChange={set('name')} aria-invalid={!!errorFor('name')} />
        </Field>
        <Field label="Generic name" htmlFor="med-generic" error={errorFor('generic_name')}>
          <input id="med-generic" className="input" value={values.generic_name} onChange={set('generic_name')} />
        </Field>
        <Field label="Category" htmlFor="med-category" required error={errorFor('category')}>
          <CategorySelect
            id="med-category"
            placeholder="Select category"
            value={values.category}
            onChange={set('category')}
            aria-invalid={!!errorFor('category')}
          />
        </Field>
        <Field label="Manufacturer" htmlFor="med-manufacturer" error={errorFor('manufacturer')}>
          <input id="med-manufacturer" className="input" value={values.manufacturer} onChange={set('manufacturer')} />
        </Field>
        <Field label="Selling price" htmlFor="med-price" required error={errorFor('selling_price')} hint="Default price per unit">
          <input
            id="med-price"
            className="input"
            type="number"
            min="0.01"
            step="0.01"
            inputMode="decimal"
            value={values.selling_price}
            onChange={set('selling_price')}
            aria-invalid={!!errorFor('selling_price')}
          />
        </Field>
        <Field label="Description" htmlFor="med-description" error={errorFor('description')} className="sm:col-span-2">
          <textarea id="med-description" className="input" rows={3} value={values.description} onChange={set('description')} />
        </Field>
      </form>
    </Modal>
  )
}
