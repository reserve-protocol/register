import { BaseError, UserRejectedRequestError, zeroAddress } from 'viem'
import { describe, expect, it } from 'vitest'
import { isMigrationClosed, isRetired, isUserRejection } from '../migration-state'

const OWNER = '0xf9D78078CB30f0073A0010193bDB3Df8083bA721'

describe('isRetired', () => {
  it('requires renounced ownership and zero delay', () => {
    expect(isRetired({ owner: zeroAddress, unstakingDelay: 0n })).toBe(true)
    expect(isRetired({ owner: OWNER, unstakingDelay: 0n })).toBe(false)
    expect(isRetired({ owner: zeroAddress, unstakingDelay: 604_800n })).toBe(false)
    expect(isRetired({ owner: undefined, unstakingDelay: 0n })).toBe(false)
  })
})

describe('isUserRejection', () => {
  const rejection = () => new UserRejectedRequestError(new Error('User denied transaction signature.'))

  it('finds the wallet rejection wherever wagmi wraps it', () => {
    expect(isUserRejection(rejection())).toBe(true)
    expect(isUserRejection(new BaseError('Transaction failed', { cause: rejection() }))).toBe(true)
  })

  it('treats a revert, an RPC error or a plain error as a failed send', () => {
    expect(isUserRejection(new BaseError('Execution reverted', { cause: new Error('revert') }))).toBe(false)
    expect(isUserRejection(new Error('HTTP request failed'))).toBe(false)
    expect(isUserRejection(undefined)).toBe(false)
  })
})

describe('isMigrationClosed', () => {
  const HASH = `0x${'a'.repeat(64)}` as const

  it('closes a dismissed record and a lock finished by the old three-step wizard', () => {
    expect(isMigrationClosed({ acknowledged: true })).toBe(true)
    expect(isMigrationClosed({ redeem: { hash: HASH }, completed: true })).toBe(true)
    expect(isMigrationClosed({ redeem: { hash: HASH }, deposit: { hash: HASH } })).toBe(true)
  })

  it('keeps an open redemption, a pending one and a redeem whose old-wizard lock never finished', () => {
    expect(isMigrationClosed({})).toBe(false)
    expect(isMigrationClosed({ redeem: { hash: HASH } })).toBe(false)
    expect(isMigrationClosed({ pending: { step: 'redeem', hash: HASH } })).toBe(false)
    expect(isMigrationClosed({ redeem: { hash: HASH }, approve: { hash: HASH } })).toBe(false)
  })
})
