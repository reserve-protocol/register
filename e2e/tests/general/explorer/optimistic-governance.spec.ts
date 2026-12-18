import { test, expect } from '../../../harness'
import { REGISTRY } from '../../../helpers/registry'

test.use({ wallet: false })

test('explorer shows the veto window and tally only for optimistic proposals @mobile', async ({
  harness,
}, testInfo) => {
  const { page } = harness
  const dtf = REGISTRY.find(({ slug }) => slug === 'lcap')!
  const governor = '0x1111111111111111111111111111111111111111'
  const now = Math.floor(Date.now() / 1000)
  const proposal = {
    creationTime: String(now - 7200),
    voteStart: String(now - 3600),
    voteEnd: String(now + 3600),
    state: 'ACTIVE',
    governance: { id: governor },
    votes: [],
    forWeightedVotes: '0',
    againstWeightedVotes: '200',
    abstainWeightedVotes: '0',
    quorumVotes: '1000',
  }
  harness.mock.subgraph(
    { operationName: 'getDTFGovernance', chain: dtf.chainId },
    {
      dtfs: [
        { id: dtf.address.toLowerCase(), ownerGovernance: { id: governor } },
      ],
    }
  )
  harness.mock.subgraph(
    { operationName: 'getAllIndexProposals', chain: dtf.chainId },
    {
      proposals: [
        {
          ...proposal,
          id: '1',
          description: 'Fast basket update',
          isOptimistic: true,
          optimisticSnapshotSupply: '10000',
          vetoThresholdVotes: '1000',
          vetoThreshold: '100000000000000000',
        },
        {
          ...proposal,
          id: '2',
          description: 'Standard basket update',
          isOptimistic: false,
        },
        {
          ...proposal,
          id: '3',
          description: 'Just below the veto threshold',
          isOptimistic: true,
          voteEnd: String(now - 60),
          againstWeightedVotes: '9996',
          optimisticSnapshotSupply: '100000',
          vetoThresholdVotes: '10000',
          vetoThreshold: '100000000000000000',
        },
      ],
    }
  )
  await page.goto('/explorer/governance')
  const rows = page.getByTestId('explorer-row')
  const fast = rows.filter({ hasText: 'Fast basket update' })
  const standard = rows.filter({ hasText: 'Standard basket update' })
  await expect(fast).toBeVisible({ timeout: 15_000 })
  await expect(fast.getByText('Optimistic', { exact: true })).toBeVisible()
  await expect(
    fast.getByText('2% Against · 10% veto threshold', { exact: true })
  ).toBeVisible()
  await expect(fast.getByText('Veto open', { exact: true })).toBeVisible()
  await expect(
    fast.getByText(
      testInfo.project.name === 'mobile' ? 'Veto window' : 'Veto ends in'
    )
  ).toBeVisible()
  await expect(fast.getByText('Quorum?:')).toHaveCount(0)
  await expect(fast.getByRole('progressbar')).toHaveCount(0)
  await expect(standard.getByText('Active', { exact: true })).toBeVisible()
  await expect(standard.getByText('Quorum?:')).toBeVisible()
  await expect(standard.getByText('Optimistic', { exact: true })).toHaveCount(0)
  const belowThreshold = rows.filter({ hasText: 'Just below the veto threshold' })
  await expect(belowThreshold.getByText('Ready to execute')).toBeVisible()
  await expect(
    belowThreshold.getByText('10% Against · 10% veto threshold (not reached)', { exact: true })
  ).toBeVisible()
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  )
  expect(overflow).toBe(0)
})
