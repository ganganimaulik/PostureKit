import { StyleSheet } from '@react-pdf/renderer'
import type { Status } from '@/core'
import { FONT_FAMILY } from './fonts'

/** Status colours that still read as text in black and white (the word is printed too). */
export const STATUS_INK: Readonly<Record<Status, string>> = {
  normal: '#15803d',
  borderline: '#b45309',
  abnormal: '#b91c1c',
  unrated: '#64748b',
}

export const INK = { text: '#0f172a', muted: '#475569', rule: '#cbd5e1', band: '#f1f5f9' }

export const styles = StyleSheet.create({
  page: {
    fontFamily: FONT_FAMILY,
    fontSize: 9,
    color: INK.text,
    paddingTop: 32,
    paddingBottom: 60,
    paddingHorizontal: 36,
    // No lineHeight here: react-pdf turns a unitless lineHeight into points at the element that
    // sets it (1.35 × 9 pt) and children inherit the points, so larger headings overlap the next
    // line, and the footer's page counter (a render prop) stops rendering at all. Noto Sans's own
    // line height is 1.36.
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginBottom: 14 },
  headerClinic: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', flex: 1 },
  logo: { width: 52, height: 52, objectFit: 'contain' },
  clinicName: { fontSize: 13, fontWeight: 700 },
  small: { fontSize: 8, color: INK.muted },
  headerTitle: { alignItems: 'flex-end' },
  title: { fontSize: 14, fontWeight: 700, textAlign: 'right' },
  rule: { borderBottomWidth: 1, borderBottomColor: INK.rule, marginBottom: 10 },
  patient: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 },
  patientCell: { width: '25%', marginBottom: 6, paddingRight: 6 },
  label: { fontSize: 7.5, color: INK.muted, textTransform: 'uppercase', letterSpacing: 0.4 },
  section: { marginBottom: 12 },
  sectionTitle: { fontSize: 11, fontWeight: 700, marginBottom: 6 },
  bullet: { flexDirection: 'row', gap: 4, marginBottom: 2 },
  viewBlock: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 14 },
  viewImage: { width: 180, maxHeight: 300, objectFit: 'contain' },
  viewTable: { flex: 1 },
  table: { borderWidth: 1, borderColor: INK.rule, borderRadius: 2 },
  tableHead: {
    flexDirection: 'row',
    backgroundColor: INK.band,
    borderBottomWidth: 1,
    borderBottomColor: INK.rule,
  },
  tableRow: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: INK.rule },
  cell: { paddingVertical: 3, paddingHorizontal: 4 },
  headCell: {
    paddingVertical: 3,
    paddingHorizontal: 4,
    fontSize: 7.5,
    color: INK.muted,
    fontWeight: 700,
  },
  status: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  statusSquare: { width: 6, height: 6, borderRadius: 1 },
  signature: { flexDirection: 'row', gap: 18, marginTop: 24 },
  signatureLine: { flex: 1, borderTopWidth: 1, borderTopColor: INK.text, paddingTop: 3 },
  footer: {
    position: 'absolute',
    left: 36,
    right: 36,
    bottom: 22,
    borderTopWidth: 0.5,
    borderTopColor: INK.rule,
    paddingTop: 5,
    fontSize: 7,
    color: INK.muted,
  },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  compareImages: { flexDirection: 'row', gap: 12, marginBottom: 8 },
  compareImage: { flex: 1 },
  // Two views to a page.
  compareImg: { height: 240, objectFit: 'contain', objectPosition: 'left top', marginTop: 2 },
})
