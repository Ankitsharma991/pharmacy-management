import { useQuery } from '@tanstack/react-query'
import { Loader2, Plus } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { medicinesApi } from '../../api/medicines'
import { SearchInput } from '../../components/forms/SearchInput'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import type { Medicine } from '../../types/api'
import { formatMoney } from '../../utils/format'

interface Props {
  disabled?: boolean
  onPick: (medicine: Medicine) => void
}

export function MedicinePicker({ disabled, onPick }: Props) {
  const [term, setTerm] = useState('')
  const debounced = useDebouncedValue(term.trim(), 250)

  const results = useQuery({
    queryKey: ['medicines', 'picker', debounced],
    queryFn: () => medicinesApi.list({ search: debounced, is_active: true }),
    enabled: debounced.length > 0,
  })

  function pick(medicine: Medicine) {
    onPick(medicine)
    setTerm('')
  }

  function handleKeyDown(event: KeyboardEvent) {
    const first = results.data?.results[0]
    if (event.key === 'Enter' && first) {
      event.preventDefault()
      pick(first)
    }
    if (event.key === 'Escape') setTerm('')
  }

  const showResults = term.trim().length > 0

  return (
    <div className="relative" onKeyDown={handleKeyDown}>
      <fieldset disabled={disabled}>
        <SearchInput
          value={term}
          onChange={setTerm}
          label="Find medicine"
          placeholder={disabled ? 'Select a branch first' : 'Search medicine to add (Enter adds the first match)'}
        />
      </fieldset>

      {showResults && (
        <div className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-md border border-slate-200 bg-white shadow-lg">
          {(results.isLoading || debounced !== term.trim()) && (
            <p className="flex items-center gap-2 px-3 py-2 text-slate-500">
              <Loader2 className="size-4 animate-spin" /> Searching…
            </p>
          )}
          {results.error && <p className="px-3 py-2 text-red-600">Search failed. Try again.</p>}
          {results.data?.results.length === 0 && debounced === term.trim() && (
            <p className="px-3 py-2 text-slate-500">No active medicine matches “{term}”.</p>
          )}
          <ul>
            {results.data?.results.map((medicine) => (
              <li key={medicine.id}>
                <button
                  type="button"
                  onClick={() => pick(medicine)}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-accent-soft"
                >
                  <Plus className="size-4 text-slate-400" />
                  <span className="flex-1">
                    <span className="text-navy">{medicine.name}</span>
                    {medicine.generic_name && <span className="ml-1.5 text-xs text-slate-500">{medicine.generic_name}</span>}
                  </span>
                  <span className="text-xs text-slate-500">{formatMoney(medicine.selling_price)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
