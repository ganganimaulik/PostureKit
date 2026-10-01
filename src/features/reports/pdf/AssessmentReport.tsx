import { Document, Image, Page, Text, View } from '@react-pdf/renderer'
import type { ReportModel, ReportRow } from '../report-model'
import {
  Bullets,
  Footer,
  Header,
  PatientBlock,
  Section,
  StatusCell,
  Table,
  type Column,
} from './parts'
import { styles } from './styles'

const MEASUREMENT_COLUMNS: readonly Column<ReportRow>[] = [
  { title: 'Measurement', width: '29%', render: (row) => <Text>{row.name}</Text> },
  { title: 'Value', width: '15%', render: (row) => <Text>{row.value}</Text> },
  { title: 'Direction', width: '19%', render: (row) => <Text>{row.direction || '—'}</Text> },
  { title: 'Reference', width: '17%', render: (row) => <Text>{row.reference}</Text> },
  // Wide enough for "Borderline" in bold beside its colour square.
  { title: 'Status', width: '20%', render: (row) => <StatusCell status={row.status} /> },
]

type RightLeftRow = ReportModel['rightLeft'][number]

const RIGHT_LEFT_COLUMNS: readonly Column<RightLeftRow>[] = [
  { title: 'Measurement', width: '34%', render: (row) => <Text>{row.name}</Text> },
  { title: 'Right', width: '25%', render: (row) => <Text>{row.right}</Text> },
  { title: 'Left', width: '25%', render: (row) => <Text>{row.left}</Text> },
  { title: 'Difference (R − L)', width: '16%', render: (row) => <Text>{row.difference}</Text> },
]

type PlumbRow = ReportModel['plumb'][number]

const PLUMB_COLUMNS: readonly Column<PlumbRow>[] = [
  { title: 'Measurement', width: '36%', render: (row) => <Text>{row.name}</Text> },
  { title: 'View', width: '16%', render: (row) => <Text>{row.view}</Text> },
  { title: 'Offset', width: '16%', render: (row) => <Text>{row.value}</Text> },
  { title: 'Direction', width: '16%', render: (row) => <Text>{row.direction || '—'}</Text> },
  { title: 'Status', width: '16%', render: (row) => <StatusCell status={row.status} /> },
]

/** The standing or sitting report (docs/SPEC.md §10), A4 portrait. */
export function AssessmentReport({ model }: { model: ReportModel }) {
  return (
    <Document
      title={`${model.title}: ${model.patient.name}, ${model.patient.date}`}
      author={model.clinic.name}
      subject={model.title}
      creator="PostureKit"
      producer="PostureKit"
      language="en-IN"
    >
      <Page size="A4" style={styles.page}>
        <Footer algorithmVersion={model.algorithmVersion} note={model.clinic.footer} />
        <Header clinic={model.clinic} title={model.title} date={model.patient.date} />
        <View style={styles.rule} />
        <PatientBlock patient={model.patient} />

        <Section title="Summary of findings">
          {model.summary.length > 0 ? (
            <Bullets items={model.summary} />
          ) : (
            <Text>No borderline or abnormal findings.</Text>
          )}
          {model.notAssessed.length > 0 ? (
            <Text style={[styles.small, { marginTop: 4 }]}>
              Not assessed: {model.notAssessed.join('; ')}.
            </Text>
          ) : null}
        </Section>

        {model.views.map((view) => (
          <View key={view.id} wrap={false} style={styles.section}>
            <Text style={styles.sectionTitle}>{view.label}</Text>
            <View style={styles.viewBlock}>
              {view.image ? <Image src={view.image} style={styles.viewImage} /> : null}
              <View style={styles.viewTable}>
                {view.rows.length > 0 ? (
                  <Table columns={MEASUREMENT_COLUMNS} rows={view.rows} />
                ) : (
                  <Text style={styles.small}>No measurements from this view.</Text>
                )}
              </View>
            </View>
          </View>
        ))}

        {model.rightLeft.length > 0 ? (
          <Section title="Right vs left" keep>
            <Table columns={RIGHT_LEFT_COLUMNS} rows={model.rightLeft} />
          </Section>
        ) : null}

        {model.plumb.length > 0 ? (
          <Section title="Plumb-line deviations" keep>
            <Table columns={PLUMB_COLUMNS} rows={model.plumb} />
          </Section>
        ) : null}

        <Section title="Clinician notes and recommendations" keep>
          <Text>{model.notes || '—'}</Text>
        </Section>

        <View style={styles.signature} wrap={false}>
          <Text style={styles.signatureLine}>Clinician</Text>
          <Text style={styles.signatureLine}>Signature</Text>
          <Text style={styles.signatureLine}>Date</Text>
        </View>

        {model.appendix.length > 0 ? (
          <View break>
            <Text style={styles.sectionTitle}>Appendix: measurements</Text>
            {model.appendix.map((item) => (
              <View key={item.name} style={{ marginBottom: 4 }} wrap={false}>
                <Text>
                  <Text style={{ fontWeight: 700 }}>{item.name}: </Text>
                  {item.definition}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </Page>
    </Document>
  )
}
