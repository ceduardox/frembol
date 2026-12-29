import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'

const widths = {
  date: '10%',
  category: '14%',
  description: '32%',
  method: '12%',
  spentBy: '16%',
  receipt: '6%',
  amount: '10%',
} as const

export interface ExpensesPdfRow {
  date: string
  category: string
  description: string
  method: string
  spentBy: string
  receipt: string
  amount: string
}

export interface ExpensesPdfPurchaseRow {
  date: string
  supplier: string
  products: string
  total: string
  paid: string
  balance: string
  status: string
}

export interface ExpensesPdfPaymentRow {
  date: string
  supplier: string
  products: string
  method: string
  spentBy: string
  amount: string
}

export interface ExpensesPdfProps {
  workshopName: string
  workshopAddress: string
  workshopPhone: string
  rangeLabel: string
  generatedLabel: string
  rows: ExpensesPdfRow[]
  purchases: ExpensesPdfPurchaseRow[]
  payments: ExpensesPdfPaymentRow[]
  totals: {
    amount: string
    purchasesAmount: string
    paidPurchases: string
    purchasesPaidListed: string
    purchasesBalanceListed: string
    purchasesCount: string
    paymentsCount: string
    payable: string
    disbursed: string
  }
  labels: {
    title: string
    range: string
    generated: string
    total: string
    operating: string
    purchases: string
    paidPurchases: string
    purchasesPayments: string
    totalDisbursed: string
    payable: string
    supplier: string
    products: string
    date: string
    category: string
    description: string
    method: string
    spentBy: string
    receipt: string
    amount: string
    paid: string
    balance: string
    status: string
    empty: string
    footer: string
  }
}

const styles = StyleSheet.create({
  page: {
    padding: 26,
    fontFamily: 'Helvetica',
    fontSize: 8,
    color: '#16202b',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 2,
    borderBottomColor: '#103d6f',
    paddingBottom: 8,
  },
  workshop: { fontSize: 16, fontFamily: 'Helvetica-Bold', color: '#103d6f' },
  meta: { color: '#566574', fontSize: 7.5, marginTop: 2 },
  generated: { color: '#566574', fontSize: 7.5, textAlign: 'right' },
  title: { fontSize: 13, fontFamily: 'Helvetica-Bold', color: '#103d6f', marginTop: 11 },
  sectionTitle: {
    fontSize: 9.5,
    fontFamily: 'Helvetica-Bold',
    color: '#103d6f',
    marginTop: 12,
    marginBottom: 5,
  },
  cards: { flexDirection: 'row', gap: 6, marginTop: 10, marginBottom: 9 },
  card: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#d5e1ec',
    borderRadius: 3,
    padding: 5,
  },
  cardLabel: {
    color: '#566574',
    fontSize: 6.2,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  cardValue: { fontFamily: 'Helvetica-Bold', fontSize: 10, color: '#103d6f' },
  table: { borderWidth: 1, borderColor: '#d5e1ec' },
  head: { flexDirection: 'row', backgroundColor: '#103d6f' },
  headCell: {
    padding: 4,
    color: '#ffffff',
    fontFamily: 'Helvetica-Bold',
    fontSize: 6.3,
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    borderTopWidth: 0.5,
    borderTopColor: '#e6edf4',
    alignItems: 'center',
  },
  cell: { padding: 4, fontSize: 7.2 },
  muted: { color: '#566574' },
  right: { textAlign: 'right' },
  empty: { padding: 16, textAlign: 'center', color: '#566574' },
  totalsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#103d6f',
    backgroundColor: '#f2f6fa',
  },
  totalCell: { padding: 5, fontSize: 7.6, fontFamily: 'Helvetica-Bold' },
  footer: {
    position: 'absolute',
    bottom: 12,
    left: 26,
    right: 26,
    borderTopWidth: 0.5,
    borderTopColor: '#d5e1ec',
    paddingTop: 4,
    color: '#7a8794',
    fontSize: 6.5,
    textAlign: 'center',
  },
})

export function ExpensesPdf({
  workshopName,
  workshopAddress,
  workshopPhone,
  rangeLabel,
  generatedLabel,
  rows,
  purchases,
  payments,
  totals,
  labels,
}: ExpensesPdfProps) {
  return (
    <Document>
      <Page size="A4" orientation="landscape" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.workshop}>{workshopName}</Text>
            {workshopAddress ? <Text style={styles.meta}>{workshopAddress}</Text> : null}
            {workshopPhone ? <Text style={styles.meta}>{workshopPhone}</Text> : null}
          </View>
          <View>
            <Text style={styles.generated}>
              {labels.generated}: {generatedLabel}
            </Text>
            <Text style={styles.generated}>
              {labels.range}: {rangeLabel}
            </Text>
          </View>
        </View>

        <Text style={styles.title}>{labels.title}</Text>

        <View style={styles.cards}>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{labels.operating}</Text>
            <Text style={styles.cardValue}>{totals.amount}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{labels.purchases}</Text>
            <Text style={styles.cardValue}>{totals.purchasesAmount}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{labels.paidPurchases}</Text>
            <Text style={styles.cardValue}>{totals.paidPurchases}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{labels.totalDisbursed}</Text>
            <Text style={styles.cardValue}>{totals.disbursed}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{labels.payable}</Text>
            <Text style={styles.cardValue}>{totals.payable}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>{labels.operating}</Text>
        <View style={styles.table}>
          <View style={styles.head} fixed>
            <Text style={[styles.headCell, { width: widths.date }]}>{labels.date}</Text>
            <Text style={[styles.headCell, { width: widths.category }]}>{labels.category}</Text>
            <Text style={[styles.headCell, { width: widths.description }]}>
              {labels.description}
            </Text>
            <Text style={[styles.headCell, { width: widths.method }]}>{labels.method}</Text>
            <Text style={[styles.headCell, { width: widths.spentBy }]}>{labels.spentBy}</Text>
            <Text style={[styles.headCell, { width: widths.receipt }]}>{labels.receipt}</Text>
            <Text style={[styles.headCell, styles.right, { width: widths.amount }]}>
              {labels.amount}
            </Text>
          </View>
          {rows.length === 0 ? (
            <Text style={styles.empty}>{labels.empty}</Text>
          ) : (
            rows.map((row, index) => (
              <View key={`${row.date}-${index}`} style={styles.row} wrap={false}>
                <Text style={[styles.cell, { width: widths.date }]}>{row.date}</Text>
                <Text style={[styles.cell, { width: widths.category }]}>{row.category}</Text>
                <Text style={[styles.cell, { width: widths.description }]}>
                  {row.description}
                </Text>
                <Text style={[styles.cell, { width: widths.method }]}>{row.method}</Text>
                <Text style={[styles.cell, { width: widths.spentBy }]}>{row.spentBy}</Text>
                <Text style={[styles.cell, { width: widths.receipt }]}>{row.receipt}</Text>
                <Text style={[styles.cell, styles.right, { width: widths.amount }]}>
                  {row.amount}
                </Text>
              </View>
            ))
          )}
          <View style={styles.totalsRow} wrap={false}>
            <Text style={[styles.totalCell, { width: '90%' }]}>{labels.total.toUpperCase()}</Text>
            <Text style={[styles.totalCell, styles.right, { width: widths.amount }]}>
              {totals.amount}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>{labels.purchases}</Text>
        <View style={styles.table}>
          <View style={styles.head} fixed>
            <Text style={[styles.headCell, { width: '10%' }]}>{labels.date}</Text>
            <Text style={[styles.headCell, { width: '20%' }]}>{labels.supplier}</Text>
            <Text style={[styles.headCell, { width: '30%' }]}>{labels.products}</Text>
            <Text style={[styles.headCell, styles.right, { width: '10%' }]}>
              {labels.total}
            </Text>
            <Text style={[styles.headCell, styles.right, { width: '9%' }]}>
              {labels.paid}
            </Text>
            <Text style={[styles.headCell, styles.right, { width: '9%' }]}>
              {labels.balance}
            </Text>
            <Text style={[styles.headCell, { width: '12%' }]}>{labels.status}</Text>
          </View>
          {purchases.length === 0 ? (
            <Text style={styles.empty}>{labels.empty}</Text>
          ) : (
            purchases.map((purchase, index) => (
              <View key={`${purchase.date}-${index}`} style={styles.row} wrap={false}>
                <Text style={[styles.cell, { width: '10%' }]}>{purchase.date}</Text>
                <Text style={[styles.cell, { width: '20%' }]}>{purchase.supplier}</Text>
                <Text style={[styles.cell, { width: '30%' }]}>{purchase.products}</Text>
                <Text style={[styles.cell, styles.right, { width: '10%' }]}>
                  {purchase.total}
                </Text>
                <Text style={[styles.cell, styles.right, { width: '9%' }]}>
                  {purchase.paid}
                </Text>
                <Text style={[styles.cell, styles.right, { width: '9%' }]}>
                  {purchase.balance}
                </Text>
                <Text style={[styles.cell, { width: '12%' }]}>{purchase.status}</Text>
              </View>
            ))
          )}
          <View style={styles.totalsRow} wrap={false}>
            <Text style={[styles.totalCell, { width: '60%' }]}>
              {labels.total.toUpperCase()}
            </Text>
            <Text style={[styles.totalCell, styles.right, { width: '10%' }]}>
              {totals.purchasesAmount}
            </Text>
            <Text style={[styles.totalCell, styles.right, { width: '9%' }]}>
              {totals.purchasesPaidListed}
            </Text>
            <Text style={[styles.totalCell, styles.right, { width: '9%' }]}>
              {totals.purchasesBalanceListed}
            </Text>
            <Text style={[styles.totalCell, { width: '12%' }]} />
          </View>
        </View>

        <Text style={styles.sectionTitle}>{labels.purchasesPayments}</Text>
        <View style={styles.table}>
          <View style={styles.head} fixed>
            <Text style={[styles.headCell, { width: '11%' }]}>{labels.date}</Text>
            <Text style={[styles.headCell, { width: '24%' }]}>{labels.supplier}</Text>
            <Text style={[styles.headCell, { width: '27%' }]}>{labels.products}</Text>
            <Text style={[styles.headCell, { width: '14%' }]}>{labels.method}</Text>
            <Text style={[styles.headCell, { width: '14%' }]}>{labels.spentBy}</Text>
            <Text style={[styles.headCell, styles.right, { width: '10%' }]}>
              {labels.amount}
            </Text>
          </View>
          {payments.length === 0 ? (
            <Text style={styles.empty}>{labels.empty}</Text>
          ) : (
            payments.map((payment, index) => (
              <View key={`${payment.date}-${index}`} style={styles.row} wrap={false}>
                <Text style={[styles.cell, { width: '11%' }]}>{payment.date}</Text>
                <Text style={[styles.cell, { width: '24%' }]}>{payment.supplier}</Text>
                <Text style={[styles.cell, { width: '27%' }]}>{payment.products}</Text>
                <Text style={[styles.cell, { width: '14%' }]}>{payment.method}</Text>
                <Text style={[styles.cell, { width: '14%' }]}>{payment.spentBy}</Text>
                <Text style={[styles.cell, styles.right, { width: '10%' }]}>
                  {payment.amount}
                </Text>
              </View>
            ))
          )}
          <View style={styles.totalsRow} wrap={false}>
            <Text style={[styles.totalCell, { width: '90%' }]}>
              {labels.total.toUpperCase()}
            </Text>
            <Text style={[styles.totalCell, styles.right, { width: '10%' }]}>
              {totals.paidPurchases}
            </Text>
          </View>
        </View>

        <Text style={styles.footer} fixed>
          {labels.footer}
        </Text>
      </Page>
    </Document>
  )
}
