import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from './Button'

// Matches PAGE_SIZE in the backend settings.
export const PAGE_SIZE = 20

interface PaginationProps {
  page: number
  count: number
  onChange: (page: number) => void
}

export function Pagination({ page, count, onChange }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE))
  if (count === 0) return null

  const from = (page - 1) * PAGE_SIZE + 1
  const to = Math.min(page * PAGE_SIZE, count)

  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-2.5 text-xs text-slate-500">
      <span>
        {from}–{to} of {count}
      </span>
      {pages > 1 && (
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" icon={ChevronLeft} disabled={page <= 1} onClick={() => onChange(page - 1)}>
            Previous
          </Button>
          <span className="px-1">
            Page {page} of {pages}
          </span>
          <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>
            Next
            <ChevronRight className="size-3.5" />
          </Button>
        </div>
      )}
    </div>
  )
}
