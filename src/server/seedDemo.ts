import crypto from 'crypto';
import { db } from '../db/index.ts';
import {
  announcements,
  cashAccounts,
  expenses,
  feeTypes,
  households,
  invoices,
  ledgerEntries,
  memberships,
  paymentAllocations,
  payments,
  residents,
  tenants,
} from '../db/schema.ts';
import type { DbUserRecord } from '../middleware/auth.ts';
import { writeAuditLog } from './finance.ts';

export async function createDemoWorkspaceForUser(user: DbUserRecord) {
  const codeSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const tenantCode = `RT05-${codeSuffix}`;

  return await db.transaction(async (tx) => {
    const [tenant] = await tx
      .insert(tenants)
      .values({
        name: 'RT 05 / RW 03 Taman Harmoni',
        tenantCode,
        address: 'Jl. Kenanga Raya Blok A-B, Kel. Sukamaju',
        district: 'Kec. Sukmajaya',
        city: 'Kota Depok',
        allowPartialPayments: true,
        expenseApprovalThreshold: '500000.00',
        status: 'active',
      })
      .returning();

    const [membership] = await tx
      .insert(memberships)
      .values({
        tenantId: tenant.id,
        userId: user.id,
        role: 'rt_chair',
        status: 'active',
      })
      .returning();

    const [kasSampah, kasRonda, kasSosial] = await tx
      .insert(cashAccounts)
      .values([
        {
          tenantId: tenant.id,
          name: 'Kas Kebersihan & Sampah',
          accountType: 'waste',
          openingBalance: '1850000.00',
        },
        {
          tenantId: tenant.id,
          name: 'Kas Keamanan & Ronda',
          accountType: 'security',
          openingBalance: '2400000.00',
        },
        {
          tenantId: tenant.id,
          name: 'Kas Sosial & Lingkungan',
          accountType: 'social',
          openingBalance: '1250000.00',
        },
      ])
      .returning();

    const [feeSampah, feeRonda, feeSosial] = await tx
      .insert(feeTypes)
      .values([
        {
          tenantId: tenant.id,
          cashAccountId: kasSampah.id,
          name: 'Iuran Kebersihan',
          amount: '35000.00',
          frequency: 'monthly',
          dueDay: 10,
        },
        {
          tenantId: tenant.id,
          cashAccountId: kasRonda.id,
          name: 'Iuran Keamanan & Ronda',
          amount: '50000.00',
          frequency: 'monthly',
          dueDay: 10,
        },
        {
          tenantId: tenant.id,
          cashAccountId: kasSosial.id,
          name: 'Kas Sosial Warga',
          amount: '15000.00',
          frequency: 'monthly',
          dueDay: 10,
        },
      ])
      .returning();

    const sampleHouseholds = [
      { code: 'Blok A-01', addr: 'Jl. Kenanga I No. 1', head: user.fullName, phone: '081288100101', linkUser: true },
      { code: 'Blok A-02', addr: 'Jl. Kenanga I No. 2', head: 'Budi Santoso', phone: '081288100102', linkUser: false },
      { code: 'Blok A-03', addr: 'Jl. Kenanga I No. 3', head: 'Siti Aminah', phone: '081288100103', linkUser: false },
      { code: 'Blok A-04', addr: 'Jl. Kenanga I No. 4', head: 'Hendra Wijaya', phone: '081288100104', linkUser: false },
      { code: 'Blok B-01', addr: 'Jl. Kenanga II No. 1', head: 'Rina Kurniawati', phone: '081288100201', linkUser: false },
      { code: 'Blok B-02', addr: 'Jl. Kenanga II No. 2', head: 'Agus Setiawan', phone: '081288100202', linkUser: false },
      { code: 'Blok B-03', addr: 'Jl. Kenanga II No. 3', head: 'Dewi Lestari', phone: '081288100203', linkUser: false },
      { code: 'Blok B-04', addr: 'Jl. Kenanga II No. 4', head: 'Yusuf Pratama', phone: '081288100204', linkUser: false },
    ];

    const createdHouseholds = await tx
      .insert(households)
      .values(
        sampleHouseholds.map((h) => ({
          tenantId: tenant.id,
          houseCode: h.code,
          addressDetail: h.addr,
          occupancyStatus: 'occupied',
        })),
      )
      .returning();

    await tx.insert(residents).values(
      createdHouseholds.map((h, idx) => ({
        tenantId: tenant.id,
        householdId: h.id,
        userId: sampleHouseholds[idx].linkUser ? user.id : null,
        fullName: sampleHouseholds[idx].head,
        phone: sampleHouseholds[idx].phone,
        relationship: 'Kepala Keluarga',
        isPrimaryPayer: true,
        status: 'active',
      })),
    );

    // Create invoices for Nov 2026 and Dec 2026
    const fees = [feeSampah, feeRonda, feeSosial];
    const novInvoicesData: Array<typeof invoices.$inferInsert> = [];
    const decInvoicesData: Array<typeof invoices.$inferInsert> = [];

    createdHouseholds.forEach((h, hIdx) => {
      for (const f of fees) {
        const isNovPaid = hIdx < 7;
        novInvoicesData.push({
          tenantId: tenant.id,
          householdId: h.id,
          feeTypeId: f.id,
          feeNameSnapshot: f.name,
          periodLabel: 'Nov 2026',
          periodStart: '2026-11-01',
          periodEnd: '2026-11-30',
          dueDate: '2026-11-10',
          amount: f.amount,
          paidAmount: isNovPaid ? f.amount : '0.00',
          status: isNovPaid ? 'paid' : 'overdue',
        });

        const isDecPaid = hIdx < 4;
        const isDecPartial = hIdx === 4 && f.id === feeSampah.id;
        decInvoicesData.push({
          tenantId: tenant.id,
          householdId: h.id,
          feeTypeId: f.id,
          feeNameSnapshot: f.name,
          periodLabel: 'Des 2026',
          periodStart: '2026-12-01',
          periodEnd: '2026-12-31',
          dueDate: '2026-12-10',
          amount: f.amount,
          paidAmount: isDecPaid ? f.amount : isDecPartial ? f.amount : '0.00',
          status: isDecPaid ? 'paid' : isDecPartial ? 'paid' : 'unpaid',
        });
      }
    });

    const insertedNov = await tx.insert(invoices).values(novInvoicesData).returning();
    const insertedDec = await tx.insert(invoices).values(decInvoicesData).returning();
    const allInsertedInvoices = [...insertedNov, ...insertedDec];

    // Record verified payments for paid invoices by household
    const novDate = new Date('2026-11-08T10:15:00Z');
    const decDate = new Date('2026-12-06T09:30:00Z');

    for (let hIdx = 0; hIdx < createdHouseholds.length; hIdx++) {
      const h = createdHouseholds[hIdx];
      if (hIdx < 7) {
        const houseNovInvs = insertedNov.filter((inv) => inv.householdId === h.id);
        const [pmt] = await tx
          .insert(payments)
          .values({
            tenantId: tenant.id,
            householdId: h.id,
            amount: '100000.00',
            channel: hIdx % 2 === 0 ? 'bank_transfer' : 'cash',
            referenceNumber: hIdx % 2 === 0 ? `TRF-2611-${100 + hIdx}` : null,
            proofLabel: hIdx % 2 === 0 ? 'Bukti Transfer BCA' : 'Kwitansi Tunai Petugas',
            status: 'verified',
            paidAt: novDate,
            recordedBy: user.id,
            verifiedBy: user.id,
            verifiedAt: novDate,
            note: 'Pelunasan iuran bulan November 2026',
          })
          .returning();

        await tx.insert(paymentAllocations).values(
          houseNovInvs.map((inv) => ({
            tenantId: tenant.id,
            paymentId: pmt.id,
            invoiceId: inv.id,
            amount: inv.amount,
          })),
        );

        for (const inv of houseNovInvs) {
          const accId =
            inv.feeTypeId === feeSampah.id
              ? kasSampah.id
              : inv.feeTypeId === feeRonda.id
                ? kasRonda.id
                : kasSosial.id;
          await tx.insert(ledgerEntries).values({
            tenantId: tenant.id,
            cashAccountId: accId,
            entryType: 'income',
            amount: inv.amount,
            direction: 1,
            sourceType: 'payment',
            sourceId: pmt.id,
            description: `Pembayaran ${inv.feeNameSnapshot} (Nov 2026) - ${sampleHouseholds[hIdx].code}`,
            postedAt: novDate,
            postedBy: user.id,
          });
        }
      }

      if (hIdx < 4) {
        const houseDecInvs = insertedDec.filter((inv) => inv.householdId === h.id);
        const [pmt] = await tx
          .insert(payments)
          .values({
            tenantId: tenant.id,
            householdId: h.id,
            amount: '100000.00',
            channel: hIdx === 0 ? 'qris_manual' : 'bank_transfer',
            referenceNumber: `QR-2612-${200 + hIdx}`,
            proofLabel: 'Mutasi Rekening RT',
            status: 'verified',
            paidAt: decDate,
            recordedBy: user.id,
            verifiedBy: user.id,
            verifiedAt: decDate,
            note: 'Pelunasan iuran bulan Desember 2026',
          })
          .returning();

        await tx.insert(paymentAllocations).values(
          houseDecInvs.map((inv) => ({
            tenantId: tenant.id,
            paymentId: pmt.id,
            invoiceId: inv.id,
            amount: inv.amount,
          })),
        );

        for (const inv of houseDecInvs) {
          const accId =
            inv.feeTypeId === feeSampah.id
              ? kasSampah.id
              : inv.feeTypeId === feeRonda.id
                ? kasRonda.id
                : kasSosial.id;
          await tx.insert(ledgerEntries).values({
            tenantId: tenant.id,
            cashAccountId: accId,
            entryType: 'income',
            amount: inv.amount,
            direction: 1,
            sourceType: 'payment',
            sourceId: pmt.id,
            description: `Pembayaran ${inv.feeNameSnapshot} (Des 2026) - ${sampleHouseholds[hIdx].code}`,
            postedAt: decDate,
            postedBy: user.id,
          });
        }
      }
    }

    // Add 1 pending payment for Blok B-02 awaiting verification
    const b02House = createdHouseholds[5];
    const b02DecSampah = allInsertedInvoices.find(
      (i) => i.householdId === b02House.id && i.periodLabel === 'Des 2026' && i.feeTypeId === feeSampah.id,
    );
    const b02DecRonda = allInsertedInvoices.find(
      (i) => i.householdId === b02House.id && i.periodLabel === 'Des 2026' && i.feeTypeId === feeRonda.id,
    );
    if (b02DecSampah && b02DecRonda) {
      const [pendingPmt] = await tx
        .insert(payments)
        .values({
          tenantId: tenant.id,
          householdId: b02House.id,
          amount: '85000.00',
          channel: 'bank_transfer',
          referenceNumber: 'TRF-BCA-99812',
          proofLabel: 'Screenshot Transfer m-BCA',
          status: 'pending',
          paidAt: new Date('2026-12-09T14:20:00Z'),
          recordedBy: user.id,
          note: 'Pembayaran Kebersihan + Ronda Desember (menunggu cek mutasi)',
        })
        .returning();

      await tx.insert(paymentAllocations).values([
        { tenantId: tenant.id, paymentId: pendingPmt.id, invoiceId: b02DecSampah.id, amount: '35000.00' },
        { tenantId: tenant.id, paymentId: pendingPmt.id, invoiceId: b02DecRonda.id, amount: '50000.00' },
      ]);
    }

    // Posted expenses + 1 pending approval expense
    const [exp1, exp2, exp3] = await tx
      .insert(expenses)
      .values([
        {
          tenantId: tenant.id,
          cashAccountId: kasSampah.id,
          category: 'Kebersihan & Pengangkutan',
          description: 'Retribusi pengangkutan sampah lingkungan bulan November 2026',
          amount: '450000.00',
          expenseDate: '2026-11-28',
          proofLabel: 'Kwitansi Petugas Kebersihan #11',
          status: 'posted',
          createdBy: user.id,
          approvedBy: user.id,
        },
        {
          tenantId: tenant.id,
          cashAccountId: kasRonda.id,
          category: 'Honorarium Keamanan',
          description: 'Honor petugas jaga malam & konsumsi pos ronda November',
          amount: '650000.00',
          expenseDate: '2026-11-30',
          proofLabel: 'Tanda Terima Petugas Keamanan',
          status: 'posted',
          createdBy: user.id,
          approvedBy: user.id,
        },
        {
          tenantId: tenant.id,
          cashAccountId: kasSosial.id,
          category: 'Perawatan Fasilitas',
          description: 'Pembelian lampu sorot LED pos gerbang & kabel',
          amount: '215000.00',
          expenseDate: '2026-12-04',
          proofLabel: 'Struk Toko Listrik Jaya',
          status: 'posted',
          createdBy: user.id,
          approvedBy: user.id,
        },
        {
          tenantId: tenant.id,
          cashAccountId: kasRonda.id,
          category: 'Pemeliharaan Portal',
          description: 'Perbaikan palang portal otomatis gerbang utama',
          amount: '780000.00',
          expenseDate: '2026-12-10',
          proofLabel: 'Penawaran Teknisi Portal',
          status: 'pending_approval',
          createdBy: user.id,
        },
      ])
      .returning();

    await tx.insert(ledgerEntries).values([
      {
        tenantId: tenant.id,
        cashAccountId: kasSampah.id,
        entryType: 'expense',
        amount: exp1.amount,
        direction: -1,
        sourceType: 'expense',
        sourceId: exp1.id,
        description: `Pengeluaran [${exp1.category}]: ${exp1.description}`,
        postedAt: new Date('2026-11-28T16:00:00Z'),
        postedBy: user.id,
      },
      {
        tenantId: tenant.id,
        cashAccountId: kasRonda.id,
        entryType: 'expense',
        amount: exp2.amount,
        direction: -1,
        sourceType: 'expense',
        sourceId: exp2.id,
        description: `Pengeluaran [${exp2.category}]: ${exp2.description}`,
        postedAt: new Date('2026-11-30T17:00:00Z'),
        postedBy: user.id,
      },
      {
        tenantId: tenant.id,
        cashAccountId: kasSosial.id,
        entryType: 'expense',
        amount: exp3.amount,
        direction: -1,
        sourceType: 'expense',
        sourceId: exp3.id,
        description: `Pengeluaran [${exp3.category}]: ${exp3.description}`,
        postedAt: new Date('2026-12-04T11:30:00Z'),
        postedBy: user.id,
      },
    ]);

    await tx.insert(announcements).values([
      {
        tenantId: tenant.id,
        title: 'Kerja Bakti Pembersihan Saluran Air Lingkungan',
        body: 'Diimbau kepada seluruh warga Blok A dan Blok B untuk berpartisipasi dalam kerja bakti rutin hari Minggu, 13 Desember 2026 pukul 07.00 WIB di area taman depan.',
        category: 'Kegiatan Warga',
        visibility: 'public',
        publishedAt: new Date('2026-12-08T08:00:00Z'),
        createdBy: user.id,
      },
      {
        tenantId: tenant.id,
        title: 'Laporan Transparansi Kas RT Periode November 2026',
        body: 'Rekapitulasi kas Kebersihan, Keamanan, dan Sosial periode November telah diverifikasi dan tersedia di menu Laporan untuk seluruh warga.',
        category: 'Keuangan',
        visibility: 'public',
        publishedAt: new Date('2026-12-02T09:00:00Z'),
        createdBy: user.id,
      },
      {
        tenantId: tenant.id,
        title: 'Jadwal Pengangkutan Sampah Akhir Tahun',
        body: 'Pengangkutan sampah organik dan anorganik berjalan normal setiap Senin, Rabu, dan Jumat pagi. Mohon pilah sampah plastik sebelum diletakkan di bak depan.',
        category: 'Kebersihan',
        visibility: 'residents',
        publishedAt: new Date('2026-12-05T07:30:00Z'),
        createdBy: user.id,
      },
    ]);

    await writeAuditLog(tx, {
      tenantId: tenant.id,
      actor: user,
      action: 'tenant.demo_workspace_initialized',
      entityType: 'tenant',
      entityId: tenant.id,
      afterData: {
        tenantName: tenant.name,
        households: createdHouseholds.length,
        cashAccounts: 3,
      },
    });

    return { tenant, membership };
  });
}
