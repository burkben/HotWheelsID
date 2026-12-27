/**
 * Turn what the phone's NFC reader reports for one tag into a car read.
 *
 * A Hot Wheels id car carries one NDEF URI record, `https://www.pid.mattel/<id>`,
 * the same record the portal relays. The Mattel id embeds the tag's own UID, so
 * a phone read yields the same `{ uid, mattelId }` pair a portal detection does
 * even on iOS, whose NDEF reader does not report a tag's hardware UID. Where the
 * platform does report one (Android), it must agree with the embedded UID.
 *
 * Pure: no React Native or NFC library imports, so it is unit-tested directly.
 */
import { decodeMattelId, mattelIdFromUri, ndefUriFromPayload } from "@redlineid/protocol";

/** The fields of the NFC library's tag event this module reads. */
export interface PhoneTag {
  /** Hardware UID as hex, when the platform reports it. */
  readonly id?: string | null;
  readonly ndefMessage?: readonly PhoneNdefRecord[] | null;
}

export interface PhoneNdefRecord {
  readonly tnf: number;
  /** Android reports a string, iOS a byte array. */
  readonly type: readonly number[] | string;
  readonly payload: readonly number[];
}

export type TagReadFailure =
  /** The tag carries no readable NDEF record at all. */
  | "empty"
  /** The tag is readable but is not a Hot Wheels id car. */
  | "notACar"
  /** A car's record that is cut short or disagrees with the tag's own UID. */
  | "badRead";

export type TagRead =
  | { readonly ok: true; readonly uid: string; readonly mattelId: string }
  | { readonly ok: false; readonly reason: TagReadFailure };

const TNF_WELL_KNOWN = 1;
const TYPE_URI = 0x55; // "U"

function isUriRecord(record: PhoneNdefRecord): boolean {
  if (record.tnf !== TNF_WELL_KNOWN) return false;
  const { type } = record;
  if (typeof type === "string") return type === "U";
  return type.length === 1 && type[0] === TYPE_URI;
}

/** The last 6 bytes of a hardware UID, formatted like the portal's (`2A:7E:…`). */
function portalUidFromHardwareId(id: string): string | null {
  const hex = id.replace(/[^0-9a-fA-F]/g, "").toUpperCase();
  if (hex.length < 12 || hex.length % 2 !== 0) return null;
  return hex.slice(-12).match(/../g)!.join(":");
}

export function interpretPhoneTag(tag: PhoneTag): TagRead {
  const records = tag.ndefMessage ?? [];
  if (records.length === 0) return { ok: false, reason: "empty" };

  let mattelId: string | undefined;
  for (const record of records) {
    if (!isUriRecord(record)) continue;
    mattelId = mattelIdFromUri(ndefUriFromPayload(Uint8Array.from(record.payload)));
    if (mattelId) break;
  }
  if (!mattelId) return { ok: false, reason: "notACar" };

  const uid = decodeMattelId(mattelId)?.tagUid;
  if (!uid) return { ok: false, reason: "badRead" };

  if (tag.id) {
    const reported = portalUidFromHardwareId(tag.id);
    if (reported && reported !== uid) return { ok: false, reason: "badRead" };
  }
  return { ok: true, uid, mattelId };
}
