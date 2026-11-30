import TokenLogo from '@/components/token-logo'
import { Button } from '@/components/ui/button'
import { lockCheckboxAtom, stakingInputAtom, type StTokenExtended } from '../atoms'
import { ExternalVoteLockDrawer } from '../external-vote-lock-drawer'
import { useReadContracts } from '@/hooks/use-read-contracts'
import { trackClick } from '@/hooks/useTrackPage'
import { useWalletModal } from '@/hooks/use-wallet-modal'
import { cn } from '@/lib/utils'
import { Trans, useLingui } from '@lingui/react/macro'
import { useResetAtom } from 'jotai/utils'
import { ArrowRight, TriangleAlert } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { erc20Abi } from 'viem'
import { MigrationModal } from './migration-modal'
import { useMigrationFlow } from './use-migration-flow'
import type { VoteLockMigration } from './use-vote-lock-migrations'

type Layout = 'card' | 'banner'

const Shell = ({
  layout,
  badge,
  title,
  description,
  action,
  className,
}: {
  layout: Layout
  badge: ReactNode
  title: ReactNode
  description: ReactNode
  action?: ReactNode
  className?: string
}) => {
  const { t } = useLingui()
  const isBanner = layout === 'banner'
  return (
    <section
      data-testid="vote-lock-migration-card"
      aria-label={t`Vote-lock migration`}
      className={cn(
        'rounded-3xl',
        isBanner
          ? 'border border-warning/20 bg-warning/10 p-4 sm:flex sm:items-center sm:gap-6 sm:p-6'
          : 'bg-background p-2',
        className
      )}
    >
      <div className={cn('min-w-0', isBanner ? 'sm:flex-1' : 'p-4 pb-6')}>
        <div className={isBanner ? 'mb-3' : 'mb-10'}>{badge}</div>
        <h2 className="text-xl font-semibold leading-snug text-foreground">{title}</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-legend">{description}</p>
      </div>
      {action && (
        <div className={isBanner ? 'mt-4 sm:mt-0 sm:min-w-44 sm:self-end' : undefined}>{action}</div>
      )}
    </section>
  )
}

const WarningBadge = ({ children, icon = true }: { children: ReactNode; icon?: boolean }) => (
  <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-3 text-sm font-medium text-warning">
    {icon && <TriangleAlert size={16} className="text-warning" />}
    {children}
  </span>
)

const CtaButton = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <Button data-testid="vote-lock-migration-cta" className="h-12 w-full gap-2 rounded-xl" onClick={onClick}>
    {children}
    <ArrowRight size={17} strokeWidth={1.75} />
  </Button>
)

export const MigrationCard = ({
  migration,
  page,
  layout = 'card',
  context = 'dtf',
  className,
  open: controlledOpen,
  onOpenChange,
}: {
  migration: VoteLockMigration
  page: string
  layout?: Layout
  // Portfolio has no DTF in scope, so the copy names the old vault instead.
  context?: 'dtf' | 'vault'
  className?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) => {
  const [internalOpen, setInternalOpen] = useState(false)
  const [lockOpen, setLockOpen] = useState(false)
  const resetInput = useResetAtom(stakingInputAtom)
  const resetCheckbox = useResetAtom(lockCheckboxAtom)
  const open = controlledOpen ?? internalOpen
  const setOpen = onOpenChange ?? setInternalOpen
  const flow = useMigrationFlow(migration)
  const symbol = migration.underlyingSymbol || 'RSR'
  const vault = migration.newSymbol || 'vlRSR'
  const track = (cta: string) =>
    trackClick(page, cta, migration.oldVoteLock, migration.oldSymbol, migration.chainId)

  const isComplete = flow.step === 'done'
  const isPending = flow.isConfirming
  const { chainId, newVoteLock, underlying } = migration
  const { data } = useReadContracts({
    contracts: [
      { address: newVoteLock, chainId, abi: erc20Abi, functionName: 'decimals' },
      { address: underlying, chainId, abi: erc20Abi, functionName: 'decimals' },
    ],
    query: { enabled: isComplete && !flow.record.acknowledged },
  })
  const [vaultDecimals, underlyingDecimals] = data?.map(({ result }) => result) ?? []
  const stToken: StTokenExtended | undefined =
    vaultDecimals !== undefined && underlyingDecimals !== undefined ? {
      id: newVoteLock,
      chainId: chainId as StTokenExtended['chainId'],
      token: { address: newVoteLock, name: vault, symbol: vault, decimals: vaultDecimals },
      underlying: { address: underlying, name: symbol, symbol, decimals: underlyingDecimals },
      governance: { isOptimistic: true },
    } : undefined

  if (flow.record.acknowledged && !open && !lockOpen) return null

  const lockAction = (
    <Button
      data-testid="vote-lock-migration-lock"
      variant="link"
      className="min-h-11 w-full"
      disabled={!stToken || flow.isLoadingDelegate}
      onClick={() => {
        if (!stToken) return
        trackClick(page, 'vote_lock_migration_lock_open', newVoteLock, vault, chainId)
        resetInput()
        resetCheckbox()
        setOpen(false)
        setLockOpen(true)
      }}
    >
      <Trans>Lock in {vault}</Trans>
    </Button>
  )

  const card = isComplete ? (
    <Shell
      layout={layout}
      className={className}
      badge={
        <TokenLogo
          size="xl"
          symbol={vault}
          address={migration.newVoteLock}
          underlyingAddress={migration.underlying}
          chain={migration.chainId}
        />
      }
      title={<Trans>Redemption complete</Trans>}
      description={<Trans>{symbol} was returned to your wallet.</Trans>}
      action={
        <>
          {lockAction}
          <Button
            data-testid="vote-lock-migration-dismiss"
            variant="outline"
            className="h-12 w-full rounded-xl"
            onClick={flow.acknowledge}
          >
            <Trans>Done</Trans>
          </Button>
        </>
      }
    />
  ) : (
    <Shell
      layout={layout}
      className={className}
      badge={
        <WarningBadge>
          <Trans>Action needed</Trans>
        </WarningBadge>
      }
      title={
        isPending ? (
          <Trans>Your {symbol} transaction is confirming</Trans>
        ) : (
          <Trans>Redeem your old vote-lock</Trans>
        )
      }
      description={
        isPending ? (
          <Trans>Your transaction was submitted. Check its status before taking another action.</Trans>
        ) : context === 'vault' ? (
          <Trans>
            This wallet still holds an old {migration.oldSymbol} vote-lock. You can't vote or earn rewards
            with it anymore. Redeem its shares to return {symbol} to your wallet.
          </Trans>
        ) : (
          <Trans>
            This wallet still holds an old vote-lock for this DTF. You can't vote or earn rewards with it
            anymore. Redeem its shares to return {symbol} to your wallet.
          </Trans>
        )
      }
      action={
        <CtaButton
          onClick={() => {
            track('vote_lock_migration_open')
            setOpen(true)
          }}
        >
          {isPending ? (
            <Trans>View progress</Trans>
          ) : (
            <Trans>Redeem old vote-lock</Trans>
          )}
        </CtaButton>
      }
    />
  )

  return (
    <>
      {card}
      <MigrationModal
        migration={migration}
        flow={flow}
        open={open}
        onOpenChange={setOpen}
        onTrack={track}
        lockAction={lockAction}
      />
      {lockOpen && stToken && (
        <ExternalVoteLockDrawer
          stToken={stToken}
          fallbackDelegate={flow.delegatee}
          open={lockOpen}
          onOpenChange={setLockOpen}
        />
      )}
    </>
  )
}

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
