import { test, expect } from '../../../harness'
import type { DtfHarness } from '../../../harness'
import type { MockOverrides } from '../../../helpers/overrides'
import { REGISTRY } from '../../../helpers/registry'
import { loadSnapshot } from '../../../helpers/snapshots'
import { zeroAddress } from 'viem'

const cmc20 = REGISTRY.find((d) => d.slug === 'cmc20')!
const { dtf: snapshot } = loadSnapshot<{
  dtf: { deployer: string; auctionLaunchers: string[]; stToken: object }
}>(`${cmc20.snapshotDir}/dtf.json`)
const owner = snapshot.deployer
const manager = snapshot.auctionLaunchers[0]

const shortAddress = (address: string) => new RegExp(address.slice(0, 6), 'i')

function seedUngoverned(
  overrides: MockOverrides,
  roles: Record<string, unknown> = {}
) {
  overrides.subgraph(
    { operationName: 'GetIndexDTF' },
    {
      dtf: {
        ...snapshot,
        tvlFee: '0',
        annualizedTvlFee: '0',
        ownerAddress: owner,
        admins: [owner],
        ownerGovernance: null,
        legacyAdminGovernances: [],
        tradingGovernance: null,
        auctionApprovers: [manager],
        auctionLaunchers: [manager],
        stToken: null,
        ...roles,
      },
    }
  )
}

async function gotoWhileLoading(harness: DtfHarness, path: string) {
  const hold = harness.mock.hold({
    boundary: 'subgraph',
    operationName: 'GetIndexDTF',
  })
  await harness.goto(cmc20, path)
  await expect.poll(() => hold.hits, { timeout: 10_000 }).toBeGreaterThan(0)

  return hold
}

test('ungoverned overview: badge, notice and zero TVL fee @smoke @mobile', async ({
  harness,
  overrides,
}) => {
  const page = harness.page
  seedUngoverned(overrides)
  const hold = await gotoWhileLoading(harness, 'overview')

  await expect(page.getByTestId('overview-name-skeleton').first()).toBeVisible()
  await expect(page.getByTestId('overview-ungoverned')).toHaveCount(0)
  await expect(page.getByTestId('overview-owner-controlled-badge')).toHaveCount(0)
  hold.release()

  await expect(page.getByTestId('overview-owner-controlled-badge')).toBeVisible({
    timeout: 15_000,
  })
  await expect(page.getByTestId('overview-ungoverned')).toBeVisible()
  await expect(
    page.getByTestId('overview-tvl-fee').locator('visible=true')
  ).toHaveText('0%')
})

test('ungoverned settings: notice, owner and rebalance manager @smoke @mobile', async ({
  harness,
  overrides,
}) => {
  const page = harness.page
  seedUngoverned(overrides)
  const hold = await gotoWhileLoading(harness, 'settings')

  await expect(page.getByTestId('settings-roles-skeleton').first()).toBeVisible()
  await expect(page.getByTestId('settings-ungoverned')).toHaveCount(0)
  hold.release()

  await expect(page.getByTestId('settings-ungoverned')).toBeVisible({
    timeout: 15_000,
  })
  await expect(page.getByTestId('settings-owner')).toContainText(
    shortAddress(owner)
  )
  await expect(page.getByTestId('settings-rebalance-manager')).toContainText(
    shortAddress(manager)
  )
})

test('ungoverned governance: explains instead of loading forever @smoke @mobile', async ({
  harness,
  overrides,
}) => {
  const page = harness.page
  seedUngoverned(overrides)
  const hold = await gotoWhileLoading(harness, 'governance')

  await expect(page.getByTestId('governance-list-skeleton').first()).toBeVisible()
  await expect(page.getByTestId('governance-ungoverned')).toHaveCount(0)
  hold.release()

  await expect(page.getByTestId('governance-ungoverned')).toBeVisible({
    timeout: 15_000,
  })
  await expect(page.getByTestId('governance-list-skeleton')).toHaveCount(0)
  await expect(page.getByTestId('governance-proposals')).toHaveCount(0)
})

test('owner-controlled DTF with a vault: keeps the vote-lock card @smoke', async ({
  harness,
  overrides,
}) => {
  const page = harness.page
  seedUngoverned(overrides, { stToken: snapshot.stToken })
  await harness.goto(cmc20, 'governance')

  await expect(page.getByTestId('vote-lock-open-btn')).toBeVisible({
    timeout: 15_000,
  })
  await expect(page.getByTestId('governance-ungoverned')).toHaveCount(0)
})

test('ownerless DTF with a vault: keeps the vote-lock card, no notice @smoke', async ({
  harness,
  overrides,
}) => {
  const page = harness.page
  seedUngoverned(overrides, {
    ownerAddress: zeroAddress,
    admins: [],
    auctionApprovers: [],
    auctionLaunchers: [],
    stToken: snapshot.stToken,
  })
  await harness.goto(cmc20, 'governance')

  await expect(page.getByTestId('vote-lock-open-btn')).toBeVisible({
    timeout: 15_000,
  })
  await expect(page.getByTestId('governance-ungoverned')).toHaveCount(0)

  await harness.goto(cmc20, 'overview')
  await expect(page.getByTestId('overview-dtf-name')).toBeVisible({
    timeout: 15_000,
  })
  await expect(page.getByTestId('overview-ungoverned')).toHaveCount(0)
  await expect(page.getByTestId('overview-owner-controlled-badge')).toHaveCount(0)
})

test('governed DTF: no ungoverned notice @smoke', async ({ harness }) => {
  const page = harness.page
  await harness.goto(cmc20, 'settings')

  await expect(page.locator('#non-basket-governance')).toBeVisible({
    timeout: 15_000,
  })
  await expect(page.getByTestId('settings-ungoverned')).toHaveCount(0)
  await expect(page.getByTestId('settings-owner')).toHaveCount(0)
})
