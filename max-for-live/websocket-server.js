/**
 * Node for Max — WebSocket server
 *
 * Runs inside Max for Live via [node.script].
 * Bridges WebSocket connections from the MCP server to the
 * Max/JS environment where the LOM is accessible.
 */

const WebSocket = require("ws");
const Max = require("max-api");

const PORT = 9100;
let wss = null;
let clients = new Set();

async function start() {
	wss = new WebSocket.Server({ port: PORT });

	wss.on("connection", (ws) => {
		clients.add(ws);
		Max.post(`Client connected. Total clients: ${clients.size}`);

		ws.on("message", async (data) => {
			try {
				const message = JSON.parse(data.toString());
				Max.post(`Received command: ${message.action}`);

				// Forward the command to the Max/JS environment
				// The LOM bridge script handles execution
				const response = await Max.outlet("command", JSON.stringify(message));

				// Send the response back
				ws.send(JSON.stringify(response));
			} catch (err) {
				ws.send(JSON.stringify({
					success: false,
					error: `Server error: ${err.message}`
				}));
			}
		});

		ws.on("close", () => {
			clients.delete(ws);
			Max.post(`Client disconnected. Total clients: ${clients.size}`);
		});

		ws.on("error", (err) => {
			Max.post(`WebSocket error: ${err.message}`);
			clients.delete(ws);
		});

		// Send ready acknowledgment
		ws.send(JSON.stringify({ type: "connected", port: PORT }));
	});

	Max.post(`Ableton MCP WebSocket server running on port ${PORT}`);
}

// Handle responses coming back from the LOM bridge
Max.addHandler("response", (responseJson) => {
	try {
		const response = JSON.parse(responseJson);
		// Broadcast to all connected clients
		// In practice there should be only one (the MCP server)
		for (const client of clients) {
			if (client.readyState === WebSocket.OPEN) {
				client.send(JSON.stringify(response));
			}
		}
	} catch (err) {
		Max.post(`Error sending response: ${err.message}`);
	}
});

Max.addHandler("stop", () => {
	if (wss) {
		for (const client of clients) {
			client.close();
		}
		wss.close();
		Max.post("WebSocket server stopped");
	}
});

start().catch((err) => {
	Max.post(`Failed to start server: ${err.message}`);
});
