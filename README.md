# Ableton MCP

An [MCP (Model Context Protocol)](https://modelcontextprotocol.io) server for **Ableton Live**. Control tracks, devices, instruments, MIDI, routing, and transport from Claude or any MCP-compatible client.

## How It Works

```
┌─────────────┐     stdio      ┌─────────────┐   WebSocket   ┌─────────────────────────┐
│  MCP Client  │ ◄────────────► │  MCP Server  │ ◄───────────► │  Max for Live Bridge    │
│  (Claude)    │                │  (Node.js)   │   port 9100   │  (inside Ableton Live)  │
└─────────────┘                └─────────────┘               └─────────────────────────┘
                                                                       │
                                                                       ▼
                                                              Live Object Model (LOM)
```

The system has two parts:

1. **Max for Live device** — a WebSocket server that runs inside Ableton Live and has full access to the Live Object Model (LOM)
2. **MCP server** — a Node.js process that exposes Ableton operations as MCP tools over stdio

## Features

### Tracks
- Create audio and MIDI tracks
- Create return tracks
- Delete, rename, colour, mute, solo, arm tracks
- Set volume and pan

### Routing
- Set send levels from tracks to return tracks
- Route tracks through groups

### Devices (Effects & Instruments)
- Load any Ableton stock effect: Compressor, EQ Eight, Utility, Reverb, Delay, Glue Compressor, Saturator, Auto Filter, and more
- Load any Ableton stock instrument: Wavetable, Operator, Simpler, Sampler, Drift, Analog, Collision, Drum Rack, and more
- Get and set device parameters
- Enable/disable (bypass) devices

### MIDI
- Create MIDI clips with specified length
- Write notes (pitch, velocity, start time, duration)
- Read notes from existing clips
- Set clip loop points and names

### Transport & Session
- Set tempo and time signature
- Play, stop, record
- Create and fire scenes
- Get full session state (all tracks, devices, parameters)

## Requirements

- **Ableton Live 11 or 12** (Suite or Standard with Max for Live)
- **Node.js 18+**
- **Max for Live** (included with Suite, available as add-on for Standard)

## Installation

### 1. Install the MCP server

```bash
npm install -g ableton-mcp
```

Or clone and build from source:

```bash
git clone https://github.com/YOUR_USERNAME/ableton-mcp.git
cd ableton-mcp
npm install
npm run build
```

### 2. Install the Max for Live bridge device

1. Open Ableton Live
2. Copy the `max-for-live/` folder contents into a new Max for Live MIDI Effect device
3. The device uses **Node for Max** (`[node.script]`) to run the WebSocket server and a **`[js]`** object for the LOM bridge
4. Drop the device on any MIDI track — it starts the WebSocket server on port 9100

Alternatively, a pre-built `.amxd` device will be provided in releases.

### 3. Configure your MCP client

#### Claude Desktop / claude.ai

Add to your Claude MCP settings:

```json
{
  "mcpServers": {
    "ableton": {
      "command": "npx",
      "args": ["ableton-mcp"]
    }
  }
}
```

#### With a remote machine (e.g. Ableton on a different computer)

```json
{
  "mcpServers": {
    "ableton": {
      "command": "npx",
      "args": ["ableton-mcp", "--host", "192.168.1.50", "--port", "9100"]
    }
  }
}
```

## Usage Examples

Once connected, you can ask Claude things like:

- *"Create an orchestral template with strings, brass, winds and percussion groups, each with parallel compression return tracks"*
- *"Write a 4-bar MIDI pattern for a C minor chord progression: Cm - Ab - Eb - Bb"*
- *"Load Wavetable on track 1 and set up a low-pass filter sweep"*
- *"Set the tempo to 120 BPM and create 8 scenes"*
- *"Show me what's in the current session"*
- *"Add a Compressor and EQ Eight to the drum bus, set the compressor ratio to 4:1 with a slow attack"*

## Known Limitations

- **Track grouping** via LOM is limited — you may need to group tracks manually in Ableton
- **Pre/post send toggle** has limited LOM support in some Live versions
- **Third-party plugins** can't be loaded by name via LOM — stock Ableton devices only for now
- **Arrangement view** operations (clip placement on the timeline) are not yet implemented
- **Audio clip** operations (warping, transposing) are not yet implemented
- **Browser search** for presets is experimental

## Architecture

The LOM bridge (`ableton-mcp-bridge.js`) handles all Ableton communication. It's a standard Max for Live JavaScript file with full access to the `LiveAPI` object. The WebSocket layer (`websocket-server.js`) runs via Node for Max and handles the network transport.

The MCP server is organised into tool modules:
- `tools/tracks.ts` — track CRUD and properties
- `tools/routing.ts` — sends and routing
- `tools/devices.ts` — load devices, get/set parameters
- `tools/midi.ts` — clip and note operations
- `tools/transport.ts` — tempo, transport, scenes, session state

## Contributing

Contributions welcome! Areas that need work:

- [ ] Pre-built `.amxd` device for easy installation
- [ ] Arrangement view clip operations
- [ ] Audio clip warping and transposition
- [ ] Browser preset loading
- [ ] Track grouping improvements
- [ ] Automation lane access
- [ ] Max for Live device parameter mapping
- [ ] Third-party plugin loading via browse-and-load
- [ ] Undo/redo support

## License

MIT
