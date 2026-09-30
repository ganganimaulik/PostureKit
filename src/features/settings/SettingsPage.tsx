import { PageHeader } from '@/components/PageHeader'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

const SECTIONS = [
  { title: 'Clinic', description: 'Name, logo and contact details for report headers.' },
  {
    title: 'Reference ranges',
    description: 'Normal and borderline ranges for each measurement, by sex.',
  },
  { title: 'Data', description: 'Storage usage, backup export and import, and deleting all data.' },
]

export function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid gap-4 lg:grid-cols-3">
        {SECTIONS.map((section) => (
          <Card key={section.title}>
            <CardHeader>
              <CardTitle>
                <h2>{section.title}</h2>
              </CardTitle>
              <CardDescription>{section.description}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </div>
    </>
  )
}
