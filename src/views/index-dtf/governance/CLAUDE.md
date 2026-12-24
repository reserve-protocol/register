# Governance View — Agent Guide

Self-contained context for changing this view. Mock mechanics live in
`e2e/CLAUDE.md` (cookbook); architecture in `docs/wiki/domains/e2e.md`;
protocol semantics in `docs/wiki/index-protocol.md` (roles, timelocks) and
`docs/wiki/sdk.md` (all governance data flows through the SDK — read before
touching hooks/updaters here).

## What this view is

Proposal list + detail, voting, proposing (basket/whitelist/fee changes via
owner/trading/vote-lock governors), queue/execute through the timelock, and
delegation. Display proposal state is DERIVED client-side by the SDK
(`votingState.state`) from raw subgraph state + vote tallies + the clock —
it is NOT the raw subgraph `state` field. That derivation is why tests pin
time.

## Did a diff here — which test?

| You changed | Run / extend |
|---|---|
| Proposal list, filters, pagination | `e2e/tests/smoke/governance.spec.ts` |
| Ungoverned DTFs (`components/ungoverned/`, shared with Overview and Settings: an address without a governor owns the DTF; this page renders only the notice, except when the DTF has a vote-lock vault, because holders unlock here. Deprecated DTFs have no owner and no governor but keep a vault, so they get no notice) | `e2e/tests/index-dtf/governance/ungoverned.spec.ts` + `components/ungoverned/tests/atoms.test.ts` |
| Proposal detail, state banners/CTAs | `e2e/tests/flows/governance-states.spec.ts` |
| Vote UI/submission | `e2e/tests/flows/governance-vote.spec.ts` + `flows/failures-governance.spec.ts` (reject/revert) + `index-dtf/governance/vote-modal-long-title.spec.ts` (modal layout) |
| Propose flow — DAO settings | `e2e/tests/flows/governance-propose.spec.ts` |
| Upgrade-banner metadata | `e2e/tests/index-dtf/governance/upgrade-proposal-details.spec.ts` (desktop/mobile: prefilled title + body, blank RFC, explicit submit, cancellation/reset, exact calldata, rejected-signature retry). All banner CTAs use `upgrade-banners/upgrade-proposal-button.tsx`; proposal numbering/dedupe must parse the Markdown title and still accept historical plain descriptions. |
| Propose flow — fees (dtf-settings) | `e2e/tests/flows/governance-propose-dtf-settings.spec.ts` (fee calldata round-trip; Folio 6.0 TVL fee + trade allowlist submit as 6.0 setters, seeded by `seedFolioV6`) + `propose-dtf-settings/tests/settings-version-gate.test.ts` (no calldata while pending or for unknown versions) + `tests/settings-v6.test.ts` (6.0 setters, immutable table preserved, lone recipient = 1e18, SDK rejects block instead of throwing, v6 optimistic selectors) + Base fork lane `e2e/fork/tests/settings-v6.fork.spec.ts` (executed on MIDAS after the upgrade lane) |
| Propose flow — basket | `e2e/tests/flows/governance-propose-basket.spec.ts` (form + guards; full submit blocked on golden `startRebalance` fixture) + `basket/utils/tests/{start-rebalance-calldata,rebalance-deadline}.test.ts` (v6 nonce/deadline encoding, deadline policy) + Base fork lane `e2e/fork/tests/basket-v6.fork.spec.ts` (6.0 proposal → vote → execute on MIDAS; enforced allowlist blocks a non-listed token) |
| Propose flow — basket-settings (trading-gov params) | `e2e/tests/flows/governance-propose-basket-settings.spec.ts` (setVotingPeriod round-trip; phantom-threshold single-action + untouched-form-disabled regressions, live since E1) |
| Proposal description markdown/XSS rendering | `e2e/tests/flows/governance-description-render.spec.ts` |
| Address hovercard (shared `src/components/governance/address-hovercard/`, also used by Yield governance through `dtfType="yield"`: on "Proposed by", proposal list rows, delegates table, votes list). Track record from Reserve API `/v1/portfolio/{address}/governance` (no SDK read filters by address), roles from `indexDTFAtom`, voting power from `useIndexDtfVoterState`, Safe tag from `getThreshold()`. List rows are a `div` with an overlay link so the proposer trigger can be a real button. The API caches a profile for up to 3 minutes, so the proposal surfaces pass `eventAt` (the proposal creation time) and a proposal younger than 10 minutes reads with `?fresh=true` (`needsFreshRead`). The read starts on pointer enter, before the 200 ms open delay. A list wrapped in `AddressHovercardGroup` (proposal lists, delegate tables) also reads its other addresses with one `/v1/governance/accounts` call on the first hover and seeds each address's query; the hovered address keeps its own read so its card is never slower than without the group. Voting power and the Safe check still load when the card opens. In e2e the batch mock answers what each address's single route would | `index-dtf/governance/address-hovercard.spec.ts` (desktop + `@mobile`) + `src/components/governance/address-hovercard/tests/address-profile.test.ts` (Index and Yield roles, own vs delegated split, this-DTF pick, fresh-read rule) + `tests/use-governance-account.test.ts` (batch pages, preload calls and seeding) + `yield-dtf/governance/address-hovercard.spec.ts` |
| Proposer cancel (standard PENDING; optimistic PENDING/ACTIVE/SUCCEEDED, proposer address matched case-insensitively) | `e2e/tests/index-dtf/governance/proposer-cancel.spec.ts` (desktop/mobile visibility, confirmation, exact governor calldata, rejection/revert); existing queued guardian cancel remains in `flows/governance-permissions.spec.ts` |
| Queue/execute CTAs | `e2e/tests/flows/governance-queue-execute.spec.ts` + `flows/failures-governance.spec.ts` |
| Vote-lock 1.1.0 upgrade (`upgrade-banners/propose-vote-lock-upgrade.tsx` + `vote-lock-upgrade.ts`: vlRSR singletons only (`VLRSR_SINGLETON`), vault, governor and timelock on 1.0.0 and the vault's version registry latest = live 1.1.0 → one `propose` to the vote-lock DAO with three `upgradeToAndCall`, impls read from the registry; detail page decodes them in `proposal-preview/vote-lock-upgrade-preview.tsx` because the SDK contract map has no UUPS entries) | `upgrade-banners/tests/vote-lock-upgrade.test.ts` (eligibility incl. vlRSR-only, exact encoding, decoder, live-proposal dedupe) + `e2e/tests/index-dtf/governance/vote-lock-upgrade-preview.spec.ts` (decoded card, registered vs unregistered implementation) |
| DTF governance 1.1.0 upgrade (`upgrade-banners/propose-folio-governance-upgrade.tsx` + `vote-lock-upgrade.ts`: active single-governor DTFs on a vlRSR singleton (AI DTFs, MAG7); shows only after the singleton runs 1.1.0, because the 1.1.0 governor reads the vault's average votes; one `propose` to the DTF governor with `upgradeToAndCall` on its governor and timelock, both with `initializeVersionRegistry`; the detail card titles it "Governance upgrade") | `upgrade-banners/tests/vote-lock-upgrade.test.ts` (eligibility, encoding, separate proposal numbering) + `vote-lock-upgrade-preview.spec.ts` (decoded card) + the fork lane `e2e/fork/tests/folio-governance-upgrade.fork.spec.ts` (POWER on BSC: propose from the banner, execute, governor accepts a new proposal) |
| Governance migration (upgradeFolio banner, legacy-vault retire banner; the holder migration card + stepper is the shared `src/components/vote-lock/migration/` module, mounted on Governance, Overview and Portfolio through `components/vote-lock-migration/index.tsx`; the pre-upgrade "lock in the new vault" card is `components/vote-lock-migration/upcoming-vote-lock.tsx`, gated by the same eligibility as the upgrade banner) | `components/vote-lock-migration/tests/*.test.ts` (eligibility, old-vault discovery) + `src/components/vote-lock/migration/tests/*` (steps, delegate choice, lock amount, resumable record) + the fork lane `e2e/fork/tests/optimistic-governance-upgrade.fork.spec.ts` (LCAP, ABX and OPEN: pre-upgrade lock, full UI flow on real contracts, reload mid-flow, Portfolio surface) |
| Folio 6.0.0 upgrade banner (`upgrade-banners/propose-v6-upgrade.tsx` + `v6-upgrade.ts`: 5.0.0 only, registered + live 6.0.0 via the ProxyAdmin's version registry, standard `propose` with the SDK's spell calls, legacy hidden while the governance migration is pending, optimistic blocked without a selector registry, hidden while a live proposal under any description casts the spell for this Folio: the calls come from the SDK proposal detail) | `upgrade-banners/tests/v6-upgrade.test.ts` (eligibility + exact call encoding for both topologies + live spell-cast dedupe) + `e2e/tests/index-dtf/governance/v6-upgrade-preview.spec.ts` (proposal detail names each call in order) + the Base fork lane `e2e/fork/tests/upgrade-v6.fork.spec.ts` (MIDAS optimistic, ABX legacy, executed on the fork) |
| Chain/version-gated behavior | `e2e/tests/flows/governance-multichain.spec.ts` (bsc v5 + mainnet v4) + `flows/governance-writes-v4.spec.ts` (v4 castVote/queue/execute calldata) |
| Delegation UI | `e2e/tests/smoke/governance.spec.ts` (delegates section) + `flows/vote-lock-drawer.spec.ts` (vault target and calldata, desktop/mobile) + `src/components/vote-lock/components/tests/drawer-vault-target.test.tsx` (stale vault/chain guards, normal/fast delegation, explicit legacy unlock preserved) + `current-dtf-vault-state.test.tsx` (DTF atom on a replaced vault with the state of the current vault: no write, DTF refetch) + `external-vault-state.test.tsx` |
| Vote-lock card (claiming label, exchange rate) or drawer (lock/unlock quotes, redeem tx) | `e2e/tests/flows/vote-lock-drawer.spec.ts` + `governance/photon-featured.spec.ts` (card renders on the self-appreciating fixture) |
| Anything in hooks/updaters/atoms here | all of the above: `pnpm exec playwright test --project=full e2e/tests/flows/governance-*.spec.ts` + smoke |

Quick loop: `pnpm exec playwright test e2e/tests/smoke/governance.spec.ts`
(seconds), full governance flows (~15s).

## How to mock governance states

The pinned proposal is `PROPOSAL_ID` on base/lcap (captured snapshot;
`loadEnrichedProposal(id)` returns it with the `governance` sub-object the SDK
mapper dereferences — serve proposals ONLY through it or the list breaks).

- **Lifecycle state**: combine `freezeTime` relative to the proposal's
  `voteStart`/`voteEnd` (`proposalTime` helper) with a
  `overrides.subgraph({ operationName: 'GetIndexDtfProposal' }, overlay)` that
  mutates exactly the fields the SDK derivation reads. Existing patterns:
  PENDING (raw PENDING + clock before voteStart), DEFEATED (clock after
  voteEnd + against > for), QUORUM_NOT_REACHED (for wins, misses
  `quorumVotes`), EXECUTED (raw state + execution fields) in
  `governance-states.spec.ts`; ACTIVE (clock inside the vote window) in
  `governance-vote.spec.ts`; QUEUED (raw state + eta) in
  `governance-queue-execute.spec.ts`.
- **Voting power**: `getVotes`/`getPastVotes` answer 100k votes for any
  address by default (central baseline in `e2e/helpers/rpc.ts`). Zero-power
  states need a per-test `overrides.ethCall` with the exact calldata.
- **Vote/propose/queue/execute writes**: wallet fixture + `txLog`; decode and
  assert args (`castVote(proposalId, support)`, propose calldatas, timelock
  operation hashes). Post-tx UI: swap the subgraph override, pump
  `advanceTime`.
- **Governor version gates**: base/lcap + bsc/cmc20 are v5, mainnet/open is
  v4 — write-ABI selection is version-gated, so exercise both when touching
  write paths.

## Edge cases to keep covered (or consciously skip)

- Disconnected visitor: states + CTAs render without a wallet (states spec
  runs disconnected on purpose).
- Voting with zero power / after voteEnd (CTA must not submit; txLog empty).
- Proposal list empty state (DTF with no proposals) vs list slicing
  ("Show all" beyond `DEFAULT_PAGE_SIZE = 10`).
- Rejected/reverted tx — COVERED for vote, queue, AND execute in
  `failures-governance.spec.ts` (recovery, no false state, staged data hidden).
- Multi-governor DTFs: owner vs trading vs vote-lock governance routes to
  different governor addresses — assert the tx `to`, not just success.
- Timelock delay between queue and execute (frozen clock must cross `eta`).
- Multichain: COVERED for list + PENDING/DEFEATED/EXECUTED states + chain-
  correct explorer hosts on bsc/cmc20 (v5) and mainnet/open (v4). v4/v5
  WRITE-ABI gates on mainnet now COVERED (`governance-writes-v4.spec.ts`:
  castVote/queue/execute — v4 uses standard OZ selectors, decodes correctly).
  Still open: rebalance-preview price path on non-lcap chains (central price
  mock only knows current-basket tokens).
- Description XSS (`governance-description-render.spec.ts`): `<script>` inert,
  `onerror`/`javascript:` neutralized, control markdown renders. The historical
  raw-`<iframe>` hole is FIXED (S3): one shared allowlist-sanitized renderer
  (`src/components/governance/proposal-md-description.tsx` — the two legacy
  unsanitized copies were deleted); iframe/object/embed are stripped, with a
  live regression test that also trips on any src egress.
- Validation: zod form bounds (fee min/max etc.) are bypassed on localhost/dev
  (`shouldBypassFormValidation`) but NOT in e2e — the harness Vite server sets
  `VITE_E2E`, which pins the bypass off, so bounds are assertable
  (`index-dtf/governance/fee-bounds.spec.ts`).

## Traps

- `proposalThreshold` is a placeholder (0.1%) while `proposalThresholdExact` is false: the indexer cannot read the ratio until the vault has one token of vote supply. Read it through `getCurrentProposalThreshold` (`propose/shared/utils/governance.ts`): stats and settings show "—", the settings forms leave the field empty and only propose a threshold the user enters.
- Proposer cancellation uses the SDK `prepareIndexDtfGovernorCancelProposal` (governor `cancel(targets, values, calldatas, descriptionHash)`), not the guardian-only `useIndexDtfCancelProposalCall` (timelock `cancel(id)`). Gate standard proposals to PENDING and optimistic proposals to PENDING/ACTIVE/SUCCEEDED; simulation remains authoritative, especially on legacy governors. Keep the existing queued guardian action separate.

- Vote-lock migration keeps the holder's delegate (existing vlRSR delegation wins, then the old vault's `delegates`, then self) and resumes from a per-viewer `localStorage` record whose redeem receipt is re-read on load; zero old shares alone never means done.
- Governance migration: after `upgradeFolio` the subgraph moves `stToken` to the vlRSR singleton; the old vault survives only behind `roles.admin.legacyGovernances` (`getOldVoteLocks` reads both). The retire banner skips `UNUSED_DEPLOY_VAULTS` (`migration-proposals.ts`): the deploy vaults of MAG7 and the AI DTFs only hold the deployer's seed stake, so only that wallet saw the banner. The retire banner's "still governed" list is the on-chain admin role, not the subgraph; the banner stays hidden while the page's own DTF is on that list, so it follows the upgrade banner instead of showing next to it. Only active DTFs get the upgrade and retire banners (`indexDTFStatusAtom`); deprecated DTFs never migrate. Only RSR vote-lock vaults take part: the upgrade banner, the retire banner and the migration CTA all hide for a non-RSR vault (vlPMF, vlVIRTUAL…), whose holders would redeem a token vlRSR cannot take. Exception: `getGovernanceUpgradeTarget` routes OPEN (`GovernanceSpell_10_21_2026` into vlSQUILL) and ABX (the shared spell into vlALTT) into their own successor vaults with `newFeeRecipient` 0, so the spell moves the old vault's fee share straight to the new vault. The retire banner uses the DTF's target spell and token, and `getMigrationVault` sends each retired vault's holders to vlRSR or to that DTF's own vault; the card and modal read the token and vault symbols on-chain and keep the shared-vlRSR copy only for vlRSR.
- Vote-lock drawer: the vault (`indexDTFAtom`, read once per session) and the account state (`useIndexDtfVoteLockState`, its own `getDtf` on each refetch) are separate reads, so a tab open across the vault change shows the new vault's balance on the old vault. `useVoteLockDrawer` drops state whose `stToken`/`account` differ from the drawer and `CurrentDtfVoteLock` refetches the DTF; keep both.

- The auctions subgraph query is misnamed `getGovernanceStats` in
  `use-rebalance-auctions.ts` — body-matched in the mock BEFORE the real
  governance branch. Renaming it requires updating `e2e/helpers/subgraph.ts`.
- Vote weights come from RPC (`getVotes`), proposals/history from the
  subgraph. Don't "fix" a test by moving live state into the subgraph mock.
- Self-appreciating vote-lock vaults (catalog: `SELF_APPRECIATING_VOTE_LOCK_VAULTS`
  in `src/utils/constants.ts`; bsc/photon's vlRSR is one): the card fires an
  account-less `previewRedeem(1 share)` on page load. The central mock answers
  identity-rate (1:1) defaults for vault `previewRedeem`/`convertToAssets`/
  `balanceOf`; specs asserting a real rate override per-address (see
  `flows/vote-lock-drawer.spec.ts`). The unlock tx is `redeem(shares)` for ALL
  vaults — assert decoded share args, not asset amounts.
- Proposal titles can be address-length with nothing to wrap on. The vote modal
  is a fixed 420px box, so its title needs `[overflow-wrap:anywhere]` — plain
  `break-words` does not shrink a flex item's min-content width, and the
  overflow pushes the checkboxes and separators outside the dialog.
- Folio 6.0 settings: every call whose signature changed in 6.0
  (`setMaxAuctionLength`, two-table `setFeeRecipients`, `setFolioSelfFee`,
  allowlist) goes through the SDK `prepareIndexDtf*` primitives inside
  `prepareCalldata` (an SDK rejection blocks the proposal, it must never throw
  out of the atom — that unmounts the page). Setters identical across versions
  keep the local encoders so v4/v5 bytes don't move. `setFeeRecipients` on 6.0
  must hand back the RPC-read immutable table unchanged; the mutable shares are
  scaled into what it leaves, and the form shows them relative to that share.
  Optimistic actions come from `optimisticActionsAtom` (6.0 selectors on 6.0, plus the 6.0-only holder share and trade allowlist setters; the deploy wizard uses the same list).
- Folio 6.0 basket proposals: `startRebalance` carries `getRebalanceNonce()+1`
  and a deadline anchored at confirmation (`rebalance-deadline.ts`: trading
  governor lifecycle, plus the late-quorum extension, plus the veto window on
  optimistic governors because a veto restarts it as a standard vote, plus 1
  week). A competing rebalance
  started first makes the proposal revert at execution; don't "repair" nonce or
  deadline after submission.
- ERC-6372 `clock()` is mocked (timestamp mode); governor deadline math
  breaks silently if a new read bypasses the frozen clock.
- Threshold change-detection MUST go through the shared
  `isProposalThresholdChanged` (percentage basis on both sides — all three
  settings updaters use it). The historical bug (E1, fixed): comparing the
  already-percentage form field against `raw / 1e18` never matched, so every
  basket-settings proposal appended a phantom `setProposalThreshold` calldata
  and the empty-change guard never tripped. Don't reintroduce a raw-basis
  comparison; the two e2e regressions in the basket-settings spec pin it.
- Wallet-connected MAINNET specs need mainnet ZAP_TOKENS `balanceOf` +
  `/current/prices` seeding — the central mock only seeds base/bsc, so a
  connected mainnet spec fails teardown without per-test `overrides.ethCall`/
  `overrides.api` (promote to `rpc.ts`/`api.ts` when mainnet writes grow).

Engineer review is required for behavior changes here (repo stop-condition
surface) — tests passing is not sign-off.
