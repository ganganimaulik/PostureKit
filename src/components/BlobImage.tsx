import { useEffect, useRef, type ComponentProps } from 'react'

/**
 * An <img> showing a Blob through an object URL that is revoked when the Blob changes or the
 * image unmounts. The URL is set imperatively, so it survives StrictMode's double effects.
 */
export function BlobImage({
  blob,
  alt,
  ...props
}: { blob: Blob } & Omit<ComponentProps<'img'>, 'src'>) {
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(blob)
    if (image.current) image.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return <img ref={image} alt={alt} {...props} />
}
