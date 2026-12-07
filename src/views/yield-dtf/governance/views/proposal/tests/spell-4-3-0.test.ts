import { describe, expect, it } from 'vitest'
import { createStore } from 'jotai'
import { toFunctionSelector } from 'viem'
import { chainIdAtom } from 'state/atoms'
import {
  isNewBackupProposedAtom,
  isNewBasketProposedAtom,
  registerAssetsAtom,
  spell4_3_0PreflightAtom,
  spell4_3_0TradingDelayAtom,
  spell4_3_0UpgradeAtom,
  unregisterAssetsAtom,
} from '../atoms'
import {
  buildSpell4_3_0Calls,
  encodeSpell4_3_0,
  getSpell4_3_0MinTradingDelay,
  getSpell4_3_0Preflight,
  getSpell4_3_0SuggestedTradingDelay,
  getSpell4_3_0TradingDelayError,
  spell4_3_0AddressAtom,
  spell4_3_0BlockAtom,
  Spell4_3_0PreflightInput,
  spell4_3_0TradingDelayErrorAtom,
  spell4_3_0UnregistersAtom,
  supportsSpell4_3_0,
  VERSION_4_3_0_HASH,
} from '../utils/spell-4-3-0'

const EUSD = '0xA0d69E286B938e21CBf7E51D71F6A4c8918f482F'
const MAINNET_SPELL = '0x2Ac8418D6479Ac86CAe88d321b7DceA47b6B41D8'
const ASSET_REGISTRY = '0x9B85aC04A09c8C813c37de9B3d563C2D3F936162'
const RSR = '0x320623b8E4fF03373931769A31Fc52A4E78B5d70'
const RSR_ASSET = '0x1111111111111111111111111111111111111111'
const COLLATERAL = '0x2222222222222222222222222222222222222222'
const COLLATERAL_ASSET = '0x3333333333333333333333333333333333333333'
const OLD_ERC20 = '0x4444444444444444444444444444444444444444'
const OLD_ASSET = '0x5555555555555555555555555555555555555555'

const preflightInput = (
  overrides: Partial<Spell4_3_0PreflightInput> = {}
): Spell4_3_0PreflightInput => ({
  rToken: EUSD,
  rsr: RSR,
  registry: [
    { erc20: RSR, asset: RSR_ASSET },
    { erc20: COLLATERAL, asset: COLLATERAL_ASSET },
    { erc20: OLD_ERC20, asset: OLD_ASSET },
  ],
  deprecated: [false, false, true],
  valid: [true, true, false],
  inBasket: [false, true, false],
  tradesOpen: 0,
  basketStatus: 0,
  fullyCollateralized: true,
  ...overrides,
})

describe('Yield DTF 4.3.0 upgrade spell', () => {
  it('encodes castSpell(rToken, newTradingDelay) as the protocol declares it', () => {
    const selector = toFunctionSelector('castSpell(address,uint48)')
    const rToken = 'a0d69e286b938e21cbf7e51d71f6a4c8918f482f'.padStart(64, '0')
    const oneDay = (86400).toString(16).padStart(64, '0')

    expect(encodeSpell4_3_0(EUSD, '86400')).toBe(
      `${selector}${rToken}${oneDay}`
    )
  })

  it('grants OWNER to the spell on Main right before it casts', () => {
    const main = '0x7697aE4dEf3C3Cd52493Ba3a6F57fc6d8c59108a'
    const spell = '0xbFf761D367291281f3c4DB4Bda2C591d6DDE3601'
    const owner = `4f574e4552${'0'.repeat(54)}`
    const spellWord = spell.slice(2).toLowerCase().padStart(64, '0')

    const calls = buildSpell4_3_0Calls({
      main,
      assetRegistry: ASSET_REGISTRY,
      spell,
      rToken: EUSD,
      tradingDelay: '86400',
      deprecatedAssets: [],
    })

    expect(calls).toEqual([
      {
        address: main,
        calldata: `${toFunctionSelector('grantRole(bytes32,address)')}${owner}${spellWord}`,
      },
      { address: spell, calldata: encodeSpell4_3_0(EUSD, '86400') },
    ])
  })

  it('unregisters the deprecated assets before the grant, like the protocol proposal script', () => {
    const calls = buildSpell4_3_0Calls({
      main: '0x7697aE4dEf3C3Cd52493Ba3a6F57fc6d8c59108a',
      assetRegistry: ASSET_REGISTRY,
      spell: MAINNET_SPELL,
      rToken: EUSD,
      tradingDelay: '86400',
      deprecatedAssets: [OLD_ASSET],
    })

    expect(calls).toHaveLength(3)
    expect(calls[0]).toEqual({
      address: ASSET_REGISTRY,
      calldata: `${toFunctionSelector('unregister(address)')}${OLD_ASSET.slice(2).toLowerCase().padStart(64, '0')}`,
    })
    expect(calls[2].address).toBe(MAINNET_SPELL)
  })

  it('points to the deployed spells on Ethereum and Base', () => {
    const store = createStore()

    store.set(chainIdAtom, 1)
    expect(store.get(spell4_3_0AddressAtom)).toBe(MAINNET_SPELL)
    store.set(chainIdAtom, 8453)
    expect(store.get(spell4_3_0AddressAtom)).toBe(
      '0x442f8fc98e3cc6B3d49a66f9858Ac9B6e70Dad3e'
    )
    store.set(chainIdAtom, 56)
    expect(store.get(spell4_3_0AddressAtom)).toBeUndefined()
  })

  it('hashes 4.3.0 like the spell NEW_VERSION_HASH', () => {
    expect(VERSION_4_3_0_HASH).toBe(
      '0xdef94dbdd8411ae515cefcb56b153df454453010a1f4c881b3daa7ed18db793a'
    )
  })

  it('unregisters a deprecated asset that is outside the basket', () => {
    expect(getSpell4_3_0Preflight(preflightInput())).toEqual({
      deprecatedAssets: [{ erc20: OLD_ERC20, asset: OLD_ASSET }],
      blockers: [],
      warnings: [],
    })
  })

  it('never unregisters the RToken asset: the spell rotates it', () => {
    const input = preflightInput()

    input.registry.push({ erc20: EUSD, asset: OLD_ASSET })
    input.deprecated.push(true)
    input.valid.push(false)
    input.inBasket.push(false)

    expect(getSpell4_3_0Preflight(input).deprecatedAssets).toHaveLength(1)
    expect(getSpell4_3_0Preflight(input).blockers).toEqual([])
  })

  it('blocks what the proposal cannot solve with an unregister', () => {
    expect(
      getSpell4_3_0Preflight(preflightInput({ inBasket: [false, false, true] }))
    ).toMatchObject({
      deprecatedAssets: [],
      blockers: ['deprecated-in-basket'],
    })
    expect(
      getSpell4_3_0Preflight(
        preflightInput({
          deprecated: [true, false, false],
          valid: [false, true, true],
        })
      ).blockers
    ).toEqual(['deprecated-rsr'])
    expect(
      getSpell4_3_0Preflight(
        preflightInput({
          deprecated: [false, false, false],
          valid: [true, false, true],
        })
      )
    ).toMatchObject({ deprecatedAssets: [], blockers: ['unsupported-asset'] })
  })

  it('warns on state that reverts the spell but can change before execution', () => {
    expect(
      getSpell4_3_0Preflight(
        preflightInput({
          registry: [{ erc20: COLLATERAL, asset: COLLATERAL_ASSET }],
          deprecated: [false],
          valid: [true],
          inBasket: [true],
          tradesOpen: 1,
          basketStatus: 1,
          fullyCollateralized: false,
        })
      ).warnings
    ).toEqual([
      'rsr-not-registered',
      'trades-open',
      'not-sound',
      'not-collateralized',
    ])
  })

  it('blocks the spell until the on-chain checks load, then on a blocker or a basket change', () => {
    const store = createStore()

    expect(store.get(spell4_3_0BlockAtom)).toBeNull()

    store.set(spell4_3_0UpgradeAtom, 'spell')
    expect(store.get(spell4_3_0BlockAtom)).toBe('checking')

    store.set(spell4_3_0PreflightAtom, getSpell4_3_0Preflight(preflightInput()))
    expect(store.get(spell4_3_0BlockAtom)).toBeNull()

    store.set(isNewBasketProposedAtom, true)
    expect(store.get(spell4_3_0BlockAtom)).toBe('basket-change')

    store.set(isNewBasketProposedAtom, false)
    store.set(
      spell4_3_0PreflightAtom,
      getSpell4_3_0Preflight(preflightInput({ inBasket: [false, false, true] }))
    )
    expect(store.get(spell4_3_0BlockAtom)).toBe('deprecated-in-basket')
  })

  it('blocks asset or backup changes in the same proposal: the checks only read the chain', () => {
    const store = createStore()

    store.set(spell4_3_0UpgradeAtom, 'spell')
    store.set(spell4_3_0PreflightAtom, getSpell4_3_0Preflight(preflightInput()))
    expect(store.get(spell4_3_0UnregistersAtom)).toHaveLength(1)

    store.set(unregisterAssetsAtom, [RSR_ASSET])
    expect(store.get(spell4_3_0BlockAtom)).toBe('asset-change')

    store.set(unregisterAssetsAtom, [])
    store.set(registerAssetsAtom, [{ asset: OLD_ASSET, erc20: OLD_ERC20 }])
    expect(store.get(spell4_3_0BlockAtom)).toBe('asset-change')

    store.set(registerAssetsAtom, [])
    store.set(isNewBackupProposedAtom, true)
    expect(store.get(spell4_3_0BlockAtom)).toBe('basket-change')
  })

  it('stays blocked, with no unregisters, when the on-chain checks fail', () => {
    const store = createStore()

    store.set(spell4_3_0UpgradeAtom, 'spell')
    store.set(spell4_3_0PreflightAtom, 'error')

    expect(store.get(spell4_3_0BlockAtom)).toBe('check-failed')
    expect(store.get(spell4_3_0UnregistersAtom)).toEqual([])
  })

  it('suggests one full governance cycle plus one week', () => {
    const governance = {
      name: 'Governor Anastasius',
      votingDelay: '172800',
      votingPeriod: '259200',
      executionDelay: '259200',
    }

    expect(getSpell4_3_0SuggestedTradingDelay(governance, 0)).toBe(1296000)
    expect(getSpell4_3_0SuggestedTradingDelay(governance, 1296000)).toBe(
      1296000
    )
  })

  it('suggests nothing when the minimum is above the cycle-based value', () => {
    const governance = {
      name: 'Governor Anastasius',
      votingDelay: '172800',
      votingPeriod: '259200',
      executionDelay: '259200',
    }

    expect(
      getSpell4_3_0SuggestedTradingDelay(governance, 2592000)
    ).toBeUndefined()
  })

  it('suggests nothing when the governance times are in blocks or not loaded', () => {
    expect(
      getSpell4_3_0SuggestedTradingDelay(
        {
          name: 'Governor Alexios',
          votingDelay: '14400',
          votingPeriod: '21600',
          executionDelay: '259200',
        },
        0
      )
    ).toBeUndefined()
    expect(
      getSpell4_3_0SuggestedTradingDelay({ name: 'Governor Anastasius' }, 0)
    ).toBeUndefined()
  })

  it('refuses to encode a delay that did not pass validation', () => {
    expect(() => encodeSpell4_3_0(EUSD, '')).toThrow()
    expect(() => encodeSpell4_3_0(EUSD, '1.5')).toThrow()
    expect(() => encodeSpell4_3_0(EUSD, '31536001')).toThrow()
  })

  it('keeps the on-chain minimum when the proposed delay is not a number', () => {
    expect(
      getSpell4_3_0MinTradingDelay('7200', [
        { field: 'tradingDelay', current: '7200', proposed: 'Invalid' },
      ])
    ).toBe(7200)
  })

  it('does not block a proposal that does not cast the spell', () => {
    const store = createStore()

    expect(store.get(spell4_3_0TradingDelayErrorAtom)).toBeNull()
  })

  it('blocks the spell while the on-chain trading delay is not loaded', () => {
    const store = createStore()

    store.set(spell4_3_0UpgradeAtom, 'spell')
    store.set(spell4_3_0TradingDelayAtom, '86400')

    expect(store.get(spell4_3_0TradingDelayErrorAtom)).toBe('required')
  })

  it('only offers the spell to an RToken on exactly 4.2.0', () => {
    expect(supportsSpell4_3_0()).toBe(false)
    expect(supportsSpell4_3_0('3.4.0')).toBe(false)
    expect(supportsSpell4_3_0('4.2.0')).toBe(true)
    expect(supportsSpell4_3_0('4.3.0')).toBe(false)
  })

  it('takes the on-chain delay as the minimum when the proposal does not change it', () => {
    expect(getSpell4_3_0MinTradingDelay('7200', [])).toBe(7200)
    expect(
      getSpell4_3_0MinTradingDelay('7200', [
        { field: 'warmupPeriod', current: '900', proposed: '1800' },
      ])
    ).toBe(7200)
    expect(getSpell4_3_0MinTradingDelay(undefined, [])).toBe(0)
  })

  it('takes the proposed delay as the minimum because setTradingDelay runs before the spell', () => {
    const changes = [{ field: 'tradingDelay', current: '7200', proposed: '0' }]

    expect(getSpell4_3_0MinTradingDelay('7200', changes)).toBe(0)
    expect(
      getSpell4_3_0MinTradingDelay('7200', [
        { field: 'tradingDelay', current: '7200', proposed: '14400' },
      ])
    ).toBe(14400)
  })

  it('rejects a delay the spell or the BackingManager would revert on', () => {
    expect(getSpell4_3_0TradingDelayError('', 0)).toBe('required')
    expect(getSpell4_3_0TradingDelayError('  ', 0)).toBe('required')
    expect(getSpell4_3_0TradingDelayError('1.5', 0)).toBe('invalid')
    expect(getSpell4_3_0TradingDelayError('-1', 0)).toBe('invalid')
    expect(getSpell4_3_0TradingDelayError('1e3', 0)).toBe('invalid')
    expect(getSpell4_3_0TradingDelayError('7199', 7200)).toBe('below-minimum')
    expect(getSpell4_3_0TradingDelayError('31536001', 0)).toBe('above-maximum')
  })

  it('accepts the boundaries: the current delay and the one year maximum', () => {
    expect(getSpell4_3_0TradingDelayError('0', 0)).toBeNull()
    expect(getSpell4_3_0TradingDelayError('7200', 7200)).toBeNull()
    expect(getSpell4_3_0TradingDelayError('31536000', 7200)).toBeNull()
  })
})
