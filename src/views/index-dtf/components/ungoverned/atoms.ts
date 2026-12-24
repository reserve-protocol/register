import { indexDTFAtom } from '@/state/dtf/atoms'
import type { IndexDTF } from '@/types'
import { atom } from 'jotai'
import { zeroAddress } from 'viem'

export type UngovernedKind = 'owner' | 'ownerless'

type ControlFields = Pick<
  IndexDTF,
  'ownerAddress' | 'ownerGovernance' | 'tradingGovernance' | 'auctionApprovers'
>

export const getUngovernedKind = (
  dtf: ControlFields
): UngovernedKind | undefined => {
  if (dtf.ownerGovernance) return undefined
  if (dtf.ownerAddress !== zeroAddress) return 'owner'

  // Without an owner, a remaining basket role still controls the DTF.
  if (dtf.tradingGovernance || dtf.auctionApprovers.length) return undefined

  return 'ownerless'
}

export const ungovernedKindAtom = atom((get) => {
  const dtf = get(indexDTFAtom)

  return dtf && getUngovernedKind(dtf)
})
