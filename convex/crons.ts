import { cronJobs } from "convex/server"
import { internal } from "./_generated/api"

const crons = cronJobs()

crons.interval("prune abandoned lobbies", { hours: 1 }, internal.game.pruneLobbies, {})

export default crons
