"""
AbletonMCPBridge - MIDI Remote Script for Ableton Live 11/12
Provides a TCP socket server for device loading via the Browser API.
Works alongside the Max for Live WebSocket bridge.
"""

import Live
import json
import socket
import threading
import traceback

DEFAULT_PORT = 9878
DEFAULT_HOST = "0.0.0.0"


def create_instance(c_instance):
    return AbletonMCPBridge(c_instance)


class AbletonMCPBridge:
    def __init__(self, c_instance):
        self._c_instance = c_instance
        self._song = c_instance.song()
        self._server_socket = None
        self._running = False
        self._uri_cache = {}
        self._pending_commands = []  # (params, result_queue, event) tuples
        self._start_server()

    def log(self, msg):
        self._c_instance.log_message("AbletonMCPBridge: " + str(msg))

    def _start_server(self):
        try:
            self._server_socket = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            self._server_socket.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            self._server_socket.bind((DEFAULT_HOST, DEFAULT_PORT))
            self._server_socket.listen(5)
            self._running = True

            thread = threading.Thread(target=self._accept_connections)
            thread.daemon = True
            thread.start()

            self.log("TCP server listening on {}:{}".format(DEFAULT_HOST, DEFAULT_PORT))
        except Exception as e:
            self.log("Failed to start server: " + str(e))

    def _accept_connections(self):
        while self._running:
            try:
                client, addr = self._server_socket.accept()
                self.log("Client connected from {}".format(addr))
                thread = threading.Thread(target=self._handle_client, args=(client,))
                thread.daemon = True
                thread.start()
            except Exception as e:
                if self._running:
                    self.log("Accept error: " + str(e))

    def _handle_client(self, client):
        buffer = b""
        try:
            while self._running:
                data = client.recv(4096)
                if not data:
                    break
                buffer += data
                try:
                    command = json.loads(buffer.decode("utf-8"))
                    buffer = b""
                    response = self._process_command(command)
                    client.sendall(json.dumps(response).encode("utf-8"))
                except json.JSONDecodeError:
                    # Incomplete data, keep buffering
                    continue
        except Exception as e:
            self.log("Client error: " + str(e))
        finally:
            client.close()

    def _process_command(self, command):
        try:
            action = command.get("action", "")
            params = command.get("params", {})

            if action == "ping":
                return {"success": True, "result": "pong"}

            elif action == "load_device":
                return self._load_device_on_main_thread(params)

            elif action == "search_browser":
                return self._search_browser(params)

            elif action == "list_browser_categories":
                return self._list_browser_categories()

            else:
                return {"success": False, "error": "Unknown action: " + action}

        except Exception as e:
            self.log("Command error: " + traceback.format_exc())
            return {"success": False, "error": str(e)}

    def _get_app(self):
        """Get the Live Application object."""
        return Live.Application.get_application()

    def _load_device_on_main_thread(self, params):
        """Queue device loading for the main thread via update_display."""
        result_queue = []
        event = threading.Event()
        self._pending_commands.append((params, result_queue, event))
        event.wait(timeout=15)
        if result_queue:
            return result_queue[0]
        return {"success": False, "error": "Timeout — Live main thread did not pick up the command"}

    def _load_device(self, params):
        """Load a device onto a track using the Browser API."""
        track_index = params.get("trackIndex", 0)
        device_name = params.get("deviceName", "")
        is_return = params.get("isReturn", False)
        device_uri = params.get("deviceUri", "")

        # Get the target track
        if is_return:
            tracks = list(self._song.return_tracks)
            if track_index < 0 or track_index >= len(tracks):
                return {"success": False, "error": "Return track index out of range"}
            track = tracks[track_index]
        else:
            tracks = list(self._song.tracks)
            if track_index < 0 or track_index >= len(tracks):
                return {"success": False, "error": "Track index out of range"}
            track = tracks[track_index]

        # Get the browser
        app = self._get_app()
        browser = app.browser

        # Find the browser item
        item = None
        if device_uri:
            item = self._find_browser_item_by_uri(browser, device_uri)
        if not item and device_name:
            item = self._find_browser_item_by_name(browser, device_name)

        if not item:
            return {
                "success": False,
                "error": "Device '{}' not found in browser".format(
                    device_uri or device_name
                )
            }

        if not item.is_loadable:
            return {
                "success": False,
                "error": "Device '{}' found but not loadable".format(item.name)
            }

        # Select the target track
        self._song.view.selected_track = track

        # Count devices before loading
        devices_before = len(track.devices)

        # Load the item
        browser.load_item(item)

        # Check if a new device appeared
        devices_after = len(track.devices)

        return {
            "success": True,
            "loaded": True,
            "deviceName": item.name,
            "trackName": track.name,
            "trackIndex": track_index,
            "isReturn": is_return,
            "uri": item.uri if hasattr(item, "uri") else "",
            "newDeviceCount": devices_after - devices_before
        }

    def _get_browser_roots(self, browser):
        """Get all searchable browser root categories."""
        roots = []
        for attr in [
            "instruments", "audio_effects", "midi_effects",
            "sounds", "drums", "plugins", "max_for_live",
            "user_library", "packs"
        ]:
            try:
                root = getattr(browser, attr, None)
                if root is not None:
                    roots.append((attr, root))
            except Exception:
                pass
        return roots

    def _find_browser_item_by_uri(self, browser, uri, max_depth=10):
        """Find a browser item by its URI."""
        # Check cache first
        if uri in self._uri_cache:
            return self._uri_cache[uri]

        for name, root in self._get_browser_roots(browser):
            item = self._walk_for_uri(root, uri, max_depth, 0)
            if item:
                self._uri_cache[uri] = item
                return item
        return None

    def _walk_for_uri(self, parent, uri, max_depth, depth):
        """Recursively walk browser tree looking for a URI match."""
        if depth > max_depth:
            return None
        try:
            if hasattr(parent, "uri") and parent.uri == uri:
                return parent
            if hasattr(parent, "children"):
                for child in parent.children:
                    result = self._walk_for_uri(child, uri, max_depth, depth + 1)
                    if result:
                        return result
        except Exception:
            pass
        return None

    def _find_browser_item_by_name(self, browser, name, max_depth=4):
        """Find a browser item by name (case-insensitive)."""
        name_lower = name.lower().strip()

        # Determine which roots to search based on common device names
        audio_effects = [
            "compressor", "glue compressor", "eq eight", "eq three",
            "reverb", "delay", "chorus", "phaser", "flanger",
            "auto filter", "auto pan", "beat repeat", "corpus",
            "erosion", "frequency shifter", "gate", "grain delay",
            "limiter", "looper", "multiband dynamics", "overdrive",
            "pedal", "ping pong delay", "redux", "resonators",
            "saturator", "spectrum", "tuner", "utility", "vinyl distortion",
            "vocoder", "echo", "hybrid reverb", "spectral resonator",
            "spectral time", "shifter", "drift", "channel eq",
            "convolution reverb", "convolution reverb pro"
        ]
        midi_effects = [
            "arpeggiator", "chord", "note length", "pitch",
            "random", "scale", "velocity"
        ]
        instruments = [
            "simpler", "sampler", "analog", "collision", "electric",
            "operator", "tension", "wavetable", "drift", "meld",
            "drum rack", "instrument rack"
        ]

        # Search most likely category first
        priority_roots = []
        other_roots = []
        for attr, root in self._get_browser_roots(browser):
            if name_lower in audio_effects and attr == "audio_effects":
                priority_roots.append((attr, root))
            elif name_lower in midi_effects and attr == "midi_effects":
                priority_roots.append((attr, root))
            elif name_lower in instruments and attr == "instruments":
                priority_roots.append((attr, root))
            else:
                other_roots.append((attr, root))

        # Search priority roots first, then others
        for attr, root in priority_roots + other_roots:
            item = self._walk_for_name(root, name_lower, max_depth, 0)
            if item:
                self.log("Found '{}' in category '{}'".format(name, attr))
                return item

        self.log("Device '{}' not found in any browser category".format(name))
        return None

    def _walk_for_name(self, parent, name_lower, max_depth, depth):
        """Recursively walk browser tree looking for a name match."""
        if depth > max_depth:
            return None
        try:
            if hasattr(parent, "children"):
                for child in parent.children:
                    child_name = child.name.lower().strip() if hasattr(child, "name") else ""
                    if child_name == name_lower and hasattr(child, "is_loadable") and child.is_loadable:
                        return child
                    if hasattr(child, "is_folder") and child.is_folder:
                        result = self._walk_for_name(child, name_lower, max_depth, depth + 1)
                        if result:
                            return result
        except Exception:
            pass
        return None

    def _search_browser(self, params):
        """Search the browser for items matching a query."""
        query = params.get("query", "").lower()
        max_results = params.get("maxResults", 20)

        app = self._get_app()
        browser = app.browser

        results = []
        for attr, root in self._get_browser_roots(browser):
            self._collect_matches(root, query, results, max_results, 0, 3)
            if len(results) >= max_results:
                break

        return {"success": True, "results": results}

    def _collect_matches(self, parent, query, results, max_results, depth, max_depth):
        """Collect browser items matching the query."""
        if depth > max_depth or len(results) >= max_results:
            return
        try:
            if hasattr(parent, "children"):
                for child in parent.children:
                    if len(results) >= max_results:
                        return
                    child_name = child.name if hasattr(child, "name") else ""
                    if query in child_name.lower():
                        is_loadable = child.is_loadable if hasattr(child, "is_loadable") else False
                        results.append({
                            "name": child_name,
                            "uri": child.uri if hasattr(child, "uri") else "",
                            "is_loadable": is_loadable,
                            "is_folder": child.is_folder if hasattr(child, "is_folder") else False
                        })
                    if hasattr(child, "is_folder") and child.is_folder:
                        self._collect_matches(child, query, results, max_results, depth + 1, max_depth)
        except Exception:
            pass

    def _list_browser_categories(self):
        """List available browser categories."""
        app = self._get_app()
        browser = app.browser

        categories = []
        for attr, root in self._get_browser_roots(browser):
            count = 0
            try:
                count = len(list(root.children))
            except Exception:
                pass
            categories.append({"name": attr, "childCount": count})

        return {"success": True, "categories": categories}

    def disconnect(self):
        """Called when the script is disconnected."""
        self._running = False
        if self._server_socket:
            try:
                self._server_socket.close()
            except Exception:
                pass
        self.log("Disconnected")

    def suggest_input_port(self):
        return ""

    def suggest_output_port(self):
        return ""

    def can_lock_to_devices(self):
        return False

    def connect_script_instances(self, instanciated_scripts):
        pass

    def request_rebuild_midi_map(self):
        pass

    def build_midi_map(self, midi_map_handle):
        pass

    def receive_midi(self, midi_bytes):
        pass

    def refresh_state(self):
        pass

    def update_display(self):
        """Called by Live on the main thread ~10x/sec. Process pending commands here."""
        while self._pending_commands:
            params, result_queue, event = self._pending_commands.pop(0)
            try:
                result = self._load_device(params)
                result_queue.append(result)
            except Exception as e:
                self.log("Main thread load error: " + traceback.format_exc())
                result_queue.append({"success": False, "error": str(e)})
            event.set()
