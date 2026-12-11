import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'

const widths = {
  date: '8%',
  order: '8%',
  customer: '16%',
  vehicle: '13%',
  part: '22%',
  quantity: '6%',
  unitCost: '8%',
  totalCost: '9%',
  receipt: '6%',
  source: '4%',
} as const

export interface PartPurchasesPdfRow {
  date: string
  orderNumber: string
  customer: string
  vehicle: string
  partName: string
  partNumber: string
  quantity: string
  unitCost: string
  totalCost: string
  receipt: string
  source: string
}

export interface PartPurchasesPdfProps {
  workshopName: string
  workshopAddress: string
  workshopPhone: string
  rangeLabel: string
  generatedLabel: string
  rows: PartPurchasesPdfRow[]
  totals: {
    lines: string
    withReceipt: string
    units: string
    cost: string
  }
  labels: {
    title: string
    subtitle: string
    range: string
    generated: string
    lines: string
    withReceipt: string
    units: string
    totalCost: string
    date: string
    order: string
    customer: string
    vehicle: string
    part: string
    quantity: string
    unitCost: string
    totalCostColumn: string
    receipt: string
    source: string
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
  subtitle: { color: '#566574', fontSize: 8, marginTop: 2 },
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
    fontSize: 6.3,
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    borderTopWidth: 0.5,
    borderTopColor: '#e6edf4',
    alignItems: 'center',
  },
  cell: { padding: 4, fontSize: 7 },
  muted: { color: '#566574' },
  right: { textAlign: 'right' },
  empty: { padding: 16, textAlign: 'center', color: '#566574' },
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

export function PartPurchasesPdf({
  workshopName,
  workshopAddress,
  workshopPhone,
  rangeLabel,
  generatedLabel,
  rows,
  totals,
  labels,
}: PartPurchasesPdfProps) {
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
        <Text style={styles.subtitle}>{labels.subtitle}</Text>

        <View style={styles.cards}>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{labels.lines}</Text>
            <Text style={styles.cardValue}>{totals.lines}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{labels.withReceipt}</Text>
            <Text style={styles.cardValue}>{totals.withReceipt}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{labels.units}</Text>
            <Text style={styles.cardValue}>{totals.units}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{labels.totalCost}</Text>
            <Text style={styles.cardValue}>{totals.cost}</Text>
          </View>
        </View>

        <View style={styles.table}>
          <View style={styles.head}>
            <Text style={[styles.headCell, { width: widths.date }]}>{labels.date}</Text>
            <Text style={[styles.headCell, { width: widths.order }]}>{labels.order}</Text>
            <Text style={[styles.headCell, { width: widths.customer }]}>{labels.customer}</Text>
            <Text style={[styles.headCell, { width: widths.vehicle }]}>{labels.vehicle}</Text>
            <Text style={[styles.headCell, { width: widths.part }]}>{labels.part}</Text>
            <Text style={[styles.headCell, styles.right, { width: widths.quantity }]}>
              {labels.quantity}
            </Text>
            <Text style={[styles.headCell, styles.right, { width: widths.unitCost }]}>
              {labels.unitCost}
            </Text>
            <Text style={[styles.headCell, styles.right, { width: widths.totalCost }]}>
              {labels.totalCostColumn}
            </Text>
            <Text style={[styles.headCell, { width: widths.receipt }]}>{labels.receipt}</Text>
            <Text style={[styles.headCell, { width: widths.source }]}>{labels.source}</Text>
          </View>
          {rows.length === 0 ? (
            <Text style={styles.empty}>{labels.empty}</Text>
          ) : (
            rows.map((row, index) => (
              <View key={`${row.orderNumber}-${row.partName}-${index}`} style={styles.row} wrap>
                <Text style={[styles.cell, { width: widths.date }]}>{row.date}</Text>
                <Text style={[styles.cell, { width: widths.order }]}>{row.orderNumber}</Text>
                <Text style={[styles.cell, { width: widths.customer }]}>{row.customer}</Text>
                <Text style={[styles.cell, { width: widths.vehicle }]}>{row.vehicle}</Text>
                <View style={{ width: widths.part }}>
                  <Text style={styles.cell}>{row.partName}</Text>
                  {row.partNumber ? (
                    <Text style={[styles.cell, styles.muted]}>{row.partNumber}</Text>
                  ) : null}
                </View>
                <Text style={[styles.cell, styles.right, { width: widths.quantity }]}>
                  {row.quantity}
                </Text>
                <Text style={[styles.cell, styles.right, { width: widths.unitCost }]}>
                  {row.unitCost}
                </Text>
                <Text style={[styles.cell, styles.right, { width: widths.totalCost }]}>
                  {row.totalCost}
                </Text>
                <Text style={[styles.cell, { width: widths.receipt }]}>{row.receipt}</Text>
                <Text style={[styles.cell, styles.muted, { width: widths.source }]}>
                  {row.source}
                </Text>
              </View>
            ))
          )}
        </View>

        <Text style={styles.footer} fixed>
          {labels.footer}
        </Text>
      </Page>
    </Document>
  )
}
