import type { CreateConnectorFn } from 'wagmi'

// WHY: the kit connects on the app's chain, and a WalletConnect wallet that rejects or ignores that switch (a chain-bound Safe) never reaches wagmi's store.
export const connectOnWalletChain =
  (createConnector: CreateConnectorFn): CreateConnectorFn =>
  (config) => {
    const connector = createConnector(config)
    if (connector.type !== 'walletConnect') return connector
    return {
      ...connector,
      connect(parameters) {
        return connector.connect.call(this, {
          ...parameters,
          chainId: undefined,
        })
      },
    } as typeof connector
  }
