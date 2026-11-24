import { describe, expect, it } from "vitest"
import { parsePick } from "./prompt"

describe("parsePick", () => {
  it("reads a pick wrapped in extra text", () => {
    expect(parsePick('sure {"pick": 1, "line": "there"} thanks', 4)).toEqual({ pick: 1, line: "there" })
  })

  it("rejects an index outside the menu", () => {
    expect(parsePick('{"pick": 9}', 3)).toBeNull()
  })
})
