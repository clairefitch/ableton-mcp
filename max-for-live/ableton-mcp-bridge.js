/**
 * Ableton MCP Bridge — Max for Live JavaScript
 *
 * WebSocket server that runs inside Ableton Live via Max for Live.
 * Receives JSON commands from the MCP server and executes them
 * against the Live Object Model (LOM).
 *
 * Drop this into a Max for Live MIDI device on any track.
 */

// Max for Live globals
autowatch = 1;
inlets = 1;
outlets = 1;

var WebSocketServer = null;
var ws = null;
var PORT = 9100;

// ============================================================
// LOM Helpers
// ============================================================

function liveAPI(path) {
	var api = new LiveAPI(null, path);
	return api;
}

function getLiveSet() {
	return liveAPI("live_set");
}

function getTrack(trackIndex) {
	return liveAPI("live_set tracks " + trackIndex);
}

function getReturnTrack(returnIndex) {
	return liveAPI("live_set return_tracks " + returnIndex);
}

function getMasterTrack() {
	return liveAPI("live_set master_track");
}

// ============================================================
// Track Operations
// ============================================================

function createMidiTrack(index) {
	var ls = getLiveSet();
	if (index === undefined || index === -1) {
		index = parseInt(ls.get("tracks").length / 2);
	}
	ls.call("create_midi_track", index);
	return { trackIndex: index };
}

function createAudioTrack(index) {
	var ls = getLiveSet();
	if (index === undefined || index === -1) {
		index = parseInt(ls.get("tracks").length / 2);
	}
	ls.call("create_audio_track", index);
	return { trackIndex: index };
}

function createReturnTrack() {
	var ls = getLiveSet();
	ls.call("create_return_track");
	var returns = ls.get("return_tracks");
	return { returnIndex: (returns.length / 2) - 1 };
}

function deleteTrack(trackIndex) {
	var ls = getLiveSet();
	ls.call("delete_track", trackIndex);
	return { deleted: trackIndex };
}

function setTrackName(trackIndex, name, isReturn) {
	var track;
	if (isReturn) {
		track = getReturnTrack(trackIndex);
	} else {
		track = getTrack(trackIndex);
	}
	track.set("name", name);
	return { trackIndex: trackIndex, name: name };
}

function setTrackColor(trackIndex, color, isReturn) {
	var track;
	if (isReturn) {
		track = getReturnTrack(trackIndex);
	} else {
		track = getTrack(trackIndex);
	}
	track.set("color", color);
	return { trackIndex: trackIndex, color: color };
}

function setTrackVolume(trackIndex, volume, isReturn) {
	var track;
	if (isReturn) {
		track = getReturnTrack(trackIndex);
	} else {
		track = getTrack(trackIndex);
	}
	var mixer = new LiveAPI(null, track.path + " mixer_device volume");
	mixer.set("value", volume);
	return { trackIndex: trackIndex, volume: volume };
}

function setTrackPan(trackIndex, pan, isReturn) {
	var track;
	if (isReturn) {
		track = getReturnTrack(trackIndex);
	} else {
		track = getTrack(trackIndex);
	}
	var mixer = new LiveAPI(null, track.path + " mixer_device panning");
	mixer.set("value", pan);
	return { trackIndex: trackIndex, pan: pan };
}

function setTrackMute(trackIndex, mute, isReturn) {
	var track;
	if (isReturn) {
		track = getReturnTrack(trackIndex);
	} else {
		track = getTrack(trackIndex);
	}
	track.set("mute", mute ? 1 : 0);
	return { trackIndex: trackIndex, mute: mute };
}

function setTrackSolo(trackIndex, solo, isReturn) {
	var track;
	if (isReturn) {
		track = getReturnTrack(trackIndex);
	} else {
		track = getTrack(trackIndex);
	}
	track.set("solo", solo ? 1 : 0);
	return { trackIndex: trackIndex, solo: solo };
}

function setTrackArm(trackIndex, arm) {
	var track = getTrack(trackIndex);
	track.set("arm", arm ? 1 : 0);
	return { trackIndex: trackIndex, arm: arm };
}

function getTrackInfo(trackIndex, isReturn) {
	var track;
	if (isReturn) {
		track = getReturnTrack(trackIndex);
	} else {
		track = getTrack(trackIndex);
	}
	return {
		name: track.get("name").toString(),
		color: parseInt(track.get("color")),
		mute: parseInt(track.get("mute")) === 1,
		solo: parseInt(track.get("solo")) === 1,
		hasAudioInput: parseInt(track.get("has_audio_input")) === 1,
		hasMidiInput: parseInt(track.get("has_midi_input")) === 1
	};
}

// ============================================================
// Routing / Sends
// ============================================================

function setSendLevel(trackIndex, sendIndex, level) {
	var send = liveAPI("live_set tracks " + trackIndex + " mixer_device sends " + sendIndex);
	send.set("value", level);
	return { trackIndex: trackIndex, sendIndex: sendIndex, level: level };
}

function setSendPrePost(trackIndex, sendIndex, pre) {
	// LOM doesn't directly expose pre/post on sends in older versions
	// In Live 11+, we can access this via the send's linked property
	// This is a known limitation — may need workaround
	post("Warning: Pre/post send toggle has limited LOM support\n");
	return { trackIndex: trackIndex, sendIndex: sendIndex, pre: pre, warning: "Pre/post may not be available via LOM in all Live versions" };
}

// ============================================================
// Group Tracks
// ============================================================

function groupTracks(trackIndices) {
	var ls = getLiveSet();
	// Select the tracks first, then group
	// LOM approach: we need to use live_set.create_group_track or fold
	// In practice, grouping via LOM requires selecting tracks in the UI
	// This is a known LOM limitation — partial support
	post("Warning: Track grouping via LOM has limitations. Consider manual grouping.\n");
	return { trackIndices: trackIndices, warning: "Track grouping support is partial in LOM" };
}

// ============================================================
// Device Operations
// ============================================================

function getAvailableDevices() {
	// Return commonly used stock device URIs
	return {
		effects: {
			"Compressor": "Compressor",
			"EQ Eight": "EQ Eight",
			"EQ Three": "EQ Three",
			"Utility": "Utility",
			"Saturator": "Saturator",
			"Auto Filter": "Auto Filter",
			"Reverb": "Reverb",
			"Delay": "Delay",
			"Chorus-Ensemble": "Chorus-Ensemble",
			"Phaser-Flanger": "Phaser-Flanger",
			"Redux": "Redux",
			"Erosion": "Erosion",
			"Vinyl Distortion": "Vinyl Distortion",
			"Gate": "Gate",
			"Glue Compressor": "Glue Compressor",
			"Limiter": "Limiter",
			"Multiband Dynamics": "Multiband Dynamics",
			"Spectrum": "Spectrum",
			"Tuner": "Tuner",
			"Auto Pan": "Auto Pan",
			"Beat Repeat": "Beat Repeat",
			"Corpus": "Corpus",
			"Frequency Shifter": "Frequency Shifter",
			"Grain Delay": "Grain Delay",
			"Looper": "Looper",
			"Resonators": "Resonators",
			"Vocoder": "Vocoder"
		},
		instruments: {
			"Wavetable": "Wavetable",
			"Operator": "Operator",
			"Simpler": "Simpler",
			"Sampler": "Sampler",
			"Analog": "Analog",
			"Collision": "Collision",
			"Drift": "Drift",
			"Electric": "Electric",
			"Tension": "Tension",
			"Drum Rack": "Drum Rack",
			"Instrument Rack": "Instrument Rack"
		}
	};
}

function loadDevice(trackIndex, deviceName, isReturn) {
	var track;
	if (isReturn) {
		track = getReturnTrack(trackIndex);
	} else {
		track = getTrack(trackIndex);
	}

	// Use the browser to load a device
	// LOM approach: live_set tracks N devices — we can use
	// the Live browser to load by URI
	var browser = liveAPI("live_app browser");

	// For stock devices, we use the device browser
	// This searches and loads the device
	post("Loading device: " + deviceName + " on track " + trackIndex + "\n");

	// Alternative: use Max's live.drop or the application_view approach
	// The most reliable LOM method is via the browser:
	browser.call("load_item", deviceName);

	return { trackIndex: trackIndex, device: deviceName };
}

function getDeviceParameters(trackIndex, deviceIndex, isReturn) {
	var path;
	if (isReturn) {
		path = "live_set return_tracks " + trackIndex + " devices " + deviceIndex;
	} else {
		path = "live_set tracks " + trackIndex + " devices " + deviceIndex;
	}
	var device = liveAPI(path);
	var params = device.get("parameters");
	var result = [];

	for (var i = 0; i < params.length; i += 2) {
		if (params[i] === "id") {
			var paramPath = path + " parameters " + (i / 2);
			var param = liveAPI(paramPath);
			result.push({
				index: i / 2,
				name: param.get("name").toString(),
				value: parseFloat(param.get("value")),
				min: parseFloat(param.get("min")),
				max: parseFloat(param.get("max"))
			});
		}
	}

	return { trackIndex: trackIndex, deviceIndex: deviceIndex, parameters: result };
}

function setDeviceParameter(trackIndex, deviceIndex, paramIndex, value, isReturn) {
	var path;
	if (isReturn) {
		path = "live_set return_tracks " + trackIndex + " devices " + deviceIndex + " parameters " + paramIndex;
	} else {
		path = "live_set tracks " + trackIndex + " devices " + deviceIndex + " parameters " + paramIndex;
	}
	var param = liveAPI(path);
	param.set("value", value);
	return { trackIndex: trackIndex, deviceIndex: deviceIndex, paramIndex: paramIndex, value: value };
}

function setDeviceEnabled(trackIndex, deviceIndex, enabled, isReturn) {
	var path;
	if (isReturn) {
		path = "live_set return_tracks " + trackIndex + " devices " + deviceIndex;
	} else {
		path = "live_set tracks " + trackIndex + " devices " + deviceIndex;
	}
	var device = liveAPI(path);
	device.set("is_active", enabled ? 1 : 0);
	return { trackIndex: trackIndex, deviceIndex: deviceIndex, enabled: enabled };
}

// ============================================================
// MIDI Operations
// ============================================================

function createMidiClip(trackIndex, clipSlotIndex, length) {
	var clipSlot = liveAPI("live_set tracks " + trackIndex + " clip_slots " + clipSlotIndex);
	clipSlot.call("create_clip", length);
	return { trackIndex: trackIndex, clipSlotIndex: clipSlotIndex, length: length };
}

function setClipNotes(trackIndex, clipSlotIndex, notes) {
	var clip = liveAPI("live_set tracks " + trackIndex + " clip_slots " + clipSlotIndex + " clip");

	// Remove existing notes
	clip.call("select_all_notes");
	clip.call("replace_selected_notes");
	clip.call("notes", notes.length);

	for (var i = 0; i < notes.length; i++) {
		var n = notes[i];
		clip.call("note",
			n.pitch,          // MIDI pitch (0-127)
			n.startTime,      // start in beats
			n.duration,       // duration in beats
			n.velocity,       // velocity (1-127)
			n.mute || 0       // mute flag
		);
	}
	clip.call("done");

	return { trackIndex: trackIndex, clipSlotIndex: clipSlotIndex, noteCount: notes.length };
}

function getMidiNotes(trackIndex, clipSlotIndex) {
	var clip = liveAPI("live_set tracks " + trackIndex + " clip_slots " + clipSlotIndex + " clip");
	clip.call("select_all_notes");
	var notes = clip.call("get_selected_notes");
	return { trackIndex: trackIndex, clipSlotIndex: clipSlotIndex, notes: notes };
}

function setClipLoop(trackIndex, clipSlotIndex, loopStart, loopEnd, looping) {
	var clip = liveAPI("live_set tracks " + trackIndex + " clip_slots " + clipSlotIndex + " clip");
	clip.set("looping", looping ? 1 : 0);
	if (loopStart !== undefined) clip.set("loop_start", loopStart);
	if (loopEnd !== undefined) clip.set("loop_end", loopEnd);
	return { trackIndex: trackIndex, clipSlotIndex: clipSlotIndex, loopStart: loopStart, loopEnd: loopEnd };
}

function setClipName(trackIndex, clipSlotIndex, name) {
	var clip = liveAPI("live_set tracks " + trackIndex + " clip_slots " + clipSlotIndex + " clip");
	clip.set("name", name);
	return { trackIndex: trackIndex, clipSlotIndex: clipSlotIndex, name: name };
}

// ============================================================
// Scene Operations
// ============================================================

function createScene(index) {
	var ls = getLiveSet();
	ls.call("create_scene", index === undefined ? -1 : index);
	return { sceneIndex: index };
}

function fireScene(sceneIndex) {
	var scene = liveAPI("live_set scenes " + sceneIndex);
	scene.call("fire");
	return { sceneIndex: sceneIndex };
}

function setSceneName(sceneIndex, name) {
	var scene = liveAPI("live_set scenes " + sceneIndex);
	scene.set("name", name);
	return { sceneIndex: sceneIndex, name: name };
}

function setSceneTempo(sceneIndex, tempo) {
	var scene = liveAPI("live_set scenes " + sceneIndex);
	scene.set("tempo", tempo);
	return { sceneIndex: sceneIndex, tempo: tempo };
}

// ============================================================
// Transport
// ============================================================

function setTempo(bpm) {
	var ls = getLiveSet();
	ls.set("tempo", bpm);
	return { tempo: bpm };
}

function setTimeSignature(numerator, denominator) {
	var ls = getLiveSet();
	ls.set("signature_numerator", numerator);
	ls.set("signature_denominator", denominator);
	return { numerator: numerator, denominator: denominator };
}

function play() {
	var ls = getLiveSet();
	ls.set("is_playing", 1);
	return { playing: true };
}

function stop() {
	var ls = getLiveSet();
	ls.set("is_playing", 0);
	return { playing: false };
}

function record() {
	var ls = getLiveSet();
	ls.set("record_mode", 1);
	return { recording: true };
}

function stopRecord() {
	var ls = getLiveSet();
	ls.set("record_mode", 0);
	return { recording: false };
}

// ============================================================
// Session State
// ============================================================

function getSessionState() {
	var ls = getLiveSet();
	var trackCount = ls.get("tracks").length / 2;
	var returnCount = ls.get("return_tracks").length / 2;
	var sceneCount = ls.get("scenes").length / 2;

	var tracks = [];
	for (var i = 0; i < trackCount; i++) {
		var t = getTrack(i);
		var deviceCount = t.get("devices").length / 2;
		var devices = [];
		for (var d = 0; d < deviceCount; d++) {
			var dev = liveAPI("live_set tracks " + i + " devices " + d);
			devices.push({
				index: d,
				name: dev.get("name").toString(),
				className: dev.get("class_name").toString(),
				isActive: parseInt(dev.get("is_active")) === 1
			});
		}
		tracks.push({
			index: i,
			name: t.get("name").toString(),
			color: parseInt(t.get("color")),
			mute: parseInt(t.get("mute")) === 1,
			solo: parseInt(t.get("solo")) === 1,
			isGroupTrack: parseInt(t.get("is_foldable")) === 1,
			devices: devices
		});
	}

	var returns = [];
	for (var r = 0; r < returnCount; r++) {
		var rt = getReturnTrack(r);
		returns.push({
			index: r,
			name: rt.get("name").toString(),
			color: parseInt(rt.get("color"))
		});
	}

	return {
		tempo: parseFloat(ls.get("tempo")),
		signatureNumerator: parseInt(ls.get("signature_numerator")),
		signatureDenominator: parseInt(ls.get("signature_denominator")),
		isPlaying: parseInt(ls.get("is_playing")) === 1,
		trackCount: trackCount,
		returnTrackCount: returnCount,
		sceneCount: sceneCount,
		tracks: tracks,
		returnTracks: returns
	};
}

// ============================================================
// Command Router
// ============================================================

function handleCommand(cmd) {
	try {
		var action = cmd.action;
		var params = cmd.params || {};
		var result;

		switch (action) {
			// Track operations
			case "create_midi_track":
				result = createMidiTrack(params.index); break;
			case "create_audio_track":
				result = createAudioTrack(params.index); break;
			case "create_return_track":
				result = createReturnTrack(); break;
			case "delete_track":
				result = deleteTrack(params.trackIndex); break;
			case "set_track_name":
				result = setTrackName(params.trackIndex, params.name, params.isReturn); break;
			case "set_track_color":
				result = setTrackColor(params.trackIndex, params.color, params.isReturn); break;
			case "set_track_volume":
				result = setTrackVolume(params.trackIndex, params.volume, params.isReturn); break;
			case "set_track_pan":
				result = setTrackPan(params.trackIndex, params.pan, params.isReturn); break;
			case "set_track_mute":
				result = setTrackMute(params.trackIndex, params.mute, params.isReturn); break;
			case "set_track_solo":
				result = setTrackSolo(params.trackIndex, params.solo, params.isReturn); break;
			case "set_track_arm":
				result = setTrackArm(params.trackIndex, params.arm); break;
			case "get_track_info":
				result = getTrackInfo(params.trackIndex, params.isReturn); break;

			// Routing
			case "set_send_level":
				result = setSendLevel(params.trackIndex, params.sendIndex, params.level); break;

			// Devices
			case "get_available_devices":
				result = getAvailableDevices(); break;
			case "load_device":
				result = loadDevice(params.trackIndex, params.deviceName, params.isReturn); break;
			case "get_device_parameters":
				result = getDeviceParameters(params.trackIndex, params.deviceIndex, params.isReturn); break;
			case "set_device_parameter":
				result = setDeviceParameter(params.trackIndex, params.deviceIndex, params.paramIndex, params.value, params.isReturn); break;
			case "set_device_enabled":
				result = setDeviceEnabled(params.trackIndex, params.deviceIndex, params.enabled, params.isReturn); break;

			// MIDI
			case "create_midi_clip":
				result = createMidiClip(params.trackIndex, params.clipSlotIndex, params.length); break;
			case "set_clip_notes":
				result = setClipNotes(params.trackIndex, params.clipSlotIndex, params.notes); break;
			case "get_midi_notes":
				result = getMidiNotes(params.trackIndex, params.clipSlotIndex); break;
			case "set_clip_loop":
				result = setClipLoop(params.trackIndex, params.clipSlotIndex, params.loopStart, params.loopEnd, params.looping); break;
			case "set_clip_name":
				result = setClipName(params.trackIndex, params.clipSlotIndex, params.name); break;

			// Scenes
			case "create_scene":
				result = createScene(params.index); break;
			case "fire_scene":
				result = fireScene(params.sceneIndex); break;
			case "set_scene_name":
				result = setSceneName(params.sceneIndex, params.name); break;
			case "set_scene_tempo":
				result = setSceneTempo(params.sceneIndex, params.tempo); break;

			// Transport
			case "set_tempo":
				result = setTempo(params.bpm); break;
			case "set_time_signature":
				result = setTimeSignature(params.numerator, params.denominator); break;
			case "play":
				result = play(); break;
			case "stop":
				result = stop(); break;
			case "record":
				result = record(); break;
			case "stop_record":
				result = stopRecord(); break;

			// Session state
			case "get_session_state":
				result = getSessionState(); break;

			default:
				result = { error: "Unknown action: " + action };
		}

		return { id: cmd.id, success: true, result: result };

	} catch (e) {
		return { id: cmd.id, success: false, error: e.message || String(e) };
	}
}

// ============================================================
// WebSocket Server (Max for Live)
// ============================================================

// Max for Live uses a different WebSocket mechanism via [jweb] or Node for Max
// This bridge uses Node for Max (n4m) for WebSocket support

// Message handler from Max patch
function anything() {
	var args = arrayfromargs(messagename, arguments);

	if (args[0] === "port") {
		PORT = parseInt(args[1]);
		post("Port set to: " + PORT + "\n");
		return;
	}

	if (args[0] === "command") {
		// Command received as JSON string
		try {
			var cmd = JSON.parse(args.slice(1).join(" "));
			var response = handleCommand(cmd);
			outlet(0, JSON.stringify(response));
		} catch (e) {
			outlet(0, JSON.stringify({ error: "Parse error: " + e.message }));
		}
		return;
	}
}

// Initialization
function bang() {
	post("Ableton MCP Bridge initialized\n");
	post("Ready to receive commands\n");
	outlet(0, "ready");
}

post("Ableton MCP Bridge loaded. Send bang to initialize.\n");
