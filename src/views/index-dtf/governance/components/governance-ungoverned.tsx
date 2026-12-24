import { Landmark } from 'lucide-react'
import {
  UngovernedDescription,
  UngovernedTitle,
} from '../../components/ungoverned/ungoverned-copy'

const GovernanceUngoverned = () => (
  <div
    data-testid="governance-ungoverned"
    className="rounded-4xl bg-secondary p-1 lg:mr-2"
  >
    <div className="flex min-h-96 flex-col items-center justify-center gap-3 rounded-3xl bg-card p-6 text-center">
      <Landmark size={24} strokeWidth={1.5} className="text-legend" />
      <h1 className="text-xl font-semibold">
        <UngovernedTitle />
      </h1>
      <p className="max-w-md text-legend">
        <UngovernedDescription />
      </p>
    </div>
  </div>
)

export default GovernanceUngoverned
