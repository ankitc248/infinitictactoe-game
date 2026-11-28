import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"

export default defineSchema({
  rooms: defineTable({
    code: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
    game: v.any(),
    timeoutJobId: v.optional(v.id("_scheduled_functions")),
  })
    .index("by_code", ["code"])
    .index("by_updated", ["updatedAt"]),
})
