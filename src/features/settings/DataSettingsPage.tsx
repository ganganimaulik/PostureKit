import { FileText, FileUp, HardDriveDownload, ShieldCheck, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { ConfirmByTypingDialog } from '@/components/ConfirmByTypingDialog'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import {
  deleteAllData,
  getStorageStatus,
  reportsRepo,
  requestPersistentStorage,
  userMessage,
  useReportsSummary,
  useSettings,
  type StorageStatus,
} from '@/data'
import { importBackup, readBackup, type BackupContents, type ImportMode } from '@/data/backup'
import { backUpNow } from '@/lib/backup'
import { formatBytes, formatDateTime } from '@/lib/format'
import { ImportBackupDialog } from './ImportBackupDialog'

function useStorageStatus() {
  const [status, setStatus] = useState<StorageStatus>()
  const refresh = useCallback(() => {
    void getStorageStatus().then(setStatus)
  }, [])
  useEffect(refresh, [refresh])
  return [status, refresh] as const
}

function StorageCard({ status, onChange }: { status?: StorageStatus; onChange: () => void }) {
  const [asking, setAsking] = useState(false)
  const ask = async () => {
    setAsking(true)
    const granted = await requestPersistentStorage()
    setAsking(false)
    toast[granted ? 'success' : 'info'](
      granted
        ? 'This browser will keep PostureKit data.'
        : "The browser didn't allow persistent storage. Keep exporting backups.",
    )
    onChange()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h3>Storage</h3>
        </CardTitle>
        <CardDescription>Your data is stored in this browser only, on this device.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        {status === undefined ? (
          <Spinner />
        ) : (
          <>
            <p>
              {status.usage !== undefined
                ? `Using ${formatBytes(status.usage)}${
                    status.quota ? ` of ${formatBytes(status.quota)} available` : ''
                  }.`
                : 'This browser does not report storage usage.'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <span>Persistent storage:</span>
              {status.persisted === true && (
                <Badge>
                  <ShieldCheck aria-hidden />
                  On
                </Badge>
              )}
              {status.persisted === false && <Badge variant="secondary">Off</Badge>}
              {status.persisted === null && <Badge variant="outline">Unknown</Badge>}
              {status.persisted === false && (
                <Button size="sm" variant="outline" onClick={ask} disabled={asking}>
                  {asking && <Spinner />}
                  Ask the browser to keep data
                </Button>
              )}
            </div>
            <p className="text-muted-foreground">
              Without persistent storage the browser may clear data when the device runs low on
              space. On iPad and iPhone, add PostureKit to the Home Screen so Safari keeps it.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  )
}

/** Stored PDFs take space but can be made again from finalized assessments. */
function ReportsCard({ onChange }: { onChange: () => void }) {
  const summary = useReportsSummary()
  const [confirm, setConfirm] = useState(false)
  const removeAll = async () => {
    try {
      await reportsRepo.removeAll()
      setConfirm(false)
      toast.success('Reports deleted.')
      onChange()
    } catch (error) {
      toast.error(userMessage(error))
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h3>Reports</h3>
        </CardTitle>
        <CardDescription>
          {summary === undefined
            ? 'Counting stored PDFs…'
            : summary.count === 0
              ? 'No PDFs stored.'
              : `${summary.count} stored ${summary.count === 1 ? 'PDF' : 'PDFs'}, ${formatBytes(summary.bytes)}.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="text-sm text-muted-foreground">
          A report can be made again at any time from its finalized assessment, so deleting them
          only frees space.
        </p>
        <div>
          <Button variant="destructive" disabled={!summary?.count} onClick={() => setConfirm(true)}>
            <FileText aria-hidden />
            Delete all reports
          </Button>
        </div>
      </CardContent>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete all reports?</AlertDialogTitle>
            <AlertDialogDescription>
              Every stored PDF is deleted. Assessments, photos and results stay, and each report can
              be created again from its assessment.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button variant="destructive" onClick={() => void removeAll()}>
              Delete reports
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}

/** Settings → Data (docs/SPEC.md §4, §5.7). */
export function DataSettingsPage() {
  const navigate = useNavigate()
  const settings = useSettings()
  const [status, refreshStatus] = useStorageStatus()
  const fileInput = useRef<HTMLInputElement>(null)
  const [exporting, setExporting] = useState(false)
  const [reading, setReading] = useState(false)
  const [contents, setContents] = useState<BackupContents | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const exportBackup = async () => {
    setExporting(true)
    try {
      const { filename } = await backUpNow()
      toast.success(`Backup downloaded: ${filename}`)
      refreshStatus()
    } catch (error) {
      toast.error(userMessage(error))
    } finally {
      setExporting(false)
    }
  }

  const chooseBackup = async (file: File | undefined) => {
    if (fileInput.current) fileInput.current.value = ''
    if (!file) return
    setReading(true)
    try {
      setContents(await readBackup(file))
    } catch (error) {
      toast.error(userMessage(error))
    } finally {
      setReading(false)
    }
  }

  const runImport = async (mode: ImportMode) => {
    if (!contents) return
    try {
      const summary = await importBackup(contents, mode)
      setContents(null)
      refreshStatus()
      if (mode === 'replace') {
        toast.success(`Backup restored: ${summary.added.patients} patients.`)
      } else {
        const renamed = summary.renamedCodes.map((r) => `${r.from} → ${r.to}`).join(', ')
        toast.success(
          `Merged: ${summary.added.patients} patients added, ${summary.skipped.patients} already here.`,
          renamed ? { description: `Codes already in use were changed: ${renamed}.` } : undefined,
        )
      }
    } catch (error) {
      toast.error(userMessage(error))
    }
  }

  const removeEverything = async () => {
    try {
      await deleteAllData()
      toast.success('All data deleted.')
      navigate('/setup', { replace: true })
    } catch (error) {
      toast.error(userMessage(error))
    }
  }

  return (
    <div className="grid max-w-3xl gap-4">
      <h2 className="sr-only">Data</h2>
      <StorageCard status={status} onChange={refreshStatus} />
      <ReportsCard onChange={refreshStatus} />

      <Card>
        <CardHeader>
          <CardTitle>
            <h3>Backup</h3>
          </CardTitle>
          <CardDescription>
            Last backup: {settings?.lastBackupAt ? formatDateTime(settings.lastBackupAt) : 'never'}.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          <p className="text-sm text-muted-foreground">
            A backup is a single .zip file with every patient, assessment, recording, photo and
            report. Keep it somewhere safe, such as a USB drive or cloud storage.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={exportBackup} disabled={exporting}>
              {exporting ? <Spinner /> : <HardDriveDownload aria-hidden />}
              Export backup
            </Button>
            {/* Opened by the Import button, so hidden from assistive tech and the tab order. */}
            <input
              ref={fileInput}
              type="file"
              accept=".zip,application/zip"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(event) => void chooseBackup(event.target.files?.[0])}
            />
            <Button variant="outline" onClick={() => fileInput.current?.click()} disabled={reading}>
              {reading ? <Spinner /> : <FileUp aria-hidden />}
              Import backup
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="ring-destructive/30">
        <CardHeader>
          <CardTitle>
            <h3>Delete all data</h3>
          </CardTitle>
          <CardDescription>
            Removes every patient, assessment, photo, report and setting from this browser. Export a
            backup first if you might need them.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2 aria-hidden />
            Delete all data
          </Button>
        </CardContent>
      </Card>

      <ImportBackupDialog
        contents={contents}
        onClose={() => setContents(null)}
        onImport={runImport}
      />
      <ConfirmByTypingDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete all data?"
        description="Every patient, assessment, photo, report and setting in this browser will be deleted. This can't be undone."
        confirmText="DELETE"
        confirmLabel="Delete all data"
        onConfirm={removeEverything}
      />
    </div>
  )
}
