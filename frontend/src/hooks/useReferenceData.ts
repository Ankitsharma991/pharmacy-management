import { useQuery } from '@tanstack/react-query'
import { branchesApi } from '../api/branches'
import { categoriesApi, medicinesApi } from '../api/medicines'

// Small lookup lists used by filters and forms across several pages.

export function useCategories() {
  return useQuery({ queryKey: ['categories'], queryFn: categoriesApi.list })
}

export function useMedicineOptions(activeOnly = true) {
  return useQuery({
    queryKey: ['medicines', 'options', activeOnly],
    queryFn: () => medicinesApi.all(activeOnly ? { is_active: true } : {}),
    staleTime: 60_000,
  })
}

export function useBranchOptions(enabled = true) {
  return useQuery({
    queryKey: ['branches', 'options'],
    queryFn: () => branchesApi.all(),
    enabled,
    staleTime: 60_000,
  })
}
