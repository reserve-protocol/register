import type { PublicClient } from 'viem'
import { describe, expect, it } from 'vitest'
import { COWBOT_MIN_TRADE_VALUE, getCowbotParams } from '../cowbot-params'

const FOLIO = '0x1111111111111111111111111111111111111111'
const client = {} as PublicClient

describe('getCowbotParams', () => {
  it('submits real orders down to a $1 trade so small DTFs still fill', () => {
    expect(
      getCowbotParams({
        chainId: 8453,
        client,
        folioAddress: FOLIO,
        validityDuration: 120,
      })
    ).toEqual({
      chainId: 8453,
      client,
      folioAddress: FOLIO,
      validityDuration: 120,
      minTradeValue: 1,
      dryRun: false,
    })
    expect(COWBOT_MIN_TRADE_VALUE).toBe(1)
  })
})
