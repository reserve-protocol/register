import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { Trans } from '@lingui/react/macro'
import { useAtomValue } from 'jotai'
import { isOwnerControlledAtom } from './atoms'
import { UngovernedDescription } from './ungoverned-copy'

const OwnerControlledBadge = () => {
  const isOwnerControlled = useAtomValue(isOwnerControlledAtom)

  if (!isOwnerControlled) return null

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          data-testid="overview-owner-controlled-badge"
          className="w-fit shrink-0 cursor-help whitespace-nowrap rounded-full bg-foreground/10 px-2 py-0.5 text-xs font-medium text-foreground"
        >
          <Trans>Owner-controlled</Trans>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        <UngovernedDescription />
      </TooltipContent>
    </Tooltip>
  )
}

export default OwnerControlledBadge
