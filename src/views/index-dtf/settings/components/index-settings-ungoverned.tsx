import { useLingui } from '@lingui/react/macro'
import { useAtomValue } from 'jotai'
import { isOwnerControlledAtom } from '../../components/ungoverned/atoms'
import { UngovernedDescription } from '../../components/ungoverned/ungoverned-copy'
import { InfoCard } from './settings-info-card'

const UngovernedInfo = () => {
  const { t } = useLingui()
  const isOwnerControlled = useAtomValue(isOwnerControlledAtom)

  if (!isOwnerControlled) return null

  return (
    <InfoCard title={t`No onchain governance`} id="governance">
      <p className="p-4" data-testid="settings-ungoverned">
        <UngovernedDescription />
      </p>
    </InfoCard>
  )
}

export default UngovernedInfo
