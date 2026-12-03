import BasketHandler from 'abis/BasketHandler'
import { checkVersion } from '@/utils'
import { encodeFunctionData } from 'viem'

export const supportsSkipTradingDelay = (version?: string) =>
  !!version && checkVersion('4.3.0', version)

// From 4.3.0 a plain refreshBasket() makes rebalancing wait for tradingDelay; governance skips it
export const encodeRefreshBasket = (basketHandlerVersion?: string) =>
  supportsSkipTradingDelay(basketHandlerVersion)
    ? encodeFunctionData({
        abi: BasketHandler,
        functionName: 'refreshBasket',
        args: [true],
      })
    : encodeFunctionData({ abi: BasketHandler, functionName: 'refreshBasket' })
