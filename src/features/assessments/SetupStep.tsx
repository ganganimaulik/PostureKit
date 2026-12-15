import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { assessmentsRepo, userMessage } from '@/data'
import { useAssessmentContext } from './context'
import { SetupForm } from './SetupForm'

/** /assessments/:id/setup: edit step 1, or delete the draft. */
export function SetupStep() {
  const { assessment, views } = useAssessmentContext()
  const navigate = useNavigate()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const remove = async () => {
    try {
      await assessmentsRepo.remove(assessment.id)
      toast.success('Draft deleted.')
      navigate(`/patients/${assessment.patientId}`, { replace: true })
    } catch (error) {
      toast.error(userMessage(error))
    }
  }

  return (
    <>
      <SetupForm
        defaultValues={{
          patientId: assessment.patientId,
          protocol: assessment.protocol,
          focus: assessment.focus,
          assessedAt: assessment.assessedAt,
          clinicianName: assessment.clinicianName ?? '',
          complaint: assessment.complaint ?? '',
        }}
        protocolLocked={views.length > 0}
        readOnly={assessment.status === 'finalized'}
        submitLabel="Save and continue"
        onSubmit={async (values) => {
          await assessmentsRepo.update(assessment.id, values)
          toast.success('Setup saved.')
          navigate(`/assessments/${assessment.id}/capture`)
        }}
      />
      {assessment.status === 'draft' && (
        <div className="mt-10 max-w-2xl border-t pt-6">
          <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2 aria-hidden />
            Delete draft
          </Button>
        </div>
      )}
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this draft?</AlertDialogTitle>
            <AlertDialogDescription>
              Its photos and landmarks are deleted too. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button variant="destructive" onClick={() => void remove()}>
              Delete draft
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
