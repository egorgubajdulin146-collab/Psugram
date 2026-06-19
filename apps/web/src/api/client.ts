import {
  AuthResponse,
  DmMessage,
  DmMessagesPage,
  DmSearchResultPage,
  DmSummary,
  E2eeDeviceKey,
  E2eeUserDevice,
  LinkPreview,
  RealtimeEvent,
  SearchUser,
  ServerChannel,
  ServerDetails,
  ServerInvite,
  ServerInvitePreview,
  ServerSummary,
  ServerVoiceState,
  SystemEmoji,
  TenorSearchResult,
  UserProfile,
  User
} from "../types";

const configuredApiBase = import.meta.env.VITE_API_URL?.trim() ?? "";

function resolveLocalDevFallbackBase(): string {
  if (typeof window === "undefined") {
    return "";
  }

  const host = window.location.hostname;
  const isLocal = host === "localhost" || host === "127.0.0.1" || host === "::1";
  if (!isLocal) {
    return window.location.origin;
  }

  const normalizedHost = host.includes(":") ? `[${host}]` : host;
  return `${window.location.protocol}//${normalizedHost}:8080`;
}

const effectiveApiBase = configuredApiBase || resolveLocalDevFallbackBase();
const API_BASE = effectiveApiBase.endsWith("/")
  ? effectiveApiBase.slice(0, -1)
  : effectiveApiBase;

type HttpMethod = "GET" | "POST" | "DELETE" | "PATCH" | "PUT";

type RequestOptions = {
  method?: HttpMethod;
  token?: string;
  body?: unknown;
};

export type BackendChat = {
  id: string;
  title: string;
  type: "DIRECT" | "GROUP";
  ownerUserId: string;
  peerUserId: string | null;
  peerTitle: string | null;
  peerHandle: string | null;
  peerAvatarUrl: string | null;
  peerIsOnline: boolean;
  memberCount: number;
  currentUserRole: "owner" | "member" | null;
  createdAt: string;
};

export type BackendChatMember = {
  userId: string;
  displayName: string;
  handle: string;
  avatarUrl: string | null;
  verified: boolean;
  isOnline: boolean;
  role: "owner" | "member";
  joinedAt: string;
};

export type BackendMessageReaction = {
  emoji: string;
  count: number;
  reactedByMe: boolean;
};

export type BackendMessage = {
  id: string;
  chatId: string;
  senderUserId: string;
  senderName: string;
  kind: "text" | "file" | "voice" | "video_note" | "sticker";
  text: string;
  durationSec: number | null;
  fileName: string | null;
  fileSize: number | null;
  mediaUrl: string | null;
  mimeType: string | null;
  replyToMessageId: string | null;
  pinned: boolean;
  reactions: BackendMessageReaction[];
  createdAt: string;
  editedAt: string | null;
  mine: boolean;
};

export type CallIceServer = {
  urls: string[];
  username?: string | null;
  credential?: string | null;
};

export type AdminMe = {
  admin: boolean;
};

export type AdminOverview = {
  users: number;
  verifiedUsers: number;
  bannedUsers: number;
  chats: number;
  groups: number;
  directChats: number;
  messages: number;
  attachments: number;
};

export type AdminUser = {
  id: string;
  displayName: string;
  handle: string;
  avatarUrl: string | null;
  verified: boolean;
  banned: boolean;
  createdAt: string;
};

export type AdminChat = {
  id: string;
  title: string;
  type: "DIRECT" | "GROUP";
  ownerUserId: string;
  ownerName: string;
  ownerHandle: string;
  memberCount: number;
  createdAt: string;
};

export type AdminMessageReport = {
  id: string;
  status: "PENDING" | "RESOLVED" | "DISMISSED";
  reason: string;
  reporterUserId: string;
  reporterName: string;
  messageId: string;
  senderUserId: string;
  senderName: string;
  kind: BackendMessage["kind"];
  text: string;
  fileName: string | null;
  fileSize: number | null;
  mediaUrl: string | null;
  mimeType: string | null;
  messageCreatedAt: string;
  createdAt: string;
};

export type MessageReport = {
  id: string;
  messageId: string;
  status: "PENDING" | "RESOLVED" | "DISMISSED";
  reason: string;
  createdAt: string;
};

function buildApiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  return buildApiUrl(path);
}

export function createRealtimeSocket(token: string): WebSocket {
  const httpLikeUrl = resolveApiUrl("/ws");
  const url = /^https?:\/\//i.test(httpLikeUrl)
    ? new URL(httpLikeUrl)
    : new URL(httpLikeUrl, window.location.origin);

  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.searchParams.set("token", token);
  return new WebSocket(url.toString());
}

export function parseRealtimeEvent(data: string): RealtimeEvent | null {
  let payload: unknown;
  try {
    payload = JSON.parse(data);
  } catch {
    return null;
  }

  if (!payload || typeof payload !== "object") {
    return null;
  }

  const type = (payload as { type?: string }).type;
  if (!type) {
    return null;
  }

  if (
    type === "ws.ready" ||
    type === "dm.updated" ||
    type === "users.updated" ||
    type === "account.banned" ||
    type === "typing" ||
    type === "server.updated" ||
    type === "dm.call.signal"
  ) {
    return payload as RealtimeEvent;
  }

  return null;
}

export function resolveMediaUrl(path: string, token: string): string {
  const separator = path.includes("?") ? "&" : "?";
  return `${resolveApiUrl(path)}${separator}token=${encodeURIComponent(token)}`;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const formDataBody = options.body instanceof FormData ? options.body : null;
  const isFormData = formDataBody !== null;
  let requestBody: BodyInit | undefined;

  if (formDataBody) {
    requestBody = formDataBody;
  } else if (options.body !== undefined) {
    requestBody = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(buildApiUrl(path), {
      method: options.method ?? "GET",
      headers: {
        ...(isFormData ? {} : { "Content-Type": "application/json" }),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {})
      },
      body: requestBody
    });
  } catch {
    throw new Error("Сеть недоступна или API не отвечает");
  }

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      typeof payload?.message === "string"
        ? payload.message
        : response.status === 413
          ? "Файл слишком большой для загрузки"
          : `Request failed (${response.status})`;
    throw new Error(message);
  }

  return payload as T;
}

export function register(input: {
  phone: string;
  password: string;
  displayName?: string;
}) {
  return request<AuthResponse>("/api/auth/register", {
    method: "POST",
    body: input
  });
}

export function login(input: { phone: string; password: string }) {
  return request<AuthResponse>("/api/auth/login", {
    method: "POST",
    body: input
  });
}

export function me(token: string) {
  return request<{ user: User }>("/api/auth/me", { token });
}

export function updateProfile(
  token: string,
  input: {
    displayName?: string;
    handle?: string;
    studentTicket?: string;
    currentPassword?: string;
    newPassword?: string;
  }
) {
  return request<{ user: User }>("/api/auth/me", {
    method: "PATCH",
    token,
    body: input
  });
}

export function uploadMyAvatar(token: string, file: File) {
  const formData = new FormData();
  formData.append("avatar", file);

  return request<{ user: User }>("/api/auth/me/avatar", {
    method: "POST",
    token,
    body: formData
  });
}

export function uploadMyBanner(token: string, file: File) {
  const formData = new FormData();
  formData.append("banner", file);

  return request<{ user: User }>("/api/auth/me/banner", {
    method: "POST",
    token,
    body: formData
  });
}

export function searchUsers(token: string, query: string) {
  const q = encodeURIComponent(query);
  return request<{ users: SearchUser[] }>(`/api/users/search?q=${q}`, { token });
}

export function getUserProfile(token: string, userId: string) {
  return request<{ user: UserProfile }>(`/api/users/${userId}/profile`, { token });
}

export function listBackendChats(token: string) {
  return request<BackendChat[]>("/api/chats", { token });
}

export function createBackendChat(token: string, title: string, type: "DIRECT" | "GROUP") {
  return request<BackendChat>("/api/chats", {
    method: "POST",
    token,
    body: { title, type }
  });
}

export function openBackendDirectChat(token: string, targetUserId: string) {
  return request<BackendChat>("/api/chats/direct", {
    method: "POST",
    token,
    body: { targetUserId }
  });
}

export function listGroupMembers(token: string, groupId: string) {
  return request<BackendChatMember[]>(`/api/groups/${groupId}/members`, { token });
}

export function searchGroupMemberCandidates(token: string, groupId: string, query: string) {
  const q = encodeURIComponent(query);
  return request<SearchUser[]>(`/api/groups/${groupId}/member-candidates?q=${q}`, { token });
}

export function addGroupMember(token: string, groupId: string, userId: string) {
  return request<BackendChat>(`/api/groups/${groupId}/members`, {
    method: "POST",
    token,
    body: { userId }
  });
}

export function removeGroupMember(token: string, groupId: string, userId: string) {
  return request<BackendChat>(`/api/groups/${groupId}/members/${userId}`, {
    method: "DELETE",
    token
  });
}

export function deleteBackendGroup(token: string, groupId: string) {
  return request<void>(`/api/groups/${groupId}`, {
    method: "DELETE",
    token
  });
}

export function deleteBackendDirectChat(token: string, chatId: string) {
  return request<void>(`/api/chats/${chatId}`, {
    method: "DELETE",
    token
  });
}

export function getAdminMe(token: string) {
  return request<AdminMe>("/api/admin/me", { token });
}

export function getAdminOverview(token: string) {
  return request<AdminOverview>("/api/admin/overview", { token });
}

export function searchAdminUsers(token: string, query: string) {
  const q = encodeURIComponent(query);
  return request<AdminUser[]>(`/api/admin/users?q=${q}`, { token });
}

export function listAdminChats(token: string) {
  return request<AdminChat[]>("/api/admin/chats", { token });
}

export function setAdminUserVerified(token: string, userId: string, verified: boolean) {
  return request<AdminUser>(`/api/admin/users/${userId}/verification`, {
    method: "PATCH",
    token,
    body: { verified }
  });
}

export function setAdminUserBanned(token: string, userId: string, banned: boolean) {
  return request<AdminUser>(`/api/admin/users/${userId}/ban`, {
    method: "PATCH",
    token,
    body: { banned }
  });
}

export function deleteAdminGroup(token: string, groupId: string) {
  return request<void>(`/api/admin/groups/${groupId}`, {
    method: "DELETE",
    token
  });
}

export function listAdminReports(token: string) {
  return request<AdminMessageReport[]>("/api/admin/reports", { token });
}

export function resolveAdminReport(token: string, reportId: string, comment?: string) {
  return request<AdminMessageReport>(`/api/admin/reports/${reportId}/resolve`, {
    method: "POST",
    token,
    body: { comment }
  });
}

export function dismissAdminReport(token: string, reportId: string, comment?: string) {
  return request<AdminMessageReport>(`/api/admin/reports/${reportId}/dismiss`, {
    method: "POST",
    token,
    body: { comment }
  });
}

export function reportBackendMessage(token: string, messageId: string, reason?: string) {
  return request<MessageReport>(`/api/messages/${messageId}/report`, {
    method: "POST",
    token,
    body: { reason }
  });
}

export function listBackendMessages(token: string, chatId: string) {
  return request<BackendMessage[]>(`/api/messages/chat/${chatId}`, { token });
}

export function sendBackendMessage(
  token: string,
  chatId: string,
  text: string,
  replyToMessageId?: string | null,
  kind: "text" | "sticker" = "text"
) {
  return request<BackendMessage>(`/api/messages/chat/${chatId}`, {
    method: "POST",
    token,
    body: { text, replyToMessageId, kind }
  });
}

export function uploadBackendAttachment(
  token: string,
  chatId: string,
  file: File | Blob,
  options: {
    fileName: string;
    messageType?: "file" | "image" | "voice" | "video_note" | "sticker";
    durationSec?: number | null;
    originalMimeType?: string | null;
    replyToMessageId?: string | null;
  }
) {
  const formData = new FormData();
  formData.append("file", file, options.fileName);
  formData.append("messageType", options.messageType ?? "file");
  if (options.durationSec != null) {
    formData.append("durationSec", String(options.durationSec));
  }
  if (options.originalMimeType) {
    formData.append("originalMimeType", options.originalMimeType);
  }
  if (options.replyToMessageId) {
    formData.append("replyToMessageId", options.replyToMessageId);
  }

  return request<BackendMessage>(`/api/messages/chat/${chatId}/attachments`, {
    method: "POST",
    token,
    body: formData
  });
}

export function editBackendMessage(token: string, messageId: string, text: string) {
  return request<BackendMessage>(`/api/messages/${messageId}`, {
    method: "PATCH",
    token,
    body: { text }
  });
}

export function deleteBackendMessage(token: string, messageId: string) {
  return request<void>(`/api/messages/${messageId}`, {
    method: "DELETE",
    token
  });
}

export function forwardBackendMessage(token: string, messageId: string, targetChatId: string) {
  return request<BackendMessage>(`/api/messages/${messageId}/forward`, {
    method: "POST",
    token,
    body: { targetChatId }
  });
}

export function toggleBackendMessagePin(token: string, messageId: string) {
  return request<BackendMessage>(`/api/messages/${messageId}/pin/toggle`, {
    method: "POST",
    token
  });
}

export function toggleBackendMessageReaction(token: string, messageId: string, emoji: string) {
  return request<BackendMessage>(`/api/messages/${messageId}/reactions/toggle`, {
    method: "POST",
    token,
    body: { emoji }
  });
}

export function listServers(token: string) {
  return request<{ servers: ServerSummary[] }>("/api/servers", { token });
}

export function createServer(
  token: string,
  input: {
    name: string;
    avatarFile?: File | null;
  }
) {
  const formData = new FormData();
  formData.append("name", input.name);
  if (input.avatarFile) {
    formData.append("avatar", input.avatarFile);
  }

  return request<{
    createdServerId: string;
    invite: ServerInvite;
  } & ServerDetails>("/api/servers", {
    method: "POST",
    token,
    body: formData
  });
}

export function getServerDetails(token: string, serverId: string) {
  return request<ServerDetails>(`/api/servers/${serverId}`, { token });
}

export function createServerChannel(
  token: string,
  serverId: string,
  input: {
    name: string;
    type: "text" | "voice";
  }
) {
  return request<{ channel: ServerChannel }>(`/api/servers/${serverId}/channels`, {
    method: "POST",
    token,
    body: input
  });
}

export function getServerChannelMessages(
  token: string,
  serverId: string,
  channelId: string,
  options?: {
    limit?: number;
    before?: string;
  }
) {
  const params = new URLSearchParams();
  if (typeof options?.limit === "number") {
    params.set("limit", String(options.limit));
  }
  if (options?.before) {
    params.set("before", options.before);
  }
  const suffix = params.toString() ? `?${params.toString()}` : "";
  return request<{ messages: DmMessage[]; hasMore: boolean; nextCursor: string | null }>(
    `/api/servers/${serverId}/channels/${channelId}/messages${suffix}`,
    { token }
  );
}

export function sendServerChannelMessage(
  token: string,
  serverId: string,
  channelId: string,
  input: {
    content: string;
    type?: "text" | "gif";
    clientGroupId?: string;
    clientGroupOrder?: number;
  }
) {
  return request<{ message: DmMessage }>(
    `/api/servers/${serverId}/channels/${channelId}/messages`,
    {
      method: "POST",
      token,
      body: input
    }
  );
}

export function uploadServerChannelAttachment(
  token: string,
  serverId: string,
  channelId: string,
  file: File,
  options?: {
    messageType?: "attachment" | "image" | "voice" | "video_note";
    clientGroupId?: string;
    clientGroupOrder?: number;
    originalMimeType?: string;
    durationSec?: number;
    waveform?: number[];
  }
) {
  const formData = new FormData();
  formData.append("file", file);
  if (options?.messageType) {
    formData.append("messageType", options.messageType);
  }
  if (options?.clientGroupId) {
    formData.append("clientGroupId", options.clientGroupId);
  }
  if (typeof options?.clientGroupOrder === "number") {
    formData.append("clientGroupOrder", String(options.clientGroupOrder));
  }
  if (options?.originalMimeType) {
    formData.append("originalMimeType", options.originalMimeType);
  }
  if (typeof options?.durationSec === "number") {
    formData.append("durationSec", String(options.durationSec));
  }
  if (options?.waveform?.length) {
    formData.append("waveform", JSON.stringify(options.waveform));
  }

  return request<{ message: DmMessage }>(
    `/api/servers/${serverId}/channels/${channelId}/attachments`,
    {
      method: "POST",
      token,
      body: formData
    }
  );
}

export function editServerChannelMessage(
  token: string,
  serverId: string,
  channelId: string,
  messageId: string,
  content: string
) {
  return request<{ message: DmMessage }>(
    `/api/servers/${serverId}/channels/${channelId}/messages/${messageId}`,
    {
      method: "PATCH",
      token,
      body: { content }
    }
  );
}

export function deleteServerChannelMessage(
  token: string,
  serverId: string,
  channelId: string,
  messageId: string
) {
  return request<{ ok: true }>(
    `/api/servers/${serverId}/channels/${channelId}/messages/${messageId}`,
    {
      method: "DELETE",
      token
    }
  );
}

export function toggleServerChannelMessageReaction(
  token: string,
  serverId: string,
  channelId: string,
  messageId: string,
  emoji: string
) {
  return request<{ messageId: string; reactions: DmMessage["reactions"] }>(
    `/api/servers/${serverId}/channels/${channelId}/messages/${messageId}/reactions/toggle`,
    {
      method: "POST",
      token,
      body: { emoji }
    }
  );
}

export function createServerInvite(token: string, serverId: string) {
  return request<{ invite: ServerInvite }>(`/api/servers/${serverId}/invites`, {
    method: "POST",
    token
  });
}

export function getServerInvitePreview(code: string) {
  return request<{ invite: ServerInvitePreview }>(`/api/server-invites/${encodeURIComponent(code)}`);
}

export function acceptServerInvite(token: string, code: string) {
  return request<{ ok: true; serverId: string; details: ServerDetails }>(
    `/api/server-invites/${encodeURIComponent(code)}/accept`,
    { method: "POST", token }
  );
}

export function joinServerVoice(token: string, serverId: string, channelId: string) {
  return request<{ ok: true; voiceStates: ServerVoiceState[] }>(`/api/servers/${serverId}/voice/join`, {
    method: "POST",
    token,
    body: { channelId }
  });
}

export function leaveServerVoice(token: string, serverId: string) {
  return request<{ ok: true }>(`/api/servers/${serverId}/voice/leave`, {
    method: "POST",
    token
  });
}

export function updateServerVoiceState(
  token: string,
  serverId: string,
  input: {
    micMuted?: boolean;
    deafened?: boolean;
    isSpeaking?: boolean;
  }
) {
  return request<{ ok: true }>(`/api/servers/${serverId}/voice/state`, {
    method: "POST",
    token,
    body: input
  });
}

export function kickServerMember(token: string, serverId: string, userId: string) {
  return request<{ ok: true }>(`/api/servers/${serverId}/members/${userId}/kick`, {
    method: "POST",
    token
  });
}

export function muteServerMember(
  token: string,
  serverId: string,
  userId: string,
  minutes: number
) {
  return request<{ ok: true; mutedUntil: string }>(`/api/servers/${serverId}/members/${userId}/mute`, {
    method: "POST",
    token,
    body: { minutes }
  });
}

export function moveServerMember(
  token: string,
  serverId: string,
  userId: string,
  channelId: string
) {
  return request<{ ok: true }>(`/api/servers/${serverId}/members/${userId}/move`, {
    method: "POST",
    token,
    body: { channelId }
  });
}

export function blockUser(token: string, userId: string) {
  return request<{ ok: true }>(`/api/users/${userId}/block`, {
    method: "POST",
    token
  });
}

export function unblockUser(token: string, userId: string) {
  return request<{ ok: true }>(`/api/users/${userId}/block`, {
    method: "DELETE",
    token
  });
}

export function listDms(token: string) {
  return request<{ dms: DmSummary[] }>("/api/dms", { token });
}

export function openDm(token: string, tag: string) {
  return request<{ dm: { id: string; peer: SearchUser } }>("/api/dms/open", {
    method: "POST",
    token,
    body: { tag }
  });
}

export function deleteDm(token: string, dmId: string) {
  return request<{ ok: true }>(`/api/dms/${dmId}`, {
    method: "DELETE",
    token
  });
}

export function getMessages(
  token: string,
  dmId: string,
  options?: {
    before?: string;
    limit?: number;
  }
) {
  const params = new URLSearchParams();

  if (options?.before) {
    params.set("before", options.before);
  }

  if (typeof options?.limit === "number") {
    params.set("limit", String(options.limit));
  }

  const query = params.toString();
  const path = query ? `/api/dms/${dmId}/messages?${query}` : `/api/dms/${dmId}/messages`;
  return request<DmMessagesPage>(path, { token });
}

export function sendMessage(
  token: string,
  dmId: string,
  content: string,
  type: "text" | "gif" = "text",
  replyToMessageId?: string,
  options?: {
    e2eePayloadJson?: string;
    clientGroupId?: string;
    clientGroupOrder?: number;
  }
) {
  return request<{ message: DmMessage }>(`/api/dms/${dmId}/messages`, {
    method: "POST",
    token,
    body: {
      content,
      type,
      replyToMessageId,
      e2eePayloadJson: options?.e2eePayloadJson,
      clientGroupId: options?.clientGroupId,
      clientGroupOrder: options?.clientGroupOrder
    }
  });
}

export function editMessage(
  token: string,
  dmId: string,
  messageId: string,
  content: string
) {
  return request<{ message: DmMessage }>(`/api/dms/${dmId}/messages/${messageId}`, {
    method: "PATCH",
    token,
    body: { content }
  });
}

export function searchDmMessages(
  token: string,
  dmId: string,
  query: string,
  options?: {
    limit?: number;
    before?: string;
  }
) {
  const normalizedLimit = Math.max(1, Math.min(100, Math.floor(options?.limit ?? 20)));
  const params = new URLSearchParams();
  params.set("q", query);
  params.set("limit", String(normalizedLimit));
  if (options?.before) {
    params.set("before", options.before);
  }

  return request<DmSearchResultPage>(
    `/api/dms/${dmId}/messages/search?${params.toString()}`,
    { token }
  );
}

export function uploadAttachment(
  token: string,
  dmId: string,
  file: File,
  options?: {
    messageType?: "attachment" | "image" | "voice" | "video_note";
    replyToMessageId?: string;
    isE2ee?: boolean;
    e2eePayloadJson?: string;
    clientGroupId?: string;
    clientGroupOrder?: number;
    originalMimeType?: string;
    durationSec?: number;
    waveform?: number[];
  }
) {
  const formData = new FormData();
  formData.append("file", file);
  if (options?.messageType) {
    formData.append("messageType", options.messageType);
  }
  if (options?.replyToMessageId) {
    formData.append("replyToMessageId", options.replyToMessageId);
  }
  if (options?.isE2ee) {
    formData.append("isE2ee", "true");
  }
  if (options?.e2eePayloadJson) {
    formData.append("e2eePayloadJson", options.e2eePayloadJson);
  }
  if (options?.clientGroupId) {
    formData.append("clientGroupId", options.clientGroupId);
  }
  if (typeof options?.clientGroupOrder === "number") {
    formData.append("clientGroupOrder", String(options.clientGroupOrder));
  }
  if (options?.originalMimeType) {
    formData.append("originalMimeType", options.originalMimeType);
  }
  if (typeof options?.durationSec === "number") {
    formData.append("durationSec", String(options.durationSec));
  }
  if (options?.waveform && options.waveform.length > 0) {
    formData.append("waveform", JSON.stringify(options.waveform));
  }

  return request<{ message: DmMessage }>(`/api/dms/${dmId}/attachments`, {
    method: "POST",
    token,
    body: formData
  });
}

export function deleteMessage(token: string, dmId: string, messageId: string) {
  return request<{ ok: true }>(`/api/dms/${dmId}/messages/${messageId}`, {
    method: "DELETE",
    token
  });
}

export function toggleMessageReaction(
  token: string,
  dmId: string,
  messageId: string,
  emoji: string
) {
  return request<{ messageId: string; reactions: DmMessage["reactions"] }>(
    `/api/dms/${dmId}/messages/${messageId}/reactions/toggle`,
    {
      method: "POST",
      token,
      body: { emoji }
    }
  );
}

export function upsertMyE2eeDeviceKey(
  token: string,
  input: {
    algorithm: "P-256";
    publicKeyJwk: JsonWebKey;
  }
) {
  return request<{ deviceKey: NonNullable<E2eeDeviceKey> }>("/api/e2ee/device-key", {
    method: "PUT",
    token,
    body: input
  });
}

export function upsertMyE2eeDevice(
  token: string,
  deviceId: string,
  input: {
    algorithm: "P-256";
    publicKeyJwk: JsonWebKey;
    deviceLabel?: string;
  }
) {
  return request<{ deviceKey: E2eeUserDevice }>(`/api/e2ee/devices/${encodeURIComponent(deviceId)}/key`, {
    method: "PUT",
    token,
    body: input
  });
}

export function getMyE2eeDeviceKey(token: string) {
  return request<{ deviceKey: E2eeDeviceKey }>("/api/e2ee/device-key", { token });
}

export function getUserE2eeDeviceKey(token: string, userId: string) {
  return request<{ deviceKey: E2eeDeviceKey }>(`/api/e2ee/users/${userId}/device-key`, { token });
}

export function getMyE2eeDevices(token: string) {
  return request<{ devices: E2eeUserDevice[] }>("/api/e2ee/devices", { token });
}

export function getUserE2eeDevices(token: string, userId: string) {
  return request<{ devices: E2eeUserDevice[] }>(`/api/e2ee/users/${userId}/devices`, { token });
}

export function getSystemEmojis(token: string) {
  return request<{ emojis: SystemEmoji[] }>("/api/system/emojis", { token });
}

export function searchGifs(token: string, query: string) {
  const q = encodeURIComponent(query);
  return request<TenorSearchResult>(`/api/system/gifs/search?q=${q}`, {
    token
  });
}

export function getCallIceServers(token: string) {
  return request<{ iceServers: CallIceServer[] }>("/api/system/calls/ice-servers", { token });
}

export function getLinkPreview(token: string, url: string) {
  const encodedUrl = encodeURIComponent(url);
  return request<{ preview: LinkPreview | null }>(`/api/system/link-preview?url=${encodedUrl}`, {
    token
  });
}
