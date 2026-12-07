import ProposedRevenueDestinationsPreview from './proposed-revenue-destinations-preview'
import { cn } from '@/lib/utils'
import ContractUpgradesPreview from './ContractUpgradesPreview'
import ProposedBackupPreview from './ProposedBackupPreview'
import ProposedBasketPreview from './ProposedBasketPreview'
import ProposedParametersPreview from './ProposedParametersPreview'
import ProposedRegisterPreview from './ProposedRegisterPreview'
import ProposedRevenueSplitPreview from './ProposedRevenueSplitPreview'
import ProposedRolesPreview from './ProposedRolesPreview'
import PauseIssuancePreview from './PauseIssuancePreview'
import ProposedUnregisterPreview from './ProposedUnregisterPreview'
import SpellUpgradePreview3_4_0 from './SpellUpgradePreview3_4_0'
import SpellUpgradePreview4_2_0 from './SpellUpgradePreview4_2_0'
import SpellUpgradePreview4_3_0 from './spell-upgrade-preview-4-3-0'

interface Props {
  className?: string
}

const ProposalPreview = ({ className }: Props) => (
  <div className={cn(className)}>
    <ProposedBasketPreview className="mt-6" />
    <ProposedBackupPreview className="mt-6" />
    <ProposedRevenueSplitPreview className="mt-6" />
    <ProposedRevenueDestinationsPreview className="mt-6" />
    <ProposedParametersPreview className="mt-6" />
    <ProposedRolesPreview className="mt-6" />
    <PauseIssuancePreview className="mt-6" />
    <ProposedUnregisterPreview className="mt-6" />
    <ProposedRegisterPreview className="mt-6" />
    <ContractUpgradesPreview className="mt-6" />
    <SpellUpgradePreview3_4_0 className="mt-6" />
    <SpellUpgradePreview4_2_0 className="mt-6" />
    <SpellUpgradePreview4_3_0 className="mt-6" />
  </div>
)

export default ProposalPreview
