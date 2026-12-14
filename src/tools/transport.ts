/**
 * Transport and session state tools
 */

import { z } from "zod";
import { AbletonClient } from "../bridge/ableton-client.js";

export function registerTransportTools(server: any, client: AbletonClient) {

  server.tool(
    "set_tempo",
    "Set the session tempo in BPM",
    {
      bpm: z.number().min(20).max(999).describe("Tempo in BPM"),
    },
    async ({ bpm }: { bpm: number }) => {
      await client.send("set_tempo", { bpm });
      return { content: [{ type: "text" as const, text: `Tempo set to ${bpm} BPM` }] };
    }
  );

  server.tool(
    "set_time_signature",
    "Set the time signature",
    {
      numerator: z.number().min(1).max(99).describe("Beats per bar"),
      denominator: z.number().describe("Beat value (4 = quarter note, 8 = eighth, etc.)"),
    },
    async ({ numerator, denominator }: { numerator: number; denominator: number }) => {
      await client.send("set_time_signature", { numerator, denominator });
      return { content: [{ type: "text" as const, text: `Time signature set to ${numerator}/${denominator}` }] };
    }
  );

  server.tool(
    "play",
    "Start playback",
    {},
    async () => {
      await client.send("play");
      return { content: [{ type: "text" as const, text: "Playback started" }] };
    }
  );

  server.tool(
    "stop",
    "Stop playback",
    {},
    async () => {
      await client.send("stop");
      return { content: [{ type: "text" as const, text: "Playback stopped" }] };
    }
  );

  server.tool(
    "record",
    "Start recording",
    {},
    async () => {
      await client.send("record");
      return { content: [{ type: "text" as const, text: "Recording started" }] };
    }
  );

  server.tool(
    "stop_record",
    "Stop recording",
    {},
    async () => {
      await client.send("stop_record");
      return { content: [{ type: "text" as const, text: "Recording stopped" }] };
    }
  );

  server.tool(
    "create_scene",
    "Create a new scene",
    {
      index: z.number().optional().describe("Scene index to insert at (-1 or omit for end)"),
      name: z.string().optional().describe("Scene name"),
    },
    async ({ index, name }: { index?: number; name?: string }) => {
      await client.send("create_scene", { index });
      if (name) {
        const sceneIdx = index ?? -1;
        await client.send("set_scene_name", { sceneIndex: sceneIdx, name });
      }
      return { content: [{ type: "text" as const, text: `Created scene "${name || "untitled"}"` }] };
    }
  );

  server.tool(
    "fire_scene",
    "Launch/fire a scene",
    {
      sceneIndex: z.number().describe("Scene index to fire"),
    },
    async ({ sceneIndex }: { sceneIndex: number }) => {
      await client.send("fire_scene", { sceneIndex });
      return { content: [{ type: "text" as const, text: `Fired scene ${sceneIndex}` }] };
    }
  );

  server.tool(
    "get_session_state",
    "Get full session state: tracks, devices, tempo, transport status",
    {},
    async () => {
      const result = await client.send("get_session_state");
      return {
        content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
      };
    }
  );
}
