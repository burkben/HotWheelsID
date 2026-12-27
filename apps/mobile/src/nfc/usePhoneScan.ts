import { useCallback, useEffect, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';

import { useSettingsStore } from '@/store/settingsStore';

import { phoneNfcSupported, startPhoneNfc, type PhoneNfcSession } from './phoneNfc';
import { EMPTY_TALLY, SCAN_PROMPT, recordPhoneScan, scanFailureMessage, scanReadMessage, scanSummary, type ScanTally } from './scanSession';
import { interpretPhoneTag } from './tagRead';

export interface PhoneScan {
  /** False on devices without an NFC reader (every iPad) and on web. */
  supported: boolean;
  scanning: boolean;
  /** What the last session did, or why it could not start. */
  note: string | null;
  /** Start a session, or stop the one in progress. */
  toggle: () => void;
}

/** Scan cars into the Garage with the phone's own NFC reader. */
export function usePhoneScan(): PhoneScan {
  const [supported, setSupported] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const session = useRef<PhoneNfcSession | null>(null);
  const tally = useRef<ScanTally>(EMPTY_TALLY);

  useEffect(() => {
    let live = true;
    void phoneNfcSupported().then((value) => { if (live) setSupported(value); });
    return () => {
      live = false;
      void session.current?.stop();
    };
  }, []);

  const toggle = useCallback(() => {
    if (session.current) {
      void session.current.stop();
      return;
    }
    if (scanning) return; // a start is already in flight
    tally.current = EMPTY_TALLY;
    setNote(null);
    setScanning(true);
    // The sheet can be dismissed before the start promise settles; a session
    // that has already ended must not be kept as the current one.
    let ended = false;
    startPhoneNfc({
      prompt: SCAN_PROMPT,
      onTag: (tag) => {
        const read = interpretPhoneTag(tag);
        const haptics = useSettingsStore.getState().haptics;
        if (!read.ok) {
          if (haptics) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
          return scanFailureMessage(read.reason);
        }
        const outcome = recordPhoneScan(read, tally.current, Date.now());
        tally.current = outcome.tally;
        if (haptics && !outcome.repeat) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        return scanReadMessage(outcome);
      },
      onClosed: () => {
        ended = true;
        session.current = null;
        setScanning(false);
        setNote(scanSummary(tally.current));
      },
    }).then(
      (started) => { if (!ended) session.current = started; },
      () => {
        ended = true;
        session.current = null;
        setScanning(false);
        setNote("Couldn't start scanning. Check that NFC is turned on and try again.");
      },
    );
  }, [scanning]);

  return { supported, scanning, note, toggle };
}
