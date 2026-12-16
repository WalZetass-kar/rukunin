import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DomainError, fromSen, recordPayment, toSen } from './finance.ts';

describe('Finance sen arithmetic', () => {
  it('converts string and numeric amounts to integer sen accurately', () => {
    assert.equal(toSen('35000.00'), 3500000);
    assert.equal(toSen('1,250,000.50'), 125000050);
    assert.equal(toSen(15000), 1500000);
    assert.equal(toSen(0.1 + 0.2), 30);
    assert.equal(toSen('invalid'), 0);
  });

  it('formats integer sen back to fixed 2-decimal string', () => {
    assert.equal(fromSen(3500000), '35000.00');
    assert.equal(fromSen(0), '0.00');
    assert.equal(fromSen(-12550), '-125.50');
  });
});

describe('recordPayment pre-transaction validation guards', () => {
  const actor = {
    id: '00000000-0000-0000-0000-000000000001',
    uid: 'uid-test',
    email: 'warga@test.local',
    fullName: 'Warga Test',
    phone: null,
    isActive: true,
  };

  it('rejects non-positive payment amounts', async () => {
    await assert.rejects(
      () =>
        recordPayment('tenant-1', actor, 'resident', {
          householdId: 'hh-1',
          amount: 0,
          channel: 'bank_transfer',
          allocations: [{ invoiceId: 'inv-1', amount: 0 }],
        }),
      (err: unknown) => err instanceof DomainError && err.code === 'INVALID_AMOUNT',
    );
  });

  it('rejects payments with missing allocations', async () => {
    await assert.rejects(
      () =>
        recordPayment('tenant-1', actor, 'resident', {
          householdId: 'hh-1',
          amount: 50000,
          channel: 'bank_transfer',
          allocations: [],
        }),
      (err: unknown) => err instanceof DomainError && err.code === 'MISSING_ALLOCATIONS',
    );
  });

  it('rejects payments whose allocation sum does not match payment amount', async () => {
    await assert.rejects(
      () =>
        recordPayment('tenant-1', actor, 'treasurer', {
          householdId: 'hh-1',
          amount: 50000,
          channel: 'cash',
          allocations: [{ invoiceId: 'inv-1', amount: 45000 }],
        }),
      (err: unknown) => err instanceof DomainError && err.code === 'ALLOCATION_MISMATCH',
    );
  });
});
