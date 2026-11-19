import RevenueDestinationsProposal from './revenue-destinations-proposal'
import { revenueRouterEnabledAtom } from '../revenue-router-atoms'
import SectionWrapper from '@/components/section-navigation/section-wrapper'
import { rTokenContractsAtom } from '@/state/atoms'
import { VERSION } from '@/utils/constants'
import BackingManager from '@/views/yield-dtf/deploy/components/BackingManager'
import OtherSetup from '@/views/yield-dtf/deploy/components/OtherSetup'
import RevenueSplit from 'components/rtoken-setup/token/RevenueSplit'
import { useAtomValue } from 'jotai'
import { useMemo } from 'react'
import ContractUpgrades from './ContractUpgrades'
import ProposalGovernanceParams from './forms/ProposalGovernanceParams'
import Intro from './Intro'
import ProposalBasketSetup from './ProposalBasketSetup'
import RegisterProposal from './RegisterProposal'
import RolesProposal from './RolesProposal'
import SpellUpgrade3_4_0 from './SpellUpgrade3_4_0'
import SpellUpgrade4_2_0 from './SpellUpgrade4_2_0'
import SpellUpgrade4_3_0 from './spell-upgrade-4-3-0'
import {
  spell4_3_0AddressAtom,
  supportsSpell4_3_0,
} from '../utils/spell-4-3-0'
import TraderImplementationProposal from './TraderImplementationProposal'
import PauseIssuanceProposal from './PauseIssuanceProposal'
import UnregisterProposal from './UnregisterProposal'
import MandateProposal, { supportsMandateUpdates } from './mandate-proposal'

const ALLOWED_RTOKENS = [
  '0xcb327b99ff831bf8223cced12b1338ff3aa322ff',
  '0x0d86883faf4ffd7aeb116390af37746f45b6f378',
  '0xa0d69e286b938e21cbf7e51d71f6a4c8918f482f',
  '0xe72b141df173b999ae7c1adcbf60cc9833ce56a8',
]

const ProposalForm = () => {
  const contracts = useAtomValue(rTokenContractsAtom)
  const revenueRouterEnabled = useAtomValue(revenueRouterEnabledAtom)
  const version = contracts?.main?.version ?? VERSION
  const canUpdateMandate = supportsMandateUpdates(contracts?.token?.version)
  const spell4_3_0Address = useAtomValue(spell4_3_0AddressAtom)

  const sections = useMemo(
    () => [
      Intro,
      ...(canUpdateMandate ? [MandateProposal] : []),
      BackingManager,
      OtherSetup,
      TraderImplementationProposal,
      RolesProposal,
      PauseIssuanceProposal,
      RevenueSplit,
      ...(revenueRouterEnabled ? [RevenueDestinationsProposal] : []),
      UnregisterProposal,
      RegisterProposal,
      ContractUpgrades,
      ...(version < '3.4.0' ? [SpellUpgrade3_4_0] : []),
      ...(version < '4.2.0' &&
      ALLOWED_RTOKENS.includes(contracts?.token?.address.toLowerCase() ?? '')
        ? [SpellUpgrade4_2_0]
        : []),
      ...(spell4_3_0Address &&
      supportsSpell4_3_0(version) &&
      ALLOWED_RTOKENS.includes(contracts?.token?.address.toLowerCase() ?? '')
        ? [SpellUpgrade4_3_0]
        : []),
      ProposalGovernanceParams,
    ],
    [
      version,
      canUpdateMandate,
      contracts?.token?.address,
      revenueRouterEnabled,
      spell4_3_0Address,
    ]
  )

  return (
    <div className="mb-4">
      {sections.map((Component, index) => (
        <SectionWrapper
          key={index}
          threshold={index === 3 ? 0.3 : 0.5}
          navigationIndex={index}
          className="mb-4"
        >
          <Component />
        </SectionWrapper>
      ))}
      <ProposalBasketSetup startIndex={sections.length} />
    </div>
  )
}

export default ProposalForm
