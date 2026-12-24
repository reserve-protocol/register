import SectionAnchor from '@/components/section-anchor'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ROUTES } from '@/utils/constants'
import { Trans } from '@lingui/react/macro'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { UngovernedKind } from '../../components/ungoverned/atoms'
import {
  UngovernedDescription,
  UngovernedTitle,
} from '../../components/ungoverned/ungoverned-copy'
import { useTrackIndexDTFClick } from '../../hooks/useTrackIndexDTFPage'

const IndexUngovernedOverview = ({ kind }: { kind: UngovernedKind }) => {
  const { trackClick } = useTrackIndexDTFClick('overview', 'overview')

  return (
    <Card
      className="group/section p-5 sm:p-6"
      id="governance"
      data-testid="overview-ungoverned"
    >
      <div className="flex items-center gap-1">
        <h2 className="text-2xl font-light">
          <UngovernedTitle />
        </h2>
        <SectionAnchor id="governance" />
      </div>
      <p className="mt-3 max-w-xl text-legend">
        <UngovernedDescription kind={kind} />
      </p>
      {kind === 'owner' && (
        <Button variant="outline" asChild className="mt-4 w-full gap-1.5 rounded-2xl">
          <Link
            to={`../${ROUTES.SETTINGS}#roles`}
            onClick={() => trackClick('view_owner_roles')}
          >
            <Trans>View owner and roles</Trans>
            <ArrowRight size={14} />
          </Link>
        </Button>
      )}
    </Card>
  )
}

export default IndexUngovernedOverview
