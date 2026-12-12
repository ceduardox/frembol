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
  amount: string
}

export interface ProfitPlanillaPdfProps {
  workshopName: string
  rangeLabel: string
  generatedLabel: string
  logoDataUri?: string
  days: ProfitPlanillaDay[]
  recipients: string[]
  expenses?: ProfitPlanillaExpense[]
  totals: {
    pm: string
    utility: string
    amount: string
    paid: string
    credit: string
    payments: string[]
    expenses: string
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
    expenseCategory: string
    expenseDescription: string
    expenseMethod: string
    expenseAmount: string
  }
}

const widths = {
  date: 28,
  customer: 45,
  detail: 70,
  pu: 32,
  materials: 50,
  pm: 28,
  utility: 30,
  expenses: 82,
  expenseAmount: 42,
  order: 50,
  amount: 36,
  paid: 32,
  credit: 34,
  status: 42,
} as const

/** Rows per page, deliberately low so a row with wrapped text still fits. */
const ROWS_PER_PAGE = 11

const styles = StyleSheet.create({
  page: {
    padding: 22,
    fontFamily: 'Helvetica',
    fontSize: 6.8,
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
    borderWidth: 1.5,
    borderColor: '#111827',
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 7,
    textAlign: 'center',
  },
  logoImage: {
    width: 42,
    height: 42,
    objectFit: 'contain',
  },
  titleBlock: {
    alignItems: 'center',
  },
  title: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 17,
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
    fontSize: 7.5,
    textAlign: 'center',
  },
  generated: {
    fontSize: 6.5,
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
    fontSize: 6.2,
    textAlign: 'center',
  },
  headLast: {
    borderRightWidth: 0,
  },
  headGroup: {
    borderLeftWidth: 0.5,
    borderLeftColor: '#111827',
  },
  headBlank: {
    height: 12,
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
    fontSize: 7,
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: '#cbd5e1',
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
    fontSize: 6.4,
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
    fontSize: 6.4,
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
    fontSize: 6,
    textAlign: 'center',
  },
})

function splitIntoPages(days: ProfitPlanillaDay[]): ProfitPlanillaDay[][] {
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
      const room = ROWS_PER_PAGE - count
      if (room === 0) flush()
      const take = remaining.slice(0, Math.max(1, ROWS_PER_PAGE - count))
      page.push({ ...day, rows: take })
      count += take.length
      remaining = remaining.slice(take.length)
      if (remaining.length > 0) flush()
    }
    if (count >= ROWS_PER_PAGE) flush()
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
}: {
  text: string
  width?: number
  align?: 'left' | 'center' | 'right'
  last?: boolean
  credit?: boolean
  statusTone?: PlanillaStatusTone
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

function TableHeader({ labels, recipients }: { labels: ProfitPlanillaPdfProps['labels']; recipients: string[] }) {
  return (
    <View style={styles.table}>
      <View style={styles.headRow}>
        <Text style={[styles.headCell, { width: widths.date }]}>{labels.date}</Text>
        <Text style={[styles.headCell, { width: widths.customer }]}>{labels.customer}</Text>
        <Text style={[styles.headCell, { width: widths.detail }]}>{labels.detail}</Text>
        <Text style={[styles.headCell, { width: widths.pu }]}>{labels.pu}</Text>
        <Text style={[styles.headCell, { width: widths.materials }]}>{labels.materials}</Text>
        <Text style={[styles.headCell, { width: widths.pm }]}>{labels.pm}</Text>
        <Text style={[styles.headCell, { width: widths.utility }]}>{labels.utility}</Text>
        <Text style={[styles.headCell, { width: widths.expenses }]}>
          {labels.expensesColumn}
        </Text>
        <Text style={[styles.headCell, { width: widths.expenseAmount }]}>
          {labels.expenseAmountColumn}
        </Text>
        <Text style={[styles.headCell, { width: widths.order }]}>{labels.orderNumber}</Text>
        <Text style={[styles.headCell, { width: widths.amount }]}>{labels.amount}</Text>
        <Text style={[styles.headCell, { width: widths.paid }]}>{labels.paid}</Text>
        <Text style={[styles.headCell, { width: widths.credit }]}>{labels.credit}</Text>
        <Text
          style={[
            styles.headCell,
            recipients.length === 0 ? styles.headLast : {},
            { width: widths.status },
          ]}
        >
          {labels.status}
        </Text>
        {recipients.length > 0 && (
          <View style={[styles.headCell, styles.headGroup, { flex: 1, borderRightWidth: 0 }]}>
            <Text style={styles.center}>{labels.cash}</Text>
          </View>
        )}
      </View>
      {recipients.length > 0 && (
        <View style={styles.headRow}>
          {(
            [
              widths.date,
              widths.customer,
              widths.detail,
              widths.pu,
              widths.materials,
              widths.pm,
              widths.utility,
              widths.expenses,
              widths.expenseAmount,
              widths.order,
              widths.amount,
              widths.paid,
              widths.credit,
              widths.status,
            ] as const
          ).map((width, index) => (
            <View key={index} style={[styles.headCell, styles.headBlank, { width }]} />
          ))}
          {recipients.map((recipient, index) => (
            <Text
              key={recipient}
              style={[
                styles.headCell,
                styles.center,
                { flex: 1 },
                index === recipients.length - 1 ? styles.headLast : {},
              ]}
            >
              {recipient}
            </Text>
          ))}
        </View>
      )}
    </View>
  )
}

export function ProfitPlanillaPdf({
  workshopName,
  rangeLabel,
  generatedLabel,
  logoDataUri,
  days,
  recipients,
  expenses = [],
  totals,
  labels,
}: ProfitPlanillaPdfProps) {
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
  const pages = splitIntoPages(days)
  const pagesToRender = pages.length > 0 ? pages : [[]]

  return (
    <Document>
      {pagesToRender.map((pageDays, pageIndex) => {
        const isLast = pageIndex === pagesToRender.length - 1
        return (
          <Page
            key={`planilla-page-${pageIndex}`}
            size="A4"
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

            <TableHeader labels={labels} recipients={recipients} />

            {pageDays.length === 0 && (
              <View style={styles.row}>
                <Text style={[styles.cell, { flex: 1, paddingVertical: 12, textAlign: 'center' }]}>
                  {labels.empty}
                </Text>
              </View>
            )}

            {pageDays.map((day) => (
              <View key={`${day.dateLabel}-${day.dayLabel}`}>
                <View style={styles.dayRow} wrap={false}>
                  <Text style={styles.dayCell}>
                    {day.dayLabel}
                    {day.dateLabel ? ` · ${day.dateLabel}` : ''}
                  </Text>
                </View>
                {day.rows.map((row, index) => (
                  <View key={`${row.orderNumber}-${index}`} style={styles.row} wrap={false}>
                    <Cell text={row.date} width={widths.date} align="center" />
                    <Cell text={row.customer} width={widths.customer} />
                    <Cell text={row.detail} width={widths.detail} />
                    <Cell text={row.pu} width={widths.pu} align="right" />
                    <Cell text={row.materials} width={widths.materials} />
                    <Cell text={row.pm} width={widths.pm} align="right" />
                    <Cell text={row.utility} width={widths.utility} align="right" />
                    <Cell text={row.expenses} width={widths.expenses} />
                    <Cell
                      text={row.expenseAmount}
                      width={widths.expenseAmount}
                      align="right"
                    />
                    <Cell text={row.orderNumber} width={widths.order} align="center" />
                    <Cell text={row.amount} width={widths.amount} align="right" />
                    <Cell text={row.paid} width={widths.paid} align="right" />
                    <Cell text={row.credit} width={widths.credit} align="right" credit />
                    <Cell
                      text={row.status}
                      width={widths.status}
                      align="center"
                      statusTone={row.statusTone}
                      last={recipients.length === 0}
                    />
                    {row.payments.map((value, paymentIndex) => (
                      <Cell
                        key={`${row.orderNumber}-payment-${paymentIndex}`}
                        text={value}
                        align="right"
                        last={paymentIndex === row.payments.length - 1}
                      />
                    ))}
                  </View>
                ))}
              </View>
            ))}

            {isLast && (
              <View style={styles.totalsRow} wrap={false}>
                <Text
                  style={[
                    styles.totalCell,
                    {
                      width:
                        widths.date +
                        widths.customer +
                        widths.detail +
                        widths.pu +
                        widths.materials +
                        widths.pm,
                    },
                  ]}
                >
                  {labels.totals.toUpperCase()}
                </Text>
                <Text style={[styles.totalCell, styles.right, { width: widths.utility }]}>
                  {totals.utility}
                </Text>
                <Text style={[styles.totalCell, { width: widths.expenses }]} />
                <Text
                  style={[styles.totalCell, styles.right, { width: widths.expenseAmount }]}
                >
                  {totals.expenses}
                </Text>
                <Text style={[styles.totalCell, { width: widths.order }]} />
                <Text style={[styles.totalCell, styles.right, { width: widths.amount }]}>
                  {totals.amount}
                </Text>
                <Text style={[styles.totalCell, styles.right, { width: widths.paid }]}>
                  {totals.paid}
                </Text>
                <Text
                  style={[
                    styles.totalCell,
                    styles.right,
                    { width: widths.credit },
                    styles.creditCell,
                  ]}
                >
                  {totals.credit}
                </Text>
                <Text
                  style={[
                    styles.totalCell,
                    { width: widths.status },
                    recipients.length === 0 ? styles.cellLast : {},
                  ]}
                />
                {totals.payments.map((value, index) => (
                  <Text
                    key={`total-payment-${index}`}
                    style={[
                      styles.totalCell,
                      styles.right,
                      { flex: 1 },
                      index === totals.payments.length - 1 ? styles.cellLast : {},
                    ]}
                  >
                    {value}
                  </Text>
                ))}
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
                <Text style={{ fontSize: 7, color: '#4b5563' }}>
                  {labels.expenses}: <Text style={{ fontFamily: 'Helvetica-Bold' }}>{totals.expenses}</Text>
                </Text>
                <Text style={{ fontSize: 7, color: '#111827' }}>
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
      {expenses.length > 0 && (
        <Page size="A4" orientation="landscape" style={styles.page}>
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

          <View style={styles.table}>
            <View style={styles.headRow}>
              <Text style={[styles.headCell, { width: 76 }]}>{labels.date}</Text>
              <Text style={[styles.headCell, { width: 112 }]}>{labels.expenseCategory}</Text>
              <Text style={[styles.headCell, { flex: 1 }]}>{labels.expenseDescription}</Text>
              <Text style={[styles.headCell, { width: 92 }]}>{labels.expenseMethod}</Text>
              <Text style={[styles.headCell, { width: 82 }]}>{labels.expenseAmount}</Text>
            </View>
            {expenses.map((expense, index) => (
              <View key={`${expense.date}-${index}`} style={styles.row} wrap={false}>
                <View style={[styles.cell, { width: 76 }]}>
                  <Text style={styles.cellText}>{expense.date}</Text>
                </View>
                <View style={[styles.cell, { width: 112 }]}>
                  <Text style={styles.cellText}>{expense.category}</Text>
                </View>
                <View style={[styles.cell, { flex: 1 }]}>
                  <Text style={styles.cellText}>{expense.description || '-'}</Text>
                </View>
                <View style={[styles.cell, { width: 92 }]}>
                  <Text style={styles.cellText}>{expense.method || '-'}</Text>
                </View>
                <View style={[styles.cell, { width: 82 }]}>
                  <Text style={[styles.cellText, styles.right]}>{expense.amount}</Text>
                </View>
              </View>
            ))}
            <View style={styles.totalsRow}>
              <Text style={[styles.totalCell, { flex: 1 }]}>{labels.totals.toUpperCase()}</Text>
              <Text style={[styles.totalCell, styles.right, { width: 82 }]}>
                {totals.expenses}
              </Text>
            </View>
          </View>

          <Text style={styles.footer} fixed>
            {labels.footer}
          </Text>
        </Page>
      )}
    </Document>
  )
}
















