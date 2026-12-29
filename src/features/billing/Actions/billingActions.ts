'use server'

import { db } from '@/lib/db'
import { withAuth } from '@/lib/with-auth'
import { PermissionAction, PermissionSubject } from '@/lib/permissions'
import { Prisma } from '@/generated/prisma/client'
import { effectiveDateSql } from '@/lib/date-sort'

interface BillingSummary {
  totalRevenue: number
  totalPaid: number
  outstanding: number
  paidCount: number
  unpaidCount: number
  partialCount: number
}

async function getBillingSummary(
  organizationId: string,
  filters: Prisma.Sql,
  statusCondition: Prisma.Sql,
  deliveryCondition: Prisma.Sql
): Promise<BillingSummary> {
  const baseSub = Prisma.sql`
    SELECT
      sr.id,
      sr."manuallyPaid" AS manually_paid,
      CASE WHEN sr."totalAmount" > 0 THEN sr."totalAmount" ELSE sr.cost END AS effective_total,
      CASE WHEN sr."manuallyPaid" = true
        THEN CASE WHEN sr."totalAmount" > 0 THEN sr."totalAmount" ELSE sr.cost END
        ELSE COALESCE((SELECT SUM(p.amount) FROM "public"."payments" p WHERE p."serviceRecordId" = sr.id), 0)
      END AS paid_amount,
      sr."sentAt" AS sent_at,
      sr."viewCount" AS view_count
    FROM "public"."service_records" sr
    LEFT JOIN "public"."vehicles" v ON v.id = sr."vehicleId"
    LEFT JOIN "public"."customers" c ON c.id = COALESCE(sr."customerId", v."customerId")
    WHERE sr."organizationId" = ${organizationId}
    AND sr."isProforma" = false
    ${filters}
  `
  const [amountRows, countRows] = await Promise.all([
    db.$queryRaw<{ total_revenue: number; total_paid: number }[]>(Prisma.sql`
      SELECT
        COALESCE(SUM(sub.effective_total), 0) AS total_revenue,
        COALESCE(SUM(sub.paid_amount), 0) AS total_paid
      FROM (${baseSub}) sub
      WHERE 1=1 ${statusCondition} ${deliveryCondition}
    `),
    db.$queryRaw<
      { paid_count: bigint; unpaid_count: bigint; partial_count: bigint }[]
    >(Prisma.sql`
      SELECT
        COUNT(*) FILTER (WHERE sub.manually_paid = true OR (sub.paid_amount >= sub.effective_total AND sub.effective_total > 0)) AS paid_count,
        COUNT(*) FILTER (WHERE sub.manually_paid = false AND sub.paid_amount > 0 AND sub.paid_amount < sub.effective_total) AS partial_count,
        COUNT(*) FILTER (WHERE sub.manually_paid = false AND sub.paid_amount = 0) AS unpaid_count
      FROM (${baseSub}) sub
      WHERE 1=1 ${deliveryCondition}
    `),
  ])
  const amountRow = amountRows[0]
  const countRow = countRows[0]
  const totalRevenue = Number(amountRow?.total_revenue ?? 0)
  const totalPaid = Number(amountRow?.total_paid ?? 0)

  return {
    totalRevenue,
    totalPaid,
    outstanding: totalRevenue - totalPaid,
    paidCount: Number(countRow?.paid_count ?? 0),
    unpaidCount: Number(countRow?.unpaid_count ?? 0),
    partialCount: Number(countRow?.partial_count ?? 0),
  }
}

export async function getBillingHistory(params: {
  page?: number
  pageSize?: number
  search?: string
  status?: string
  /** 'unviewed' keeps only invoices that went out and were never opened. */
  delivery?: string
  /** Only work orders marked completed. */
  completedOnly?: boolean
  /** vehicle | brakes | wash | parts */
  jobKind?: string
  /** Inclusive ISO date bounds on the displayed invoice date. */
  from?: string
  to?: string
  /** Only records with at least one payment that has no recipient assigned. */
  unassigned?: boolean
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
}) {
  return withAuth(
    async ({ organizationId }) => {
      const page = params.page || 1
      const pageSize = params.pageSize || 20
      const skip = (page - 1) * pageSize

      // Raw SQL for every path: payment status and effective total are computed
      // values, and the displayed date is COALESCE(invoiceDate, startDateTime,
      // serviceDate) — only SQL can filter and sort by them exactly.
      {
        const searchPattern = params.search ? `%${params.search}%` : null
        const searchCondition = searchPattern
          ? Prisma.sql`AND (
            sr.title ILIKE ${searchPattern}
            OR sr."invoiceNumber" ILIKE ${searchPattern}
            OR COALESCE(c.name, '') ILIKE ${searchPattern}
            OR COALESCE(c.phone, '') ILIKE ${searchPattern}
            OR COALESCE(c.email, '') ILIKE ${searchPattern}
            OR COALESCE(c.company, '') ILIKE ${searchPattern}
            OR COALESCE(c."customerNumber", '') ILIKE ${searchPattern}
            OR COALESCE(c."taxId", '') ILIKE ${searchPattern}
            OR v.make ILIKE ${searchPattern}
            OR v.model ILIKE ${searchPattern}
            OR COALESCE(v."licensePlate", '') ILIKE ${searchPattern}
            OR COALESCE(v.vin, '') ILIKE ${searchPattern}
            OR CAST(v.year AS text) ILIKE ${searchPattern}
          )`
          : Prisma.empty

        let statusCondition: Prisma.Sql
        if (params.status === 'paid') {
          statusCondition = Prisma.sql`AND (manually_paid = true OR (paid_amount >= effective_total AND effective_total > 0))`
        } else if (params.status === 'partial') {
          statusCondition = Prisma.sql`AND manually_paid = false AND paid_amount > 0 AND paid_amount < effective_total`
        } else if (params.status === 'unpaid') {
          statusCondition = Prisma.sql`AND manually_paid = false AND paid_amount = 0`
        } else {
          statusCondition = Prisma.empty
        }

        const isoDate = (value: string | undefined) =>
          value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined
        const fromDate = isoDate(params.from)
        const toDate = isoDate(params.to)
        const fromCondition = fromDate
          ? Prisma.sql`AND COALESCE(sr."invoiceDate", sr."startDateTime", sr."serviceDate") >= ${fromDate}::date`
          : Prisma.empty
        const toCondition = toDate
          ? Prisma.sql`AND COALESCE(sr."invoiceDate", sr."startDateTime", sr."serviceDate") < (${toDate}::date + INTERVAL '1 day')`
          : Prisma.empty

        const unassignedCondition = params.unassigned
          ? Prisma.sql`AND EXISTS (SELECT 1 FROM "public"."payments" p WHERE p."serviceRecordId" = sr.id AND COALESCE(p."receivedBy", '') = '')`
          : Prisma.empty

        // Finished work only, for a workshop that bills a job once it is done.
        const completedCondition = params.completedOnly
          ? Prisma.sql`AND sr.status = 'completed'`
          : Prisma.empty

        // The line of the shop: mechanics, a part dropped off, or the wash.
        const kindCondition = params.jobKind
          ? Prisma.sql`AND sr."jobKind" = ${params.jobKind}`
          : Prisma.empty

        // Sent but never opened. A draft nobody has sent is not a chase, and
        // neither is one the customer has read, so both fall out here.
        const deliveryCondition =
          params.delivery === 'unviewed'
            ? Prisma.sql`AND sent_at IS NOT NULL AND view_count = 0`
            : Prisma.empty

        const summary = await getBillingSummary(
          organizationId,
          Prisma.sql`${searchCondition} ${fromCondition} ${toCondition} ${unassignedCondition} ${completedCondition} ${kindCondition}`,
          statusCondition,
          deliveryCondition
        )

        const countRows = await db.$queryRaw<{ cnt: bigint }[]>(Prisma.sql`
        SELECT COUNT(*) AS cnt FROM (
          SELECT
            sr.id,
            sr."manuallyPaid" AS manually_paid,
            CASE WHEN sr."totalAmount" > 0 THEN sr."totalAmount" ELSE sr.cost END AS effective_total,
            CASE WHEN sr."manuallyPaid" = true
              THEN CASE WHEN sr."totalAmount" > 0 THEN sr."totalAmount" ELSE sr.cost END
              ELSE COALESCE((SELECT SUM(p.amount) FROM "public"."payments" p WHERE p."serviceRecordId" = sr.id), 0)
            END AS paid_amount,
            sr."sentAt" AS sent_at,
            sr."viewCount" AS view_count
          FROM "public"."service_records" sr
          LEFT JOIN "public"."vehicles" v ON v.id = sr."vehicleId"
          LEFT JOIN "public"."customers" c ON c.id = COALESCE(sr."customerId", v."customerId")
          WHERE sr."organizationId" = ${organizationId}
          AND sr."isProforma" = false
          ${searchCondition}
          ${fromCondition}
          ${toCondition}
          ${unassignedCondition}
          ${completedCondition}
          ${kindCondition}
        ) sub
        WHERE 1=1 ${statusCondition} ${deliveryCondition}
      `)

        const total = Number(countRows[0]?.cnt ?? 0)

        const rows = await db.$queryRaw<
          {
            id: string
            title: string | null
            invoiceNumber: string | null
            serviceDate: Date
            startDateTime: Date | null
            invoiceDate: Date | null
            effective_total: number
            paid_amount: number
            manually_paid: boolean
            vehicle_id: string | null
            vehicle_make: string | null
            vehicle_model: string | null
            vehicle_year: number | null
            vehicle_license_plate: string | null
            customer_id: string | null
            customer_name: string | null
            sent_at: Date | null
            view_count: number
            last_viewed_at: Date | null
            work_status: string
          }[]
        >(Prisma.sql`
        SELECT
          sub.id,
          sub.title,
          sub."invoiceNumber",
          sub."serviceDate",
          sub."startDateTime",
          sub."invoiceDate",
          sub.effective_total,
          sub.paid_amount,
          sub.manually_paid,
          sub.vehicle_id,
          sub.vehicle_make,
          sub.vehicle_model,
          sub.vehicle_year,
          sub.vehicle_license_plate,
          sub.customer_id,
          sub.customer_name,
          sub.sent_at,
          sub.view_count,
          sub.last_viewed_at,
          sub.work_status
        FROM (
          SELECT
            sr.id,
            sr.title,
            sr."invoiceNumber",
            sr."serviceDate",
            sr."startDateTime",
            sr."invoiceDate",
            sr."manuallyPaid" AS manually_paid,
            CASE WHEN sr."totalAmount" > 0 THEN sr."totalAmount" ELSE sr.cost END AS effective_total,
            CASE WHEN sr."manuallyPaid" = true
              THEN CASE WHEN sr."totalAmount" > 0 THEN sr."totalAmount" ELSE sr.cost END
              ELSE COALESCE((SELECT SUM(p.amount) FROM "public"."payments" p WHERE p."serviceRecordId" = sr.id), 0)
            END AS paid_amount,
            v.id AS vehicle_id,
            v.make AS vehicle_make,
            v.model AS vehicle_model,
            v.year AS vehicle_year,
            v."licensePlate" AS vehicle_license_plate,
            c.id AS customer_id,
            c.name AS customer_name,
            sr."sentAt" AS sent_at,
            sr."viewCount" AS view_count,
            sr."lastViewedAt" AS last_viewed_at,
            sr.status AS work_status
          FROM "public"."service_records" sr
          LEFT JOIN "public"."vehicles" v ON v.id = sr."vehicleId"
          LEFT JOIN "public"."customers" c ON c.id = COALESCE(sr."customerId", v."customerId")
          WHERE sr."organizationId" = ${organizationId}
          AND sr."isProforma" = false
          ${searchCondition}
          ${fromCondition}
          ${toCondition}
          ${unassignedCondition}
          ${completedCondition}
          ${kindCondition}
        ) sub
        WHERE 1=1 ${statusCondition} ${deliveryCondition}
        ORDER BY ${(() => {
          const dir = params.sortOrder === 'asc' ? Prisma.sql`ASC` : Prisma.sql`DESC`
          switch (params.sortBy) {
            case 'invoiceNumber':
              return Prisma.sql`sub."invoiceNumber" ${dir} NULLS LAST`
            case 'title':
              return Prisma.sql`sub.title ${dir}`
            case 'vehicle':
              return Prisma.sql`sub.vehicle_make ${dir}, sub.vehicle_model ${dir}, sub.vehicle_year ${dir}`
            case 'customer':
              return Prisma.sql`sub.customer_name ${dir} NULLS LAST`
            case 'total':
              return Prisma.sql`sub.effective_total ${dir}`
            case 'date':
              return Prisma.sql`${effectiveDateSql('sub')} ${dir}`
            // Grouped rather than by date: what the column is for is finding
            // the invoices that went out and were never opened, and those sit
            // between the ones never sent and the ones already read.
            case 'delivery':
              return Prisma.sql`CASE
                WHEN sub.view_count > 0 THEN 2
                WHEN sub.sent_at IS NOT NULL THEN 1
                ELSE 0
              END ${dir}, sub.last_viewed_at ${dir} NULLS LAST`
            default:
              return Prisma.sql`${effectiveDateSql('sub')} DESC`
          }
        })()}
        LIMIT ${pageSize} OFFSET ${skip}
      `)

        const recordIds = rows.map((r) => r.id)
        const [paymentRows, configuredRecipients] = await Promise.all([
          recordIds.length > 0
            ? db.payment.findMany({
                where: { serviceRecordId: { in: recordIds } },
                select: {
                  serviceRecordId: true,
                  receivedBy: true,
                  amount: true,
                  date: true,
                },
              })
            : Promise.resolve([]),
          db.paymentRecipient.findMany({
            where: { organizationId, isActive: true, canReceive: true },
            select: { name: true },
            orderBy: { name: 'asc' },
          }),
        ])
        const recipientNames = new Set(configuredRecipients.map((r) => r.name))
        recipientNames.add('')
        for (const payment of paymentRows) {
          recipientNames.add(payment.receivedBy || '')
        }
        const recipients = [...recipientNames].sort((a, b) =>
          a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)
        )
        const paymentsByRecord = new Map<string, Record<string, number>>()
        const lastPaymentByRecord = new Map<string, Date>()
        for (const payment of paymentRows) {
          const key = payment.receivedBy || ''
          const map = paymentsByRecord.get(payment.serviceRecordId) ?? {}
          map[key] = (map[key] ?? 0) + payment.amount
          paymentsByRecord.set(payment.serviceRecordId, map)
          const current = lastPaymentByRecord.get(payment.serviceRecordId)
          if (!current || payment.date > current) {
            lastPaymentByRecord.set(payment.serviceRecordId, payment.date)
          }
        }

        return {
          recipients,
          records: rows.map((r) => {
            const effectiveTotal = Number(r.effective_total)
            const paidAmount = Number(r.paid_amount)
            const manuallyPaid = r.manually_paid
            const paymentStatus =
              manuallyPaid || (paidAmount >= effectiveTotal && effectiveTotal > 0)
                ? 'paid'
                : paidAmount > 0
                  ? 'partial'
                  : 'unpaid'
            return {
              id: r.id,
              title: r.title || '',
              invoiceNumber: r.invoiceNumber,
              startDateTime: r.startDateTime,
              serviceDate: r.invoiceDate ?? r.startDateTime ?? r.serviceDate,
              totalAmount: effectiveTotal,
              totalPaid: paidAmount,
              status: paymentStatus,
              workStatus: r.work_status,
              vehicle: r.vehicle_id
                ? {
                    id: r.vehicle_id,
                    make: r.vehicle_make || '',
                    model: r.vehicle_model || '',
                    year: r.vehicle_year || 0,
                    licensePlate: r.vehicle_license_plate,
                  }
                : null,
              customer: r.customer_id ? { id: r.customer_id, name: r.customer_name || '' } : null,
              sentAt: r.sent_at,
              viewCount: Number(r.view_count ?? 0),
              lastViewedAt: r.last_viewed_at,
              lastPaymentDate: lastPaymentByRecord.get(r.id) ?? null,
              recipientPayments: paymentsByRecord.get(r.id) ?? {},
            }
          }),
          total,
          page,
          pageSize,
          totalPages: Math.ceil(total / pageSize),
          summary,
        }
      }
    },
    { requiredPermissions: [{ action: PermissionAction.READ, subject: PermissionSubject.BILLING }] }
  )
}

export async function getBillingSearchSuggestions(search: string) {
  return withAuth(
    async ({ organizationId }) => {
      const term = search.trim()
      if (!term) return []
      const pattern = `%${term}%`
      const rows = await db.$queryRaw<
        {
          id: string
          invoice_number: string | null
          title: string | null
          invoice_date: Date | null
          start_date_time: Date | null
          service_date: Date
          vehicle_id: string | null
          vehicle_make: string | null
          vehicle_model: string | null
          vehicle_year: number | null
          vehicle_license_plate: string | null
          customer_name: string | null
        }[]
      >(Prisma.sql`
        SELECT
          sr.id,
          sr."invoiceNumber" AS invoice_number,
          sr.title,
          sr."invoiceDate" AS invoice_date,
          sr."startDateTime" AS start_date_time,
          sr."serviceDate" AS service_date,
          v.id AS vehicle_id,
          v.make AS vehicle_make,
          v.model AS vehicle_model,
          v.year AS vehicle_year,
          v."licensePlate" AS vehicle_license_plate,
          c.name AS customer_name
        FROM "public"."service_records" sr
        LEFT JOIN "public"."vehicles" v ON v.id = sr."vehicleId"
        LEFT JOIN "public"."customers" c ON c.id = COALESCE(sr."customerId", v."customerId")
        WHERE sr."organizationId" = ${organizationId}
          AND sr."isProforma" = false
          AND (
            sr.title ILIKE ${pattern}
            OR sr."invoiceNumber" ILIKE ${pattern}
            OR COALESCE(c.name, '') ILIKE ${pattern}
            OR COALESCE(c.phone, '') ILIKE ${pattern}
            OR COALESCE(c.email, '') ILIKE ${pattern}
            OR COALESCE(c.company, '') ILIKE ${pattern}
            OR COALESCE(c."customerNumber", '') ILIKE ${pattern}
            OR COALESCE(c."taxId", '') ILIKE ${pattern}
            OR v.make ILIKE ${pattern}
            OR v.model ILIKE ${pattern}
            OR COALESCE(v."licensePlate", '') ILIKE ${pattern}
            OR COALESCE(v.vin, '') ILIKE ${pattern}
            OR CAST(v.year AS text) ILIKE ${pattern}
          )
        ORDER BY COALESCE(sr."invoiceDate", sr."startDateTime", sr."serviceDate") DESC
        LIMIT 8
      `)
      return rows.map((row) => ({
        id: row.id,
        invoiceNumber: row.invoice_number,
        title: row.title || '',
        date: row.invoice_date ?? row.start_date_time ?? row.service_date,
        vehicleId: row.vehicle_id,
        customerName: row.customer_name || '',
        vehicleMake: row.vehicle_make || '',
        vehicleModel: row.vehicle_model || '',
        vehicleYear: row.vehicle_year,
        vehiclePlate: row.vehicle_license_plate || '',
      }))
    },
    { requiredPermissions: [{ action: PermissionAction.READ, subject: PermissionSubject.BILLING }] }
  )
}
