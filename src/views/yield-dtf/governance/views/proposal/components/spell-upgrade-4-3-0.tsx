import { Card } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import DocsLink from '@/components/utils/docs-link'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { Field } from 'components/field'
import { Trans, useLingui } from '@lingui/react/macro'
import { useAtom, useAtomValue } from 'jotai'
import { chainIdAtom } from 'state/atoms'
import { parseDuration } from 'utils'
import { ExplorerDataType, getExplorerLink } from 'utils/getExplorerLink'
import { spell4_3_0TradingDelayAtom, spell4_3_0UpgradeAtom } from '../atoms'
import {
  spell4_3_0AddressAtom,
  spell4_3_0MinTradingDelayAtom,
  spell4_3_0TradingDelayErrorAtom,
  Spell4_3_0TradingDelayError,
} from '../utils/spell-4-3-0'

const SpellUpgrade4_3_0 = ({ className }: { className?: string }) => {
  const { t } = useLingui()
  const [spell, setSpell] = useAtom(spell4_3_0UpgradeAtom)
  const [tradingDelay, setTradingDelay] = useAtom(spell4_3_0TradingDelayAtom)
  const chainId = useAtomValue(chainIdAtom)
  const spellContract = useAtomValue(spell4_3_0AddressAtom)
  const minTradingDelay = useAtomValue(spell4_3_0MinTradingDelayAtom)
  const tradingDelayError = useAtomValue(spell4_3_0TradingDelayErrorAtom)

  if (!spellContract || minTradingDelay === undefined) return null

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) =>
    setSpell(e.target.value as 'none' | 'spell')

  const isTradingDelayRejected =
    !!tradingDelayError && tradingDelayError !== 'required'
  const errorMessages: Record<Spell4_3_0TradingDelayError, string> = {
    required: t`Choose the trading delay to set with the upgrade (minimum ${minTradingDelay}s)`,
    invalid: t`Invalid number`,
    'below-minimum': t`The upgrade can only keep or increase the trading delay (minimum ${minTradingDelay}s)`,
    'above-maximum': t`The trading delay cannot be longer than 1 year`,
  }

  return (
    <Card
      className={`p-6 bg-secondary ${className ?? ''}`}
      data-testid="yield-proposal-spell-4-3-0"
    >
      <div className="flex items-center">
        <span className="text-xl font-medium">
          <Trans>4.3.0 Upgrade spell</Trans>
        </span>
        <DocsLink
          link={getExplorerLink(
            spellContract,
            chainId,
            ExplorerDataType.ADDRESS
          )}
        />
      </div>
      <Separator className="my-6 -mx-6 w-[calc(100%+3rem)]" />
      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="radio"
            name="spell-4-3-0"
            value="none"
            onChange={onChange}
            checked={spell === 'none'}
            className="w-4 h-4"
          />
          <Trans>None</Trans>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="radio"
            name="spell-4-3-0"
            value="spell"
            onChange={onChange}
            checked={spell === 'spell'}
            className="w-4 h-4"
          />
          <Trans>Cast Spell</Trans>
        </label>
      </div>
      {spell === 'spell' && (
        <>
          <Field
            className="mt-6"
            label={t`New trading delay (s)`}
            help={t`From 4.3.0 the trading delay only applies after an emergency basket change: the permissionless refresh after a collateral default. Basket changes made by governance skip it. The delay gives governance time to choose a better basket before the protocol starts rebalancing on its own.`}
            required
          >
            <Input
              name="spell-4-3-0-trading-delay"
              placeholder={t`Delay in seconds`}
              inputMode="numeric"
              value={tradingDelay}
              onChange={(e) => setTradingDelay(e.target.value)}
              className={cn(isTradingDelayRejected && 'border-destructive')}
            />
            {!!tradingDelayError && (
              <span
                className={cn(
                  'block mt-1 ml-2 text-sm',
                  isTradingDelayRejected ? 'text-destructive' : 'text-legend'
                )}
              >
                {errorMessages[tradingDelayError]}
              </span>
            )}
            {!tradingDelayError && (
              <span className="block mt-1 ml-2 text-sm text-legend">
                {parseDuration(Number(tradingDelay))}
              </span>
            )}
          </Field>
          <p className="mt-4 text-sm text-legend">
            <Trans>
              The proposal grants the OWNER role to the spell. The spell
              renounces it after casting.
            </Trans>
          </p>
          <p className="mt-2 text-sm text-legend">
            <Trans>
              The upgrade reverts if any auction is open or the basket is not
              SOUND when the proposal is executed, or if a registered asset is
              not approved for 4.3.0. Unregister deprecated assets in this same
              proposal.
            </Trans>
          </p>
        </>
      )}
    </Card>
  )
}

export default SpellUpgrade4_3_0
