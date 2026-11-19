import Spell4_3_0 from '@/abis/Spell4_3_0'
import { AddressMap } from '@/types'
import { atom } from 'jotai'
import { chainIdAtom, rTokenConfigurationAtom } from 'state/atoms'
import Main from 'abis/Main'
import { Address, encodeFunctionData, getAddress, stringToHex } from 'viem'
import {
  parametersChangesAtom,
  spell4_3_0TradingDelayAtom,
  spell4_3_0UpgradeAtom,
} from '../atoms'
import { ParameterChange } from '../hooks/useParametersChanges'

// WHY: Upgrade4_3_0 is not deployed yet; the section stays hidden on a chain until its address is added here.
const SPELL_4_3_0_ADDRESS: AddressMap = {}

const OWNER_ROLE = stringToHex('OWNER', { size: 32 })
const PRIOR_VERSION = '4.2.0'
const MAX_TRADING_DELAY = 31536000

export type Spell4_3_0TradingDelayError =
  | 'required'
  | 'invalid'
  | 'below-minimum'
  | 'above-maximum'

export const supportsSpell4_3_0 = (version?: string) =>
  version === PRIOR_VERSION

export const getSpell4_3_0MinTradingDelay = (
  currentTradingDelay: string | undefined,
  parameterChanges: ParameterChange[]
) => {
  const proposed = parameterChanges.find(
    (change) => change.field === 'tradingDelay'
  )?.proposed
  const proposedSeconds = Number(proposed)

  if (proposed && Number.isFinite(proposedSeconds)) return proposedSeconds

  return Number(currentTradingDelay ?? 0)
}

export const getSpell4_3_0TradingDelayError = (
  value: string,
  minimum: number
): Spell4_3_0TradingDelayError | null => {
  const trimmed = value.trim()

  if (!trimmed) return 'required'
  if (!/^\d+$/.test(trimmed)) return 'invalid'

  const seconds = Number(trimmed)

  if (seconds < minimum) return 'below-minimum'
  if (seconds > MAX_TRADING_DELAY) return 'above-maximum'

  return null
}

export const encodeSpell4_3_0 = (rToken: string, tradingDelay: string) => {
  const error = getSpell4_3_0TradingDelayError(tradingDelay, 0)

  if (error) throw new Error(`Invalid 4.3.0 spell trading delay: ${error}`)

  return encodeFunctionData({
    abi: Spell4_3_0,
    functionName: 'castSpell',
    args: [getAddress(rToken), Number(tradingDelay.trim())],
  })
}

// WHY: the grant travels with the cast so edits to the roles form cannot leave the spell without OWNER.
export const buildSpell4_3_0Calls = ({
  main,
  spell,
  rToken,
  tradingDelay,
}: {
  main: string
  spell: string
  rToken: string
  tradingDelay: string
}) => [
  {
    address: main,
    calldata: encodeFunctionData({
      abi: Main,
      functionName: 'grantRole',
      args: [OWNER_ROLE, getAddress(spell)],
    }),
  },
  { address: spell, calldata: encodeSpell4_3_0(rToken, tradingDelay) },
]

export const spell4_3_0AddressAtom = atom(
  (get) => SPELL_4_3_0_ADDRESS[get(chainIdAtom)] as Address | undefined
)

export const spell4_3_0MinTradingDelayAtom = atom((get) => {
  const current = get(rTokenConfigurationAtom)?.tradingDelay

  if (current === undefined) return undefined

  return getSpell4_3_0MinTradingDelay(current, get(parametersChangesAtom))
})

export const spell4_3_0TradingDelayErrorAtom = atom((get) => {
  if (get(spell4_3_0UpgradeAtom) === 'none') return null

  const minimum = get(spell4_3_0MinTradingDelayAtom)

  if (minimum === undefined) return 'required'

  return getSpell4_3_0TradingDelayError(
    get(spell4_3_0TradingDelayAtom),
    minimum
  )
})
