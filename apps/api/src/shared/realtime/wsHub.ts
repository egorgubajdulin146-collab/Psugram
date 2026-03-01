import { Server as HttpServer } from "node:http";
import { URL } from "node:url";
import jwt from "jsonwebtoken";
import { RawData, WebSocketServer, WebSocket } from "ws";
import { env } from "../../config/env";
import { db } from "../../db/client";
import { nowIso } from "../utils/time";
import { AuthTokenPayload } from "../types/auth";

type ClientSocket = WebSocket & {
  userId?: string;
  typingDmIds?: Set<string>;
};

type DmCallSignalType = "offer" | "answer" | "ice-candidate" | "hangup" | "decline" | "ringing";

type DmCallIceCandidate = {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
};

type IncomingDmCallSignalPayload = {
  type: "dm.call.signal";
  dmId: string;
  callId: string;
  signalType: DmCallSignalType;
  sdp?: string;
  candidate?: DmCallIceCandidate;
};

type ServerEvent =
  | {
      type: "ws.ready";
      at: string;
    }
  | {
      type: "dm.updated";
      dmId: string;
      reason: string;
      actorUserId: string;
      messageId?: string;
      at: string;
    }
  | {
      type: "users.updated";
      reason: string;
      actorUserId: string;
      targetUserId?: string;
      at: string;
    }
  | {
      type: "typing";
      dmId: string;
      userId: string;
      isTyping: boolean;
      at: string;
    }
  | {
      type: "server.updated";
      serverId: string;
      reason: string;
      actorUserId: string;
      channelId?: string;
      targetUserId?: string;
      at: string;
    }
  | {
      type: "dm.call.signal";
      dmId: string;
      callId: string;
      signalType: DmCallSignalType;
      fromUserId: string;
      toUserId: string;
      sdp?: string;
      candidate?: DmCallIceCandidate;
      at: string;
    };

const socketsByUserId = new Map<string, Set<ClientSocket>>();

function safeSend(socket: ClientSocket, event: ServerEvent): void {
  if (socket.readyState !== WebSocket.OPEN) {
    return;
  }

  try {
    socket.send(JSON.stringify(event));
  } catch {
    // Best-effort delivery for MVP realtime layer.
  }
}

function addSocket(userId: string, socket: ClientSocket): void {
  const bucket = socketsByUserId.get(userId) ?? new Set<ClientSocket>();
  bucket.add(socket);
  socketsByUserId.set(userId, bucket);
}

function removeSocket(userId: string, socket: ClientSocket): void {
  const bucket = socketsByUserId.get(userId);
  if (!bucket) {
    return;
  }

  bucket.delete(socket);
  if (bucket.size === 0) {
    socketsByUserId.delete(userId);
  }
}

function getPeerId(dmId: string, userId: string): string | null {
  const row = db
    .prepare(
      `SELECT user_a_id, user_b_id
       FROM dms
       WHERE id = ?`
    )
    .get(dmId) as
    | {
        user_a_id: string;
        user_b_id: string;
      }
    | undefined;

  if (!row) {
    return null;
  }

  if (row.user_a_id === userId) {
    return row.user_b_id;
  }

  if (row.user_b_id === userId) {
    return row.user_a_id;
  }

  return null;
}

function sendTypingEventToPeer(dmId: string, userId: string, isTyping: boolean): void {
  const peerId = getPeerId(dmId, userId);
  if (!peerId) {
    return;
  }

  const peerSockets = socketsByUserId.get(peerId);
  if (!peerSockets || peerSockets.size === 0) {
    return;
  }

  const event: ServerEvent = {
    type: "typing",
    dmId,
    userId,
    isTyping,
    at: nowIso()
  };

  for (const socket of peerSockets) {
    safeSend(socket, event);
  }
}

function sendDmCallSignalToPeer(options: {
  dmId: string;
  userId: string;
  callId: string;
  signalType: DmCallSignalType;
  sdp?: string;
  candidate?: DmCallIceCandidate;
}): void {
  const peerId = getPeerId(options.dmId, options.userId);
  if (!peerId) {
    return;
  }

  const peerSockets = socketsByUserId.get(peerId);
  if (!peerSockets || peerSockets.size === 0) {
    return;
  }

  const event: ServerEvent = {
    type: "dm.call.signal",
    dmId: options.dmId,
    callId: options.callId,
    signalType: options.signalType,
    fromUserId: options.userId,
    toUserId: peerId,
    sdp: options.sdp,
    candidate: options.candidate,
    at: nowIso()
  };

  for (const socket of peerSockets) {
    safeSend(socket, event);
  }
}

function parseTokenFromUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl, "http://localhost");
  } catch {
    return null;
  }

  const token = parsed.searchParams.get("token")?.trim();
  return token ? token : null;
}

function parseIncomingRawPayload(rawData: RawData): unknown | null {
  const rawText = (() => {
    if (typeof rawData === "string") {
      return rawData;
    }
    if (Buffer.isBuffer(rawData)) {
      return rawData.toString("utf8");
    }
    if (Array.isArray(rawData)) {
      return Buffer.concat(rawData).toString("utf8");
    }
    return Buffer.from(rawData).toString("utf8");
  })();

  try {
    return JSON.parse(rawText);
  } catch {
    return null;
  }
}

function parseIncomingTypingPayload(payload: unknown): {
  dmId: string;
  isTyping: boolean;
} | null {
  if (
    !payload ||
    typeof payload !== "object" ||
    (payload as { type?: string }).type !== "typing"
  ) {
    return null;
  }

  const dmId = (payload as { dmId?: string }).dmId?.trim();
  const isTyping = (payload as { isTyping?: unknown }).isTyping;
  if (!dmId || typeof isTyping !== "boolean") {
    return null;
  }

  return {
    dmId,
    isTyping
  };
}

function parseIncomingDmCallSignalPayload(payload: unknown): IncomingDmCallSignalPayload | null {
  if (
    !payload ||
    typeof payload !== "object" ||
    (payload as { type?: string }).type !== "dm.call.signal"
  ) {
    return null;
  }

  const dmId = (payload as { dmId?: string }).dmId?.trim();
  const callId = (payload as { callId?: string }).callId?.trim();
  const signalType = (payload as { signalType?: unknown }).signalType;
  if (!dmId || !callId || typeof signalType !== "string") {
    return null;
  }

  const allowedSignalTypes: DmCallSignalType[] = [
    "offer",
    "answer",
    "ice-candidate",
    "hangup",
    "decline",
    "ringing"
  ];
  if (!allowedSignalTypes.includes(signalType as DmCallSignalType)) {
    return null;
  }

  const parsedSignalType = signalType as DmCallSignalType;
  const parsedPayload: IncomingDmCallSignalPayload = {
    type: "dm.call.signal",
    dmId,
    callId,
    signalType: parsedSignalType
  };

  if (parsedSignalType === "offer" || parsedSignalType === "answer") {
    const sdp = (payload as { sdp?: unknown }).sdp;
    if (typeof sdp !== "string" || sdp.trim().length === 0) {
      return null;
    }
    parsedPayload.sdp = sdp;
  }

  if (parsedSignalType === "ice-candidate") {
    const candidateRaw = (payload as { candidate?: unknown }).candidate;
    if (!candidateRaw || typeof candidateRaw !== "object") {
      return null;
    }

    const candidate = (candidateRaw as { candidate?: unknown }).candidate;
    if (typeof candidate !== "string" || candidate.trim().length === 0) {
      return null;
    }

    const sdpMidRaw = (candidateRaw as { sdpMid?: unknown }).sdpMid;
    const sdpMLineIndexRaw = (candidateRaw as { sdpMLineIndex?: unknown }).sdpMLineIndex;
    const usernameFragmentRaw = (candidateRaw as { usernameFragment?: unknown }).usernameFragment;

    parsedPayload.candidate = {
      candidate,
      sdpMid: typeof sdpMidRaw === "string" ? sdpMidRaw : null,
      sdpMLineIndex: typeof sdpMLineIndexRaw === "number" ? sdpMLineIndexRaw : null,
      usernameFragment: typeof usernameFragmentRaw === "string" ? usernameFragmentRaw : null
    };
  }

  return parsedPayload;
}

export function setupWsRealtime(server: HttpServer): void {
  const wsServer = new WebSocketServer({
    server,
    path: "/ws"
  });

  wsServer.on("connection", (socket: ClientSocket, request) => {
    const token = parseTokenFromUrl(request.url);
    if (!token) {
      socket.close(1008, "Missing token");
      return;
    }

    let payload: AuthTokenPayload;
    try {
      payload = jwt.verify(token, env.JWT_SECRET) as AuthTokenPayload;
    } catch {
      socket.close(1008, "Invalid token");
      return;
    }

    socket.userId = payload.userId;
    socket.typingDmIds = new Set<string>();
    addSocket(payload.userId, socket);
    safeSend(socket, {
      type: "ws.ready",
      at: nowIso()
    });

    socket.on("message", (rawData) => {
      const userId = socket.userId;
      if (!userId) {
        return;
      }

      const incomingRawPayload = parseIncomingRawPayload(rawData);
      if (!incomingRawPayload) {
        return;
      }

      const typingPayload = parseIncomingTypingPayload(incomingRawPayload);
      if (typingPayload) {
        const peerId = getPeerId(typingPayload.dmId, userId);
        if (!peerId) {
          return;
        }

        if (typingPayload.isTyping) {
          socket.typingDmIds?.add(typingPayload.dmId);
        } else {
          socket.typingDmIds?.delete(typingPayload.dmId);
        }

        sendTypingEventToPeer(typingPayload.dmId, userId, typingPayload.isTyping);
        return;
      }

      const dmCallSignalPayload = parseIncomingDmCallSignalPayload(incomingRawPayload);
      if (!dmCallSignalPayload) {
        return;
      }

      sendDmCallSignalToPeer({
        dmId: dmCallSignalPayload.dmId,
        userId,
        callId: dmCallSignalPayload.callId,
        signalType: dmCallSignalPayload.signalType,
        sdp: dmCallSignalPayload.sdp,
        candidate: dmCallSignalPayload.candidate
      });
    });

    socket.on("close", () => {
      const userId = socket.userId;
      if (!userId) {
        return;
      }

      const activeTypingDmIds = [...(socket.typingDmIds ?? [])];
      for (const dmId of activeTypingDmIds) {
        sendTypingEventToPeer(dmId, userId, false);
      }

      removeSocket(userId, socket);
    });
  });
}

export function publishDmUpdated(options: {
  dmId: string;
  userIds: string[];
  reason: string;
  actorUserId: string;
  messageId?: string;
}): void {
  const uniqueUserIds = [...new Set(options.userIds.filter(Boolean))];
  if (uniqueUserIds.length === 0) {
    return;
  }

  const event: ServerEvent = {
    type: "dm.updated",
    dmId: options.dmId,
    reason: options.reason,
    actorUserId: options.actorUserId,
    messageId: options.messageId,
    at: nowIso()
  };

  for (const userId of uniqueUserIds) {
    const sockets = socketsByUserId.get(userId);
    if (!sockets) {
      continue;
    }

    for (const socket of sockets) {
      safeSend(socket, event);
    }
  }
}

export function publishUsersUpdated(options: {
  userIds: string[];
  reason: string;
  actorUserId: string;
  targetUserId?: string;
}): void {
  const uniqueUserIds = [...new Set(options.userIds.filter(Boolean))];
  if (uniqueUserIds.length === 0) {
    return;
  }

  const event: ServerEvent = {
    type: "users.updated",
    reason: options.reason,
    actorUserId: options.actorUserId,
    targetUserId: options.targetUserId,
    at: nowIso()
  };

  for (const userId of uniqueUserIds) {
    const sockets = socketsByUserId.get(userId);
    if (!sockets) {
      continue;
    }

    for (const socket of sockets) {
      safeSend(socket, event);
    }
  }
}

export function publishServerUpdated(options: {
  serverId: string;
  userIds: string[];
  reason: string;
  actorUserId: string;
  channelId?: string;
  targetUserId?: string;
}): void {
  const uniqueUserIds = [...new Set(options.userIds.filter(Boolean))];
  if (uniqueUserIds.length === 0) {
    return;
  }

  const event: ServerEvent = {
    type: "server.updated",
    serverId: options.serverId,
    reason: options.reason,
    actorUserId: options.actorUserId,
    channelId: options.channelId,
    targetUserId: options.targetUserId,
    at: nowIso()
  };

  for (const userId of uniqueUserIds) {
    const sockets = socketsByUserId.get(userId);
    if (!sockets) {
      continue;
    }
    for (const socket of sockets) {
      safeSend(socket, event);
    }
  }
}
