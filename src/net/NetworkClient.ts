import type { ClientMessage, ServerMessage } from '@shared/types';

export type NetListener = (msg: ServerMessage) => void;

export class NetworkClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<NetListener>();
  public playerId: string | null = null;
  public connected = false;
  public latencyMs = 0;
  private pingTimer = 0;

  public onMessage(listener: NetListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public connect(customUrl?: string): Promise<boolean> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(true);
    }
    this.disconnect();

    const url =
      customUrl && customUrl.trim().length > 0
        ? customUrl.trim()
        : `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws`;

    return new Promise((resolve) => {
      let settled = false;
      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.disconnect();
          resolve(false);
        }
      }, 2800);

      try {
        const ws = new WebSocket(url);
        this.ws = ws;

        ws.onopen = () => {
          this.connected = true;
          this.startPingLoop();
          if (!settled) {
            settled = true;
            window.clearTimeout(timeout);
            resolve(true);
          }
        };

        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data)) as ServerMessage;
            if (msg.type === 'welcome') {
              this.playerId = msg.id;
            } else if (msg.type === 'pong') {
              this.latencyMs = Math.max(1, Math.round(performance.now() - msg.t));
            }
            for (const fn of this.listeners) fn(msg);
          } catch {
            // Ignore malformed packets
          }
        };

        ws.onclose = () => {
          this.connected = false;
          this.stopPingLoop();
          if (!settled) {
            settled = true;
            window.clearTimeout(timeout);
            resolve(false);
          }
        };

        ws.onerror = () => {
          if (!settled) {
            settled = true;
            window.clearTimeout(timeout);
            resolve(false);
          }
        };
      } catch {
        window.clearTimeout(timeout);
        resolve(false);
      }
    });
  }

  public send(msg: ClientMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public disconnect() {
    this.stopPingLoop();
    this.connected = false;
    this.playerId = null;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }

  private startPingLoop() {
    this.stopPingLoop();
    this.pingTimer = window.setInterval(() => {
      this.send({ type: 'ping', t: performance.now() });
    }, 3000);
  }

  private stopPingLoop() {
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = 0;
    }
  }
}
