import { useMutation, useQueryClient } from '@tanstack/react-query'
import { branchesApi } from '../../api/branches'
import { getErrorMessage } from '../../api/errors'
import { useToast } from '../../hooks/useToast'
import type { Branch } from '../../types/api'

export function useBranchStatus() {
  const queryClient = useQueryClient()
  const toast = useToast()

  return useMutation({
    mutationFn: ({ branch, active }: { branch: Branch; active: boolean }) =>
      branchesApi.update(branch.id, { is_active: active }),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['branches'] })
      toast.success(`${saved.name} ${saved.is_active ? 'activated' : 'deactivated'}.`)
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  })
}
