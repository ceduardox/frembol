'use server'

import { z } from 'zod'
import { db } from '@/lib/db'
import { withAuth } from '@/lib/with-auth'
import { earnedLineTotal } from '@/lib/tax'
import { workshopTimeZone } from '@/lib/workshop-timezone'
import { workshopDayRange } from '@/lib/workshop-datetime'
import { zonedDayKey } from '@/lib/timezone'
import { isValidIsoDate, todayIso } from '../Lib/salaryPeriod'

const round = (value: number) => Math.round(value * 100) / 100

const rangeSchema = z.object({
  startDate: z.string().refine(isValidIsoDate, 'Invalid start date'),
  endDate: z.string().refine(isValidIsoDate, 'Invalid end date'),
})

export interface DailyProfitPart {
  name: string
  quantity: number
  unitCost: number
  total: number
}

export interface DailyProfitJob {
  id: string
  orderNumber: string
  title: string
  customer: string
  vehicle: string
  revenue: number
  partsCost: number
  materials: string
  parts: DailyProfitPart[]
}

export interface DailyProfitWorker {
  id: string
  name: string
  dailyCost: number
}

export interface DailyProfitRow {
  date: string
  revenue: number
  partsCost: number
  salaryCost: number
  utility: number
  jobs: DailyProfitJob[]
  workers: DailyProfitWorker[]
}

export async function getDailyProfitReport(input: unknown) {
  const data = rangeSchema.parse(input)
  if (data.startDate > data.endDate) throw new Error('The start date must be before the end date')

  return withAuth(async (ctx) => {
    if (!ctx.isAdmin) throw new Error('Only owners and admins can see this report.')

    const tz = await workshopTimeZone(ctx.organizationId)
    const { gte, lt } = workshopDayRange(data.startDate, data.endDate, tz, {
      start: new Date(),
      end: new Date(),
    })

    const records = await db.serviceRecord.findMany({
      where: {
        organizationId: ctx.organizationId,
        isProforma: false,
        OR: [
          { startDateTime: { gte, lt } },
          { startDateTime: null, serviceDate: { gte, lt } },
        ],
      },
      select: {
        id: true,
        invoiceNumber: true,
        title: true,
        serviceDate: true,
        startDateTime: true,
        totalAmount: true,
        cost: true,
        taxRate: true,
        taxInclusive: true,
        subtotal: true,
        discountAmount: true,
        customer: { select: { name: true } },
        vehicle: {
          select: {
            make: true,
            model: true,
            licensePlate: true,
            customer: { select: { name: true } },
          },
        },
        partItems: { select: { name: true, total: true, unitCost: true, quantity: true } },
        laborItems: { select: { total: true } },
      },
      orderBy: [{ startDateTime: 'asc' }, { serviceDate: 'asc' }],
    })

    const byDay = new Map<string, DailyProfitRow>()
    const ensureDay = (date: string) => {
      let row = byDay.get(date)
      if (!row) {
        row = {
          date,
          revenue: 0,
          partsCost: 0,
          salaryCost: 0,
          utility: 0,
          jobs: [],
          workers: [],
        }
        byDay.set(date, row)
      }
      return row
    }

    for (const record of records) {
      const date = zonedDayKey(record.startDateTime ?? record.serviceDate, tz)
      const row = ensureDay(date)
      const partsRevenue = record.partItems.reduce(
        (sum, part) => sum + earnedLineTotal(part.total, record),
        0
      )
      const laborRevenue = record.laborItems.reduce(
        (sum, labor) => sum + earnedLineTotal(labor.total, record),
        0
      )
      const revenue =
        partsRevenue + laborRevenue > 0
          ? partsRevenue + laborRevenue
          : record.totalAmount > 0
            ? record.totalAmount
            : record.cost
      const partsCost = record.partItems.reduce(
        (sum, part) => sum + part.unitCost * part.quantity,
        0
      )

      row.revenue = round(row.revenue + revenue)
      row.partsCost = round(row.partsCost + partsCost)
      row.jobs.push({
        id: record.id,
        orderNumber: record.invoiceNumber || `OT-${record.id.slice(-8).toUpperCase()}`,
        title: record.title,
        customer: record.customer?.name || record.vehicle?.customer?.name || '',
        vehicle: record.vehicle
          ? [record.vehicle.make, record.vehicle.model, record.vehicle.licensePlate]
              .filter(Boolean)
              .join(' ')
          : '',
        revenue: round(revenue),
        partsCost: round(partsCost),
        materials: record.partItems
          .map((part) => `${part.name} ×${part.quantity}`)
          .join(', '),
        parts: record.partItems.map((part) => ({
          name: part.name,
          quantity: part.quantity,
          unitCost: round(part.unitCost),
          total: round(part.unitCost * part.quantity),
        })),
      })
    }

    const attendance = await db.salaryAttendance.findMany({
      where: {
        organizationId: ctx.organizationId,
        date: { gte: data.startDate, lte: data.endDate },
      },
      select: {
        date: true,
        profile: {
          select: { id: true, name: true, monthlyAmount: true, dailyRate: true },
        },
      },
    })

    for (const present of attendance) {
      const row = ensureDay(present.date)
      const dailyCost =
        present.profile.dailyRate && present.profile.dailyRate > 0
          ? present.profile.dailyRate
          : present.profile.monthlyAmount / 30
      row.salaryCost = round(row.salaryCost + dailyCost)
      row.workers.push({
        id: present.profile.id,
        name: present.profile.name,
        dailyCost: round(dailyCost),
      })
    }

    const days = [...byDay.values()]
      .map((row) => ({ ...row, utility: round(row.revenue - row.partsCost - row.salaryCost) }))
      .sort((a, b) => b.date.localeCompare(a.date))

    const totals = days.reduce(
      (sum, row) => ({
        revenue: round(sum.revenue + row.revenue),
        partsCost: round(sum.partsCost + row.partsCost),
        salaryCost: round(sum.salaryCost + row.salaryCost),
        utility: round(sum.utility + row.utility),
      }),
      { revenue: 0, partsCost: 0, salaryCost: 0, utility: 0 }
    )

    return { days, totals }
  })
}


export interface JobProfitPart {
  id: string
  name: string
  partNumber: string | null
  quantity: number
  unitCost: number
  unitPrice: number
  total: number
  /** Revenue after job tax/discount, matching workAmount. */
  revenue?: number
  inventoryPartId: string | null
  showInPdf?: boolean
}

export interface JobProfitLabor {
  id: string
  description: string
  rate: number
  quantity: number
  total: number
}

export interface JobProfitPayment {
  id: string
  date: string
  amount: number
  method: string
  receivedBy: string | null
}

export interface JobProfitRow {
  id: string
  date: string
  orderNumber: string
  customer: string
  vehicle: string
  title: string
  workAmount: number
  laborAmount: number
  partsCost: number
  utility: number
  paid: number
  credit: number
  receivedBy: string
  parts: JobProfitPart[]
  labor: JobProfitLabor[]
  payments: JobProfitPayment[]
}

export async function getJobProfitReport(input: unknown) {
  const data = rangeSchema.parse(input)
  if (data.startDate > data.endDate) throw new Error('The start date must be before the end date')

  return withAuth(async (ctx) => {
    if (!ctx.isAdmin) throw new Error('Only owners and admins can see this report.')

    const tz = await workshopTimeZone(ctx.organizationId)
    const { gte, lt } = workshopDayRange(data.startDate, data.endDate, tz, {
      start: new Date(),
      end: new Date(),
    })

    const records = await db.serviceRecord.findMany({
      where: {
        organizationId: ctx.organizationId,
        isProforma: false,
        OR: [
          { startDateTime: { gte, lt } },
          { startDateTime: null, serviceDate: { gte, lt } },
        ],
      },
      select: {
        id: true,
        invoiceNumber: true,
        title: true,
        serviceDate: true,
        startDateTime: true,
        totalAmount: true,
        cost: true,
        taxRate: true,
        taxInclusive: true,
        subtotal: true,
        discountAmount: true,
        customer: { select: { name: true } },
        vehicle: {
          select: {
            make: true,
            model: true,
            licensePlate: true,
            customer: { select: { name: true } },
          },
        },
        partItems: {
          select: {
            id: true,
            name: true,
            partNumber: true,
            quantity: true,
            unitCost: true,
            unitPrice: true,
            total: true,
            inventoryPartId: true,
            showInPdf: true,
          },
        },
        laborItems: {
          select: { id: true, description: true, rate: true, hours: true, total: true },
        },
        payments: {
          select: { id: true, date: true, amount: true, method: true, receivedBy: true },
          orderBy: { date: 'asc' },
        },
      },
      orderBy: [{ startDateTime: 'desc' }, { serviceDate: 'desc' }],
    })

    const rows: JobProfitRow[] = records.map((record) => {
      const partsRevenue = record.partItems.reduce(
        (sum, part) => sum + earnedLineTotal(part.total, record),
        0
      )
      const laborRevenue = record.laborItems.reduce(
        (sum, labor) => sum + earnedLineTotal(labor.total, record),
        0
      )
      const workAmount =
        partsRevenue + laborRevenue > 0
          ? partsRevenue + laborRevenue
          : record.totalAmount > 0
            ? record.totalAmount
            : record.cost
      const partsCost = record.partItems.reduce(
        (sum, part) => sum + part.unitCost * part.quantity,
        0
      )
      const paid = record.payments.reduce((sum, payment) => sum + payment.amount, 0)
      const received = new Map<string, number>()
      for (const payment of record.payments) {
        if (!payment.receivedBy) continue
        received.set(payment.receivedBy, (received.get(payment.receivedBy) ?? 0) + payment.amount)
      }

      return {
        id: record.id,
        date: zonedDayKey(record.startDateTime ?? record.serviceDate, tz),
        orderNumber: record.invoiceNumber || `OT-${record.id.slice(-8).toUpperCase()}`,
        customer: record.customer?.name || record.vehicle?.customer?.name || '',
        vehicle: record.vehicle
          ? [record.vehicle.make, record.vehicle.model, record.vehicle.licensePlate]
              .filter(Boolean)
              .join(' ')
          : '',
        title: record.title,
        workAmount: round(workAmount),
        laborAmount: round(laborRevenue),
        partsCost: round(partsCost),
        utility: round(workAmount - partsCost),
        paid: round(paid),
        credit: round(Math.max(0, workAmount - paid)),
        receivedBy: [...received.entries()]
          .map(([name, amount]) => `${name} ${amount.toFixed(2)}`)
          .join(' · '),
        parts: record.partItems.map((part) => ({
          ...part,
          total: round(part.total),
          revenue: round(earnedLineTotal(part.total, record)),
          unitCost: round(part.unitCost),
          unitPrice: round(part.unitPrice),
        })),
        labor: record.laborItems.map((labor) => ({
          id: labor.id,
          description: labor.description,
          rate: round(labor.rate),
          quantity: labor.hours,
          total: round(labor.total),
        })),
        payments: record.payments.map((payment) => ({
          id: payment.id,
          date: zonedDayKey(payment.date, tz),
          amount: round(payment.amount),
          method: payment.method,
          receivedBy: payment.receivedBy,
        })),
      }
    })

    return { rows }
  })
}
export async function getDefaultProfitRange() {
  return { startDate: addDaysIso(todayIso(), -30), endDate: todayIso() }
}

function addDaysIso(value: string, days: number) {
  const date = new Date(`${value}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}


