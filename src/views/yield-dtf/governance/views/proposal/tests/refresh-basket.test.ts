import { describe, expect, it } from 'vitest'
import { getAddress } from 'viem'
import BasketHandler from '@/abis/BasketHandler'
import { parseCallDatas } from '@/views/yield-dtf/governance/components/ProposalDetailPreview'
import {
  encodeRefreshBasket,
  supportsSkipTradingDelay,
} from '../utils/refresh-basket'

const REFRESH = '0x8a55015b'
const REFRESH_SKIP_DELAY = `0x1a8e6e6c${'1'.padStart(64, '0')}`
const BASKET_HANDLER = getAddress('0x00000000000000000000000000000000000000b4')

describe('Yield DTF governance refreshBasket calldata', () => {
  it('only skips the trading delay from 4.3.0', () => {
    expect(supportsSkipTradingDelay()).toBe(false)
    expect(supportsSkipTradingDelay('4.2.0')).toBe(false)
    expect(supportsSkipTradingDelay('4.3.0')).toBe(true)
    expect(supportsSkipTradingDelay('4.10.0')).toBe(true)
  })

  it('encodes refreshBasket() before 4.3.0, which has no overload', () => {
    expect(encodeRefreshBasket()).toBe(REFRESH)
    expect(encodeRefreshBasket('3.4.0')).toBe(REFRESH)
    expect(encodeRefreshBasket('4.2.0')).toBe(REFRESH)
  })

  it('encodes refreshBasket(true) from 4.3.0', () => {
    expect(encodeRefreshBasket('4.3.0')).toBe(REFRESH_SKIP_DELAY)
    expect(encodeRefreshBasket('5.0.0')).toBe(REFRESH_SKIP_DELAY)
  })

  it('previews both overloads with their own parameters', () => {
    const interfaceMap = {
      [BASKET_HANDLER]: { interface: BasketHandler, label: 'BasketHandler' },
    }
    const [groups, unparsed] = parseCallDatas(
      [BASKET_HANDLER, BASKET_HANDLER],
      [REFRESH, REFRESH_SKIP_DELAY],
      interfaceMap
    )

    expect(unparsed).toEqual([])
    expect(groups).toHaveLength(1)
    expect(
      groups[0].calls.map(({ signature, parameters, data }) => ({
        signature,
        parameters,
        data,
      }))
    ).toEqual([
      { signature: 'refreshBasket', parameters: [], data: [] },
      {
        signature: 'refreshBasket',
        parameters: ['skipTradingDelay: bool'],
        data: [true],
      },
    ])
  })
})
