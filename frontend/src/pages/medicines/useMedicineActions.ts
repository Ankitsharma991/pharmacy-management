import { useMutation, useQueryClient } from '@tanstack/react-query'
import { getErrorMessage } from '../../api/errors'
import { medicinesApi } from '../../api/medicines'
import { useToast } from '../../hooks/useToast'
import type { Medicine } from '../../types/api'

/** Activate / deactivate / delete, shared by the list and detail pages. */
export function useMedicineActions() {
  const queryClient = useQueryClient()
  const toast = useToast()

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['medicines'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const setActive = useMutation({
    mutationFn: ({ medicine, active }: { medicine: Medicine; active: boolean }) =>
      medicinesApi.update(medicine.id, { is_active: active }),
    onSuccess: (saved) => {
      invalidate()
      toast.success(`${saved.name} ${saved.is_active ? 'activated' : 'deactivated'}.`)
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  })

  const remove = useMutation({
    mutationFn: (medicine: Medicine) => medicinesApi.remove(medicine.id),
    onSuccess: ({ deactivated }, medicine) => {
      invalidate()
      toast.success(
        deactivated
          ? `${medicine.name} has stock or sales history, so it was deactivated instead of deleted.`
          : `${medicine.name} deleted.`,
      )
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  })

  return { setActive, remove }
}
