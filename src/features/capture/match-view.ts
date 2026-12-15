import { PROTOCOLS, type Protocol, type ViewId } from '@/core'

/** Words in a file name that suggest a view, tried after the exact view ids. */
const SYNONYMS: readonly [RegExp, Partial<Record<Protocol, ViewId>>][] = [
  [/(heel|feet|foot)/, { standing: 'posterior_feet' }],
  [/(front|anterior)/, { standing: 'anterior', squat: 'squat_front' }],
  [/(back|rear|posterior)/, { standing: 'posterior' }],
  [/right/, { standing: 'lateral_right', sitting: 'sit_right', squat: 'squat_right' }],
  [/left/, { standing: 'lateral_left', sitting: 'sit_left', squat: 'squat_left' }],
]

/**
 * Guesses a view from a file name ("anterior.jpg", "Back photo.png", "sit_left-2.jpg"), for the
 * multi-file upload. Returns undefined when nothing matches.
 */
export function viewFromFileName(name: string, protocol: Protocol): ViewId | undefined {
  const base = name
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/, '')
    .replace(/[\s-]+/g, '_')
  if (protocol === 'combined') {
    const posture = base.includes('squat')
      ? 'squat'
      : /(?:^|[^a-z])(?:sit|seated)/.test(base)
        ? 'sitting'
        : 'standing'
    return viewFromFileName(name, posture)
  }
  // Longest ids first, so "posterior_feet" wins over "posterior".
  const ids = [...PROTOCOLS[protocol].views].sort((a, b) => b.length - a.length)
  const exact = ids.find((id) => base.includes(id))
  if (exact) return exact
  for (const [pattern, views] of SYNONYMS) {
    const view = views[protocol]
    if (view && pattern.test(base)) return view
  }
  return undefined
}

/**
 * A view for each file: the file-name guess when it's free, otherwise the next view without a
 * photo. Files beyond the available views get no view.
 */
export function assignViews(
  names: readonly string[],
  protocol: Protocol,
  taken: ReadonlySet<ViewId> = new Set(),
  allowed: readonly ViewId[] = PROTOCOLS[protocol].views,
): (ViewId | undefined)[] {
  const used = new Set(taken)
  const guesses = names.map((name) => viewFromFileName(name, protocol))
  const result: (ViewId | undefined)[] = guesses.map((guess) => {
    if (guess && allowed.includes(guess) && !used.has(guess)) {
      used.add(guess)
      return guess
    }
    return undefined
  })
  return result.map((view) => {
    if (view) return view
    const next = allowed.find((id) => !used.has(id))
    if (next) used.add(next)
    return next
  })
}
