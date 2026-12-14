/**
 * Track management tools
 */

import { z } from "zod";
import { AbletonClient } from "../bridge/ableton-client.js";

export function registerTrackTools(server: any, client: AbletonClient) {

  server.tool(
    "create_track",
    "Create a new audio or MIDI track in Ableton Live",
    {
      type: z.enum(["midi", "audio"]).describe("Track type"),
      name: z.string().optional().describe("Track name"),
      index: z.number().optional().describe("Position to insert at (-1 or omit for end)"),
      color: z.number().optional().describe("Track color as Ableton color index"),
    },
    async ({ type, name, index, color }: { type: string; name?: string; index?: number; color?: number }) => {
      const action = type === "midi" ? "create_midi_track" : "create_audio_track";
      const result = await client.send(action, { index: index ?? -1 });

      if (name) {
        await client.send("set_track_name", { trackIndex: result.trackIndex, name });
      }
      if (color !== undefined) {
        await client.send("set_track_color", { trackIndex: result.trackIndex, color });
      }

      return {
        content: [{ type: "text" as const, text: `Created ${type} track "${name || "untitled"}" at index ${result.trackIndex}` }],
      };
    }
  );

  server.tool(
    "create_return_track",
    "Create a new return track in Ableton Live",
    {
      name: z.string().optional().describe("Return track name"),
      color: z.number().optional().describe("Track color"),
    },
    async ({ name, color }: { name?: string; color?: number }) => {
      const result = await client.send("create_return_track");

      if (name) {
        await client.send("set_track_name", { trackIndex: result.returnIndex, name, isReturn: true });
      }
      if (color !== undefined) {
        await client.send("set_track_color", { trackIndex: result.returnIndex, color, isReturn: true });
      }

      return {
        content: [{ type: "text" as const, text: `Created return track "${name || "untitled"}" at return index ${result.returnIndex}` }],
      };
    }
  );

  server.tool(
    "delete_track",
    "Delete a track by index",
    {
      trackIndex: z.number().describe("Index of the track to delete"),
    },
    async ({ trackIndex }: { trackIndex: number }) => {
      await client.send("delete_track", { trackIndex });
      return {
        content: [{ type: "text" as const, text: `Deleted track at index ${trackIndex}` }],
      };
    }
  );

  server.tool(
    "set_track_name",
    "Rename a track",
    {
      trackIndex: z.number().describe("Track index"),
      name: z.string().describe("New track name"),
      isReturn: z.boolean().optional().describe("True if this is a return track"),
    },
    async ({ trackIndex, name, isReturn }: { trackIndex: number; name: string; isReturn?: boolean }) => {
      await client.send("set_track_name", { trackIndex, name, isReturn });
      return {
        content: [{ type: "text" as const, text: `Renamed track ${trackIndex} to "${name}"` }],
      };
    }
  );

  server.tool(
    "set_track_color",
    "Set track color",
    {
      trackIndex: z.number().describe("Track index"),
      color: z.number().describe("Ableton color index (0-69)"),
      isReturn: z.boolean().optional().describe("True if this is a return track"),
    },
    async ({ trackIndex, color, isReturn }: { trackIndex: number; color: number; isReturn?: boolean }) => {
      await client.send("set_track_color", { trackIndex, color, isReturn });
      return {
        content: [{ type: "text" as const, text: `Set track ${trackIndex} color to ${color}` }],
      };
    }
  );

  server.tool(
    "set_track_volume",
    "Set track volume (0.0 to 1.0, where 0.85 ≈ 0dB)",
    {
      trackIndex: z.number().describe("Track index"),
      volume: z.number().min(0).max(1).describe("Volume (0.0–1.0, 0.85 ≈ 0dB)"),
      isReturn: z.boolean().optional().describe("True if this is a return track"),
    },
    async ({ trackIndex, volume, isReturn }: { trackIndex: number; volume: number; isReturn?: boolean }) => {
      await client.send("set_track_volume", { trackIndex, volume, isReturn });
      return {
        content: [{ type: "text" as const, text: `Set track ${trackIndex} volume to ${volume}` }],
      };
    }
  );

  server.tool(
    "set_track_mute",
    "Mute or unmute a track",
    {
      trackIndex: z.number().describe("Track index"),
      mute: z.boolean().describe("True to mute"),
      isReturn: z.boolean().optional().describe("True if this is a return track"),
    },
    async ({ trackIndex, mute, isReturn }: { trackIndex: number; mute: boolean; isReturn?: boolean }) => {
      await client.send("set_track_mute", { trackIndex, mute, isReturn });
      return {
        content: [{ type: "text" as const, text: `${mute ? "Muted" : "Unmuted"} track ${trackIndex}` }],
      };
    }
  );

  server.tool(
    "set_track_solo",
    "Solo or unsolo a track",
    {
      trackIndex: z.number().describe("Track index"),
      solo: z.boolean().describe("True to solo"),
      isReturn: z.boolean().optional().describe("True if this is a return track"),
    },
    async ({ trackIndex, solo, isReturn }: { trackIndex: number; solo: boolean; isReturn?: boolean }) => {
      await client.send("set_track_solo", { trackIndex, solo, isReturn });
      return {
        content: [{ type: "text" as const, text: `${solo ? "Soloed" : "Unsoloed"} track ${trackIndex}` }],
      };
    }
  );

  server.tool(
    "set_track_arm",
    "Arm or disarm a track for recording",
    {
      trackIndex: z.number().describe("Track index"),
      arm: z.boolean().describe("True to arm"),
    },
    async ({ trackIndex, arm }: { trackIndex: number; arm: boolean }) => {
      await client.send("set_track_arm", { trackIndex, arm });
      return {
        content: [{ type: "text" as const, text: `${arm ? "Armed" : "Disarmed"} track ${trackIndex}` }],
      };
    }
  );

  server.tool(
    "get_track_info",
    "Get information about a track",
    {
      trackIndex: z.number().describe("Track index"),
      isReturn: z.boolean().optional().describe("True if this is a return track"),
    },
    async ({ trackIndex, isReturn }: { trackIndex: number; isReturn?: boolean }) => {
      const result = await client.send("get_track_info", { trackIndex, isReturn });
      return {
        content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
      };
    }
  );
}
