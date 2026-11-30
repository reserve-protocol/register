import TransactionButton from '@/components/ui/transaction-button'
import { walletAtom } from '@/state/atoms'
import { shortenAddress } from '@/utils'
import { Trans, useLingui } from '@lingui/react/macro'
import {
  prepareContractCall,
  prepareVoteLockDepositPlan,
  type ContractCall,
} from '@reserve-protocol/react-sdk'
import { useAtomValue, useSetAtom } from 'jotai'
import { useResetAtom } from 'jotai/utils'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  getAddress,
  isAddress,
  parseAbi,
  parseUnits,
  zeroAddress,
  type Address,
} from 'viem'
import { useWaitForTransactionReceipt, useWriteContract } from 'wagmi'
import {
  closeDrawerAtom,
  lockCheckboxAtom,
  stakingInputAtom,
  type StTokenExtended,
  underlyingBalanceRawAtom,
  updateCurrentDtfStTokenSupplyAtom,
  voteLockStateAtom,
} from '../atoms'
import { useLockQuote } from '../hooks/use-vote-lock-quotes'
import {
  getWriteContractParams,
  isSameAddress,
  isVoteLockStateFor,
} from '../utils'

const PROCESSING_DELAY = 10_000
const depositAndDelegateAbi = parseAbi([
  'function depositAndDelegate(uint256 assets, address delegatee, address optimisticDelegatee) returns (uint256)',
])

const SubmitLockButton = ({
  stToken,
  isVaultReady,
  fallbackDelegate,
  onSuccess,
}: {
  stToken: StTokenExtended
  isVaultReady: boolean
  fallbackDelegate?: Address
  onSuccess?: () => void
}) => {
  const { t } = useLingui()
  const account = useAtomValue(walletAtom)
  const voteLockState = useAtomValue(voteLockStateAtom)
  const input = useAtomValue(stakingInputAtom)
  const balance = useAtomValue(underlyingBalanceRawAtom)
  const checkbox = useAtomValue(lockCheckboxAtom)
  const resetInput = useResetAtom(stakingInputAtom)
  const setShouldClose = useSetAtom(closeDrawerAtom)
  const updateCurrentDtfStTokenSupply = useSetAtom(
    updateCurrentDtfStTokenSupplyAtom
  )
  const [isProcessing, setIsProcessing] = useState(false)
  const [approvedAmount, setApprovedAmount] = useState<bigint | undefined>()
  const pendingApprovalAmount = useRef(0n)
  const pendingSupplyDelta = useRef(0n)
  const processedApprovalHash = useRef<string>()
  const processedReceiptHash = useRef<string>()
  const processingTimer = useRef<ReturnType<typeof setTimeout>>()

  useEffect(() => {
    return () => {
      if (processingTimer.current) clearTimeout(processingTimer.current)
    }
  }, [])

  const amountToLock = parseUnits(input || '0', stToken.underlying.decimals)
  const allowance = voteLockState?.underlyingAllowance.raw ?? 0n
  const needsApproval = allowance < amountToLock
  const hasBalance = balance !== undefined && balance >= amountToLock
  const currentDelegate = voteLockState?.delegate
  const currentFastDelegate = voteLockState?.optimisticDelegate
  const fallback =
    fallbackDelegate &&
    fallbackDelegate !== zeroAddress &&
    isAddress(fallbackDelegate, { strict: false })
      ? getAddress(fallbackDelegate)
      : undefined
  // An unknown read is not an unset delegate: the custom deposit sets both seats.
  const canLock =
    isVaultReady &&
    (!fallback ||
      (isVoteLockStateFor(voteLockState, stToken.id, account) &&
        !!currentDelegate &&
        !!currentFastDelegate))
  const fallbackNormal = fallback && currentDelegate === zeroAddress
  const fallbackFast = fallback && currentFastDelegate === zeroAddress
  const shouldDelegateToSelf =
    !fallback &&
    (!currentDelegate ||
      currentDelegate === zeroAddress ||
      isSameAddress(currentDelegate, account))
  const plan =
    shouldDelegateToSelf || account
      ? prepareVoteLockDepositPlan({
          chainId: stToken.chainId,
          stToken: stToken.id,
          amount: amountToLock,
          ...(shouldDelegateToSelf
            ? { delegateToSelf: true }
            : { receiver: account! }),
          ...(needsApproval
            ? {
                approval: {
                  underlying: stToken.underlying.address,
                  amount: amountToLock,
                },
              }
            : {}),
        })
      : undefined
  const approvalCall =
    plan?.type === 'approval-required' ? plan.approvals[0] : undefined
  const lockCall =
    canLock &&
    fallback &&
    currentDelegate &&
    currentFastDelegate &&
    (fallbackNormal || fallbackFast)
      ? prepareContractCall({
          chainId: stToken.chainId,
          address: stToken.id,
          abi: depositAndDelegateAbi,
          functionName: 'depositAndDelegate',
          args: [
            amountToLock,
            fallbackNormal ? fallback : currentDelegate,
            fallbackFast ? fallback : currentFastDelegate,
          ],
        })
      : plan?.call
  const {
    data: sharesToMint,
    quotedAmount,
    isPlaceholderData: quoteIsStale,
  } = useLockQuote()

  const {
    writeContract: writeApprove,
    data: approvalHash,
    isPending: approving,
    error: approvalError,
  } = useWriteContract()
  const { data: approvalReceipt, error: approvalTxError } =
    useWaitForTransactionReceipt({
      hash: approvalHash,
      chainId: stToken.chainId,
    })

  const readyToSubmit =
    !approvalCall ||
    (approvalReceipt?.status === 'success' &&
      approvedAmount !== undefined &&
      approvedAmount >= amountToLock)

  const {
    writeContract,
    data: hash,
    isPending: isLoading,
    error,
  } = useWriteContract()
  const { data: receipt, error: txError } = useWaitForTransactionReceipt({
    hash,
    chainId: stToken.chainId,
  })

  const write = (call: ContractCall | undefined) => {
    if (!canLock || !account || !call) return

    pendingSupplyDelta.current =
      sharesToMint !== undefined &&
      !quoteIsStale &&
      quotedAmount === amountToLock
        ? sharesToMint
        : 0n
    writeContract(getWriteContractParams(call))
  }

  const approve = () => {
    if (!canLock || !account || !approvalCall) return

    pendingApprovalAmount.current = amountToLock
    writeApprove(getWriteContractParams(approvalCall))
  }

  useEffect(() => {
    if (
      approvalReceipt?.status !== 'success' ||
      !approvalReceipt.transactionHash
    ) {
      return
    }
    if (processedApprovalHash.current === approvalReceipt.transactionHash)
      return

    processedApprovalHash.current = approvalReceipt.transactionHash
    setApprovedAmount(pendingApprovalAmount.current)
    onSuccess?.()
  }, [approvalReceipt?.status, approvalReceipt?.transactionHash, onSuccess])

  useEffect(() => {
    if (receipt?.status !== 'success' || !receipt.transactionHash) return
    if (processedReceiptHash.current === receipt.transactionHash) return

    processedReceiptHash.current = receipt.transactionHash
    if (pendingSupplyDelta.current !== 0n) {
      updateCurrentDtfStTokenSupply({
        stToken: stToken.id,
        delta: pendingSupplyDelta.current,
      })
    }
    onSuccess?.()
    setIsProcessing(true)
    processingTimer.current = setTimeout(() => {
      resetInput()
      setShouldClose(true)
      toast.success(t`Vote lock successful`, { duration: 8000 })
      setIsProcessing(false)
      processingTimer.current = undefined
    }, PROCESSING_DELAY)
  }, [
    receipt?.status,
    receipt?.transactionHash,
    resetInput,
    setShouldClose,
    stToken,
    t,
    updateCurrentDtfStTokenSupply,
    onSuccess,
  ])

  return (
    <>
      {canLock && fallback && (fallbackNormal || fallbackFast) && (
        <p
          data-testid="vote-lock-fallback-delegate"
          className="mx-4 mb-2 text-sm text-legend"
          title={fallback}
        >
          {fallbackNormal && fallbackFast ? (
            <Trans>Your votes stay delegated to {shortenAddress(fallback)}</Trans>
          ) : fallbackNormal ? (
            <Trans>Your normal votes stay delegated to {shortenAddress(fallback)}</Trans>
          ) : (
            <Trans>Your fast votes stay delegated to {shortenAddress(fallback)}</Trans>
          )}
        </p>
      )}
      <TransactionButton
        chain={stToken.chainId}
        disabled={
          !canLock ||
          !checkbox ||
          receipt?.status === 'success' ||
          amountToLock === 0n ||
          !hasBalance
        }
        loading={
          isProcessing ||
          (!receipt &&
            (readyToSubmit
              ? isLoading || (hash !== undefined && !receipt)
              : approving || (approvalHash !== undefined && !approvalReceipt)))
        }
        loadingText={
          isProcessing
            ? t`Processing transaction...`
            : hash !== undefined
              ? t`Confirming tx...`
              : t`Pending, sign in wallet`
        }
        onClick={readyToSubmit ? () => write(lockCall) : approve}
        text={
          receipt?.status === 'success'
            ? t`Transaction confirmed`
            : readyToSubmit
              ? t`Vote lock ${stToken.underlying.symbol}`
              : t`Approve use of ${stToken.underlying.symbol}`
        }
        className="w-full"
        error={
          readyToSubmit ? error || txError : approvalError || approvalTxError
        }
        data-testid="vote-lock-submit"
      />
    </>
  )
}

export default SubmitLockButton
