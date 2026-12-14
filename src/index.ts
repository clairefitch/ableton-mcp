#!/usr/bin/env node

/**
 * Ableton MCP Server
 *
 * Model Context Protocol server for controlling Ableton Live.
 * Communicates with a Max for Live WebSocket bridge device
 * running inside Ableton.
 *
 * Usage:
 *   npx ableton-mcp              # connects to localhost:9100
 *   npx ableton-mcp --port 9200  # custom port
 *   npx ableton-mcp --host 192.168.1.50  # remote machine
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { AbletonClient } from "./bridge/ableton-client.js";
import { RemoteScriptClient } from "./bridge/remote-script-client.js";
import { registerTrackTools } from "./tools/tracks.js";
import { registerRoutingTools } from "./tools/routing.js";
import { registerDeviceTools } from "./tools/devices.js";
import { registerMidiTools } from "./tools/midi.js";
import { registerTransportTools } from "./tools/transport.js";

// Parse CLI args
const args = process.argv.slice(2);
let port = 9100;
let host = "localhost";
let rsPort = 9878;
let rsHost = ""; // defaults to same as --host

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--port" && args[i + 1]) {
    port = parseInt(args[i + 1]);
    i++;
  } else if (args[i] === "--host" && args[i + 1]) {
    host = args[i + 1];
    i++;
  } else if (args[i] === "--rs-port" && args[i + 1]) {
    rsPort = parseInt(args[i + 1]);
    i++;
  } else if (args[i] === "--rs-host" && args[i + 1]) {
    rsHost = args[i + 1];
    i++;
  }
}

async function main() {
  // Create the Ableton WebSocket client (M4L bridge)
  const abletonClient = new AbletonClient(port, host);

  // Create the Remote Script TCP client (for device loading)
  // Default rs-host to same as the M4L bridge host (same machine running Ableton)
  const remoteScriptClient = new RemoteScriptClient(rsPort, rsHost || host);

  // Create the MCP server
  const server = new McpServer({
    name: "ableton-mcp",
    version: "0.1.0",
  });

  // Register all tool groups
  registerTrackTools(server, abletonClient);
  registerRoutingTools(server, abletonClient);
  registerDeviceTools(server, abletonClient, remoteScriptClient);
  registerMidiTools(server, abletonClient);
  registerTransportTools(server, abletonClient);

  // Connect to Ableton bridge
  try {
    await abletonClient.connect();
    console.error("Connected to Ableton Live bridge");
  } catch (err: any) {
    console.error(`Warning: Could not connect to Ableton bridge at ${host}:${port}`);
    console.error("Make sure Ableton Live is running with the MCP bridge M4L device loaded.");
    console.error("The MCP server will start anyway — tools will return errors until the bridge is available.");
  }

  // Start MCP server on stdio
  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error("Ableton MCP server running on stdio");

  // Handle shutdown
  process.on("SIGINT", () => {
    abletonClient.disconnect();
    process.exit(0);
  });

  process.on("SIGTERM", () => {
    abletonClient.disconnect();
    process.exit(0);
  });
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
