import { describe, it, expect } from "vitest";
import { homeFor, landsOnOwnPage, NO_HEALTH_DATA_TEXT } from "./rehab";
import { roleLabel, roleWordSv } from "./invites";

describe("homeFor", () => {
  it("sends every role to its own start page", () => {
    expect(homeFor("admin")).toBe("dashboard");
    expect(homeFor("coach")).toBe("dashboard");
    expect(homeFor("member")).toBe("myplan");
    expect(homeFor("physio")).toBe("patients");
    expect(homeFor("patient")).toBe("myrehab");
  });
  it("falls back to Home for no role", () => {
    expect(homeFor(null)).toBe("member");
  });
});

describe("landsOnOwnPage", () => {
  it("is true for clients, physios and patients only", () => {
    expect(landsOnOwnPage("member")).toBe(true);
    expect(landsOnOwnPage("physio")).toBe(true);
    expect(landsOnOwnPage("patient")).toBe(true);
    expect(landsOnOwnPage("coach")).toBe(false);
    expect(landsOnOwnPage("admin")).toBe(false);
  });
});

describe("role words", () => {
  it("labels roles in the app and in the mail", () => {
    expect(roleLabel("member")).toBe("client");
    expect(roleLabel("patient")).toBe("patient");
    expect(roleWordSv("physio")).toBe("fysioterapeut");
    expect(roleWordSv("patient")).toBe("patient");
    expect(roleWordSv("member")).toBe("klient");
    expect(roleWordSv("coach")).toBe("coach");
  });
  it("warns about health data and names Cosmic", () => {
    expect(NO_HEALTH_DATA_TEXT.includes("Cosmic")).toBe(true);
  });
});
