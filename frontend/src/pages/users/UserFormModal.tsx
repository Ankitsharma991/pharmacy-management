import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { splitFormErrors } from '../../api/errors'
import { usersApi } from '../../api/users'
import { Button } from '../../components/common/Button'
import { Modal } from '../../components/common/Modal'
import { Alert } from '../../components/common/States'
import { Field } from '../../components/forms/Field'
import { BranchSelect } from '../../components/forms/selects'
import { useCurrentUser } from '../../hooks/useAuth'
import { useToast } from '../../hooks/useToast'
import type { Role, User, UserPayload } from '../../types/api'
import { ROLE_LABELS, isSuperAdmin } from '../../utils/roles'

const FIELDS = ['username', 'first_name', 'last_name', 'email', 'role', 'branch', 'password'] as const
type FormValues = Record<(typeof FIELDS)[number], string>

export function UserFormModal({ user, onClose }: { user?: User; onClose: () => void }) {
  const actor = useCurrentUser()
  const queryClient = useQueryClient()
  const toast = useToast()
  const isEdit = !!user
  // Branch admins may only manage STAFF accounts in their own branch (enforced by the backend too).
  const actorIsSuper = isSuperAdmin(actor)
  const roleOptions: Role[] = actorIsSuper ? ['STAFF', 'BRANCH_ADMIN', 'SUPER_ADMIN'] : ['STAFF']

  const [values, setValues] = useState<FormValues>({
    username: user?.username ?? '',
    first_name: user?.first_name ?? '',
    last_name: user?.last_name ?? '',
    email: user?.email ?? '',
    role: user?.role ?? 'STAFF',
    branch: user?.branch ? String(user.branch) : '',
    password: '',
  })
  const [clientErrors, setClientErrors] = useState<Partial<FormValues>>({})

  const mutation = useMutation({
    mutationFn: (payload: UserPayload) => (user ? usersApi.update(user.id, payload) : usersApi.create(payload)),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      toast.success(isEdit ? `${saved.username} updated.` : `User ${saved.username} created.`)
      onClose()
    },
  })

  const { fieldErrors, formError } = splitFormErrors(mutation.error, FIELDS)
  const errorFor = (field: keyof FormValues) => clientErrors[field] ?? fieldErrors[field]
  const set = (field: keyof FormValues) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [field]: event.target.value }))

  const needsBranch = values.role !== 'SUPER_ADMIN'

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const errors: Partial<FormValues> = {}
    if (!values.username.trim()) errors.username = 'Username is required.'
    if (values.email && !/^\S+@\S+\.\S+$/.test(values.email)) errors.email = 'Enter a valid email address.'
    if (actorIsSuper && needsBranch && !values.branch) errors.branch = 'This role needs a branch.'
    if (!isEdit && values.password.length < 8) errors.password = 'Use at least 8 characters.'
    setClientErrors(errors)
    if (Object.keys(errors).length) return

    const payload: UserPayload = {
      username: values.username.trim(),
      first_name: values.first_name.trim(),
      last_name: values.last_name.trim(),
      email: values.email.trim(),
      role: values.role as Role,
    }
    if (actorIsSuper) payload.branch = needsBranch ? Number(values.branch) : null
    if (!isEdit) payload.password = values.password
    mutation.mutate(payload)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? 'Edit user' : 'New user'}
      footer={
        <>
          <Button onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="user-form" variant="primary" loading={mutation.isPending}>
            {isEdit ? 'Save changes' : 'Create user'}
          </Button>
        </>
      }
    >
      <form id="user-form" onSubmit={handleSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
        {formError && (
          <div className="sm:col-span-2">
            <Alert>{formError}</Alert>
          </div>
        )}
        <Field label="Username" htmlFor="u-username" required error={errorFor('username')}>
          <input id="u-username" className="input" autoComplete="off" autoFocus value={values.username} onChange={set('username')} />
        </Field>
        <Field label="Email" htmlFor="u-email" error={errorFor('email')}>
          <input id="u-email" type="email" className="input" value={values.email} onChange={set('email')} />
        </Field>
        <Field label="First name" htmlFor="u-first" error={errorFor('first_name')}>
          <input id="u-first" className="input" value={values.first_name} onChange={set('first_name')} />
        </Field>
        <Field label="Last name" htmlFor="u-last" error={errorFor('last_name')}>
          <input id="u-last" className="input" value={values.last_name} onChange={set('last_name')} />
        </Field>
        <Field
          label="Role"
          htmlFor="u-role"
          required
          error={errorFor('role')}
          hint={actorIsSuper ? undefined : 'Branch admins can create staff accounts only.'}
        >
          <select id="u-role" className="input" value={values.role} onChange={set('role')} disabled={!actorIsSuper}>
            {roleOptions.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Branch" htmlFor="u-branch" required={needsBranch} error={errorFor('branch')}>
          {actorIsSuper ? (
            needsBranch ? (
              <BranchSelect id="u-branch" placeholder="Select branch" value={values.branch} onChange={set('branch')} />
            ) : (
              <input id="u-branch" className="input" value="All branches" disabled />
            )
          ) : (
            <input id="u-branch" className="input" value={actor.branch_name ?? ''} disabled />
          )}
        </Field>
        {!isEdit && (
          <Field
            label="Password"
            htmlFor="u-password"
            required
            error={errorFor('password')}
            hint="At least 8 characters, not too common or similar to the username."
            className="sm:col-span-2"
          >
            <input
              id="u-password"
              type="password"
              className="input"
              autoComplete="new-password"
              value={values.password}
              onChange={set('password')}
            />
          </Field>
        )}
      </form>
    </Modal>
  )
}
