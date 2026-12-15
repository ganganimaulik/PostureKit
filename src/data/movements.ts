import type { Point, Side } from '@/core'
import { db } from './db'
import { newId, nowIso } from './ids'

export interface MovementFrame {
  ms: number
  endByte: number
  pose: { points: Point[]; knee: number; hip: number } | null
}

export interface Movement {
  id: string
  patientId: string
  createdAt: string
  side: Side
  width: number
  height: number
  model: string
  frames: MovementFrame[]
  // Concatenated JPEGs. Each frame ends at its exclusive byte offset.
  media: Blob
}

export const movementsRepo = {
  list(patientId: string) {
    return db.movements.where('patientId').equals(patientId).reverse().sortBy('createdAt')
  },
  async save(input: Omit<Movement, 'id' | 'createdAt'>) {
    const row = { ...input, id: newId(), createdAt: nowIso() }
    await db.transaction('rw', [db.patients, db.movements], async () => {
      if (!(await db.patients.get(input.patientId))) throw new Error('Patient no longer exists.')
      await db.movements.add(row)
    })
    return row.id
  },
  remove(id: string) {
    return db.movements.delete(id)
  },
}
