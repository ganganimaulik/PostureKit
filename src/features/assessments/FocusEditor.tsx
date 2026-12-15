import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { choices, focusKeys, focusedProtocols, PROTOCOLS, type Focus } from '@/core'
import { settingsRepo, userMessage } from '@/data'

import { focusSummary } from './focus-summary'

interface Props {
  initial?: Focus
  templates: Focus[]
  onApply: (focus: Focus) => void
  onDelete: () => void
  onClose: () => void
}

export function FocusEditor({ initial, templates, onApply, onDelete, onClose }: Props) {
  const original = templates.find(
    (t) => t.name === initial?.name && t.keys.join() === initial.keys.join(),
  )
  const [name, setName] = useState(original?.name ?? '')
  const [keys, setKeys] = useState(initial?.keys ?? [])
  const [save, setSave] = useState(!!original)
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const trimmed = name.trim()
  const taken = [
    ...Object.values(PROTOCOLS).map((p) => p.label),
    ...focusedProtocols.map((p) => p.name),
    ...templates.filter((t) => t !== original).map((t) => t.name),
  ]
  const duplicate = taken.some((t) => t.toLowerCase() === trimmed.toLowerCase())
  const invalid = !keys.length || duplicate || (save && !trimmed)
  function toggle(ids: string[], checked: boolean) {
    setKeys((current) =>
      focusKeys.filter((key) => (ids.includes(key) ? checked : current.includes(key))),
    )
  }
  async function apply() {
    const focus = { name: trimmed || 'Custom', keys }
    setBusy(true)
    try {
      if (save || deleting) {
        const next = templates.filter((t) => t !== original)
        if (!deleting) next.push(focus)
        await settingsRepo.saveTemplates(next)
        toast.success(deleting ? 'Template deleted.' : 'Clinic template saved.')
      }
      if (deleting) onDelete()
      else onApply(focus)
      onClose()
    } catch (error) {
      toast.error(userMessage(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent className="max-h-[92dvh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {deleting
              ? 'Delete clinic template?'
              : original
                ? 'Edit clinic template'
                : 'Customize protocol'}
          </DialogTitle>
          <DialogDescription>
            {deleting
              ? `Remove “${original?.name}” from the list? Existing assessments keep their selections.`
              : 'Select a view for all its measurements, or expand it to choose individual ones.'}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto px-1">
          {!deleting &&
            choices.map(({ view, items }) => {
              const ids = items.map((item) => item.key)
              const count = ids.filter((id) => keys.includes(id)).length
              return (
                <div key={view.id} className="flex items-start gap-3 border-b">
                  <input
                    type="checkbox"
                    aria-label={view.label}
                    className="mt-3.5 size-4 shrink-0 accent-primary"
                    checked={count === ids.length}
                    ref={(el) => {
                      if (el) el.indeterminate = count > 0 && count < ids.length
                    }}
                    onChange={(e) => toggle(ids, e.target.checked)}
                  />
                  <details className="min-w-0 flex-1">
                    <summary className="cursor-pointer py-3 font-medium">
                      <span className="float-right text-xs text-muted-foreground">
                        {count}/{ids.length}
                      </span>
                      {view.label}
                    </summary>
                    {items.map((item) => (
                      <label className="flex cursor-pointer items-center gap-2 py-2" key={item.key}>
                        <input
                          className="size-4 shrink-0 accent-primary"
                          type="checkbox"
                          checked={keys.includes(item.key)}
                          onChange={(e) => toggle([item.key], e.target.checked)}
                        />
                        {item.label}
                        {item.calibration ? ' · needs scale' : ''}
                      </label>
                    ))}
                  </details>
                </div>
              )
            })}
        </div>
        <div className="grid gap-3">
          {!deleting && (
            <>
              <div className="flex items-center justify-between">
                <strong aria-live="polite">{focusSummary(keys)}</strong>
                <Button type="button" size="sm" variant="ghost" onClick={() => setKeys([])}>
                  Clear all
                </Button>
              </div>
              <Input
                aria-label="Protocol name"
                maxLength={60}
                placeholder={save ? 'Template name' : 'Protocol name (optional)'}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              {duplicate && (
                <p role="alert" className="text-destructive">
                  Choose a different protocol name.
                </p>
              )}
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={save}
                  onChange={(e) => setSave(e.target.checked)}
                />
                {original ? 'Update saved template' : 'Save as clinic template'}
              </label>
            </>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {original && !deleting && (
              <Button
                type="button"
                variant="ghost"
                className="mr-auto text-destructive"
                onClick={() => setDeleting(true)}
              >
                Delete
              </Button>
            )}
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              variant={deleting ? 'destructive' : 'default'}
              disabled={busy || (!deleting && invalid)}
              onClick={() => void apply()}
            >
              {deleting ? 'Delete template' : save ? 'Save and use' : 'Use protocol'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
