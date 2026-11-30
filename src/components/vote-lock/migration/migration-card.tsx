import TokenLogo from '@/components/token-logo'
import { Button } from '@/components/ui/button'
import { TransactionButtonContainer } from '@/components/ui/transaction'
import { useReadContracts } from '@/hooks/use-read-contracts'
import { trackClick } from '@/hooks/useTrackPage'
import { useWalletModal } from '@/hooks/use-wallet-modal'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/utils'
import { ExplorerDataType, getExplorerLink } from '@/utils/getExplorerLink'
import { Trans, useLingui } from '@lingui/react/macro'
import { useResetAtom } from 'jotai/utils'
import { ArrowRight, ArrowUpRight, LoaderCircle, TriangleAlert, X } from 'lucide-react'
import { forwardRef, useRef, useState, type ReactNode } from 'react'
import { erc20Abi, formatUnits } from 'viem'
import { useReadContract } from 'wagmi'
import { lockCheckboxAtom, stakingInputAtom, type StTokenExtended } from '../atoms'
import { ExternalVoteLockDrawer } from '../external-vote-lock-drawer'
import { useMigrationFlow } from './use-migration-flow'
import type { VoteLockMigration } from './use-vote-lock-migrations'

type Layout = 'card' | 'banner'

// Legacy vaults and RSR both use 18 decimals.
const formatAmount = (value: bigint) => formatCurrency(Number(formatUnits(value, 18)))

const Shell = forwardRef<
  HTMLElement,
  {
    layout: Layout
    badge: ReactNode
    title: ReactNode
    description: ReactNode
    detail?: ReactNode
    action?: ReactNode
    onDismiss?: () => void
    className?: string
  }
>(({ layout, badge, title, description, detail, action, onDismiss, className }, ref) => {
  const { t } = useLingui()
  const isBanner = layout === 'banner'
  return (
    <section
      ref={ref}
      data-testid="vote-lock-migration-card"
      aria-label={t`Vote-lock migration`}
      className={cn(
        'relative rounded-3xl',
        isBanner
          ? 'border border-warning/20 bg-warning/10 p-4 sm:flex sm:items-center sm:gap-6 sm:p-6'
          : 'bg-background p-2',
        className
      )}
    >
      {onDismiss && (
        <Button
          data-testid="vote-lock-migration-dismiss"
          variant="ghost"
          size="icon"
          aria-label={t`Dismiss`}
          className="absolute right-3 top-3 size-11 rounded-full text-legend"
          onClick={onDismiss}
        >
          <X size={18} />
        </Button>
      )}
      <div className={cn('min-w-0', isBanner ? 'sm:flex-1' : 'p-4 pb-6')}>
        <div className={isBanner ? 'mb-3' : 'mb-10'}>{badge}</div>
        <h2 className="text-xl font-semibold leading-snug text-foreground">{title}</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-legend">{description}</p>
        {detail}
      </div>
      {action && (
        <div className={isBanner ? 'mt-4 sm:mt-0 sm:min-w-56 sm:self-end' : undefined}>{action}</div>
      )}
    </section>
  )
})
Shell.displayName = 'MigrationShell'

const WarningBadge = ({ children, icon = true }: { children: ReactNode; icon?: boolean }) => (
  <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-3 text-sm font-medium text-warning">
    {icon && <TriangleAlert size={16} className="text-warning" />}
    {children}
  </span>
)

const CtaButton = ({
  onClick,
  disabled,
  loading,
  testId = 'vote-lock-migration-cta',
  children,
}: {
  onClick: () => void
  disabled?: boolean
  loading?: boolean
  testId?: string
  children: ReactNode
}) => (
  <Button
    data-testid={testId}
    className="h-12 w-full gap-2 rounded-xl"
    disabled={disabled || loading}
    onClick={onClick}
  >
    {loading && <LoaderCircle className="animate-spin" size={17} />}
    <span aria-live="polite">{children}</span>
    {!loading && <ArrowRight size={17} strokeWidth={1.75} />}
  </Button>
)

export const MigrationCard = forwardRef<
  HTMLElement,
  {
    migration: VoteLockMigration
    page: string
    layout?: Layout
    // Portfolio has no DTF in scope, so the copy names the old vault instead.
    context?: 'dtf' | 'vault'
    className?: string
  }
>(({ migration, page, layout = 'card', context = 'dtf', className }, ref) => {
  const { t } = useLingui()
  const [lockOpen, setLockOpen] = useState(false)
  const sharesAtOpen = useRef<bigint>()
  const resetInput = useResetAtom(stakingInputAtom)
  const resetCheckbox = useResetAtom(lockCheckboxAtom)
  const flow = useMigrationFlow(migration)
  const { chainId, account, newVoteLock, underlying, oldSymbol } = migration
  const symbol = migration.underlyingSymbol || 'RSR'
  const vault = migration.newSymbol || 'vlRSR'
  const isComplete = flow.step === 'done'
  const track = (cta: string) => trackClick(page, cta, migration.oldVoteLock, oldSymbol, chainId)

  const { data } = useReadContracts({
    contracts: [
      { address: newVoteLock, chainId, abi: erc20Abi, functionName: 'decimals' },
      { address: underlying, chainId, abi: erc20Abi, functionName: 'decimals' },
    ],
    query: { enabled: isComplete },
  })
  const { refetch: refetchNewShares } = useReadContract({
    address: newVoteLock,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: [account],
    chainId,
    query: { enabled: isComplete },
  })
  const [vaultDecimals, underlyingDecimals] = data?.map(({ result }) => result) ?? []
  const stToken: StTokenExtended | undefined =
    vaultDecimals !== undefined && underlyingDecimals !== undefined
      ? {
          id: newVoteLock,
          chainId: chainId as StTokenExtended['chainId'],
          token: { address: newVoteLock, name: vault, symbol: vault, decimals: vaultDecimals },
          underlying: { address: underlying, name: symbol, symbol, decimals: underlyingDecimals },
          governance: { isOptimistic: true },
        }
      : undefined

  if (flow.record.acknowledged && !lockOpen) return null

  const openLock = async () => {
    if (!stToken) return
    track('vote_lock_migration_lock_open')
    sharesAtOpen.current = (await refetchNewShares()).data
    resetInput()
    resetCheckbox()
    setLockOpen(true)
  }

  // A lock from this card ends the migration; an approval alone or a closed drawer keeps the card.
  const closeLock = async (open: boolean) => {
    setLockOpen(open)
    if (open) return
    const before = sharesAtOpen.current
    const { data: after } = await refetchNewShares()
    if (before !== undefined && after !== undefined && after > before) {
      track('vote_lock_migration_locked')
      flow.acknowledge()
    }
  }

  const dismiss = () => {
    track('vote_lock_migration_dismiss')
    flow.acknowledge()
  }

  const hash = flow.record.redeem?.hash
  const txLink = hash && !flow.record.viaSafe && (
    <a
      data-testid="vote-lock-migration-tx"
      href={getExplorerLink(hash, chainId, ExplorerDataType.TRANSACTION)}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm text-legend hover:text-primary hover:underline sm:min-h-0"
    >
      <Trans>View transaction</Trans>
      <ArrowUpRight size={14} aria-hidden="true" />
    </a>
  )

  const busy = flow.isSigning || flow.isConfirming
  const redeemLabel = flow.isSigning
    ? t`Confirm in wallet...`
    : flow.isWaitingForSafe
      ? t`Waiting for your Safe to execute...`
      : flow.isConfirming
        ? t`Confirming transaction...`
        : flow.failed
          ? t`Transaction failed · Retry`
          : flow.rejected
            ? t`Request rejected · Retry`
            : flow.sendFailed
              ? t`Couldn't send the transaction · Retry`
              : t`Redeem old vote-lock`

  const card = isComplete ? (
    <Shell
      ref={ref}
      layout={layout}
      className={className}
      onDismiss={dismiss}
      badge={
        <TokenLogo
          size="xl"
          symbol={vault}
          address={newVoteLock}
          underlyingAddress={underlying}
          chain={chainId}
        />
      }
      title={<Trans>Redemption complete</Trans>}
      description={
        flow.redeemed !== undefined ? (
          <Trans>
            {formatAmount(flow.redeemed)} {symbol} returned to your wallet. Lock it in {vault} to vote and earn
            rewards.
          </Trans>
        ) : (
          <Trans>
            Your {symbol} returned to your wallet. Lock it in {vault} to vote and earn rewards.
          </Trans>
        )
      }
      detail={txLink}
      action={
        <CtaButton
          testId="vote-lock-migration-lock"
          disabled={!stToken || flow.isLoadingDelegate}
          onClick={openLock}
        >
          <Trans>Lock in {vault}</Trans>
        </CtaButton>
      }
    />
  ) : (
    <Shell
      ref={ref}
      layout={layout}
      className={className}
      badge={
        <WarningBadge>
          <Trans>Action needed</Trans>
        </WarningBadge>
      }
      title={
        flow.isConfirming ? (
          <Trans>Your redemption is confirming</Trans>
        ) : (
          <Trans>Redeem your old vote-lock</Trans>
        )
      }
      description={
        context === 'vault' ? (
          <Trans>
            This wallet still holds an old {oldSymbol} vote-lock. You can't vote or earn rewards with it
            anymore. Redeem its shares to return {symbol} to your wallet.
          </Trans>
        ) : (
          <Trans>
            This wallet still holds an old vote-lock for this DTF. You can't vote or earn rewards with it
            anymore. Redeem its shares to return {symbol} to your wallet.
          </Trans>
        )
      }
      detail={
        flow.shares > 0n && (
          <p data-testid="vote-lock-migration-amount" className="mt-3 text-sm tabular-nums text-foreground">
            {flow.estimate !== undefined ? (
              <Trans>
                {formatAmount(flow.shares)} {oldSymbol} · about {formatAmount(flow.estimate)} {symbol}
              </Trans>
            ) : (
              <Trans>
                {formatAmount(flow.shares)} {oldSymbol}
              </Trans>
            )}
          </p>
        )
      }
      action={
        <TransactionButtonContainer chain={chainId}>
          <CtaButton
            disabled={flow.isLoadingDelegate || flow.shares === 0n}
            loading={busy}
            onClick={() => {
              track('vote_lock_migration_redeem')
              flow.submit()
            }}
          >
            {redeemLabel}
          </CtaButton>
          {flow.isWaitingForSafe && (
            <Button
              variant="ghost"
              data-testid="vote-lock-migration-safe-cancel"
              className="mt-1 w-full rounded-xl text-legend"
              onClick={flow.cancelSafePending}
            >
              <Trans>Rejected it in your Safe? Sign again</Trans>
            </Button>
          )}
        </TransactionButtonContainer>
      }
    />
  )

  return (
    <>
      {card}
      {lockOpen && stToken && (
        <ExternalVoteLockDrawer
          stToken={stToken}
          fallbackDelegate={flow.delegatee}
          open={lockOpen}
          onOpenChange={closeLock}
        />
      )}
    </>
  )
})
MigrationCard.displayName = 'MigrationCard'

export const MigrationConnectPrompt = ({
  page,
  vault = 'vlRSR',
  className,
}: {
  page: string
  vault?: string
  className?: string
}) => {
  const { openConnectModal } = useWalletModal()
  return (
    <Shell
      layout="card"
      className={className}
      badge={
        <WarningBadge icon={false}>
          <Trans>Vote-lock upgrade</Trans>
        </WarningBadge>
      }
      title={<Trans>Redeem retired vote-locks</Trans>}
      description={
        <Trans>
          Old vote-locks for this DTF no longer vote or earn rewards. If you already moved yours or only locked
          in {vault}, you're all set. Connect to check this wallet.
        </Trans>
      }
      action={
        <CtaButton
          onClick={() => {
            trackClick(page, 'vote_lock_migration_connect')
            openConnectModal?.()
          }}
        >
          <Trans>Connect to check</Trans>
        </CtaButton>
      }
    />
  )
}
