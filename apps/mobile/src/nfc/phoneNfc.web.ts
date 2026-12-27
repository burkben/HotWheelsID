/**
 * Web bundler stub for the phone NFC reader. Browsers have no reader the app
 * can use, and keeping a platform file here stops Metro from traversing
 * `react-native-nfc-manager` during static export.
 */
import type { PhoneNfcOptions, PhoneNfcSession } from "./phoneNfc";

export async function phoneNfcSupported(): Promise<boolean> {
  return false;
}

export async function startPhoneNfc(_options: PhoneNfcOptions): Promise<PhoneNfcSession> {
  throw new Error("NFC is not available on web");
}
