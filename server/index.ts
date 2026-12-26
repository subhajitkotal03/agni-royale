import http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { AIRCRAFT_ALTITUDE, BR_TOTAL_COMBATANTS, CLASH_TEAM_SIZE, WEAPONS } from '../shared/constants';
import type {
  CharacterPresetId,
  ClientMessage,
  GameMode,
  MatchPhase,
  NetPlayerInfo,
  ServerMessage,
  Vec3,
} from '../shared/types';

const PORT = Number(process.env.PORT ?? 8080);

interface ConnectedClient {
  id: string;
  ws: WebSocket;
  name: string;
  preset: CharacterPresetId;
  roomCode: string | null;
  state: NetPlayerInfo;
}

interface Room {
  code: string;
  mode: GameMode;
  hostId: string;
  phase: MatchPhase;
  countdown: number;
  clients: Set<ConnectedClient>;
  pickedLoot: Set<string>;
  wallHp: Map<string, number>;
}

const clients = new Map<string, ConnectedClient>();
const rooms = new Map<string, Room>();
let idCounter = 1;

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? makeRoomCode() : code;
}

function send(ws: WebSocket, msg: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: Room, msg: ServerMessage, excludeId?: string) {
  const data = JSON.stringify(msg);
  for (const c of room.clients) {
    if (c.id === excludeId) continue;
    if (c.ws.readyState === WebSocket.OPEN) c.ws.send(data);
  }
}

function emitRoomState(room: Room) {
  const target = room.mode === 'br' ? BR_TOTAL_COMBATANTS : CLASH_TEAM_SIZE * 2;
  const players = Array.from(room.clients).map((c) => ({ ...c.state, isHost: c.id === room.hostId }));
  const botCount = Math.max(0, target - players.length);
  broadcastRoom(room, {
    type: 'room_state',
    code: room.code,
    mode: room.mode,
    hostId: room.hostId,
    phase: room.phase,
    countdown: room.countdown,
    players,
    botCount,
  });
}

function createRoom(host: ConnectedClient, mode: GameMode): Room {
  leaveRoom(host);
  const code = makeRoomCode();
  const room: Room = {
    code,
    mode,
    hostId: host.id,
    phase: 'lobby',
    countdown: 0,
    clients: new Set([host]),
    pickedLoot: new Set(),
    wallHp: new Map(),
  };
  rooms.set(code, room);
  host.roomCode = code;
  host.state.team = mode === 'clash' ? 'agni' : 'solo';
  emitRoomState(room);
  return room;
}

function leaveRoom(client: ConnectedClient) {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;
  room.clients.delete(client);
  if (room.clients.size === 0) {
    rooms.delete(room.code);
    return;
  }
  if (room.hostId === client.id) {
    room.hostId = Array.from(room.clients)[0].id;
  }
  emitRoomState(room);
}

function startRoomMatch(room: Room) {
  room.phase = 'playing';
  const angle = Math.random() * Math.PI * 2;
  const flightStart: Vec3 = {
    x: Math.cos(angle) * -190,
    y: AIRCRAFT_ALTITUDE,
    z: Math.sin(angle) * -190,
  };
  const flightEnd: Vec3 = {
    x: Math.cos(angle) * 190,
    y: AIRCRAFT_ALTITUDE,
    z: Math.sin(angle) * 190,
  };
  const players = Array.from(room.clients).map((c) => c.state);
  broadcastRoom(room, {
    type: 'match_start',
    seed: Math.floor(Math.random() * 1_000_000),
    mode: room.mode,
    flightStart,
    flightEnd,
    players,
  });
}

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, clients: clients.size }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('AGNI ROYALE WebSocket Relay Server is running.');
});

const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  const id = `p_${idCounter++}`;
  const client: ConnectedClient = {
    id,
    ws,
    name: `Player_${id}`,
    preset: 'vikram',
    roomCode: null,
    state: {
      id,
      name: `Player_${id}`,
      preset: 'vikram',
      team: 'solo',
      isHost: false,
      pos: { x: 0, y: 0, z: 0 },
      yaw: 0,
      pitch: 0,
      pose: 'idle',
      weaponId: 'astra_p9',
      hp: 100,
      alive: true,
      armor: 0,
      helmet: 0,
      kills: 0,
      crouching: false,
      sprinting: false,
      ads: false,
      chuteOpen: false,
    },
  };
  clients.set(id, client);
  send(ws, { type: 'welcome', id });

  ws.on('message', (raw) => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(String(raw)) as ClientMessage;
    } catch {
      return;
    }

    if (msg.type === 'ping') {
      send(ws, { type: 'pong', t: msg.t });
      return;
    }
    if (msg.type === 'hello') {
      client.name = msg.name.slice(0, 16) || client.name;
      client.preset = msg.preset;
      client.state.name = client.name;
      client.state.preset = msg.preset;
      return;
    }
    if (msg.type === 'create_room') {
      createRoom(client, msg.mode);
      return;
    }
    if (msg.type === 'quick_match') {
      const open = Array.from(rooms.values()).find(
        (r) => r.mode === msg.mode && r.phase === 'lobby' && r.clients.size < (msg.mode === 'br' ? 16 : 8)
      );
      if (open) {
        leaveRoom(client);
        open.clients.add(client);
        client.roomCode = open.code;
        client.state.team = open.mode === 'clash' ? (open.clients.size % 2 === 0 ? 'vayu' : 'agni') : 'solo';
        emitRoomState(open);
      } else {
        createRoom(client, msg.mode);
      }
      return;
    }
    if (msg.type === 'join_room') {
      const room = rooms.get(msg.code.toUpperCase());
      if (!room || room.phase !== 'lobby') {
        send(ws, { type: 'room_error', message: `Room ${msg.code} not found or already playing.` });
        return;
      }
      leaveRoom(client);
      room.clients.add(client);
      client.roomCode = room.code;
      client.state.team = room.mode === 'clash' ? (room.clients.size % 2 === 0 ? 'vayu' : 'agni') : 'solo';
      emitRoomState(room);
      return;
    }
    if (msg.type === 'leave_room') {
      leaveRoom(client);
      return;
    }

    const room = client.roomCode ? rooms.get(client.roomCode) : null;
    if (!room) return;

    if (msg.type === 'start_match' && room.hostId === client.id && room.phase === 'lobby') {
      startRoomMatch(room);
    } else if (msg.type === 'player_state') {
      client.state.pos = msg.pos;
      client.state.yaw = msg.yaw;
      client.state.pitch = msg.pitch;
      client.state.pose = msg.pose;
      client.state.weaponId = msg.weaponId;
      client.state.hp = msg.hp;
      client.state.alive = msg.hp > 0;
      client.state.armor = msg.armor;
      client.state.helmet = msg.helmet;
      client.state.crouching = msg.crouching;
      client.state.sprinting = msg.sprinting;
      client.state.ads = msg.ads;
      client.state.chuteOpen = msg.chuteOpen;
    } else if (msg.type === 'fire') {
      broadcastRoom(room, { type: 'remote_fire', shooterId: client.id, origin: msg.origin, dir: msg.dir, weaponId: msg.weaponId }, client.id);
    } else if (msg.type === 'damage') {
      broadcastRoom(room, {
        type: 'remote_damage',
        attackerId: client.id,
        targetId: msg.targetId,
        amount: msg.amount,
        headshot: msg.headshot,
        weaponId: msg.weaponId,
      });
      const victim = Array.from(room.clients).find((c) => c.id === msg.targetId);
      if (victim && victim.state.hp - msg.amount <= 0) {
        client.state.kills += 1;
        broadcastRoom(room, {
          type: 'kill_event',
          entry: {
            id: `srv_${Date.now()}_${Math.random()}`,
            killerName: client.name,
            killerTeam: client.state.team,
            victimName: victim.name,
            victimTeam: victim.state.team,
            weaponName: WEAPONS[msg.weaponId].shortName,
            headshot: msg.headshot,
            timestamp: Date.now(),
          },
        });
      }
    } else if (msg.type === 'deploy_wall') {
      room.wallHp.set(msg.wall.id, msg.wall.maxHp);
      broadcastRoom(room, { type: 'remote_wall', wall: msg.wall }, client.id);
    } else if (msg.type === 'damage_wall') {
      const cur = room.wallHp.get(msg.wallId);
      if (cur !== undefined) {
        const next = Math.max(0, cur - msg.amount);
        room.wallHp.set(msg.wallId, next);
        broadcastRoom(room, { type: 'remote_wall_damage', wallId: msg.wallId, hp: next });
      }
    } else if (msg.type === 'pickup_loot') {
      if (!room.pickedLoot.has(msg.lootId)) {
        room.pickedLoot.add(msg.lootId);
        broadcastRoom(room, { type: 'remote_loot_picked', lootId: msg.lootId, byId: client.id }, client.id);
      }
    }
  });

  ws.on('close', () => {
    leaveRoom(client);
    clients.delete(id);
  });
});

// 20 Hz world state broadcast
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.phase !== 'playing' || room.clients.size === 0) continue;
    const players = Array.from(room.clients).map((c) => c.state);
    broadcastRoom(room, { type: 'snapshot', t: now, players });
  }
}, 50);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[AGNI ROYALE WS Server] listening on http/ws port ${PORT}`);
});
