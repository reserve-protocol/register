import { BaseError, UserRejectedRequestError, zeroAddress } from 'viem'

// Only a retired vault (renounced owner, zero delay) pays RSR out in the redeem itself.
export const isRetired = ({
  owner,
  unstakingDelay,
}: {
  owner?: string
  unstakingDelay?: bigint
}) => owner?.toLowerCase() === zeroAddress && unstakingDelay === 0n

// Viem maps an EIP-1193 4001 to UserRejectedRequestError in the cause chain.
export const isUserRejection = (error: unknown) =>
  error instanceof BaseError && !!error.walk((cause) => cause instanceof UserRejectedRequestError)
