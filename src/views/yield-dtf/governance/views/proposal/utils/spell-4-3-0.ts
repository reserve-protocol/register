import Spell4_3_0 from '@/abis/Spell4_3_0'
import { AddressMap } from '@/types'
import { atom } from 'jotai'
import { chainIdAtom, rTokenConfigurationAtom } from 'state/atoms'
import AssetRegistry from 'abis/AssetRegistry'
import Main from 'abis/Main'
import { ChainId } from 'utils/chains'
import { isTimeunitGovernance } from '@/views/yield-dtf/governance/utils'
import {
  Address,
  encodeFunctionData,
  getAddress,
  keccak256,
  stringToHex,
} from 'viem'
import {
  isNewBackupProposedAtom,
  isNewBasketProposedAtom,
  parametersChangesAtom,
  registerAssetsAtom,
  spell4_3_0PreflightAtom,
  spell4_3_0TradingDelayAtom,
  spell4_3_0UpgradeAtom,
  unregisterAssetsAtom,
} from '../atoms'
import { ParameterChange } from '../hooks/useParametersChanges'

const SPELL_4_3_0_ADDRESS: AddressMap = {
  [ChainId.Mainnet]: '0x2Ac8418D6479Ac86CAe88d321b7DceA47b6B41D8',
  [ChainId.Base]: '0x442f8fc98e3cc6B3d49a66f9858Ac9B6e70Dad3e',
}

const OWNER_ROLE = stringToHex('OWNER', { size: 32 })
const PRIOR_VERSION = '4.2.0'
const MAX_TRADING_DELAY = 31536000
const WEEK = 604800
const SOUND = 0

export const VERSION_4_3_0_HASH = keccak256(stringToHex('4.3.0'))

export type Spell4_3_0Blocker =
  | 'deprecated-rsr'
  | 'deprecated-in-basket'
  | 'unsupported-asset'
export type Spell4_3_0Warning =
  | 'rsr-not-registered'
  | 'trades-open'
  | 'not-sound'
  | 'not-collateralized'

export type Spell4_3_0Preflight = {
  deprecatedAssets: { erc20: Address; asset: Address }[]
  blockers: Spell4_3_0Blocker[]
  warnings: Spell4_3_0Warning[]
}

export type Spell4_3_0PreflightInput = {
  rToken: string
  rsr: string
  registry: { erc20: Address; asset: Address }[]
  deprecated: boolean[]
  valid: boolean[]
  inBasket: boolean[]
  tradesOpen: number
  basketStatus: number
  fullyCollateralized: boolean
}

type Governance = {
  name: string
  votingDelay?: string
  votingPeriod?: string
  executionDelay?: string
}

const isSameAddress = (a: string, b: string) =>
  a.toLowerCase() === b.toLowerCase()

// WHY: the protocol team proposes one full governance cycle plus a week, so governance can pass a better basket first.
export const getSpell4_3_0SuggestedTradingDelay = (
  governance: Governance,
  minimum: number
) => {
  if (!isTimeunitGovernance(governance.name)) return undefined

  const cycle =
    Number(governance.votingDelay) +
    Number(governance.votingPeriod) +
    Number(governance.executionDelay)

  if (!Number.isFinite(cycle) || cycle <= 0) return undefined

  const suggested = cycle + WEEK

  return suggested >= minimum && suggested <= MAX_TRADING_DELAY
    ? suggested
    : undefined
}

export const getSpell4_3_0Preflight = ({
  rToken,
  rsr,
  registry,
  deprecated,
  valid,
  inBasket,
  tradesOpen,
  basketStatus,
  fullyCollateralized,
}: Spell4_3_0PreflightInput): Spell4_3_0Preflight => {
  const blockers = new Set<Spell4_3_0Blocker>()
  const warnings: Spell4_3_0Warning[] = []
  const deprecatedAssets: Spell4_3_0Preflight['deprecatedAssets'] = []

  registry.forEach((entry, index) => {
    // WHY: the protocol does not validate the RToken's own asset; the spell rotates it.
    if (isSameAddress(entry.erc20, rToken)) return

    if (!deprecated[index]) {
      if (!valid[index]) blockers.add('unsupported-asset')
      return
    }

    if (isSameAddress(entry.erc20, rsr)) blockers.add('deprecated-rsr')
    else if (inBasket[index]) blockers.add('deprecated-in-basket')
    else deprecatedAssets.push(entry)
  })

  if (!registry.some((entry) => isSameAddress(entry.erc20, rsr)))
    warnings.push('rsr-not-registered')
  if (tradesOpen > 0) warnings.push('trades-open')
  if (basketStatus !== SOUND) warnings.push('not-sound')
  if (!fullyCollateralized) warnings.push('not-collateralized')

  return { deprecatedAssets, blockers: [...blockers], warnings }
}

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

// WHY: the unregisters and the grant travel with the cast so edits to other forms cannot leave the spell without them.
export const buildSpell4_3_0Calls = ({
  main,
  assetRegistry,
  spell,
  rToken,
  tradingDelay,
  deprecatedAssets,
}: {
  main: string
  assetRegistry: string
  spell: string
  rToken: string
  tradingDelay: string
  deprecatedAssets: string[]
}) => [
  ...deprecatedAssets.map((asset) => ({
    address: assetRegistry,
    calldata: encodeFunctionData({
      abi: AssetRegistry,
      functionName: 'unregister',
      args: [getAddress(asset)],
    }),
  })),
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

export type Spell4_3_0Block =
  | 'basket-change'
  | 'asset-change'
  | 'checking'
  | 'check-failed'
  | Spell4_3_0Blocker

export const spell4_3_0BlockAtom = atom((get): Spell4_3_0Block | null => {
  if (get(spell4_3_0UpgradeAtom) === 'none') return null
  // WHY: the spell requires a SOUND and fully collateralized basket; a basket or backup change right before it can break that.
  if (get(isNewBasketProposedAtom) || get(isNewBackupProposedAtom))
    return 'basket-change'
  // WHY: the checks read the chain, not the proposal; a register, swap or unregister in the same proposal makes them wrong.
  if (get(registerAssetsAtom).length || get(unregisterAssetsAtom).length)
    return 'asset-change'

  const preflight = get(spell4_3_0PreflightAtom)

  if (!preflight) return 'checking'
  if (preflight === 'error') return 'check-failed'

  return preflight.blockers[0] ?? null
})

export const spell4_3_0ChecksAtom = atom((get) => {
  const preflight = get(spell4_3_0PreflightAtom)

  return preflight === 'error' ? undefined : preflight
})

export const spell4_3_0UnregistersAtom = atom(
  (get) => get(spell4_3_0ChecksAtom)?.deprecatedAssets ?? []
)
