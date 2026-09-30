import { PageHeader } from '@/components/PageHeader'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export function PatientDetailPage() {
  return (
    <>
      <PageHeader title="Patient" description="Profile, assessment timeline and trends." />
      <Card>
        <CardHeader>
          <CardTitle>Assessments</CardTitle>
          <CardDescription>No assessments yet.</CardDescription>
        </CardHeader>
      </Card>
    </>
  )
}
