// Cloudflare D1 save client with a strict minimal write strategy.
//
// Reads happen once when the player signs in (login returns save_data).
// Writes happen only on: explicit sign out, tab hide / browser close
// (keepalive fetch), critical checkpoints, and a 3-minute timer when dirty.

import type {
  CharacterAppearance,
  PartyCounters,
  PartyInventory,
  SkillsState,
  Upgrades,
  WornEquipment,
} from './progression';

export interface SaveData {
  version: number;
  appearance: CharacterAppearance;
  skills: SkillsState;
  gp: number;
  inventory: PartyInventory;
  worn_equipment: WornEquipment;
  bank: PartyInventory;
  quests: Record<string, unknown>;
  last_safe_pos: { x: number; z: number; yaw: number };
  upgrades?: Upgrades;
  counters?: PartyCounters;
  shortcut_unlocked?: boolean;
  rift_unlocked?: boolean;
}

export type SaveCheckpoint = 'bank' | 'level-up' | 'boss' | 'pvp-death';

export interface AuthResult {
  saveData: SaveData | null;
  isNew: boolean;
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

const SAVE_INTERVAL_MS = 3 * 60 * 1000;
const SAVE_ENDPOINT = '/api/save';

export class SaveManager {
  token = '';
  username = '';
  saveData: SaveData | null = null;
  isDirty = false;
  lastSavedAt = 0;
  onStatus?: (status: SaveStatus, message?: string) => void;

  private provider: (() => SaveData | null) | null = null;
  private baseline = '';
  private saving = false;
  private pending = false;
  private timer = 0;

  constructor() {
    this.timer = window.setInterval(() => {
      if (this.isDirty) void this.flush('interval');
    }, SAVE_INTERVAL_MS);
  }

  get isSignedIn(): boolean {
    return Boolean(this.token && this.username);
  }

  /** Connects the save manager to the live game snapshot provider. */
  setProvider(provider: (() => SaveData | null) | null): void {
    this.provider = provider;
  }

  dispose(): void {
    window.clearInterval(this.timer);
    this.provider = null;
  }

  restoreFromAuth(data: { token: string; username: string; save_data: unknown; is_new?: boolean }): AuthResult {
    this.token = data.token;
    this.username = data.username;
    const saveData = data.save_data && typeof data.save_data === 'object' ? (data.save_data as SaveData) : null;
    this.saveData = saveData;
    this.baseline = saveData ? JSON.stringify(saveData) : '';
    this.isDirty = false;
    this.pending = false;
    return { saveData, isNew: Boolean(data.is_new) || !saveData };
  }

  clearSession(): void {
    this.token = '';
    this.username = '';
    this.saveData = null;
    this.baseline = '';
    this.isDirty = false;
    this.pending = false;
    this.onStatus?.('idle');
  }

  /** Marks progress dirty only when the snapshot differs from the last saved state. */
  observe(snapshot: SaveData | null): void {
    if (!this.isSignedIn || !snapshot) return;
    const serialized = JSON.stringify(snapshot);
    if (this.baseline === '') {
      this.baseline = serialized;
      this.isDirty = false;
      return;
    }
    if (serialized !== this.baseline) this.isDirty = true;
  }

  /** Resets the dirty baseline after starter creation or loading a save. */
  markClean(snapshot: SaveData | null): void {
    this.baseline = snapshot ? JSON.stringify(snapshot) : '';
    this.isDirty = false;
  }

  /** Critical checkpoint: writes immediately (Bank, Level Up, Boss Kill, PvP death). */
  checkpoint(_reason: SaveCheckpoint): void {
    void this.flush('checkpoint', { force: true });
  }

  /** Explicit sign out: force a write and wait for it before clearing the session. */
  async signOutAndSave(): Promise<void> {
    if (this.isSignedIn) {
      try {
        await this.flush('sign-out', { force: true });
      } catch {
        // The local session still clears even if the network write fails.
      }
    }
    this.clearSession();
  }

  /**
   * Saves when dirty (or forced). keepalive is used for pagehide/visibilitychange
   * so the request survives the tab closing.
   */
  async flush(reason: string, options: { keepalive?: boolean; force?: boolean } = {}): Promise<boolean> {
    if (!this.isSignedIn || !this.provider) return false;
    if (this.saving) {
      this.pending = true;
      return false;
    }
    if (!options.force && !this.isDirty) return false;
    const snapshot = this.provider();
    if (!snapshot) return false;
    const payload = JSON.stringify({ save_data: snapshot });
    if (!options.force && payload === this.baseline) {
      this.isDirty = false;
      return false;
    }

    this.saving = true;
    this.onStatus?.('saving');
    try {
      const response = await fetch(SAVE_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.token}`,
        },
        body: payload,
        keepalive: Boolean(options.keepalive),
      });
      if (!response.ok) {
        let message = `Save failed (${response.status})`;
        try {
          const body = (await response.json()) as { error?: string };
          if (body.error) message = body.error;
        } catch {
          // Keep the status message.
        }
        this.onStatus?.('error', message);
        if (response.status === 401) return false;
        return false;
      }
      this.baseline = payload;
      this.saveData = snapshot;
      this.isDirty = false;
      this.lastSavedAt = Date.now();
      this.onStatus?.('saved');
      return true;
    } catch {
      this.onStatus?.('error', 'Could not reach the save service.');
      return false;
    } finally {
      this.saving = false;
      if (this.pending) {
        this.pending = false;
        if (this.isDirty) void this.flush(`${reason}:pending`, { force: true });
      }
    }
  }

  private async requestAuth(mode: 'login' | 'register', username: string, password: string): Promise<Response> {
    try {
      return await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ username, password }),
      });
    } catch {
      throw new Error('Account service is unreachable. Use Play Offline / Guest Mode.');
    }
  }

  private async readAuthResponse(response: Response): Promise<AuthResult> {
    interface AuthBody {
      ok?: boolean;
      error?: string;
      token?: string;
      username?: string;
      save_data?: unknown;
      is_new?: boolean;
    }
    let body: AuthBody | null = null;
    try {
      body = (await response.json()) as AuthBody;
    } catch {
      body = null;
    }
    if (!response.ok || !body || !body.token || !body.username) {
      if (response.status === 404 || body === null) {
        throw new Error('Account service is not available here. Use Play Offline / Guest Mode.');
      }
      throw new Error(body.error || 'Could not sign in. Try again.');
    }
    return this.restoreFromAuth({
      token: body.token,
      username: body.username,
      save_data: body.save_data,
      is_new: body.is_new,
    });
  }

  async login(username: string, password: string): Promise<AuthResult> {
    const response = await this.requestAuth('login', username, password);
    return this.readAuthResponse(response);
  }

  async register(username: string, password: string): Promise<AuthResult> {
    const response = await this.requestAuth('register', username, password);
    return this.readAuthResponse(response);
  }
}
