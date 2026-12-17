import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'

const TABLE_WIDTH = 960

function clip(value: string, max: number) {
  const text = value ?? ''
  return text.length > max ? `${text.slice(0, max - 1)}...` : text
}

export interface BillingPdfRow {
  id: string
  invoiceNumber: string
  title: string
  vehicle: string
  customer: string
  date: string
  total: string
  delivery: string
  workStatus: string
  paid: string
  paymentDate: string
  recipientPayments: string[]
  balance: string
}

export interface BillingListPdfProps {
  workshopName: string
  generatedLabel: string
  filtersLabel: string
  logoDataUri?: string
  recipients: string[]
  rows: BillingPdfRow[]
  totals: {
    count: string
    total: string
    paid: string
    outstanding: string
  }
  labels: {
    title: string
    generated: string
    count: string
    total: string
    paid: string
    outstanding: string
    invoice: string
    jobTitle: string
    vehicle: string
    customer: string
    date: string
    totalColumn: string
    delivery: string
    workStatus: string
    paidColumn: string
    paymentDate: string
    balance: string
    empty: string
    footer: string
  }
}

const styles = StyleSheet.create({
  page: {
    padding: 22,
    fontFamily: 'Helvetica',
    fontSize: 6.2,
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
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 8,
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
    fontSize: 5.6,
    textAlign: 'center',
    maxWidth: 760,
  },
  generated: {
    fontSize: 5.5,
    color: '#4b5563',
    textAlign: 'center',
    marginTop: 3,
  },
  cards: { flexDirection: 'row', gap: 6, marginTop: 6, marginBottom: 6 },
  card: {
    flex: 1,
    borderWidth: 0.7,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    borderRadius: 2,
    padding: 5,
  },
  cardLabel: {
    color: '#4b5563',
    fontSize: 5.6,
    textTransform: 'uppercase',
    marginBottom: 1,
  },
  cardValue: { fontFamily: 'Helvetica-Bold', fontSize: 9.5, color: '#111827' },
  table: {
    borderWidth: 0.8,
    borderColor: '#111827',
    marginTop: 4,
  },
  head: {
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
    fontSize: 5.5,
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: '#cbd5e1',
    alignItems: 'center',
  },
  cell: {
    paddingVertical: 3,
    paddingHorizontal: 2,
    borderRightWidth: 0.5,
    borderRightColor: '#cbd5e1',
    fontSize: 6,
  },
  right: { textAlign: 'right' },
  empty: { padding: 14, textAlign: 'center', color: '#4b5563' },
  totalsBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 16,
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#111827',
    paddingTop: 5,
  },
  totalText: { fontSize: 6.4, fontFamily: 'Helvetica-Bold', color: '#111827' },
  footer: {
    position: 'absolute',
    bottom: 10,
    left: 22,
    right: 22,
    borderTopWidth: 0.5,
    borderTopColor: '#cbd5e1',
    paddingTop: 3,
    color: '#6b7280',
    fontSize: 4.8,
    textAlign: 'center',
  },
})

const normalWidths = {
  invoice: 64,
  vehicle: 96,
  customer: 94,
  date: 52,
  total: 58,
  delivery: 46,
  workStatus: 66,
  paid: 58,
  paymentDate: 58,
  balance: 96,
} as const

const compactWidths = {
  invoice: 56,
  vehicle: 78,
  customer: 74,
  date: 44,
  total: 50,
  delivery: 40,
  workStatus: 58,
  paid: 50,
  paymentDate: 46,
  balance: 80,
} as const

export function BillingListPdf({
  workshopName,
  generatedLabel,
  filtersLabel,
  logoDataUri,
  recipients,
  rows,
  totals,
  labels,
}: BillingListPdfProps) {
  const showRecipients = recipients.length > 0
  const widths = showRecipients ? compactWidths : normalWidths
  const fixedWidth = Object.values(widths).reduce((sum, width) => sum + width, 0)
  const maxRecipientsWidth = TABLE_WIDTH - fixedWidth - 80
  const recipientWidth = showRecipients
    ? Math.max(24, Math.min(42, maxRecipientsWidth / recipients.length))
    : 0
  const titleWidth = TABLE_WIDTH - fixedWidth - recipientWidth * recipients.length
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
    <Document>
      <Page size="LEGAL" orientation="landscape" style={styles.page}>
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
            {filtersLabel ? <Text style={styles.subtitle}>{filtersLabel}</Text> : null}
            <Text style={styles.generated}>
              {labels.generated}: {generatedLabel}
            </Text>
          </View>
        </View>

        <View style={styles.cards}>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{labels.count}</Text>
            <Text style={styles.cardValue}>{totals.count}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{labels.total}</Text>
            <Text style={styles.cardValue}>{totals.total}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{labels.paid}</Text>
            <Text style={styles.cardValue}>{totals.paid}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>{labels.outstanding}</Text>
            <Text style={styles.cardValue}>{totals.outstanding}</Text>
          </View>
        </View>

        <View style={styles.table}>
          <View style={styles.head} fixed>
            <Text style={[styles.headCell, { width: widths.invoice }]}>{labels.invoice}</Text>
            <Text style={[styles.headCell, { width: titleWidth }]}>{labels.jobTitle}</Text>
            <Text style={[styles.headCell, { width: widths.vehicle }]}>{labels.vehicle}</Text>
            <Text style={[styles.headCell, { width: widths.customer }]}>{labels.customer}</Text>
            <Text style={[styles.headCell, { width: widths.date }]}>{labels.date}</Text>
            <Text style={[styles.headCell, styles.right, { width: widths.total }]}>
              {labels.totalColumn}
            </Text>
            <Text style={[styles.headCell, { width: widths.delivery }]}>{labels.delivery}</Text>
            <Text style={[styles.headCell, { width: widths.workStatus }]}>
              {labels.workStatus}
            </Text>
            <Text style={[styles.headCell, styles.right, { width: widths.paid }]}>
              {labels.paidColumn}
            </Text>
            <Text style={[styles.headCell, { width: widths.paymentDate }]}>
              {labels.paymentDate}
            </Text>
            {recipients.map((recipient) => (
              <Text
                key={`head-${recipient}`}
                style={[styles.headCell, styles.right, { width: recipientWidth }]}
              >
                {clip(recipient, 14)}
              </Text>
            ))}
            <Text style={[styles.headCell, styles.right, { width: widths.balance }]}>
              {labels.balance}
            </Text>
          </View>
          {rows.length === 0 ? (
            <Text style={styles.empty}>{labels.empty}</Text>
          ) : (
            rows.map((row) => (
              <View key={row.id} style={styles.row} wrap={false}>
                <Text style={[styles.cell, { width: widths.invoice }]}>
                  {clip(row.invoiceNumber, 16)}
                </Text>
                <Text style={[styles.cell, { width: titleWidth }]}>
                  {clip(row.title, 64)}
                </Text>
                <Text style={[styles.cell, { width: widths.vehicle }]}>
                  {clip(row.vehicle, 40)}
                </Text>
                <Text style={[styles.cell, { width: widths.customer }]}>
                  {clip(row.customer, 38)}
                </Text>
                <Text style={[styles.cell, { width: widths.date }]}>
                  {clip(row.date, 14)}
                </Text>
                <Text style={[styles.cell, styles.right, { width: widths.total }]}>
                  {clip(row.total, 14)}
                </Text>
                <Text style={[styles.cell, { width: widths.delivery }]}>
                  {clip(row.delivery, 12)}
                </Text>
                <Text style={[styles.cell, { width: widths.workStatus }]}>
                  {clip(row.workStatus, 18)}
                </Text>
                <Text style={[styles.cell, styles.right, { width: widths.paid }]}>
                  {clip(row.paid, 14)}
                </Text>
                <Text style={[styles.cell, { width: widths.paymentDate }]}>
                  {clip(row.paymentDate, 14)}
                </Text>
                {row.recipientPayments.map((amount, index) => (
                  <Text
                    key={`${row.id}-recipient-${index}`}
                    style={[styles.cell, styles.right, { width: recipientWidth }]}
                  >
                    {clip(amount, 12)}
                  </Text>
                ))}
                <Text style={[styles.cell, styles.right, { width: widths.balance }]}>
                  {clip(row.balance, 24)}
                </Text>
              </View>
            ))
          )}
        </View>

        <View style={styles.totalsBar} wrap={false}>
          <Text style={styles.totalText}>
            {labels.total}: {totals.total}
          </Text>
          <Text style={styles.totalText}>
            {labels.paid}: {totals.paid}
          </Text>
          <Text style={styles.totalText}>
            {labels.outstanding}: {totals.outstanding}
          </Text>
        </View>

        <Text style={styles.footer} fixed>
          {labels.footer}
        </Text>
      </Page>
    </Document>
  )
}
