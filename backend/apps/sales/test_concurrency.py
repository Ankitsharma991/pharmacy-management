"""
Real concurrency tests: each thread gets its own PostgreSQL connection and
transaction, so these exercise the actual row locks rather than a mock.
TransactionTestCase is required because TestCase wraps everything in one
transaction that other connections can't see.
"""
import threading

from django.db import connection
from django.test import TransactionTestCase
from rest_framework.exceptions import ValidationError

from apps.accounts.models import Role
from apps.inventory.models import StockMovement
from apps.sales import services
from apps.sales.models import Sale
from apps.testing import make_batch, make_branch, make_medicine, make_user


class ConcurrentSaleTests(TransactionTestCase):
    def setUp(self):
        self.branch = make_branch("CON")
        self.medicine = make_medicine()
        self.batch = make_batch(self.branch, self.medicine, quantity=5)
        self.cashiers = [
            make_user(f"cashier{i}", Role.STAFF, self.branch) for i in range(8)
        ]

    def run_in_parallel(self, jobs):
        """Start all jobs at the same moment and collect their outcomes."""
        barrier = threading.Barrier(len(jobs))
        results = []
        lock = threading.Lock()

        def worker(job):
            try:
                barrier.wait()
                outcome = job()
            except Exception as exc:  # noqa: BLE001 - we want to inspect every failure
                outcome = exc
            finally:
                connection.close()
            with lock:
                results.append(outcome)

        threads = [threading.Thread(target=worker, args=(job,)) for job in jobs]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=30)
        return results

    def sell(self, user, quantity, key=None):
        return lambda: services.create_sale(
            user=user,
            branch=self.branch,
            items=[{"medicine": self.medicine, "quantity": quantity}],
            idempotency_key=key,
        )

    def test_two_customers_cannot_buy_the_same_last_units(self):
        # 5 in stock, two simultaneous sales of 4: exactly one may succeed.
        results = self.run_in_parallel(
            [self.sell(self.cashiers[0], 4), self.sell(self.cashiers[1], 4)]
        )

        successes = [r for r in results if isinstance(r, tuple)]
        failures = [r for r in results if isinstance(r, ValidationError)]
        self.assertEqual(len(successes), 1, results)
        self.assertEqual(len(failures), 1, results)

        self.batch.refresh_from_db()
        self.assertEqual(self.batch.quantity, 1)
        self.assertEqual(Sale.objects.count(), 1)
        self.assertEqual(StockMovement.objects.count(), 1)

    def test_many_parallel_sales_never_oversell(self):
        results = self.run_in_parallel([self.sell(user, 1) for user in self.cashiers])

        successes = [r for r in results if isinstance(r, tuple)]
        self.assertEqual(len(successes), 5)
        self.assertTrue(all(isinstance(r, (tuple, ValidationError)) for r in results), results)

        self.batch.refresh_from_db()
        self.assertEqual(self.batch.quantity, 0)
        self.assertEqual(Sale.objects.count(), 5)

    def test_parallel_retries_with_same_key_bill_once(self):
        user = self.cashiers[0]
        results = self.run_in_parallel([self.sell(user, 2, key="same-key") for _ in range(3)])

        self.assertTrue(all(isinstance(r, tuple) for r in results), results)
        invoice_numbers = {sale.invoice_number for sale, _ in results}
        self.assertEqual(len(invoice_numbers), 1)
        self.assertEqual(sum(1 for _, created in results if created), 1)

        self.batch.refresh_from_db()
        self.assertEqual(self.batch.quantity, 3)
        self.assertEqual(Sale.objects.count(), 1)
