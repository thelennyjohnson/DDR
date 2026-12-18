import { describe, it, expect } from 'vitest'
import { popularity } from '../popularity'

describe('popularity', () => {
  it('weights actions', () => expect(popularity({ plays: 1, challenges: 1, reshares: 1, likes: 1 }, 0)).toBe(11))
  it('decays with age', () => expect(popularity({ plays: 100 }, 30)).toBe(50))
})
