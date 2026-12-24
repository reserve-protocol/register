import type { IndexDTF } from '@/types'
import { padHex, zeroAddress } from 'viem'
import { describe, expect, it } from 'vitest'
import { isOwnerControlled } from '../atoms'

const OWNER = padHex('0x1', { size: 20 })
const governance = { id: OWNER } as unknown as IndexDTF['ownerGovernance']

describe('isOwnerControlled', () => {
  it('is true when an address without a governor owns the DTF', () => {
    expect(isOwnerControlled({ ownerAddress: OWNER })).toBe(true)
  })

  it('is false when a governor owns the DTF', () => {
    expect(
      isOwnerControlled({ ownerAddress: OWNER, ownerGovernance: governance })
    ).toBe(false)
  })

  it('is false when a governor controls only the basket', () => {
    expect(
      isOwnerControlled({ ownerAddress: OWNER, tradingGovernance: governance })
    ).toBe(false)
  })

  it('is false when the DTF has no owner', () => {
    expect(isOwnerControlled({ ownerAddress: zeroAddress })).toBe(false)
  })
})
