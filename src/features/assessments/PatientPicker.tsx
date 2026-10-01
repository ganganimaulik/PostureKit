import { Search, UserPlus } from 'lucide-react'
import { useDeferredValue, useId, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { patientsRepo, useNextPatientCode, usePatient, usePatients } from '@/data'
import { PatientForm } from '@/features/patients/PatientForm'
import { patientFormValues } from '@/features/patients/patient-schema'
import { cn } from '@/lib/utils'

const MAX_RESULTS = 8

interface PatientPickerProps {
  value: string
  onChange: (patientId: string) => void
  invalid?: boolean
  errorId?: string
}

/** Pick an existing patient by name or code, or add one without leaving the wizard. */
export function PatientPicker({ value, onChange, invalid, errorId }: PatientPickerProps) {
  const id = useId()
  const selected = usePatient(value || undefined)
  const [changing, setChanging] = useState(!value)
  const [search, setSearch] = useState('')
  const query = useDeferredValue(search)
  const patients = usePatients(query)
  const nextCode = useNextPatientCode()
  const [adding, setAdding] = useState(false)

  if (value && selected && !changing) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
        <div>
          <p className="font-medium">{selected.fullName}</p>
          <p className="font-mono text-xs text-muted-foreground">{selected.patientCode}</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => setChanging(true)}>
          Change patient
        </Button>
      </div>
    )
  }

  const results = patients?.slice(0, MAX_RESULTS) ?? []
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-48 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Search patients"
            placeholder="Search by name or code"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-8"
            aria-invalid={invalid || undefined}
            aria-describedby={errorId}
          />
        </div>
        <Button type="button" variant="outline" onClick={() => setAdding(true)}>
          <UserPlus aria-hidden />
          New patient
        </Button>
      </div>

      <fieldset className="grid gap-1" aria-label="Patients">
        {patients === undefined ? null : results.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {query.trim() ? 'No matching patients.' : 'No patients yet. Add one to continue.'}
          </p>
        ) : (
          results.map((patient) => (
            <label
              key={patient.id}
              htmlFor={`${id}-${patient.id}`}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm hover:bg-muted/60',
                patient.id === value && 'border-primary bg-muted',
              )}
            >
              <input
                type="radio"
                id={`${id}-${patient.id}`}
                name={`${id}-patient`}
                checked={patient.id === value}
                onChange={() => {
                  onChange(patient.id)
                  setChanging(false)
                }}
                className="size-4 accent-primary"
              />
              <span className="flex-1 font-medium">{patient.fullName}</span>
              <span className="font-mono text-xs text-muted-foreground">{patient.patientCode}</span>
            </label>
          ))
        )}
        {patients && patients.length > MAX_RESULTS && (
          <p className="text-xs text-muted-foreground">
            Showing {MAX_RESULTS} of {patients.length}. Search to narrow the list.
          </p>
        )}
      </fieldset>

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>New patient</DialogTitle>
            <DialogDescription>Only the name is required.</DialogDescription>
          </DialogHeader>
          {nextCode !== undefined && (
            <PatientForm
              defaultValues={patientFormValues(null, nextCode)}
              submitLabel="Add patient"
              onCancel={() => setAdding(false)}
              onSubmit={async (input) => {
                const patient = await patientsRepo.create(input)
                toast.success(`Added ${patient.fullName}.`)
                onChange(patient.id)
                setChanging(false)
                setAdding(false)
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
