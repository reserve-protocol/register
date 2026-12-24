import { Trans } from '@lingui/react/macro'

export const UngovernedTitle = () => <Trans>No onchain governance</Trans>

export const UngovernedDescription = () => (
  <Trans>
    This DTF has no governor. Its owner controls the basket, fees and roles
    directly, without a holder vote.
  </Trans>
)
