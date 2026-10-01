import { Document, Image, Page, Text, View } from '@react-pdf/renderer'
import { CHANGE_LABEL, type CompareRow } from '@/features/compare/compare-model'
import type { ReportClinic, ReportPatient } from '../report-model'
import { Footer, Header, PatientBlock, Section, Table, type Column } from './parts'
import { styles } from './styles'

export interface CompareReportModel {
  title: string
  clinic: ReportClinic
  patient: ReportPatient
  before: { date: string }
  after: { date: string }
  views: { id: string; label: string; before?: string; after?: string }[]
  rows: CompareRow[]
  algorithmVersion: string
}

const RESULT_INK = { improved: '#15803d', worse: '#b91c1c', unchanged: '#475569' } as const

const COLUMNS: readonly Column<CompareRow>[] = [
  {
    title: 'Measurement',
    width: '30%',
    render: (row) => (
      <View>
        <Text>{row.name}</Text>
        <Text style={styles.small}>{row.view}</Text>
      </View>
    ),
  },
  { title: 'Before (A)', width: '20%', render: (row) => <Text>{row.before}</Text> },
  { title: 'After (B)', width: '20%', render: (row) => <Text>{row.after}</Text> },
  { title: 'Change', width: '13%', render: (row) => <Text>{row.change}</Text> },
  {
    title: 'Result',
    width: '17%',
    render: (row) =>
      row.result ? (
        <Text style={{ color: RESULT_INK[row.result], fontWeight: 700 }}>
          {CHANGE_LABEL[row.result]}
        </Text>
      ) : (
        <Text>{'—'}</Text>
      ),
  },
]

/** Before and after photos per view, then A, B, change and the verdict (docs/SPEC.md §10). */
export function CompareReport({ model }: { model: CompareReportModel }) {
  return (
    <Document
      title={`${model.title}: ${model.patient.name}`}
      author={model.clinic.name}
      subject={model.title}
      creator="PostureKit"
      producer="PostureKit"
      language="en-IN"
    >
      <Page size="A4" style={styles.page}>
        <Footer algorithmVersion={model.algorithmVersion} note={model.clinic.footer} />
        <Header
          clinic={model.clinic}
          title={model.title}
          date={`${model.before.date} → ${model.after.date}`}
        />
        <View style={styles.rule} />
        <PatientBlock
          patient={model.patient}
          dates={[['Before → after', `${model.before.date} → ${model.after.date}`]]}
        />

        {model.views.map((view) => (
          <View key={view.id} wrap={false} style={styles.section}>
            <Text style={styles.sectionTitle}>{view.label}</Text>
            <View style={styles.compareImages}>
              {(['before', 'after'] as const).map((side) => (
                <View key={side} style={styles.compareImage}>
                  <Text style={styles.label}>
                    {side === 'before'
                      ? `Before (A) · ${model.before.date}`
                      : `After (B) · ${model.after.date}`}
                  </Text>
                  {view[side] ? (
                    <Image src={view[side]} style={styles.compareImg} />
                  ) : (
                    <Text style={styles.small}>No photo</Text>
                  )}
                </View>
              ))}
            </View>
          </View>
        ))}

        <Section title="Changes">
          {model.rows.length > 0 ? (
            <Table columns={COLUMNS} rows={model.rows} />
          ) : (
            <Text>No measurements to compare.</Text>
          )}
          <Text style={[styles.small, { marginTop: 4 }]}>
            Change is B − A; for left/right measurements the change in size. Changes under 1° or 0.5
            cm count as unchanged.
          </Text>
        </Section>
      </Page>
    </Document>
  )
}
