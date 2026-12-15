import { z } from 'zod'
import { focusKeys } from '@/core'

export const focusSchema = z.object({
  name: z.string().trim().min(1).max(60),
  keys: z
    .array(z.string().refine((key) => focusKeys.includes(key)))
    .min(1)
    .max(focusKeys.length)
    .refine((keys) => new Set(keys).size === keys.length),
})
