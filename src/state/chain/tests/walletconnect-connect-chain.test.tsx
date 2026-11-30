import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { SolarisEthereumProvider } from 'solariskit'
// The kit does not export the hook its connect modal uses, and the bug is in what that hook sends.
import * as kitConnectors from '../../../../node_modules/solariskit/dist/wallets/useWalletConnectors.js'
import type { WalletConnector } from '../../../../node_modules/solariskit/dist/wallets/useWalletConnectors.js'
import type { ReactNode } from 'react'
import { UserRejectedRequestError } from 'viem'
import { describe, expect, it, vi } from 'vitest'
import { WagmiProvider, createConfig, createConnector, http } from 'wagmi'
import { base, mainnet } from 'wagmi/chains'
import { connectOnWalletChain } from '../utils/connect-on-wallet-chain'

const { useWalletConnectors } = kitConnectors as unknown as {
  useWalletConnectors: () => WalletConnector[]
}

const WALLET = '0x1111111111111111111111111111111111111111'

// A wallet bound to Base that rejects every switch, like a Safe on Base.
const chainBoundWallet = (type: string) => {
  const connect = vi.fn()
  const switchChain = vi.fn(async (_chainId: number) => {
    throw new UserRejectedRequestError(new Error('Safe cannot switch'))
  })
  const connector = createConnector(() => ({
    id: type,
    name: type,
    type,
    isSolarisConnector: true,
    // Same as the wagmi connectors: a requested chain other than the wallet's is switched to before connect resolves.
    async connect(params?: { chainId?: number }) {
      connect(params)
      if (params?.chainId && params.chainId !== base.id) {
        await switchChain(params.chainId)
      }
      return { accounts: [WALLET], chainId: base.id } as never
    },
    async disconnect() {},
    async getAccounts() {
      return [WALLET]
    },
    async getChainId() {
      return base.id
    },
    async getProvider() {
      return {}
    },
    async isAuthorized() {
      return false
    },
    async switchChain({ chainId }: { chainId: number }) {
      await switchChain(chainId)
      return base
    },
    onAccountsChanged() {},
    onChainChanged() {},
    onDisconnect() {},
  }))
  return { connector, connect, switchChain }
}

const connectFromKit = async (type: string) => {
  const wallet = chainBoundWallet(type)
  const config = createConfig({
    chains: [mainnet, base],
    connectors: [connectOnWalletChain(wallet.connector)],
    transports: { [mainnet.id]: http(), [base.id]: http() },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <WagmiProvider config={config}>
      <QueryClientProvider client={new QueryClient()}>
        <SolarisEthereumProvider>{children}</SolarisEthereumProvider>
      </QueryClientProvider>
    </WagmiProvider>
  )
  const { result } = renderHook(() => useWalletConnectors(), { wrapper })
  await waitFor(() => expect(result.current).toHaveLength(1))
  await act(() => result.current[0].connect().catch(() => {}))
  return { config, connect: wallet.connect, switchChain: wallet.switchChain }
}

describe('connect from the wallet kit while the app is on mainnet', () => {
  it('registers a WalletConnect wallet on its own chain when it rejects the switch', async () => {
    const { config, connect, switchChain } = await connectFromKit('walletConnect')

    expect(connect).toHaveBeenCalledWith(
      expect.objectContaining({ chainId: undefined })
    )
    // Only the kit's follow-up switch, sent after wagmi recorded the connection; its rejection must not undo it.
    expect(switchChain).toHaveBeenCalledTimes(1)
    expect(switchChain).toHaveBeenCalledWith(mainnet.id)
    expect(config.state.status).toBe('connected')
    expect(config.state.chainId).toBe(base.id)
  })

  it('keeps the stock connect chain for injected wallets', async () => {
    const { connect } = await connectFromKit('injected')

    expect(connect).toHaveBeenCalledWith(
      expect.objectContaining({ chainId: mainnet.id })
    )
  })
})
