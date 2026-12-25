import assert from 'node:assert/strict'
import { test } from 'node:test'
import { InMemoryAccountingRepository } from './accountingRepository'

test('posts balanced transactions exactly once per idempotency key', () => {
  const repository = new InMemoryAccountingRepository()
  const before = repository.listTransactions().length
  repository.post({ date: '2026-08-16', narration: 'Test expense', ref: 'EXP-TEST', entries: [{ account: 'Shop Rent', debit: 100, credit: 0 }, { account: 'Cash in Hand', debit: 0, credit: 100 }], createdBy: 'Test', source: 'expense', idempotencyKey: 'test-expense-1' })
  repository.post({ date: '2026-08-16', narration: 'Test expense', ref: 'EXP-TEST', entries: [{ account: 'Shop Rent', debit: 100, credit: 0 }, { account: 'Cash in Hand', debit: 0, credit: 100 }], createdBy: 'Test', source: 'expense', idempotencyKey: 'test-expense-1' })
  assert.equal(repository.listTransactions().length, before + 1)
})

test('reversing a source removes it from the authoritative ledger', () => {
  const repository = new InMemoryAccountingRepository()
  repository.post({ date: '2026-08-16', narration: 'Test journal', ref: 'JE-TEST', entries: [{ account: 'Cash in Hand', debit: 50, credit: 0 }, { account: 'Sales Revenue', debit: 0, credit: 50 }], createdBy: 'Test', source: 'journal', sourceId: 'source-1', idempotencyKey: 'journal-1' })
  assert.ok(repository.listTransactions().some(entry => entry.sourceId === 'source-1'))
  repository.reverseSource('source-1')
  assert.equal(repository.listTransactions().some(entry => entry.sourceId === 'source-1'), false)
})
