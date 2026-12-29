import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import type {
  CashFlowDay,
  JobReferentialModel,
  JobReferentialRow,
  PlanillaStatusTone,
} from '../Lib/planilla'

export interface ProfitPlanillaPdfProps {
  workshopName: string
  rangeLabel: string
  generatedLabel: string
  logoDataUri?: string
  pageSize?: 'letter' | 'legal'
  textScale?: number
  days: CashFlowDay[]
  totals: {
    received: string
    operating: string
    inventory: string
    expenses: string
    net: string
  }
  receivable: {
    total: string
    count: number
  }
  payable?: {
    total: string
    overdue: string
    count: number
  }
  jobs?: JobReferentialModel
  hiddenColumns?: string[]
  labels: {
    title: string
    subtitle: string
    date: string
    type: string
    orderNumber: string
    customer: string
    detail: string
    person: string
    method: string
    income: string
    expense: string
    net: string
    totals: string
    generated: string
    footer: string
    empty: string
    received: string
    operating: string
    inventory: string
    receivable: string
    payable: string
    overdue: string
    cashBasisNote: string
    referentialTitle: string
    referentialNote: string
    referentialEmpty: string
    labor: string
    partsCharged: string
    materialUsed: string
    jobUtility: string
    paid: string
    credit: string
    status: string
    pending: string
    partial: string
    paidStatus: string
    manualPaidMemo: string
  }
}

type CashColumnKey =
  | 'date'
  | 'type'
  | 'orderNumber'
  | 'customer'
  | 'detail'
  | 'person'
  | 'method'
  | 'income'
  | 'expense'
  | 'net'

interface CashColumnDef {
  key: CashColumnKey
  labelKey: keyof ProfitPlanillaPdfProps['labels']
  width: number
  align?: 'left' | 'center' | 'right'
}

const cashColumns: CashColumnDef[] = [
  { key: 'date', labelKey: 'date', width: 42, align: 'center' },
  { key: 'type', labelKey: 'type', width: 52, align: 'center' },
  { key: 'orderNumber', labelKey: 'orderNumber', width: 48, align: 'center' },
  { key: 'customer', labelKey: 'customer', width: 92 },
  { key: 'detail', labelKey: 'detail', width: 170 },
  { key: 'person', labelKey: 'person', width: 62 },
  { key: 'method', labelKey: 'method', width: 48, align: 'center' },
  { key: 'income', labelKey: 'income', width: 50, align: 'right' },
  { key: 'expense', labelKey: 'expense', width: 50, align: 'right' },
  { key: 'net', labelKey: 'net', width: 50, align: 'right' },
]

const styles = StyleSheet.create({
  page: {
    padding: 22,
    fontFamily: 'Helvetica',
    fontSize: 6.4,
    color: '#111827',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 8,
  },
  logo: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 6,
    textAlign: 'center',
  },
  logoImage: {
    width: 44,
    height: 44,
    objectFit: 'contain',
  },
  titleBlock: { alignItems: 'center' },
  title: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 14,
    letterSpacing: 0.8,
  },
  subtitle: {
    marginTop: 2,
    fontFamily: 'Helvetica-Bold',
    fontSize: 6.4,
  },
  generated: {
    marginTop: 2,
    fontSize: 6,
    color: '#4b5563',
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
  },
  summaryCard: {
    flex: 1,
    borderWidth: 0.7,
    borderColor: '#94a3b8',
    borderRadius: 3,
    paddingVertical: 4,
    paddingHorizontal: 6,
    backgroundColor: '#f8fafc',
  },
  summaryLabel: {
    fontSize: 5.2,
    color: '#475569',
    textTransform: 'uppercase',
    fontFamily: 'Helvetica-Bold',
  },
  summaryValue: {
    marginTop: 1,
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
  },
  inText: { color: '#047857' },
  outText: { color: '#be123c' },
  table: {
    borderWidth: 0.8,
    borderColor: '#111827',
    marginTop: 4,
  },
  headRow: {
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    borderBottomWidth: 0.8,
    borderBottomColor: '#111827',
  },
  headCell: {
    paddingVertical: 4,
    paddingHorizontal: 2,
    borderRightWidth: 0.5,
    borderRightColor: '#64748b',
    fontFamily: 'Helvetica-Bold',
    textAlign: 'center',
  },
  dayRow: {
    backgroundColor: '#f1f5f9',
    borderBottomWidth: 0.6,
    borderBottomColor: '#64748b',
  },
  dayCell: {
    paddingVertical: 3,
    paddingHorizontal: 4,
    fontFamily: 'Helvetica-Bold',
    fontSize: 6,
    textTransform: 'uppercase',
    color: '#0f172a',
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 0.4,
    borderBottomColor: '#cbd5e1',
  },
  cell: {
    paddingVertical: 3,
    paddingHorizontal: 2,
    borderRightWidth: 0.4,
    borderRightColor: '#cbd5e1',
  },
  cellLast: { borderRightWidth: 0 },
  cellText: { lineHeight: 1.18 },
  center: { textAlign: 'center' },
  right: { textAlign: 'right' },
  bold: { fontFamily: 'Helvetica-Bold' },
  totalsRow: {
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    borderTopWidth: 1,
    borderTopColor: '#111827',
  },
  totalCell: {
    paddingVertical: 4,
    paddingHorizontal: 2,
    borderRightWidth: 0.4,
    borderRightColor: '#64748b',
    fontFamily: 'Helvetica-Bold',
  },
  footerNote: {
    marginTop: 6,
    fontSize: 5.8,
    color: '#475569',
  },
  footer: {
    position: 'absolute',
    bottom: 10,
    left: 22,
    right: 22,
    paddingTop: 3,
    borderTopWidth: 0.5,
    borderTopColor: '#cbd5e1',
    color: '#6b7280',
    fontSize: 5.4,
    textAlign: 'center',
  },
  statusPending: { color: '#b45309', fontFamily: 'Helvetica-Bold' },
  statusPartial: { color: '#b45309', fontFamily: 'Helvetica-Bold' },
  statusPaid: { color: '#047857', fontFamily: 'Helvetica-Bold' },
})

function splitDays(days: CashFlowDay[], rowsPerPage: number): CashFlowDay[][] {
  const pages: CashFlowDay[][] = []
  let page: CashFlowDay[] = []
  let count = 0
  const flush = () => {
    if (page.length > 0) {
      pages.push(page)
      page = []
      count = 0
    }
  }
  for (const day of days) {
    let remaining = day.rows
    while (remaining.length > 0) {
      if (count >= rowsPerPage) flush()
      const take = remaining.slice(0, Math.max(1, rowsPerPage - count))
      page.push({ ...day, rows: take })
      count += take.length
      remaining = remaining.slice(take.length)
      if (remaining.length > 0) flush()
    }
    if (count >= rowsPerPage) flush()
  }
  flush()
  return pages
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size))
  }
  return chunks
}

function PdfHeader({
  workshopName,
  title,
  rangeLabel,
  generatedLabel,
  generated,
  logoDataUri,
  fontScale,
}: {
  workshopName: string
  title: string
  rangeLabel: string
  generatedLabel: string
  generated: string
  logoDataUri?: string
  fontScale: number
}) {
  const logoText =
    workshopName.trim().toUpperCase().length <= 10
      ? workshopName.trim().toUpperCase()
      : workshopName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((word) => word.slice(0, 1))
          .join('')
          .toUpperCase()
  return (
    <View style={styles.header}>
      <View style={styles.logo}>
        {logoDataUri ? (
          <Image src={logoDataUri} style={styles.logoImage} />
        ) : (
          <Text style={styles.logoText}>{logoText || 'F'}</Text>
        )}
      </View>
      <View style={styles.titleBlock}>
        <Text style={[styles.title, { fontSize: 13 * fontScale }]}>{title}</Text>
        <Text style={[styles.subtitle, { fontSize: 6.4 * fontScale }]}>{rangeLabel}</Text>
        <Text style={[styles.generated, { fontSize: 6 * fontScale }]}>
          {generated}: {generatedLabel}
        </Text>
      </View>
    </View>
  )
}

function statusStyle(tone: PlanillaStatusTone) {
  return tone === 'paid'
    ? styles.statusPaid
    : tone === 'partial'
      ? styles.statusPartial
      : styles.statusPending
}

export function ProfitPlanillaPdf({
  workshopName,
  rangeLabel,
  generatedLabel,
  logoDataUri,
  pageSize = 'legal',
  textScale = 1,
  days,
  totals,
  receivable,
  payable,
  jobs,
  hiddenColumns = [],
  labels,
}: ProfitPlanillaPdfProps) {
  const pageLetter = pageSize === 'letter'
  const fontScale = textScale * (pageLetter ? 0.85 : 1)
  const contentWidth = pageLetter ? 748 : 964
  const rowsPerPage =
    textScale >= 1.4 ? 14 : textScale >= 1.2 ? 16 : pageLetter ? 20 : 22
  const hidden = new Set(hiddenColumns)
  const visibleColumns = cashColumns.filter((column) => !hidden.has(column.key))
  const baseWidth = visibleColumns.reduce((sum, column) => sum + column.width, 0)
  const baseScale = baseWidth > 0 ? Math.min(3, contentWidth / baseWidth) : 1
  const columns = visibleColumns.map((column) => ({
    ...column,
    width: column.width * baseScale,
  }))
  const firstTotalColumn = columns.findIndex((column) =>
    ['income', 'expense', 'net'].includes(column.key)
  )
  const labelSpan = firstTotalColumn === -1 ? columns.length : firstTotalColumn
  const labelWidth = columns
    .slice(0, labelSpan)
    .reduce((sum, column) => sum + column.width, 0)
  const pages = splitDays(days, rowsPerPage)
  const pagesToRender = pages.length > 0 ? pages : [[]]
  const totalValues: Partial<Record<CashColumnKey, string>> = {
    income: totals.received,
    expense: totals.expenses,
    net: totals.net,
  }
  const jobRows = jobs?.rows ?? []
  const jobChunks = chunk(jobRows, rowsPerPage + 2)
  const jobWidths = {
    date: 46,
    order: 52,
    customer: 110,
    labor: 54,
    parts: 58,
    materials: 130,
    utility: 58,
    paid: 54,
    credit: 54,
    status: 78,
  }
  const jobBaseWidth = Object.values(jobWidths).reduce((sum, value) => sum + value, 0)
  const jobScale = Math.min(3, contentWidth / jobBaseWidth)
  const jobCols: { key: keyof typeof jobWidths; label: string; width: number; align?: 'left' | 'right' | 'center' }[] = [
    { key: 'date', label: labels.date, width: jobWidths.date * jobScale, align: 'center' },
    { key: 'order', label: labels.orderNumber, width: jobWidths.order * jobScale, align: 'center' },
    { key: 'customer', label: labels.customer, width: jobWidths.customer * jobScale },
    { key: 'labor', label: labels.labor, width: jobWidths.labor * jobScale, align: 'right' },
    { key: 'parts', label: labels.partsCharged, width: jobWidths.parts * jobScale, align: 'right' },
    { key: 'materials', label: labels.materialUsed, width: jobWidths.materials * jobScale, align: 'right' },
    { key: 'utility', label: labels.jobUtility, width: jobWidths.utility * jobScale, align: 'right' },
    { key: 'paid', label: labels.paid, width: jobWidths.paid * jobScale, align: 'right' },
    { key: 'credit', label: labels.credit, width: jobWidths.credit * jobScale, align: 'right' },
    { key: 'status', label: labels.status, width: jobWidths.status * jobScale, align: 'center' },
  ]
  const jobValue = (row: JobReferentialRow, key: keyof typeof jobWidths) => {
    if (key === 'order') return row.orderNumber
    if (key === 'parts') return row.partsCharged
    return row[key]
  }

  return (
    <Document>
      {pagesToRender.map((pageDays, pageIndex) => {
        const isLast = pageIndex === pagesToRender.length - 1
        return (
          <Page
            key={`cash-page-${pageIndex}`}
            size={pageLetter ? 'LETTER' : 'LEGAL'}
            orientation="landscape"
            style={styles.page}
          >
            <PdfHeader
              workshopName={workshopName}
              title={labels.title}
              rangeLabel={rangeLabel}
              generatedLabel={generatedLabel}
              generated={labels.generated}
              logoDataUri={logoDataUri}
              fontScale={fontScale}
            />

            <View style={styles.summaryRow}>
              <SummaryCard
                label={labels.received}
                value={totals.received}
                style={styles.inText}
                fontScale={fontScale}
              />
              <SummaryCard
                label={labels.operating}
                value={totals.operating}
                style={styles.outText}
                fontScale={fontScale}
              />
              <SummaryCard
                label={labels.inventory}
                value={totals.inventory}
                style={styles.outText}
                fontScale={fontScale}
              />
              <SummaryCard
                label={labels.net}
                value={totals.net}
                style={totals.net.trim().startsWith('-') ? styles.outText : styles.inText}
                fontScale={fontScale}
              />
              <SummaryCard
                label={labels.receivable}
                value={receivable.total}
                fontScale={fontScale}
              />
              {payable && (
                <SummaryCard
                  label={labels.payable}
                  value={payable.total}
                  style={payable.overdue !== '0' && payable.overdue !== '0.00' ? styles.outText : undefined}
                  fontScale={fontScale}
                />
              )}
            </View>

            <View style={styles.table}>
              <View style={styles.headRow} fixed>
                {columns.map((column) => (
                  <Text
                    key={column.key}
                    style={[
                      styles.headCell,
                      { width: column.width, fontSize: 5.8 * fontScale },
                    ]}
                  >
                    {labels[column.labelKey]}
                  </Text>
                ))}
              </View>

              {pageDays.length === 0 && (
                <View style={styles.row}>
                  <Text
                    style={[
                      styles.cell,
                      styles.center,
                      { flex: 1, paddingVertical: 14, fontSize: 6.4 * fontScale },
                    ]}
                  >
                    {labels.empty}
                  </Text>
                </View>
              )}

              {pageDays.map((day) => (
                <View key={`${day.dateKey}-${pageIndex}-${day.rows[0]?.id ?? 'day'}`}>
                  <View style={styles.dayRow} wrap={false}>
                    <Text style={[styles.dayCell, { fontSize: 6 * fontScale }]}>
                      {day.dayLabel} — {day.dateLabel}
                    </Text>
                  </View>
                  {day.rows.map((row, index) => (
                    <View
                      key={`${row.id}-${index}`}
                      style={styles.row}
                      wrap={false}
                    >
                      {columns.map((column, columnIndex) => (
                        <Cell
                          key={column.key}
                          text={(row[column.key] as string) || ''}
                          width={column.width}
                          align={column.align}
                          fontScale={fontScale}
                          last={columnIndex === columns.length - 1}
                          tone={column.key === 'net' ? row.netTone : undefined}
                        />
                      ))}
                    </View>
                  ))}
                </View>
              ))}

              {isLast && (
                <View style={styles.totalsRow} wrap={false}>
                  {labelSpan > 0 && (
                    <Text
                      style={[
                        styles.totalCell,
                        { width: labelWidth, fontSize: 6.2 * fontScale },
                      ]}
                    >
                      {labels.totals.toUpperCase()}
                    </Text>
                  )}
                  {columns.slice(Math.max(0, labelSpan)).map((column, index) => (
                    <Text
                      key={`total-${column.key}`}
                      style={[
                        styles.totalCell,
                        totalValues[column.key] ? styles.right : {},
                        { width: column.width, fontSize: 6.2 * fontScale },
                        index === columns.slice(Math.max(0, labelSpan)).length - 1
                          ? styles.cellLast
                          : {},
                      ]}
                    >
                      {totalValues[column.key] ?? ''}
                    </Text>
                  ))}
                </View>
              )}
            </View>

            {isLast && (
              <Text style={[styles.footerNote, { fontSize: 5.8 * fontScale }]}>
                {labels.cashBasisNote} {labels.receivable}: {receivable.total} ({receivable.count})
                {payable
                  ? ` · ${labels.payable}: ${payable.total} (${payable.count}) · ${labels.overdue}: ${payable.overdue}`
                  : ''}
              </Text>
            )}

            <Text style={styles.footer} fixed>
              {labels.footer}
            </Text>
          </Page>
        )
      })}

      {jobs &&
        (jobChunks.length > 0 ? (
          jobChunks.map((rows, pageIndex) => (
            <Page
              key={`jobs-page-${pageIndex}`}
              size={pageLetter ? 'LETTER' : 'LEGAL'}
              orientation="landscape"
              style={styles.page}
            >
              <PdfHeader
                workshopName={workshopName}
                title={labels.referentialTitle}
                rangeLabel={rangeLabel}
                generatedLabel={generatedLabel}
                generated={labels.generated}
                logoDataUri={logoDataUri}
                fontScale={fontScale}
              />
              <Text style={[styles.footerNote, { marginTop: 0, marginBottom: 6, fontSize: 5.8 * fontScale }]}>
                {labels.referentialNote}
              </Text>
              <View style={styles.table}>
                <View style={styles.headRow}>
                  {jobCols.map((column) => (
                    <Text
                      key={column.key}
                      style={[
                        styles.headCell,
                        { width: column.width, fontSize: 5.8 * fontScale },
                      ]}
                    >
                      {column.label}
                    </Text>
                  ))}
                </View>
                {rows.map((row) => (
                  <View key={row.id} style={styles.row} wrap={false}>
                    {jobCols.map((column) => (
                      <Cell
                        key={column.key}
                        text={jobValue(row, column.key) || ''}
                        width={column.width}
                        align={column.align}
                        fontScale={fontScale}
                        last={column.key === 'status'}
                        tone={
                          column.key === 'credit' && row.credit !== '0.00'
                            ? 'out'
                            : column.key === 'utility' && row.utility.startsWith('-')
                              ? 'out'
                              : column.key === 'paid'
                                ? 'in'
                                : undefined
                        }
                        statusTone={column.key === 'status' ? row.statusTone : undefined}
                        extra={
                          column.key === 'status' && row.manualPaidMemo
                            ? row.manualPaidMemo
                            : undefined
                        }
                      />
                    ))}
                  </View>
                ))}
                {pageIndex === jobChunks.length - 1 && (
                  <View style={styles.totalsRow} wrap={false}>
                    <Text style={[styles.totalCell, { width: jobCols[0].width + jobCols[1].width + jobCols[2].width, fontSize: 6.2 * fontScale }]}>
                      {labels.totals.toUpperCase()}
                    </Text>
                    {jobCols.slice(3).map((column, index) => {
                      const value =
                        column.key === 'labor'
                          ? jobs.totals.labor
                          : column.key === 'parts'
                            ? jobs.totals.partsCharged
                            : column.key === 'materials'
                              ? jobs.totals.materialsCost
                              : column.key === 'utility'
                                ? jobs.totals.utility
                                : column.key === 'paid'
                                  ? jobs.totals.paid
                                  : column.key === 'credit'
                                    ? jobs.totals.credit
                                    : ''
                      return (
                        <Text
                          key={`job-total-${column.key}`}
                          style={[
                            styles.totalCell,
                            value ? styles.right : {},
                            { width: column.width, fontSize: 6.2 * fontScale },
                            index === jobCols.slice(3).length - 1 ? styles.cellLast : {},
                          ]}
                        >
                          {value}
                        </Text>
                      )
                    })}
                  </View>
                )}
              </View>
              <Text style={styles.footer} fixed>
                {labels.footer}
              </Text>
            </Page>
          ))
        ) : (
          <Page
            size={pageLetter ? 'LETTER' : 'LEGAL'}
            orientation="landscape"
            style={styles.page}
          >
            <PdfHeader
              workshopName={workshopName}
              title={labels.referentialTitle}
              rangeLabel={rangeLabel}
              generatedLabel={generatedLabel}
              generated={labels.generated}
              logoDataUri={logoDataUri}
              fontScale={fontScale}
            />
            <Text style={[styles.footerNote, { fontSize: 6.4 * fontScale }]}>
              {labels.referentialEmpty}
            </Text>
            <Text style={styles.footer} fixed>
              {labels.footer}
            </Text>
          </Page>
        ))}
    </Document>
  )
}

function SummaryCard({
  label,
  value,
  style,
  fontScale,
}: {
  label: string
  value: string
  style?: { color?: string }
  fontScale: number
}) {
  return (
    <View style={styles.summaryCard}>
      <Text style={[styles.summaryLabel, { fontSize: 5.2 * fontScale }]}>{label}</Text>
      <Text style={[styles.summaryValue, { fontSize: 8 * fontScale }, style ?? {}]}>
        {value}
      </Text>
    </View>
  )
}

function Cell({
  text,
  width,
  align = 'left',
  last = false,
  fontScale = 1,
  tone,
  statusTone,
  extra,
}: {
  text: string
  width: number
  align?: 'left' | 'center' | 'right'
  last?: boolean
  fontScale?: number
  tone?: 'in' | 'out'
  statusTone?: PlanillaStatusTone
  extra?: string
}) {
  return (
    <View style={[styles.cell, { width }, last ? styles.cellLast : {}]}>
      <Text
        style={[
          styles.cellText,
          { fontSize: 6.1 * fontScale },
          align === 'center' ? styles.center : align === 'right' ? styles.right : {},
          tone === 'in' ? styles.inText : tone === 'out' ? styles.outText : {},
          statusTone ? statusStyle(statusTone) : {},
        ]}
      >
        {text}
      </Text>
      {extra ? (
        <Text style={[styles.cellText, { fontSize: 5 * fontScale, color: '#b45309' }]}>
          {extra}
        </Text>
      ) : null}
    </View>
  )
}
