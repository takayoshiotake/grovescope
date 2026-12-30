import { z } from 'zod'
export const pageSchema = z
  .looseObject({
    name: z.string(),
    x: z.int(),
    y: z.int(),
    w: z.number().positive().max(16000),
    h: z.number().positive().max(16000),
    margin: z.number().nonnegative(),
    scale: z.number().min(1).max(1000),
    locked: z.boolean(),
    hidden: z.boolean(),
  })
  .refine((p) => 2 * p.margin < Math.min(p.w, p.h))
export type Sheet = z.infer<typeof pageSchema>
export function frame(p: Sheet) {
  const k = 100 / p.scale
  return { x: p.x, y: p.y, width: p.w * k, height: p.h * k, m: p.margin * k }
}
export function boundaries(p: Sheet) {
  const { x, y, width, height, m } = frame(p)
  return [
    ...[x, x + m, x + width - m, x + width].map((position) => ({
      axis: 'x' as const,
      position: Math.round(position),
    })),
    ...[y, y + m, y + height - m, y + height].map((position) => ({
      axis: 'y' as const,
      position: Math.round(position),
    })),
  ]
}
