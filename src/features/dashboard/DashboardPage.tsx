import { Plus } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Drafts to finish and recent assessments."
        actions={
          <Link to="/assessments/new" className={buttonVariants()}>
            <Plus aria-hidden />
            New assessment
          </Link>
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
