import { describe, it, expect } from 'vitest'
import { nextCombo } from '../combo'

describe('nextCombo', () => {
  it('extends on a good beat', () => expect(nextCombo(2, 70)).toBe(3))
  it('resets on a weak or invalid beat', () => { expect(nextCombo(5, 69)).toBe(0); expect(nextCombo(5, NaN)).toBe(0) })
})
