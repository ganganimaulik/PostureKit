import { UserPlus } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export function PatientsPage() {
  return (
    <>
      <PageHeader
        title="Patients"
        description="Search, add and manage patients."
        actions={
          <Button disabled>
            <UserPlus aria-hidden />
            Add patient
          </Button>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle>No patients yet</CardTitle>
          <CardDescription>Patients you add appear here.</CardDescription>
        </CardHeader>
      </Card>
    </>
  )
}
