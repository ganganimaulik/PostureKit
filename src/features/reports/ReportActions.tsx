import { Download, ExternalLink, RefreshCw, Share2, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { toast } from 'sonner'
import { Button, buttonVariants } from '@/components/ui/button'
import { reportsRepo, userMessage, type Report } from '@/data'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'

/** An object URL for the Blob, set on the element and revoked when it changes or unmounts. */
function useBlobUrl<T extends HTMLAnchorElement | HTMLIFrameElement>(
  blob: Blob,
  attribute: 'href' | 'src',
) {
  const element = useRef<T>(null)
  useEffect(() => {
    const url = URL.createObjectURL(blob)
    if (element.current) element.current.setAttribute(attribute, url)
    return () => URL.revokeObjectURL(url)
  }, [blob, attribute])
  return element
}

/**
 * The stored PDF in the browser's own viewer. Browsers without one (Chrome on Android) would
 * show an empty frame, so they get a pointer to the buttons instead.
 */
export function ReportPreview({ report, title }: { report: Report; title: string }) {
  if (typeof navigator !== 'undefined' && navigator.pdfViewerEnabled === false) {
    return (
      <p className="rounded-lg border bg-muted/40 p-4 text-sm text-muted-foreground">
        This browser can't show PDFs inside the page. Open, download or share the report to see it.
      </p>
    )
  }
  return <ReportFrame report={report} title={title} />
}

function ReportFrame({ report, title }: { report: Report; title: string }) {
  const frame = useBlobUrl<HTMLIFrameElement>(report.pdf, 'src')
  return (
    <iframe
      ref={frame}
      title={title}
      className="h-[min(80svh,60rem)] w-full rounded-lg border bg-muted"
    />
  )
}

interface ReportActionsProps {
  report: Report
  fileName: string
  title: string
  onRegenerate: () => void
  busy: boolean
}

/**
 * Download, open, share, regenerate and delete (docs/SPEC.md §10). Share calls navigator.share straight
 * from the click, as it needs a fresh user tap: the file is ready beforehand.
 */
export function ReportActions({ report, fileName, title, onRegenerate, busy }: ReportActionsProps) {
  const download = useBlobUrl<HTMLAnchorElement>(report.pdf, 'href')
  const open = useBlobUrl<HTMLAnchorElement>(report.pdf, 'href')
  const file = useMemo(
    () => new File([report.pdf], fileName, { type: 'application/pdf' }),
    [report.pdf, fileName],
  )
  const canShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })

  const share = () => {
    navigator.share({ files: [file], title }).catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'AbortError') return
      toast.error('The report could not be shared. Download it instead.')
    })
  }

  const remove = async () => {
    try {
      await reportsRepo.remove(report.id)
      toast.success('Report deleted. You can create it again at any time.')
    } catch (error) {
      toast.error(userMessage(error))
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* The object URL replaces the placeholder href as soon as the link mounts. */}
      <a ref={download} href="#report" download={fileName} className={buttonVariants()}>
        <Download aria-hidden />
        Download PDF
      </a>
      {canShare && (
        <Button variant="outline" onClick={share}>
          <Share2 aria-hidden />
          Share
        </Button>
      )}
      <a
        ref={open}
        href="#report"
        target="_blank"
        rel="noopener"
        className={buttonVariants({ variant: 'outline' })}
      >
        <ExternalLink aria-hidden />
        Open in a new tab
      </a>
      <Button variant="ghost" onClick={onRegenerate} disabled={busy}>
        <RefreshCw aria-hidden className={cn(busy && 'animate-spin')} />
        Regenerate
      </Button>
      <Button variant="ghost" onClick={() => void remove()} disabled={busy}>
        <Trash2 aria-hidden />
        Delete PDF
      </Button>
      <span className="text-xs text-muted-foreground">
        Created {formatDateTime(report.createdAt)}
      </span>
    </div>
  )
}
