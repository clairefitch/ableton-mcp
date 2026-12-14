/**
 * MIDI clip and note tools
 */

import { z } from "zod";
import { AbletonClient } from "../bridge/ableton-client.js";

const NoteSchema = z.object({
  pitch: z.number().min(0).max(127).describe("MIDI note number (60 = middle C)"),
  startTime: z.number().min(0).describe("Start time in beats"),
  duration: z.number().min(0).describe("Duration in beats"),
  velocity: z.number().min(1).max(127).describe("Note velocity"),
  mute: z.boolean().optional().describe("Mute this note"),
});

export function registerMidiTools(server: any, client: AbletonClient) {

  server.tool(
    "create_midi_clip",
    "Create a new empty MIDI clip in a clip slot",
    {
      trackIndex: z.number().describe("MIDI track index"),
      clipSlotIndex: z.number().describe("Clip slot / scene index (0 = first scene)"),
      length: z.number().describe("Clip length in beats (4 = one bar at 4/4)"),
      name: z.string().optional().describe("Clip name"),
    },
    async ({ trackIndex, clipSlotIndex, length, name }: {
      trackIndex: number; clipSlotIndex: number; length: number; name?: string;
    }) => {
      await client.send("create_midi_clip", { trackIndex, clipSlotIndex, length });
      if (name) {
        await client.send("set_clip_name", { trackIndex, clipSlotIndex, name });
      }
      return {
        content: [{ type: "text" as const, text: `Created ${length}-beat MIDI clip "${name || "untitled"}" on track ${trackIndex}, slot ${clipSlotIndex}` }],
      };
    }
  );

  server.tool(
    "set_clip_notes",
    "Write MIDI notes into an existing clip (replaces existing notes)",
    {
      trackIndex: z.number().describe("Track index"),
      clipSlotIndex: z.number().describe("Clip slot index"),
      notes: z.array(NoteSchema).describe("Array of MIDI notes to write"),
    },
    async ({ trackIndex, clipSlotIndex, notes }: {
      trackIndex: number; clipSlotIndex: number; notes: z.infer<typeof NoteSchema>[];
    }) => {
      await client.send("set_clip_notes", { trackIndex, clipSlotIndex, notes });
      return {
        content: [{ type: "text" as const, text: `Wrote ${notes.length} notes to clip on track ${trackIndex}, slot ${clipSlotIndex}` }],
      };
    }
  );

  server.tool(
    "get_midi_notes",
    "Read MIDI notes from a clip",
    {
      trackIndex: z.number().describe("Track index"),
      clipSlotIndex: z.number().describe("Clip slot index"),
    },
    async ({ trackIndex, clipSlotIndex }: { trackIndex: number; clipSlotIndex: number }) => {
      const result = await client.send("get_midi_notes", { trackIndex, clipSlotIndex });
      return {
        content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.tool(
    "set_clip_loop",
    "Set loop properties on a clip",
    {
      trackIndex: z.number().describe("Track index"),
      clipSlotIndex: z.number().describe("Clip slot index"),
      looping: z.boolean().describe("Enable or disable looping"),
      loopStart: z.number().optional().describe("Loop start in beats"),
      loopEnd: z.number().optional().describe("Loop end in beats"),
    },
    async ({ trackIndex, clipSlotIndex, looping, loopStart, loopEnd }: {
      trackIndex: number; clipSlotIndex: number; looping: boolean; loopStart?: number; loopEnd?: number;
    }) => {
      await client.send("set_clip_loop", { trackIndex, clipSlotIndex, looping, loopStart, loopEnd });
      return {
        content: [{ type: "text" as const, text: `Set loop ${looping ? "on" : "off"} for clip on track ${trackIndex}, slot ${clipSlotIndex}` }],
      };
    }
  );

  server.tool(
    "set_clip_name",
    "Rename a clip",
    {
      trackIndex: z.number().describe("Track index"),
      clipSlotIndex: z.number().describe("Clip slot index"),
      name: z.string().describe("New clip name"),
    },
    async ({ trackIndex, clipSlotIndex, name }: { trackIndex: number; clipSlotIndex: number; name: string }) => {
      await client.send("set_clip_name", { trackIndex, clipSlotIndex, name });
      return {
        content: [{ type: "text" as const, text: `Renamed clip to "${name}"` }],
      };
    }
  );
}
