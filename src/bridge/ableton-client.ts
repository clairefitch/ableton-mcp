/**
 * WebSocket client that connects to the Ableton Live M4L bridge.
 */

import WebSocket from "ws";

export interface AbletonCommand {
  id: string;
  action: string;
  params?: Record<string, any>;
}

export interface AbletonResponse {
  id: string;
  success: boolean;
  result?: any;
  error?: string;
}

export class AbletonClient {
  private ws: WebSocket | null = null;
  private pendingRequests: Map<
    string,
    { resolve: (value: AbletonResponse) => void; reject: (err: Error) => void }
  > = new Map();
  private requestCounter = 0;
  private url: string;
  private reconnectInterval: NodeJS.Timeout | null = null;

  constructor(port: number = 9100, host: string = "localhost") {
    this.url = `ws://${host}:${port}`;
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url);

      this.ws.on("open", () => {
        console.error(`Connected to Ableton bridge at ${this.url}`);
        resolve();
      });

      this.ws.on("message", (data) => {
        try {
          const response: AbletonResponse = JSON.parse(data.toString());
          if (response.id && this.pendingRequests.has(response.id)) {
            const pending = this.pendingRequests.get(response.id)!;
            this.pendingRequests.delete(response.id);
            pending.resolve(response);
          }
        } catch (err) {
          console.error("Failed to parse response:", err);
        }
      });

      this.ws.on("close", () => {
        console.error("Disconnected from Ableton bridge");
        this.ws = null;
      });

      this.ws.on("error", (err) => {
        console.error("WebSocket error:", err.message);
        if (this.ws?.readyState !== WebSocket.OPEN) {
          reject(new Error(`Cannot connect to Ableton bridge at ${this.url}. Is the M4L device loaded?`));
        }
      });
    });
  }

  async send(action: string, params?: Record<string, any>): Promise<any> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("Not connected to Ableton. Is the M4L bridge device loaded and Live running?");
    }

    const id = `req_${++this.requestCounter}`;
    const command: AbletonCommand = { id, action, params };

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error(`Request timed out: ${action}`));
      }, 10000);

      this.pendingRequests.set(id, {
        resolve: (response) => {
          clearTimeout(timeout);
          if (response.success) {
            resolve(response.result);
          } else {
            reject(new Error(response.error || "Unknown error from Ableton"));
          }
        },
        reject: (err) => {
          clearTimeout(timeout);
          reject(err);
        },
      });

      this.ws!.send(JSON.stringify(command));
    });
  }

  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  disconnect(): void {
    if (this.reconnectInterval) {
      clearInterval(this.reconnectInterval);
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
