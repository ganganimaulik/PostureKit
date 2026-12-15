import { choices } from '@/core'

export function focusSummary(keys: string[]) {
  const n = choices.filter((group) => group.items.some((item) => keys.includes(item.key))).length
  return `${n} ${n === 1 ? 'photo' : 'photos'} · ${keys.length} ${keys.length === 1 ? 'measurement' : 'measurements'}`
}
