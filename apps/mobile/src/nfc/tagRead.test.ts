import { describe, expect, it } from "vitest";

import { interpretPhoneTag, type PhoneNdefRecord } from "./tagRead";

const MATTEL_ID = "AQBBrl5bAAAGAF0TKZcEKn6i8WKA";
const UID = "2A:7E:A2:F1:62:80";

/** An NDEF URI record as iOS reports it: prefix code 0x02 = "https://www.". */
function uriRecord(rest: string, prefix = 0x02): PhoneNdefRecord {
  return { tnf: 1, type: [0x55], payload: [prefix, ...Array.from(rest, (c) => c.charCodeAt(0))] };
}

describe("interpreting a tag read by the phone", () => {
  it("reads the uid and Mattel id from a car's URI record", () => {
    expect(interpretPhoneTag({ ndefMessage: [uriRecord(`pid.mattel/${MATTEL_ID}`)] })).toEqual({
      ok: true,
      uid: UID,
      mattelId: MATTEL_ID,
    });
  });

  it("accepts the record type as a string, as Android reports it", () => {
    const record = { ...uriRecord(`pid.mattel/${MATTEL_ID}`), type: "U" };
    expect(interpretPhoneTag({ ndefMessage: [record] })).toMatchObject({ ok: true, uid: UID });
  });

  it("accepts a hardware UID that agrees with the embedded one", () => {
    const tag = { id: "042A7EA2F16280", ndefMessage: [uriRecord(`pid.mattel/${MATTEL_ID}`)] };
    expect(interpretPhoneTag(tag)).toMatchObject({ ok: true, uid: UID });
  });

  it("rejects a read whose hardware UID contradicts the embedded one", () => {
    const tag = { id: "04112233445566", ndefMessage: [uriRecord(`pid.mattel/${MATTEL_ID}`)] };
    expect(interpretPhoneTag(tag)).toEqual({ ok: false, reason: "badRead" });
  });

  it("rejects a Mattel id too short to carry the tag UID", () => {
    expect(interpretPhoneTag({ ndefMessage: [uriRecord("pid.mattel/AQBBtODk")] })).toEqual({
      ok: false,
      reason: "badRead",
    });
  });

  it("reports a tag with some other link as not a car", () => {
    expect(interpretPhoneTag({ ndefMessage: [uriRecord("example.com/hello")] })).toEqual({
      ok: false,
      reason: "notACar",
    });
  });

  it("ignores non-URI records", () => {
    const text = { tnf: 1, type: [0x54], payload: [0x02, 0x65, 0x6e, 0x68, 0x69] };
    expect(interpretPhoneTag({ ndefMessage: [text] })).toEqual({ ok: false, reason: "notACar" });
    expect(
      interpretPhoneTag({ ndefMessage: [text, uriRecord(`pid.mattel/${MATTEL_ID}`)] }),
    ).toMatchObject({ ok: true, uid: UID });
  });

  it("reports a tag with no NDEF message as empty", () => {
    expect(interpretPhoneTag({})).toEqual({ ok: false, reason: "empty" });
    expect(interpretPhoneTag({ ndefMessage: [] })).toEqual({ ok: false, reason: "empty" });
  });
});
