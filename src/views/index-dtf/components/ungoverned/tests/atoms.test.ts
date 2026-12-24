import type { IndexDTF } from '@/types'
import { padHex, zeroAddress } from 'viem'
import { describe, expect, it } from 'vitest'
import { getUngovernedKind } from '../atoms'

const OWNER = padHex('0x1', { size: 20 })
const MANAGER = padHex('0x2', { size: 20 })
const governance = { id: OWNER } as unknown as IndexDTF['ownerGovernance']

const dtf = (overrides: Partial<IndexDTF>) =>
  ({
    ownerAddress: OWNER,
    auctionApprovers: [MANAGER],
    ...overrides,
  }) as IndexDTF

describe('getUngovernedKind', () => {
  it('is undefined when a governor owns the DTF', () => {
    expect(getUngovernedKind(dtf({ ownerGovernance: governance }))).toBe(
      undefined
    )
  })

  it('is owner when an address without a governor owns the DTF', () => {
    expect(getUngovernedKind(dtf({}))).toBe('owner')
  })

  it('is owner even if a separate governor controls the basket', () => {
    expect(getUngovernedKind(dtf({ tradingGovernance: governance }))).toBe(
      'owner'
    )
  })

  it('is ownerless when no address holds any role', () => {
    expect(
      getUngovernedKind(
        dtf({ ownerAddress: zeroAddress, auctionApprovers: [] })
      )
    ).toBe('ownerless')
  })

  it('never claims ownerless while a basket role remains', () => {
    const ownerless = { ownerAddress: zeroAddress }

    expect(getUngovernedKind(dtf(ownerless))).toBe(undefined)
    expect(
      getUngovernedKind(
        dtf({
          ...ownerless,
          auctionApprovers: [],
          tradingGovernance: governance,
        })
      )
    ).toBe(undefined)
  })
})
