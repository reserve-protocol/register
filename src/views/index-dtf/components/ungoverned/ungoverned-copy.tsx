import { Trans } from '@lingui/react/macro'
import type { UngovernedKind } from './atoms'

export const UngovernedTitle = () => <Trans>No onchain governance</Trans>

export const UngovernedDescription = ({ kind }: { kind: UngovernedKind }) =>
  kind === 'owner' ? (
    <Trans>
      This DTF has no governor. Its owner controls the basket, fees and roles
      directly, without a holder vote.
    </Trans>
  ) : (
    <Trans>
      This DTF has no governor and no owner. Nobody can change its basket, fees
      or roles.
    </Trans>
  )
