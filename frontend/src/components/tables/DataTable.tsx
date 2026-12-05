import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { EmptyState, ErrorState, LoadingState } from '../common/States'

export interface Column<T> {
  header: string
  cell: (row: T) => ReactNode
  className?: string
  align?: 'left' | 'right'
}

interface DataTableProps<T> {
  columns: Column<T>[]
  rows: T[] | undefined
  rowKey: (row: T) => string | number
  isLoading: boolean
  error: unknown
  onRetry?: () => void
  empty: { icon: LucideIcon; title: string; message?: string; action?: ReactNode }
  footer?: ReactNode
}

export function DataTable<T>({ columns, rows, rowKey, isLoading, error, onRetry, empty, footer }: DataTableProps<T>) {
  let body: ReactNode
  if (isLoading) body = <LoadingState />
  else if (error) body = <ErrorState error={error} onRetry={onRetry} />
  else if (!rows?.length) body = <EmptyState {...empty} />

  return (
    <div className="card overflow-hidden">
      {body ?? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.header}
                    scope="col"
                    className={`px-4 py-2.5 font-medium whitespace-nowrap ${column.align === 'right' ? 'text-right' : ''}`}
                  >
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows?.map((row) => (
                <tr key={rowKey(row)} className="hover:bg-slate-50/70">
                  {columns.map((column) => (
                    <td
                      key={column.header}
                      className={`px-4 py-2.5 align-middle ${column.align === 'right' ? 'text-right tabular-nums' : ''} ${column.className ?? ''}`}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!isLoading && !error && footer}
    </div>
  )
}
