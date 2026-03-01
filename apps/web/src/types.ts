export type User = {
  id: string;
  login: string;
  tag: string;
  displayName: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  avatarFrameKey?: string | null;
  coinsBalance?: number;
  createdAt?: string;
  lastSeenAt?: string | null;
};

export type AuthResponse = {
  token: string;
  user: User;
};

export type SearchUser = {
  id: string;
  login: string;
  tag: string;
  displayName: string;
  avatarUrl?: string | null;
  avatarFrameKey?: string | null;
  isOnline: boolean;
  lastSeenAt: string | null;
  isBlockedByMe: boolean;
  hasBlockedMe: boolean;
};

export type UserProfile = {
  id: string;
  login: string;
  tag: string;
  displayName: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  avatarFrameKey?: string | null;
  createdAt: string;
  lastSeenAt: string | null;
  isOnline: boolean;
  isBlockedByMe: boolean;
  hasBlockedMe: boolean;
};

export type MessageAttachment = {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  downloadUrl: string;
};

export type MessageType = "text" | "gif" | "attachment" | "image" | "voice" | "video_note";

export type MessageReaction = {
  emoji: string;
  count: number;
  reactedByMe: boolean;
};

export type MessageReply = {
  id: string;
  senderTag: string;
  content: string;
  type: MessageType;
  isE2ee?: boolean;
};

export type DmSummary = {
  id: string;
  peer: SearchUser;
  updatedAt: string;
  unreadCount: number;
  lastMessage: {
    id: string;
    senderId: string;
    content: string;
    isE2ee?: boolean;
    e2eePayloadJson?: string | null;
    createdAt: string;
    type: MessageType;
    attachment: MessageAttachment | null;
    durationSec: number | null;
    waveform: number[];
  } | null;
};

export type DmCallSignalType = "offer" | "answer" | "ice-candidate" | "hangup" | "decline" | "ringing";

export type DmCallIceCandidate = {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
};

export type RealtimeEvent =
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

export type DmMessage = {
  id: string;
  dmId: string;
  senderId: string;
  senderTag: string;
  content: string;
  isE2ee?: boolean;
  e2eePayloadJson?: string | null;
  clientGroupId?: string | null;
  clientGroupOrder?: number | null;
  createdAt: string;
  editedAt: string | null;
  type: MessageType;
  attachment: MessageAttachment | null;
  isReadByRecipient: boolean;
  durationSec: number | null;
  waveform: number[];
  replyTo: MessageReply | null;
  reactions: MessageReaction[];
};

export type DmSearchResultMessage = {
  id: string;
  dmId: string;
  senderId: string;
  senderTag: string;
  content: string;
  createdAt: string;
  editedAt: string | null;
  type: "text" | "gif";
};

export type DmSearchResultPage = {
  messages: DmSearchResultMessage[];
  hasMore: boolean;
  nextCursor: string | null;
};

export type DmMessagesPage = {
  messages: DmMessage[];
  hasMore: boolean;
  nextCursor: string | null;
};

export type SystemEmoji = {
  key: string;
  symbol: string;
  title: string;
};

export type TenorGif = {
  id: string;
  title: string;
  previewUrl: string;
  url: string;
};

export type TenorSearchResult = {
  gifs: TenorGif[];
  disabled: boolean;
  reason: string | null;
};

export type LinkPreview = {
  url: string;
  title: string;
  description: string | null;
  image: string | null;
  siteName: string;
};

export type E2eeUserDevice = {
  deviceId: string;
  userId: string;
  deviceLabel: string | null;
  algorithm: "P-256";
  publicKeyJwk: JsonWebKey;
  fingerprint: string;
  updatedAt: string;
  lastSeenAt: string;
};

export type ShopAvatarFrameItem = {
  key: string;
  name: string;
  priceCoins: number;
};

export type AvatarFramesShopState = {
  coinsBalance: number;
  ownedAvatarFrameKeys: string[];
  selectedAvatarFrameKey: string | null;
  items: ShopAvatarFrameItem[];
};

export type ServerRole = "admin" | "member";
export type ServerChannelType = "text" | "voice";

export type ServerSummary = {
  id: string;
  name: string;
  avatarUrl: string | null;
  ownerUserId: string;
  memberCount: number;
  updatedAt: string;
};

export type ServerChannel = {
  id: string;
  name: string;
  type: ServerChannelType;
  position: number;
  isSystemLocked: boolean;
  createdByUserId: string | null;
};

export type ServerMember = {
  userId: string;
  displayName: string;
  login: string;
  tag: string;
  avatarUrl: string | null;
  avatarFrameKey?: string | null;
  role: ServerRole;
  isOnline: boolean;
  lastSeenAt: string | null;
  mutedUntil: string | null;
  joinedAt: string;
};

export type ServerVoiceState = {
  userId: string;
  channelId: string | null;
  micMuted: boolean;
  deafened: boolean;
  isSpeaking: boolean;
  updatedAt: string;
};

export type ServerDetails = {
  server: {
    id: string;
    name: string;
    avatarUrl: string | null;
    ownerUserId: string;
    myRole: ServerRole;
    createdAt: string;
    updatedAt: string;
  };
  channels: ServerChannel[];
  members: ServerMember[];
  voiceStates: ServerVoiceState[];
};

export type ServerInvite = {
  code: string;
  expiresAt: string;
  inviteUrlPath: string;
};

export type ServerInvitePreview = {
  code: string;
  serverId: string;
  serverName: string;
  serverAvatarUrl: string | null;
  memberCount: number;
  expiresAt: string;
  expired: boolean;
};

export type E2eeDeviceKey = {
  algorithm: "P-256";
  publicKeyJwk: JsonWebKey;
  fingerprint: string;
  updatedAt: string;
} | null;
