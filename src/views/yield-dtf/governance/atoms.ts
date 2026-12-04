import AssetRegistry from 'abis/AssetRegistry'
import BackingManager from 'abis/BackingManager'
import BasketHandler from 'abis/BasketHandler'
import Broker from 'abis/Broker'
import Distributor from 'abis/Distributor'
import Furnace from 'abis/Furnace'
import Governance from 'abis/Governance'
import Main from 'abis/Main'
import RToken from 'abis/RToken'
import RevenueRouter from '@/abis/RevenueRouter'
import RevenueTrader from 'abis/RevenueTrader'
import Spell3_4_0 from '@/abis/Spell3_4_0'
import Spell4_2_0 from '@/abis/Spell4_2_0'
import Spell4_3_0 from '@/abis/Spell4_3_0'
import StRSR from 'abis/StRSR'
import Timelock from 'abis/Timelock'
import { atom } from 'jotai'
import {
  rTokenAtom,
  rTokenContractsAtom,
  rTokenGovernanceAtom,
} from 'state/atoms'
import { ContractKey } from 'state/rtoken/atoms/rTokenContractsAtom'
import { EUSD_REVENUE_ROUTER_ADDRESS } from '@/utils/addresses'
import { Abi, getAddress } from 'viem'
import { isEusdRevenueRouter } from './utils'
import { spell3_4_0AddressAtom } from './views/proposal/components/SpellUpgrade3_4_0'
import { spell4_2_0AddressAtom } from './views/proposal/components/SpellUpgrade4_2_0'
import { spell4_3_0AddressAtom } from './views/proposal/utils/spell-4-3-0'

export interface ProposalCall {
  signature: string
  parameters: string[]
  callData: string
  data: any
}

export type InterfaceMap = {
  [x: string]: { interface: Abi; label: string }
}

export interface ContractProposal {
  address: string
  label: string
  calls: ProposalCall[]
}

export const contractDetails: InterfaceMap = {
  main: { interface: Main, label: 'Main' },
  backingManager: {
    interface: BackingManager,
    label: 'BackingManager',
  },
  rTokenTrader: {
    interface: RevenueTrader,
    label: 'RTokenTrader',
  },
  rsrTrader: {
    interface: RevenueTrader,
    label: 'RSRTrader',
  },
  broker: {
    interface: Broker,
    label: 'Broker',
  },
  assetRegistry: {
    interface: AssetRegistry,
    label: 'AssetRegistry',
  },
  stRSR: {
    interface: StRSR,
    label: 'StRSR',
  },
  furnace: {
    interface: Furnace,
    label: 'Furnace',
  },
  distributor: {
    interface: Distributor,
    label: 'Distributor',
  },
  basketHandler: {
    interface: BasketHandler,
    label: 'BasketHandler',
  },
  governor: {
    interface: Governance,
    label: 'Governance',
  },
  timelock: {
    interface: Timelock,
    label: 'Timelock',
  },
  rToken: {
    interface: RToken,
    label: 'RToken',
  },
  spell3_4_0: {
    interface: Spell3_4_0,
    label: 'Upgrade 3.4.0',
  },
  spell4_2_0: {
    interface: Spell4_2_0,
    label: 'Upgrade 4.2.0',
  },
  spell4_3_0: {
    interface: Spell4_3_0,
    label: 'Upgrade 4.3.0',
  },
}

export const interfaceMapAtom = atom((get) => {
  const contracts = get(rTokenContractsAtom)
  const governance = get(rTokenGovernanceAtom)
  const spell3_4_0Address = get(spell3_4_0AddressAtom)
  const spell4_2_0Address = get(spell4_2_0AddressAtom)
  const spell4_3_0Address = get(spell4_3_0AddressAtom)
  const rToken = get(rTokenAtom)

  if (!contracts) {
    return {}
  }

  const map = Object.keys(contractDetails).reduce((prev, curr) => {
    if (contracts[curr as ContractKey]) {
      prev[contracts[curr as ContractKey].address] = contractDetails[curr]
    }
    return prev
  }, {} as InterfaceMap)

  if (governance.timelock && governance.governor) {
    map[getAddress(governance.governor)] = contractDetails.governor
    map[getAddress(governance.timelock)] = contractDetails.timelock
  }

  if (spell3_4_0Address) {
    map[getAddress(spell3_4_0Address)] = contractDetails.spell3_4_0
  }

  if (spell4_2_0Address) {
    map[getAddress(spell4_2_0Address)] = contractDetails.spell4_2_0
  }

  if (spell4_3_0Address) {
    map[getAddress(spell4_3_0Address)] = contractDetails.spell4_3_0
  }

  if (rToken) {
    map[rToken.address] = contractDetails.rToken
  }

  if (isEusdRevenueRouter(rToken)) {
    map[getAddress(EUSD_REVENUE_ROUTER_ADDRESS)] = {
      interface: RevenueRouter,
      label: 'eUSD Revenue Router',
    }
  }

  return map
})
