import {
  ParamName,
  autoRegisterBackupAssetsAtom,
  autoRegisterBasketAssetsAtom,
  basketChangesAtom,
  contractUpgradesAtom,
  isAssistedUpgradeAtom,
  isNewBackupProposedAtom,
  proposalDescriptionAtom,
  registerAssetsAtom,
  spell3_4_0UpgradeAtom,
  spell4_2_0UpgradeAtom,
  spell4_3_0TradingDelayAtom,
  spell4_3_0UpgradeAtom,
  unregisterAssetsAtom,
} from './../atoms'

import AssetRegistry from 'abis/AssetRegistry'
import BasketHandler from 'abis/BasketHandler'
import Distributor from 'abis/Distributor'
import Governance from 'abis/Governance'
import Main from 'abis/Main'
import Timelock from 'abis/Timelock'
import {
  backupCollateralAtom,
  basketAtom,
  revenueSplitAtom,
} from 'components/rtoken-setup/atoms'
import useDebounce from 'hooks/useDebounce'
import { atom, useAtomValue } from 'jotai'
import { useMemo } from 'react'
import { useFormContext } from 'react-hook-form'
import {
  rTokenAssetsAtom,
  rTokenBackupAtom,
  rTokenConfigurationAtom,
  rTokenContractsAtom,
  rTokenGovernanceAtom,
  rTokenManagersAtom,
} from 'state/atoms'
import { rTokenCollateralDetailedAtom } from 'state/rtoken/atoms/rTokenBackingDistributionAtom'
import { ContractKey } from 'state/rtoken/atoms/rTokenContractsAtom'
import { parsePercent } from 'utils'
import { FURNACE_ADDRESS, ST_RSR_ADDRESS } from 'utils/addresses'
import {
  Address,
  Hex,
  encodeFunctionData,
  getAddress,
  parseEther,
  parseUnits,
  stringToHex,
} from 'viem'
import { getRewardAssetsToRegister } from 'utils/plugins'
import { getSharesFromSplit } from '@/views/yield-dtf/deploy/utils'
import {
  backupChangesAtom,
  isNewBasketProposedAtom,
  parameterContractMapAtom,
  parametersChangesAtom,
  pauseIssuanceAtom,
  revenueSplitChangesAtom,
  roleChangesAtom,
} from '../atoms'
import { revenueRouterChangesAtom } from '../revenue-router-atoms'
import useUpgradeHelper from './useUpgradeHelper'
import { encodeRefreshBasket } from '../utils/refresh-basket'
import { isTimeunitGovernance } from '@/views/yield-dtf/governance/utils'
import Spell3_4_0 from '@/abis/Spell3_4_0'
import Spell4_2_0 from '@/abis/Spell4_2_0'
import useRToken from 'hooks/useRToken'
import { spell3_4_0AddressAtom } from '../components/SpellUpgrade3_4_0'
import { spell4_2_0AddressAtom } from '../components/SpellUpgrade4_2_0'
import {
  buildSpell4_3_0Calls,
  spell4_3_0AddressAtom,
  spell4_3_0UnregistersAtom,
} from '../utils/spell-4-3-0'

const paramParse: { [x: string]: (v: string) => bigint | number | boolean } = {
  minTrade: parseEther,
  rTokenMaxTradeVolume: parseEther,
  rewardRatio: parseEther,
  withdrawalLeak: (v) => parseUnits(v, 16),
  unstakingDelay: Number,
  tradingDelay: Number,
  auctionLength: Number,
  backingBuffer: parsePercent,
  maxTradeSlippage: parsePercent,
  shortFreeze: Number,
  longFreeze: Number,
  warmupPeriod: Number,
  enableIssuancePremium: (v) => v === 'true',
  minDelay: (v) => +v * 60 * 60,
  proposalThresholdAsMicroPercent: (v) => BigInt(+v * 1e6),
  quorumPercent: Number,
}

const ROLES: { [x: string]: string } = {
  longFreezers:
    '0x4c4f4e475f465245455a45520000000000000000000000000000000000000000',
  freezers:
    '0x53484f52545f465245455a455200000000000000000000000000000000000000',
  pausers: '0x5041555345520000000000000000000000000000000000000000000000000000',
  owners: '0x4f574e4552000000000000000000000000000000000000000000000000000000',
  guardians:
    '0xfd643c72710c63c0180259aba6b2d05451e3591a24e58b62239378085726f783',
}

const registeredAssetsAtom = atom((get) => {
  const assets = get(rTokenAssetsAtom)

  if (!assets) {
    return null
  }

  const registered: Set<Address> = new Set()

  return Object.keys(assets).reduce((r, address) => {
    r.add(address as Address)
    r.add(assets[address].address as Address)
    return r
  }, registered)
})

// Ensures the weights sum to the total
// If the sum is greater, the last weight is increased by the difference
// If the sum is less, the last weight is decreased by the difference
const adjustWeightsIfNeeded = (weights: bigint[], sum?: bigint) => {
  if (!sum) return weights

  const total = weights.reduce((a, b) => a + b, 0n)
  if (total === sum) return weights

  if (total > sum) {
    weights[weights.length - 1] -= total - sum
  } else {
    weights[weights.length - 1] += sum - total
  }

  return weights
}

// TODO: May want to use a separate memo to calculate the calldatas
const useProposalTx = () => {
  const rToken = useRToken()
  const backupChanges = useAtomValue(backupChangesAtom)
  const basketChanges = useAtomValue(basketChangesAtom)
  const revenueChanges = useAtomValue(revenueSplitChangesAtom)
  const parameterChanges = useAtomValue(parametersChangesAtom)
  const roleChanges = useAtomValue(roleChangesAtom)
  const assetsToUnregister = useAtomValue(unregisterAssetsAtom)
  const assetsToRegister = useAtomValue(registerAssetsAtom)
  const newBackup = useAtomValue(isNewBackupProposedAtom)
  const newBasket = useAtomValue(isNewBasketProposedAtom)
  const basket = useAtomValue(basketAtom)
  const backup = useAtomValue(backupCollateralAtom)
  const currentBackup = useAtomValue(rTokenBackupAtom)
  const revenueSplit = useAtomValue(revenueSplitAtom)
  const governance = useAtomValue(rTokenGovernanceAtom)
  const isTimeGovernance = isTimeunitGovernance(governance.name)
  const parameterMap = useAtomValue(parameterContractMapAtom)
  const contracts = useAtomValue(rTokenContractsAtom)
  const assets = useAtomValue(registeredAssetsAtom)
  const upgrades = useAtomValue(contractUpgradesAtom)
  const spell3_4_0 = useAtomValue(spell3_4_0UpgradeAtom)
  const spell4_2_0 = useAtomValue(spell4_2_0UpgradeAtom)
  const spell3_4_0Contract = useAtomValue(spell3_4_0AddressAtom)
  const spell4_2_0Contract = useAtomValue(spell4_2_0AddressAtom)
  const spell4_3_0 = useAtomValue(spell4_3_0UpgradeAtom)
  const spell4_3_0TradingDelay = useAtomValue(spell4_3_0TradingDelayAtom)
  const spell4_3_0Contract = useAtomValue(spell4_3_0AddressAtom)
  const spell4_3_0Unregisters = useAtomValue(spell4_3_0UnregistersAtom)
  const pauseAction = useAtomValue(pauseIssuanceAtom)
  const routerChanges = useAtomValue(revenueRouterChangesAtom)
  const rTokenManagers = useAtomValue(rTokenManagersAtom)
  const rTokenConfig = useAtomValue(rTokenConfigurationAtom)
  const autoRegisterBasketAssets = useAtomValue(autoRegisterBasketAssetsAtom)
  const autoRegisterBackupAssets = useAtomValue(autoRegisterBackupAssetsAtom)
  const weightsSum = useAtomValue(rTokenCollateralDetailedAtom)
    ?.map((c) => c.distributionRaw)
    .reduce((a, b) => a + parseEther(b) / 100n, 0n)

  const isAssistedUpgrade = useAtomValue(isAssistedUpgradeAtom)
  const { calls, addresses } = useUpgradeHelper()

  const description = useDebounce(useAtomValue(proposalDescriptionAtom), 500)
  const { getValues } = useFormContext()

  if (isAssistedUpgrade)
    return {
      abi: Governance,
      address: governance.governor,
      functionName: 'propose',
      args: [
        addresses as Address[],
        new Array(calls.length).fill(0) as bigint[],
        calls as Hex[],
        description,
      ] as [Address[], bigint[], Hex[], string],
      enabled: !!description,
    }

  return useMemo(() => {
    if (!contracts || !assets || !governance.governor) {
      return undefined
    }

    const addresses: string[] = []
    const calls: string[] = []
    let redemptionThrottleChange = false
    let issuanceThrottleChange = false
    const tokenConfig = getValues()

    const newAssets = new Set<Address>()
    const newErc20s = new Set<Address>()
    const rewardSources: { rewardTokens?: string[] }[] = []

    /* ########################## 
      ## Contract upgrades ## 
      ############################# */
    const contractUpgrades = Object.keys(upgrades)

    if (contractUpgrades.length) {
      for (const contract of contractUpgrades) {
        addresses.push(contracts[contract as ContractKey].address)
        calls.push(
          encodeFunctionData({
            abi: AssetRegistry,
            functionName: 'upgradeTo',
            args: [upgrades[contract]],
          })
        )
      }
    }

    const addToRegistry = (address: Address, underlyingAddress?: Address) => {
      if (newAssets.has(address) || assets.has(address)) return
      if (underlyingAddress) newErc20s.add(underlyingAddress)
      addresses.push(contracts.assetRegistry.address)

      // Underlying asset (from another plugin instance)
      // registered in past - swapRegistered
      if (
        underlyingAddress &&
        assets.has(underlyingAddress) &&
        !assets.has(address)
      ) {
        calls.push(
          encodeFunctionData({
            abi: AssetRegistry,
            functionName: 'swapRegistered',
            args: [address],
          })
        )
        newAssets.add(address)
        // Brand new plugin - register
      } else {
        calls.push(
          encodeFunctionData({
            abi: AssetRegistry,
            functionName: 'register',
            args: [address],
          })
        )
        newAssets.add(address)
      }
    }

    try {
      /* ########################## 
      ## Parse parameter changes ## 
      ############################# */
      for (const paramChange of parameterChanges) {
        if (
          paramChange.field === 'issuanceThrottleAmount' ||
          paramChange.field === 'issuanceThrottleRate'
        ) {
          // Skip second param if both are changed
          if (!issuanceThrottleChange) {
            const { address, ...data } = parameterMap.issuanceThrottle[0]
            addresses.push(address)
            calls.push(
              encodeFunctionData({
                ...data,
                args: [
                  {
                    amtRate: parseEther(tokenConfig.issuanceThrottleAmount),
                    pctRate: parsePercent(tokenConfig.issuanceThrottleRate),
                  },
                ],
              })
            )
          }
          issuanceThrottleChange = true
        } else if (
          paramChange.field === 'redemptionThrottleAmount' ||
          paramChange.field === 'redemptionThrottleRate'
        ) {
          // Skip second param if both are changed
          if (!redemptionThrottleChange) {
            const { address, ...data } = parameterMap.redemptionThrottle[0]

            addresses.push(address)
            calls.push(
              encodeFunctionData({
                ...data,
                args: [
                  {
                    amtRate: parseEther(tokenConfig.redemptionThrottleAmount),
                    pctRate: parsePercent(tokenConfig.redemptionThrottleRate),
                  },
                ],
              })
            )

            // Issuance change is always before redemption change by default BUT:
            //! -> if new issuance throttle > old redemption throttle: redemption should go first
            //! -> if new redemption throttle < old issuance throttle: issuance should go first
            // TODO: This doesn't cover all the cases but is good enough for now
            if (
              issuanceThrottleChange &&
              (+tokenConfig.issuanceThrottleAmount >
                +rTokenConfig?.redemptionThrottleAmount ||
                +tokenConfig.issuanceThrottleRate >
                  +rTokenConfig?.redemptionThrottleRate)
            ) {
              const newIndex = addresses.length - 2
              const issuanceCall = calls[newIndex]
              calls[newIndex] = calls[newIndex + 1]
              calls[newIndex + 1] = issuanceCall
            }
          }
          redemptionThrottleChange = true
        } else {
          for (const contract of parameterMap[paramChange.field as ParamName]) {
            const { address, ...data } = contract
            let proposedParam: string | bigint | number | boolean

            if (
              paramChange.field === 'votingDelay' ||
              paramChange.field === 'votingPeriod'
            ) {
              proposedParam = isTimeGovernance
                ? Number(paramChange.proposed) * 60 * 60
                : Number(paramChange.proposed)
            } else {
              proposedParam = paramParse[paramChange.field]
                ? paramParse[paramChange.field](paramChange.proposed)
                : paramChange.proposed
            }

            addresses.push(address)
            calls.push(
              encodeFunctionData({
                ...(data as any),
                args: [proposedParam],
              })
            )
          }
        }
      }

      /* ##########################
      ##   Parse role changes    ##
      ############################# */
      // WHY: Owner revokes must be last — if revokeRole(OWNER) runs before
      // other calls, the timelock loses permissions and subsequent calls fail.
      const deferredOwnerRevokes: { address: Address; call: Hex }[] = []

      for (const roleChange of roleChanges) {
        const isGuardian = roleChange.role === 'guardians'
        const isOwnerRevoke =
          roleChange.role === 'owners' && !roleChange.isNew

        const target =
          isGuardian && governance.timelock
            ? governance.timelock
            : contracts.main.address

        const call = encodeFunctionData({
          abi: (isGuardian ? Timelock : Main) as any,
          functionName: roleChange.isNew ? 'grantRole' : 'revokeRole',
          args: [ROLES[roleChange.role], roleChange.address],
        })

        if (isOwnerRevoke) {
          deferredOwnerRevokes.push({
            address: target as Address,
            call: call as Hex,
          })
        } else {
          if (contracts?.main) addresses.push(target)
          calls.push(call)
        }
      }

      for (const asset of assetsToUnregister) {
        addresses.push(contracts.assetRegistry.address)
        calls.push(
          encodeFunctionData({
            abi: AssetRegistry,
            functionName: 'unregister',
            args: [asset as Address],
          })
        )
      }

      for (const asset of assetsToRegister) {
        addToRegistry(asset.asset, asset.erc20)
      }

      /* ########################## 
      ## Parse basket changes    ## 
      ############################# */
      if (newBasket) {
        const primaryBasket: Address[] = []
        const newCollaterals: Set<Address> = new Set()
        const weights: bigint[] = []

        // Register missing collateral/assets on the asset registry
        for (const changes of basketChanges) {
          if (changes.isNew) {
            newCollaterals.add(changes.collateral.address as Address)

            if (autoRegisterBasketAssets) {
              addToRegistry(
                changes.collateral.address as Address,
                changes.collateral.erc20 as Address
              )
              rewardSources.push(changes.collateral)
            }
          }
        }

        // Get call arguments
        for (const targetUnit of Object.keys(basket)) {
          const { collaterals, distribution, scale } = basket[targetUnit]

          collaterals.forEach((collateral, index) => {
            primaryBasket.push(collateral.erc20)
            weights.push(
              (parseEther(distribution[index].toString()) * parseEther(scale)) /
                parseEther('100')
            )
          })
        }

        const adjustedWeights = adjustWeightsIfNeeded(weights, weightsSum)

        if (rTokenConfig?.reweightable) {
          addresses.push(contracts.basketHandler.address)
          calls.push(encodeRefreshBasket(contracts.basketHandler.version))
        }

        // Set primeBasket with new collaterals and weights
        addresses.push(contracts.basketHandler.address)
        calls.push(
          encodeFunctionData({
            abi: BasketHandler,
            functionName: 'setPrimeBasket',
            args: [primaryBasket, adjustedWeights],
          })
        )
        // Refresh basket is needed for the action to take effect
        addresses.push(contracts.basketHandler.address)
        calls.push(encodeRefreshBasket(contracts.basketHandler.version))
      }

      /* ##########################
      ## Parse backup            ##
      ############################# */
      if (newBackup && backupChanges.count) {
        // Handle edge case: when ALL emergency collateral is removed
        if (Object.keys(backup).length === 0 && currentBackup) {
          // Clear all backup configurations when everything is removed
          for (const targetUnit of Object.keys(currentBackup)) {
            addresses.push(contracts.basketHandler.address)
            calls.push(
              encodeFunctionData({
                abi: BasketHandler,
                functionName: 'setBackupConfig',
                args: [
                  stringToHex(targetUnit.toUpperCase(), { size: 32 }),
                  0n, // Zero diversity factor
                  [], // Empty collateral array
                ],
              })
            )
          }
        } else {
          // Normal case: process proposed backup configurations
          for (const targetUnit of Object.keys(backup)) {
            const { collaterals, diversityFactor } = backup[targetUnit]

            const backupCollaterals: Address[] = []

            for (const collateral of collaterals) {
              if (autoRegisterBackupAssets) {
                addToRegistry(collateral.address, collateral.erc20)
                rewardSources.push(collateral)
              }

              backupCollaterals.push(collateral.erc20)
            }

            addresses.push(contracts.basketHandler.address)
            calls.push(
              encodeFunctionData({
                abi: BasketHandler,
                functionName: 'setBackupConfig',
                args: [
                  stringToHex(targetUnit.toUpperCase(), { size: 32 }),
                  BigInt(diversityFactor),
                  backupCollaterals,
                ],
              })
            )
          }
        }
      }

      for (const reward of getRewardAssetsToRegister(
        rToken?.chainId ?? 0,
        rewardSources,
        [...assets, ...newAssets, ...newErc20s]
      )) {
        addToRegistry(reward)
      }

      /* ##########################
      ## Parse revenue changes   ##
      ############################# */
      if (revenueChanges.count) {
        const [dist, beneficiaries] = getSharesFromSplit(revenueSplit)
        const distributorVersion = contracts.distributor.version

        // v4.2.0+ supports batched setDistributions
        const supportsBatched =
          distributorVersion.localeCompare('4.2.0', undefined, {
            numeric: true,
            sensitivity: 'base',
          }) >= 0

        if (supportsBatched) {
          const distributionAddresses: Address[] = []
          const distributionShares: { rTokenDist: number; rsrDist: number }[] =
            []

          for (const revChange of revenueChanges.externals) {
            if (!revChange.isNew) {
              distributionAddresses.push(revChange.split.address as Address)
              distributionShares.push({ rTokenDist: 0, rsrDist: 0 })
            }
          }

          distributionAddresses.push(FURNACE_ADDRESS)
          distributionShares.push({ rTokenDist: dist.rTokenDist, rsrDist: 0 })

          distributionAddresses.push(ST_RSR_ADDRESS)
          distributionShares.push({ rTokenDist: 0, rsrDist: dist.rsrDist })

          for (const external of beneficiaries) {
            distributionAddresses.push(external.beneficiary)
            distributionShares.push(external.revShare)
          }

          addresses.push(contracts.distributor.address)
          calls.push(
            encodeFunctionData({
              abi: Distributor,
              functionName: 'setDistributions',
              args: [distributionAddresses, distributionShares],
            })
          )
        } else {
          // Legacy: individual setDistribution calls for < v4.2.0
          for (const revChange of revenueChanges.externals) {
            if (!revChange.isNew) {
              addresses.push(contracts.distributor.address)
              calls.push(
                encodeFunctionData({
                  abi: Distributor,
                  functionName: 'setDistribution',
                  args: [
                    revChange.split.address as Address,
                    { rTokenDist: 0, rsrDist: 0 },
                  ],
                })
              )
            }
          }

          addresses.push(contracts.distributor.address)
          calls.push(
            encodeFunctionData({
              abi: Distributor,
              functionName: 'setDistribution',
              args: [FURNACE_ADDRESS, { rTokenDist: dist.rTokenDist, rsrDist: 0 }],
            })
          )

          addresses.push(contracts.distributor.address)
          calls.push(
            encodeFunctionData({
              abi: Distributor,
              functionName: 'setDistribution',
              args: [ST_RSR_ADDRESS, { rTokenDist: 0, rsrDist: dist.rsrDist }],
            })
          )

          for (const external of beneficiaries) {
            addresses.push(contracts.distributor.address)
            calls.push(
              encodeFunctionData({
                abi: Distributor,
                functionName: 'setDistribution',
                args: [external.beneficiary, external.revShare],
              })
            )
          }
        }
      }

      /* ########################## 
      ##    Spell 3.4.0 upgrade  ## 
      ############################# */
      if (spell3_4_0 !== 'none' && rToken) {
        addresses.push(spell3_4_0Contract)
        calls.push(
          encodeFunctionData({
            abi: Spell3_4_0,
            functionName: spell3_4_0 === 'spell1' ? 'castSpell1' : 'castSpell2',
            args: [rToken.address],
          })
        )
      }

      /* ########################## 
      ##    Spell 4.2.0 upgrade  ## 
      ############################# */
      if (spell4_2_0 !== 'none' && rToken) {
        addresses.push(spell4_2_0Contract)
        calls.push(
          encodeFunctionData({
            abi: Spell4_2_0,
            functionName: 'castSpell',
            args: [
              getAddress(rToken.address),
              getAddress(governance.governor),
              (governance.guardians ?? [])
                .filter(
                  (guardian) =>
                    guardian.toLowerCase() !==
                    governance.governor?.toLowerCase()
                )
                .map((guardian) => getAddress(guardian)) as Address[],
            ],
          })
        )
      }
      if (spell4_3_0 !== 'none' && spell4_3_0Contract && rToken) {
        const spellCalls = buildSpell4_3_0Calls({
          main: contracts.main.address,
          assetRegistry: contracts.assetRegistry.address,
          spell: spell4_3_0Contract,
          rToken: rToken.address,
          tradingDelay: spell4_3_0TradingDelay,
          deprecatedAssets: spell4_3_0Unregisters.map(({ asset }) => asset),
        })

        for (const call of spellCalls) {
          addresses.push(call.address)
          calls.push(call.calldata)
        }
      }
      /* ##########################
      ## Parse pause issuance  ##
      ############################# */
      if (pauseAction !== 'none' && contracts?.main && governance.timelock) {
        const timelockIsPauser = rTokenManagers.pausers.some(
          (p) => p.toLowerCase() === governance.timelock!.toLowerCase()
        )
        const fnName =
          pauseAction === 'pause' ? 'pauseIssuance' : 'unpauseIssuance'

        if (!timelockIsPauser) {
          addresses.push(contracts.main.address)
          calls.push(
            encodeFunctionData({
              abi: Main,
              functionName: 'grantRole',
              args: [ROLES.pausers as Hex, governance.timelock as Address],
            })
          )
        }

        addresses.push(contracts.main.address)
        calls.push(
          encodeFunctionData({
            abi: Main,
            functionName: fnName,
          })
        )

        if (!timelockIsPauser) {
          addresses.push(contracts.main.address)
          calls.push(
            encodeFunctionData({
              abi: Main,
              functionName: 'revokeRole',
              args: [ROLES.pausers as Hex, governance.timelock as Address],
            })
          )
        }
      }

      for (const call of routerChanges.calls) {
        addresses.push(call.address)
        calls.push(call.calldata)
      }

      // Append deferred owner revokes last so all other calls execute
      // while the timelock still has OWNER permissions
      for (const deferred of deferredOwnerRevokes) {
        addresses.push(deferred.address)
        calls.push(deferred.call)
      }
    } catch (e) {
      console.error('Error generating proposal call', e)
      return undefined
    }

    return {
      abi: Governance,
      address: governance.governor,
      functionName: 'propose',
      args: [
        addresses as Address[],
        new Array(calls.length).fill(0) as bigint[],
        calls as Hex[],
        description,
      ] as [Address[], bigint[], Hex[], string],
      enabled: !!description,
    }
  }, [
    contracts,
    assets,
    description,
    rToken,
    currentBackup,
    routerChanges,
    spell4_3_0,
    spell4_3_0TradingDelay,
    spell4_3_0Contract,
    spell4_3_0Unregisters,
  ])
}

export default useProposalTx
