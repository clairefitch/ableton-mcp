/**
 * TCP client that connects to the AbletonMCPBridge Python Remote Script.
 * Used for device loading and browser operations that require Python-level access.
 */

import * as net from "net";

export class RemoteScriptClient {
  private host: string;
  private port: number;

  constructor(port: number = 9878, host: string = "localhost") {
    this.host = host;
    this.port = port;
  }

  async send(action: string, params?: Record<string, any>): Promise<any> {
    return new Promise((resolve, reject) => {
      const client = new net.Socket();
      let buffer = "";

      const timeout = setTimeout(() => {
        client.destroy();
        reject(new Error(`Remote Script request timed out: ${action}`));
      }, 15000);

      client.connect(this.port, this.host, () => {
        const command = JSON.stringify({ action, params: params || {} });
        client.write(command);
      });

      client.on("data", (data) => {
        buffer += data.toString();
        try {
          const response = JSON.parse(buffer);
          clearTimeout(timeout);
          client.destroy();
          if (response.success) {
            resolve(response);
          } else {
            reject(new Error(response.error || "Unknown error from Remote Script"));
          }
        } catch {
          // Incomplete JSON, keep buffering
        }
      });

      client.on("error", (err) => {
        clearTimeout(timeout);
        reject(
          new Error(
            `Cannot connect to Ableton Remote Script at ${this.host}:${this.port}. ` +
            `Is the AbletonMCPBridge Remote Script installed and Live running? (${err.message})`
          )
        );
      });

      client.on("close", () => {
        clearTimeout(timeout);
      });
    });
  }

  async ping(): Promise<boolean> {
    try {
      await this.send("ping");
      return true;
    } catch {
      return false;
    }
  }
}
