import { BaseError, UserRejectedRequestError, zeroAddress } from 'viem'
import type { MigrationRecord } from './migration-record'

// Only a retired vault (renounced owner, zero delay) pays RSR out in the redeem itself.
export const isRetired = ({
  owner,
  unstakingDelay,
}: {
  owner?: string
  unstakingDelay?: bigint
}) => owner?.toLowerCase() === zeroAddress && unstakingDelay === 0n

// Records from the old three-step wizard can hold a finished lock that was never dismissed.
export const isMigrationClosed = (record: MigrationRecord) =>
  !!record.acknowledged || !!record.completed || !!record.deposit

// Viem maps an EIP-1193 4001 to UserRejectedRequestError in the cause chain.
export const isUserRejection = (error: unknown) =>
  error instanceof BaseError && !!error.walk((cause) => cause instanceof UserRejectedRequestError)
