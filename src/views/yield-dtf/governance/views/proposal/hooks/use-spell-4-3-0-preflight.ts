import AssetPluginRegistry from '@/abis/AssetPluginRegistry'
import Spell4_3_0 from '@/abis/Spell4_3_0'
import { useReadContracts } from '@/hooks/use-read-contracts'
import AssetRegistry from 'abis/AssetRegistry'
import BackingManager from 'abis/BackingManager'
import BasketHandler from 'abis/BasketHandler'
import Main from 'abis/Main'
import RevenueTrader from 'abis/RevenueTrader'
import { useAtomValue, useSetAtom } from 'jotai'
import { useEffect, useMemo } from 'react'
import { chainIdAtom, rTokenContractsAtom } from 'state/atoms'
import { spell4_3_0PreflightAtom, spell4_3_0UpgradeAtom } from '../atoms'
import {
  getSpell4_3_0Preflight,
  spell4_3_0AddressAtom,
  VERSION_4_3_0_HASH,
} from '../utils/spell-4-3-0'

const useSpell4_3_0Preflight = () => {
  const chainId = useAtomValue(chainIdAtom)
  const contracts = useAtomValue(rTokenContractsAtom)
  const spell = useAtomValue(spell4_3_0AddressAtom)
  const isCasting = useAtomValue(spell4_3_0UpgradeAtom) === 'spell'
  const setPreflight = useSetAtom(spell4_3_0PreflightAtom)

  const { data: state, isError: isStateError } = useReadContracts({
    contracts: [
      { address: spell, abi: Spell4_3_0, functionName: 'registries', chainId },
      {
        address: contracts?.main.address,
        abi: Main,
        functionName: 'rsr',
        chainId,
      },
      {
        address: contracts?.assetRegistry.address,
        abi: AssetRegistry,
        functionName: 'getRegistry',
        chainId,
      },
      {
        address: contracts?.basketHandler.address,
        abi: BasketHandler,
        functionName: 'getPrimeBasket',
        chainId,
      },
      {
        address: contracts?.basketHandler.address,
        abi: BasketHandler,
        functionName: 'status',
        chainId,
      },
      {
        address: contracts?.basketHandler.address,
        abi: BasketHandler,
        functionName: 'fullyCollateralized',
        chainId,
      },
      {
        address: contracts?.backingManager.address,
        abi: BackingManager,
        functionName: 'tradesOpen',
        chainId,
      },
      {
        address: contracts?.rTokenTrader.address,
        abi: RevenueTrader,
        functionName: 'tradesOpen',
        chainId,
      },
      {
        address: contracts?.rsrTrader.address,
        abi: RevenueTrader,
        functionName: 'tradesOpen',
        chainId,
      },
    ],
    allowFailure: false,
    query: { enabled: isCasting },
  })

  const assetPluginRegistry = state?.[0][1]
  const registry = useMemo(
    () =>
      (state?.[2].erc20s ?? []).map((erc20, index) => ({
        erc20,
        asset: state![2].assets[index],
      })),
    [state]
  )

  const { data: validity, isError: isValidityError } = useReadContracts({
    contracts: registry.flatMap(({ asset }) => [
      {
        address: assetPluginRegistry,
        abi: AssetPluginRegistry,
        functionName: 'isDeprecated',
        args: [asset],
        chainId,
      },
      {
        address: assetPluginRegistry,
        abi: AssetPluginRegistry,
        functionName: 'isValidAsset',
        args: [VERSION_4_3_0_HASH, asset],
        chainId,
      },
    ]),
    allowFailure: false,
    query: { enabled: isCasting && !!assetPluginRegistry },
  })

  // WHY: quantity() reverts when a plugin's refPerTok() reverts; that must not hide the other checks.
  const { data: quantities } = useReadContracts({
    contracts: registry.map(({ erc20 }) => ({
      address: contracts?.basketHandler.address,
      abi: BasketHandler,
      functionName: 'quantity',
      args: [erc20],
      chainId,
    })),
    allowFailure: true,
    query: { enabled: isCasting && registry.length > 0 },
  })

  useEffect(() => {
    if (isCasting && (isStateError || isValidityError)) {
      setPreflight('error')
      return
    }

    if (!isCasting || !state || !validity || !quantities || !contracts) {
      setPreflight(undefined)
      return
    }

    const [
      ,
      rsr,
      ,
      [primeErc20s],
      basketStatus,
      fullyCollateralized,
      backingTrades,
      rTokenTrades,
      rsrTrades,
    ] = state
    const prime = new Set(primeErc20s.map((erc20) => erc20.toLowerCase()))

    setPreflight(
      getSpell4_3_0Preflight({
        rToken: contracts.token.address,
        rsr,
        registry,
        deprecated: registry.map((_, i) => validity[i * 2] as boolean),
        valid: registry.map((_, i) => validity[i * 2 + 1] as boolean),
        inBasket: registry.map(
          ({ erc20 }, i) =>
            prime.has(erc20.toLowerCase()) ||
            quantities[i].status === 'failure' ||
            (quantities[i].result as bigint) > 0n
        ),
        tradesOpen:
          Number(backingTrades) + Number(rTokenTrades) + Number(rsrTrades),
        basketStatus,
        fullyCollateralized,
      })
    )
  }, [
    isCasting,
    state,
    validity,
    quantities,
    contracts,
    registry,
    isStateError,
    isValidityError,
    setPreflight,
  ])
}

export default useSpell4_3_0Preflight
