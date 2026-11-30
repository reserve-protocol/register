import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { SolarisEthereumProvider } from 'solariskit'
// The kit does not export the hook it connects with, and the patch lives in it.
import * as kitConnectors from '../../../../node_modules/solariskit/dist/wallets/useWalletConnectors.js'
import type { WalletConnector } from '../../../../node_modules/solariskit/dist/wallets/useWalletConnectors.js'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { WagmiProvider, createConfig, createConnector, http } from 'wagmi'
import { base, mainnet } from 'wagmi/chains'

const { useWalletConnectors } = kitConnectors as unknown as {
  useWalletConnectors: () => WalletConnector[]
}

const WALLET = '0x1111111111111111111111111111111111111111'

const stubConnector = (type: string) => {
  const connect = vi.fn()
  const switchChain = vi.fn()
  const connector = createConnector(() => ({
    id: type,
    name: type,
    type,
    isSolarisConnector: true,
    async connect(params?: { chainId?: number }) {
      connect(params)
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
      switchChain(chainId)
      return chainId === base.id ? base : mainnet
    },
    onAccountsChanged() {},
    onChainChanged() {},
    onDisconnect() {},
  }))
  return { connector, connect, switchChain }
}

const connectWith = async (type: string) => {
  const stub = stubConnector(type)
  const config = createConfig({
    chains: [mainnet, base],
    connectors: [stub.connector],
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
  await act(() => result.current[0].connect())
  return stub
}

describe('connect-time chain of the wallet kit', () => {
  it('connects WalletConnect on the chain the wallet is on', async () => {
    const { connect, switchChain } = await connectWith('walletConnect')

    expect(connect).toHaveBeenCalledWith(
      expect.objectContaining({ chainId: undefined })
    )
    expect(switchChain).not.toHaveBeenCalled()
  })

  it('still moves an injected wallet to the app chain', async () => {
    const { connect, switchChain } = await connectWith('injected')

    expect(connect).toHaveBeenCalledWith(
      expect.objectContaining({ chainId: mainnet.id })
    )
    expect(switchChain).toHaveBeenCalledWith(mainnet.id)
  })
})
