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

export interface ExpensesPdfProps {
  workshopName: string
  workshopAddress: string
  workshopPhone: string
  rangeLabel: string
  generatedLabel: string
  rows: ExpensesPdfRow[]
  totals: {
    count: string
    amount: string
  }
  labels: {
    title: string
    range: string
    generated: string
    total: string
    count: string
    date: string
    category: string
    description: string
    method: string
    spentBy: string
    receipt: string
    amount: string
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
  cards: { flexDirection: 'row', gap: 7, marginTop: 10, marginBottom: 9 },
  card: { flex: 1, borderWidth: 1, borderColor: '#d5e1ec', borderRadius: 3, padding: 6 },
  cardLabel: {
    color: '#566574',
    fontSize: 6.5,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  cardValue: { fontFamily: 'Helvetica-Bold', fontSize: 11, color: '#103d6f' },
  table: { borderWidth: 1, borderColor: '#d5e1ec' },
  head: { flexDirection: 'row', backgroundColor: '#103d6f' },
  headCell: {
    padding: 4,
    color: '#ffffff',
    fontFamily: 'Helvetica-Bold',
    fontSize: 6.5,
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
            <Text style={styles.cardLabel}>{labels.count}</Text>
            <Text style={styles.cardValue}>{totals.count}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{labels.total}</Text>
            <Text style={styles.cardValue}>{totals.amount}</Text>
          </View>
        </View>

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

        <Text style={styles.footer} fixed>
          {labels.footer}
        </Text>
      </Page>
    </Document>
  )
}
