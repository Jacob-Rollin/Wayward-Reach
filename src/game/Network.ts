import type { MessageAction, Room } from 'trystero';
import type { AnimState, NetPlayerState, PlayerProfile, RosterPlayer } from './types';
import { sanitizeChatText } from './simulation/chat';
import { sanitizeAppearance, sanitizeWorn, type CharacterAppearance } from './progression';
import type { PartyAction, PartySnapshot } from './progression';
import { SPAWN_POINTS } from './config';

/** One shared open world for every signed-in player. */
export const WORLD_CHANNEL = 'wayward-reach-world-1';
const APP_ID = 'wayward-reach';
const STATE_ANIMS: AnimState[] = ['idle', 'run', 'attack', 'block', 'parry'];
const DISCOVERY_GRACE_MS = 650;

// Trystero actions carry JSON objects; use a permissive wire shape at the edge
// and validate every field before it reaches the game.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Wire = Record<string, any>;

export function sanitizeName(input: unknown): string {
  if (typeof input !== 'string') return 'Wanderer';
  const cleaned = input
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12);
  return cleaned.length > 0 ? cleaned : 'Wanderer';
}

function normalizeState(raw: unknown, player: Pick<RosterPlayer, 'id' | 'name' | 'color' | 'appearance'>): NetPlayerState | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const x = Number(value.x);
  const z = Number(value.z);
  const yaw = Number(value.yaw);
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(yaw)) return null;
  const anim = STATE_ANIMS.includes(value.anim as AnimState) ? (value.anim as AnimState) : 'idle';
  const attackSeq = Number.isFinite(Number(value.attackSeq)) ? Math.max(0, Math.floor(Number(value.attackSeq))) : 0;
  const parrySeq = Number.isFinite(Number(value.parrySeq)) ? Math.max(0, Math.floor(Number(value.parrySeq))) : 0;
  return {
    id: player.id,
    name: player.name,
    color: player.color,
    appearance: sanitizeAppearance(value.appearance ?? player.appearance),
    worn: sanitizeWorn(value.worn),
    x: Math.max(-139, Math.min(139, x)),
    z: Math.max(-139, Math.min(139, z)),
    yaw,
    anim,
    attackSeq,
    parrySeq,
  };
}

function makeAction(room: Room, name: string): MessageAction<Wire> {
  return room.makeAction(name) as unknown as MessageAction<Wire>;
}

/**
 * Serverless peer-to-peer open-world mesh over trystero (WebRTC + public STUN).
 * Every signed-in player joins 'wayward-reach-world-1'; there are no room codes
 * and no fixed player cap. Shared world state uses a deterministic host
 * authority (lowest peer id) that migrates automatically when peers leave.
 */
export class Network {
  onRoster?: (roster: RosterPlayer[]) => void;
  onRemoteState?: (state: NetPlayerState) => void;
  onPartySnapshot?: (snapshot: PartySnapshot) => void;
  onPartyAction?: (action: PartyAction) => void;
  onChat?: (message: { id: string; text: string }) => void;
  onPlayerLeft?: (id: string) => void;
  onAuthorityChanged?: (role: 'host' | 'client') => void;
  onStatus?: (status: 'connecting' | 'ready' | 'lost') => void;
  /** Called when the local player becomes host or a newcomer needs a snapshot. */
  requestPartyPublish?: () => void;

  private room: Room | null = null;
  private closing = false;
  private started = false;
  private ready = false;
  private localPeerId = '';
  private localPlayer: RosterPlayer | null = null;
  private hostId = '';
  private rosterMap = new Map<string, RosterPlayer>();
  private states = new Map<string, NetPlayerState>();
  private latestParty: PartySnapshot | null = null;

  private helloAction: MessageAction<Wire> | null = null;
  private stateAction: MessageAction<Wire> | null = null;
  private appearanceAction: MessageAction<Wire> | null = null;
  private actionAction: MessageAction<Wire> | null = null;
  private partyAction: MessageAction<Wire> | null = null;
  private chatAction: MessageAction<Wire> | null = null;
  private unsubs: Array<() => void> = [];
  private refreshTimers: number[] = [];

  get modeKind(): 'host' | 'client' | null {
    if (!this.ready || !this.localPeerId) return null;
    return this.hostId === this.localPeerId ? 'host' : 'client';
  }

  get isHost(): boolean {
    return this.modeKind === 'host';
  }

  get isOnline(): boolean {
    return Boolean(this.room && this.ready && !this.closing);
  }

  get channel(): string {
    return WORLD_CHANNEL;
  }

  get localId(): string {
    return this.localPeerId;
  }

  get localRosterPlayer(): RosterPlayer | null {
    return this.localPlayer;
  }

  get hasStarted(): boolean {
    return this.started;
  }

  get peerCount(): number {
    if (!this.room) return 0;
    return Object.keys(this.room.getPeers()).length;
  }

  async joinWorld(profile: PlayerProfile, initialState: NetPlayerState): Promise<RosterPlayer> {
    this.leave();
    this.closing = false;
    this.ready = false;
    this.started = true;
    this.latestParty = null;
    this.onStatus?.('connecting');

    let room: Room;
    try {
      // Load trystero only for online play so Guest/Offline mode starts zero
      // WebRTC rooms, relays or background timers.
      const { joinRoom } = await import('trystero');
      room = joinRoom(
        {
          appId: APP_ID,
          rtcConfig: {
            iceServers: [
              { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
              { urls: 'stun:stun.cloudflare.com:3478' },
            ],
          },
          relayConfig: { warnOnRelayFailure: false },
        },
        WORLD_CHANNEL,
      );
    } catch {
      this.onStatus?.('lost');
      throw new Error('WebRTC multiplayer is not supported in this browser. Use Guest Mode.');
    }
    this.room = room;
    this.attachActions(room);

    try {
      await Promise.race([
        room.ready,
        new Promise<never>((_, reject) =>
          window.setTimeout(() => reject(new Error('The open-world relay did not answer. Try again or use Guest Mode.')), 7000),
        ),
      ]);
      const self = await room.getSelf();
      if (this.closing || this.room !== room) throw new Error('Connection cancelled.');
      this.localPeerId = self.peerId;
    } catch (error) {
      this.leave();
      this.onStatus?.('lost');
      throw error instanceof Error ? error : new Error('Could not reach the open world.');
    }

    const color = ((Math.floor(profile.color) % 4) + 4) % 4;
    const appearance = sanitizeAppearance(profile.appearance);
    const you: RosterPlayer = {
      id: this.localPeerId,
      name: sanitizeName(profile.name),
      color,
      appearance,
      slot: 0,
      isHost: true,
      connected: true,
    };
    this.localPlayer = you;
    this.rosterMap.set(you.id, you);
    this.states.set(you.id, {
      ...initialState,
      id: you.id,
      name: you.name,
      color,
      appearance,
      x: initialState.x || SPAWN_POINTS[0].x,
      z: initialState.z || SPAWN_POINTS[0].z,
      anim: 'idle',
      attackSeq: 0,
      parrySeq: 0,
    });

    this.refreshHost();
    this.ready = true;
    this.onRoster?.(this.getRoster());
    this.onStatus?.('ready');

    // Give existing peers a moment to answer our hello before we settle.
    this.broadcastHello();
    await new Promise<void>((resolve) => window.setTimeout(resolve, DISCOVERY_GRACE_MS));
    if (this.closing || this.room !== room) return you;
    this.broadcastHello();
    this.refreshHost();
    this.refreshTimers.push(window.setTimeout(() => this.refreshHost(), 1200));
    this.refreshTimers.push(window.setTimeout(() => this.refreshHost(), 3000));
    return you;
  }

  private attachActions(room: Room): void {
    this.helloAction = makeAction(room, 'hello');
    this.stateAction = makeAction(room, 'state');
    this.appearanceAction = makeAction(room, 'appearance');
    this.actionAction = makeAction(room, 'action');
    this.partyAction = makeAction(room, 'party');
    this.chatAction = makeAction(room, 'chat');

    this.unsubs.push(
      this.helloAction.onMessage((raw, context) => this.onHello(raw, context.peerId)),
      this.stateAction.onMessage((raw, context) => this.onState(raw, context.peerId)),
      this.appearanceAction.onMessage((raw, context) => this.onAppearance(raw, context.peerId)),
      this.actionAction.onMessage((raw, context) => this.onAction(raw, context.peerId)),
      this.partyAction.onMessage((raw, context) => this.onParty(raw, context.peerId)),
      this.chatAction.onMessage((raw, context) => this.handleChat(raw, context.peerId)),
      room.onPeerJoin((context) => this.onPeerJoin(context.peerId)),
      room.onPeerLeave((context) => this.onPeerLeave(context.peerId)),
      room.onError(() => {
        if (!this.closing && this.ready) this.onStatus?.('ready');
      }),
    );
  }

  private safeSend(action: MessageAction<Wire> | null, message: Wire, target?: string): void {
    if (!action || !this.room || this.closing) return;
    try {
      const pending = target ? action.send(message, { target }) : action.send(message);
      void pending.catch(() => {
        // A peer leaving mid-send is normal in a mesh; nothing to recover.
      });
    } catch {
      // Signalling can close while the tab is shutting down.
    }
  }

  private broadcastHello(): void {
    if (!this.localPlayer || !this.states.get(this.localPeerId)) return;
    this.safeSend(this.helloAction, {
      name: this.localPlayer.name,
      color: this.localPlayer.color,
      appearance: this.localPlayer.appearance,
      state: this.states.get(this.localPeerId),
    });
  }

  private onPeerJoin(peerId: string): void {
    if (this.closing || peerId === this.localPeerId) return;
    this.broadcastHello();
    window.setTimeout(() => {
      if (!this.closing) this.broadcastHello();
    }, 250);
    this.refreshHost();
  }

  private onPeerLeave(peerId: string): void {
    if (this.closing) return;
    const known = this.rosterMap.delete(peerId);
    this.states.delete(peerId);
    if (known) {
      this.onRoster?.(this.getRoster());
      this.onPlayerLeft?.(peerId);
    }
    this.refreshHost();
  }

  private refreshHost(): void {
    if (!this.room || this.closing || !this.localPeerId) return;
    const peers = Object.keys(this.room.getPeers());
    const candidates = [this.localPeerId, ...peers.filter((id) => id !== this.localPeerId)].sort();
    const nextHost = candidates[0] ?? this.localPeerId;
    const previousHost = this.hostId;
    this.hostId = nextHost;
    const localIsHost = nextHost === this.localPeerId;
    this.localPlayer = this.localPlayer ? { ...this.localPlayer, isHost: localIsHost } : null;
    if (this.localPlayer) this.rosterMap.set(this.localPeerId, this.localPlayer);
    if (previousHost !== nextHost) {
      if (localIsHost) {
        this.requestPartyPublish?.();
        this.onAuthorityChanged?.('host');
      } else {
        this.onAuthorityChanged?.('client');
      }
      // Ask the new host for the latest snapshot.
      if (!localIsHost) this.safeSend(this.partyAction, { type: 'party-request' }, nextHost);
    } else if (localIsHost) {
      this.requestPartyPublish?.();
    }
    this.onRoster?.(this.getRoster());
  }

  private ensurePlayer(peerId: string, raw: Wire): RosterPlayer {
    const existing = this.rosterMap.get(peerId);
    const name = sanitizeName(raw.name ?? existing?.name);
    const colorRaw = Number(raw.color);
    const color = Number.isFinite(colorRaw) ? ((Math.floor(colorRaw) % 4) + 4) % 4 : (existing?.color ?? 0);
    const appearance = raw.appearance ? sanitizeAppearance(raw.appearance) : (existing?.appearance ?? sanitizeAppearance(undefined));
    if (existing && existing.name === name && existing.color === color) {
      existing.appearance = appearance;
      return existing;
    }
    const used = new Set(Array.from(this.rosterMap.values()).filter((p) => p.id !== peerId).map((p) => p.slot));
    let slot = 1;
    while (used.has(slot)) slot++;
    const player: RosterPlayer = {
      id: peerId,
      name,
      color,
      appearance,
      slot,
      isHost: peerId === this.hostId,
      connected: true,
    };
    this.rosterMap.set(peerId, player);
    return player;
  }

  private onHello(raw: Wire, peerId: string): void {
    if (this.closing || peerId === this.localPeerId || !raw || typeof raw !== 'object') return;
    const player = this.ensurePlayer(peerId, raw);
    const state = normalizeState(raw.state, player);
    if (state) {
      state.id = peerId;
      this.states.set(peerId, state);
      this.onRemoteState?.(state);
    }
    this.onRoster?.(this.getRoster());
    if (this.hostId === this.localPeerId) {
      this.requestPartyPublish?.();
      if (this.latestParty) {
        this.safeSend(this.partyAction, { type: 'party', party: this.latestParty }, peerId);
      }
    }
  }

  private onState(raw: Wire, peerId: string): void {
    if (this.closing || peerId === this.localPeerId || !raw || typeof raw !== 'object') return;
    const player = this.ensurePlayer(peerId, raw);
    const state = normalizeState(raw, player);
    if (!state) return;
    this.states.set(peerId, state);
    this.onRemoteState?.(state);
  }

  private onAppearance(raw: Wire, peerId: string): void {
    if (this.closing || peerId === this.localPeerId || !raw || typeof raw !== 'object') return;
    const player = this.ensurePlayer(peerId, raw);
    player.appearance = sanitizeAppearance(raw.appearance ?? player.appearance);
    const current = this.states.get(peerId);
    if (current) {
      current.appearance = player.appearance;
      this.onRemoteState?.(current);
    }
    this.onRoster?.(this.getRoster());
  }

  private onAction(raw: Wire, peerId: string): void {
    if (this.closing || !raw || typeof raw !== 'object') return;
    if (this.hostId !== this.localPeerId) return;
    const action = raw.action;
    if (!action || typeof action !== 'object') return;
    if (raw.fromId && raw.fromId !== peerId) return;
    this.onPartyAction?.(action as PartyAction);
  }

  private onParty(raw: Wire, peerId: string): void {
    if (this.closing || !raw || typeof raw !== 'object') return;
    if (raw.type === 'party-request') {
      if (this.hostId === this.localPeerId) {
        this.requestPartyPublish?.();
        if (this.latestParty) this.safeSend(this.partyAction, { type: 'party', party: this.latestParty }, peerId);
      }
      return;
    }
    if (raw.type === 'party') {
      if (peerId !== this.hostId) return;
      const party = raw.party as PartySnapshot | undefined;
      if (!party || typeof party !== 'object') return;
      this.latestParty = party;
      this.onPartySnapshot?.(party);
    }
  }

  private handleChat(raw: Wire, peerId: string): void {
    if (this.closing || peerId === this.localPeerId || !raw || typeof raw !== 'object') return;
    const text = sanitizeChatText(raw.text);
    if (text) this.onChat?.({ id: peerId, text });
  }

  getRoster(): RosterPlayer[] {
    const list = Array.from(this.rosterMap.values()).map((player) => ({
      ...player,
      isHost: player.id === this.hostId,
    }));
    list.sort((a, b) => (a.id === this.localPeerId ? -1 : b.id === this.localPeerId ? 1 : a.slot - b.slot || a.id.localeCompare(b.id)));
    return list;
  }

  /** Sends the local hero's position, rotation and animation to every peer. */
  sendState(state: NetPlayerState): void {
    if (!this.isOnline || !this.localPlayer) return;
    const normalized: NetPlayerState = {
      ...state,
      id: this.localPeerId,
      name: this.localPlayer.name,
      color: this.localPlayer.color,
      appearance: sanitizeAppearance(state.appearance ?? this.localPlayer.appearance),
    };
    this.states.set(this.localPeerId, normalized);
    if (this.peerCount > 0) this.safeSend(this.stateAction, normalized as unknown as Wire);
  }

  /** Host: stores and broadcasts the authoritative shared world snapshot. */
  publishParty(snapshot: PartySnapshot): void {
    if (this.closing || this.hostId !== this.localPeerId) return;
    this.latestParty = snapshot;
    if (this.peerCount > 0) this.safeSend(this.partyAction, { type: 'party', party: snapshot });
  }

  /** Client: sends a shared-world action to the current host. */
  sendPartyAction(action: PartyAction): void {
    if (this.closing || this.hostId === this.localPeerId || !this.hostId) return;
    this.safeSend(this.actionAction, { type: 'action', action, fromId: this.localPeerId }, this.hostId);
  }

  /** Sends a quick-chat or custom message to everyone in the open world. */
  sendChat(raw: string): void {
    if (!this.isOnline) return;
    const text = sanitizeChatText(raw);
    if (!text) return;
    this.safeSend(this.chatAction, { type: 'chat', text });
  }

  /** Updates this player's appearance for every peer. */
  setLocalAppearance(appearance: CharacterAppearance): void {
    if (!this.isOnline || !this.localPlayer) return;
    const clean = sanitizeAppearance(appearance);
    this.localPlayer = { ...this.localPlayer, appearance: clean };
    this.rosterMap.set(this.localPeerId, this.localPlayer);
    const state = this.states.get(this.localPeerId);
    if (state) {
      state.appearance = clean;
      this.safeSend(this.stateAction, state as unknown as Wire);
    }
    this.safeSend(this.appearanceAction, {
      name: this.localPlayer.name,
      color: this.localPlayer.color,
      appearance: clean,
    });
    this.onRoster?.(this.getRoster());
  }

  leave(): void {
    this.closing = true;
    this.ready = false;
    for (const timer of this.refreshTimers) window.clearTimeout(timer);
    this.refreshTimers = [];
    for (const unsub of this.unsubs) {
      try {
        unsub();
      } catch {
        // Listener may already be detached.
      }
    }
    this.unsubs = [];
    const room = this.room;
    this.room = null;
    if (room) {
      try {
        void room.leave().catch(() => {});
      } catch {
        // Already closed.
      }
    }
    this.helloAction = null;
    this.stateAction = null;
    this.appearanceAction = null;
    this.actionAction = null;
    this.partyAction = null;
    this.chatAction = null;
    this.rosterMap.clear();
    this.states.clear();
    this.localPlayer = null;
    this.latestParty = null;
    this.localPeerId = '';
    this.hostId = '';
    this.started = false;
  }
}
