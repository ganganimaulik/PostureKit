import { ImageUp, Trash2 } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { BlobImage } from '@/components/BlobImage'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldTitle } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { LOGO_TYPES, normalizeLogo, UnsupportedImageError } from '@/lib/image'

interface LogoFieldProps {
  value: Blob | null
  onChange: (logo: Blob | null) => void
}

/** Logo upload with preview. Uploads are resized and stored as PNG. */
export function LogoField({ value, onChange }: LogoFieldProps) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const choose = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setError(undefined)
    try {
      onChange(await normalizeLogo(file))
    } catch (cause) {
      setError(
        cause instanceof UnsupportedImageError ? cause.message : 'This image could not be used.',
      )
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <Field data-invalid={!!error}>
      <FieldTitle id={`${id}-title`}>Logo</FieldTitle>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-16 w-32 items-center justify-center rounded-lg border bg-muted/40">
          {value ? (
            <BlobImage
              blob={value}
              alt="Clinic logo"
              className="max-h-14 max-w-28 object-contain"
            />
          ) : (
            <span className="text-xs text-muted-foreground">No logo</span>
          )}
        </div>
        {/* Opened by the button below, so hidden from assistive tech and the tab order. */}
        <input
          ref={input}
          type="file"
          accept={LOGO_TYPES.join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => void choose(event.target.files?.[0])}
        />
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          aria-describedby={`${id}-title ${id}-hint`}
          onClick={() => input.current?.click()}
        >
          {busy ? <Spinner /> : <ImageUp aria-hidden />}
          {value ? 'Change logo' : 'Upload logo'}
        </Button>
        {value && (
          <Button type="button" variant="ghost" onClick={() => onChange(null)}>
            <Trash2 aria-hidden />
            Remove
          </Button>
        )}
      </div>
      {error ? (
        <FieldError id={`${id}-hint`}>{error}</FieldError>
      ) : (
        <FieldDescription id={`${id}-hint`}>
          PNG, JPEG or WebP. Shown at the top of every report.
        </FieldDescription>
      )}
    </Field>
  )
}
