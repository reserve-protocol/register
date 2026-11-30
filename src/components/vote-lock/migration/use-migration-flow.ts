import { getWriteContractParams } from '@/components/vote-lock/utils'
import { useIsSafeAccount } from '@/hooks/use-is-safe-account'
import { prepareVoteLockRedeem } from '@reserve-protocol/react-sdk'
import { useEffect, useState } from 'react'
import { isAddressEqual, parseAbi, parseEventLogs, TransactionNotFoundError } from 'viem'
import { usePublicClient, useReadContract, useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import { isUserRejection } from './migration-state'
import { useMigrationRecord } from './use-migration-record'
import { legacyVaultAbi, type VoteLockMigration } from './use-vote-lock-migrations'

const withdrawEventAbi = parseAbi([
  'event Withdraw(address indexed sender, address indexed receiver, address indexed owner, uint256 assets, uint256 shares)',
])

export const useMigrationFlow = ({
  chainId, account, oldVoteLock, shares, refetch,
}: VoteLockMigration) => {
  const [record, update] = useMigrationRecord({ chainId, oldVoteLock, account })
  const done = !!record.redeem
  // Approval and deposit entries from the old wizard aren't part of redemption.
  const pending = !done && record.pending?.step === 'redeem' ? record.pending : undefined
  const safePending = pending?.viaSafe ? pending : undefined
  const isSafe = useIsSafeAccount(chainId, account)
  const { data: oldDelegate, isLoading: isLoadingDelegate } = useReadContract({
    address: oldVoteLock,
    abi: legacyVaultAbi,
    functionName: 'delegates',
    args: [account],
    chainId,
    query: { enabled: !record.delegate && !record.acknowledged },
  })
  const { data: estimate } = useReadContract({
    address: oldVoteLock,
    abi: legacyVaultAbi,
    functionName: 'previewRedeem',
    args: [shares],
    chainId,
    query: { enabled: !done && shares > 0n },
  })
  const { data: oldShares } = useReadContract({
    address: oldVoteLock,
    abi: legacyVaultAbi,
    functionName: 'balanceOf',
    args: [account],
    chainId,
    query: { enabled: !!safePending, refetchInterval: 5_000 },
  })
  const client = usePublicClient({ chainId })
  const {
    data: receipt,
    error: receiptError,
    refetch: refetchReceipt,
  } = useWaitForTransactionReceipt({ hash: safePending ? undefined : pending?.hash, chainId })
  const [failed, setFailed] = useState<'redeem'>()

  useEffect(() => {
    if (!pending) return
    if (safePending) {
      // Safe wallets return a Safe transaction ID; wait for the full redemption's onchain effect.
      if (oldShares !== 0n) return
      update((current) => {
        if (current.pending?.hash !== pending.hash) return current
        const { pending: _, ...rest } = current
        return { ...rest, viaSafe: true, redeem: { hash: pending.hash } }
      })
    } else {
      if (!receipt) return
      const withdrawal = receipt.status === 'success' && parseEventLogs({
        abi: withdrawEventAbi,
        logs: receipt.logs,
        eventName: 'Withdraw',
      }).find(({ address, args }) => isAddressEqual(address, oldVoteLock) &&
        isAddressEqual(args.owner, account) && isAddressEqual(args.receiver, account))
      // A successful replacement may not be a redemption at all.
      setFailed(withdrawal ? undefined : 'redeem')
      update((current) => {
        if (current.pending?.hash !== pending.hash) return current
        const { pending: _, ...rest } = current
        return withdrawal
          ? { ...rest, redeem: { hash: receipt.transactionHash, assets: withdrawal.args.assets } }
          : rest
      })
    }
    refetch()
  }, [account, oldShares, oldVoteLock, pending, receipt, refetch, safePending, update])

  // A receipt wait can expire while the transaction is still queued.
  useEffect(() => {
    if (!pending || !receiptError || !client) return
    let cancelled = false
    let retry: ReturnType<typeof setTimeout> | undefined
    const free = (reason: string) => {
      console.warn(`[migration] redeem transaction ${reason}`, pending.hash)
      setFailed('redeem')
      update((current) => {
        if (current.pending?.hash !== pending.hash) return current
        const { pending: _, ...rest } = current
        return rest
      })
      refetch()
    }
    const check = async () => {
      const mined = await client.getTransactionReceipt({ hash: pending.hash }).catch(() => undefined)
      if (cancelled) return
      if (mined?.status === 'reverted') return free('reverted')
      if (mined) return void refetchReceipt()
      client.getTransaction({ hash: pending.hash }).then(
        () => { if (!cancelled) void refetchReceipt() },
        (error) => {
          if (cancelled) return
          if (error instanceof TransactionNotFoundError) return free('was dropped')
          retry = setTimeout(() => void refetchReceipt(), 5_000)
        }
      )
    }
    void check()
    return () => {
      cancelled = true
      clearTimeout(retry)
    }
  }, [client, pending, receiptError, refetch, refetchReceipt, update])

  const { writeContract, isPending: isSigning } = useWriteContract()
  const [sendError, setSendError] = useState<'rejected' | 'failed'>()
  const submit = () => {
    if (done || pending || isSigning || isLoadingDelegate || shares === 0n) return
    const call = getWriteContractParams(
      prepareVoteLockRedeem({ chainId: chainId as never, stToken: oldVoteLock, shares, account })
    )
    setSendError(undefined)
    setFailed(undefined)
    writeContract(call as never, {
      onSuccess: (hash) => update((current) => ({
        ...current,
        pending: { step: 'redeem', hash, ...(isSafe ? { viaSafe: true } : {}) },
        ...(oldDelegate ? { delegate: oldDelegate } : {}),
      })),
      onError: (error) => {
        if (isUserRejection(error)) return setSendError('rejected')
        console.error('[migration] could not send the transaction', error)
        setSendError('failed')
      },
    })
  }

  return {
    record,
    step: done ? 'done' as const : 'redeem' as const,
    shares,
    estimate,
    redeemed: record.redeem?.assets,
    delegatee: record.delegate ?? oldDelegate,
    isLoadingDelegate,
    isSigning,
    isConfirming: !!pending,
    isWaitingForSafe: !!safePending,
    cancelSafePending: () => update((current) => {
      if (!safePending || current.pending?.hash !== safePending.hash) return current
      const { pending: _, ...rest } = current
      return rest
    }),
    rejected: sendError === 'rejected',
    sendFailed: sendError === 'failed',
    failed,
    submit,
    acknowledge: () => update((current) => ({ ...current, acknowledged: true })),
  }
}

export type MigrationFlow = ReturnType<typeof useMigrationFlow>
