import { describe, expect, it } from 'vitest'
import { createStore } from 'jotai'
import { toFunctionSelector } from 'viem'
import { spell4_3_0TradingDelayAtom, spell4_3_0UpgradeAtom } from '../atoms'
import {
  buildSpell4_3_0Calls,
  encodeSpell4_3_0,
  getSpell4_3_0MinTradingDelay,
  getSpell4_3_0TradingDelayError,
  spell4_3_0TradingDelayErrorAtom,
  supportsSpell4_3_0,
} from '../utils/spell-4-3-0'

const EUSD = '0xA0d69E286B938e21CBf7E51D71F6A4c8918f482F'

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
      spell,
      rToken: EUSD,
      tradingDelay: '86400',
    })

    expect(calls).toEqual([
      {
        address: main,
        calldata: `${toFunctionSelector('grantRole(bytes32,address)')}${owner}${spellWord}`,
      },
      { address: spell, calldata: encodeSpell4_3_0(EUSD, '86400') },
    ])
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
