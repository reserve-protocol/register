import { REGISTRY, YIELD_REGISTRY } from './registry'

const SHARED_FILES = [
  'shared/discover-dtfs.json',
  'shared/protocol-metrics.json',
  'shared/uglycash-daily.json',
  'shared/uglycash-monthly.json',
  'shared/uglycash-onchain-balance.json',
] as const

const DTF_FILES = [
  'chain-state.json',
  'current-price.json',
  'dtf.json',
  'exposure.json',
  'folio-manager.json',
  'governance.json',
  'historical-price.json',
  'rebalances.json',
  'token-prices.json',
  'transfer-events.json',
] as const

// Yield-DTF (RToken) fixtures — captured by scripts/capture-yield.ts (separate
// from the index full capture). The eth_call record/replay map + the yield
// subgraph request log per fixture.
const YIELD_DTF_FILES = ['rtoken-chain-state.json', 'yield-graph.json'] as const

export function yieldSnapshotPaths(): string[] {
  return YIELD_REGISTRY.flatMap((dtf) =>
    YIELD_DTF_FILES.map((filename) => `${dtf.snapshotDir}/${filename}`)
  )
}

export const PINNED_PROPOSALS = [
  {
    snapshotDir: 'base/lcap',
    proposalId:
      '111337429388977163548785296806473337490511918976677753366781905746718791330309',
  },
  // OPEN's v4 governor proposals: the newest-ten list now holds only its optimistic-governor proposals.
  {
    snapshotDir: 'mainnet/open',
    proposalId:
      '24772461670023241142033256853129160570492938116134050825294045193599788460182',
  },
  {
    snapshotDir: 'mainnet/open',
    proposalId:
      '102380104465757607779355122336829913377375941933675137263679009382933794255161',
  },
] as const

// The zap API cannot construct a sell quote for the deterministic unfunded E2E
// wallet. These characterization fixtures are refreshed deliberately and must
// be preserved (with their own freshness timestamps) during a full capture.
export const PRESERVED_FLOW_FILES = [
  'base/lcap/zap-buy.json',
  'base/lcap/zap-sell.json',
  'base/lcap/zap-buy-highimpact.json',
  'base/lcap/zap-buy-insufficient.json',
  'base/lcap/zap-error.json',
] as const

export function requiredSnapshotPaths(): string[] {
  return [
    ...SHARED_FILES,
    ...REGISTRY.flatMap((dtf) =>
      DTF_FILES.map((filename) => `${dtf.snapshotDir}/${filename}`)
    ),
    ...PINNED_PROPOSALS.map(
      ({ snapshotDir, proposalId }) => `${snapshotDir}/proposals/${proposalId}.json`
    ),
    ...PRESERVED_FLOW_FILES,
    ...yieldSnapshotPaths(),
  ]
}
