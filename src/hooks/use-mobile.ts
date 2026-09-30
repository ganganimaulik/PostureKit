import { useMediaQuery } from './use-media-query'

/** Phone layout: below 768 px (Tailwind's `md`). Used by the shadcn sidebar. */
const MOBILE_QUERY = '(max-width: 767px)'

// Replaces shadcn's effect-based version, which set state inside an effect.
export function useIsMobile() {
  return useMediaQuery(MOBILE_QUERY)
}
