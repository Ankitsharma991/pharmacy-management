import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { branchesApi } from '../../api/branches'
import { splitFormErrors } from '../../api/errors'
import { Button } from '../../components/common/Button'
import { Modal } from '../../components/common/Modal'
import { Alert } from '../../components/common/States'
import { Field } from '../../components/forms/Field'
import { useToast } from '../../hooks/useToast'
import type { Branch, BranchPayload } from '../../types/api'

const FIELDS = ['name', 'code', 'address', 'contact_number'] as const
type FormValues = Record<(typeof FIELDS)[number], string>

export function BranchFormModal({ branch, onClose }: { branch?: Branch; onClose: () => void }) {
  const queryClient = useQueryClient()
  const toast = useToast()

  const [values, setValues] = useState<FormValues>({
    name: branch?.name ?? '',
    code: branch?.code ?? '',
    address: branch?.address ?? '',
    contact_number: branch?.contact_number ?? '',
  })
  const [clientErrors, setClientErrors] = useState<Partial<FormValues>>({})

  const mutation = useMutation({
    mutationFn: (payload: BranchPayload) => (branch ? branchesApi.update(branch.id, payload) : branchesApi.create(payload)),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['branches'] })
      toast.success(branch ? `${saved.name} updated.` : `Branch ${saved.name} created.`)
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
    for (const field of FIELDS) {
      if (!values[field].trim()) errors[field] = 'This field is required.'
    }
    setClientErrors(errors)
    if (Object.keys(errors).length) return

    mutation.mutate({
      name: values.name.trim(),
      code: values.code.trim().toUpperCase(),
      address: values.address.trim(),
      contact_number: values.contact_number.trim(),
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={branch ? 'Edit branch' : 'New branch'}
      footer={
        <>
          <Button onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="branch-form" variant="primary" loading={mutation.isPending}>
            {branch ? 'Save changes' : 'Create branch'}
          </Button>
        </>
      }
    >
      <form id="branch-form" onSubmit={handleSubmit} noValidate className="grid gap-4 sm:grid-cols-3">
        {formError && (
          <div className="sm:col-span-3">
            <Alert>{formError}</Alert>
          </div>
        )}
        <Field label="Branch name" htmlFor="br-name" required error={errorFor('name')} className="sm:col-span-2">
          <input id="br-name" className="input" autoFocus value={values.name} onChange={set('name')} />
        </Field>
        <Field label="Code" htmlFor="br-code" required error={errorFor('code')} hint="Unique, e.g. KTM01">
          <input id="br-code" className="input uppercase" maxLength={20} value={values.code} onChange={set('code')} />
        </Field>
        <Field label="Contact number" htmlFor="br-phone" required error={errorFor('contact_number')} className="sm:col-span-3">
          <input id="br-phone" className="input" type="tel" maxLength={20} value={values.contact_number} onChange={set('contact_number')} />
        </Field>
        <Field label="Address" htmlFor="br-address" required error={errorFor('address')} className="sm:col-span-3">
          <textarea id="br-address" className="input" rows={2} value={values.address} onChange={set('address')} />
        </Field>
      </form>
    </Modal>
  )
}
