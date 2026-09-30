import { Plus } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Drafts to finish and recent assessments."
        actions={
          <Button disabled>
            <Plus aria-hidden />
            New assessment
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Drafts to finish</CardTitle>
            <CardDescription>No drafts.</CardDescription>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent assessments</CardTitle>
            <CardDescription>No assessments yet.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    </>
  )
}
