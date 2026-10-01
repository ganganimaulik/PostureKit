import { Search, UserPlus, Users } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { PageLoading } from '@/components/PageLoading'
import { buttonVariants } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { usePatients, type Patient } from '@/data'
import { ageInYears, formatDate, sexLabel } from '@/lib/format'

function PatientTable({ patients }: { patients: Patient[] }) {
  const navigate = useNavigate()
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Code</TableHead>
          <TableHead className="hidden md:table-cell">Age</TableHead>
          <TableHead className="hidden md:table-cell">Sex</TableHead>
          <TableHead className="hidden lg:table-cell">Updated</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {patients.map((patient) => (
          <TableRow
            key={patient.id}
            className="cursor-pointer"
            onClick={() => navigate(`/patients/${patient.id}`)}
          >
            <TableCell className="font-medium">
              <Link to={`/patients/${patient.id}`} className="hover:underline">
                {patient.fullName}
              </Link>
            </TableCell>
            <TableCell className="font-mono text-xs">{patient.patientCode}</TableCell>
            <TableCell className="hidden md:table-cell">
              {patient.dob ? ageInYears(patient.dob) : '—'}
            </TableCell>
            <TableCell className="hidden md:table-cell">{sexLabel(patient.sex)}</TableCell>
            <TableCell className="hidden text-muted-foreground lg:table-cell">
              {formatDate(patient.updatedAt)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

export function PatientsPage() {
  const [search, setSearch] = useState('')
  const query = useDeferredValue(search)
  const patients = usePatients(query)
  const addPatient = (
    <Link to="/patients/new" className={buttonVariants()}>
      <UserPlus aria-hidden />
      Add patient
    </Link>
  )

  return (
    <>
      <PageHeader
        title="Patients"
        description="Search, add and manage patients."
        actions={addPatient}
      />
      <div className="relative mb-4 max-w-sm">
        <Search
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          placeholder="Search by name or code"
          aria-label="Search patients"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="pl-8"
        />
      </div>

      {patients === undefined ? (
        <PageLoading />
      ) : patients.length > 0 ? (
        <PatientTable patients={patients} />
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Users aria-hidden />
            </EmptyMedia>
            <EmptyTitle>{query.trim() ? 'No matching patients' : 'No patients yet'}</EmptyTitle>
            <EmptyDescription>
              {query.trim()
                ? `No patient's name or code contains "${query.trim()}".`
                : 'Patients you add appear here.'}
            </EmptyDescription>
          </EmptyHeader>
          {!query.trim() && <EmptyContent>{addPatient}</EmptyContent>}
        </Empty>
      )}
    </>
  )
}
