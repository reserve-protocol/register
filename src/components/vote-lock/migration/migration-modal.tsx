import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { TransactionButtonContainer } from '@/components/ui/transaction'
import { ExplorerDataType, getExplorerLink } from '@/utils/getExplorerLink'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowUpRight, Check, LoaderCircle, X } from 'lucide-react'
import type { ReactNode } from 'react'
import type { MigrationFlow } from './use-migration-flow'
import type { VoteLockMigration } from './use-vote-lock-migrations'

export const MigrationModal = ({ migration, flow, open, onOpenChange, onTrack, lockAction }: {
  migration: VoteLockMigration
  flow: MigrationFlow
  open: boolean
  onOpenChange: (open: boolean) => void
  onTrack: (cta: string) => void
  lockAction: ReactNode
}) => {
  const { t } = useLingui()
  const { chainId, oldSymbol } = migration
  const symbol = migration.underlyingSymbol || 'RSR'
  const complete = flow.step === 'done'
  const hash = flow.record.redeem?.hash
  const busy = flow.isSigning || flow.isConfirming
  const actionLabel = flow.isSigning ? t`Confirm in wallet...`
    : flow.isWaitingForSafe ? t`Waiting for your Safe to execute...`
    : flow.isConfirming ? t`Confirming transaction...`
    : flow.failed ? t`Transaction failed · Retry`
    : flow.rejected ? t`Request rejected · Retry`
    : flow.sendFailed ? t`Couldn't send the transaction · Retry`
    : t`Redeem ${oldSymbol}`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        data-testid="vote-lock-migration-modal"
        className="bottom-0 left-0 top-auto flex max-h-[calc(100dvh-0.5rem)] w-full max-w-full translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-b-none rounded-t-3xl border-0 bg-secondary p-0 pb-[env(safe-area-inset-bottom)] focus:outline-none sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-h-[calc(100dvh-2rem)] sm:max-w-[480px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:border-2 sm:pb-0"
      >
        <div className="relative shrink-0 border-b border-secondary bg-card pb-7 pl-6 pr-16 pt-7">
          <DialogTitle className="flex items-center gap-2 text-xl leading-tight">
            {complete ? t`Redemption complete` : t`Redeem ${oldSymbol}`}
            {complete && <Check size={20} className="shrink-0 text-success" />}
          </DialogTitle>
          <DialogDescription className="mt-2 leading-relaxed">
            {complete
              ? t`${symbol} was returned to your wallet.`
              : t`Redeem all your old-vault shares. ${symbol} arrives in your wallet in this transaction.`}
          </DialogDescription>
          <Button
            data-testid="vote-lock-migration-close"
            variant="outline"
            aria-label={t`Close migration`}
            className="absolute right-4 top-4 size-11 rounded-xl p-0 sm:size-9"
            onClick={() => onOpenChange(false)}
          >
            <X size={16} />
          </Button>
        </div>
        <div className="min-h-0 space-y-2 overflow-y-auto p-4">
          {complete ? (
            <>
              {hash && !flow.record.viaSafe && (
                <a
                  href={getExplorerLink(hash, chainId, ExplorerDataType.TRANSACTION)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 py-2 text-sm text-legend hover:underline"
                >
                  <Trans>View redemption transaction</Trans>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              )}
              {lockAction}
              <Button
                variant="outline"
                data-testid="vote-lock-migration-done"
                className="h-12 w-full rounded-xl"
                onClick={() => {
                  onOpenChange(false)
                  flow.acknowledge()
                }}
              >
                <Trans>Done</Trans>
              </Button>
            </>
          ) : (
            <TransactionButtonContainer chain={chainId}>
              <Button
                className="h-12 w-full rounded-xl"
                data-testid="vote-lock-migration-next"
                data-step="redeem"
                disabled={busy || flow.isLoadingDelegate || migration.shares === 0n}
                onClick={() => {
                  onTrack('vote_lock_migration_redeem')
                  flow.submit()
                }}
              >
                {busy && <LoaderCircle className="mr-2 animate-spin" size={17} />}
                <span aria-live="polite">{actionLabel}</span>
              </Button>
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
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
