/** Small things every script needs. */
import type { Dir } from '../room/art'

export interface Stand { x: number; y: number; dir: Dir }
export const rand = (a: number, b: number): number => a + Math.random() * (b - a)
export const pick = <T>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)]
