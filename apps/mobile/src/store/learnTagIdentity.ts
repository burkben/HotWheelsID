/**
 * Learn which casting a tag belongs to from a decoded Mattel id.
 *
 * Shared by every path that reads a tag: the portal bridge and the phone's own
 * NFC reader. It is a pure read of `mattelId` → castingKey → identity store
 * (which persists via its sink).
 *
 * A tag read can come back truncated or carrying another car's data, which
 * decodes to a different casting key for the same uid. The Mattel id embeds
 * the tag's own UID, so only a read whose embedded UID matches the reported
 * one may replace a link; a read that contradicts it is dropped, and one too
 * short to check may only fill in a tag that has no link yet.
 */
import { castingKeyFromMattelId, mattelIdMatchesUid } from "@redlineid/protocol";

import { useIdentityStore } from "./identityStore";

export function learnTagIdentity(uid: string | null, mattelId: string | undefined): void {
  if (!uid || !mattelId) return;
  const castingKey = castingKeyFromMattelId(mattelId);
  if (!castingKey) return;
  const verified = mattelIdMatchesUid(mattelId, uid);
  if (verified === false) return;
  const identity = useIdentityStore.getState();
  if (verified === null && identity.links[uid]) return;
  identity.linkCar(uid, castingKey);
}
