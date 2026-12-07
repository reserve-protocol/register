import { Card } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import DocsLink from '@/components/utils/docs-link'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { Field } from 'components/field'
import { Trans, useLingui } from '@lingui/react/macro'
import { useAtom, useAtomValue } from 'jotai'
import {
  chainIdAtom,
  rTokenAssetsAtom,
  rTokenGovernanceAtom,
} from 'state/atoms'
import { parseDuration, shortenAddress } from 'utils'
import { ExplorerDataType, getExplorerLink } from 'utils/getExplorerLink'
import { spell4_3_0TradingDelayAtom, spell4_3_0UpgradeAtom } from '../atoms'
import useSpell4_3_0Preflight from '../hooks/use-spell-4-3-0-preflight'
import {
  getSpell4_3_0SuggestedTradingDelay,
  spell4_3_0AddressAtom,
  Spell4_3_0Block,
  spell4_3_0BlockAtom,
  spell4_3_0ChecksAtom,
  spell4_3_0MinTradingDelayAtom,
  spell4_3_0TradingDelayErrorAtom,
  Spell4_3_0TradingDelayError,
  spell4_3_0UnregistersAtom,
  Spell4_3_0Warning,
} from '../utils/spell-4-3-0'

const SpellUpgrade4_3_0 = ({ className }: { className?: string }) => {
  const { t } = useLingui()
  const [spell, setSpell] = useAtom(spell4_3_0UpgradeAtom)
  const [tradingDelay, setTradingDelay] = useAtom(spell4_3_0TradingDelayAtom)
  const chainId = useAtomValue(chainIdAtom)
  const spellContract = useAtomValue(spell4_3_0AddressAtom)
  const minTradingDelay = useAtomValue(spell4_3_0MinTradingDelayAtom)
  const tradingDelayError = useAtomValue(spell4_3_0TradingDelayErrorAtom)
  const governance = useAtomValue(rTokenGovernanceAtom)
  const assets = useAtomValue(rTokenAssetsAtom)
  const preflight = useAtomValue(spell4_3_0ChecksAtom)
  const unregisters = useAtomValue(spell4_3_0UnregistersAtom)
  const block = useAtomValue(spell4_3_0BlockAtom)
  useSpell4_3_0Preflight()

  if (!spellContract || minTradingDelay === undefined) return null

  const suggestedTradingDelay = getSpell4_3_0SuggestedTradingDelay(
    governance,
    minTradingDelay
  )

  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value as 'none' | 'spell'

    setSpell(next)
    if (next === 'spell' && !tradingDelay && suggestedTradingDelay)
      setTradingDelay(suggestedTradingDelay.toString())
  }

  const blockMessages: Record<Exclude<Spell4_3_0Block, 'checking'>, string> = {
    'basket-change': t`The upgrade needs a fully collateralized basket. Propose the basket or backup change in a separate proposal.`,
    'asset-change': t`The upgrade checks the assets that are registered now. Register or unregister assets in a separate proposal.`,
    'check-failed': t`The DTF state could not be read. Reload the page to try again.`,
    'deprecated-rsr': t`The registered RSR asset is deprecated. Swap it for a supported RSR asset before the upgrade.`,
    'deprecated-in-basket': t`A deprecated asset is in the basket. Change the basket before the upgrade.`,
    'unsupported-asset': t`A registered asset is not approved for 4.3.0. Swap it or unregister it before the upgrade.`,
  }
  const warningMessages: Record<Spell4_3_0Warning, string> = {
    'rsr-not-registered': t`RSR is not registered`,
    'trades-open': t`An auction is open`,
    'not-sound': t`The basket is not SOUND`,
    'not-collateralized': t`The DTF is not fully collateralized`,
  }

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
            help={t`The upgrade changes what the trading delay does. From 4.3.0 it only delays rebalancing after a basket change, and governance can skip it for its own basket changes. In practice it applies after a collateral default, and gives governance time to choose a better basket before the protocol starts to trade.`}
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
            {!!suggestedTradingDelay && (
              <span className="block mt-1 ml-2 text-sm text-legend">
                {t`Suggested: one full governance cycle plus one week (${suggestedTradingDelay}s)`}
              </span>
            )}
          </Field>
          <p className="mt-4 text-sm text-legend">
            <Trans>
              The proposal grants the OWNER role to the spell. The spell
              renounces it after casting.
            </Trans>
          </p>
          {block === 'checking' && (
            <p className="mt-2 text-sm text-legend">
              <Trans>Checking the DTF state on-chain...</Trans>
            </p>
          )}
          {!!block && block !== 'checking' && (
            <p
              className="mt-2 text-sm text-destructive"
              data-testid="yield-proposal-spell-4-3-0-block"
            >
              {blockMessages[block]}
            </p>
          )}
          {!!unregisters.length && (
            <div
              className="mt-2 text-sm text-legend"
              data-testid="yield-proposal-spell-4-3-0-unregisters"
            >
              <Trans>
                The proposal also unregisters these deprecated assets, because
                the upgrade reverts while they are registered:
              </Trans>
              <ul className="mt-1 ml-4 list-disc">
                {unregisters.map(({ erc20, asset }) => (
                  <li key={asset}>
                    {`${assets?.[erc20]?.token.symbol ?? shortenAddress(erc20)} (${shortenAddress(asset)})`}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!!preflight?.warnings.length && (
            <div
              className="mt-2 text-sm text-warning"
              data-testid="yield-proposal-spell-4-3-0-warnings"
            >
              <Trans>
                The upgrade would revert if it were executed now. Make sure this
                is solved before the proposal is executed:
              </Trans>
              <ul className="mt-1 ml-4 list-disc">
                {preflight.warnings.map((warning) => (
                  <li key={warning}>{warningMessages[warning]}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="mt-2 text-sm text-legend">
            <Trans>
              The upgrade reverts if an auction is open, the basket is not SOUND
              or the DTF is not fully collateralized when the proposal is
              executed.
            </Trans>
          </p>
        </>
      )}
    </Card>
  )
}

export default SpellUpgrade4_3_0
