/**
 * Routing and send tools
 */

import { z } from "zod";
import { AbletonClient } from "../bridge/ableton-client.js";

export function registerRoutingTools(server: any, client: AbletonClient) {

  server.tool(
    "set_send_level",
    "Set the send level from a track to a return track (0.0 to 1.0)",
    {
      trackIndex: z.number().describe("Source track index"),
      sendIndex: z.number().describe("Send index (0 = first return, 1 = second, etc.)"),
      level: z.number().min(0).max(1).describe("Send level (0.0–1.0, 0.85 ≈ 0dB)"),
    },
    async ({ trackIndex, sendIndex, level }: { trackIndex: number; sendIndex: number; level: number }) => {
      await client.send("set_send_level", { trackIndex, sendIndex, level });
      return {
        content: [{ type: "text" as const, text: `Set track ${trackIndex} send ${sendIndex} level to ${level}` }],
      };
    }
  );
}
