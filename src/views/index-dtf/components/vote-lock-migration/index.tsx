import {
  MigrationCard,
  MigrationConnectPrompt,
} from '@/components/vote-lock/migration/migration-card'
import { useVoteLockMigrations } from '@/components/vote-lock/migration/use-vote-lock-migrations'
import { migrationRecordKey } from '@/components/vote-lock/migration/migration-record'
import { walletAtom } from '@/state/atoms'
import { indexDTFAtom } from '@/state/dtf/atoms'
import { useAtomValue } from 'jotai'
import { useMemo } from 'react'
import { getMigrationVault } from '@/components/vote-lock/migration/migration-targets'
import { getOldVoteLocks } from './governance-migration'

// The DTF's retired per-DTF vote-locks, each moving into vlRSR or the DTF's own successor vault.
export const useDtfVoteLockMigration = () => {
  const dtf = useAtomValue(indexDTFAtom)
  const account = useAtomValue(walletAtom)
  const chainId = dtf?.chainId
  const candidates = useMemo(
    () =>
      dtf && chainId
        ? getOldVoteLocks(dtf, chainId).flatMap(({ address }) => {
            const vault = getMigrationVault(chainId, address)
            return vault
              ? [{ chainId, oldVoteLock: address, newVoteLock: vault.address, shared: vault.shared }]
              : []
          })
        : [],
    [dtf, chainId]
  )
  const { migrations, hasRetiredVoteLock, retiredNewSymbol } = useVoteLockMigrations(candidates, account)
  const migration = migrations[0]

  return {
    migration,
    // A receipt can keep the optional handoff visible without hiding normal vote-locking.
    isActive: !!migration && !migration.record.redeem && !migration.record.acknowledged,
    showConnectPrompt: !account && hasRetiredVoteLock,
    retiredNewSymbol,
  }
}

const DtfVoteLockMigration = ({
  page,
  allowConnectPrompt = false,
  className,
}: {
  page: string
  allowConnectPrompt?: boolean
  className?: string
}) => {
  const { migration, showConnectPrompt, retiredNewSymbol } = useDtfVoteLockMigration()

  if (migration) return <MigrationCard key={migrationRecordKey(migration)} migration={migration} page={page} className={className} />
  if (allowConnectPrompt && showConnectPrompt) {
    return (
      <MigrationConnectPrompt page={page} vault={retiredNewSymbol || undefined} className={className} />
    )
  }
  return null
}

export default DtfVoteLockMigration
