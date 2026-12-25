// SPDX-License-Identifier: AGPL-3.0-or-later
/** Out of setup taken again, back to the app, with the profile as it was. */
import { useCallback } from 'react';

import { useOnboardingDraft } from '../../stores/onboardingDraft';
import { useSetupAgain } from '../../stores/setupAgain';

export function useLeaveSetup(): () => void {
  return useCallback(() => {
    useSetupAgain.getState().leave();
    useOnboardingDraft.getState().reset();
  }, []);
}
