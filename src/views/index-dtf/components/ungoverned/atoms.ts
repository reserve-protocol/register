import { indexDTFAtom } from '@/state/dtf/atoms'
import type { IndexDTF } from '@/types'
import { atom } from 'jotai'
import { zeroAddress } from 'viem'

export const isOwnerControlled = (
  dtf: Pick<IndexDTF, 'ownerAddress' | 'ownerGovernance' | 'tradingGovernance'>
) =>
  !dtf.ownerGovernance &&
  !dtf.tradingGovernance &&
  dtf.ownerAddress !== zeroAddress

export const isOwnerControlledAtom = atom((get) => {
  const dtf = get(indexDTFAtom)

  return !!dtf && isOwnerControlled(dtf)
})
