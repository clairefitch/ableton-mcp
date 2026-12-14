# Ableton MCP

An [MCP (Model Context Protocol)](https://modelcontextprotocol.io) server for **Ableton Live**. Control tracks, devices, instruments, MIDI, routing, and transport from Claude or any MCP-compatible client.

## How It Works

```
                                                              ┌─────────────────────────┐
                                                         ┌──► │  Max for Live Bridge    │
┌─────────────┐     stdio      ┌─────────────┐  WS 9100 │    │  (tracks, MIDI, routing)│
│  MCP Client  │ ◄────────────► │  MCP Server  │ ◄────────┤    └─────────────────────────┘
│  (Claude)    │                │  (Node.js)   │          │    ┌─────────────────────────┐
└─────────────┘                └─────────────┘  TCP 9878 │    │  Python Remote Script   │
                                                         └──► │  (device loading/browser)│
                                                              └─────────────────────────┘
                                                                         │
                                                                         ▼
                                                               Live Object Model (LOM)
                                                               + Browser API
```

The system has three parts:

1. **Max for Live device** — a WebSocket server inside Ableton with full LOM access for tracks, MIDI, routing, transport and device parameters
2. **Python Remote Script** — a TCP server inside Ableton's Python environment with full Browser API access for loading devices (instruments and effects)
3. **MCP server** — a Node.js process that exposes Ableton operations as MCP tools over stdio, routing commands to the appropriate bridge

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

### 3. Install the Python Remote Script (for device loading)

This component gives Claude access to Ableton's Browser API for loading instruments and effects onto tracks.

1. Copy the `remote-script/AbletonMCPBridge/` folder to your Ableton MIDI Remote Scripts directory:
   - **Windows**: `C:\ProgramData\Ableton\Live 12\Resources\MIDI Remote Scripts\AbletonMCPBridge\`
   - **macOS**: `/Applications/Ableton Live 12.app/Contents/App-Resources/MIDI Remote Scripts/AbletonMCPBridge/`
2. Open Ableton Live → Preferences → Link, Tempo & MIDI
3. Under **Control Surface**, select **AbletonMCPBridge** from the dropdown
4. The TCP server starts automatically on port 9878

### 4. Configure your MCP client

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

#### With a remote machine (e.g. MCP server on a Raspberry Pi, Ableton on a Windows PC)

```json
{
  "mcpServers": {
    "ableton": {
      "command": "npx",
      "args": [
        "ableton-mcp",
        "--host", "192.168.1.50", "--port", "9100",
        "--rs-host", "192.168.1.50", "--rs-port", "9878"
      ]
    }
  }
}
```

## Usage Examples

Once connected, you can ask Claude to build sessions, load devices, write MIDI, and mix — all from natural language.

### Session building
- *"Create 8 audio tracks for drum stems with a Compressor and EQ Eight on each"*
- *"Set up a mixing template with 4 return tracks: reverb, delay, parallel compression, and saturation"*
- *"Build a sound design session with 3 Wavetable synths and 2 Operator basses, colour-coded by type"*

### Device loading and control
- *"Load Wavetable on track 1 and set up a low-pass filter with resonance at 60%"*
- *"Add a Glue Compressor to the master bus with 4:1 ratio, slow attack, and auto release"*
- *"Search the browser for reverb and show me what's available"*
- *"Put an Auto Filter on track 3 and set the cutoff to 2kHz"*

### MIDI composition
- *"Write a 4-bar MIDI pattern for a C minor chord progression: Cm - Ab - Eb - Bb"*
- *"Create a 16-step hi-hat pattern with velocity accents on every 4th note"*
- *"Add a bass line in E minor, eighth notes, following the root of each chord"*

### Transport and session
- *"Set the tempo to 140 BPM in 3/4 time"*
- *"Create 8 scenes and name them Intro, Verse 1, Chorus 1, Bridge, Verse 2, Chorus 2, Outro, End"*
- *"Show me everything in the current session — tracks, devices, and routing"*

### Mixing and routing
- *"Route tracks 1-4 to return track A with send levels at -6dB"*
- *"Set up parallel compression: create a return track with Glue Compressor at 10:1, blend at -12dB from the drum tracks"*
- *"Solo track 3 and mute tracks 7 and 8"*

## Known Limitations

- **Track grouping** — the LOM can't create or assign group tracks, so you'll need to group manually in Ableton (select tracks → Ctrl/Cmd+G)
- **Pre/post send toggle** has limited LOM support in some Live versions
- **Third-party plugins** (VST/AU) — loading via the browser is experimental; stock Ableton devices are fully supported
- **Arrangement view** operations (clip placement on the timeline) are not yet implemented
- **Audio clip** operations (warping, transposing) are not yet implemented

## Architecture

Two bridges run inside Ableton:

- **M4L WebSocket bridge** (`max-for-live/`) — handles tracks, MIDI, routing, transport and device parameter control via the LiveAPI. Uses Node for Max for the WebSocket layer.
- **Python Remote Script** (`remote-script/AbletonMCPBridge/`) — handles device loading and browser search via the full Browser API, which is only accessible from Python. Runs a TCP socket server on port 9878.

The MCP server routes commands to the appropriate bridge:
- `tools/tracks.ts` — track CRUD and properties → M4L
- `tools/routing.ts` — sends and routing → M4L
- `tools/devices.ts` — load devices (→ Remote Script), get/set parameters (→ M4L)
- `tools/midi.ts` — clip and note operations → M4L
- `tools/transport.ts` — tempo, transport, scenes, session state → M4L

## Contributing

Contributions welcome! Areas that need work:

- [ ] Pre-built `.amxd` device for easy installation
- [ ] Arrangement view clip operations
- [ ] Audio clip warping and transposition
- [ ] Track grouping (LOM limitation — may need workarounds)
- [ ] Automation lane access
- [ ] Max for Live device parameter mapping
- [ ] Third-party VST/AU plugin loading improvements
- [ ] Undo/redo support
- [ ] Clip launch and scene follow actions

## License

MIT
