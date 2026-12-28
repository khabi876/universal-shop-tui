/**
 * Same-Wi-Fi WebSocket synchronization client.
 * Connects to an authenticated LAN host running on ws://<host>:<port>.
 * Automatically reconnects on disconnect and queues operations safely in SQLite.
 */
import type { DbClient } from '@/db/types';
import { listSyncOperations, markSyncAcked, markSyncFailed } from '@/db/repositories/auditAndSync';

export interface LanSyncStatus {
  connected: boolean;
  endpoint: string;
  lastError: string | null;
  lastSyncAt: string | null;
}

export class LanSyncClient {
  private ws: WebSocket | null = null;
  private endpoint = '';
  private token = '';
  private reconnectTimer: number | null = null;
  private stopped = true;
  private onStatus: (status: LanSyncStatus) => void;

  constructor(onStatus: (status: LanSyncStatus) => void) {
    this.onStatus = onStatus;
  }

  connect(endpoint: string, token: string): void {
    this.endpoint = endpoint.trim();
    this.token = token.trim();
    this.stopped = false;
    this.openSocket();
  }

  private openSocket(): void {
    if (this.stopped || !this.endpoint) return;
    try {
      this.ws = new WebSocket(this.endpoint);
      this.ws.onopen = () => {
        this.ws?.send(JSON.stringify({ type: 'auth', token: this.token }));
        this.onStatus({
          connected: true,
          endpoint: this.endpoint,
          lastError: null,
          lastSyncAt: new Date().toISOString(),
        });
      };
      this.ws.onerror = () => {
        this.onStatus({
          connected: false,
          endpoint: this.endpoint,
          lastError: 'Unable to reach LAN sync host.',
          lastSyncAt: null,
        });
      };
      this.ws.onclose = () => {
        this.onStatus({
          connected: false,
          endpoint: this.endpoint,
          lastError: this.stopped ? null : 'Disconnected from LAN host. Retrying...',
          lastSyncAt: null,
        });
        if (!this.stopped) {
          this.reconnectTimer = window.setTimeout(() => this.openSocket(), 5000);
        }
      };
    } catch (err) {
      this.onStatus({
        connected: false,
        endpoint: this.endpoint,
        lastError: err instanceof Error ? err.message : 'Invalid WebSocket URL.',
        lastSyncAt: null,
      });
    }
  }

  async pushPending(db: DbClient, shopId: string): Promise<number> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('Not connected to a LAN sync host.');
    }
    const ops = await listSyncOperations(db, shopId, 50);
    const pending = ops.filter((o) => o.status === 'pending' || o.status === 'failed');
    let sent = 0;
    for (const op of pending) {
      try {
        this.ws.send(JSON.stringify({ type: 'operation', operation: op }));
        await markSyncAcked(db, op.operation_id);
        sent += 1;
      } catch (err) {
        await markSyncFailed(db, op.operation_id, err instanceof Error ? err.message : 'Send failed');
      }
    }
    return sent;
  }

  disconnect(): void {
    this.stopped = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.onStatus({
      connected: false,
      endpoint: this.endpoint,
      lastError: null,
      lastSyncAt: null,
    });
  }
}
