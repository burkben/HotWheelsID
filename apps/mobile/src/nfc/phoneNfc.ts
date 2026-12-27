/**
 * The phone's own NFC reader, wrapped for scanning cars one after another.
 *
 * `react-native-nfc-manager` throws at module-evaluation time when its native
 * module is absent (an older dev build, a simulator binary built before it was
 * added), so — as with `expo-sqlite` in `initPersistence` — the module is probed
 * first and only then pulled in with a synchronous `require()`. Web gets the
 * no-native stub in `phoneNfc.web.ts`.
 *
 * Scanning uses the NDEF reader with `invalidateAfterFirstRead: false`, so one
 * session reads car after car. On iOS that is the system scan sheet, which the
 * user (or its 60-second limit) closes; on Android there is no sheet and the
 * caller's own stop control ends it.
 */
import { NativeModules, Platform, TurboModuleRegistry } from "react-native";

import type { PhoneTag } from "./tagRead";

type NfcLibrary = typeof import("react-native-nfc-manager");

let library: NfcLibrary | null | undefined;

function loadLibrary(): NfcLibrary | null {
  if (library !== undefined) return library;
  library = null;
  try {
    const present = TurboModuleRegistry.get("NfcManager") ?? NativeModules?.NfcManager;
    if (present) library = require("react-native-nfc-manager") as NfcLibrary;
  } catch {
    library = null;
  }
  return library;
}

/** True when this device has an NFC reader this build can use (never on iPad). */
export async function phoneNfcSupported(): Promise<boolean> {
  const lib = loadLibrary();
  if (!lib) return false;
  try {
    return await lib.default.isSupported();
  } catch {
    return false;
  }
}

export interface PhoneNfcSession {
  /** End the session. Safe to call more than once. */
  stop: () => Promise<void>;
}

export interface PhoneNfcOptions {
  /** Shown in the iOS scan sheet when it opens. */
  readonly prompt: string;
  /** Called for every tag read; a returned string replaces the sheet's message. */
  readonly onTag: (tag: PhoneTag) => string | null;
  /** Called exactly once when the session ends, however it ends. */
  readonly onClosed: () => void;
}

/** Start reading tags. Rejects when the reader is unavailable or cannot start. */
export async function startPhoneNfc(options: PhoneNfcOptions): Promise<PhoneNfcSession> {
  const lib = loadLibrary();
  if (!lib) throw new Error("NFC is not available in this build");
  const { default: NfcManager, NfcEvents } = lib;

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    NfcManager.setEventListener(NfcEvents.DiscoverTag, null);
    NfcManager.setEventListener(NfcEvents.SessionClosed, null);
    options.onClosed();
  };

  await NfcManager.start();
  NfcManager.setEventListener(NfcEvents.DiscoverTag, (tag) => {
    if (closed) return;
    const message = options.onTag(tag as PhoneTag);
    if (message && Platform.OS === "ios") {
      void NfcManager.setAlertMessageIOS(message).catch(() => {});
    }
  });
  NfcManager.setEventListener(NfcEvents.SessionClosed, close);

  try {
    await NfcManager.registerTagEvent({
      alertMessage: options.prompt,
      invalidateAfterFirstRead: false,
    });
  } catch (error) {
    close();
    throw error;
  }

  return {
    stop: async () => {
      if (closed) return;
      try {
        await NfcManager.unregisterTagEvent();
      } catch {
        // Already closed by the system or the user.
      }
      close();
    },
  };
}
