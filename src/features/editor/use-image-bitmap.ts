import { useEffect, useState } from 'react'

/** The stored photo decoded once for the canvas: undefined while decoding, null if it can't be. */
export function useImageBitmap(blob: Blob | null | undefined): ImageBitmap | null | undefined {
  const [decoded, setDecoded] = useState<{ blob: Blob; bitmap: ImageBitmap | null } | null>(null)

  useEffect(() => {
    if (!blob) return
    let cancelled = false
    let created: ImageBitmap | null = null
    createImageBitmap(blob).then(
      (bitmap) => {
        if (cancelled) return bitmap.close()
        created = bitmap
        setDecoded({ blob, bitmap })
      },
      () => {
        if (!cancelled) setDecoded({ blob, bitmap: null })
      },
    )
    return () => {
      cancelled = true
      created?.close()
    }
  }, [blob])

  if (!blob) return blob === null ? null : undefined
  return decoded?.blob === blob ? decoded.bitmap : undefined
}
