/**
 * What one phone-scan session does with each car it reads (store glue + copy).
 *
 * A phone read is recorded exactly like a portal placement: the car joins the
 * Garage and its tag is linked to its casting, so the bundled seed or the user's
 * own pick names it. There is no speed data — the portal is still needed to race.
 *
 * Imports no React Native or NFC library, so it is unit-tested directly.
 */
import { findCatalogCar } from "@/catalog/catalog";
import { useGarageStore } from "@/store/garageStore";
import { catalogIdForUid, useIdentityStore } from "@/store/identityStore";
import { learnTagIdentity } from "@/store/learnTagIdentity";

import type { TagReadFailure } from "./tagRead";

/** Running totals for one scan session. */
export interface ScanTally {
  /** Distinct cars read this session. */
  readonly uids: ReadonlySet<string>;
  /** How many of those were not in the Garage before. */
  readonly added: number;
}

export const EMPTY_TALLY: ScanTally = { uids: new Set(), added: 0 };

export interface ScanOutcome {
  readonly tally: ScanTally;
  /** The car's catalog name, when its casting is already identified. */
  readonly name: string | null;
  /** True when this car was not in the Garage before this read. */
  readonly added: boolean;
  /** True when this session already read this car; nothing was recorded again. */
  readonly repeat: boolean;
}

function nameOf(uid: string): string | null {
  return findCatalogCar(catalogIdForUid(useIdentityStore.getState(), uid))?.name ?? null;
}

/** Record one successfully read car. A car held to the phone twice counts once. */
export function recordPhoneScan(
  read: { readonly uid: string; readonly mattelId: string },
  tally: ScanTally,
  at: number,
): ScanOutcome {
  if (tally.uids.has(read.uid)) {
    return { tally, name: nameOf(read.uid), added: false, repeat: true };
  }
  const garage = useGarageStore.getState();
  const added = !garage.cars.some((car) => car.uid === read.uid);
  garage.recordDetection({ uid: read.uid, at });
  learnTagIdentity(read.uid, read.mattelId);
  return {
    tally: { uids: new Set(tally.uids).add(read.uid), added: tally.added + (added ? 1 : 0) },
    name: nameOf(read.uid),
    added,
    repeat: false,
  };
}

function cars(n: number): string {
  return `${n} ${n === 1 ? "car" : "cars"}`;
}

export const SCAN_PROMPT = "Hold the top of your phone against the underside of a car.";

/** The line shown in the system scan sheet after a car is read. */
export function scanReadMessage(outcome: ScanOutcome): string {
  const label = outcome.name ?? "Unidentified car";
  const what = outcome.repeat ? "already scanned" : outcome.added ? "added" : "already in your garage";
  return `${label}: ${what}. ${cars(outcome.tally.uids.size)} scanned. Hold the next car to keep going.`;
}

/** The line shown in the system scan sheet when a tag could not be used. */
export function scanFailureMessage(reason: TagReadFailure): string {
  if (reason === "badRead") return "Couldn't read that car. Hold it still against the phone and try again.";
  return "That isn't a Hot Wheels id car. Hold the underside of a car against the phone.";
}

/** The Garage's one-line summary once a session ends; null when nothing was read. */
export function scanSummary(tally: ScanTally): string | null {
  const scanned = tally.uids.size;
  if (scanned === 0) return null;
  if (tally.added === 0) return `Scanned ${cars(scanned)}, all already in your garage`;
  if (tally.added === scanned) return `Scanned ${cars(scanned)}, all new`;
  return `Scanned ${cars(scanned)}, ${tally.added} new`;
}
