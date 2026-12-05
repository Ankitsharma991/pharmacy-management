import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query'
import { Loader2, ReceiptText, ShoppingCart, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { getErrorMessage } from '../../api/errors'
import { inventoryApi } from '../../api/inventory'
import { salesApi } from '../../api/sales'
import { Button } from '../../components/common/Button'
import { PageHeader } from '../../components/common/PageHeader'
import { Alert, EmptyState } from '../../components/common/States'
import { Field } from '../../components/forms/Field'
import { BranchSelect } from '../../components/forms/selects'
import { useCurrentUser } from '../../hooks/useAuth'
import { useToast } from '../../hooks/useToast'
import type { Medicine, SalePayload } from '../../types/api'
import { formatCents, formatMoney, toCents } from '../../utils/format'
import { isSuperAdmin } from '../../utils/roles'
import { estimateLine, newIdempotencyKey } from './estimate'
import { MedicinePicker } from './MedicinePicker'

interface CartLine {
  medicine: Medicine
  quantity: string
}

export function NewSalePage() {
  const user = useCurrentUser()
  const toast = useToast()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const chooseBranch = isSuperAdmin(user)

  const [branch, setBranch] = useState('')
  const [lines, setLines] = useState<CartLine[]>([])
  const [customerName, setCustomerName] = useState('')
  const [discount, setDiscount] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)
  // One key per checkout: a retried or double-submitted request returns the
  // same invoice instead of creating a second one.
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey)

  const branchReady = !chooseBranch || branch !== ''

  // Sellable batches per medicine at the selected branch (non-branch users are
  // scoped to their own branch by the backend).
  const availability = useQueries({
    queries: lines.map((line) => ({
      queryKey: ['inventory', 'sellable', branch, line.medicine.id],
      queryFn: () =>
        inventoryApi.all({
          medicine: line.medicine.id,
          branch: chooseBranch ? branch : undefined,
          expired: false,
          in_stock: true,
        }),
      enabled: branchReady,
    })),
  })

  const rows = lines.map((line, index) => {
    const query = availability[index]
    const quantity = Number(line.quantity)
    const estimate = query?.data ? estimateLine(query.data, quantity) : null
    const quantityValid = Number.isInteger(quantity) && quantity >= 1
    return {
      ...line,
      query,
      quantityNumber: quantity,
      estimate,
      quantityValid,
      short: estimate !== null && quantityValid && quantity > estimate.available,
    }
  })

  const subtotalCents = rows.reduce(
    (sum, row) => sum + (row.estimate && row.quantityValid && !row.short ? row.estimate.totalCents : 0),
    0,
  )
  const discountCents = discount === '' ? 0 : toCents(discount)
  const totalCents = subtotalCents - discountCents
  const stillLoading = rows.some((row) => row.query?.isLoading)

  const createSale = useMutation({
    mutationFn: (payload: SalePayload) => salesApi.create(payload, idempotencyKey),
    onSuccess: (sale) => {
      for (const key of [['sales'], ['inventory'], ['movements'], ['dashboard']]) {
        queryClient.invalidateQueries({ queryKey: key })
      }
      toast.success(`Invoice ${sale.invoice_number} created.`)
      setLines([])
      setCustomerName('')
      setDiscount('')
      setIdempotencyKey(newIdempotencyKey())
      navigate(`/sales/${sale.id}`)
    },
    onError: () => {
      // Stock may have changed under us (another counter sold it); refresh what we show.
      queryClient.invalidateQueries({ queryKey: ['inventory', 'sellable'] })
    },
  })

  function addMedicine(medicine: Medicine) {
    setValidationError(null)
    setLines((current) => {
      const existing = current.find((line) => line.medicine.id === medicine.id)
      if (!existing) return [...current, { medicine, quantity: '1' }]
      return current.map((line) =>
        line === existing ? { ...line, quantity: String((Number(line.quantity) || 0) + 1) } : line,
      )
    })
  }

  function updateQuantity(medicineId: number, quantity: string) {
    setLines((current) => current.map((line) => (line.medicine.id === medicineId ? { ...line, quantity } : line)))
  }

  function removeLine(medicineId: number) {
    setLines((current) => current.filter((line) => line.medicine.id !== medicineId))
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (createSale.isPending) return

    let problem: string | null = null
    if (!branchReady) problem = 'Select the branch this sale is for.'
    else if (rows.length === 0) problem = 'Add at least one medicine.'
    else if (rows.some((row) => !row.quantityValid)) problem = 'Every quantity must be a whole number of at least 1.'
    else if (rows.some((row) => row.short)) problem = 'Some quantities are more than the stock available.'
    else if (discount !== '' && !(Number(discount) >= 0)) problem = 'Discount must be 0 or more.'
    else if (discountCents > subtotalCents) problem = 'Discount cannot be more than the subtotal.'
    setValidationError(problem)
    if (problem) return

    createSale.mutate({
      branch: chooseBranch ? Number(branch) : undefined,
      customer_name: customerName.trim(),
      discount: discountCents ? (discountCents / 100).toFixed(2) : undefined,
      items: rows.map((row) => ({ medicine: row.medicine.id, quantity: row.quantityNumber })),
    })
  }

  const errorMessage = validationError ?? (createSale.error ? getErrorMessage(createSale.error) : null)

  return (
    <>
      <PageHeader
        title="New sale"
        description="Stock is taken from the batch expiring first. Expired batches are never sold."
        breadcrumbs={[{ label: 'Sales', to: '/sales' }, { label: 'New sale' }]}
      />

      <form onSubmit={handleSubmit} className="grid gap-4 lg:grid-cols-3" noValidate>
        <section className="card lg:col-span-2">
          <div className="space-y-3 border-b border-slate-200 p-4">
            {chooseBranch && (
              <Field label="Branch" htmlFor="sale-branch" required>
                <BranchSelect id="sale-branch" placeholder="Select branch" value={branch} onChange={(event) => setBranch(event.target.value)} />
              </Field>
            )}
            <MedicinePicker disabled={!branchReady} onPick={addMedicine} />
          </div>

          {rows.length === 0 ? (
            <EmptyState icon={ShoppingCart} title="No items yet" message="Search for a medicine above to add it to this sale." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
                  <tr>
                    <th scope="col" className="px-4 py-2 font-medium">Medicine</th>
                    <th scope="col" className="w-28 px-4 py-2 font-medium">Qty</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Unit price</th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">Line total</th>
                    <th scope="col" className="w-10 px-2 py-2"><span className="sr-only">Remove</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row) => (
                    <tr key={row.medicine.id} className="align-top">
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-navy">{row.medicine.name}</p>
                        <p className={`text-xs ${row.short ? 'text-red-600' : 'text-slate-500'}`}>
                          {row.query?.isLoading && 'Checking stock…'}
                          {row.query?.error && 'Could not check stock'}
                          {row.estimate &&
                            (row.estimate.available === 0 ? 'Out of stock' : `${row.estimate.available} available`)}
                        </p>
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="number"
                          min="1"
                          step="1"
                          aria-label={`Quantity of ${row.medicine.name}`}
                          className="input py-1.5"
                          value={row.quantity}
                          aria-invalid={!row.quantityValid || row.short}
                          onChange={(event) => updateQuantity(row.medicine.id, event.target.value)}
                        />
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {row.estimate?.unitPrices.length
                          ? row.estimate.unitPrices.map((price) => <p key={price}>{formatMoney(price)}</p>)
                          : formatMoney(row.medicine.selling_price)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                        {row.estimate && row.quantityValid && !row.short ? formatCents(row.estimate.totalCents) : '—'}
                      </td>
                      <td className="px-2 py-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Trash2}
                          aria-label={`Remove ${row.medicine.name}`}
                          onClick={() => removeLine(row.medicine.id)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="card h-fit p-4 lg:sticky lg:top-20">
          <h2 className="mb-3 text-sm font-semibold">Summary</h2>
          <div className="space-y-3">
            <Field label="Customer name" htmlFor="sale-customer">
              <input
                id="sale-customer"
                className="input"
                placeholder="Optional"
                value={customerName}
                maxLength={150}
                onChange={(event) => setCustomerName(event.target.value)}
              />
            </Field>
            <Field label="Discount" htmlFor="sale-discount">
              <input
                id="sale-discount"
                type="number"
                min="0"
                step="0.01"
                className="input"
                placeholder="0.00"
                value={discount}
                onChange={(event) => setDiscount(event.target.value)}
              />
            </Field>
          </div>

          <dl className="mt-4 space-y-1.5 border-t border-slate-200 pt-3 tabular-nums">
            <div className="flex justify-between text-slate-600">
              <dt>Subtotal</dt>
              <dd>{formatCents(subtotalCents)}</dd>
            </div>
            <div className="flex justify-between text-slate-600">
              <dt>Discount</dt>
              <dd>− {formatCents(discountCents)}</dd>
            </div>
            <div className="flex justify-between pt-1 text-base font-semibold text-navy">
              <dt>Total</dt>
              <dd>{formatCents(Math.max(0, totalCents))}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-slate-500">Estimated. The final amount is calculated when the invoice is created.</p>

          {errorMessage && (
            <div className="mt-3">
              <Alert>{errorMessage}</Alert>
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            icon={ReceiptText}
            className="mt-4 w-full"
            loading={createSale.isPending}
            disabled={rows.length === 0 || stillLoading}
          >
            {createSale.isPending ? 'Creating invoice…' : 'Create invoice'}
          </Button>
          {stillLoading && (
            <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <Loader2 className="size-3 animate-spin" /> Checking stock
            </p>
          )}
        </aside>
      </form>
    </>
  )
}
