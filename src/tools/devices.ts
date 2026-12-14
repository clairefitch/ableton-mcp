/**
 * Device and plugin tools — load stock effects and instruments, control parameters
 */

import { z } from "zod";
import { AbletonClient } from "../bridge/ableton-client.js";
import { RemoteScriptClient } from "../bridge/remote-script-client.js";

export function registerDeviceTools(server: any, client: AbletonClient, rsClient?: RemoteScriptClient) {

  server.tool(
    "get_available_devices",
    "List all available Ableton stock effects and instruments",
    {},
    async () => {
      const result = await client.send("get_available_devices");
      return {
        content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.tool(
    "load_device",
    "Load an Ableton stock device (effect or instrument) onto a track. Uses the Python Remote Script for browser access.",
    {
      trackIndex: z.number().describe("Track index"),
      deviceName: z.string().describe("Device name (e.g. 'Compressor', 'EQ Eight', 'Glue Compressor', 'Wavetable', 'Sampler')"),
      deviceUri: z.string().optional().describe("Optional browser URI for exact device match"),
      isReturn: z.boolean().optional().describe("True if this is a return track"),
    },
    async ({ trackIndex, deviceName, deviceUri, isReturn }: {
      trackIndex: number; deviceName: string; deviceUri?: string; isReturn?: boolean;
    }) => {
      if (!rsClient) {
        throw new Error(
          "Remote Script client not configured. Device loading requires the AbletonMCPBridge Remote Script. " +
          "Install it in Ableton's MIDI Remote Scripts folder and restart Live."
        );
      }
      const result = await rsClient.send("load_device", {
        trackIndex,
        deviceName,
        deviceUri,
        isReturn: isReturn || false,
      });
      const info = result.newDeviceCount !== undefined
        ? ` (${result.newDeviceCount} device(s) added)`
        : "";
      return {
        content: [{
          type: "text" as const,
          text: `Loaded ${result.deviceName || deviceName} on ${result.trackName || `track ${trackIndex}`}${info}`,
        }],
      };
    }
  );

  server.tool(
    "search_browser",
    "Search Ableton's browser for devices, instruments, effects, and presets",
    {
      query: z.string().describe("Search query (e.g. 'compressor', 'reverb', 'sampler')"),
      maxResults: z.number().optional().describe("Maximum results to return (default 20)"),
    },
    async ({ query, maxResults }: { query: string; maxResults?: number }) => {
      if (!rsClient) {
        throw new Error("Remote Script client not configured. Browser search requires the AbletonMCPBridge Remote Script.");
      }
      const result = await rsClient.send("search_browser", { query, maxResults });
      return {
        content: [{ type: "text" as const, text: JSON.stringify(result.results, null, 2) }],
      };
    }
  );

  server.tool(
    "get_device_parameters",
    "Get all parameters and their current values for a device",
    {
      trackIndex: z.number().describe("Track index"),
      deviceIndex: z.number().describe("Device index in the chain (0 = first device)"),
      isReturn: z.boolean().optional().describe("True if this is a return track"),
    },
    async ({ trackIndex, deviceIndex, isReturn }: { trackIndex: number; deviceIndex: number; isReturn?: boolean }) => {
      const result = await client.send("get_device_parameters", { trackIndex, deviceIndex, isReturn });
      return {
        content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.tool(
    "set_device_parameter",
    "Set a specific parameter on a device (use get_device_parameters first to find parameter indices)",
    {
      trackIndex: z.number().describe("Track index"),
      deviceIndex: z.number().describe("Device index in the chain"),
      paramIndex: z.number().describe("Parameter index"),
      value: z.number().describe("Parameter value (check min/max from get_device_parameters)"),
      isReturn: z.boolean().optional().describe("True if this is a return track"),
    },
    async ({ trackIndex, deviceIndex, paramIndex, value, isReturn }: {
      trackIndex: number; deviceIndex: number; paramIndex: number; value: number; isReturn?: boolean;
    }) => {
      await client.send("set_device_parameter", { trackIndex, deviceIndex, paramIndex, value, isReturn });
      return {
        content: [{ type: "text" as const, text: `Set parameter ${paramIndex} on device ${deviceIndex} (track ${trackIndex}) to ${value}` }],
      };
    }
  );

  server.tool(
    "set_device_enabled",
    "Enable or disable (bypass) a device",
    {
      trackIndex: z.number().describe("Track index"),
      deviceIndex: z.number().describe("Device index in the chain"),
      enabled: z.boolean().describe("True to enable, false to bypass"),
      isReturn: z.boolean().optional().describe("True if this is a return track"),
    },
    async ({ trackIndex, deviceIndex, enabled, isReturn }: {
      trackIndex: number; deviceIndex: number; enabled: boolean; isReturn?: boolean;
    }) => {
      await client.send("set_device_enabled", { trackIndex, deviceIndex, enabled, isReturn });
      return {
        content: [{ type: "text" as const, text: `${enabled ? "Enabled" : "Disabled"} device ${deviceIndex} on track ${trackIndex}` }],
      };
    }
  );
}
