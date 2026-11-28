import { describe, expect, it } from "vitest"
import { clockSkew, secondsLeft } from "./clock"

describe("shared clock", () => {
  it("centers the server sample inside the round trip", () => {
    expect(clockSkew(1_000, 5_000, 1_200)).toBe(3_900)
  })

  it("shows the same whole seconds for one deadline", () => {
    expect(secondsLeft(10_400, 10_000, 5_000)).toBe(1)
    expect(secondsLeft(15_000, 10_000, 5_000)).toBe(5)
    expect(secondsLeft(10_000, 10_000, 5_000)).toBe(0)
    expect(secondsLeft(9_000, 10_400, 5_000)).toBe(0)
  })
})
