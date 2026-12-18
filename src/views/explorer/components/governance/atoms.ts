import { type VotingState } from '@/lib/governance'
import { type ProposalSort } from '@/lib/proposal-sort'
import { atom } from 'jotai'

export type DTFType = 'all' | 'yield' | 'index'

export interface ProposalToken {
  address: string
  symbol: string
  logo?: string
}

export interface ProposalRecord {
  id: string
  description: string
  proposer: string
  creationTime: string
  userVote: string | null
  votingState: VotingState
  optimistic?: {
    againstPercent?: number
    thresholdPercent?: number
  }
  governance: string
  forWeightedVotes: string
  againstWeightedVotes: string
  quorumVotes: string
  status: string
  votingEndsIn: number
  tokenAddress: string
  tokenSymbol: string
  tokenLogo?: string
  tokens: ProposalToken[]
  chain: number
  type: DTFType
}

interface IFilters {
  tokens: string[] // empty => all
  status: string[]
  type: DTFType
}

export const filtersAtom = atom<IFilters>({
  tokens: [],
  status: [],
  type: 'all',
})

export const proposalSortAtom = atom<ProposalSort>('status')
