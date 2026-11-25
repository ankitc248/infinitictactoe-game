import { describe, expect, it } from "vitest"
import { codeFromText } from "./join"

describe("codeFromText", () => {
  it("reads a camera link that kept the query", () => {
    expect(codeFromText("https://play.example/?join=482913")).toBe("482913")
  })

  it("reads a hash link", () => {
    expect(codeFromText("https://play.example/#/join/482913")).toBe("482913")
  })

  it("ignores other digits in the address", () => {
    expect(codeFromText("http://127.0.0.1:5173/?join=482913")).toBe("482913")
  })
})
