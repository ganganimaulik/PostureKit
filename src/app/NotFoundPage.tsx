import { Link } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { buttonVariants } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" description="This page doesn't exist or has moved." />
      <Link to="/" className={buttonVariants({ variant: 'outline' })}>
        Go to dashboard
      </Link>
    </>
  )
}
