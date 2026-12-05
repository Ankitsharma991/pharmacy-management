import type { SelectHTMLAttributes } from 'react'
import { useBranchOptions, useCategories, useMedicineOptions } from '../../hooks/useReferenceData'

// Dropdowns backed by live API data. `value` is the id as a string ('' = none).

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> & {
  placeholder?: string
}

export function BranchSelect({ placeholder = 'All branches', ...props }: SelectProps) {
  const { data, isLoading } = useBranchOptions()
  return (
    <select className="input" {...props}>
      <option value="">{isLoading ? 'Loading…' : placeholder}</option>
      {data?.map((branch) => (
        <option key={branch.id} value={branch.id} disabled={!branch.is_active}>
          {branch.name} ({branch.code}){branch.is_active ? '' : ' – inactive'}
        </option>
      ))}
    </select>
  )
}

export function CategorySelect({ placeholder = 'All categories', ...props }: SelectProps) {
  const { data, isLoading } = useCategories()
  return (
    <select className="input" {...props}>
      <option value="">{isLoading ? 'Loading…' : placeholder}</option>
      {data?.map((category) => (
        <option key={category.id} value={category.id}>
          {category.name}
        </option>
      ))}
    </select>
  )
}

export function MedicineSelect({
  placeholder = 'All medicines',
  activeOnly = true,
  ...props
}: SelectProps & { activeOnly?: boolean }) {
  const { data, isLoading } = useMedicineOptions(activeOnly)
  return (
    <select className="input" {...props}>
      <option value="">{isLoading ? 'Loading…' : placeholder}</option>
      {data?.map((medicine) => (
        <option key={medicine.id} value={medicine.id}>
          {medicine.name}
        </option>
      ))}
    </select>
  )
}
