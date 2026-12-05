import { useQuery } from '@tanstack/react-query'
import { Plus, Printer } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { branchesApi } from '../../api/branches'
import { salesApi } from '../../api/sales'
import { Button } from '../../components/common/Button'
import { buttonClass } from '../../components/common/button-styles'
import { PageHeader } from '../../components/common/PageHeader'
import { ErrorState, LoadingState } from '../../components/common/States'
import { Logo } from '../../components/layout/Logo'
import { formatDate, formatDateTime, formatMoney } from '../../utils/format'

export function SaleDetailPage() {
  const id = Number(useParams().id)
  const sale = useQuery({ queryKey: ['sales', 'detail', id], queryFn: () => salesApi.get(id) })
  // Branch details are only used for the invoice header; the sale itself is enough without them.
  const branch = useQuery({
    queryKey: ['branches', 'detail', sale.data?.branch],
    queryFn: () => branchesApi.get(sale.data!.branch),
    enabled: !!sale.data,
  })

  if (sale.isLoading) return <LoadingState />
  if (sale.error || !sale.data) return <ErrorState error={sale.error} onRetry={() => sale.refetch()} />

  const invoice = sale.data

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={invoice.invoice_number}
          breadcrumbs={[{ label: 'Sales', to: '/sales' }, { label: invoice.invoice_number }]}
          actions={
            <>
              <Button icon={Printer} onClick={() => window.print()}>
                Print
              </Button>
              <Link to="/sales/new" className={buttonClass('primary')}>
                <Plus className="size-4" />
                New sale
              </Link>
            </>
          }
        />
      </div>

      <article className="card mx-auto max-w-3xl p-6 sm:p-8 print:max-w-none print:border-0 print:p-0">
        <header className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:justify-between">
          <div>
            <Logo dark />
            {branch.data && (
              <div className="mt-3 text-xs leading-relaxed text-slate-500">
                <p className="font-medium text-slate-700">{branch.data.name}</p>
                <p>{branch.data.address}</p>
                <p>Tel: {branch.data.contact_number}</p>
              </div>
            )}
          </div>
          <div className="sm:text-right">
            <p className="text-xs tracking-wider text-slate-500 uppercase">Invoice</p>
            <p className="font-mono text-base font-semibold text-navy">{invoice.invoice_number}</p>
            <p className="mt-1 text-xs text-slate-500">{formatDateTime(invoice.created_at)}</p>
          </div>
        </header>

        <dl className="grid grid-cols-2 gap-4 py-4 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-slate-500">Customer</dt>
            <dd className="mt-0.5 text-sm text-slate-800">{invoice.customer_name || 'Walk-in customer'}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Branch</dt>
            <dd className="mt-0.5 text-sm text-slate-800">{invoice.branch_code}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Billed by</dt>
            <dd className="mt-0.5 text-sm text-slate-800">{invoice.created_by_username}</dd>
          </div>
        </dl>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-y border-slate-200 text-left text-xs text-slate-500">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">#</th>
                <th scope="col" className="py-2 pr-3 font-medium">Medicine</th>
                <th scope="col" className="py-2 pr-3 font-medium">Batch · Expiry</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">Qty</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">Unit price</th>
                <th scope="col" className="py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoice.items.map((item, index) => (
                <tr key={item.id}>
                  <td className="py-2 pr-3 text-slate-400">{index + 1}</td>
                  <td className="py-2 pr-3 text-slate-800">{item.medicine_name}</td>
                  <td className="py-2 pr-3 text-xs whitespace-nowrap text-slate-500">
                    {item.batch_number} · {formatDate(item.expiry_date)}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">{item.quantity}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{formatMoney(item.unit_price)}</td>
                  <td className="py-2 text-right tabular-nums">{formatMoney(item.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="mt-4 ml-auto w-full max-w-xs space-y-1.5 border-t border-slate-200 pt-3 text-sm tabular-nums">
          <div className="flex justify-between text-slate-600">
            <dt>Subtotal</dt>
            <dd>{formatMoney(invoice.subtotal)}</dd>
          </div>
          <div className="flex justify-between text-slate-600">
            <dt>Discount</dt>
            <dd>− {formatMoney(invoice.discount)}</dd>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold text-navy">
            <dt>Total</dt>
            <dd>{formatMoney(invoice.total_amount)}</dd>
          </div>
        </dl>

        <p className="mt-8 text-center text-xs text-slate-400">Thank you. Please check medicines and expiry dates before leaving the counter.</p>
      </article>
    </>
  )
}
