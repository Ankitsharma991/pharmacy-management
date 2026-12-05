import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, Pencil, Plus, Tags, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { getErrorMessage } from '../../api/errors'
import { categoriesApi } from '../../api/medicines'
import { Button } from '../../components/common/Button'
import { Modal } from '../../components/common/Modal'
import { Alert, EmptyState, ErrorState, LoadingState } from '../../components/common/States'
import { useCategories } from '../../hooks/useReferenceData'
import { useToast } from '../../hooks/useToast'

export function CategoriesModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const categories = useCategories()

  const [newName, setNewName] = useState('')
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null)

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['categories'] })
    queryClient.invalidateQueries({ queryKey: ['medicines'] })
  }

  const create = useMutation({
    mutationFn: (name: string) => categoriesApi.create({ name }),
    onSuccess: (category) => {
      refresh()
      setNewName('')
      toast.success(`Category "${category.name}" added.`)
    },
  })

  const rename = useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) => categoriesApi.update(id, { name }),
    onSuccess: () => {
      refresh()
      setEditing(null)
    },
  })

  function handleCreate(event: FormEvent) {
    event.preventDefault()
    if (newName.trim()) create.mutate(newName.trim())
  }

  const error = create.error ?? rename.error

  return (
    <Modal open onClose={onClose} title="Medicine categories" size="sm">
      <form onSubmit={handleCreate} className="mb-4 flex gap-2">
        <label htmlFor="new-category" className="sr-only">
          New category name
        </label>
        <input
          id="new-category"
          className="input"
          placeholder="New category name"
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
        />
        <Button type="submit" variant="primary" icon={Plus} loading={create.isPending} disabled={!newName.trim()}>
          Add
        </Button>
      </form>

      {!!error && (
        <div className="mb-3">
          <Alert>{getErrorMessage(error)}</Alert>
        </div>
      )}

      {categories.isLoading && <LoadingState />}
      {categories.error && <ErrorState error={categories.error} onRetry={() => categories.refetch()} />}
      {categories.data?.length === 0 && <EmptyState icon={Tags} title="No categories yet" />}

      {!!categories.data?.length && (
        <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200">
          {categories.data.map((category) => (
            <li key={category.id} className="flex items-center gap-2 px-3 py-1.5">
              {editing?.id === category.id ? (
                <>
                  <input
                    aria-label="Category name"
                    className="input py-1"
                    autoFocus
                    value={editing.name}
                    onChange={(event) => setEditing({ ...editing, name: event.target.value })}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Check}
                    aria-label="Save"
                    loading={rename.isPending}
                    disabled={!editing.name.trim()}
                    onClick={() => rename.mutate({ id: editing.id, name: editing.name.trim() })}
                  />
                  <Button size="sm" variant="ghost" icon={X} aria-label="Cancel" onClick={() => setEditing(null)} />
                </>
              ) : (
                <>
                  <span className="flex-1">{category.name}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Pencil}
                    aria-label={`Rename ${category.name}`}
                    onClick={() => setEditing({ id: category.id, name: category.name })}
                  />
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
