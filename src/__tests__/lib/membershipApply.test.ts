import { describe, expect, it } from "vitest";
import {
  missingForApplication,
  normalizePhone,
  splitPhone,
  shortName,
  validateApplication,
  type ApplicationInput,
} from "@/lib/membership/apply";

describe("normalizePhone", () => {
  it("accepts the common PH ways of writing a mobile", () => {
    expect(normalizePhone("0917 123 4567")).toBe("+63 9171234567");
    expect(normalizePhone("917-123-4567")).toBe("+63 9171234567");
    expect(normalizePhone("+639171234567")).toBe("+63 9171234567");
    expect(normalizePhone("+63 917 123 4567")).toBe("+63 9171234567");
    expect(normalizePhone("639171234567")).toBe("+63 9171234567");
  });

  it("keeps another country's code", () => {
    expect(normalizePhone("8123 4567", "+65")).toBe("+65 81234567");
    expect(normalizePhone("+65 8123 4567")).toBe("+6581234567");
  });

  it("rejects junk", () => {
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone("123")).toBeNull();
    expect(normalizePhone("0917 123 45678 9")).toBeNull();
    expect(normalizePhone("9171234567", "63")).toBeNull();
  });
});

describe("shortName", () => {
  it("gives first name and last initial", () => {
    expect(shortName("Lance Agril Gulfo")).toBe("Lance G.");
    expect(shortName("  bea  santos ")).toBe("bea S.");
    expect(shortName("Cher")).toBe("Cher");
    expect(shortName(null)).toBe("");
  });
});

const base: ApplicationInput = {
  name: "Lance Gulfo",
  nickname: "Qoqo",
  phone: "09171234567",
  referrerIds: [1, 2],
};

describe("validateApplication", () => {
  it("accepts the minimum and normalizes it", () => {
    const r = validateApplication({ ...base, name: " Lance   Gulfo ", email: " A@B.co " });
    expect(r).toEqual({
      ok: true,
      value: {
        name: "Lance Gulfo",
        nickname: "Qoqo",
        contact: "+63 9171234567",
        referrerIds: [1, 2],
        email: "a@b.co",
        forSomeoneElse: false,
        submittedByName: null,
      },
    });
  });

  it("needs two different members", () => {
    expect(missingForApplication({ ...base, referrerIds: [1, 1] })).toEqual(["1 more member"]);
    expect(missingForApplication({ ...base, referrerIds: [] })).toEqual(["2 more members"]);
  });

  it("lists everything missing in plain words", () => {
    expect(missingForApplication({ name: "", nickname: "", phone: "", referrerIds: [] })).toEqual([
      "your name",
      "a nickname",
      "your phone",
      "2 more members",
    ]);
    expect(missingForApplication({ ...base, phone: "12" })).toEqual(["a valid phone number"]);
    expect(missingForApplication({ ...base, email: "nope" })).toEqual(["a valid email"]);
  });

  it("asks a signed-out helper for their own name", () => {
    const friend = { ...base, forSomeoneElse: true };
    expect(missingForApplication(friend)).toEqual(["your own name"]);
    expect(missingForApplication({ ...friend, submitterIsMember: true })).toEqual([]);
    expect(missingForApplication({ ...friend, submittedByName: "Bea" })).toEqual([]);
    expect(missingForApplication({ ...friend, name: "" })[0]).toBe("their name");
  });
});

describe("splitPhone", () => {
  it("splits a stored application contact into code + number", () => {
    expect(splitPhone("+63 9171234567")).toEqual({ code: "+63", number: "9171234567" });
    expect(splitPhone("+65 81234567")).toEqual({ code: "+65", number: "81234567" });
    expect(splitPhone("+1 4155551234")).toEqual({ code: "+1", number: "4155551234" });
  });
  it("fixes a doubled country code and a PH trunk zero", () => {
    expect(splitPhone("+63 +639171234567")).toEqual({ code: "+63", number: "9171234567" });
    expect(splitPhone("+63 09171234567")).toEqual({ code: "+63", number: "9171234567" });
    expect(splitPhone("0917 123 4567")).toEqual({ code: "+63", number: "9171234567" });
  });
  it("rejects what it can't split", () => {
    expect(splitPhone("")).toBeNull();
    expect(splitPhone(null)).toBeNull();
    expect(splitPhone("+6581234567")).toBeNull();
    expect(splitPhone("call me")).toBeNull();
  });
});
