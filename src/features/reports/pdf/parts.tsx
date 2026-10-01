import { Image, Text, View } from '@react-pdf/renderer'
import type { ReactNode } from 'react'
import { APP_NAME } from '@/config'
import type { Status } from '@/core'
import type { ReportClinic, ReportPatient } from '../report-model'
import { STATUS_LABEL } from '../report-model'
import { DISCLAIMER } from './constants'
import { STATUS_INK, styles } from './styles'

export function Header({
  clinic,
  title,
  date,
}: {
  clinic: ReportClinic
  title: string
  date: string
}) {
  return (
    <View style={styles.header}>
      <View style={styles.headerClinic}>
        {clinic.logo ? <Image src={clinic.logo} style={styles.logo} /> : null}
        <View style={{ flex: 1 }}>
          {clinic.name ? <Text style={styles.clinicName}>{clinic.name}</Text> : null}
          {clinic.address ? <Text style={styles.small}>{clinic.address}</Text> : null}
          {clinic.contact.length > 0 ? (
            <Text style={styles.small}>{clinic.contact.join(' · ')}</Text>
          ) : null}
        </View>
      </View>
      <View style={styles.headerTitle}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.small}>{date}</Text>
      </View>
    </View>
  )
}

function PatientCell({ label, value }: { label: string; value?: string }) {
  return (
    <View style={styles.patientCell}>
      <Text style={styles.label}>{label}</Text>
      <Text>{value ?? '—'}</Text>
    </View>
  )
}

/** `dates` replaces the "Assessed" date, e.g. with before and after in a comparison. */
export function PatientBlock({
  patient,
  dates = [['Assessed', patient.date]],
}: {
  patient: ReportPatient
  dates?: readonly (readonly [label: string, date: string])[]
}) {
  return (
    <View style={styles.patient}>
      <PatientCell label="Patient" value={patient.name} />
      <PatientCell label="Code" value={patient.code} />
      <PatientCell label="Age" value={patient.age} />
      <PatientCell label="Sex" value={patient.sex} />
      <PatientCell label="Height" value={patient.height} />
      {dates.map(([label, date]) => (
        <PatientCell key={label} label={label} value={date} />
      ))}
      <PatientCell label="Clinician" value={patient.clinician} />
      <PatientCell label="Complaint" value={patient.complaint} />
    </View>
  )
}

export function Section({
  title,
  children,
  keep,
}: {
  title: string
  children: ReactNode
  /** Keep the whole section on one page. */
  keep?: boolean
}) {
  if (keep) {
    return (
      <View style={styles.section} wrap={false}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {children}
      </View>
    )
  }
  // Never a heading alone at the foot of a page: it moves on unless 60 pt of content fit after
  // it. react-pdf only honours minPresenceAhead on a sibling of the content, not on a first child.
  return (
    <>
      <Text style={styles.sectionTitle} minPresenceAhead={60}>
        {title}
      </Text>
      <View style={styles.section}>{children}</View>
    </>
  )
}

export function Bullets({ items }: { items: readonly string[] }) {
  return (
    <View>
      {items.map((item, index) => (
        <View key={index} style={styles.bullet}>
          <Text>•</Text>
          <Text style={{ flex: 1 }}>{item}</Text>
        </View>
      ))}
    </View>
  )
}

/** Colour and the word, so the status survives black-and-white printing. */
export function StatusCell({ status }: { status: Status }) {
  return (
    <View style={styles.status}>
      <View style={[styles.statusSquare, { backgroundColor: STATUS_INK[status] }]} />
      <Text style={{ color: STATUS_INK[status], fontWeight: 700 }}>{STATUS_LABEL[status]}</Text>
    </View>
  )
}

export interface Column<T> {
  title: string
  width: string
  render: (row: T) => ReactNode
}

export function Table<T>({ columns, rows }: { columns: readonly Column<T>[]; rows: readonly T[] }) {
  return (
    <View style={styles.table}>
      <View style={styles.tableHead} fixed>
        {columns.map((column) => (
          <Text key={column.title} style={[styles.headCell, { width: column.width }]}>
            {column.title}
          </Text>
        ))}
      </View>
      {rows.map((row, index) => (
        <View key={index} style={styles.tableRow} wrap={false}>
          {columns.map((column) => (
            <View key={column.title} style={[styles.cell, { width: column.width }]}>
              {column.render(row)}
            </View>
          ))}
        </View>
      ))}
    </View>
  )
}

/** On every page: page x of y, the app and algorithm version, and the disclaimer. */
export function Footer({ algorithmVersion, note }: { algorithmVersion: string; note?: string }) {
  return (
    <View style={styles.footer} fixed>
      {note ? <Text>{note}</Text> : null}
      <Text>{DISCLAIMER}</Text>
      <View style={styles.footerRow}>
        <Text>
          {APP_NAME}
          {algorithmVersion ? ` · algorithm ${algorithmVersion}` : ''}
        </Text>
        <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
      </View>
    </View>
  )
}
