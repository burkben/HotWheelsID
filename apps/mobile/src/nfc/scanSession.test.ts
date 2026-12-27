import { beforeEach, describe, expect, it } from "vitest";

import { useGarageStore } from "@/store/garageStore";
import { useIdentityStore } from "@/store/identityStore";

import {
  EMPTY_TALLY,
  recordPhoneScan,
  scanFailureMessage,
  scanReadMessage,
  scanSummary,
} from "./scanSession";

const CAR_A = { uid: "2A:7E:A2:F1:62:80", mattelId: "AQBBrl5bAAAGAF0TKZcEKn6i8WKA" };
const CAR_B = { uid: "11:22:33:44:55:66", mattelId: "AQBBtODkAAAGAF0TKZcEESIzRFVm" };

beforeEach(() => {
  useGarageStore.setState({ cars: [] });
  useIdentityStore.setState({ links: {}, identifications: {}, seed: {} });
});

describe("recording a car read by the phone", () => {
  it("adds a new car to the garage and links its casting", () => {
    const outcome = recordPhoneScan(CAR_A, EMPTY_TALLY, 1000);

    expect(outcome).toMatchObject({ added: true, repeat: false, name: null });
    expect(outcome.tally.uids.size).toBe(1);
    expect(outcome.tally.added).toBe(1);
    expect(useGarageStore.getState().cars).toMatchObject([
      { uid: CAR_A.uid, detections: 1, firstSeen: 1000, bestMph: 0 },
    ]);
    expect(useIdentityStore.getState().links[CAR_A.uid]).toBe("41ae5e5b");
  });

  it("names the car when its casting is in the seed", () => {
    useIdentityStore.setState({ seed: { "41ae5e5b": "twin-mill" } });
    expect(recordPhoneScan(CAR_A, EMPTY_TALLY, 1000).name).toBe("Twin Mill");
  });

  it("counts a car already in the garage as scanned but not new", () => {
    useGarageStore.getState().recordDetection({ uid: CAR_A.uid, at: 500 });

    const outcome = recordPhoneScan(CAR_A, EMPTY_TALLY, 1000);

    expect(outcome).toMatchObject({ added: false, repeat: false });
    expect(outcome.tally.added).toBe(0);
    expect(useGarageStore.getState().cars[0]).toMatchObject({ detections: 2, lastSeen: 1000 });
  });

  it("records a car held to the phone twice in one session only once", () => {
    const first = recordPhoneScan(CAR_A, EMPTY_TALLY, 1000);
    const second = recordPhoneScan(CAR_A, first.tally, 2000);

    expect(second).toMatchObject({ added: false, repeat: true });
    expect(second.tally).toBe(first.tally);
    expect(useGarageStore.getState().cars[0]).toMatchObject({ detections: 1, lastSeen: 1000 });
  });

  it("tallies several cars across a session", () => {
    useGarageStore.getState().recordDetection({ uid: CAR_B.uid, at: 500 });
    const first = recordPhoneScan(CAR_A, EMPTY_TALLY, 1000);
    const second = recordPhoneScan(CAR_B, first.tally, 2000);

    expect(second.tally.uids.size).toBe(2);
    expect(second.tally.added).toBe(1);
    expect(useGarageStore.getState().cars).toHaveLength(2);
  });
});

describe("scan copy", () => {
  it("describes each read in the scan sheet", () => {
    const added = recordPhoneScan(CAR_A, EMPTY_TALLY, 1000);
    expect(scanReadMessage(added)).toBe(
      "Unidentified car: added. 1 car scanned. Hold the next car to keep going.",
    );
    const repeat = recordPhoneScan(CAR_A, added.tally, 2000);
    expect(scanReadMessage(repeat)).toContain("already scanned. 1 car scanned.");
    const known = recordPhoneScan(CAR_A, EMPTY_TALLY, 3000);
    expect(scanReadMessage(known)).toContain("already in your garage. 1 car scanned.");
  });

  it("explains a tag that could not be used", () => {
    expect(scanFailureMessage("badRead")).toContain("Couldn't read that car");
    expect(scanFailureMessage("notACar")).toContain("isn't a Hot Wheels id car");
    expect(scanFailureMessage("empty")).toContain("isn't a Hot Wheels id car");
  });

  it("summarises a finished session", () => {
    expect(scanSummary(EMPTY_TALLY)).toBeNull();
    expect(scanSummary({ uids: new Set(["a"]), added: 1 })).toBe("Scanned 1 car, all new");
    expect(scanSummary({ uids: new Set(["a", "b", "c"]), added: 1 })).toBe("Scanned 3 cars, 1 new");
    expect(scanSummary({ uids: new Set(["a", "b"]), added: 0 })).toBe(
      "Scanned 2 cars, all already in your garage",
    );
  });
});
