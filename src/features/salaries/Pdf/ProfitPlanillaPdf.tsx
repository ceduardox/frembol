import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'

export type PlanillaStatusTone = 'pending' | 'partial' | 'paid'

export interface ProfitPlanillaRow {
  date: string
  customer: string
  detail: string
  pu: string
  materials: string
  pm: string
  utility: string
  orderNumber: string
  amount: string
  paid: string
  credit: string
  status: string
  statusTone: PlanillaStatusTone
  /** Expense lines, shown on the first row of the day. */
  expenses: string
  expenseItems?: { label: string; amount: string }[]
  expenseAmount: string
  /** Who spent the day's business expenses (one row per day). */
  spentBy: string
  /** Marks the day subtotal row listing that day's business expenses. */
  isDayExpenses?: boolean
  /** One value per recipient, in the same order as `recipients`. */
  payments: string[]
}

export interface ProfitPlanillaDay {
  dayLabel: string
  dateLabel: string
  dateKey?: string
  rows: ProfitPlanillaRow[]
}

export interface ProfitPlanillaExpense {
  date: string
  category: string
  description: string
  method: string
  spentBy: string
  amount: string
}

export interface ProfitPlanillaPdfProps {
  workshopName: string
  rangeLabel: string
  generatedLabel: string
  logoDataUri?: string
  pageSize?: 'letter' | 'legal'
  textScale?: number
  days: ProfitPlanillaDay[]
  recipients: string[]
  hiddenColumns?: string[]
  expenses?: ProfitPlanillaExpense[]
  totals: {
    pm: string
    utility: string
    amount: string
    paid: string
    credit: string
    payments: string[]
    expenses: string
    routeExpenses?: string
    netUtility: string
  }
  labels: {
    title: string
    subtitle: string
    date: string
    customer: string
    detail: string
    pu: string
    materials: string
    pm: string
    utility: string
    orderNumber: string
    amount: string
    paid: string
    credit: string
    status: string
    cash: string
    receivedBy: string
    receivedByDetail: string
    totals: string
    generated: string
    footer: string
    empty: string
    pending: string
    partial: string
    paidStatus: string
    expenses: string
    netUtility: string
    expensesColumn: string
    expenseAmountColumn: string
    spentBy: string
    expenseCategory: string
    expenseDescription: string
    expenseMethod: string
    expenseSpentBy: string
    expenseAmount: string
  }
}

const widths = {
  date: 28,
  customer: 120,
  detail: 150,
  pu: 30,
  materials: 130,
  pm: 30,
  utility: 30,
  expenses: 115,
  expenseAmount: 38,
  spentBy: 52,
  order: 44,
  amount: 34,
  paid: 30,
  credit: 32,
  status: 68,
} as const

type BaseColumnKey =
  | 'date'
  | 'customer'
  | 'detail'
  | 'pu'
  | 'materials'
  | 'pm'
  | 'utility'
  | 'expenses'
  | 'expenseAmount'
  | 'spentBy'
  | 'orderNumber'
  | 'amount'
  | 'paid'
  | 'credit'
  | 'status'

interface BaseColumnDef {
  key: BaseColumnKey
  labelKey: keyof ProfitPlanillaPdfProps['labels']
  width: number
  align?: 'left' | 'center' | 'right'
}

const baseColumnDefs: BaseColumnDef[] = [
  { key: 'date', labelKey: 'date', width: widths.date, align: 'center' },
  { key: 'customer', labelKey: 'customer', width: widths.customer },
  { key: 'detail', labelKey: 'detail', width: widths.detail },
  { key: 'pu', labelKey: 'pu', width: widths.pu, align: 'right' },
  { key: 'materials', labelKey: 'materials', width: widths.materials },
  { key: 'pm', labelKey: 'pm', width: widths.pm, align: 'right' },
  { key: 'expenses', labelKey: 'expensesColumn', width: widths.expenses },
  { key: 'expenseAmount', labelKey: 'expenseAmountColumn', width: widths.expenseAmount, align: 'right' },
  { key: 'spentBy', labelKey: 'spentBy', width: widths.spentBy },
  { key: 'orderNumber', labelKey: 'orderNumber', width: widths.order, align: 'center' },
  { key: 'amount', labelKey: 'amount', width: widths.amount, align: 'right' },
  { key: 'utility', labelKey: 'utility', width: widths.utility, align: 'right' },
  { key: 'paid', labelKey: 'paid', width: widths.paid, align: 'right' },
  { key: 'credit', labelKey: 'credit', width: widths.credit, align: 'right' },
  { key: 'status', labelKey: 'status', width: widths.status, align: 'center' },
]

const TOTAL_COLUMN_KEYS = new Set<BaseColumnKey>([
  'pm',
  'expenseAmount',
  'amount',
  'utility',
  'paid',
  'credit',
])

const RECIPIENT_COL_WIDTH = 104

const styles = StyleSheet.create({
  page: {
    padding: 22,
    fontFamily: 'Helvetica',
    fontSize: 5.2,
    color: '#111827',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 10,
  },
  logo: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 5.4,
    textAlign: 'center',
  },
  logoImage: {
    width: 48,
    height: 48,
    objectFit: 'contain',
  },
  titleBlock: {
    alignItems: 'center',
  },
  title: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 14,
    letterSpacing: 0.8,
  },
  subtitle: {
    marginTop: 4,
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderWidth: 0.5,
    borderColor: '#6b7280',
    backgroundColor: '#ffe600',
    fontFamily: 'Helvetica-Bold',
    fontSize: 4.8,
    textAlign: 'center',
  },
  generated: {
    fontSize: 5.2,
    color: '#4b5563',
    textAlign: 'right',
    marginTop: 2,
  },
  table: {
    borderWidth: 0.8,
    borderColor: '#111827',
    marginTop: 8,
  },
  headRow: {
    flexDirection: 'row',
    backgroundColor: '#e9ecef',
    borderBottomWidth: 0.8,
    borderBottomColor: '#111827',
  },
  headCell: {
    paddingVertical: 4,
    paddingHorizontal: 2,
    borderRightWidth: 0.5,
    borderRightColor: '#111827',
    fontFamily: 'Helvetica-Bold',
    fontSize: 4.8,
    textAlign: 'center',
  },
  headLast: {
    borderRightWidth: 0,
  },
  headGroup: {
    borderLeftWidth: 0.5,
    borderLeftColor: '#111827',
  },
  headSub: {
    marginTop: 1,
    fontFamily: 'Helvetica',
    fontSize: 4.1,
    textTransform: 'none',
  },
  paymentLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 3,
    marginBottom: 1,
  },
  paymentName: {
    flex: 1,
    fontSize: 4.5,
    color: '#4b5563',
  },
  paymentAmount: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 4.8,
    textAlign: 'right',
  },
  dayRow: {
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    borderBottomWidth: 0.8,
    borderBottomColor: '#111827',
  },
  dayCell: {
    paddingVertical: 4,
    paddingHorizontal: 4,
    fontFamily: 'Helvetica-Bold',
    fontSize: 5.4,
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: '#cbd5e1',
  },
  dayExpensesRow: {
    backgroundColor: '#eef6fc',
  },
  cell: {
    paddingVertical: 3,
    paddingHorizontal: 2,
    borderRightWidth: 0.5,
    borderRightColor: '#cbd5e1',
  },
  cellLast: {
    borderRightWidth: 0,
  },
  cellText: {
    fontSize: 4.9,
    lineHeight: 1.15,
  },
  center: {
    textAlign: 'center',
  },
  right: {
    textAlign: 'right',
  },
  creditCell: {
    backgroundColor: '#e9fccf',
  },
  statusPending: {
    color: '#b45309',
    fontFamily: 'Helvetica-Bold',
  },
  statusPartial: {
    color: '#b45309',
    fontFamily: 'Helvetica-Bold',
  },
  statusPaid: {
    color: '#047857',
    fontFamily: 'Helvetica-Bold',
  },
  totalsRow: {
    flexDirection: 'row',
    backgroundColor: '#e9ecef',
    borderTopWidth: 1.2,
    borderTopColor: '#111827',
  },
  totalCell: {
    paddingVertical: 4,
    paddingHorizontal: 2,
    borderRightWidth: 0.5,
    borderRightColor: '#111827',
    fontFamily: 'Helvetica-Bold',
    fontSize: 4.9,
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
    fontSize: 4.8,
    textAlign: 'center',
  },
})

function splitIntoPages(
  days: ProfitPlanillaDay[],
  rowsPerPage: number
): ProfitPlanillaDay[][] {
  const pages: ProfitPlanillaDay[][] = []
  let page: ProfitPlanillaDay[] = []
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
      const room = rowsPerPage - count
      if (room === 0) flush()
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

function Cell({
  text,
  width,
  align = 'left',
  last = false,
  credit = false,
  statusTone,
  fontScale = 1,
}: {
  text: string
  width?: number
  align?: 'left' | 'center' | 'right'
  last?: boolean
  credit?: boolean
  statusTone?: PlanillaStatusTone
  fontScale?: number
}) {
  return (
    <View
      style={[
        styles.cell,
        width ? { width } : { flex: 1 },
        last ? styles.cellLast : {},
        credit ? styles.creditCell : {},
      ]}
    >
      <Text
        style={[
          styles.cellText,
          { fontSize: (statusTone ? 4.9 * 0.82 : 4.9) * fontScale },
          align === 'center' ? styles.center : align === 'right' ? styles.right : {},
          statusTone === 'paid'
            ? styles.statusPaid
            : statusTone === 'partial'
              ? styles.statusPartial
              : statusTone === 'pending'
                ? styles.statusPending
                : {},
        ]}
      >
        {text}
      </Text>
    </View>
  )
}

type VisibleRecipient = {
  name: string
  index: number
}

function TableHeader({
  labels,
  recipients,
  columns,
  fontScale,
}: {
  labels: ProfitPlanillaPdfProps['labels']
  recipients: VisibleRecipient[]
  columns: BaseColumnDef[]
  fontScale: number
}) {
  return (
    <View style={styles.table}>
      <View style={styles.headRow}>
        {columns.map((column, index) => (
          <Text
            key={column.key}
            style={[
              styles.headCell,
              recipients.length === 0 && index === columns.length - 1 ? styles.headLast : {},
              { width: column.width, fontSize: 4.8 * fontScale },
            ]}
          >
            {labels[column.labelKey]}
          </Text>
        ))}
        {recipients.length > 0 && (
          <View
            style={[
              styles.headCell,
              styles.headGroup,
              {
                width: RECIPIENT_COL_WIDTH,
                borderRightWidth: 0,
                alignItems: 'center',
                justifyContent: 'center',
              },
            ]}
          >
            <Text style={[styles.center, { fontSize: 4.8 * fontScale }]}>
              {labels.receivedBy}
            </Text>
            <Text
              style={[styles.center, styles.headSub, { fontSize: 4.1 * fontScale }]}
            >
              {labels.receivedByDetail}
            </Text>
          </View>
        )}
      </View>
    </View>
  )
}

function PaymentsCell({
  payments,
  fontScale,
}: {
  payments: { name: string; value: string }[]
  fontScale: number
}) {
  const entries = payments.filter((entry) => entry.value)
  return (
    <View style={[styles.cell, { width: RECIPIENT_COL_WIDTH }, styles.cellLast]}>
      {entries.length === 0 ? (
        <Text style={[styles.cellText, styles.center, { fontSize: 4.9 * fontScale }]}>—</Text>
      ) : (
        entries.map((entry) => (
          <View key={entry.name} style={styles.paymentLine}>
            <Text style={[styles.paymentName, { fontSize: 4.5 * fontScale }]}>
              {entry.name}
            </Text>
            <Text style={[styles.paymentAmount, { fontSize: 4.8 * fontScale }]}>
              {entry.value}
            </Text>
          </View>
        ))
      )}
    </View>
  )
}

export function ProfitPlanillaPdf({
  workshopName,
  rangeLabel,
  generatedLabel,
  logoDataUri,
  pageSize = 'legal',
  textScale = 1,
  days,
  recipients,
  hiddenColumns = [],
  expenses = [],
  totals,
  labels,
}: ProfitPlanillaPdfProps) {
  const pageLetter = pageSize === 'letter'
  const fontScale = textScale * (pageLetter ? 0.85 : 1)
  const contentWidth = pageLetter ? 748 : 964
  const rowsPerPage =
    textScale >= 1.4 ? 7 : textScale >= 1.2 ? 8 : pageLetter ? 10 : 11
  const hidden = new Set(hiddenColumns)
  const expenseColumnDefs: {
    key: string
    labelKey: keyof ProfitPlanillaPdfProps['labels']
    width?: number
    align?: 'left' | 'center' | 'right'
    value: (expense: ProfitPlanillaExpense) => string
  }[] = [
    { key: 'expense:date', labelKey: 'date', width: 76, value: (e) => e.date },
    { key: 'expense:category', labelKey: 'expenseCategory', width: 112, value: (e) => e.category },
    {
      key: 'expense:description',
      labelKey: 'expenseDescription',
      value: (e) => e.description || '-',
    },
    { key: 'expense:method', labelKey: 'expenseMethod', width: 92, value: (e) => e.method || '-' },
    {
      key: 'expense:spentBy',
      labelKey: 'expenseSpentBy',
      width: 100,
      value: (e) => e.spentBy || '-',
    },
    {
      key: 'expense:amount',
      labelKey: 'expenseAmount',
      width: 82,
      align: 'right',
      value: (e) => e.amount,
    },
  ]
  const visibleExpenseColumns = expenseColumnDefs.filter((column) => !hidden.has(column.key))
  const visibleBase = baseColumnDefs.filter((column) => !hidden.has(column.key))
  const visibleRecipients = recipients
    .map((name, index) => ({ name, index }))
    .filter((recipient) => !hidden.has(`recipient:${recipient.index}`))
  const baseWidth = visibleBase.reduce((sum, column) => sum + column.width, 0)
  const recipientWidth = visibleRecipients.length > 0 ? RECIPIENT_COL_WIDTH : 0
  const baseScale =
    baseWidth > 0
      ? Math.max(0.5, (contentWidth - recipientWidth) / baseWidth)
      : 1
  const columns = visibleBase.map((column) => ({
    ...column,
    width: column.width * baseScale,
  }))
  let labelSpan = 0
  while (labelSpan < columns.length && !TOTAL_COLUMN_KEYS.has(columns[labelSpan].key)) {
    labelSpan += 1
  }
  const labelWidth = columns
    .slice(0, labelSpan)
    .reduce((sum, column) => sum + column.width, 0)
  const totalValues: Partial<Record<BaseColumnKey, string>> = {
    pm: totals.pm,
    expenseAmount: totals.expenses,
    amount: totals.amount,
    utility: totals.utility,
    paid: totals.paid,
    credit: totals.credit,
  }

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
  const pages = splitIntoPages(days, rowsPerPage)
  const pagesToRender = pages.length > 0 ? pages : [[]]

  return (
    <Document>
      {pagesToRender.map((pageDays, pageIndex) => {
        const isLast = pageIndex === pagesToRender.length - 1
        return (
          <Page
            key={`planilla-page-${pageIndex}`}
            size={pageLetter ? 'LETTER' : 'LEGAL'}
            orientation="landscape"
            style={styles.page}
          >
            <View style={styles.header}>
              <View style={styles.logo}>
                {logoDataUri ? (
                  <Image src={logoDataUri} style={styles.logoImage} />
                ) : (
                  <Text style={styles.logoText}>{logoText || 'F'}</Text>
                )}
              </View>
              <View style={styles.titleBlock}>
                <Text style={styles.title}>{labels.title}</Text>
                <Text style={styles.subtitle}>{rangeLabel}</Text>
                <Text style={styles.generated}>
                  {labels.generated}: {generatedLabel}
                </Text>
              </View>
            </View>

            <TableHeader
              labels={labels}
              recipients={visibleRecipients}
              columns={columns}
              fontScale={fontScale}
            />

            {pageDays.length === 0 && (
              <View style={styles.row}>
                <Text
                  style={[
                    styles.cell,
                    { flex: 1, paddingVertical: 12, textAlign: 'center', fontSize: 4.9 * fontScale },
                  ]}
                >
                  {labels.empty}
                </Text>
              </View>
            )}

            {pageDays.map((day) => (
              <View key={`${day.dateLabel}-${day.dayLabel}`}>
                <View style={styles.dayRow} wrap={false}>
                  <Text style={[styles.dayCell, { fontSize: 5.4 * fontScale }]}>
                    {day.dayLabel}
                    {day.dateLabel ? ` · ${day.dateLabel}` : ''}
                  </Text>
                </View>
                {day.rows.map((row, index) => (
                  <View
                    key={`${row.orderNumber}-${index}`}
                    style={[styles.row, row.isDayExpenses ? styles.dayExpensesRow : {}]}
                    wrap={false}
                  >
                    {columns.map((column, columnIndex) => (
                      <Cell
                        key={column.key}
                        text={(row[column.key] as string) || ''}
                        width={column.width}
                        align={column.align}
                        credit={column.key === 'credit'}
                        statusTone={column.key === 'status' ? row.statusTone : undefined}
                        fontScale={fontScale}
                        last={
                          visibleRecipients.length === 0 &&
                          columnIndex === columns.length - 1
                        }
                      />
                    ))}
                    {visibleRecipients.length > 0 && (
                      <PaymentsCell
                        payments={visibleRecipients.map((recipient) => ({
                          name: recipient.name,
                          value: row.payments[recipient.index] || '',
                        }))}
                        fontScale={fontScale}
                      />
                    )}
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
                      { width: labelWidth, fontSize: 4.9 * fontScale },
                      labelSpan === columns.length && visibleRecipients.length === 0
                        ? styles.cellLast
                        : {},
                    ]}
                  >
                    {labels.totals.toUpperCase()}
                  </Text>
                )}
                {columns.slice(labelSpan).map((column, index) => {
                  const value = totalValues[column.key] || ''
                  const isLast =
                    visibleRecipients.length === 0 &&
                    index === columns.length - labelSpan - 1
                  return (
                    <Text
                      key={`total-${column.key}`}
                      style={[
                        styles.totalCell,
                        value ? styles.right : {},
                        { width: column.width, fontSize: 4.9 * fontScale },
                        column.key === 'credit' ? styles.creditCell : {},
                        isLast ? styles.cellLast : {},
                      ]}
                    >
                      {value}
                    </Text>
                  )
                })}
                {visibleRecipients.length > 0 && (
                  <Text
                    style={[
                      styles.totalCell,
                      { width: RECIPIENT_COL_WIDTH, fontSize: 4.9 * fontScale },
                      styles.cellLast,
                    ]}
                  />
                )}
              </View>
            )}

            {isLast && (
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'flex-end',
                  gap: 18,
                  marginTop: 7,
                }}
              >
                <Text style={{ fontSize: 5.4 * fontScale, color: '#4b5563' }}>
                  {labels.expenses}:{' '}
                  <Text style={{ fontFamily: 'Helvetica-Bold' }}>{totals.expenses}</Text>
                </Text>
                <Text style={{ fontSize: 5.4 * fontScale, color: '#111827' }}>
                  {labels.netUtility}:{' '}
                  <Text style={{ fontFamily: 'Helvetica-Bold' }}>{totals.netUtility}</Text>
                </Text>
              </View>
            )}

            <Text style={styles.footer} fixed>
              {labels.footer}
            </Text>
          </Page>
        )
      })}
      {expenses.length > 0 && visibleExpenseColumns.length > 0 && (
        <Page
          size={pageLetter ? 'LETTER' : 'LEGAL'}
          orientation="landscape"
          style={styles.page}
        >
          <View style={styles.header}>
            <View style={styles.logo}>
              {logoDataUri ? (
                <Image src={logoDataUri} style={styles.logoImage} />
              ) : (
                <Text style={styles.logoText}>{logoText || 'F'}</Text>
              )}
            </View>
            <View style={styles.titleBlock}>
              <Text style={styles.title}>{labels.expenses}</Text>
              <Text style={styles.subtitle}>{rangeLabel}</Text>
              <Text style={styles.generated}>
                {labels.generated}: {generatedLabel}
              </Text>
            </View>
          </View>

          {visibleExpenseColumns.length > 0 && (
            <View style={styles.table}>
              <View style={styles.headRow}>
                {visibleExpenseColumns.map((column) => (
                  <Text
                    key={column.key}
                    style={[
                      styles.headCell,
                      { fontSize: 4.8 * fontScale },
                      column.width ? { width: column.width } : { flex: 1 },
                    ]}
                  >
                    {labels[column.labelKey]}
                  </Text>
                ))}
              </View>
              {expenses.map((expense, index) => (
                <View key={`${expense.date}-${index}`} style={styles.row} wrap={false}>
                  {visibleExpenseColumns.map((column) => (
                    <View
                      key={column.key}
                      style={[styles.cell, column.width ? { width: column.width } : { flex: 1 }]}
                    >
                      <Text
                        style={[
                          styles.cellText,
                          { fontSize: 4.9 * fontScale },
                          column.align === 'right' ? styles.right : {},
                        ]}
                      >
                        {column.value(expense)}
                      </Text>
                    </View>
                  ))}
                </View>
              ))}
              <View style={styles.totalsRow}>
                {visibleExpenseColumns
                  .filter((column) => column.key !== 'expense:amount')
                  .map((column, index) => (
                    <Text
                      key={column.key}
                      style={[
                        styles.totalCell,
                        { fontSize: 4.9 * fontScale },
                        column.width ? { width: column.width } : { flex: 1 },
                      ]}
                    >
                      {index === 0 ? labels.totals.toUpperCase() : ''}
                    </Text>
                  ))}
                {visibleExpenseColumns.some((column) => column.key === 'expense:amount') && (
                  <Text
                    style={[
                      styles.totalCell,
                      styles.right,
                      { width: 82, fontSize: 4.9 * fontScale },
                    ]}
                  >
                    {totals.routeExpenses ?? totals.expenses}
                  </Text>
                )}
              </View>
            </View>
          )}

          <Text style={styles.footer} fixed>
            {labels.footer}
          </Text>
        </Page>
      )}
    </Document>
  )
}
















