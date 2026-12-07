import { Link } from 'react-router-dom'
import { ArrowLeft, Compass, Home } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl items-center justify-center">
      <Card className="w-full px-6 py-12 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <Compass size={26} />
        </span>
        <p className="mt-4 text-4xl font-semibold tracking-tight text-foreground">404</p>
        <h1 className="mt-2 text-lg font-semibold text-foreground">This page does not exist</h1>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
          The link may be outdated, or the page may have moved. Head back to the workspace to continue.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button asChild><Link to="/dashboard"><Home size={15} /> Go to dashboard</Link></Button>
          <Button variant="outline" onClick={() => window.history.back()}>
            <ArrowLeft size={15} /> Back
          </Button>
        </div>
      </Card>
    </div>
  )
}
