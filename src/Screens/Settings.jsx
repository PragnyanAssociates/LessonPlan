/* =============================================================================================
 *  src/Screens/Settings.jsx
 *  ---------------------------------------------------------------------------------------------
 *  ONE DOOR for the three set-up screens that used to be three rows in the sidebar:
 *
 *      Plan & billing      ->  Screens/Plans.jsx
 *      My group            ->  components/Group/Group.jsx
 *      Members & roles     ->  Screens/Team.jsx          (Users & roles for company staff)
 *
 *  None of those is a place you work — they are places you go once to set something up and then
 *  rarely return to. Four such rows in a menu of six made the menu look like the app, when the
 *  app is really the Library. They are tabs now.
 *
 *  Each screen already knows how to draw itself; `embedded` tells it to skip its own Shell so
 *  there is one sidebar and one header rather than two of each. See PageFrame in Shell.jsx.
 *
 *  My account is NOT here. It hangs off the profile chip in the header, because that chip is
 *  already your name and your face and is where people look for it.
 *
 *  The chosen tab lives in the address (?tab=group), so a link, a refresh and the browser's
 *  back button all land where you expect. The sidebar's old /team, /group and /plans addresses
 *  redirect here, so nothing anybody has bookmarked breaks.
 * ============================================================================================= */

import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Shell, { settingsTabs } from '../components/Shell';
import { EmptyState, IconSettings, IconShield, SectionTabs } from '../components/Ui';

import Plans from './Plans';
import Team from './Team';
import Group from '../components/Group/Group';

const SUBTITLE = {
  billing: 'Your plan, your seats and your payments.',
  group: 'Your group, its people and its join code.',
  team: 'Who is here, and what each of them may do.',
};

export default function Settings() {
  const auth = useAuth();
  const [params, setParams] = useSearchParams();

  /* The same list the sidebar used to decide whether to show Settings at all, so the two can
     never disagree about what is behind the door. */
  const tabs = useMemo(() => settingsTabs(auth), [auth]);

  /* An unknown or missing ?tab= falls back to the first tab this person actually has, rather
     than rendering nothing. Somebody who types ?tab=group without a group gets Plan & billing,
     not a blank screen. */
  const wanted = params.get('tab');
  const active = tabs.some((t) => t.key === wanted) ? wanted : tabs[0]?.key;

  const go = (key) => setParams({ tab: key }, { replace: true });

  if (!tabs.length) {
    return (
      <Shell title="Settings" titleIcon={IconSettings}>
        <EmptyState icon={IconShield} title="Nothing to set up here">
          Your role does not include any of the settings screens. Ask whoever manages your
          account if you think that is wrong.
        </EmptyState>
      </Shell>
    );
  }

  return (
    <Shell title="Settings" titleIcon={IconSettings} subtitle={SUBTITLE[active]}>
      <SectionTabs tabs={tabs} value={active} onChange={go} className="mb-5" />

      {/* `key` forces a fresh mount per tab. Without it React keeps the previous screen's state
          when you switch — you would land on My group still holding Plan & billing's loading
          flags, and see a spinner that never resolves. */}
      {active === 'billing' && <Plans key="billing" embedded />}
      {active === 'group' && <Group key="group" embedded />}
      {active === 'team' && <Team key="team" embedded />}
    </Shell>
  );
}