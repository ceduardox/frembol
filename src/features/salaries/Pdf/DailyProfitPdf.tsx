import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer'

export interface DailyProfitPdfRow {
  date: string
  jobs: number
  revenue: string
  materials: string
  salaries: string
  utility: string
  materialsDetail: string
}

export interface DailyProfitPdfJob {
  date: string
  orderNumber: string
  customer: string
  materials: string
  revenue: string
  materialsCost: string
}
export interface DailyProfitPdfOrder {
  date: string
  orderNumber: string
  customer: string
  vehicle: string
  detail: string
  materials: string
  pu: string
  materialsCost: string
  workAmount: string
  paid: string
  credit: string
  utility: string
  receivedBy: string
}
export interface DailyProfitPdfMaterial {
  date: string
  orderNumber: string
  customer: string
  name: string
  quantity: number
  unitCost: string
  totalCost: string
}
export interface DailyProfitPdfProps {
  workshopName: string
  workshopAddress: string
  workshopPhone: string
  rangeLabel: string
  generatedLabel: string
  rows: DailyProfitPdfRow[]
  detailedJobs: DailyProfitPdfJob[]
  materials: DailyProfitPdfMaterial[]
  orders: DailyProfitPdfOrder[]
  totals: {
    revenue: string
    materials: string
    salaries: string
    utility: string
  }
  labels: {
    title: string
    subtitle: string
    date: string
    jobs: string
    revenue: string
    materials: string
    salaries: string
    utility: string
    totals: string
    generated: string
    footer: string
    customer: string
    materialsDetail: string
    materialsCost: string
    orderNumber: string
    quantity: string
    unitCost: string
    totalCost: string
    vehicle: string
    detail: string
    pu: string
    workAmount: string
    paid: string
    credit: string
    receivedBy: string
    ordersTitle: string
  }
}

const styles = StyleSheet.create({
  page: { padding: 32, fontFamily: 'Helvetica', fontSize: 9, color: '#16202b' },
  orderPage: { padding: 28, fontFamily: 'Helvetica', fontSize: 8, color: '#16202b' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 2,
    borderBottomColor: '#103d6f',
    paddingBottom: 9,
  },
  workshop: { fontSize: 18, fontFamily: 'Helvetica-Bold', color: '#103d6f' },
  meta: { color: '#566574', fontSize: 8, marginTop: 2 },
  generated: { color: '#566574', fontSize: 8, textAlign: 'right' },
  title: { fontSize: 15, fontFamily: 'Helvetica-Bold', color: '#103d6f', marginTop: 14 },
  subtitle: { color: '#566574', fontSize: 8.5, marginTop: 2 },
  table: { marginTop: 14, borderWidth: 1, borderColor: '#d5e1ec' },
  head: { flexDirection: 'row', backgroundColor: '#103d6f' },
  headCell: {
    padding: 7,
    color: '#ffffff',
    fontFamily: 'Helvetica-Bold',
    fontSize: 7.5,
    textTransform: 'uppercase',
  },
  row: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#e6edf4' },
  cell: { padding: 7, fontSize: 9 },
  date: { width: 100 },
  jobs: { width: 60, textAlign: 'center' },
  money: { flex: 1, textAlign: 'right' },
  utility: { color: '#047857' },
  loss: { color: '#b91c1c' },
  materialNote: { fontSize: 6.5, color: '#566574', marginTop: 2, textAlign: 'right' },
  totals: {
    flexDirection: 'row',
    borderTopWidth: 2,
    borderTopColor: '#103d6f',
    backgroundColor: '#fdece2',
  },
  totalLabel: {
    width: 160,
    padding: 8,
    fontFamily: 'Helvetica-Bold',
    fontSize: 9,
    color: '#103d6f',
    textAlign: 'right',
  },
  totalValue: {
    flex: 1,
    padding: 8,
    fontFamily: 'Helvetica-Bold',
    fontSize: 9,
    color: '#103d6f',
    textAlign: 'right',
  },
  totalDate: { width: 160 },
  jobTable: { marginTop: 14, borderWidth: 1, borderColor: '#d5e1ec' },
  jobHead: { flexDirection: 'row', backgroundColor: '#103d6f' },
  jobRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#e6edf4' },
  jobCell: { padding: 6, fontSize: 8 },
  jobDate: { width: 82 },
  jobOrder: { width: 82 },
  jobCustomer: { flex: 1 },
  jobMaterials: { flex: 2 },
  jobMoney: { flex: 1, textAlign: 'right' },
  materialQty: { width: 55, textAlign: 'right' },
  materialUnit: { flex: 1, textAlign: 'right' },
  materialTotal: { flex: 1, textAlign: 'right' },
  orderDate: { width: 70 },
  orderNumber: { width: 70 },
  orderCustomer: { width: 120 },
  orderDetail: { width: 120 },
  orderMaterials: { width: 180 },
  orderPU: { width: 55, textAlign: 'right' },
  orderPM: { width: 65, textAlign: 'right' },
  orderAmount: { width: 70, textAlign: 'right' },
  orderPaid: { width: 60, textAlign: 'right' },
  orderCredit: { width: 60, textAlign: 'right' },
  orderUtility: { width: 70, textAlign: 'right' },
  orderReceived: { width: 80 },
  footer: { marginTop: 18, fontSize: 7.5, color: '#8a97a5', textAlign: 'center' },
})

export function DailyProfitPdf(props: DailyProfitPdfProps) {
  const { labels } = props
  return (
    <Document>
      <Page size="A4" orientation="landscape" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.workshop}>{props.workshopName}</Text>
            {props.workshopAddress ? <Text style={styles.meta}>{props.workshopAddress}</Text> : null}
            {props.workshopPhone ? <Text style={styles.meta}>{props.workshopPhone}</Text> : null}
          </View>
          <Text style={styles.generated}>
            {labels.generated}: {props.generatedLabel}
          </Text>
        </View>

        <Text style={styles.title}>{labels.title}</Text>
        <Text style={styles.subtitle}>{props.rangeLabel}</Text>

        <View style={styles.table}>
          <View style={styles.head}>
            <Text style={[styles.headCell, styles.date]}>{labels.date}</Text>
            <Text style={[styles.headCell, styles.jobs]}>{labels.jobs}</Text>
            <Text style={[styles.headCell, styles.money]}>{labels.revenue}</Text>
            <Text style={[styles.headCell, styles.money]}>{labels.materials}</Text>
            <Text style={[styles.headCell, styles.money]}>{labels.salaries}</Text>
            <Text style={[styles.headCell, styles.money]}>{labels.utility}</Text>
          </View>
          {props.rows.map((row, index) => (
            <View key={`${row.date}-${index}`} style={styles.row} wrap={false}>
              <Text style={[styles.cell, styles.date]}>{row.date}</Text>
              <Text style={[styles.cell, styles.jobs]}>{row.jobs}</Text>
              <Text style={[styles.cell, styles.money]}>{row.revenue}</Text>
              <View style={[styles.cell, styles.money]}><Text>{row.materials}</Text>{row.materialsDetail ? (<Text style={styles.materialNote}>{row.materialsDetail}</Text>) : null}</View>
              <Text style={[styles.cell, styles.money]}>{row.salaries}</Text>
              <Text
                style={[
                  styles.cell,
                  styles.money,
                  row.utility.startsWith('-') ? styles.loss : styles.utility,
                ]}
              >
                {row.utility}
              </Text>
            </View>
          ))}
          <View style={styles.totals}>
            <Text style={styles.totalLabel}>{labels.totals}</Text>
            <Text style={styles.totalValue}>{props.totals.revenue}</Text>
            <Text style={styles.totalValue}>{props.totals.materials}</Text>
            <Text style={styles.totalValue}>{props.totals.salaries}</Text>
            <Text style={styles.totalValue}>{props.totals.utility}</Text>
          </View>
        </View>

        <Text style={styles.footer}>{labels.footer}</Text>
      </Page>

      <Page size="A4" orientation="landscape" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.workshop}>{props.workshopName}</Text>
            {props.workshopAddress ? <Text style={styles.meta}>{props.workshopAddress}</Text> : null}
            {props.workshopPhone ? <Text style={styles.meta}>{props.workshopPhone}</Text> : null}
          </View>
          <Text style={styles.generated}>
            {labels.generated}: {props.generatedLabel}
          </Text>
        </View>

        <Text style={styles.title}>{labels.jobs}</Text>
        <Text style={styles.subtitle}>{props.rangeLabel}</Text>

        <View style={styles.jobTable}>
          <View style={styles.jobHead}>
            <Text style={[styles.headCell, styles.jobDate]}>{labels.date}</Text>
            <Text style={[styles.headCell, styles.jobOrder]}>{labels.orderNumber}</Text>
            <Text style={[styles.headCell, styles.jobCustomer]}>{labels.customer}</Text>
            <Text style={[styles.headCell, styles.jobMaterials]}>{labels.materialsDetail}</Text>
            <Text style={[styles.headCell, styles.jobMoney]}>{labels.revenue}</Text>
            <Text style={[styles.headCell, styles.jobMoney]}>{labels.materialsCost}</Text>
          </View>
          {props.detailedJobs.map((job, index) => (
            <View key={`${job.orderNumber}-${index}`} style={styles.jobRow} wrap={false}>
              <Text style={[styles.jobCell, styles.jobDate]}>{job.date}</Text>
              <Text style={[styles.jobCell, styles.jobOrder]}>{job.orderNumber}</Text>
              <Text style={[styles.jobCell, styles.jobCustomer]}>{job.customer}</Text>
              <Text style={[styles.jobCell, styles.jobMaterials]}>{job.materials || '—'}</Text>
              <Text style={[styles.jobCell, styles.jobMoney]}>{job.revenue}</Text>
              <Text style={[styles.jobCell, styles.jobMoney]}>{job.materialsCost}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.footer}>{labels.footer}</Text>
      </Page>

      {props.materials.length > 0 && (
        <Page size="A4" orientation="landscape" style={styles.page}>
          <View style={styles.header}>
            <View>
              <Text style={styles.workshop}>{props.workshopName}</Text>
              {props.workshopAddress ? (
                <Text style={styles.meta}>{props.workshopAddress}</Text>
              ) : null}
              {props.workshopPhone ? (
                <Text style={styles.meta}>{props.workshopPhone}</Text>
              ) : null}
            </View>
            <Text style={styles.generated}>
              {labels.generated}: {props.generatedLabel}
            </Text>
          </View>

          <Text style={styles.title}>{labels.materialsDetail}</Text>
          <Text style={styles.subtitle}>{props.rangeLabel}</Text>

          <View style={styles.jobTable}>
            <View style={styles.jobHead}>
              <Text style={[styles.headCell, styles.jobDate]}>{labels.date}</Text>
              <Text style={[styles.headCell, styles.jobOrder]}>{labels.orderNumber}</Text>
              <Text style={[styles.headCell, styles.jobCustomer]}>{labels.customer}</Text>
              <Text style={[styles.headCell, styles.jobMaterials]}>{labels.materialsDetail}</Text>
              <Text style={[styles.headCell, styles.materialQty]}>{labels.quantity}</Text>
              <Text style={[styles.headCell, styles.materialUnit]}>{labels.unitCost}</Text>
              <Text style={[styles.headCell, styles.materialTotal]}>{labels.totalCost}</Text>
            </View>
            {props.materials.map((material, index) => (
              <View key={`${material.orderNumber}-${index}`} style={styles.jobRow} wrap={false}>
                <Text style={[styles.jobCell, styles.jobDate]}>{material.date}</Text>
                <Text style={[styles.jobCell, styles.jobOrder]}>{material.orderNumber}</Text>
                <Text style={[styles.jobCell, styles.jobCustomer]}>{material.customer}</Text>
                <Text style={[styles.jobCell, styles.jobMaterials]}>{material.name}</Text>
                <Text style={[styles.jobCell, styles.materialQty]}>{material.quantity}</Text>
                <Text style={[styles.jobCell, styles.materialUnit]}>{material.unitCost}</Text>
                <Text style={[styles.jobCell, styles.materialTotal]}>{material.totalCost}</Text>
              </View>
            ))}
          </View>

          <Text style={styles.footer}>{labels.footer}</Text>
        </Page>
      )}

      {props.orders.length > 0 && (
        <Page size="A3" orientation="landscape" style={styles.orderPage}>
          <View style={styles.header}>
            <View>
              <Text style={styles.workshop}>{props.workshopName}</Text>
              {props.workshopAddress ? (
                <Text style={styles.meta}>{props.workshopAddress}</Text>
              ) : null}
              {props.workshopPhone ? (
                <Text style={styles.meta}>{props.workshopPhone}</Text>
              ) : null}
            </View>
            <Text style={styles.generated}>
              {labels.generated}: {props.generatedLabel}
            </Text>
          </View>

          <Text style={styles.title}>{labels.ordersTitle}</Text>
          <Text style={styles.subtitle}>{props.rangeLabel}</Text>

          <View style={styles.jobTable}>
            <View style={styles.jobHead}>
              <Text style={[styles.headCell, styles.orderDate]}>{labels.date}</Text>
              <Text style={[styles.headCell, styles.orderNumber]}>{labels.orderNumber}</Text>
              <Text style={[styles.headCell, styles.orderCustomer]}>{labels.customer}</Text>
              <Text style={[styles.headCell, styles.orderDetail]}>{labels.detail}</Text>
              <Text style={[styles.headCell, styles.orderMaterials]}>{labels.materialsDetail}</Text>
              <Text style={[styles.headCell, styles.orderPU]}>{labels.pu}</Text>
              <Text style={[styles.headCell, styles.orderPM]}>{labels.materialsCost}</Text>
              <Text style={[styles.headCell, styles.orderAmount]}>{labels.workAmount}</Text>
              <Text style={[styles.headCell, styles.orderPaid]}>{labels.paid}</Text>
              <Text style={[styles.headCell, styles.orderCredit]}>{labels.credit}</Text>
              <Text style={[styles.headCell, styles.orderUtility]}>{labels.utility}</Text>
              <Text style={[styles.headCell, styles.orderReceived]}>{labels.receivedBy}</Text>
            </View>
            {props.orders.map((order, index) => (
              <View key={`${order.orderNumber}-${index}`} style={styles.jobRow} wrap={false}>
                <Text style={[styles.jobCell, styles.orderDate]}>{order.date}</Text>
                <Text style={[styles.jobCell, styles.orderNumber]}>{order.orderNumber}</Text>
                <Text style={[styles.jobCell, styles.orderCustomer]}>
                  {order.customer}
                  {order.vehicle ? ` · ${order.vehicle}` : ''}
                </Text>
                <Text style={[styles.jobCell, styles.orderDetail]}>{order.detail}</Text>
                <Text style={[styles.jobCell, styles.orderMaterials]}>{order.materials || '—'}</Text>
                <Text style={[styles.jobCell, styles.orderPU]}>{order.pu}</Text>
                <Text style={[styles.jobCell, styles.orderPM]}>{order.materialsCost}</Text>
                <Text style={[styles.jobCell, styles.orderAmount]}>{order.workAmount}</Text>
                <Text style={[styles.jobCell, styles.orderPaid]}>{order.paid}</Text>
                <Text style={[styles.jobCell, styles.orderCredit]}>{order.credit}</Text>
                <Text
                  style={[
                    styles.jobCell,
                    styles.orderUtility,
                    order.utility.startsWith('-') ? styles.loss : styles.utility,
                  ]}
                >
                  {order.utility}
                </Text>
                <Text style={[styles.jobCell, styles.orderReceived]}>{order.receivedBy || '—'}</Text>
              </View>
            ))}
          </View>

          <Text style={styles.footer}>{labels.footer}</Text>
        </Page>
      )}
    </Document>
  )
}









