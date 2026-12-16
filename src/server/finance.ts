import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  cashAccounts,
  expenses,
  feeTypes,
  households,
  invoices,
  ledgerEntries,
  paymentAllocations,
  payments,
  tenants,
} from '../db/schema.ts';
import type { AppRole, DbUserRecord } from '../middleware/auth.ts';
import { resolveAndNormalizeImageInput } from './uploadRoutes.ts';

export class DomainError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function toSen(val: string | number): number {
  const num = typeof val === 'string' ? Number(val.replace(/,/g, '').trim()) : val;
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromSen(sen: number): string {
  const negative = sen < 0;
  const abs = Math.abs(Math.round(sen));
  const whole = Math.floor(abs / 100);
  const cents = String(abs % 100).padStart(2, '0');
  return `${negative ? '-' : ''}${whole}.${cents}`;
}

export function sanitizeImageDataUrl(val: unknown, maxLength = 750_000): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (
    trimmed.length > 0 &&
    trimmed.length <= maxLength &&
    (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed) ||
      /^\/uploads\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9._-]+$/.test(trimmed) ||
      /^https?:\/\/[^\s"'<>]+$/i.test(trimmed))
  ) {
    return trimmed;
  }
  return null;
}

export type DbOrTx = Parameters<Parameters<typeof db.transaction>[0]>[0] | typeof db;

export async function writeAuditLog(
  tx: DbOrTx,
  params: {
    tenantId: string;
    actor: DbUserRecord;
    action: string;
    entityType: string;
    entityId?: string | null;
    beforeData?: unknown;
    afterData?: unknown;
    reason?: string | null;
  },
) {
  await tx.insert(auditLogs).values({
    tenantId: params.tenantId,
    actorUserId: params.actor.id,
    actorName: params.actor.fullName,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId ?? null,
    beforeData: params.beforeData ?? null,
    afterData: params.afterData ?? null,
    reason: params.reason ?? null,
  });
}

export async function getCashBalances(tenantId: string) {
  const accounts = await db
    .select()
    .from(cashAccounts)
    .where(eq(cashAccounts.tenantId, tenantId))
    .orderBy(cashAccounts.createdAt);

  const ledgerAgg = await db
    .select({
      cashAccountId: ledgerEntries.cashAccountId,
      netFlow: sql<string>`COALESCE(SUM(${ledgerEntries.direction} * ${ledgerEntries.amount}), 0)`,
      totalIncome: sql<string>`COALESCE(SUM(CASE WHEN ${ledgerEntries.direction} = 1 THEN ${ledgerEntries.amount} ELSE 0 END), 0)`,
      totalExpense: sql<string>`COALESCE(SUM(CASE WHEN ${ledgerEntries.direction} = -1 THEN ${ledgerEntries.amount} ELSE 0 END), 0)`,
    })
    .from(ledgerEntries)
    .where(eq(ledgerEntries.tenantId, tenantId))
    .groupBy(ledgerEntries.cashAccountId);

  const map = new Map(ledgerAgg.map((r) => [r.cashAccountId, r]));

  return accounts.map((acc) => {
    const agg = map.get(acc.id);
    const openingSen = toSen(acc.openingBalance);
    const netSen = agg ? toSen(agg.netFlow) : 0;
    const balanceSen = openingSen + netSen;
    return {
      ...acc,
      totalIncome: fromSen(agg ? toSen(agg.totalIncome) : 0),
      totalExpense: fromSen(agg ? toSen(agg.totalExpense) : 0),
      currentBalance: fromSen(balanceSen),
    };
  });
}

export async function generateInvoicesForPeriod(
  tenantId: string,
  actor: DbUserRecord,
  input: {
    feeTypeId: string;
    periodLabel: string;
    periodStart: string;
    periodEnd: string;
    dueDate: string;
  },
) {
  return await db.transaction(async (tx) => {
    const [fee] = await tx
      .select()
      .from(feeTypes)
      .where(and(eq(feeTypes.id, input.feeTypeId), eq(feeTypes.tenantId, tenantId)));

    if (!fee) {
      throw new DomainError(404, 'FEE_TYPE_NOT_FOUND', 'Jenis iuran tidak ditemukan.');
    }
    if (!fee.isActive) {
      throw new DomainError(400, 'FEE_TYPE_INACTIVE', 'Jenis iuran tidak aktif.');
    }

    const activeHouseholds = await tx
      .select()
      .from(households)
      .where(and(eq(households.tenantId, tenantId), eq(households.occupancyStatus, 'occupied')));

    if (activeHouseholds.length === 0) {
      throw new DomainError(400, 'NO_ACTIVE_HOUSEHOLDS', 'Belum ada rumah tangga berstatus dihuni.');
    }

    const valuesToInsert = activeHouseholds.map((h) => ({
      tenantId,
      householdId: h.id,
      feeTypeId: fee.id,
      feeNameSnapshot: fee.name,
      periodLabel: input.periodLabel,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      dueDate: input.dueDate,
      amount: fee.amount,
      paidAmount: '0.00',
      status: 'unpaid',
    }));

    const inserted = await tx
      .insert(invoices)
      .values(valuesToInsert)
      .onConflictDoNothing({
        target: [
          invoices.tenantId,
          invoices.householdId,
          invoices.feeTypeId,
          invoices.periodStart,
          invoices.periodEnd,
        ],
      })
      .returning();

    await writeAuditLog(tx, {
      tenantId,
      actor,
      action: 'invoice.generate_batch',
      entityType: 'invoice',
      afterData: {
        feeTypeId: fee.id,
        feeName: fee.name,
        periodLabel: input.periodLabel,
        createdCount: inserted.length,
        skippedDuplicates: activeHouseholds.length - inserted.length,
      },
    });

    return {
      createdCount: inserted.length,
      skippedDuplicates: activeHouseholds.length - inserted.length,
      invoices: inserted,
    };
  });
}

async function applyPaymentToInvoicesAndLedger(
  tx: DbOrTx,
  params: {
    tenantId: string;
    paymentId: string;
    householdCode: string;
    actor: DbUserRecord;
    channel: string;
  },
) {
  const allocations = await tx
    .select({
      allocationId: paymentAllocations.id,
      invoiceId: paymentAllocations.invoiceId,
      allocAmount: paymentAllocations.amount,
      invoiceAmount: invoices.amount,
      invoicePaid: invoices.paidAmount,
      invoiceStatus: invoices.status,
      feeNameSnapshot: invoices.feeNameSnapshot,
      periodLabel: invoices.periodLabel,
      feeTypeId: invoices.feeTypeId,
      cashAccountId: feeTypes.cashAccountId,
    })
    .from(paymentAllocations)
    .innerJoin(invoices, eq(paymentAllocations.invoiceId, invoices.id))
    .innerJoin(feeTypes, eq(invoices.feeTypeId, feeTypes.id))
    .where(and(eq(paymentAllocations.paymentId, params.paymentId), eq(paymentAllocations.tenantId, params.tenantId)));

  if (allocations.length === 0) {
    throw new DomainError(400, 'NO_ALLOCATIONS', 'Pembayaran tidak memiliki alokasi tagihan.');
  }

  for (const alloc of allocations) {
    if (alloc.invoiceStatus === 'cancelled') {
      throw new DomainError(400, 'INVOICE_CANCELLED', `Tagihan ${alloc.feeNameSnapshot} sudah dibatalkan.`);
    }
    const allocSen = toSen(alloc.allocAmount);
    const totalSen = toSen(alloc.invoiceAmount);
    const paidSen = toSen(alloc.invoicePaid);
    const newPaidSen = paidSen + allocSen;
    if (newPaidSen > totalSen) {
      throw new DomainError(
        400,
        'OVER_ALLOCATION',
        `Alokasi untuk ${alloc.feeNameSnapshot} (${alloc.periodLabel}) melebihi sisa tagihan.`,
      );
    }
    const newStatus = newPaidSen >= totalSen ? 'paid' : 'partially_paid';

    await tx
      .update(invoices)
      .set({
        paidAmount: fromSen(newPaidSen),
        status: newStatus,
      })
      .where(and(eq(invoices.id, alloc.invoiceId), eq(invoices.tenantId, params.tenantId)));

    await tx.insert(ledgerEntries).values({
      tenantId: params.tenantId,
      cashAccountId: alloc.cashAccountId,
      entryType: 'income',
      amount: alloc.allocAmount,
      direction: 1,
      sourceType: 'payment',
      sourceId: params.paymentId,
      description: `Pembayaran ${alloc.feeNameSnapshot} (${alloc.periodLabel}) - ${params.householdCode} [${params.channel}]`,
      postedBy: params.actor.id,
    });
  }
}

export async function recordPayment(
  tenantId: string,
  actor: DbUserRecord,
  role: AppRole,
  input: {
    householdId: string;
    amount: string | number;
    channel: string;
    referenceNumber?: string | null;
    proofLabel?: string | null;
    proofDataUrl?: string | null;
    note?: string | null;
    autoVerify?: boolean;
    idempotencyKey?: string | null;
    allocations: Array<{ invoiceId: string; amount: string | number }>;
  },
) {
  const paymentAmountSen = toSen(input.amount);
  if (paymentAmountSen <= 0) {
    throw new DomainError(400, 'INVALID_AMOUNT', 'Nominal pembayaran harus lebih besar dari Rp 0.');
  }
  if (!input.allocations || input.allocations.length === 0) {
    throw new DomainError(400, 'MISSING_ALLOCATIONS', 'Pembayaran harus dialokasikan ke minimal satu tagihan.');
  }

  const totalAllocatedSen = input.allocations.reduce((sum, item) => sum + toSen(item.amount), 0);
  if (totalAllocatedSen !== paymentAmountSen) {
    throw new DomainError(
      400,
      'ALLOCATION_MISMATCH',
      'Jumlah total alokasi tagihan harus sama persis dengan nominal pembayaran.',
    );
  }

  const canVerify = role === 'rt_chair' || role === 'treasurer';
  const shouldVerifyNow = Boolean(input.autoVerify) && canVerify;

  return await db.transaction(async (tx) => {
    if (input.idempotencyKey) {
      const existing = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.tenantId, tenantId), eq(payments.idempotencyKey, input.idempotencyKey)));
      if (existing.length > 0) {
        return { payment: existing[0], deduplicated: true };
      }
    }

    const [tenantRow] = await tx.select().from(tenants).where(eq(tenants.id, tenantId));
    const [household] = await tx
      .select()
      .from(households)
      .where(and(eq(households.id, input.householdId), eq(households.tenantId, tenantId)));

    if (!household) {
      throw new DomainError(404, 'HOUSEHOLD_NOT_FOUND', 'Rumah tangga tidak ditemukan pada lingkungan RT ini.');
    }

    const invoiceIds = input.allocations.map((a) => a.invoiceId);
    const targetInvoices = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.tenantId, tenantId), eq(invoices.householdId, household.id), inArray(invoices.id, invoiceIds)));

    const invoiceMap = new Map(targetInvoices.map((inv) => [inv.id, inv]));

    for (const alloc of input.allocations) {
      const allocSen = toSen(alloc.amount);
      if (allocSen <= 0) {
        throw new DomainError(400, 'INVALID_ALLOCATION', 'Setiap alokasi harus bernilai positif.');
      }
      const inv = invoiceMap.get(alloc.invoiceId);
      if (!inv) {
        throw new DomainError(404, 'INVOICE_NOT_FOUND', 'Tagihan yang dialokasikan tidak valid untuk rumah ini.');
      }
      if (inv.status === 'cancelled') {
        throw new DomainError(400, 'INVOICE_CANCELLED', `Tagihan ${inv.feeNameSnapshot} sudah dibatalkan.`);
      }
      const remainingSen = toSen(inv.amount) - toSen(inv.paidAmount);
      if (allocSen > remainingSen) {
        throw new DomainError(400, 'OVER_ALLOCATION', `Alokasi melebihi sisa tagihan ${inv.feeNameSnapshot}.`);
      }
      if (allocSen < remainingSen && !tenantRow?.allowPartialPayments) {
        throw new DomainError(
          400,
          'PARTIAL_DISABLED',
          'Pembayaran sebagian tidak diaktifkan pada pengaturan RT ini.',
        );
      }
    }

    const safeProofDataUrl = resolveAndNormalizeImageInput(input.proofDataUrl, 'payments', 1_500_000);

    const [createdPayment] = await tx
      .insert(payments)
      .values({
        tenantId,
        householdId: household.id,
        amount: fromSen(paymentAmountSen),
        channel: input.channel,
        referenceNumber: input.referenceNumber ?? null,
        proofLabel: input.proofLabel ?? null,
        proofDataUrl: safeProofDataUrl,
        status: shouldVerifyNow ? 'verified' : 'pending',
        recordedBy: actor.id,
        verifiedBy: shouldVerifyNow ? actor.id : null,
        verifiedAt: shouldVerifyNow ? new Date() : null,
        idempotencyKey: input.idempotencyKey ?? null,
        note: input.note ?? null,
      })
      .returning();

    await tx.insert(paymentAllocations).values(
      input.allocations.map((a) => ({
        tenantId,
        paymentId: createdPayment.id,
        invoiceId: a.invoiceId,
        amount: fromSen(toSen(a.amount)),
      })),
    );

    if (shouldVerifyNow) {
      await applyPaymentToInvoicesAndLedger(tx, {
        tenantId,
        paymentId: createdPayment.id,
        householdCode: household.houseCode,
        actor,
        channel: input.channel,
      });
    }

    await writeAuditLog(tx, {
      tenantId,
      actor,
      action: shouldVerifyNow ? 'payment.recorded_and_verified' : 'payment.recorded_pending',
      entityType: 'payment',
      entityId: createdPayment.id,
      afterData: {
        householdCode: household.houseCode,
        amount: createdPayment.amount,
        channel: createdPayment.channel,
        status: createdPayment.status,
      },
    });

    return { payment: createdPayment, deduplicated: false };
  });
}

export async function verifyPayment(tenantId: string, actor: DbUserRecord, paymentId: string) {
  return await db.transaction(async (tx) => {
    const [payment] = await tx
      .select()
      .from(payments)
      .where(and(eq(payments.id, paymentId), eq(payments.tenantId, tenantId)));

    if (!payment) {
      throw new DomainError(404, 'PAYMENT_NOT_FOUND', 'Data pembayaran tidak ditemukan.');
    }
    if (payment.status !== 'pending') {
      throw new DomainError(400, 'INVALID_STATUS', `Pembayaran berstatus ${payment.status}, tidak dapat diverifikasi.`);
    }

    const [household] = await tx
      .select()
      .from(households)
      .where(and(eq(households.id, payment.householdId), eq(households.tenantId, tenantId)));

    await applyPaymentToInvoicesAndLedger(tx, {
      tenantId,
      paymentId: payment.id,
      householdCode: household?.houseCode ?? 'Rumah',
      actor,
      channel: payment.channel,
    });

    const [updated] = await tx
      .update(payments)
      .set({
        status: 'verified',
        verifiedBy: actor.id,
        verifiedAt: new Date(),
      })
      .where(and(eq(payments.id, payment.id), eq(payments.tenantId, tenantId)))
      .returning();

    await writeAuditLog(tx, {
      tenantId,
      actor,
      action: 'payment.verified',
      entityType: 'payment',
      entityId: payment.id,
      beforeData: { status: 'pending' },
      afterData: { status: 'verified', amount: payment.amount },
    });

    return updated;
  });
}

export async function rejectPayment(
  tenantId: string,
  actor: DbUserRecord,
  paymentId: string,
  reason: string,
) {
  if (!reason || reason.trim().length < 3) {
    throw new DomainError(400, 'REASON_REQUIRED', 'Alasan penolakan pembayaran wajib diisi.');
  }
  return await db.transaction(async (tx) => {
    const [payment] = await tx
      .select()
      .from(payments)
      .where(and(eq(payments.id, paymentId), eq(payments.tenantId, tenantId)));

    if (!payment) {
      throw new DomainError(404, 'PAYMENT_NOT_FOUND', 'Data pembayaran tidak ditemukan.');
    }
    if (payment.status !== 'pending') {
      throw new DomainError(400, 'INVALID_STATUS', 'Hanya pembayaran berstatus menunggu yang dapat ditolak.');
    }

    const [updated] = await tx
      .update(payments)
      .set({
        status: 'rejected',
        verifiedBy: actor.id,
        verifiedAt: new Date(),
        rejectionReason: reason.trim(),
      })
      .where(and(eq(payments.id, payment.id), eq(payments.tenantId, tenantId)))
      .returning();

    await writeAuditLog(tx, {
      tenantId,
      actor,
      action: 'payment.rejected',
      entityType: 'payment',
      entityId: payment.id,
      beforeData: { status: 'pending' },
      afterData: { status: 'rejected' },
      reason: reason.trim(),
    });

    return updated;
  });
}

export async function reversePayment(
  tenantId: string,
  actor: DbUserRecord,
  paymentId: string,
  reason: string,
) {
  if (!reason || reason.trim().length < 3) {
    throw new DomainError(400, 'REASON_REQUIRED', 'Alasan koreksi/reversal wajib diisi.');
  }
  return await db.transaction(async (tx) => {
    const [payment] = await tx
      .select()
      .from(payments)
      .where(and(eq(payments.id, paymentId), eq(payments.tenantId, tenantId)));

    if (!payment) {
      throw new DomainError(404, 'PAYMENT_NOT_FOUND', 'Data pembayaran tidak ditemukan.');
    }
    if (payment.status !== 'verified') {
      throw new DomainError(400, 'INVALID_STATUS', 'Hanya pembayaran terverifikasi yang dapat dikoreksi (reversal).');
    }

    const allocs = await tx
      .select()
      .from(paymentAllocations)
      .where(and(eq(paymentAllocations.paymentId, payment.id), eq(paymentAllocations.tenantId, tenantId)));

    for (const alloc of allocs) {
      const [inv] = await tx
        .select()
        .from(invoices)
        .where(and(eq(invoices.id, alloc.invoiceId), eq(invoices.tenantId, tenantId)));
      if (inv) {
        const newPaidSen = Math.max(0, toSen(inv.paidAmount) - toSen(alloc.amount));
        const today = new Date().toISOString().slice(0, 10);
        const restoredStatus =
          newPaidSen === 0
            ? inv.dueDate < today
              ? 'overdue'
              : 'unpaid'
            : 'partially_paid';

        await tx
          .update(invoices)
          .set({
            paidAmount: fromSen(newPaidSen),
            status: restoredStatus,
          })
          .where(and(eq(invoices.id, inv.id), eq(invoices.tenantId, tenantId)));
      }
    }

    const originalEntries = await tx
      .select()
      .from(ledgerEntries)
      .where(
        and(
          eq(ledgerEntries.tenantId, tenantId),
          eq(ledgerEntries.sourceType, 'payment'),
          eq(ledgerEntries.sourceId, payment.id),
        ),
      );

    for (const entry of originalEntries) {
      await tx.insert(ledgerEntries).values({
        tenantId,
        cashAccountId: entry.cashAccountId,
        entryType: 'reversal',
        amount: entry.amount,
        direction: -1,
        sourceType: 'reversal',
        sourceId: payment.id,
        description: `Reversal: ${entry.description} (Alasan: ${reason.trim()})`,
        postedBy: actor.id,
        reversalOf: entry.id,
      });
    }

    const [updated] = await tx
      .update(payments)
      .set({
        status: 'reversed',
        reversalReason: reason.trim(),
      })
      .where(and(eq(payments.id, payment.id), eq(payments.tenantId, tenantId)))
      .returning();

    await writeAuditLog(tx, {
      tenantId,
      actor,
      action: 'payment.reversed',
      entityType: 'payment',
      entityId: payment.id,
      beforeData: { status: 'verified', amount: payment.amount },
      afterData: { status: 'reversed' },
      reason: reason.trim(),
    });

    return updated;
  });
}

export async function createExpense(
  tenantId: string,
  actor: DbUserRecord,
  role: AppRole,
  input: {
    cashAccountId?: string | null;
    fundingSourceLabel?: string | null;
    category: string;
    description: string;
    amount: string | number;
    expenseDate: string;
    proofLabel?: string | null;
    postImmediately?: boolean;
  },
) {
  const amountSen = toSen(input.amount);
  if (amountSen <= 0) {
    throw new DomainError(400, 'INVALID_AMOUNT', 'Nominal pengeluaran harus lebih besar dari Rp 0.');
  }

  return await db.transaction(async (tx) => {
    const [tenantRow] = await tx.select().from(tenants).where(eq(tenants.id, tenantId));
    let accountId: string | null = null;
    if (input.cashAccountId) {
      const [account] = await tx
        .select()
        .from(cashAccounts)
        .where(and(eq(cashAccounts.id, input.cashAccountId), eq(cashAccounts.tenantId, tenantId)));

      if (!account) {
        throw new DomainError(404, 'CASH_ACCOUNT_NOT_FOUND', 'Akun kas tidak ditemukan.');
      }
      accountId = account.id;
    } else if (!input.fundingSourceLabel || !input.fundingSourceLabel.trim()) {
      throw new DomainError(400, 'FUNDING_SOURCE_REQUIRED', 'Pilih akun kas atau isi keterangan sumber dana non-kas.');
    }

    const thresholdSen = toSen(tenantRow?.expenseApprovalThreshold ?? '500000.00');
    const needsChairApproval = Boolean(accountId) && amountSen > thresholdSen && role !== 'rt_chair';

    let initialStatus: string = 'pending_approval';
    if (!needsChairApproval && (input.postImmediately || !accountId) && (role === 'rt_chair' || role === 'treasurer' || role === 'staff')) {
      initialStatus = 'posted';
    }

    const [expense] = await tx
      .insert(expenses)
      .values({
        tenantId,
        cashAccountId: accountId,
        fundingSourceLabel: accountId ? null : input.fundingSourceLabel?.trim() || 'Sumber Dana Non-Kas',
        category: input.category,
        description: input.description,
        amount: fromSen(amountSen),
        expenseDate: input.expenseDate,
        proofLabel: input.proofLabel ?? null,
        status: initialStatus,
        createdBy: actor.id,
        approvedBy: initialStatus === 'posted' ? actor.id : null,
      })
      .returning();

    if (initialStatus === 'posted' && accountId) {
      await tx.insert(ledgerEntries).values({
        tenantId,
        cashAccountId: accountId,
        entryType: 'expense',
        amount: expense.amount,
        direction: -1,
        sourceType: 'expense',
        sourceId: expense.id,
        description: `Pengeluaran [${expense.category}]: ${expense.description}`,
        postedBy: actor.id,
      });
    }

    await writeAuditLog(tx, {
      tenantId,
      actor,
      action: initialStatus === 'posted' ? 'expense.created_and_posted' : 'expense.submitted_for_approval',
      entityType: 'expense',
      entityId: expense.id,
      afterData: {
        category: expense.category,
        amount: expense.amount,
        status: expense.status,
      },
    });

    return expense;
  });
}

export async function approveAndPostExpense(
  tenantId: string,
  actor: DbUserRecord,
  expenseId: string,
) {
  return await db.transaction(async (tx) => {
    const [expense] = await tx
      .select()
      .from(expenses)
      .where(and(eq(expenses.id, expenseId), eq(expenses.tenantId, tenantId)));

    if (!expense) {
      throw new DomainError(404, 'EXPENSE_NOT_FOUND', 'Pengeluaran tidak ditemukan.');
    }
    if (expense.status !== 'pending_approval' && expense.status !== 'draft' && expense.status !== 'approved') {
      throw new DomainError(400, 'INVALID_STATUS', `Pengeluaran berstatus ${expense.status}, tidak dapat diposting.`);
    }

    const [updated] = await tx
      .update(expenses)
      .set({
        status: 'posted',
        approvedBy: actor.id,
      })
      .where(and(eq(expenses.id, expense.id), eq(expenses.tenantId, tenantId)))
      .returning();

    if (expense.cashAccountId) {
      await tx.insert(ledgerEntries).values({
        tenantId,
        cashAccountId: expense.cashAccountId,
        entryType: 'expense',
        amount: expense.amount,
        direction: -1,
        sourceType: 'expense',
        sourceId: expense.id,
        description: `Pengeluaran [${expense.category}]: ${expense.description}`,
        postedBy: actor.id,
      });
    }

    await writeAuditLog(tx, {
      tenantId,
      actor,
      action: 'expense.approved_and_posted',
      entityType: 'expense',
      entityId: expense.id,
      beforeData: { status: expense.status },
      afterData: { status: 'posted', amount: expense.amount },
    });

    return updated;
  });
}

export async function rejectExpense(
  tenantId: string,
  actor: DbUserRecord,
  expenseId: string,
  reason: string,
) {
  if (!reason || reason.trim().length < 3) {
    throw new DomainError(400, 'REASON_REQUIRED', 'Alasan penolakan pengeluaran wajib diisi.');
  }
  return await db.transaction(async (tx) => {
    const [expense] = await tx
      .select()
      .from(expenses)
      .where(and(eq(expenses.id, expenseId), eq(expenses.tenantId, tenantId)));

    if (!expense) {
      throw new DomainError(404, 'EXPENSE_NOT_FOUND', 'Pengeluaran tidak ditemukan.');
    }
    if (expense.status !== 'pending_approval' && expense.status !== 'draft') {
      throw new DomainError(400, 'INVALID_STATUS', 'Pengeluaran sudah diproses sebelumnya.');
    }

    const [updated] = await tx
      .update(expenses)
      .set({
        status: 'rejected',
        approvedBy: actor.id,
        rejectionReason: reason.trim(),
      })
      .where(and(eq(expenses.id, expense.id), eq(expenses.tenantId, tenantId)))
      .returning();

    await writeAuditLog(tx, {
      tenantId,
      actor,
      action: 'expense.rejected',
      entityType: 'expense',
      entityId: expense.id,
      beforeData: { status: expense.status },
      afterData: { status: 'rejected' },
      reason: reason.trim(),
    });

    return updated;
  });
}

export async function voidExpense(
  tenantId: string,
  actor: DbUserRecord,
  expenseId: string,
  reason: string,
) {
  if (!reason || reason.trim().length < 3) {
    throw new DomainError(400, 'REASON_REQUIRED', 'Alasan pembatalan pengeluaran wajib diisi.');
  }
  return await db.transaction(async (tx) => {
    const [expense] = await tx
      .select()
      .from(expenses)
      .where(and(eq(expenses.id, expenseId), eq(expenses.tenantId, tenantId)));

    if (!expense) {
      throw new DomainError(404, 'EXPENSE_NOT_FOUND', 'Pengeluaran tidak ditemukan.');
    }
    if (expense.status !== 'posted') {
      throw new DomainError(400, 'INVALID_STATUS', 'Hanya pengeluaran terposting yang dapat di-void.');
    }

    const originalEntries = await tx
      .select()
      .from(ledgerEntries)
      .where(
        and(
          eq(ledgerEntries.tenantId, tenantId),
          eq(ledgerEntries.sourceType, 'expense'),
          eq(ledgerEntries.sourceId, expense.id),
        ),
      );

    for (const entry of originalEntries) {
      await tx.insert(ledgerEntries).values({
        tenantId,
        cashAccountId: entry.cashAccountId,
        entryType: 'reversal',
        amount: entry.amount,
        direction: 1,
        sourceType: 'reversal',
        sourceId: expense.id,
        description: `Reversal Pengeluaran: ${entry.description} (Alasan: ${reason.trim()})`,
        postedBy: actor.id,
        reversalOf: entry.id,
      });
    }

    const [updated] = await tx
      .update(expenses)
      .set({
        status: 'voided',
        voidReason: reason.trim(),
      })
      .where(and(eq(expenses.id, expense.id), eq(expenses.tenantId, tenantId)))
      .returning();

    await writeAuditLog(tx, {
      tenantId,
      actor,
      action: 'expense.voided',
      entityType: 'expense',
      entityId: expense.id,
      beforeData: { status: 'posted', amount: expense.amount },
      afterData: { status: 'voided' },
      reason: reason.trim(),
    });

    return updated;
  });
}

export async function recordManualIncome(
  tenantId: string,
  actor: DbUserRecord,
  input: {
    cashAccountId: string;
    amount: string | number;
    description: string;
  },
) {
  const amountSen = toSen(input.amount);
  if (amountSen <= 0) {
    throw new DomainError(400, 'INVALID_AMOUNT', 'Nominal pemasukan harus lebih besar dari Rp 0.');
  }

  return await db.transaction(async (tx) => {
    const [account] = await tx
      .select()
      .from(cashAccounts)
      .where(and(eq(cashAccounts.id, input.cashAccountId), eq(cashAccounts.tenantId, tenantId)));
    if (!account) {
      throw new DomainError(404, 'CASH_ACCOUNT_NOT_FOUND', 'Akun kas tidak ditemukan.');
    }

    const [entry] = await tx
      .insert(ledgerEntries)
      .values({
        tenantId,
        cashAccountId: account.id,
        entryType: 'income',
        amount: fromSen(amountSen),
        direction: 1,
        sourceType: 'manual_income',
        description: input.description,
        postedBy: actor.id,
      })
      .returning();

    await writeAuditLog(tx, {
      tenantId,
      actor,
      action: 'ledger.manual_income',
      entityType: 'ledger_entry',
      entityId: entry.id,
      afterData: { cashAccount: account.name, amount: entry.amount, description: entry.description },
    });

    return entry;
  });
}

export async function syncOverdueInvoices(tenantId: string, today: string = new Date().toISOString().slice(0, 10)) {
  await db
    .update(invoices)
    .set({ status: 'overdue' })
    .where(and(eq(invoices.tenantId, tenantId), eq(invoices.status, 'unpaid'), lt(invoices.dueDate, today)));
}

export async function getTenantSummaryAndReports(tenantId: string) {
  await syncOverdueInvoices(tenantId);
  const balances = await getCashBalances(tenantId);
  const totalBalanceSen = balances.reduce((acc, b) => acc + toSen(b.currentBalance), 0);
  const totalIncomeSen = balances.reduce((acc, b) => acc + toSen(b.totalIncome), 0);
  const totalExpenseSen = balances.reduce((acc, b) => acc + toSen(b.totalExpense), 0);

  const allInvoices = await db
    .select()
    .from(invoices)
    .where(eq(invoices.tenantId, tenantId))
    .orderBy(desc(invoices.periodStart));

  const today = new Date().toISOString().slice(0, 10);
  let paidCount = 0;
  let unpaidCount = 0;
  let overdueCount = 0;
  let partialCount = 0;
  let totalBilledSen = 0;
  let totalCollectedSen = 0;
  let totalOutstandingSen = 0;

  for (const inv of allInvoices) {
    if (inv.status === 'cancelled') continue;
    const amt = toSen(inv.amount);
    const paid = toSen(inv.paidAmount);
    totalBilledSen += amt;
    totalCollectedSen += paid;
    totalOutstandingSen += Math.max(0, amt - paid);

    if (inv.status === 'paid') paidCount++;
    else if (inv.status === 'partially_paid') partialCount++;
    else if (inv.status === 'overdue' || (inv.status === 'unpaid' && inv.dueDate < today)) overdueCount++;
    else unpaidCount++;
  }

  const entries = await db
    .select({
      id: ledgerEntries.id,
      cashAccountId: ledgerEntries.cashAccountId,
      entryType: ledgerEntries.entryType,
      amount: ledgerEntries.amount,
      direction: ledgerEntries.direction,
      sourceType: ledgerEntries.sourceType,
      description: ledgerEntries.description,
      postedAt: ledgerEntries.postedAt,
    })
    .from(ledgerEntries)
    .where(eq(ledgerEntries.tenantId, tenantId))
    .orderBy(desc(ledgerEntries.postedAt))
    .limit(200);

  // Aggregate monthly cashflow
  const monthBuckets = new Map<string, { month: string; pemasukan: number; pengeluaran: number }>();
  for (const e of entries) {
    const dt = new Date(e.postedAt);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const label = dt.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
    const existing = monthBuckets.get(key) ?? { month: label, pemasukan: 0, pengeluaran: 0 };
    const val = Math.round(toSen(e.amount) / 100);
    if (e.direction === 1) existing.pemasukan += val;
    else existing.pengeluaran += val;
    monthBuckets.set(key, existing);
  }

  const monthlyCashflow = Array.from(monthBuckets.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([, v]) => v);

  return {
    totalBalance: fromSen(totalBalanceSen),
    totalIncome: fromSen(totalIncomeSen),
    totalExpense: fromSen(totalExpenseSen),
    cashAccounts: balances,
    invoiceStats: {
      totalBilled: fromSen(totalBilledSen),
      totalCollected: fromSen(totalCollectedSen),
      totalOutstanding: fromSen(totalOutstandingSen),
      paidCount,
      partialCount,
      unpaidCount,
      overdueCount,
      totalCount: paidCount + partialCount + unpaidCount + overdueCount,
    },
    monthlyCashflow,
  };
}
