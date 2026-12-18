import { isSavedDance, type SavedDance } from './core/dance'

const KEY = 'ddr_my_dances_v1'
export function myDances(): SavedDance[] {
  try { const a = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(a) ? a.filter(isSavedDance) : [] } catch { return [] }
}
/** False when the phone refuses to store it (full or private mode). */
export function storeDances(list: SavedDance[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(list)); return true } catch { return false }
}
