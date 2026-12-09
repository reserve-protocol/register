import { maxUint256 } from 'viem'
import { expect, test } from '../../fixtures/base'
import { advanceTime, freezeTime, proposalTime } from '../../helpers/clock'
import { expectStablePosition } from '../../harness/lifecycle'
import { dtfPath, findDtfByAddress } from '../../helpers/registry'
import { loadSnapshot } from '../../helpers/snapshots'
import { loadEnrichedProposal } from '../../helpers/subgraph'
import type { BoundaryRequest } from '../../helpers/requests'

// Proposal detail rendered in distinct lifecycle states. The SDK derives the
// display state (proposal.votingState.state) from the RAW subgraph `state` +
// vote tallies + the frozen clock (getProposalState), so each test pins one
// state by combining freezeTime with a GetIndexDtfProposal overlay that mutates
// exactly the fields the derivation reads:
//   - PENDING            -> raw state PENDING + clock before voteStart
//   - DEFEATED           -> clock after voteEnd + against > for (vote totals)
//   - QUORUM_NOT_REACHED -> clock after voteEnd + for wins but misses quorum
//   - EXECUTED           -> raw state EXECUTED + execution fields set
//   - ACTIVE (extended)  -> voteEnd moved forward + originalVoteEnd, clock between them
// No wallet needed — states and their CTAs render for a disconnected visitor.

const DTF_ADDRESS = '0x4dA9A0f397dB1397902070f93a4D6ddBC0E0E6e8' // base/lcap
const PROPOSAL_ID =
  '111337429388977163548785296806473337490511918976677753366781905746718791330309'

const dtf = findDtfByAddress(DTF_ADDRESS)!

interface DtfSnapshot {
  dtf: Record<string, unknown>
}

// Build a full GetIndexDtfProposal overlay payload: the raw dtf object (same
// one the central mock serves) + the enriched proposal with per-test mutations.
function proposalDetailOverlay(mutations: Record<string, unknown>) {
  const { dtf: dtfObj } = loadSnapshot<DtfSnapshot>(`${dtf.snapshotDir}/dtf.json`)
  const { proposal } = loadEnrichedProposal(PROPOSAL_ID)!
  return { dtf: dtfObj, proposal: { ...proposal, ...mutations } }
}

function loadProposal() {
  return loadEnrichedProposal(PROPOSAL_ID)!.proposal as {
    voteStart: string
    voteEnd: string
    quorumVotes: string
  }
}

async function settleProposal(
  page: import('@playwright/test').Page,
  boundaryRequests: BoundaryRequest[]
) {
  await advanceTime(page, 5_000) // flush DTF identity; enables proposal detail
  await expect
    .poll(() =>
      boundaryRequests.some(
        (request) =>
          request.boundary === 'subgraph' &&
          request.operationName === 'GetIndexDtfProposal'
      )
    )
    .toBe(true)
  await advanceTime(page, 5_000) // flush the proposal response into React
}

test('pending proposal shows a disabled vote CTA and no result', async ({
  page,
  overrides,
  boundaryRequests,
}) => {
  const proposal = loadProposal()

  // Raw PENDING + frozen before voteStart -> SDK derives PENDING (the captured
  // raw state is ACTIVE, which never derives back to PENDING).
  overrides.subgraph(
    { operationName: 'GetIndexDtfProposal', variables: { proposalId: PROPOSAL_ID } },
    // Before the vote snapshot the indexer has no quorum yet (max uint) and no votes.
    proposalDetailOverlay({
      state: 'PENDING',
      quorumVotes: maxUint256.toString(),
      forWeightedVotes: '0',
      againstWeightedVotes: '0',
      abstainWeightedVotes: '0',
    })
  )
  await freezeTime(page, proposalTime(proposal, 'pending'))

  await page.goto(dtfPath(dtf, `governance/proposal/${PROPOSAL_ID}`))

  // Pump — flush react-query (notifyManager is frozen under a paused clock):
  // the proposal detail query resolves but never reaches React otherwise.
  await settleProposal(page, boundaryRequests)

  // PENDING renders the vote button, disabled (no wallet + voting not open).
  const voteBtn = page.getByTestId('proposal-vote-btn')
  await expect(voteBtn).toBeVisible()
  await expect(voteBtn).toBeDisabled()

  // The quorum target comes from the vote snapshot, which does not exist yet:
  // a neutral placeholder, not the red "Unavailable" of a failed read.
  await expect(page.getByTestId('proposal-quorum')).toHaveAttribute('data-state', 'pending')
  await expect(page.getByTestId('proposal-quorum-target')).toHaveText('—')

  // No terminal-result badge and no queue/execute CTAs in PENDING.
  await expect(page.locator('[data-testid^="proposal-result-"]')).toHaveCount(0)
  await expect(page.getByTestId('proposal-queue-btn')).toHaveCount(0)
  await expect(page.getByTestId('proposal-execute-btn')).toHaveCount(0)
})

test('ended proposal with more against votes derives DEFEATED', async ({
  page,
  overrides,
  boundaryRequests,
}) => {
  const proposal = loadProposal()

  // Vote totals are the fields the derivation reads: against > for after
  // voteEnd -> DEFEATED. Amounts are 18-decimal raw strings.
  overrides.subgraph(
    { operationName: 'GetIndexDtfProposal', variables: { proposalId: PROPOSAL_ID } },
    proposalDetailOverlay({
      forWeightedVotes: '1000000000000000000000000', // 1M
      againstWeightedVotes: '15000000000000000000000000', // 15M
      abstainWeightedVotes: '0',
    })
  )
  await freezeTime(page, proposalTime(proposal, 'ended'))

  await page.goto(dtfPath(dtf, `governance/proposal/${PROPOSAL_ID}`))

  // Pump — flush react-query so the detail query's data reaches React.
  await settleProposal(page, boundaryRequests)

  // Timeline result badge shows the derived DEFEATED state.
  await expect(page.getByTestId('proposal-result-defeated')).toBeVisible()

  // No actions on a defeated proposal.
  await expect(page.getByTestId('proposal-vote-btn')).toHaveCount(0)
  await expect(page.getByTestId('proposal-queue-btn')).toHaveCount(0)
  await expect(page.getByTestId('proposal-execute-btn')).toHaveCount(0)
})

test('proposal extended for a late quorum stays active past its original end @mobile', async ({
  page,
  overrides,
}) => {
  const proposal = loadProposal()
  const originalEnd = Number(proposal.voteEnd)
  const extension = {
    state: 'ACTIVE',
    voteEnd: String(originalEnd + 172_800),
    originalVoteEnd: proposal.voteEnd,
  }

  overrides.subgraph(
    { operationName: 'GetIndexDtfProposal', variables: { proposalId: PROPOSAL_ID } },
    proposalDetailOverlay(extension)
  )
  // An active proposal overlays the voting snapshot onto the detail.
  overrides.subgraph(
    {
      operationName: 'GetIndexDtfProposalVotingSnapshot',
      variables: { proposalId: PROPOSAL_ID },
    },
    { proposal: { ...loadEnrichedProposal(PROPOSAL_ID)!.proposal, ...extension } }
  )
  const detailHold = overrides.holds.add({
    boundary: 'subgraph',
    operationName: 'GetIndexDtfProposal',
  })
  const snapshotHold = overrides.holds.add({
    boundary: 'subgraph',
    operationName: 'GetIndexDtfProposalVotingSnapshot',
  })
  await freezeTime(page, originalEnd + 3_600)

  await page.goto(dtfPath(dtf, `governance/proposal/${PROPOSAL_ID}`))

  const extended = page.getByTestId('proposal-voting-extended')

  // L1: the detail is parked, so the timeline is a skeleton without the step.
  await advanceTime(page, 5_000)
  await expect.poll(() => detailHold.hits).toBeGreaterThan(0)
  await expect(page.getByTestId('proposal-timeline-skeleton')).toBeVisible()
  await expect(extended).toHaveCount(0)

  // L2: the detail resolves while the voting snapshot is still parked.
  detailHold.release()
  await advanceTime(page, 5_000)
  await expect(extended).toBeVisible()
  await expect.poll(() => snapshotHold.hits).toBeGreaterThan(0)

  // L3: the snapshot keeps the extension and does not move the step.
  await expectStablePosition(extended, async () => {
    snapshotHold.release()
    await advanceTime(page, 5_000)
  })
  await expect(extended).toBeVisible()

  // Still voting: no result yet and nothing to queue.
  await expect(page.getByTestId('proposal-vote-btn')).toBeVisible()
  await expect(page.getByTestId('proposal-result-succeeded')).toHaveCount(0)
  await expect(page.getByTestId('proposal-queue-btn')).toHaveCount(0)
})

test('ended proposal below quorum derives QUORUM_NOT_REACHED', async ({
  page,
  overrides,
  boundaryRequests,
}) => {
  const proposal = loadProposal()
  const quorum = BigInt(proposal.quorumVotes) // ~6.48M for lcap

  // For wins the majority but for+abstain misses quorum -> QUORUM_NOT_REACHED.
  overrides.subgraph(
    { operationName: 'GetIndexDtfProposal', variables: { proposalId: PROPOSAL_ID } },
    proposalDetailOverlay({
      forWeightedVotes: (quorum / 2n).toString(),
      againstWeightedVotes: '1000000000000000000000', // 1k
      abstainWeightedVotes: '0',
    })
  )
  await freezeTime(page, proposalTime(proposal, 'ended'))

  await page.goto(dtfPath(dtf, `governance/proposal/${PROPOSAL_ID}`))

  // Pump — flush react-query so the detail query's data reaches React.
  await settleProposal(page, boundaryRequests)

  await expect(
    page.getByTestId('proposal-result-quorum_not_reached')
  ).toBeVisible()
  await expect(page.getByTestId('proposal-vote-btn')).toHaveCount(0)
  await expect(page.getByTestId('proposal-queue-btn')).toHaveCount(0)
})

test('executed proposal shows result and the execute-tx link', async ({
  page,
  overrides,
  boundaryRequests,
}) => {
  const proposal = loadProposal()
  const executionTime = Number(proposal.voteEnd) + 7200

  // Execution fields are what the app reads for a terminal EXECUTED proposal:
  // raw state EXECUTED passes straight through the derivation; the tx hash
  // feeds the "View execute tx" CTA.
  overrides.subgraph(
    { operationName: 'GetIndexDtfProposal', variables: { proposalId: PROPOSAL_ID } },
    proposalDetailOverlay({
      state: 'EXECUTED',
      executionTime: String(executionTime),
      executionBlock: '99999999',
      executionTxnHash: '0x' + 'e'.repeat(64),
      queueTime: proposal.voteEnd,
      queueBlock: '99999990',
      queueTxnHash: '0x' + 'd'.repeat(64),
      executionETA: executionTime,
    })
  )
  await freezeTime(page, proposalTime(proposal, 'ended'))

  await page.goto(dtfPath(dtf, `governance/proposal/${PROPOSAL_ID}`))

  // Pump — flush react-query so the detail query's data reaches React.
  await settleProposal(page, boundaryRequests)

  // Timeline shows the executed result (label is "Proposal succeeded").
  await expect(page.getByTestId('proposal-result-executed')).toBeVisible()

  // The action area offers the explorer link to the execution tx instead of
  // any vote/queue/execute CTA.
  await expect(page.getByTestId('proposal-execute-tx-btn')).toBeVisible()
  await expect(page.getByTestId('proposal-vote-btn')).toHaveCount(0)
  await expect(page.getByTestId('proposal-queue-btn')).toHaveCount(0)
  await expect(page.getByTestId('proposal-execute-btn')).toHaveCount(0)
})
