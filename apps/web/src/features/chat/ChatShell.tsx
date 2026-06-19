import { CSSProperties, ChangeEvent, DragEvent as ReactDragEvent, FormEvent, Fragment, KeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode, SyntheticEvent, useEffect, useMemo, useRef, useState, WheelEvent } from "react";
import {
  Avatar,
  Badge,
  Button,
  Group,
  Indicator,
  Modal,
  Paper,
  ScrollArea,
  SegmentedControl,
  Select,
  Stack,
  Text,
  TextInput
} from "@mantine/core";
import {
  IconArrowDown,
  IconArrowLeft,
  IconChecks,
  IconCopy,
  IconCornerUpLeft,
  IconFlag,
  IconMessageCircle2,
  IconMicrophone,
  IconMoodSmile,
  IconPaperclip,
  IconPencil,
  IconPhone,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconPinned,
  IconPlus,
  IconSearch,
  IconSend,
  IconSettings,
  IconShare3,
  IconShieldCheck,
  IconSquareRoundedFilled,
  IconTrash,
  IconUserCircle,
  IconUsers,
  IconVideo,
  IconX
} from "@tabler/icons-react";
import { EmojiPicker } from "../emoji/EmojiPicker";
import { DmCallIceCandidate, RealtimeEvent, SearchUser, SystemEmoji, User } from "../../types";
import verifyBadgeIcon from "../../assets/icons/verify-badge.png";
import {
  AdminChat,
  AdminMessageReport,
  AdminOverview,
  AdminUser,
  BackendChat,
  BackendChatMember,
  BackendMessage,
  addGroupMember,
  createBackendChat,
  createRealtimeSocket,
  deleteBackendDirectChat,
  deleteAdminGroup,
  deleteBackendGroup,
  deleteBackendMessage,
  dismissAdminReport,
  editBackendMessage,
  forwardBackendMessage,
  getAdminMe,
  getAdminOverview,
  getCallIceServers,
  listAdminChats,
  listAdminReports,
  listBackendChats,
  listBackendMessages,
  listGroupMembers,
  openBackendDirectChat,
  parseRealtimeEvent,
  removeGroupMember,
  reportBackendMessage,
  resolveApiUrl,
  resolveMediaUrl,
  resolveAdminReport,
  searchAdminUsers,
  searchGroupMemberCandidates,
  searchUsers,
  sendBackendMessage,
  setAdminUserBanned,
  setAdminUserVerified,
  toggleBackendMessagePin,
  toggleBackendMessageReaction,
  updateProfile,
  uploadBackendAttachment,
  uploadMyAvatar
} from "../../api/client";

type Props = {
  token: string;
  user: User;
  onUserUpdate: (nextUser: User) => void;
  onLogout: () => void;
};

type ThemeMode = "dark" | "light";
type DialogType = "private" | "group";
type MessageKind = "text" | "file" | "voice" | "video_note" | "sticker";
type ProfileModalSection = "profile" | "settings";
type AdminPanelTab = "overview" | "users" | "chats" | "reports";
type MobileView = "chats" | "chat" | "contacts" | "settings" | "profile";
type CreateChatMode = "DIRECT" | "GROUP";
type OpenedVideoNote = {
  id: string;
  url: string;
  durationSec: number | null;
};

type OpenedImage = {
  id: string;
  url: string;
  title: string;
};

type ChatMediaItem = {
  id: string;
  type: "image" | "video_note";
  url: string;
  title: string;
  durationSec: number | null;
};

type StickerItem = {
  key: string;
  symbol: string;
  title: string;
  packId: string;
  fileName?: string | null;
  mimeType?: string | null;
  custom?: boolean;
};

type StickerPack = {
  id: string;
  title: string;
  icon: string;
  stickers: Omit<StickerItem, "packId">[];
};

type ForwardDraft = {
  sourceDialogId: string;
  message: ChatMessage;
};

type MessageReplyDraft = {
  id: string;
  author: string;
  text: string;
};

type MessageContextMenuState = {
  messageId: string;
  x: number;
  y: number;
};

type ActiveCallState = {
  dmId: string;
  callId: string;
  peerUserId: string;
  peerTitle: string;
  startedAt: number;
  muted: boolean;
  direction: "incoming" | "outgoing";
  status: "incoming" | "ringing" | "connecting" | "active";
};

type ChatMessage = {
  id: string;
  author: string;
  mine: boolean;
  kind: MessageKind;
  text: string;
  time: string;
  createdAt?: string;
  durationSec: number | null;
  fileName: string | null;
  fileSize: number | null;
  mediaUrl: string | null;
  mimeType: string | null;
  replyTo?: MessageReplyDraft | null;
  pinned?: boolean;
  reactions?: MessageReaction[];
};

type MessageReaction = {
  emoji: string;
  count: number;
  reactedByMe: boolean;
};

type FolderItem = {
  id: string;
  name: string;
  required: boolean;
};

type DialogItem = {
  id: string;
  folderId: string;
  type: DialogType;
  peerUserId?: string | null;
  ownerUserId?: string | null;
  peerAvatarUrl?: string | null;
  peerIsOnline?: boolean;
  memberCount?: number;
  currentUserRole?: "owner" | "member" | null;
  title: string;
  subtitle: string;
  initials: string;
  unread: number;
  lastTime: string;
  messages: ChatMessage[];
};

type PersistedChatState = {
  dialogs: DialogItem[];
  folders: FolderItem[];
  selectedDialogId: string;
  activeFolderId: string;
};

const THEME_KEY = "psugram_theme";
const CHAT_STATE_KEY_PREFIX = "psugram_chat_state_v4";
const RECENT_STICKERS_KEY = "psugram_recent_stickers_v1";
const CUSTOM_STICKERS_KEY_PREFIX = "psugram_custom_stickers_v1";
const SELF_DIALOG_ID = "dm-self";
const CUSTOM_STICKER_MAX_BYTES = 1024 * 1024;
const VIDEO_NOTE_SOFT_LIMIT_SECONDS = 60;
const SPAM_SHORT_MESSAGE_MAX_CHARS = 2;
const SPAM_SHORT_MESSAGE_LIMIT = 3;
const SPAM_WINDOW_MS = 5000;
const SPAM_COOLDOWN_MS = 10000;
const FALLBACK_CALL_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" }
];
const FOLDERS_BASE: FolderItem[] = [
  { id: "personal", name: "Личные", required: true },
  { id: "study", name: "Учёба", required: true }
];

const EMOJI_SET: SystemEmoji[] = [
  { key: "smile", symbol: "🙂", title: "Улыбка" },
  { key: "laugh", symbol: "😂", title: "Смех" },
  { key: "wink", symbol: "😉", title: "Подмигивание" },
  { key: "cool", symbol: "😎", title: "Круто" },
  { key: "heart", symbol: "❤️", title: "Сердце" },
  { key: "fire", symbol: "🔥", title: "Огонь" },
  { key: "ok", symbol: "👌", title: "Окей" },
  { key: "thinking", symbol: "🤔", title: "Думаю" },
  { key: "party", symbol: "🎉", title: "Праздник" },
  { key: "thumbup", symbol: "👍", title: "Лайк" },
  { key: "star", symbol: "⭐", title: "Звезда" },
  { key: "book", symbol: "📚", title: "Учёба" }
];

const STICKER_PACKS: StickerPack[] = [
  {
    id: "psu",
    title: "PSU",
    icon: "🎓",
    stickers: [
      { key: "psu-study", symbol: "📚", title: "Учёба" },
      { key: "psu-fire", symbol: "🔥", title: "Сессия" },
      { key: "psu-coffee", symbol: "☕", title: "Кофе" },
      { key: "psu-star", symbol: "🌟", title: "Отлично" },
      { key: "psu-party", symbol: "🥳", title: "Сдали" },
      { key: "psu-brain", symbol: "🧠", title: "Думаю" },
      { key: "psu-laptop", symbol: "💻", title: "Код" },
      { key: "psu-check", symbol: "✅", title: "Готово" }
    ]
  },
  {
    id: "mood",
    title: "Настроение",
    icon: "🙂",
    stickers: [
      { key: "mood-heart", symbol: "💖", title: "Сердечко" },
      { key: "mood-sparkles", symbol: "✨", title: "Искры" },
      { key: "mood-laugh", symbol: "😂", title: "Смешно" },
      { key: "mood-wow", symbol: "😳", title: "Ого" },
      { key: "mood-cool", symbol: "😎", title: "Круто" },
      { key: "mood-cry", symbol: "😭", title: "Плачу" },
      { key: "mood-angry", symbol: "😤", title: "Злюсь" },
      { key: "mood-hug", symbol: "🫂", title: "Обнять" }
    ]
  },
  {
    id: "actions",
    title: "Действия",
    icon: "⚡",
    stickers: [
      { key: "act-like", symbol: "👍", title: "Лайк" },
      { key: "act-dislike", symbol: "👎", title: "Не то" },
      { key: "act-clap", symbol: "👏", title: "Аплодисменты" },
      { key: "act-pray", symbol: "🙏", title: "Спасибо" },
      { key: "act-eyes", symbol: "👀", title: "Смотрю" },
      { key: "act-write", symbol: "✍️", title: "Пишу" },
      { key: "act-run", symbol: "🏃", title: "Бегу" },
      { key: "act-sos", symbol: "🆘", title: "Помогите" }
    ]
  }
];

const STICKER_SET: StickerItem[] = STICKER_PACKS.flatMap((pack) =>
  pack.stickers.map((sticker) => ({
    ...sticker,
    packId: pack.id
  }))
);

const QUICK_REACTIONS = ["😢", "🤬", "👏", "❤️", "👍", "👎", "🔥"];

function loadCustomStickers(storageKey: string): StickerItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter((item): item is {
        key: string;
        symbol: string;
        title: string;
        fileName?: string | null;
        mimeType?: string | null;
      } =>
        item &&
        typeof item.key === "string" &&
        typeof item.symbol === "string" &&
        item.symbol.startsWith("data:image/") &&
        typeof item.title === "string"
      )
      .slice(0, 24)
      .map((item) => ({
        key: item.key,
        symbol: item.symbol,
        title: item.title,
        packId: "custom",
        fileName: item.fileName ?? "sticker.png",
        mimeType: item.mimeType ?? "image/png",
        custom: true
      }));
  } catch {
    return [];
  }
}

function isImageSticker(value: string | null | undefined): boolean {
  return Boolean(value?.startsWith("data:image/") || value?.startsWith("blob:") || value?.startsWith("http"));
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, payload] = dataUrl.split(",");
  const mimeType = meta.match(/^data:(.*?);base64$/)?.[1] ?? "image/png";
  const binary = atob(payload ?? "");
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: mimeType });
}

function resolveAvatarDisplayUrl(path: string, version: number): string {
  const url = resolveApiUrl(path);
  if (version <= 0) {
    return url;
  }

  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}v=${version}`;
}

async function fileToDataUrl(file: File): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }
      reject(new Error("Cannot read file"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Cannot read file"));
    reader.readAsDataURL(file);
  });
}

function initials(value: string): string {
  const parts = value
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
  }

  return (parts[0]?.slice(0, 2) ?? "PS").toUpperCase();
}

function nowTime(): string {
  return new Date().toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function maskPhone(login: string): string {
  const digits = login.replace(/\D/g, "");
  if (digits.length < 11) {
    return login;
  }

  return `+${digits.slice(0, 1)} (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7, 9)}-${digits.slice(9, 11)}`;
}

function formatDuration(valueSec: number | null): string {
  const sec = Math.max(1, Math.floor(valueSec ?? 0));
  const mm = Math.floor(sec / 60)
    .toString()
    .padStart(2, "0");
  const ss = (sec % 60).toString().padStart(2, "0");
  return `${mm}:${ss}`;
}

function formatPlaybackTime(valueSec: number | null): string {
  const sec = Math.max(0, Math.floor(valueSec ?? 0));
  const mm = Math.floor(sec / 60)
    .toString()
    .padStart(2, "0");
  const ss = (sec % 60).toString().padStart(2, "0");
  return `${mm}:${ss}`;
}

function clampProgress(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.min(1, Math.max(0, value));
}

function formatBytes(value: number | null): string {
  const size = value ?? 0;
  if (size < 1024) {
    return `${size} B`;
  }
  if (size < 1024 * 1024) {
    return `${Math.round(size / 1024)} KB`;
  }
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function isBrowserPreviewMimeType(value: string | null): boolean {
  if (!value) {
    return false;
  }

  return value.startsWith("image/") || value.startsWith("text/") || value === "application/pdf";
}

function getDialogSubtitleFromMessage(message: ChatMessage): string {
  if (message.kind === "text") {
    return message.text || "Текстовое сообщение";
  }

  if (message.kind === "sticker") {
    return `Стикер ${message.text || ""}`.trim();
  }

  if (message.kind === "file") {
    return `Файл: ${message.fileName ?? "вложение"}`;
  }

  if (message.kind === "voice") {
    return `Голосовое ${formatDuration(message.durationSec)}`;
  }

  return `Кружок ${formatDuration(message.durationSec)}`;
}

function getReplyPreviewText(value: string, maxLength = 90): string {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

function formatBackendTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return nowTime();
  }

  return date.toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function startOfLocalDay(value: Date): string {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate()).toISOString();
}

function messageDateKey(message: ChatMessage): string {
  const date = message.createdAt ? new Date(message.createdAt) : new Date();
  if (Number.isNaN(date.getTime())) {
    return startOfLocalDay(new Date());
  }

  return startOfLocalDay(date);
}

function formatMessageDateLabel(value: string): string {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) {
    return "Сегодня";
  }

  if (date.toDateString() === yesterday.toDateString()) {
    return "Вчера";
  }

  return date.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: date.getFullYear() === today.getFullYear() ? undefined : "numeric"
  });
}

function backendChatToDialog(chat: BackendChat, messages: ChatMessage[] = []): DialogItem {
  const lastMessage = messages[messages.length - 1] ?? null;
  const title = chat.type === "DIRECT" ? (chat.peerTitle ?? chat.title) : chat.title;

  return {
    id: chat.id,
    folderId: "personal",
    type: chat.type === "GROUP" ? "group" : "private",
    peerUserId: chat.peerUserId,
    ownerUserId: chat.ownerUserId,
    peerAvatarUrl: chat.peerAvatarUrl,
    peerIsOnline: chat.peerIsOnline,
    memberCount: chat.memberCount,
    currentUserRole: chat.currentUserRole,
    title,
    subtitle: lastMessage
      ? getDialogSubtitleFromMessage(lastMessage)
      : chat.type === "GROUP"
        ? `${chat.memberCount} участников`
        : "Сообщений пока нет",
    initials: initials(title),
    unread: 0,
    lastTime: lastMessage ? lastMessage.time : formatBackendTime(chat.createdAt),
    messages
  };
}

function backendMessageToChatMessage(
  message: BackendMessage,
  token: string,
  replyTo: MessageReplyDraft | null = null
): ChatMessage {
  const mediaUrl = message.mediaUrl
    ? resolveMediaUrl(message.mediaUrl, token)
    : null;

  return {
    id: message.id,
    author: message.senderName,
    mine: message.mine,
    kind:
      message.kind === "file" ||
      message.kind === "voice" ||
      message.kind === "video_note" ||
      message.kind === "sticker"
        ? message.kind
        : "text",
    text: message.text,
    time: formatBackendTime(message.editedAt ?? message.createdAt),
    createdAt: message.createdAt,
    durationSec: message.durationSec,
    fileName: message.fileName,
    fileSize: message.fileSize,
    mediaUrl,
    mimeType: message.mimeType,
    replyTo,
    pinned: message.pinned,
    reactions: message.reactions ?? []
  };
}

function mergeBackendDialogsWithLocalState(
  previousDialogs: DialogItem[],
  backendDialogs: DialogItem[],
  displayName: string
): DialogItem[] {
  const selfDialog =
    previousDialogs.find((dialog) => dialog.id === SELF_DIALOG_ID) ?? buildInitialDialogs(displayName)[0];
  const previousById = new Map(previousDialogs.map((dialog) => [dialog.id, dialog]));

  return [
    selfDialog,
    ...backendDialogs.map((backendDialog) => {
      const previousDialog = previousById.get(backendDialog.id);
      return previousDialog
        ? {
          ...backendDialog,
          folderId: previousDialog.folderId
        }
        : backendDialog;
    })
  ];
}

function isBackendDialogId(dialogId: string): boolean {
  return dialogId !== SELF_DIALOG_ID && !dialogId.startsWith("dm-") && !dialogId.startsWith("dlg-") && !dialogId.startsWith("grp-");
}

const PROFANITY_MASK = "****";
const PROFANITY_PATTERNS = [
  "бля",
  "сука",
  "хуй",
  "хуе",
  "хуё",
  "пизд",
  "еба",
  "ёба",
  "ебл",
  "ёбл",
  "ебан",
  "ёбан",
  "муд",
  "гандон",
  "долбо"
].map((stem) => new RegExp(`(^|[^\\p{L}\\p{N}_])${stem}[\\p{L}\\p{N}_]*(?=$|[^\\p{L}\\p{N}_])`, "giu"));

function maskProfanity(value: string): string {
  return PROFANITY_PATTERNS.reduce(
    (result, pattern) => result.replace(pattern, `$1${PROFANITY_MASK}`),
    value
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeHandle(value: string): string {
  return value
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
}

function buildDefaultHandle(displayName: string, userId: string): string {
  const fromName = normalizeHandle(displayName);
  if (fromName.length >= 3) {
    return fromName;
  }

  const suffix = userId.replace(/[^a-z0-9]/gi, "").slice(-6).toLowerCase() || "user";
  return `psu_${suffix}`;
}

function getUserHandle(user: User): string {
  const backendHandle = normalizeHandle(user.handle ?? user.tag ?? "");
  return backendHandle || buildDefaultHandle(user.displayName, user.id);
}

function normalizeUserSearchQuery(value: string): string {
  return value.trim().replace(/^@+/, "").replace(/^id:/i, "");
}

function normalizeStudentTicket(value: string): string {
  return value.toUpperCase().replace(/[^А-ЯA-Z0-9]/g, "");
}

function isVerifiedStudentTicket(value: string): boolean {
  const normalized = normalizeStudentTicket(value);
  return /^(ИКНТ|ФМИ|ФС|ФК|ИП)[1-9]\d{3,4}$/.test(normalized);
}

function buildIntroMessage(author: string, text: string): ChatMessage {
  return {
    id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    author,
    mine: false,
    kind: "text",
    text,
    time: nowTime(),
    createdAt: new Date().toISOString(),
    durationSec: null,
    fileName: null,
    fileSize: null,
    mediaUrl: null,
    mimeType: null
  };
}

function getSupportedRecorderMimeType(candidates: string[]): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return undefined;
  }

  return candidates.find((value) => MediaRecorder.isTypeSupported(value));
}

function getPreferredVoiceMimeType(): string | undefined {
  return getSupportedRecorderMimeType([
    "audio/webm;codecs=opus",
    "audio/ogg;codecs=opus",
    "audio/webm",
    "audio/mp4;codecs=mp4a.40.2",
    "audio/mp4",
    "audio/aac"
  ]);
}

function getPreferredVideoMimeType(): string | undefined {
  return getSupportedRecorderMimeType([
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4;codecs=h264,aac",
    "video/mp4"
  ]);
}

function normalizeRecorderMimeType(value: string | undefined, fallback: string): string {
  const normalized = value?.split(";")[0]?.trim().toLowerCase();
  return normalized && normalized.includes("/") ? normalized : fallback;
}

function getMediaOriginHint(kind: "voice" | "video_note"): string | null {
  if (typeof window === "undefined" || window.isSecureContext) {
    return null;
  }

  const featureName = kind === "voice" ? "Голосовые" : "Кружки";
  return `${featureName} работают только через HTTPS или localhost. Открой сайт на этом ноутбуке через localhost, а для телефона/друзей нужен HTTPS.`;
}

function getMediaUnsupportedHint(kind: "voice" | "video_note"): string {
  const originHint = getMediaOriginHint(kind);
  if (originHint) {
    return originHint;
  }

  return kind === "voice"
    ? "Этот браузер не умеет записывать голосовые"
    : "Этот браузер не умеет записывать кружки";
}

function getMediaErrorHint(error: unknown, kind: "voice" | "video_note"): string {
  const originHint = getMediaOriginHint(kind);
  if (originHint) {
    return originHint;
  }

  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return kind === "voice" ? "Разрешите доступ к микрофону" : "Разрешите доступ к камере и микрофону";
    }

    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return kind === "voice" ? "Микрофон не найден" : "Камера или микрофон не найдены";
    }
  }

  return kind === "voice" ? "Не удалось включить микрофон" : "Не удалось включить камеру/микрофон";
}

function getCallMediaErrorHint(error: unknown): string {
  const originHint = getMediaOriginHint("voice");
  if (originHint) {
    return originHint.replace("Голосовые", "Звонки");
  }

  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return "Разрешите доступ к микрофону для звонка";
    }

    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
      return "Микрофон для звонка не найден";
    }
  }

  return "Не удалось включить микрофон для звонка";
}

function buildInitialDialogs(displayName: string): DialogItem[] {
  return [
    {
      id: SELF_DIALOG_ID,
      folderId: "personal",
      type: "private",
      title: `${displayName} (вы)`,
      subtitle: "Личные заметки",
      initials: initials(displayName),
      unread: 0,
      lastTime: "09:15",
      messages: [
        {
          id: "self1",
          author: "PSUgram",
          mine: false,
          kind: "text",
          text: "Это чат с собой. Здесь можно хранить заметки, файлы, голосовые и кружки.",
          time: "09:15",
          durationSec: null,
          fileName: null,
          fileSize: null,
          mediaUrl: null,
          mimeType: null
        }
      ]
    },
    {
      id: "dm-1",
      folderId: "study",
      type: "private",
      title: "Куратор курса",
      subtitle: "Отправьте отчёт до 18:00",
      initials: "КК",
      unread: 2,
      lastTime: "11:16",
      messages: [
        {
          id: "m1",
          author: "Куратор курса",
          mine: false,
          kind: "text",
          text: "Привет. Не забудь загрузить лабораторную в учебный чат.",
          time: "11:14",
          durationSec: null,
          fileName: null,
          fileSize: null,
          mediaUrl: null,
          mimeType: null
        },
        {
          id: "m2",
          author: "Вы",
          mine: true,
          kind: "text",
          text: "Принял, отправлю после пары.",
          time: "11:16",
          durationSec: null,
          fileName: null,
          fileSize: null,
          mediaUrl: null,
          mimeType: null
        }
      ]
    },
    {
      id: "dm-2",
      folderId: "personal",
      type: "private",
      title: "Данил",
      subtitle: "Потом наберу после 18:00",
      initials: "ДА",
      unread: 0,
      lastTime: "10:25",
      messages: [
        {
          id: "m3",
          author: "Данил",
          mine: false,
          kind: "text",
          text: "Скинь ссылку на репозиторий, посмотрю вечером.",
          time: "10:21",
          durationSec: null,
          fileName: null,
          fileSize: null,
          mediaUrl: null,
          mimeType: null
        },
        {
          id: "m4",
          author: "Вы",
          mine: true,
          kind: "text",
          text: "Ок, как только залью изменения.",
          time: "10:25",
          durationSec: null,
          fileName: null,
          fileSize: null,
          mediaUrl: null,
          mimeType: null
        }
      ]
    },
    {
      id: "grp-1",
      folderId: "study",
      type: "group",
      title: "ПМИ-31 / Алгоритмы",
      subtitle: "45 участников",
      initials: "A3",
      unread: 5,
      lastTime: "09:48",
      messages: [
        {
          id: "m5",
          author: "Иван",
          mine: false,
          kind: "text",
          text: "Кто завтра идёт на консультацию?",
          time: "09:41",
          durationSec: null,
          fileName: null,
          fileSize: null,
          mediaUrl: null,
          mimeType: null
        },
        {
          id: "m6",
          author: "Вы",
          mine: true,
          kind: "text",
          text: "Я буду к 13:00.",
          time: "09:48",
          durationSec: null,
          fileName: null,
          fileSize: null,
          mediaUrl: null,
          mimeType: null
        }
      ]
    },
    {
      id: "grp-2",
      folderId: "study",
      type: "group",
      title: "PSU Web Team",
      subtitle: "Обсуждение дизайна",
      initials: "WT",
      unread: 0,
      lastTime: "08:55",
      messages: [
        {
          id: "m7",
          author: "Дизайнер",
          mine: false,
          kind: "text",
          text: "Сделаем чат-лист компактнее как в Telegram.",
          time: "08:55",
          durationSec: null,
          fileName: null,
          fileSize: null,
          mediaUrl: null,
          mimeType: null
        }
      ]
    }
  ];
}

function normalizeFolders(stored: FolderItem[] | null | undefined): FolderItem[] {
  const next: FolderItem[] = [...FOLDERS_BASE];

  if (!Array.isArray(stored)) {
    return next;
  }

  const usedIds = new Set(next.map((folder) => folder.id));
  for (const folder of stored) {
    if (!folder || typeof folder.id !== "string" || typeof folder.name !== "string") {
      continue;
    }

    if (usedIds.has(folder.id)) {
      continue;
    }

    const name = folder.name.trim().slice(0, 20);
    if (!name) {
      continue;
    }

    usedIds.add(folder.id);
    next.push({
      id: folder.id,
      name,
      required: false
    });
  }

  return next;
}

function normalizeMessage(message: ChatMessage): ChatMessage {
  const reactions = Array.isArray(message.reactions)
    ? message.reactions
        .filter((reaction) => reaction && typeof reaction.emoji === "string")
        .map((reaction) => ({
          emoji: reaction.emoji,
          count: Math.max(1, Number(reaction.count) || 1),
          reactedByMe: Boolean(reaction.reactedByMe)
        }))
    : [];

  return {
    ...message,
    durationSec: message.durationSec ?? null,
    fileName: message.fileName ?? null,
    fileSize: message.fileSize ?? null,
    mediaUrl:
      typeof message.mediaUrl === "string" && message.mediaUrl.startsWith("blob:")
        ? null
        : (message.mediaUrl ?? null),
    mimeType: message.mimeType ?? null,
    createdAt: typeof message.createdAt === "string" ? message.createdAt : new Date().toISOString(),
    replyTo: message.replyTo ?? null,
    pinned: Boolean(message.pinned),
    reactions
  };
}

function loadPersistedState(storageKey: string, displayName: string): PersistedChatState | null {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as Partial<PersistedChatState>;
    const folders = normalizeFolders(parsed.folders);
    const folderIds = new Set(folders.map((folder) => folder.id));

    const fallbackDialogs = buildInitialDialogs(displayName);
    const parsedDialogs = Array.isArray(parsed.dialogs) ? parsed.dialogs : fallbackDialogs;

    const dialogs: DialogItem[] = parsedDialogs
      .filter((dialog): dialog is DialogItem => {
        return Boolean(
          dialog &&
            typeof dialog.id === "string" &&
            typeof dialog.title === "string" &&
            Array.isArray(dialog.messages)
        );
      })
      .map((dialog) => ({
        ...dialog,
        folderId: folderIds.has(dialog.folderId) ? dialog.folderId : "personal",
        peerUserId: typeof dialog.peerUserId === "string" ? dialog.peerUserId : null,
        messages: dialog.messages.map((message) => normalizeMessage(message))
      }));

    if (!dialogs.some((dialog) => dialog.id === SELF_DIALOG_ID)) {
      dialogs.unshift(fallbackDialogs[0]);
    }

    const selectedDialogId =
      typeof parsed.selectedDialogId === "string" && dialogs.some((dialog) => dialog.id === parsed.selectedDialogId)
        ? parsed.selectedDialogId
        : SELF_DIALOG_ID;

    const activeFolderId =
      typeof parsed.activeFolderId === "string" && folderIds.has(parsed.activeFolderId)
        ? parsed.activeFolderId
        : "personal";

    return {
      dialogs,
      folders,
      selectedDialogId,
      activeFolderId
    };
  } catch {
    return null;
  }
}

export function ChatShell({ token, user, onUserUpdate, onLogout }: Props) {
  const storageKey = `${CHAT_STATE_KEY_PREFIX}_${user.id}`;
  const profileKey = `psugram_profile_meta_${user.id}`;
  const customStickersKey = `${CUSTOM_STICKERS_KEY_PREFIX}_${user.id}`;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const stickerInputRef = useRef<HTMLInputElement | null>(null);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const messageRefs = useRef<Record<string, HTMLElement | null>>({});
  const draftInputRef = useRef<HTMLTextAreaElement | null>(null);
  const chatSearchInputRef = useRef<HTMLInputElement | null>(null);
  const composerFieldRef = useRef<HTMLDivElement | null>(null);
  const circlePreviewRef = useRef<HTMLVideoElement | null>(null);
  const openedVideoNotePlayerRef = useRef<HTMLVideoElement | null>(null);
  const fileDragDepthRef = useRef(0);
  const remoteCallAudioRef = useRef<HTMLAudioElement | null>(null);
  const realtimeSocketRef = useRef<WebSocket | null>(null);
  const shortMessageTimesRef = useRef<number[]>([]);

  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceCancelOnStopRef = useRef(false);
  const videoRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);
  const videoCancelOnStopRef = useRef(false);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const callStreamRef = useRef<MediaStream | null>(null);
  const callPeerRef = useRef<RTCPeerConnection | null>(null);
  const pendingIncomingOfferRef = useRef<RealtimeEvent & { type: "dm.call.signal"; signalType: "offer" } | null>(null);
  const pendingCallIceRef = useRef<RTCIceCandidateInit[]>([]);
  const activeCallRef = useRef<ActiveCallState | null>(null);

  const initialStateRef = useRef<PersistedChatState | null>(null);
  if (initialStateRef.current === null) {
    initialStateRef.current = loadPersistedState(storageKey, user.displayName);
  }

  const initialDialogs = initialStateRef.current?.dialogs ?? buildInitialDialogs(user.displayName);
  const initialFolders = initialStateRef.current?.folders ?? FOLDERS_BASE;
  const initialSelectedDialogId =
    initialStateRef.current?.selectedDialogId ?? (initialDialogs[0]?.id ?? SELF_DIALOG_ID);
  const initialActiveFolderId = initialStateRef.current?.activeFolderId ?? "personal";

  const [dialogs, setDialogs] = useState<DialogItem[]>(initialDialogs);
  const dialogsRef = useRef<DialogItem[]>(initialDialogs);
  const deletedDialogIdsRef = useRef<Set<string>>(new Set());
  const deletedMessageIdsRef = useRef<Set<string>>(new Set());
  const [folders, setFolders] = useState<FolderItem[]>(initialFolders);
  const [selectedDialogId, setSelectedDialogId] = useState<string>(initialSelectedDialogId);
  const [activeFolderId, setActiveFolderId] = useState<string>(initialActiveFolderId);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [draggingFile, setDraggingFile] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState("");
  const [chatSearchIndex, setChatSearchIndex] = useState(0);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [recordingVideoNote, setRecordingVideoNote] = useState(false);
  const [voiceStartedAt, setVoiceStartedAt] = useState<number | null>(null);
  const [videoStartedAt, setVideoStartedAt] = useState<number | null>(null);
  const [recordingTick, setRecordingTick] = useState(0);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [stickerSearch, setStickerSearch] = useState("");
  const [activeStickerPackId, setActiveStickerPackId] = useState(STICKER_PACKS[0]?.id ?? "psu");
  const [customStickers, setCustomStickers] = useState<StickerItem[]>(() => loadCustomStickers(customStickersKey));
  const [recentStickerKeys, setRecentStickerKeys] = useState<string[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(RECENT_STICKERS_KEY) ?? "[]");
      return Array.isArray(parsed) ? parsed.filter((key): key is string => typeof key === "string").slice(0, 12) : [];
    } catch {
      return [];
    }
  });
  const [openedVideoNote, setOpenedVideoNote] = useState<OpenedVideoNote | null>(null);
  const [openedImage, setOpenedImage] = useState<OpenedImage | null>(null);
  const [chatProfileOpen, setChatProfileOpen] = useState(false);
  const [chatProfileMoreOpen, setChatProfileMoreOpen] = useState(false);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [voiceProgress, setVoiceProgress] = useState<Record<string, number>>({});
  const [voiceDurations, setVoiceDurations] = useState<Record<string, number>>({});
  const [playingVideoNoteId, setPlayingVideoNoteId] = useState<string | null>(null);
  const [videoNoteProgress, setVideoNoteProgress] = useState<Record<string, number>>({});
  const [videoNoteDurations, setVideoNoteDurations] = useState<Record<string, number>>({});
  const [forwardDraft, setForwardDraft] = useState<ForwardDraft | null>(null);
  const [replyDraft, setReplyDraft] = useState<MessageReplyDraft | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [messageContextMenu, setMessageContextMenu] = useState<MessageContextMenuState | null>(null);
  const [pinnedViewOpen, setPinnedViewOpen] = useState(false);
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [profileHandle, setProfileHandle] = useState(() => getUserHandle(user));
  const [profileAvatarVersion, setProfileAvatarVersion] = useState(0);
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(() =>
    user.avatarUrl ? resolveAvatarDisplayUrl(user.avatarUrl, 0) : null
  );
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileModalSection, setProfileModalSection] = useState<ProfileModalSection>("profile");
  const [profileModalDialogId, setProfileModalDialogId] = useState<string>(SELF_DIALOG_ID);
  const [profileDraftName, setProfileDraftName] = useState(user.displayName);
  const [profileDraftHandle, setProfileDraftHandle] = useState(getUserHandle(user));
  const [profileStudentTicket, setProfileStudentTicket] = useState(() => normalizeStudentTicket(user.studentTicket ?? ""));
  const [profileDraftStudentTicket, setProfileDraftStudentTicket] = useState("");
  const [profileVerified, setProfileVerified] = useState(() => Boolean(user.verified));
  const [isSystemAdmin, setIsSystemAdmin] = useState(false);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);
  const [adminPanelTab, setAdminPanelTab] = useState<AdminPanelTab>("overview");
  const [adminOverview, setAdminOverview] = useState<AdminOverview | null>(null);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [adminChats, setAdminChats] = useState<AdminChat[]>([]);
  const [adminReports, setAdminReports] = useState<AdminMessageReport[]>([]);
  const [adminSearch, setAdminSearch] = useState("");
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminActionLoading, setAdminActionLoading] = useState<string | null>(null);
  const [reportBanConfirmationId, setReportBanConfirmationId] = useState<string | null>(null);
  const [uiHint, setUiHint] = useState<string>("");
  const [spamCooldownUntil, setSpamCooldownUntil] = useState(0);
  const [banNotice, setBanNotice] = useState<string | null>(null);
  const [userSearchResults, setUserSearchResults] = useState<SearchUser[]>([]);
  const [userSearchLoading, setUserSearchLoading] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const stored = localStorage.getItem(THEME_KEY);
    return stored === "light" ? "light" : "dark";
  });
  const [mobileView, setMobileView] = useState<MobileView>("chats");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [createChatOpen, setCreateChatOpen] = useState(false);
  const [createChatMode, setCreateChatMode] = useState<CreateChatMode>("GROUP");
  const [createChatTitle, setCreateChatTitle] = useState("");
  const [createChatFolderId, setCreateChatFolderId] = useState(initialActiveFolderId);
  const [createChatSubmitting, setCreateChatSubmitting] = useState(false);
  const [createChatUserQuery, setCreateChatUserQuery] = useState("");
  const [createChatUserResults, setCreateChatUserResults] = useState<SearchUser[]>([]);
  const [createChatUserLoading, setCreateChatUserLoading] = useState(false);
  const [createChatUserOpeningId, setCreateChatUserOpeningId] = useState<string | null>(null);
  const [folderPanelOpen, setFolderPanelOpen] = useState(false);
  const [folderDraftName, setFolderDraftName] = useState("");
  const [groupMemberPanel, setGroupMemberPanel] = useState<"members" | "add" | null>(null);
  const [groupMembers, setGroupMembers] = useState<BackendChatMember[]>([]);
  const [groupMemberCandidates, setGroupMemberCandidates] = useState<SearchUser[]>([]);
  const [groupMemberSearch, setGroupMemberSearch] = useState("");
  const [groupMembersLoading, setGroupMembersLoading] = useState(false);
  const [groupMemberActionLoading, setGroupMemberActionLoading] = useState<string | null>(null);
  const [typingByDialog, setTypingByDialog] = useState<Record<string, Record<string, number>>>({});
  const [typingTick, setTypingTick] = useState(Date.now());
  const typingByDialogRef = useRef<Record<string, Record<string, number>>>({});
  const typingStopTimerRef = useRef<number | null>(null);
  const typingActiveDialogRef = useRef<string | null>(null);

  const selectedDialog = useMemo(
    () => dialogs.find((item) => item.id === selectedDialogId) ?? dialogs.find((item) => item.id === SELF_DIALOG_ID) ?? null,
    [dialogs, selectedDialogId]
  );
  const selectedBackendGroup =
    selectedDialog?.type === "group" && isBackendDialogId(selectedDialog.id) ? selectedDialog : null;
  const canManageSelectedGroup =
    Boolean(selectedBackendGroup) &&
    (selectedBackendGroup?.currentUserRole === "owner" || selectedBackendGroup?.ownerUserId === user.id);

  useEffect(() => {
    dialogsRef.current = dialogs;
  }, [dialogs]);

  useEffect(() => {
    typingByDialogRef.current = typingByDialog;
  }, [typingByDialog]);

  useEffect(() => {
    const timer = window.setInterval(() => setTypingTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const selectedDialogHandle = useMemo(() => {
    if (!selectedDialog || selectedDialog.id === SELF_DIALOG_ID) {
      return profileHandle;
    }

    const normalized = normalizeHandle(selectedDialog.title);
    return normalized.length >= 3 ? normalized : "psu_user";
  }, [profileHandle, selectedDialog]);
  const profileModalDialog = useMemo(
    () => dialogs.find((item) => item.id === profileModalDialogId) ?? null,
    [dialogs, profileModalDialogId]
  );
  const profileModalIsSelf = profileModalDialog?.id === SELF_DIALOG_ID;

  const selectedMessages = selectedDialog?.messages ?? [];
  const forwardTargets = useMemo(() => {
    if (!forwardDraft) {
      return [];
    }

    return dialogs.filter((dialog) => dialog.id !== forwardDraft.sourceDialogId);
  }, [dialogs, forwardDraft]);
  const contextMenuMessage = useMemo(
    () => selectedMessages.find((message) => message.id === messageContextMenu?.messageId) ?? null,
    [messageContextMenu?.messageId, selectedMessages]
  );
  const selectedMessage = useMemo(
    () => selectedMessages.find((message) => message.id === selectedMessageId) ?? null,
    [selectedMessageId, selectedMessages]
  );
  const pinnedMessages = useMemo(() => selectedMessages.filter((message) => message.pinned), [selectedMessages]);
  const activePinnedMessage = pinnedMessages[pinnedMessages.length - 1] ?? null;
  const allStickers = useMemo(() => [...STICKER_SET, ...customStickers], [customStickers]);
  const recentStickers = useMemo(
    () =>
      recentStickerKeys
        .map((key) => allStickers.find((sticker) => sticker.key === key) ?? null)
        .filter((sticker): sticker is StickerItem => sticker !== null),
    [allStickers, recentStickerKeys]
  );
  const activeStickerPack = STICKER_PACKS.find((pack) => pack.id === activeStickerPackId) ?? STICKER_PACKS[0];
  const activeStickerItems =
    activeStickerPackId === "custom"
      ? customStickers
      : activeStickerPack.stickers.map((sticker) => ({
          ...sticker,
          packId: activeStickerPack.id
        }));
  const displayedStickerItems = useMemo(() => {
    const q = stickerSearch.trim().toLowerCase();
    const source = activeStickerPackId === "recent" ? recentStickers : activeStickerItems;
    if (!q) {
      return source;
    }

    return source.filter((sticker) =>
      [sticker.title, sticker.key, sticker.fileName ?? ""].join(" ").toLowerCase().includes(q)
    );
  }, [activeStickerItems, activeStickerPackId, recentStickers, stickerSearch]);
  const chatMediaItems = useMemo<ChatMediaItem[]>(() => {
    return selectedMessages
      .map<ChatMediaItem | null>((message) => {
        if (message.kind === "file" && message.mediaUrl && message.mimeType?.startsWith("image/")) {
          return {
            id: message.id,
            type: "image" as const,
            url: message.mediaUrl,
            title: message.fileName ?? "Фото",
            durationSec: null
          };
        }

        if (message.kind === "video_note" && message.mediaUrl) {
          return {
            id: message.id,
            type: "video_note" as const,
            url: message.mediaUrl,
            title: "Кружок",
            durationSec: message.durationSec
          };
        }

        return null;
      })
      .filter((item): item is ChatMediaItem => item !== null);
  }, [selectedMessages]);
  const chatImageItems = useMemo(
    () => chatMediaItems.filter((item) => item.type === "image"),
    [chatMediaItems]
  );
  const normalizedChatSearchQuery = chatSearchQuery.trim().toLowerCase();
  const chatSearchMatches = useMemo(() => {
    if (!normalizedChatSearchQuery) {
      return [];
    }

    return selectedMessages
      .map((message) => {
        const haystack = [
          message.author,
          message.text,
          message.fileName ?? "",
          message.replyTo?.author ?? "",
          message.replyTo?.text ?? ""
        ]
          .join("\n")
          .toLowerCase();

        return haystack.includes(normalizedChatSearchQuery) ? message.id : null;
      })
      .filter((value): value is string => Boolean(value));
  }, [normalizedChatSearchQuery, selectedMessages]);
  const activeSearchMessageId = chatSearchMatches[chatSearchIndex] ?? null;

  const filteredDialogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dialogs.filter((item) => {
      if (!q && item.folderId !== activeFolderId) {
        return false;
      }

      if (!q) {
        return true;
      }

      return [
        item.title,
        item.subtitle,
        item.type === "group" ? "группа group" : "чат личный direct",
        folders.find((folder) => folder.id === item.folderId)?.name ?? ""
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [activeFolderId, dialogs, folders, search]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    const updateViewportHeight = () => {
      document.documentElement.style.setProperty("--psugram-viewport-height", `${window.innerHeight}px`);
    };

    updateViewportHeight();
    window.addEventListener("resize", updateViewportHeight);
    window.visualViewport?.addEventListener("resize", updateViewportHeight);
    return () => {
      window.removeEventListener("resize", updateViewportHeight);
      window.visualViewport?.removeEventListener("resize", updateViewportHeight);
    };
  }, []);

  useEffect(() => {
    if (!token) {
      onLogout();
    }
  }, [onLogout, token]);

  useEffect(() => {
    let cancelled = false;

    async function loadAdminFlag() {
      try {
        const result = await getAdminMe(token);
        if (!cancelled) {
          setIsSystemAdmin(result.admin);
        }
      } catch {
        if (!cancelled) {
          setIsSystemAdmin(false);
        }
      }
    }

    loadAdminFlag();
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(profileKey);
      if (!raw) {
        setProfileHandle(getUserHandle(user));
        setProfileAvatarUrl(user.avatarUrl ? resolveAvatarDisplayUrl(user.avatarUrl, profileAvatarVersion) : null);
        const userTicket = normalizeStudentTicket(user.studentTicket ?? "");
        setProfileStudentTicket(userTicket);
        setProfileVerified(Boolean(user.verified));
        return;
      }

      const parsed = JSON.parse(raw) as {
        handle?: string;
        avatarUrl?: string | null;
        studentTicket?: string;
        verified?: boolean;
      };

      const nextStudentTicket = normalizeStudentTicket(user.studentTicket ?? parsed.studentTicket ?? "");
      setProfileHandle(getUserHandle(user));
      setProfileAvatarUrl(
        user.avatarUrl
          ? resolveAvatarDisplayUrl(user.avatarUrl, profileAvatarVersion)
          : typeof parsed.avatarUrl === "string"
            ? parsed.avatarUrl
            : null
      );
      setProfileStudentTicket(nextStudentTicket);
      setProfileVerified(Boolean(user.verified));
    } catch {
      setProfileHandle(getUserHandle(user));
      setProfileAvatarUrl(user.avatarUrl ? resolveAvatarDisplayUrl(user.avatarUrl, profileAvatarVersion) : null);
      const userTicket = normalizeStudentTicket(user.studentTicket ?? "");
      setProfileStudentTicket(userTicket);
      setProfileVerified(Boolean(user.verified));
    }
  }, [profileAvatarVersion, profileKey, user]);

  useEffect(() => {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          dialogs,
          folders,
          selectedDialogId,
          activeFolderId
        })
      );
    } catch {
      // Ignore quota issues for large local media payloads.
    }
  }, [activeFolderId, dialogs, folders, selectedDialogId, storageKey]);

  useEffect(() => {
    let active = true;

    async function loadChatsFromBackend() {
      try {
        const chats = (await listBackendChats(token)).filter(
          (chat) => !deletedDialogIdsRef.current.has(chat.id)
        );
        const dialogsFromBackend = await Promise.all(
          chats.map(async (chat) => {
            const messages = await listBackendMessages(token, chat.id);
            return backendChatToDialog(chat, mapVisibleBackendMessages(messages));
          })
        );

        if (!active) {
          return;
        }

        setDialogs((prev) => mergeBackendDialogsWithLocalState(prev, dialogsFromBackend, user.displayName));

        setSelectedDialogId((prev) => {
          if (prev === SELF_DIALOG_ID || dialogsFromBackend.some((dialog) => dialog.id === prev)) {
            return prev;
          }

          return dialogsFromBackend[0]?.id ?? SELF_DIALOG_ID;
        });
      } catch {
        if (active) {
          setUiHint("Не удалось загрузить чаты из базы");
        }
      }
    }

    void loadChatsFromBackend();

    return () => {
      active = false;
    };
  }, [token, user.displayName]);

  useEffect(() => {
    let closed = false;
    let retryId: number | null = null;
    let socket: WebSocket | null = null;

    async function refreshChatsFromBackend() {
      try {
        const chats = (await listBackendChats(token)).filter(
          (chat) => !deletedDialogIdsRef.current.has(chat.id)
        );
        const dialogsFromBackend = await Promise.all(
          chats.map(async (chat) => {
            const messages = await listBackendMessages(token, chat.id);
            return backendChatToDialog(chat, mapVisibleBackendMessages(messages));
          })
        );

        if (closed) {
          return;
        }

        setDialogs((prev) => mergeBackendDialogsWithLocalState(prev, dialogsFromBackend, user.displayName));

        setSelectedDialogId((prev) => {
          if (prev === SELF_DIALOG_ID || dialogsFromBackend.some((dialog) => dialog.id === prev)) {
            return prev;
          }

          return dialogsFromBackend[0]?.id ?? SELF_DIALOG_ID;
        });
      } catch {
        // Polling below is still active, so a transient socket-triggered refresh can fail quietly.
      }
    }

    function connect() {
      if (closed) {
        return;
      }

      socket = createRealtimeSocket(token);
      realtimeSocketRef.current = socket;
      socket.onmessage = (message) => {
        const event = typeof message.data === "string" ? parseRealtimeEvent(message.data) : null;
        if (!event) {
          return;
        }

        if (event.type === "dm.updated") {
          if (event.reason.startsWith("message.")) {
            deletedDialogIdsRef.current.delete(event.dmId);
          }
          if (event.actorUserId) {
            setTypingByDialog((prev) => {
              const dialogTyping = prev[event.dmId];
              if (!dialogTyping?.[event.actorUserId]) {
                return prev;
              }

              const nextDialogTyping = { ...dialogTyping };
              delete nextDialogTyping[event.actorUserId];
              return {
                ...prev,
                [event.dmId]: nextDialogTyping
              };
            });
          }
          if (event.reason.startsWith("message.")) {
            void refreshBackendDialogMessages(event.dmId);
          }
          void refreshChatsFromBackend();
          return;
        }

        if (event.type === "users.updated") {
          void refreshChatsFromBackend();
          return;
        }

        if (event.type === "account.banned") {
          setBanNotice(event.reason || "Вы нарушили правила, и ваш аккаунт заблокирован");
          return;
        }

        if (event.type === "typing") {
          if (event.userId === user.id) {
            return;
          }

          setTypingByDialog((prev) => {
            const nextDialogTyping = { ...(prev[event.dmId] ?? {}) };
            if (event.isTyping) {
              nextDialogTyping[event.userId] = Date.now() + 4500;
            } else {
              delete nextDialogTyping[event.userId];
            }

            return {
              ...prev,
              [event.dmId]: nextDialogTyping
            };
          });
          return;
        }

        if (event.type === "dm.call.signal") {
          void handleCallSignal(event);
        }
      };
      socket.onclose = () => {
        if (realtimeSocketRef.current === socket) {
          realtimeSocketRef.current = null;
        }
        if (!closed) {
          retryId = window.setTimeout(connect, 2000);
        }
      };
      socket.onerror = () => {
        socket?.close();
      };
    }

    connect();

    return () => {
      closed = true;
      if (retryId !== null) {
        window.clearTimeout(retryId);
      }
      if (realtimeSocketRef.current === socket) {
        realtimeSocketRef.current = null;
      }
      socket?.close();
    };
  }, [token, user.displayName]);

  useEffect(() => {
    if (!selectedDialogId || !isBackendDialogId(selectedDialogId)) {
      return;
    }

    let active = true;

    async function loadMessagesFromBackend() {
      try {
        const messages = await listBackendMessages(token, selectedDialogId);
        if (!active) {
          return;
        }

        setDialogs((prev) =>
          prev.map((dialog) =>
            dialog.id === selectedDialogId
              ? updateDialogMetaFromMessages(dialog, mapVisibleBackendMessages(messages))
              : dialog
          )
        );
      } catch {
        if (active) {
          setUiHint("Не удалось обновить сообщения из базы");
        }
      }
    }

    void loadMessagesFromBackend();

    return () => {
      active = false;
    };
  }, [selectedDialogId, token]);

  useEffect(() => {
    const activeTypingDialogId = typingActiveDialogRef.current;
    if (!activeTypingDialogId || activeTypingDialogId === selectedDialogId) {
      return;
    }

    sendTypingIndicator(activeTypingDialogId, false);
    typingActiveDialogRef.current = null;
    if (typingStopTimerRef.current !== null) {
      window.clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
  }, [selectedDialogId]);

  useEffect(() => {
    if (!selectedDialogId || !isBackendDialogId(selectedDialogId)) {
      return;
    }

    let active = true;

    async function refreshActiveMessages() {
      try {
        const messages = await listBackendMessages(token, selectedDialogId);
        if (!active) {
          return;
        }

        setDialogs((prev) =>
          prev.map((dialog) =>
            dialog.id === selectedDialogId
              ? updateDialogMetaFromMessages(dialog, mapVisibleBackendMessages(messages))
              : dialog
          )
        );
      } catch {
        // Polling is a best-effort fallback until realtime is implemented.
      }
    }

    const intervalId = window.setInterval(() => {
      void refreshActiveMessages();
    }, 3000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [selectedDialogId, token]);

  useEffect(() => {
    const query = normalizeUserSearchQuery(search);
    if (query.length < 2) {
      setUserSearchResults([]);
      setUserSearchLoading(false);
      return;
    }

    let active = true;
    setUserSearchLoading(true);

    async function findUsers() {
      try {
        const result = await searchUsers(token, query);
        if (active) {
          setUserSearchResults(result.users);
        }
      } catch {
        if (active) {
          setUserSearchResults([]);
        }
      } finally {
        if (active) {
          setUserSearchLoading(false);
        }
      }
    }

    const timeout = window.setTimeout(() => {
      void findUsers();
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [search, token]);

  useEffect(() => {
    if (!createChatOpen || createChatMode !== "DIRECT") {
      setCreateChatUserResults([]);
      setCreateChatUserLoading(false);
      return;
    }

    const query = normalizeUserSearchQuery(createChatUserQuery);
    if (query.length < 2) {
      setCreateChatUserResults([]);
      setCreateChatUserLoading(false);
      return;
    }

    let active = true;
    setCreateChatUserLoading(true);

    async function findUsersForNewChat() {
      try {
        const result = await searchUsers(token, query);
        if (active) {
          setCreateChatUserResults(result.users);
        }
      } catch {
        if (active) {
          setCreateChatUserResults([]);
        }
      } finally {
        if (active) {
          setCreateChatUserLoading(false);
        }
      }
    }

    const timeout = window.setTimeout(() => {
      void findUsersForNewChat();
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [createChatMode, createChatOpen, createChatUserQuery, token]);

  useEffect(() => {
    localStorage.setItem(
      profileKey,
      JSON.stringify({
        handle: profileHandle,
        avatarUrl: profileAvatarUrl,
        studentTicket: profileStudentTicket,
        verified: profileVerified
      })
    );
  }, [profileAvatarUrl, profileHandle, profileKey, profileStudentTicket, profileVerified]);

  useEffect(() => {
    localStorage.setItem(RECENT_STICKERS_KEY, JSON.stringify(recentStickerKeys));
  }, [recentStickerKeys]);

  useEffect(() => {
    localStorage.setItem(
      customStickersKey,
      JSON.stringify(
        customStickers.map(({ key, symbol, title, fileName, mimeType }) => ({
          key,
          symbol,
          title,
          fileName,
          mimeType
        }))
      )
    );
  }, [customStickers, customStickersKey]);

  useEffect(() => {
    if (!uiHint) {
      return;
    }

    const timer = window.setTimeout(() => setUiHint(""), 2000);
    return () => window.clearTimeout(timer);
  }, [uiHint]);

  useEffect(() => {
    if (spamCooldownUntil <= Date.now()) {
      return;
    }

    const timer = window.setTimeout(() => setSpamCooldownUntil(0), spamCooldownUntil - Date.now());
    return () => window.clearTimeout(timer);
  }, [spamCooldownUntil]);

  useEffect(() => {
    if (!adminPanelOpen || !isSystemAdmin) {
      return;
    }

    const timer = window.setTimeout(() => {
      void loadAdminPanelData(adminSearch);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [adminSearch, adminPanelOpen, isSystemAdmin]);

  useEffect(() => {
    if (profileModalOpen) {
      return;
    }

    setProfileDraftName(user.displayName);
    setProfileDraftHandle(profileHandle);
    setProfileDraftStudentTicket(profileStudentTicket);
  }, [profileHandle, profileModalOpen, profileStudentTicket, user.displayName]);

  useEffect(() => {
    if (!profileModalOpen) {
      return;
    }

    function handleWindowKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setProfileModalOpen(false);
      }
    }

    window.addEventListener("keydown", handleWindowKeyDown);
    return () => window.removeEventListener("keydown", handleWindowKeyDown);
  }, [profileModalOpen]);

  useEffect(() => {
    if (!messageContextMenu) {
      return;
    }

    function handlePointerDown(event: globalThis.MouseEvent) {
      const target = event.target;
      if (target instanceof Element && target.closest(".message-context-menu")) {
        return;
      }

      setMessageContextMenu(null);
    }

    function handleEsc(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setMessageContextMenu(null);
      }
    }

    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleEsc);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [messageContextMenu]);

  useEffect(() => {
    if (!recordingVoice && !recordingVideoNote) {
      return;
    }

    const timer = window.setInterval(() => {
      setRecordingTick((prev) => prev + 1);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [recordingVideoNote, recordingVoice]);

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  useEffect(() => {
    if (!activeCall) {
      return;
    }

    const timer = window.setInterval(() => {
      setRecordingTick((prev) => prev + 1);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeCall]);

  useEffect(() => {
    const textarea = draftInputRef.current;
    if (!textarea) {
      return;
    }

    textarea.style.height = "42px";
    const nextHeight = Math.min(132, textarea.scrollHeight);
    textarea.style.height = `${Math.max(42, nextHeight)}px`;
    textarea.style.overflowY = textarea.scrollHeight > 132 ? "auto" : "hidden";
  }, [draft]);

  useEffect(() => {
    if (!selectedDialog) {
      setSelectedDialogId(SELF_DIALOG_ID);
      return;
    }

    if (selectedDialog.id !== selectedDialogId) {
      setSelectedDialogId(selectedDialog.id);
    }
  }, [selectedDialog, selectedDialogId]);

  useEffect(() => {
    setMessageContextMenu(null);
    setSelectedMessageId(null);
    setReplyDraft(null);
    setEditingMessageId(null);
    setChatSearchOpen(false);
    setChatSearchQuery("");
    setChatSearchIndex(0);
    setPinnedViewOpen(false);
    setChatProfileOpen(false);
    setChatProfileMoreOpen(false);
    setGroupMemberPanel(null);
    setGroupMemberSearch("");
    setGroupMembers([]);
    setGroupMemberCandidates([]);
  }, [selectedDialogId]);

  useEffect(() => {
    if (!folders.some((folder) => folder.id === activeFolderId)) {
      setActiveFolderId("personal");
    }
  }, [activeFolderId, folders]);

  useEffect(() => {
    setDialogs((prev) => {
      let foundSelf = false;
      const next = prev.map((dialog) => {
        if (dialog.id !== SELF_DIALOG_ID) {
          return dialog;
        }

        foundSelf = true;
        return {
          ...dialog,
          title: `${user.displayName} (вы)`,
          initials: initials(user.displayName)
        };
      });

      if (foundSelf) {
        return next;
      }

      return [buildInitialDialogs(user.displayName)[0], ...next];
    });
  }, [user.displayName]);

  useEffect(() => {
    const list = messageListRef.current;
    if (!list) {
      return;
    }

    if (!showScrollDown) {
      scrollMessagesToBottom("smooth");
      return;
    }

    updateScrollDownVisibility();
  }, [selectedDialog?.id, selectedMessages.length, showScrollDown]);

  useEffect(() => {
    if (!chatSearchOpen) {
      return;
    }

    chatSearchInputRef.current?.focus();
  }, [chatSearchOpen]);

  useEffect(() => {
    if (pinnedMessages.length === 0) {
      setPinnedViewOpen(false);
    }
  }, [pinnedMessages.length]);

  useEffect(() => {
    setChatSearchIndex(0);
  }, [chatSearchQuery, selectedDialogId]);

  useEffect(() => {
    if (chatSearchMatches.length === 0) {
      setChatSearchIndex(0);
      return;
    }

    setChatSearchIndex((prev) => Math.min(prev, chatSearchMatches.length - 1));
  }, [chatSearchMatches.length]);

  useEffect(() => {
    if (groupMemberPanel !== "add" || !selectedBackendGroup || !canManageSelectedGroup) {
      setGroupMemberCandidates([]);
      return;
    }

    const query = normalizeUserSearchQuery(groupMemberSearch);
    if (query.length < 2) {
      setGroupMemberCandidates([]);
      return;
    }

    let active = true;
    const timeout = window.setTimeout(() => {
      searchGroupMemberCandidates(token, selectedBackendGroup.id, query)
        .then((candidates) => {
          if (active) {
            setGroupMemberCandidates(candidates);
          }
        })
        .catch((error) => {
          if (active) {
            setUiHint(error instanceof Error ? error.message : "Не удалось найти пользователей");
            setGroupMemberCandidates([]);
          }
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [canManageSelectedGroup, groupMemberPanel, groupMemberSearch, selectedBackendGroup, token]);

  useEffect(() => {
    if (!activeSearchMessageId) {
      return;
    }

    const node = messageRefs.current[activeSearchMessageId];
    if (!node) {
      return;
    }

    node.scrollIntoView({
      block: "center",
      behavior: "smooth"
    });
  }, [activeSearchMessageId]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (!showEmojiPicker) {
        return;
      }

      if (composerFieldRef.current && event.target instanceof Node && !composerFieldRef.current.contains(event.target)) {
        setShowEmojiPicker(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showEmojiPicker]);

  useEffect(() => {
    return () => {
      if (typingActiveDialogRef.current) {
        sendTypingIndicator(typingActiveDialogRef.current, false);
      }
      if (typingStopTimerRef.current !== null) {
        window.clearTimeout(typingStopTimerRef.current);
      }
      if (voiceRecorderRef.current?.state === "recording") {
        voiceCancelOnStopRef.current = true;
        voiceRecorderRef.current.stop();
      }
      if (videoRecorderRef.current?.state === "recording") {
        videoCancelOnStopRef.current = true;
        videoRecorderRef.current.stop();
      }

      videoStreamRef.current?.getTracks().forEach((track) => track.stop());
      callStreamRef.current?.getTracks().forEach((track) => track.stop());
      callPeerRef.current?.close();
      if (remoteCallAudioRef.current) {
        remoteCallAudioRef.current.srcObject = null;
      }
    };
  }, []);

  useEffect(() => {
    const video = circlePreviewRef.current;
    const stream = videoStreamRef.current;

    if (!video || !stream || !recordingVideoNote) {
      if (video) {
        video.srcObject = null;
      }
      return;
    }

    video.srcObject = stream;
    void video.play().catch(() => undefined);

    return () => {
      video.srcObject = null;
    };
  }, [recordingVideoNote]);

  function getSpamCooldownSeconds(now = Date.now()) {
    return Math.max(1, Math.ceil((spamCooldownUntil - now) / 1000));
  }

  function canSendTextWithoutSpamCooldown(text: string) {
    const now = Date.now();
    if (spamCooldownUntil > now) {
      setUiHint(`Подождите ${getSpamCooldownSeconds(now)} секунд`);
      return false;
    }

    const compactTextLength = text.replace(/\s/g, "").length;
    if (compactTextLength > SPAM_SHORT_MESSAGE_MAX_CHARS) {
      return true;
    }

    const recentShortMessages = shortMessageTimesRef.current.filter((time) => now - time <= SPAM_WINDOW_MS);
    if (recentShortMessages.length >= SPAM_SHORT_MESSAGE_LIMIT) {
      const cooldownUntil = now + SPAM_COOLDOWN_MS;
      shortMessageTimesRef.current = [];
      setSpamCooldownUntil(cooldownUntil);
      setUiHint("Подождите 10 секунд");
      return false;
    }

    shortMessageTimesRef.current = [...recentShortMessages, now];
    return true;
  }

  async function submitCurrentDraft() {
    const text = draft.trim();
    if (!text || !selectedDialog) {
      return;
    }
    const maskedText = maskProfanity(text);

    if (editingMessageId) {
      if (isBackendDialogId(selectedDialog.id)) {
        try {
          const updated = await editBackendMessage(token, editingMessageId, maskedText);
          const previousMessage = selectedDialog.messages.find((message) => message.id === editingMessageId);
          const nextMessage = backendMessageToChatMessage(updated, token, previousMessage?.replyTo ?? null);
          setDialogs((prev) =>
            prev.map((dialog) => {
              if (dialog.id !== selectedDialog.id) {
                return dialog;
              }

              const nextMessages = dialog.messages.map((message) =>
                message.id === editingMessageId ? nextMessage : message
              );
              return updateDialogMetaFromMessages(dialog, nextMessages);
            })
          );
          setUiHint("Сообщение изменено");
        } catch (error) {
          setUiHint(error instanceof Error ? error.message : "Не удалось изменить сообщение");
          return;
        }

        setEditingMessageId(null);
        setSelectedMessageId(null);
        setDraft("");
        setShowEmojiPicker(false);
        return;
      }

      setDialogs((prev) =>
        prev.map((dialog) => {
          if (dialog.id !== selectedDialog.id) {
            return dialog;
          }

          const nextMessages = dialog.messages.map((message) =>
            message.id === editingMessageId
              ? {
                  ...message,
                  text: maskedText,
                  time: nowTime()
                }
              : message
          );

          return updateDialogMetaFromMessages(dialog, nextMessages);
        })
      );
      setUiHint("Сообщение изменено");
      setEditingMessageId(null);
      setSelectedMessageId(null);
      setDraft("");
      setShowEmojiPicker(false);
      return;
    }

    if (!canSendTextWithoutSpamCooldown(text)) {
      return;
    }

    if (isBackendDialogId(selectedDialog.id)) {
      try {
        const created = await sendBackendMessage(token, selectedDialog.id, maskedText, replyDraft?.id ?? null);
        const message = backendMessageToChatMessage(created, token, replyDraft);
        appendSentBackendMessage(selectedDialog.id, message);
      } catch (error) {
        setUiHint(error instanceof Error ? error.message : "Не удалось отправить сообщение");
        return;
      }
    } else {
      appendMessage(selectedDialog.id, buildTextMessage(maskedText, replyDraft), maskedText);
    }

    setDraft("");
    setShowEmojiPicker(false);
    setReplyDraft(null);
    setSelectedMessageId(null);
    sendTypingIndicator(selectedDialog.id, false);
    typingActiveDialogRef.current = null;
    if (typingStopTimerRef.current !== null) {
      window.clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
  }

  function handleDraftChange(value: string) {
    setDraft(value);
    if (!selectedDialog || !isBackendDialogId(selectedDialog.id)) {
      return;
    }

    if (!value.trim()) {
      sendTypingIndicator(selectedDialog.id, false);
      typingActiveDialogRef.current = null;
      if (typingStopTimerRef.current !== null) {
        window.clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      return;
    }

    if (typingActiveDialogRef.current !== selectedDialog.id) {
      if (typingActiveDialogRef.current) {
        sendTypingIndicator(typingActiveDialogRef.current, false);
      }
      sendTypingIndicator(selectedDialog.id, true);
      typingActiveDialogRef.current = selectedDialog.id;
    }

    scheduleTypingStop(selectedDialog.id);
  }

  function handleDraftKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submitCurrentDraft();
    }
  }

  function handleChatWheel(event: WheelEvent<HTMLDivElement>) {
    const list = messageListRef.current;
    if (!list) {
      return;
    }

    const target = event.target;
    if (target instanceof Node && draftInputRef.current?.contains(target)) {
      return;
    }

    list.scrollTop += event.deltaY;
    event.preventDefault();
    updateScrollDownVisibility();
  }

  function updateScrollDownVisibility() {
    const list = messageListRef.current;
    if (!list) {
      setShowScrollDown(false);
      return;
    }

    const distanceFromBottom = list.scrollHeight - list.scrollTop - list.clientHeight;
    setShowScrollDown(distanceFromBottom > 160);
  }

  function scrollMessagesToBottom(behavior: ScrollBehavior = "smooth") {
    const list = messageListRef.current;
    if (!list) {
      return;
    }

    list.scrollTo({
      top: list.scrollHeight,
      behavior
    });
    setShowScrollDown(false);
  }

  function handleMessageListScroll() {
    updateScrollDownVisibility();
  }

  function appendMessage(dialogId: string, message: ChatMessage, subtitle: string) {
    setDialogs((prev) =>
      prev.map((item) => {
        if (item.id !== dialogId) {
          return item;
        }

        return {
          ...item,
          subtitle,
          lastTime: message.time,
          messages: [...item.messages, message]
        };
      })
    );
  }

  function appendSentBackendMessage(dialogId: string, message: ChatMessage) {
    appendMessage(dialogId, message, getDialogSubtitleFromMessage(message));
    void refreshBackendDialogMessages(dialogId);
  }

  function mapVisibleBackendMessages(messages: BackendMessage[]): ChatMessage[] {
    const visibleMessages = messages.filter((message) => !deletedMessageIdsRef.current.has(message.id));
    const messagesById = new Map(visibleMessages.map((message) => [message.id, message]));

    return visibleMessages.map((message) => {
      const replySource = message.replyToMessageId
        ? messagesById.get(message.replyToMessageId)
        : null;
      const replySourceMessage = replySource
        ? backendMessageToChatMessage(replySource, token)
        : null;
      const replyTo = replySourceMessage
        ? {
          id: replySourceMessage.id,
          author: replySourceMessage.author,
          text: getDialogSubtitleFromMessage(replySourceMessage)
        }
        : null;

      return backendMessageToChatMessage(message, token, replyTo);
    });
  }

  async function refreshBackendDialogMessages(dialogId: string) {
    if (!isBackendDialogId(dialogId)) {
      return;
    }

    try {
      const messages = await listBackendMessages(token, dialogId);
      setDialogs((prev) =>
        prev.map((dialog) =>
          dialog.id === dialogId
            ? updateDialogMetaFromMessages(dialog, mapVisibleBackendMessages(messages))
            : dialog
        )
      );
    } catch {
      // Polling and websocket retries cover transient refresh failures.
    }
  }

  function mergeBackendChatIntoDialogs(chat: BackendChat) {
    setDialogs((prev) =>
      prev.map((dialog) => {
        if (dialog.id !== chat.id) {
          return dialog;
        }

        const backendDialog = backendChatToDialog(chat, dialog.messages);
        return {
          ...backendDialog,
          folderId: dialog.folderId,
          subtitle: dialog.messages.length > 0 ? dialog.subtitle : backendDialog.subtitle,
          lastTime: dialog.lastTime
        };
      })
    );
  }

  function updateDialogMetaFromMessages(dialog: DialogItem, nextMessages: ChatMessage[]): DialogItem {
    const lastMessage = nextMessages[nextMessages.length - 1] ?? null;

    if (!lastMessage) {
      return {
        ...dialog,
        subtitle: dialog.id === SELF_DIALOG_ID ? "Личные заметки" : "Сообщений пока нет",
        lastTime: "—",
        messages: nextMessages
      };
    }

    return {
      ...dialog,
      subtitle: getDialogSubtitleFromMessage(lastMessage),
      lastTime: lastMessage.time,
      messages: nextMessages
    };
  }

  function buildTextMessage(text: string, replyTo: MessageReplyDraft | null = null): ChatMessage {
    return {
      id: `m-${Date.now()}`,
      author: user.displayName,
      mine: true,
      kind: "text",
      text,
      time: nowTime(),
      createdAt: new Date().toISOString(),
      durationSec: null,
      fileName: null,
      fileSize: null,
      mediaUrl: null,
      mimeType: null,
      replyTo
    };
  }

  function buildStickerMessage(sticker: StickerItem, replyTo: MessageReplyDraft | null = null): ChatMessage {
    return {
      id: `m-${Date.now()}`,
      author: user.displayName,
      mine: true,
      kind: "sticker",
      text: sticker.symbol,
      time: nowTime(),
      createdAt: new Date().toISOString(),
      durationSec: null,
      fileName: sticker.title,
      fileSize: null,
      mediaUrl: null,
      mimeType: sticker.mimeType ?? null,
      replyTo
    };
  }

  function cloneMessageForForward(message: ChatMessage): ChatMessage {
    return {
      ...message,
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      author: user.displayName,
      mine: true,
      time: nowTime(),
      createdAt: new Date().toISOString(),
      replyTo: message.replyTo ?? null
    };
  }

  function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitCurrentDraft();
  }

  async function handleDeleteMessage(messageId: string) {
    if (!selectedDialog) {
      return;
    }

    const message = selectedDialog.messages.find((item) => item.id === messageId);
    if (!message) {
      return;
    }

    if (!message.mine) {
      setUiHint("Можно удалить только своё сообщение");
      return;
    }

    if (isBackendDialogId(selectedDialog.id)) {
      try {
        await deleteBackendMessage(token, messageId);
        deletedMessageIdsRef.current.add(messageId);
      } catch (error) {
        setUiHint(error instanceof Error ? error.message : "Не удалось удалить сообщение");
        return;
      }
    }

    setDialogs((prev) =>
      prev.map((dialog) => {
        if (dialog.id !== selectedDialog.id) {
          return dialog;
        }

        const nextMessages = dialog.messages.filter((item) => item.id !== messageId);
        return updateDialogMetaFromMessages(dialog, nextMessages);
      })
    );
    if (editingMessageId === messageId) {
      setEditingMessageId(null);
      setDraft("");
    }
    if (replyDraft?.id === messageId) {
      setReplyDraft(null);
    }
    setMessageContextMenu(null);
    setSelectedMessageId(null);
    setUiHint("Сообщение удалено");
  }

  function handleOpenForward(message: ChatMessage) {
    if (!selectedDialog) {
      return;
    }

    setMessageContextMenu(null);
    setSelectedMessageId(null);
    setForwardDraft({
      sourceDialogId: selectedDialog.id,
      message
    });
  }

  function handleStartReply(message: ChatMessage) {
    setReplyDraft({
      id: message.id,
      author: message.author,
      text: getDialogSubtitleFromMessage(message)
    });
    setEditingMessageId(null);
    setSelectedMessageId(null);
    setMessageContextMenu(null);
    draftInputRef.current?.focus();
  }

  function handleStartEdit(message: ChatMessage) {
    if (!message.mine || message.kind !== "text") {
      setUiHint("Редактировать можно только своё текстовое сообщение");
      setMessageContextMenu(null);
      return;
    }

    setEditingMessageId(message.id);
    setReplyDraft(null);
    setSelectedMessageId(null);
    setDraft(message.text);
    setMessageContextMenu(null);
    draftInputRef.current?.focus();
  }

  function revealMessage(messageId: string) {
    setPinnedViewOpen(false);
    setSelectedMessageId(messageId);

    window.setTimeout(() => {
      const node = messageRefs.current[messageId];
      if (!node) {
        return;
      }

      node.scrollIntoView({
        block: "center",
        behavior: "smooth"
      });
    }, 0);
  }

  async function handleTogglePin(message: ChatMessage) {
    if (!selectedDialog) {
      return;
    }

    if (isBackendDialogId(selectedDialog.id)) {
      try {
        const updated = await toggleBackendMessagePin(token, message.id);
        const nextMessage = backendMessageToChatMessage(updated, token, message.replyTo ?? null);
        setDialogs((prev) =>
          prev.map((dialog) => {
            if (dialog.id !== selectedDialog.id) {
              return dialog;
            }

            return {
              ...dialog,
              messages: dialog.messages.map((item) => (item.id === message.id ? nextMessage : item))
            };
          })
        );
        setSelectedMessageId(null);
        setMessageContextMenu(null);
        setUiHint(nextMessage.pinned ? "Сообщение закреплено" : "Сообщение откреплено");
      } catch (error) {
        setUiHint(error instanceof Error ? error.message : "Не удалось изменить закреп");
      }
      return;
    }

    const nextPinned = !message.pinned;
    setDialogs((prev) =>
      prev.map((dialog) => {
        if (dialog.id !== selectedDialog.id) {
          return dialog;
        }

        return {
          ...dialog,
          messages: dialog.messages.map((item) =>
            item.id === message.id
              ? {
                  ...item,
                  pinned: nextPinned
                }
              : item
          )
        };
      })
    );
    setSelectedMessageId(null);
    setMessageContextMenu(null);
    setUiHint(nextPinned ? "Сообщение закреплено" : "Сообщение откреплено");
  }

  async function handleToggleReaction(messageId: string, emoji: string) {
    if (!selectedDialog) {
      return;
    }

    if (isBackendDialogId(selectedDialog.id)) {
      try {
        const updated = await toggleBackendMessageReaction(token, messageId, emoji);
        const previousMessage = selectedDialog.messages.find((message) => message.id === messageId);
        const nextMessage = backendMessageToChatMessage(updated, token, previousMessage?.replyTo ?? null);
        setDialogs((prev) =>
          prev.map((dialog) => {
            if (dialog.id !== selectedDialog.id) {
              return dialog;
            }

            return {
              ...dialog,
              messages: dialog.messages.map((message) => (message.id === messageId ? nextMessage : message))
            };
          })
        );
      } catch (error) {
        setUiHint(error instanceof Error ? error.message : "Не удалось поставить реакцию");
      }

      setSelectedMessageId(null);
      setMessageContextMenu(null);
      return;
    }

    setDialogs((prev) =>
      prev.map((dialog) => {
        if (dialog.id !== selectedDialog.id) {
          return dialog;
        }

        return {
          ...dialog,
          messages: dialog.messages.map((message) => {
            if (message.id !== messageId) {
              return message;
            }

            const reactions = [...(message.reactions ?? [])];
            const existingIndex = reactions.findIndex((reaction) => reaction.emoji === emoji);

            if (existingIndex === -1) {
              reactions.push({ emoji, count: 1, reactedByMe: true });
              return { ...message, reactions };
            }

            const existing = reactions[existingIndex];
            if (existing.reactedByMe) {
              const nextCount = existing.count - 1;
              if (nextCount <= 0) {
                reactions.splice(existingIndex, 1);
              } else {
                reactions[existingIndex] = { ...existing, count: nextCount, reactedByMe: false };
              }
              return { ...message, reactions };
            }

            reactions[existingIndex] = {
              ...existing,
              count: existing.count + 1,
              reactedByMe: true
            };
            return { ...message, reactions };
          })
        };
      })
    );

    setSelectedMessageId(null);
    setMessageContextMenu(null);
  }

  async function handleCopyMessageText(message: ChatMessage) {
    if (!message.text.trim()) {
      setUiHint("В этом сообщении нет текста для копирования");
      setMessageContextMenu(null);
      return;
    }

    try {
      await navigator.clipboard.writeText(message.text);
      setUiHint("Текст сообщения скопирован");
    } catch {
      setUiHint("Не удалось скопировать текст");
    }
    setMessageContextMenu(null);
    setSelectedMessageId(null);
  }

  async function handleForwardToDialog(targetDialogId: string) {
    if (!forwardDraft) {
      return;
    }

    const targetDialog = dialogs.find((dialog) => dialog.id === targetDialogId);
    if (!targetDialog) {
      return;
    }

    try {
      if (isBackendDialogId(forwardDraft.sourceDialogId) && isBackendDialogId(targetDialogId)) {
        const created = await forwardBackendMessage(token, forwardDraft.message.id, targetDialogId);
        appendSentBackendMessage(targetDialogId, backendMessageToChatMessage(created, token));
      } else if (isBackendDialogId(targetDialogId)) {
        if (forwardDraft.message.kind !== "text" && forwardDraft.message.kind !== "sticker") {
          setUiHint("Это локальное вложение нельзя переслать в серверный чат");
          return;
        }
        const created = await sendBackendMessage(
          token,
          targetDialogId,
          forwardDraft.message.text,
          null,
          forwardDraft.message.kind
        );
        appendSentBackendMessage(targetDialogId, backendMessageToChatMessage(created, token));
      } else {
        const forwardedMessage = cloneMessageForForward(forwardDraft.message);
        appendMessage(targetDialogId, forwardedMessage, getDialogSubtitleFromMessage(forwardedMessage));
      }
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось переслать сообщение");
      return;
    }

    setSelectedDialogId(targetDialogId);
    setForwardDraft(null);
    setSelectedMessageId(null);
    setUiHint(`Сообщение переслано в "${targetDialog.title}"`);
  }

  async function handleDeleteSelectedChat() {
    if (!selectedDialog) {
      return;
    }

    if (selectedDialog.id === SELF_DIALOG_ID) {
      setUiHint("Чат с собой нельзя удалить");
      return;
    }

    const isGroup = selectedDialog.type === "group";
    const isBackendGroup = isGroup && isBackendDialogId(selectedDialog.id);
    const canDeleteGroup =
      !isGroup ||
      selectedDialog.currentUserRole === "owner" ||
      selectedDialog.ownerUserId === user.id ||
      !isBackendGroup;
    if (!canDeleteGroup) {
      setUiHint("Удалить группу может только создатель");
      return;
    }

    const confirmed = window.confirm(`${isGroup ? "Удалить группу" : "Удалить чат"} "${selectedDialog.title}"?`);
    if (!confirmed) {
      return;
    }

    try {
      if (isBackendDialogId(selectedDialog.id)) {
        if (isBackendGroup) {
          await deleteBackendGroup(token, selectedDialog.id);
        } else {
          await deleteBackendDirectChat(token, selectedDialog.id);
        }
        deletedDialogIdsRef.current.add(selectedDialog.id);
      }

      const nextSelectedId =
        dialogs.find((dialog) => dialog.id !== selectedDialog.id && dialog.folderId === selectedDialog.folderId)?.id ??
        dialogs.find((dialog) => dialog.id !== selectedDialog.id)?.id ??
        SELF_DIALOG_ID;

      setDialogs((prev) => prev.filter((dialog) => dialog.id !== selectedDialog.id));
      setSelectedDialogId(nextSelectedId);
      setChatProfileOpen(false);
      setChatProfileMoreOpen(false);
      if (profileModalDialogId === selectedDialog.id) {
        setProfileModalOpen(false);
        setProfileModalDialogId(SELF_DIALOG_ID);
      }
      setUiHint(`${isGroup ? "Группа" : "Чат"} "${selectedDialog.title}" удалён`);
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось удалить группу");
    }
  }

  async function loadGroupMembers(groupId = selectedBackendGroup?.id) {
    if (!groupId) {
      return;
    }

    setGroupMembersLoading(true);
    try {
      const members = await listGroupMembers(token, groupId);
      setGroupMembers(members);
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось загрузить участников");
    } finally {
      setGroupMembersLoading(false);
    }
  }

  function handleOpenGroupPanel(panel: "members" | "add") {
    if (!selectedBackendGroup) {
      setUiHint("Участники доступны только для группы из базы");
      return;
    }

    setGroupMemberPanel(panel);
    setChatProfileMoreOpen(false);
    setGroupMemberSearch("");
    setGroupMemberCandidates([]);
    void loadGroupMembers(selectedBackendGroup.id);
  }

  async function handleAddGroupMember(userId: string) {
    if (!selectedBackendGroup || !canManageSelectedGroup) {
      setUiHint("Добавлять участников может только создатель группы");
      return;
    }

    setGroupMemberActionLoading(userId);
    try {
      const updated = await addGroupMember(token, selectedBackendGroup.id, userId);
      mergeBackendChatIntoDialogs(updated);
      setGroupMemberCandidates((prev) => prev.filter((candidate) => candidate.id !== userId));
      await loadGroupMembers(selectedBackendGroup.id);
      setUiHint("Участник добавлен");
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось добавить участника");
    } finally {
      setGroupMemberActionLoading(null);
    }
  }

  async function handleAddGroupMemberByIdentifier() {
    const identifier = normalizeUserSearchQuery(groupMemberSearch);
    if (identifier.length < 2) {
      setUiHint("Введите @id пользователя");
      return;
    }

    await handleAddGroupMember(identifier);
  }

  async function handleRemoveGroupMember(member: BackendChatMember) {
    if (!selectedBackendGroup || !canManageSelectedGroup) {
      setUiHint("Удалять участников может только создатель группы");
      return;
    }

    const confirmed = window.confirm(`Удалить ${member.displayName} из группы?`);
    if (!confirmed) {
      return;
    }

    setGroupMemberActionLoading(member.userId);
    try {
      const updated = await removeGroupMember(token, selectedBackendGroup.id, member.userId);
      mergeBackendChatIntoDialogs(updated);
      setGroupMembers((prev) => prev.filter((item) => item.userId !== member.userId));
      setUiHint("Участник удалён");
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось удалить участника");
    } finally {
      setGroupMemberActionLoading(null);
    }
  }

  async function handleCreateChat() {
    setCreateChatMode("DIRECT");
    setCreateChatTitle("");
    setCreateChatUserQuery("");
    setCreateChatUserResults([]);
    setCreateChatUserOpeningId(null);
    setCreateChatFolderId(folders.some((folder) => folder.id === activeFolderId) ? activeFolderId : "personal");
    setCreateChatOpen(true);
    setMobileView("chats");
  }

  async function handleSubmitCreateChat(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (createChatMode === "DIRECT") {
      if (createChatUserResults.length === 1) {
        await handleOpenCreateChatUser(createChatUserResults[0]);
        return;
      }

      const directLookup = normalizeUserSearchQuery(createChatUserQuery);
      if (directLookup.length >= 2) {
        await handleOpenCreateChatByIdentifier(directLookup);
        return;
      }

      setUiHint("Введите @id пользователя");
      return;
    }

    const title = createChatTitle.trim().slice(0, 40);
    if (title.length < 2) {
      setUiHint("Название должно быть минимум 2 символа");
      return;
    }

    setCreateChatSubmitting(true);
    try {
      const created = await createBackendChat(token, title, createChatMode);
      const nextDialog = {
        ...backendChatToDialog(created, [
        buildIntroMessage(
          "PSUgram",
          createChatMode === "GROUP"
            ? `Группа "${title}" создана. Добавляйте участников и начинайте обсуждение.`
            : `Чат "${title}" создан.`
        )
        ]),
        folderId: folders.some((folder) => folder.id === createChatFolderId) ? createChatFolderId : "personal"
      };

      setDialogs((prev) => [nextDialog, ...prev.filter((dialog) => dialog.id !== nextDialog.id)]);
      setSelectedDialogId(nextDialog.id);
      setActiveFolderId(nextDialog.folderId);
      setCreateChatOpen(false);
      setCreateChatTitle("");
      setMobileView("chat");
      setUiHint(createChatMode === "GROUP" ? `Группа "${title}" создана` : `Чат "${title}" создан`);
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось создать чат");
    } finally {
      setCreateChatSubmitting(false);
    }
  }

  async function handleOpenUserSearchResult(result: SearchUser) {
    try {
      const chat = await openBackendDirectChat(token, result.id);
      const nextDialog = backendChatToDialog(chat);
      setDialogs((prev) => [nextDialog, ...prev.filter((dialog) => dialog.id !== nextDialog.id)]);
      setSelectedDialogId(nextDialog.id);
      setSearch("");
      setUserSearchResults([]);
      setUiHint(`Чат с ${result.displayName} открыт`);
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось открыть чат");
    }
  }

  async function handleOpenCreateChatUser(result: SearchUser) {
    setCreateChatUserOpeningId(result.id);
    try {
      const chat = await openBackendDirectChat(token, result.id);
      const nextDialog = {
        ...backendChatToDialog(chat),
        folderId: folders.some((folder) => folder.id === createChatFolderId) ? createChatFolderId : "personal"
      };
      setDialogs((prev) => [nextDialog, ...prev.filter((dialog) => dialog.id !== nextDialog.id)]);
      setSelectedDialogId(nextDialog.id);
      setActiveFolderId(nextDialog.folderId);
      setSearch("");
      setUserSearchResults([]);
      setCreateChatOpen(false);
      setCreateChatUserQuery("");
      setCreateChatUserResults([]);
      setMobileView("chat");
      setUiHint(`Чат с ${result.displayName} открыт`);
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось открыть чат");
    } finally {
      setCreateChatUserOpeningId(null);
    }
  }

  async function handleOpenCreateChatByIdentifier(identifier: string) {
    setCreateChatSubmitting(true);
    try {
      const chat = await openBackendDirectChat(token, identifier);
      const nextDialog = {
        ...backendChatToDialog(chat),
        folderId: folders.some((folder) => folder.id === createChatFolderId) ? createChatFolderId : "personal"
      };
      setDialogs((prev) => [nextDialog, ...prev.filter((dialog) => dialog.id !== nextDialog.id)]);
      setSelectedDialogId(nextDialog.id);
      setActiveFolderId(nextDialog.folderId);
      setSearch("");
      setUserSearchResults([]);
      setCreateChatOpen(false);
      setCreateChatUserQuery("");
      setCreateChatUserResults([]);
      setMobileView("chat");
      setUiHint(`Чат "${nextDialog.title}" открыт`);
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось открыть чат по ID");
    } finally {
      setCreateChatSubmitting(false);
    }
  }

  function handleEmojiToggle() {
    setShowEmojiPicker((prev) => !prev);
  }

  function handleOpenChatSearch() {
    setChatSearchOpen((prev) => {
      const next = !prev;
      if (!next) {
        setChatSearchQuery("");
        setChatSearchIndex(0);
      }
      return next;
    });
  }

  function handleNextSearchResult(direction: 1 | -1) {
    if (chatSearchMatches.length === 0) {
      return;
    }

    setChatSearchIndex((prev) => {
      const next = prev + direction;
      if (next < 0) {
        return chatSearchMatches.length - 1;
      }
      if (next >= chatSearchMatches.length) {
        return 0;
      }
      return next;
    });
  }

  function createCallId(): string {
    return `call-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  async function loadCallIceServers(): Promise<RTCIceServer[]> {
    try {
      const result = await getCallIceServers(token);
      const iceServers = result.iceServers
        .filter((server) => Array.isArray(server.urls) && server.urls.length > 0)
        .map((server) => ({
          urls: server.urls,
          username: server.username ?? undefined,
          credential: server.credential ?? undefined
        }));

      return iceServers.length > 0 ? iceServers : FALLBACK_CALL_ICE_SERVERS;
    } catch {
      return FALLBACK_CALL_ICE_SERVERS;
    }
  }

  function sendCallSignal(
    dmId: string,
    toUserId: string,
    callId: string,
    signalType: "offer" | "answer" | "ice-candidate" | "hangup" | "decline" | "ringing" | "unavailable",
    payload: { sdp?: string; candidate?: DmCallIceCandidate } = {}
  ): boolean {
    const socket = realtimeSocketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      setUiHint("Связь для звонка ещё подключается, попробуйте через пару секунд");
      return false;
    }

    socket.send(JSON.stringify({
      type: "dm.call.signal",
      dmId,
      callId,
      signalType,
      toUserId,
      ...payload
    }));
    return true;
  }

  function sendTypingIndicator(dialogId: string, isTyping: boolean) {
    const socket = realtimeSocketRef.current;
    if (!isBackendDialogId(dialogId) || !socket || socket.readyState !== WebSocket.OPEN) {
      return;
    }

    socket.send(JSON.stringify({
      type: "typing",
      dmId: dialogId,
      isTyping
    }));
  }

  function scheduleTypingStop(dialogId: string) {
    if (typingStopTimerRef.current !== null) {
      window.clearTimeout(typingStopTimerRef.current);
    }

    typingStopTimerRef.current = window.setTimeout(() => {
      sendTypingIndicator(dialogId, false);
      if (typingActiveDialogRef.current === dialogId) {
        typingActiveDialogRef.current = null;
      }
      typingStopTimerRef.current = null;
    }, 1800);
  }

  function attachRemoteCallStream(stream: MediaStream) {
    const audio = remoteCallAudioRef.current;
    if (!audio) {
      return;
    }

    audio.srcObject = stream;
    void audio.play().catch(() => {
      setUiHint("Нажмите в окно звонка, чтобы включить звук");
    });
  }

  function cleanupCall(sendSignal = false, signalType: "hangup" | "decline" = "hangup") {
    const current = activeCallRef.current;
    if (sendSignal && current) {
      sendCallSignal(current.dmId, current.peerUserId, current.callId, signalType);
    }

    callPeerRef.current?.close();
    callPeerRef.current = null;
    pendingIncomingOfferRef.current = null;
    pendingCallIceRef.current = [];
    callStreamRef.current?.getTracks().forEach((track) => track.stop());
    callStreamRef.current = null;

    const audio = remoteCallAudioRef.current;
    if (audio) {
      audio.pause();
      audio.srcObject = null;
    }

    setActiveCall(null);
  }

  function createCallPeerConnection(
    dmId: string,
    callId: string,
    peerUserId: string,
    iceServers: RTCIceServer[]
  ): RTCPeerConnection {
    callPeerRef.current?.close();
    pendingCallIceRef.current = [];

    const peer = new RTCPeerConnection({ iceServers });
    callPeerRef.current = peer;

    peer.onicecandidate = (event) => {
      if (!event.candidate) {
        return;
      }

      const candidate = event.candidate.toJSON();
      if (!candidate.candidate) {
        return;
      }

      sendCallSignal(dmId, peerUserId, callId, "ice-candidate", {
        candidate: {
          candidate: candidate.candidate,
          sdpMid: candidate.sdpMid,
          sdpMLineIndex: candidate.sdpMLineIndex,
          usernameFragment: candidate.usernameFragment
        }
      });
    };

    peer.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) {
        attachRemoteCallStream(stream);
      }
    };

    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "connected") {
        setActiveCall((current) =>
          current?.callId === callId
            ? {
                ...current,
                status: "active"
              }
            : current
        );
      }

      if (peer.connectionState === "failed" || peer.connectionState === "closed") {
        cleanupCall(false);
      }
    };

    return peer;
  }

  async function addQueuedCallIce(peer: RTCPeerConnection) {
    const candidates = [...pendingCallIceRef.current];
    pendingCallIceRef.current = [];
    for (const candidate of candidates) {
      await peer.addIceCandidate(candidate).catch(() => undefined);
    }
  }

  async function handleCallSignal(event: RealtimeEvent & { type: "dm.call.signal" }) {
    if (event.toUserId !== user.id) {
      return;
    }

    const current = activeCallRef.current;
    if (event.signalType === "offer") {
      if (current) {
        sendCallSignal(event.dmId, event.fromUserId, event.callId, "decline");
        return;
      }

      const dialog = dialogsRef.current.find((item) => item.id === event.dmId);
      pendingIncomingOfferRef.current = event as RealtimeEvent & { type: "dm.call.signal"; signalType: "offer" };
      setActiveCall({
        dmId: event.dmId,
        callId: event.callId,
        peerUserId: event.fromUserId,
        peerTitle: dialog?.title ?? "Входящий звонок",
        startedAt: Date.now(),
        muted: false,
        direction: "incoming",
        status: "incoming"
      });
      setSelectedDialogId(event.dmId);
      sendCallSignal(event.dmId, event.fromUserId, event.callId, "ringing");
      return;
    }

    if (!current || current.callId !== event.callId) {
      if (event.signalType === "ice-candidate" && event.candidate) {
        pendingCallIceRef.current.push(event.candidate);
      }
      return;
    }

    if (event.signalType === "ringing") {
      setUiHint("Собеседник видит звонок");
      return;
    }

    if (event.signalType === "decline") {
      setUiHint("Звонок отклонён");
      cleanupCall(false);
      return;
    }

    if (event.signalType === "unavailable") {
      setUiHint("Собеседник не в сети или не подключён к realtime");
      cleanupCall(false);
      return;
    }

    if (event.signalType === "hangup") {
      setUiHint("Звонок завершён");
      cleanupCall(false);
      return;
    }

    const peer = callPeerRef.current;
    if (event.signalType === "answer" && event.sdp && peer) {
      await peer.setRemoteDescription({ type: "answer", sdp: event.sdp });
      await addQueuedCallIce(peer);
      setActiveCall((next) => next?.callId === event.callId ? { ...next, status: "active" } : next);
      return;
    }

    if (event.signalType === "ice-candidate" && event.candidate) {
      if (peer?.remoteDescription) {
        await peer.addIceCandidate(event.candidate).catch(() => undefined);
      } else {
        pendingCallIceRef.current.push(event.candidate);
      }
    }
  }

  async function handleAcceptIncomingCall() {
    const offer = pendingIncomingOfferRef.current;
    const current = activeCallRef.current;
    if (!offer || !current || current.status !== "incoming") {
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === "undefined") {
      setUiHint("Звонки не поддерживаются в этом браузере");
      cleanupCall(true, "decline");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      callStreamRef.current = stream;
      const iceServers = await loadCallIceServers();
      const peer = createCallPeerConnection(offer.dmId, offer.callId, offer.fromUserId, iceServers);
      stream.getTracks().forEach((track) => peer.addTrack(track, stream));
      await peer.setRemoteDescription({ type: "offer", sdp: offer.sdp ?? "" });
      await addQueuedCallIce(peer);
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      if (!sendCallSignal(offer.dmId, offer.fromUserId, offer.callId, "answer", { sdp: answer.sdp ?? "" })) {
        cleanupCall(false);
        return;
      }
      pendingIncomingOfferRef.current = null;
      setActiveCall({
        ...current,
        startedAt: Date.now(),
        status: "connecting"
      });
    } catch (error) {
      cleanupCall(true, "decline");
      setUiHint(getCallMediaErrorHint(error));
    }
  }

  async function handleStartCall() {
    if (!selectedDialog) {
      return;
    }

    if (!isBackendDialogId(selectedDialog.id) || selectedDialog.type !== "private" || !selectedDialog.peerUserId) {
      setUiHint("Звонки доступны только в личных чатах из базы");
      return;
    }

    if (recordingVoice || recordingVideoNote) {
      setUiHint("Сначала завершите запись голосового или кружка");
      return;
    }

    if (activeCall) {
      setUiHint("Звонок уже активен");
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === "undefined") {
      setUiHint("Звонки не поддерживаются в этом браузере");
      return;
    }

    try {
      const dmId = selectedDialog.id;
      const peerUserId = selectedDialog.peerUserId;
      const callId = createCallId();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      callStreamRef.current = stream;
      const iceServers = await loadCallIceServers();
      const peer = createCallPeerConnection(dmId, callId, peerUserId, iceServers);
      stream.getTracks().forEach((track) => peer.addTrack(track, stream));

      setActiveCall({
        dmId,
        callId,
        peerUserId,
        peerTitle: selectedDialog.title,
        startedAt: Date.now(),
        muted: false,
        direction: "outgoing",
        status: "ringing"
      });

      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      if (!sendCallSignal(dmId, peerUserId, callId, "offer", { sdp: offer.sdp ?? "" })) {
        cleanupCall(false);
      }
    } catch (error) {
      cleanupCall(false);
      setUiHint(getCallMediaErrorHint(error));
    }
  }

  function handleToggleCallMute() {
    if (!activeCall || !callStreamRef.current) {
      return;
    }

    const nextMuted = !activeCall.muted;
    for (const track of callStreamRef.current.getAudioTracks()) {
      track.enabled = !nextMuted;
    }

    setActiveCall({
      ...activeCall,
      muted: nextMuted
    });
  }

  function handleEndCall() {
    cleanupCall(true, activeCallRef.current?.status === "incoming" ? "decline" : "hangup");
  }

  function handleMessageContextMenu(event: ReactMouseEvent<HTMLElement>, message: ChatMessage) {
    event.preventDefault();
    setSelectedMessageId(null);
    setMessageContextMenu({
      messageId: message.id,
      x: event.clientX,
      y: event.clientY
    });
  }

  function handleEmojiSelect(emoji: SystemEmoji) {
    setDraft((prev) => `${prev}${emoji.symbol}`);
    setShowEmojiPicker(false);
    draftInputRef.current?.focus();
  }

  async function handleStickerSelect(sticker: StickerItem) {
    if (!selectedDialog) {
      return;
    }

    setRecentStickerKeys((prev) => [sticker.key, ...prev.filter((key) => key !== sticker.key)].slice(0, 12));

    if (isBackendDialogId(selectedDialog.id)) {
      try {
        const created =
          sticker.custom && sticker.symbol.startsWith("data:image/")
            ? await uploadBackendAttachment(token, selectedDialog.id, dataUrlToBlob(sticker.symbol), {
                fileName: sticker.fileName ?? `${sticker.key}.png`,
                messageType: "sticker",
                originalMimeType: sticker.mimeType ?? "image/png",
                replyToMessageId: replyDraft?.id ?? null
              })
            : await sendBackendMessage(token, selectedDialog.id, maskProfanity(sticker.symbol), replyDraft?.id ?? null, "sticker");
        const message = backendMessageToChatMessage(created, token, replyDraft);
        appendSentBackendMessage(selectedDialog.id, message);
      } catch (error) {
        setUiHint(error instanceof Error ? error.message : "Не удалось отправить стикер");
        return;
      }
    } else {
      const maskedSticker = { ...sticker, symbol: maskProfanity(sticker.symbol) };
      appendMessage(selectedDialog.id, buildStickerMessage(maskedSticker, replyDraft), `Стикер ${maskedSticker.symbol}`);
    }

    setShowEmojiPicker(false);
    setReplyDraft(null);
    setSelectedMessageId(null);
  }

  async function handleCustomStickerSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    if (!file.type.startsWith("image/")) {
      setUiHint("Выберите изображение");
      return;
    }
    if (file.size > CUSTOM_STICKER_MAX_BYTES) {
      setUiHint("Стикер должен быть до 1 MB");
      return;
    }

    try {
      const dataUrl = await fileToDataUrl(file);
      const title = file.name.replace(/\.[^.]+$/, "").trim() || "Мой стикер";
      const sticker: StickerItem = {
        key: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        symbol: dataUrl,
        title,
        packId: "custom",
        fileName: file.name || "sticker.png",
        mimeType: file.type || "image/png",
        custom: true
      };

      setCustomStickers((prev) => [sticker, ...prev].slice(0, 24));
      setActiveStickerPackId("custom");
      setUiHint("Стикер добавлен");
    } catch {
      setUiHint("Не удалось добавить стикер");
    }
  }

  function getAudioProgress(audio: HTMLAudioElement, fallbackDurationSec: number | null): number {
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : (fallbackDurationSec ?? 0);
    if (duration <= 0) {
      return 0;
    }

    return clampProgress(audio.currentTime / duration);
  }

  function getVideoProgress(video: HTMLVideoElement, fallbackDurationSec: number | null): number {
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : (fallbackDurationSec ?? 0);
    if (duration <= 0) {
      return 0;
    }

    return clampProgress(video.currentTime / duration);
  }

  function setVoiceProgressValue(messageId: string, progress: number) {
    setVoiceProgress((prev) => ({
      ...prev,
      [messageId]: clampProgress(progress)
    }));
  }

  function setVideoNoteProgressValue(messageId: string, progress: number) {
    setVideoNoteProgress((prev) => ({
      ...prev,
      [messageId]: clampProgress(progress)
    }));
  }

  function handleVoiceLoadedMetadata(messageId: string, event: SyntheticEvent<HTMLAudioElement>) {
    const duration = event.currentTarget.duration;
    if (!Number.isFinite(duration) || duration <= 0) {
      return;
    }

    setVoiceDurations((prev) => ({
      ...prev,
      [messageId]: duration
    }));
  }

  function handleVoiceTimeUpdate(messageId: string, fallbackDurationSec: number | null, event: SyntheticEvent<HTMLAudioElement>) {
    setVoiceProgressValue(messageId, getAudioProgress(event.currentTarget, fallbackDurationSec));
  }

  function handleVoiceEnded(messageId: string) {
    setPlayingVoiceId(null);
    setVoiceProgressValue(messageId, 1);
  }

  function handleVideoNoteLoadedMetadata(messageId: string, event: SyntheticEvent<HTMLVideoElement>) {
    const duration = event.currentTarget.duration;
    if (!Number.isFinite(duration) || duration <= 0) {
      return;
    }

    setVideoNoteDurations((prev) => ({
      ...prev,
      [messageId]: duration
    }));
  }

  function handleVideoNoteTimeUpdate(messageId: string, fallbackDurationSec: number | null, event: SyntheticEvent<HTMLVideoElement>) {
    setVideoNoteProgressValue(messageId, getVideoProgress(event.currentTarget, fallbackDurationSec));
  }

  function handleVideoNoteEnded(messageId: string) {
    setPlayingVideoNoteId(null);
    setVideoNoteProgressValue(messageId, 1);
  }

  function handleInlineMediaToggle(messageId: string, fallbackDurationSec: number | null, event: ReactMouseEvent<HTMLButtonElement>) {
    event.stopPropagation();

    const card = event.currentTarget.closest(".voice-note-card");
    const audio = card?.querySelector<HTMLAudioElement>("audio");
    if (!audio) {
      return;
    }

    if (audio.paused) {
      document.querySelectorAll<HTMLAudioElement>(".voice-player-hidden").forEach((item) => {
        if (item !== audio) {
          item.pause();
        }
      });
      if (audio.ended) {
        audio.currentTime = 0;
      }
      setVoiceProgressValue(messageId, getAudioProgress(audio, fallbackDurationSec));
      setPlayingVoiceId(messageId);
      void audio.play();
      return;
    }

    audio.pause();
    setPlayingVoiceId(null);
    setVoiceProgressValue(messageId, getAudioProgress(audio, fallbackDurationSec));
  }

  function handleOpenVideoNote(message: ChatMessage, event: ReactMouseEvent<HTMLButtonElement>) {
    event.stopPropagation();

    document.querySelectorAll<HTMLVideoElement>(".video-note-player").forEach((item) => {
      item.pause();
    });
    setPlayingVideoNoteId(null);

    if (!message.mediaUrl) {
      return;
    }

    setOpenedVideoNote({
      id: message.id,
      url: message.mediaUrl,
      durationSec: videoNoteDurations[message.id] ?? message.durationSec
    });
  }

  function handleCloseVideoNote() {
    openedVideoNotePlayerRef.current?.pause();
    setPlayingVideoNoteId(null);
    setOpenedVideoNote(null);
  }

  function handleToggleOpenedVideoNote(event: ReactMouseEvent<HTMLButtonElement>) {
    event.stopPropagation();

    const video = openedVideoNotePlayerRef.current;
    if (!video || !openedVideoNote) {
      return;
    }

    if (video.paused) {
      if (video.ended) {
        video.currentTime = 0;
      }
      setPlayingVideoNoteId(openedVideoNote.id);
      setVideoNoteProgressValue(openedVideoNote.id, getVideoProgress(video, openedVideoNote.durationSec));
      void video.play();
      return;
    }

    video.pause();
    setPlayingVideoNoteId(null);
    setVideoNoteProgressValue(openedVideoNote.id, getVideoProgress(video, openedVideoNote.durationSec));
  }

  function handleFileButtonClick() {
    fileInputRef.current?.click();
  }

  async function sendFileToSelectedDialog(file: File) {
    if (!selectedDialog) {
      return;
    }

    if (isBackendDialogId(selectedDialog.id)) {
      try {
        const created = await uploadBackendAttachment(token, selectedDialog.id, file, {
          fileName: file.name,
          messageType: file.type.startsWith("image/") ? "image" : "file",
          originalMimeType: file.type || null,
          replyToMessageId: replyDraft?.id ?? null
        });
        const message = backendMessageToChatMessage(created, token, replyDraft);
        appendSentBackendMessage(selectedDialog.id, message);
        setReplyDraft(null);
        setUiHint(`Файл отправлен: ${file.name}`);
      } catch (error) {
        setUiHint(error instanceof Error ? error.message : "Не удалось отправить файл");
      }
      return;
    }

    const message: ChatMessage = {
      id: `m-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      author: user.displayName,
      mine: true,
      kind: "file",
      text: "",
      time: nowTime(),
      createdAt: new Date().toISOString(),
      durationSec: null,
      fileName: file.name,
      fileSize: file.size,
      mediaUrl: URL.createObjectURL(file),
      mimeType: file.type || null,
      replyTo: replyDraft
    };

    appendMessage(selectedDialog.id, message, `Файл: ${file.name}`);
    setReplyDraft(null);
    setUiHint(`Файл добавлен: ${file.name}`);
  }

  async function handleFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";

    for (const file of files) {
      await sendFileToSelectedDialog(file);
    }
  }

  function eventHasFiles(event: ReactDragEvent<HTMLElement>) {
    return Array.from(event.dataTransfer.types).includes("Files");
  }

  function handleChatDragEnter(event: ReactDragEvent<HTMLDivElement>) {
    if (!eventHasFiles(event)) {
      return;
    }

    event.preventDefault();
    fileDragDepthRef.current += 1;
    setDraggingFile(true);
  }

  function handleChatDragOver(event: ReactDragEvent<HTMLDivElement>) {
    if (!eventHasFiles(event)) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDraggingFile(true);
  }

  function handleChatDragLeave(event: ReactDragEvent<HTMLDivElement>) {
    if (!eventHasFiles(event)) {
      return;
    }

    event.preventDefault();
    fileDragDepthRef.current = Math.max(0, fileDragDepthRef.current - 1);
    if (fileDragDepthRef.current === 0) {
      setDraggingFile(false);
    }
  }

  async function handleChatDrop(event: ReactDragEvent<HTMLDivElement>) {
    if (!eventHasFiles(event)) {
      return;
    }

    event.preventDefault();
    fileDragDepthRef.current = 0;
    setDraggingFile(false);

    const files = Array.from(event.dataTransfer.files).slice(0, 6);
    if (files.length === 0) {
      return;
    }

    for (const file of files) {
      await sendFileToSelectedDialog(file);
    }
  }

  async function handleVoiceToggle() {
    if (!selectedDialog) {
      return;
    }

    if (activeCall) {
      setUiHint("Сначала завершите активный звонок");
      return;
    }

    if (recordingVideoNote) {
      setUiHint("Сначала завершите запись кружка");
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setUiHint(getMediaUnsupportedHint("voice"));
      return;
    }

    if (recordingVoice) {
      stopVoiceRecording(true);
      return;
    }

    try {
      const dialogId = selectedDialog.id;
      const recordingReplyDraft = replyDraft;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getPreferredVoiceMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const startedAt = Date.now();

      voiceChunksRef.current = [];
      voiceCancelOnStopRef.current = false;
      voiceRecorderRef.current = recorder;
      setRecordingVoice(true);
      setVoiceStartedAt(startedAt);
      setUiHint("Идёт запись голосового");

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          voiceChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const elapsedSec = Math.max(1, Math.floor((Date.now() - startedAt) / 1000));
        const chunks = [...voiceChunksRef.current];
        const cancelled = voiceCancelOnStopRef.current;
        voiceChunksRef.current = [];
        voiceCancelOnStopRef.current = false;
        voiceRecorderRef.current = null;
        setRecordingVoice(false);
        setVoiceStartedAt(null);
        stream.getTracks().forEach((track) => track.stop());

        if (cancelled) {
          setUiHint("Голосовое отменено");
          return;
        }

        if (chunks.length === 0) {
          setUiHint("Голосовое пустое");
          return;
        }

        const blobMimeType = normalizeRecorderMimeType(recorder.mimeType || mimeType, "audio/webm");
        const blob = new Blob(chunks, { type: blobMimeType });
        const fileName = `voice-${Date.now()}.webm`;

        if (isBackendDialogId(dialogId)) {
          try {
            const created = await uploadBackendAttachment(token, dialogId, blob, {
              fileName,
              messageType: "voice",
              durationSec: elapsedSec,
              originalMimeType: blobMimeType,
              replyToMessageId: recordingReplyDraft?.id ?? null
            });
            const message = backendMessageToChatMessage(created, token, recordingReplyDraft);
            appendSentBackendMessage(dialogId, message);
            setReplyDraft(null);
            setUiHint("Голосовое отправлено");
          } catch (error) {
            setUiHint(error instanceof Error ? error.message : "Не удалось отправить голосовое");
          }
          return;
        }

        const mediaUrl = URL.createObjectURL(blob);

        const message: ChatMessage = {
          id: `m-${Date.now()}`,
          author: user.displayName,
          mine: true,
          kind: "voice",
          text: "",
          time: nowTime(),
          createdAt: new Date().toISOString(),
          durationSec: elapsedSec,
          fileName,
          fileSize: blob.size,
          mediaUrl,
          mimeType: blobMimeType,
          replyTo: recordingReplyDraft
        };

        appendMessage(dialogId, message, `Голосовое ${formatDuration(elapsedSec)}`);
        setReplyDraft(null);
        setUiHint("Голосовое отправлено");
      };

      recorder.start();
    } catch (error) {
      setRecordingVoice(false);
      setVoiceStartedAt(null);
      setUiHint(getMediaErrorHint(error, "voice"));
    }
  }

  function stopVoiceRecording(shouldSend: boolean) {
    const recorder = voiceRecorderRef.current;
    voiceCancelOnStopRef.current = !shouldSend;

    if (recorder && recorder.state !== "inactive") {
      setUiHint(shouldSend ? "Обработка голосового..." : "Голосовое отменено");
      recorder.stop();
      return;
    }

    voiceChunksRef.current = [];
    voiceRecorderRef.current = null;
    setRecordingVoice(false);
    setVoiceStartedAt(null);
    setUiHint(shouldSend ? "Голосовое пустое" : "Голосовое отменено");
  }

  async function handleVideoNoteToggle() {
    if (!selectedDialog) {
      return;
    }

    if (activeCall) {
      setUiHint("Сначала завершите активный звонок");
      return;
    }

    if (recordingVoice) {
      setUiHint("Сначала завершите запись голосового");
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setUiHint(getMediaUnsupportedHint("video_note"));
      return;
    }

    if (recordingVideoNote) {
      stopVideoNoteRecording(true);
      return;
    }

    try {
      const dialogId = selectedDialog.id;
      const recordingReplyDraft = replyDraft;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 480 },
          height: { ideal: 480 }
        },
        audio: true
      });

      const mimeType = getPreferredVideoMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const startedAt = Date.now();

      videoStreamRef.current = stream;
      videoRecorderRef.current = recorder;
      videoChunksRef.current = [];
      videoCancelOnStopRef.current = false;
      setRecordingVideoNote(true);
      setVideoStartedAt(startedAt);
      setUiHint("Идёт запись кружка");

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          videoChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const elapsedSec = Math.max(1, Math.floor((Date.now() - startedAt) / 1000));
        const chunks = [...videoChunksRef.current];
        const cancelled = videoCancelOnStopRef.current;

        videoChunksRef.current = [];
        videoCancelOnStopRef.current = false;
        videoRecorderRef.current = null;
        setRecordingVideoNote(false);
        setVideoStartedAt(null);
        videoStreamRef.current?.getTracks().forEach((track) => track.stop());
        videoStreamRef.current = null;

        if (cancelled) {
          setUiHint("Кружок отменён");
          return;
        }

        if (chunks.length === 0) {
          setUiHint("Кружок пустой");
          return;
        }

        const blobMimeType = normalizeRecorderMimeType(recorder.mimeType || mimeType, "video/webm");
        const blob = new Blob(chunks, { type: blobMimeType });
        const fileName = `circle-${Date.now()}.webm`;

        if (isBackendDialogId(dialogId)) {
          try {
            const created = await uploadBackendAttachment(token, dialogId, blob, {
              fileName,
              messageType: "video_note",
              durationSec: elapsedSec,
              originalMimeType: blobMimeType,
              replyToMessageId: recordingReplyDraft?.id ?? null
            });
            const message = backendMessageToChatMessage(created, token, recordingReplyDraft);
            appendSentBackendMessage(dialogId, message);
            setReplyDraft(null);
            setUiHint("Кружок отправлен");
          } catch (error) {
            setUiHint(error instanceof Error ? error.message : "Не удалось отправить кружок");
          }
          return;
        }

        const mediaUrl = URL.createObjectURL(blob);

        const message: ChatMessage = {
          id: `m-${Date.now()}`,
          author: user.displayName,
          mine: true,
          kind: "video_note",
          text: "",
          time: nowTime(),
          createdAt: new Date().toISOString(),
          durationSec: elapsedSec,
          fileName,
          fileSize: blob.size,
          mediaUrl,
          mimeType: blobMimeType,
          replyTo: recordingReplyDraft
        };

        appendMessage(dialogId, message, `Кружок ${formatDuration(elapsedSec)}`);
        setReplyDraft(null);
        setUiHint("Кружок отправлен");
      };

      recorder.start(1000);
    } catch (error) {
      setRecordingVideoNote(false);
      setVideoStartedAt(null);
      setUiHint(getMediaErrorHint(error, "video_note"));
    }
  }

  function stopVideoNoteRecording(shouldSend: boolean) {
    const recorder = videoRecorderRef.current;
    videoCancelOnStopRef.current = !shouldSend;

    if (recorder && recorder.state !== "inactive") {
      setUiHint(shouldSend ? "Обработка кружка..." : "Кружок отменён");
      recorder.stop();
      return;
    }

    videoChunksRef.current = [];
    videoRecorderRef.current = null;
    videoStreamRef.current?.getTracks().forEach((track) => track.stop());
    videoStreamRef.current = null;
    setRecordingVideoNote(false);
    setVideoStartedAt(null);
    setUiHint(shouldSend ? "Кружок пустой" : "Кружок отменён");
  }

  function openProfileModal(section: ProfileModalSection) {
    setProfileDraftName(user.displayName);
    setProfileDraftHandle(profileHandle);
    setProfileDraftStudentTicket(profileStudentTicket);
    setProfileModalDialogId(SELF_DIALOG_ID);
    setProfileModalSection(section);
    setProfileModalOpen(true);
  }

  function handleProfileSettings() {
    openProfileModal("settings");
  }

  function handleRename() {
    openProfileModal("profile");
  }

  async function loadAdminPanelData(query = adminSearch) {
    if (!isSystemAdmin) {
      return;
    }

    setAdminLoading(true);
    try {
      const [overview, usersResult, chatsResult, reports] = await Promise.all([
        getAdminOverview(token),
        searchAdminUsers(token, query),
        listAdminChats(token),
        listAdminReports(token)
      ]);
      setAdminOverview(overview);
      setAdminUsers(usersResult);
      setAdminChats(chatsResult);
      setAdminReports(reports);
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось загрузить админ-панель");
    } finally {
      setAdminLoading(false);
    }
  }

  function openAdminPanel() {
    setAdminPanelOpen(true);
    setAdminPanelTab("overview");
    void loadAdminPanelData();
  }

  async function handleAdminVerification(userId: string, verified: boolean) {
    setAdminActionLoading(`verify:${userId}`);
    try {
      const nextUser = await setAdminUserVerified(token, userId, verified);
      setAdminUsers((items) => items.map((item) => (item.id === nextUser.id ? nextUser : item)));
      setAdminOverview((current) =>
        current
          ? {
              ...current,
              verifiedUsers: Math.max(0, current.verifiedUsers + (verified ? 1 : -1))
            }
          : current
      );
      if (nextUser.id === user.id) {
        setProfileVerified(nextUser.verified);
        onUserUpdate({ ...user, verified: nextUser.verified });
      }
      setUiHint(verified ? "Пользователь подтверждён" : "Галочка снята");
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось изменить верификацию");
    } finally {
      setAdminActionLoading(null);
    }
  }

  async function handleAdminBan(userId: string, banned: boolean) {
    setAdminActionLoading(`ban:${userId}`);
    try {
      const nextUser = await setAdminUserBanned(token, userId, banned);
      setAdminUsers((items) => items.map((item) => (item.id === nextUser.id ? nextUser : item)));
      setAdminOverview((current) =>
        current
          ? {
              ...current,
              bannedUsers: Math.max(0, current.bannedUsers + (banned ? 1 : -1))
            }
          : current
      );
      setUiHint(banned ? "Аккаунт заблокирован" : "Аккаунт разблокирован");
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось изменить бан");
    } finally {
      setAdminActionLoading(null);
    }
  }

  async function handleAdminDeleteGroup(groupId: string, title: string) {
    setAdminActionLoading(`delete:${groupId}`);
    try {
      await deleteAdminGroup(token, groupId);
      setAdminChats((items) => items.filter((item) => item.id !== groupId));
      setDialogs((items) => items.filter((item) => item.id !== groupId));
      setAdminOverview((current) =>
        current
          ? {
              ...current,
              chats: Math.max(0, current.chats - 1),
              groups: Math.max(0, current.groups - 1)
            }
          : current
      );
      setUiHint(`Группа "${title}" удалена администратором`);
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось удалить группу");
    } finally {
      setAdminActionLoading(null);
    }
  }

  async function handleAdminReviewReport(reportId: string, decision: "resolve" | "dismiss") {
    setAdminActionLoading(`${decision}:${reportId}`);
    try {
      if (decision === "resolve") {
        await resolveAdminReport(token, reportId, "Нарушение подтверждено администратором");
        setReportBanConfirmationId(null);
        setUiHint("Сообщение удалено, автор заблокирован");
      } else {
        await dismissAdminReport(token, reportId, "Нарушение не подтверждено администратором");
        setUiHint("Жалоба отклонена");
      }
      setAdminReports((items) => items.filter((item) => item.id !== reportId));
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось рассмотреть жалобу");
    } finally {
      setAdminActionLoading(null);
    }
  }

  async function handleReportMessage(message: ChatMessage) {
    if (!selectedDialog || !isBackendDialogId(selectedDialog.id)) {
      setUiHint("Жалобы доступны только для сообщений, сохранённых на сервере");
      return;
    }
    try {
      await reportBackendMessage(token, message.id);
      setUiHint("Жалоба отправлена администратору");
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось отправить жалобу");
    }
    setSelectedMessageId(null);
    setMessageContextMenu(null);
  }

  function handleOpenSelectedProfile() {
    if (!selectedDialog) {
      return;
    }

    if (selectedDialog.id === SELF_DIALOG_ID) {
      openProfileModal("profile");
      return;
    }

    setProfileModalDialogId(selectedDialog.id);
    setProfileModalSection("profile");
    setProfileModalOpen(true);
  }

  function handleOpenChatProfile() {
    if (!selectedDialog) {
      return;
    }

    setProfileModalDialogId(selectedDialog.id);
    setChatProfileOpen(true);
  }

  function handleOpenImage(image: OpenedImage) {
    setOpenedImage(image);
  }

  function handleNavigateImage(direction: 1 | -1) {
    if (!openedImage || chatImageItems.length === 0) {
      return;
    }

    const currentIndex = chatImageItems.findIndex((item) => item.id === openedImage.id);
    const baseIndex = currentIndex >= 0 ? currentIndex : 0;
    const nextIndex = (baseIndex + direction + chatImageItems.length) % chatImageItems.length;
    const next = chatImageItems[nextIndex];

    setOpenedImage({
      id: next.id,
      url: next.url,
      title: next.title
    });
  }

  async function handleProfileModalSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextDisplayName = profileDraftName.trim();
    if (nextDisplayName.length < 2) {
      setUiHint("Имя должно быть минимум 2 символа");
      return;
    }

    const nextHandle = normalizeHandle(profileDraftHandle);
    if (nextHandle.length < 3) {
      setUiHint("ID должен быть минимум 3 символа");
      return;
    }

    const nextStudentTicket = normalizeStudentTicket(profileDraftStudentTicket);
    if (nextStudentTicket && !isVerifiedStudentTicket(nextStudentTicket)) {
      setUiHint("Номер студенческого билета не подходит по формату");
      return;
    }

    const nextVerified = isVerifiedStudentTicket(nextStudentTicket);

    try {
      const result = await updateProfile(token, {
        displayName: nextDisplayName,
        handle: nextHandle,
        studentTicket: nextStudentTicket || undefined
      });

      onUserUpdate(result.user);
      setProfileHandle(getUserHandle(result.user));
      setProfileStudentTicket(normalizeStudentTicket(result.user.studentTicket ?? nextStudentTicket));
      setProfileVerified(Boolean(result.user.verified));
      setProfileModalOpen(false);
      setUiHint(result.user.verified || nextVerified ? `Профиль подтверждён: @${nextHandle}` : `Профиль обновлён: @${nextHandle}`);
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось обновить профиль");
    }
  }

  function renderVerifyBadge() {
    return <img src={verifyBadgeIcon} alt="Подтверждённый профиль" className="verify-badge" />;
  }

  function renderNameWithBadge(name: string, verified: boolean) {
    return (
      <span className="name-with-badge">
        <span>{name}</span>
        {verified ? renderVerifyBadge() : null}
      </span>
    );
  }

  async function handleAvatarSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      setUiHint("Выберите изображение");
      return;
    }

    try {
      const previewUrl = await fileToDataUrl(file);
      setProfileAvatarUrl(previewUrl);
      const result = await uploadMyAvatar(token, file);
      const nextAvatarVersion = Date.now();
      setProfileAvatarVersion(nextAvatarVersion);
      onUserUpdate(result.user);
      setUiHint("Фото профиля обновлено");
    } catch (error) {
      setUiHint(error instanceof Error ? error.message : "Не удалось обновить фото");
    }
  }

  function createFolderFromName(candidate: string): FolderItem | null {
    const nextName = candidate.trim().slice(0, 20);
    if (!nextName) {
      setUiHint("Введите название папки");
      return null;
    }

    const duplicate = folders.some((folder) => folder.name.toLowerCase() === nextName.toLowerCase());
    if (duplicate) {
      setUiHint("Такая папка уже существует");
      return null;
    }

    return { id: `folder-${Date.now()}`, name: nextName, required: false };
  }

  function handleAddFolder() {
    setFolderDraftName("");
    setFolderPanelOpen(true);
  }

  function handleSubmitFolderPanel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextFolder = createFolderFromName(folderDraftName);
    if (!nextFolder) {
      return;
    }

    setFolders((prev) => [...prev, nextFolder]);
    setActiveFolderId(nextFolder.id);
    setFolderDraftName("");
    setUiHint(`Папка "${nextFolder.name}" создана`);
  }

  function handleCreateChatFolder() {
    const candidate = window.prompt("Название новой папки", "Проект");
    if (!candidate) {
      return;
    }

    const nextFolder = createFolderFromName(candidate);
    if (!nextFolder) {
      return;
    }

    setFolders((prev) => [...prev, nextFolder]);
    setActiveFolderId(nextFolder.id);
    setCreateChatFolderId(nextFolder.id);
    setUiHint(`Папка "${nextFolder.name}" создана`);
  }

  function moveSelectedDialogToFolder(folderId: string) {
    if (!selectedDialog) {
      return;
    }

    setDialogs((prev) =>
      prev.map((item) => (item.id === selectedDialog.id ? { ...item, folderId } : item))
    );
    setUiHint("Чат перемещён");
  }

  function dialogTypingUserIds(dialogId: string): string[] {
    const typing = typingByDialogRef.current[dialogId] ?? {};
    return Object.entries(typing)
      .filter(([, expiresAt]) => expiresAt > typingTick)
      .map(([userId]) => userId);
  }

  function isDialogTyping(dialogId: string): boolean {
    return dialogTypingUserIds(dialogId).length > 0;
  }

  function isDialogOnline(dialog: DialogItem): boolean {
    if (dialog.id === SELF_DIALOG_ID) {
      return true;
    }

    return dialog.type === "private" && Boolean(dialog.peerIsOnline);
  }

  function getDialogSubtitle(dialog: DialogItem): string {
    if (isDialogTyping(dialog.id)) {
      return dialog.type === "group" ? "кто-то печатает..." : "печатает...";
    }

    return dialog.subtitle;
  }

  function getSelectedDialogStatus(): string {
    if (!selectedDialog) {
      return "Личные сообщения";
    }

    if (isDialogTyping(selectedDialog.id)) {
      return selectedDialog.type === "group" ? "кто-то печатает..." : "печатает...";
    }

    if (selectedDialog.id === SELF_DIALOG_ID) {
      return "Чат с собой";
    }

    if (selectedDialog.type === "group") {
      return `${selectedDialog.memberCount ?? 1} участников`;
    }

    return selectedDialog.peerIsOnline ? "онлайн" : "не в сети";
  }

  function getSelectedTypingLabel(): string {
    if (!selectedDialog || !isDialogTyping(selectedDialog.id)) {
      return "";
    }

    return selectedDialog.type === "group" ? "В группе печатают..." : `${selectedDialog.title} печатает...`;
  }

  function getDialogAvatarUrl(dialogId: string, avatarUrl?: string | null): string | null {
    if (dialogId === SELF_DIALOG_ID && profileAvatarUrl) {
      return profileAvatarUrl;
    }

    if (avatarUrl) {
      return resolveApiUrl(avatarUrl);
    }

    return null;
  }

  function renderPresenceAvatar(input: {
    className: string;
    initials: string;
    dialogId: string;
    avatarUrl?: string | null;
    online?: boolean;
    typing?: boolean;
  }) {
    const avatarUrl = getDialogAvatarUrl(input.dialogId, input.avatarUrl);
    const showIndicator = Boolean(input.online || input.typing);

    return (
      <Indicator
        className={[
          "avatar-presence-wrap",
          input.online ? "online" : "",
          input.typing ? "typing" : ""
        ].filter(Boolean).join(" ")}
        disabled={!showIndicator}
        inline
        processing={input.typing}
        color={input.typing ? "psuBlue.4" : "green.5"}
        size={input.typing ? 16 : 12}
        offset={4}
        position="bottom-end"
        withBorder
      >
        <Avatar
          className={input.className}
          src={avatarUrl}
          radius="xl"
          color="psuBlue"
          variant={avatarUrl ? "filled" : "light"}
        >
          {input.initials}
        </Avatar>
      </Indicator>
    );
  }

  function renderDialogPresenceAvatar(dialog: DialogItem, className = "dialog-avatar") {
    return renderPresenceAvatar({
      className,
      initials: dialog.initials,
      dialogId: dialog.id,
      avatarUrl: dialog.peerAvatarUrl,
      online: isDialogOnline(dialog),
      typing: isDialogTyping(dialog.id)
    });
  }

  function renderHighlightedText(value: string): ReactNode {
    if (!normalizedChatSearchQuery) {
      return value;
    }

    const source = value ?? "";
    if (!source) {
      return source;
    }

    const regex = new RegExp(`(${escapeRegExp(normalizedChatSearchQuery)})`, "ig");
    const parts = source.split(regex);

    return parts.map((part, index) =>
      part.toLowerCase() === normalizedChatSearchQuery ? (
        <mark key={`${part}-${index}`} className="message-search-highlight">
          {part}
        </mark>
      ) : (
        <span key={`${part}-${index}`}>{part}</span>
      )
    );
  }

  function renderMessageBody(message: ChatMessage) {
    const replyBlock = message.replyTo ? (
      <button
        type="button"
        className="message-reply-chip"
        onClick={(event) => {
          event.stopPropagation();
          revealMessage(message.replyTo?.id ?? "");
        }}
        aria-label={`Перейти к сообщению пользователя ${message.replyTo.author}`}
      >
        <strong>{renderHighlightedText(message.replyTo.author)}</strong>
        <span title={message.replyTo.text}>{renderHighlightedText(getReplyPreviewText(message.replyTo.text))}</span>
      </button>
    ) : null;

    if (message.kind === "text") {
      return (
        <>
          {replyBlock}
          <p>{renderHighlightedText(message.text)}</p>
        </>
      );
    }

    if (message.kind === "file") {
      if (message.mediaUrl && message.mimeType?.startsWith("image/")) {
        return (
          <>
            {replyBlock}
            <button
              type="button"
              className="message-image-button"
              onClick={(event) => {
                event.stopPropagation();
                handleOpenImage({
                  id: message.id,
                  url: message.mediaUrl as string,
                  title: message.fileName ?? "Фото"
                });
              }}
            >
              <img src={message.mediaUrl} alt={message.fileName ?? "Фото"} className="attached-image-preview" />
            </button>
          </>
        );
      }

      return (
        <>
          {replyBlock}
          <a
            className="telegram-file-card"
            href={message.mediaUrl ?? undefined}
            target="_blank"
            rel="noreferrer"
            download={isBrowserPreviewMimeType(message.mimeType) ? undefined : (message.fileName ?? "download")}
            onClick={(event) => event.stopPropagation()}
          >
            <span className="telegram-file-icon" aria-hidden="true">
              <span />
            </span>
            <span className="telegram-file-copy">
              <strong>{renderHighlightedText(message.fileName ?? "вложение")}</strong>
              <small>{formatBytes(message.fileSize)}</small>
            </span>
          </a>
        </>
      );
    }

    if (message.kind === "voice") {
      const fallbackDurationSec = voiceDurations[message.id] ?? message.durationSec;
      const voiceDurationSec = Math.max(0, fallbackDurationSec ?? 0);
      const progress = voiceProgress[message.id] ?? 0;
      const progressPercent = `${Math.round(clampProgress(progress) * 100)}%`;
      const isPlaying = playingVoiceId === message.id;
      const voiceElapsedSec = voiceDurationSec > 0 ? Math.min(voiceDurationSec, voiceDurationSec * clampProgress(progress)) : 0;
      const voiceTimeLabel = isPlaying || progress > 0
        ? `${formatPlaybackTime(voiceElapsedSec)} / ${formatPlaybackTime(voiceDurationSec || fallbackDurationSec)}`
        : formatDuration(fallbackDurationSec);
      const renderVoiceWaveBars = (prefix: string) => Array.from({ length: 42 }).map((_, index) => (
        <span
          key={`${prefix}-${index}`}
          style={{
            height: `${8 + ((message.id.charCodeAt(index % message.id.length) + index * 5) % 25)}px`
          }}
        />
      ));

      return (
        <>
          {replyBlock}
          <div className="voice-note-card">
            <button
              type="button"
              className="voice-play-button"
              onClick={(event) => handleInlineMediaToggle(message.id, fallbackDurationSec, event)}
              aria-label={isPlaying ? "Поставить голосовое на паузу" : "Воспроизвести голосовое"}
            >
              {isPlaying ? <IconPlayerPauseFilled size={16} /> : <IconPlayerPlayFilled size={16} />}
            </button>
            <span className="voice-note-main">
              <span
                className="voice-waveform"
                style={{ "--voice-progress": progressPercent } as CSSProperties}
                aria-hidden="true"
              >
                <span className="voice-wave-layer voice-wave-base">{renderVoiceWaveBars("base")}</span>
                <span className="voice-wave-layer voice-wave-fill">{renderVoiceWaveBars("fill")}</span>
              </span>
              <small>{voiceTimeLabel}</small>
            </span>
            {message.mediaUrl ? (
              <audio
                preload="metadata"
                src={message.mediaUrl}
                className="voice-player-hidden"
                onLoadedMetadata={(event) => handleVoiceLoadedMetadata(message.id, event)}
                onTimeUpdate={(event) => handleVoiceTimeUpdate(message.id, fallbackDurationSec, event)}
                onEnded={() => handleVoiceEnded(message.id)}
                onPause={(event) => {
                  if (!event.currentTarget.ended) {
                    setPlayingVoiceId((current) => (current === message.id ? null : current));
                  }
                }}
                onPlay={(event) => {
                  setPlayingVoiceId(message.id);
                  setVoiceProgressValue(message.id, getAudioProgress(event.currentTarget, fallbackDurationSec));
                }}
              />
            ) : null}
          </div>
        </>
      );
    }

    if (message.kind === "sticker") {
      const stickerSource = message.mediaUrl ?? (isImageSticker(message.text) ? message.text : null);
      return (
        <>
          {replyBlock}
          <div className="sticker-message" title={message.fileName ?? "Стикер"}>
            {stickerSource ? (
              <img src={stickerSource} alt={message.fileName ?? "Стикер"} className="sticker-image" />
            ) : (
              message.text
            )}
          </div>
        </>
      );
    }

    const videoFallbackDurationSec = videoNoteDurations[message.id] ?? message.durationSec;
    const videoProgressValue = videoNoteProgress[message.id] ?? 0;
    const videoDurationSec = Math.max(0, videoFallbackDurationSec ?? 0);
    const isVideoNotePlaying = playingVideoNoteId === message.id;
    const videoElapsedSec =
      videoProgressValue > 0
        ? Math.min(videoDurationSec, videoDurationSec * clampProgress(videoProgressValue))
        : isVideoNotePlaying
          ? 0
          : videoDurationSec;
    const videoProgressPercent = `${Math.round(clampProgress(videoProgressValue) * 100)}%`;

    return (
      <>
        {replyBlock}
        <div className="message-chip video-note">
          {message.mediaUrl ? (
            <button
              type="button"
              className="video-note-thumb"
              style={{ "--video-note-progress": videoProgressPercent } as CSSProperties}
              aria-label="Открыть кружок"
              onClick={(event) => handleOpenVideoNote(message, event)}
            >
              <video
                preload="metadata"
                src={message.mediaUrl}
                className="video-note-player"
                playsInline
                onLoadedMetadata={(event) => handleVideoNoteLoadedMetadata(message.id, event)}
                onTimeUpdate={(event) => handleVideoNoteTimeUpdate(message.id, videoFallbackDurationSec, event)}
                onEnded={() => handleVideoNoteEnded(message.id)}
                onPause={(event) => {
                  if (!event.currentTarget.ended) {
                    setPlayingVideoNoteId((current) => (current === message.id ? null : current));
                  }
                }}
                onPlay={(event) => {
                  setPlayingVideoNoteId(message.id);
                  setVideoNoteProgressValue(message.id, getVideoProgress(event.currentTarget, videoFallbackDurationSec));
                }}
              />
              <span className="video-note-play">
                {isVideoNotePlaying ? <IconPlayerPauseFilled size={16} /> : <IconPlayerPlayFilled size={16} />}
              </span>
              <span className="video-note-duration">{formatPlaybackTime(videoElapsedSec)}</span>
            </button>
          ) : (
            <span className="video-note-placeholder">{formatDuration(message.durationSec)}</span>
          )}
        </div>
      </>
    );
  }

  function renderMessageReactions(message: ChatMessage) {
    if (!message.reactions?.length) {
      return null;
    }

    return (
      <div className="message-reactions">
        {message.reactions.map((reaction) => (
          <button
            key={reaction.emoji}
            type="button"
            className={reaction.reactedByMe ? "active" : ""}
            onClick={(event) => {
              event.stopPropagation();
              void handleToggleReaction(message.id, reaction.emoji);
            }}
            aria-label={`Реакция ${reaction.emoji}`}
          >
            <span>{reaction.emoji}</span>
            <small>{reaction.count}</small>
          </button>
        ))}
      </div>
    );
  }

  const recordingNow = Date.now() + recordingTick;
  const liveVoiceDuration = Math.max(1, Math.floor((recordingNow - (voiceStartedAt ?? recordingNow)) / 1000));
  const liveVideoDuration = Math.max(1, Math.floor((recordingNow - (videoStartedAt ?? recordingNow)) / 1000));
  const liveCallDuration = Math.max(1, Math.floor((recordingNow - (activeCall?.startedAt ?? recordingNow)) / 1000));
  const liveVideoProgressPercent = `${Math.min(
    100,
    Math.round((liveVideoDuration / VIDEO_NOTE_SOFT_LIMIT_SECONDS) * 100)
  )}%`;
  const openedVideoNoteProgress = openedVideoNote ? clampProgress(videoNoteProgress[openedVideoNote.id] ?? 0) : 0;
  const openedVideoNoteDuration = openedVideoNote
    ? Math.max(0, videoNoteDurations[openedVideoNote.id] ?? openedVideoNote.durationSec ?? 0)
    : 0;
  const openedVideoNoteElapsed =
    openedVideoNoteDuration > 0 ? Math.min(openedVideoNoteDuration, openedVideoNoteDuration * openedVideoNoteProgress) : 0;
  const openedVideoNoteProgressPercent = `${Math.round(openedVideoNoteProgress * 100)}%`;
  const openedVideoNotePlaying = openedVideoNote ? playingVideoNoteId === openedVideoNote.id : false;
  const showDraftCounter = draft.length >= 1200;
  const spamSendBlocked = !editingMessageId && spamCooldownUntil > Date.now();
  const adminStats = adminOverview
    ? [
        { label: "Пользователи", value: adminOverview.users },
        { label: "С галочкой", value: adminOverview.verifiedUsers },
        { label: "В бане", value: adminOverview.bannedUsers },
        { label: "Группы", value: adminOverview.groups },
        { label: "Личные чаты", value: adminOverview.directChats },
        { label: "Сообщения", value: adminOverview.messages },
        { label: "Файлы", value: adminOverview.attachments }
      ]
    : [];

  return (
    <div className={`messenger-layout mobile-view-${mobileView}`}>
      <section className="dialog-column">
        <div className="dialogs-head">
          <div className="mobile-brand">
            {renderPresenceAvatar({
              className: "mobile-brand-avatar",
              initials: initials(user.displayName),
              dialogId: SELF_DIALOG_ID,
              online: true
            })}
            <h2>Psugram</h2>
          </div>
          <div className="dialogs-head-actions">
            <button
              className="icon-button create-chat-trigger"
              type="button"
              onClick={() => {
                void handleCreateChat();
                setMobileView("chats");
              }}
              aria-label="Создать чат"
            >
              <IconPlus size={20} stroke={2} aria-hidden="true" />
              <strong>Новый чат</strong>
            </button>
          </div>
        </div>

        <div className="mobile-panel mobile-contacts-panel">
          <div className="mobile-panel-head">
            <h2>Контакты</h2>
            <button className="icon-button" type="button" onClick={() => setMobileSearchOpen((prev) => !prev)}>
              <IconSearch size={20} stroke={1.8} />
            </button>
          </div>
          <label className="search-box mobile-panel-search">
            <input
              placeholder="Найти контакт"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <div className="mobile-contact-list">
            {dialogs
              .filter((item) => item.type === "private")
              .filter((item) => {
                const q = search.trim().toLowerCase();
                return !q || item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q);
              })
              .map((item) => (
                <Paper
                  key={item.id}
                  component="button"
                  withBorder={false}
                  radius="md"
                  className="dialog-item"
                  onClick={() => {
                    setSelectedDialogId(item.id);
                    setMobileView("chat");
                  }}
                >
                  {renderDialogPresenceAvatar(item)}
                  <span className="dialog-copy">
                    <span className="dialog-title-row">
                      <strong>{item.id === SELF_DIALOG_ID ? renderNameWithBadge(item.title, profileVerified) : item.title}</strong>
                    </span>
                  </span>
                </Paper>
              ))}
          </div>
        </div>

        <div className="mobile-panel mobile-settings-panel">
          <div className="mobile-panel-head">
            <h2>Настройки</h2>
          </div>
          <div className="mobile-settings-list">
            <div className="mobile-theme-switch">
              <button type="button" className={theme === "light" ? "active" : ""} onClick={() => setTheme("light")}>
                Светлая тема
              </button>
              <button type="button" className={theme === "dark" ? "active" : ""} onClick={() => setTheme("dark")}>
                Тёмная тема
              </button>
            </div>
            <button type="button" onClick={handleProfileSettings}>
              <strong>Профиль</strong>
              <span>Имя, ID, фото и студенческий</span>
            </button>
            {isSystemAdmin ? (
              <button type="button" onClick={openAdminPanel}>
                <strong>Админ-панель</strong>
                <span>Пользователи, группы и статистика</span>
              </button>
            ) : null}
            <button type="button" onClick={() => stickerInputRef.current?.click()}>
              <strong>Стикеры</strong>
              <span>Добавить свой PNG, WEBP или GIF</span>
            </button>
            <button type="button" className="danger" onClick={onLogout}>
              <strong>Выйти</strong>
              <span>Завершить текущую сессию</span>
            </button>
          </div>
        </div>

        <div className="mobile-panel mobile-profile-panel">
          <div className="mobile-profile-hero">
            {renderPresenceAvatar({
              className: "dialog-avatar self",
              initials: initials(user.displayName),
              dialogId: SELF_DIALOG_ID,
              online: true
            })}
            <h2>{renderNameWithBadge(user.displayName, profileVerified)}</h2>
            <p>{maskPhone(user.login)}</p>
          </div>
          <div className="mobile-profile-actions">
            <button type="button" onClick={() => avatarInputRef.current?.click()}>
              Сменить фото
            </button>
            <button type="button" onClick={handleRename}>
              Имя и ID
            </button>
            <button type="button" onClick={handleProfileSettings}>
              Настройки
            </button>
            {isSystemAdmin ? (
              <button type="button" onClick={openAdminPanel}>
                Админка
              </button>
            ) : null}
          </div>
        </div>

        <div className="desktop-create-button">
          <button
            className="icon-button"
            type="button"
            onClick={() => {
              void handleCreateChat();
            }}
            aria-label="Создать чат"
          >
            <IconPlus size={20} stroke={2} />
          </button>
        </div>

        <label className={`search-box chat-list-search ${mobileSearchOpen ? "mobile-open" : ""}`}>
          <input
            placeholder="Найти или начать беседу"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>

        <div className="folder-row" role="tablist" aria-label="Папки">
          {folders.map((folder) => (
            <button
              key={folder.id}
              type="button"
              className={activeFolderId === folder.id ? "active" : ""}
              onClick={() => setActiveFolderId(folder.id)}
            >
              {folder.name}
            </button>
          ))}
          <button type="button" className="folder-add" onClick={handleAddFolder} aria-label="Добавить папку">
            +
          </button>
        </div>

        <div className="dialog-list">
          {search.trim().length >= 2 ? (
            <div className="user-search-block">
              <span className="user-search-title">
                {userSearchLoading ? "Ищу людей..." : userSearchResults.length > 0 ? "Люди" : "Люди не найдены"}
              </span>
              {userSearchResults.map((result) => (
                <Paper
                  key={result.id}
                  component="button"
                  withBorder={false}
                  radius="md"
                  className="dialog-item user-search-result"
                  onClick={() => {
                    void handleOpenUserSearchResult(result);
                  }}
                >
                  {renderPresenceAvatar({
                    className: "dialog-avatar",
                    initials: initials(result.displayName),
                    dialogId: result.id,
                    avatarUrl: result.avatarUrl,
                    online: result.isOnline
                  })}
                  <span className="dialog-copy">
                    <span className="dialog-title-row">
                      <strong>{result.displayName}</strong>
                      <time>{result.tag}</time>
                    </span>
                    <span className="dialog-subtitle-row">
                      <small>{result.isOnline ? "онлайн" : "Открыть личный чат"}</small>
                    </span>
                  </span>
                </Paper>
              ))}
            </div>
          ) : null}

          {filteredDialogs.length === 0 ? (
            <p className="empty-list">
              {search.trim() ? "Чаты не найдены. Можно открыть нового человека выше." : "В этой папке пока нет чатов"}
            </p>
          ) : null}

          {filteredDialogs.map((item) => (
            <Paper
              key={item.id}
              component="button"
              withBorder={false}
              radius="md"
              className={`dialog-item ${selectedDialog?.id === item.id ? "active" : ""}`}
              onClick={() => {
                setSelectedDialogId(item.id);
                setMobileView("chat");
              }}
            >
              {renderDialogPresenceAvatar(item)}
              <span className="dialog-copy">
                <span className="dialog-title-row">
                  <strong>{item.id === SELF_DIALOG_ID ? renderNameWithBadge(item.title, profileVerified) : item.title}</strong>
                  <time>{item.lastTime}</time>
                </span>
                <span className="dialog-subtitle-row">
                  <small>{getDialogSubtitle(item)}</small>
                </span>
              </span>
              {item.unread > 0 ? (
                <Badge className="dialog-unread" color="psuBlue" variant="filled" size="sm">
                  {item.unread}
                </Badge>
              ) : null}
            </Paper>
          ))}
        </div>

        <div className="current-user-panel">
          <button
            className="current-user-box"
            type="button"
            onClick={() => {
              setSelectedDialogId(SELF_DIALOG_ID);
              setMobileView("chat");
            }}
          >
            {renderPresenceAvatar({
              className: "dialog-avatar self",
              initials: initials(user.displayName),
              dialogId: SELF_DIALOG_ID,
              online: true
            })}
            <span>
              <strong>{renderNameWithBadge(user.displayName, profileVerified)}</strong>
              <small>{maskPhone(user.login)}</small>
            </span>
          </button>
          <div className="current-user-actions">
            <button type="button" className="icon-button" aria-label="Редактировать профиль" onClick={handleRename}>
              <IconPencil size={19} stroke={1.8} />
            </button>
            <button type="button" className="icon-button" aria-label="Настройки профиля" onClick={handleProfileSettings}>
              <IconSettings size={19} stroke={1.8} />
            </button>
            {isSystemAdmin ? (
              <button type="button" className="icon-button" aria-label="Админ-панель" onClick={openAdminPanel}>
                <IconShieldCheck size={19} stroke={1.8} />
              </button>
            ) : null}
          </div>
        </div>

        <nav className="mobile-tabbar" aria-label="Основные разделы">
          <button
            type="button"
            className={mobileView === "chats" || mobileView === "chat" ? "active" : ""}
            onClick={() => setMobileView("chats")}
          >
            <IconMessageCircle2 size={20} stroke={1.8} />
            Чаты
          </button>
          <button
            type="button"
            className={mobileView === "contacts" ? "active" : ""}
            onClick={() => setMobileView("contacts")}
          >
            <IconUsers size={20} stroke={1.8} />
            Контакты
          </button>
          <button
            type="button"
            className={mobileView === "settings" ? "active" : ""}
            onClick={() => setMobileView("settings")}
          >
            <IconSettings size={20} stroke={1.8} />
            Настройки
          </button>
          <button
            type="button"
            className={mobileView === "profile" ? "active" : ""}
            onClick={() => setMobileView("profile")}
          >
            <IconUserCircle size={20} stroke={1.8} />
            Профиль
          </button>
        </nav>
      </section>

      <section className="chat-composite">
        <main className={`chat-column ${recordingVideoNote ? "recording-mode" : ""}`}>
          {activeCall ? (
            <div className="call-overlay" role="status" aria-live="polite">
              <div
                className="call-card"
                onClick={() => {
                  void remoteCallAudioRef.current?.play().catch(() => undefined);
                }}
              >
                <p className="call-status">
                  {activeCall.status === "incoming"
                    ? "Входящий звонок"
                    : activeCall.status === "ringing"
                      ? "Вызов..."
                      : activeCall.status === "connecting"
                        ? "Подключение..."
                        : "Звонок активен"}
                </p>
                <h4>{activeCall.peerTitle}</h4>
                <strong>{formatDuration(liveCallDuration)}</strong>
                <div className="call-actions">
                  {activeCall.status === "incoming" ? (
                    <button
                      type="button"
                      className="theme-toggle"
                      onClick={() => {
                        void handleAcceptIncomingCall();
                      }}
                    >
                      Принять
                    </button>
                  ) : (
                    <button type="button" className="theme-toggle" onClick={handleToggleCallMute}>
                      {activeCall.muted ? "Включить микрофон" : "Выключить микрофон"}
                    </button>
                  )}
                  <button type="button" className="danger-toggle" onClick={handleEndCall}>
                    {activeCall.status === "incoming" ? "Отклонить" : "Завершить звонок"}
                  </button>
                </div>
              </div>
              <audio ref={remoteCallAudioRef} autoPlay playsInline />
            </div>
          ) : null}

          {recordingVideoNote ? (
            <div className="circle-record-overlay" role="status" aria-live="polite">
              <div className="circle-record-card">
                <div
                  className="circle-preview-shell"
                  style={{ "--video-note-progress": liveVideoProgressPercent } as CSSProperties}
                >
                  <video
                    ref={circlePreviewRef}
                    className="circle-preview-video"
                    autoPlay
                    muted
                    playsInline
                  />
                  <span className="circle-live-badge">REC</span>
                </div>
                <p>Запись кружка</p>
                <strong>{formatDuration(liveVideoDuration)}</strong>
                <div className="circle-record-actions">
                  <button
                    type="button"
                    className="circle-cancel-button"
                    onClick={() => stopVideoNoteRecording(false)}
                    aria-label="Отменить кружок"
                  >
                    <IconX size={18} stroke={2} />
                    Отменить
                  </button>
                  <button
                    type="button"
                    className="circle-stop-button"
                    onClick={() => {
                      void handleVideoNoteToggle();
                    }}
                    aria-label="Остановить и отправить кружок"
                  >
                    <IconSend size={18} stroke={2} />
                    Отправить
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          <header className="chat-head">
            <button type="button" className="mobile-chat-back" onClick={() => setMobileView("chats")} aria-label="Назад к чатам">
              <IconArrowLeft size={22} stroke={1.9} />
            </button>
            <button type="button" className="chat-title-button" onClick={handleOpenChatProfile}>
              {selectedDialog
                ? renderDialogPresenceAvatar(selectedDialog, "chat-head-avatar")
                : renderPresenceAvatar({
                    className: "chat-head-avatar",
                    initials: initials(user.displayName),
                    dialogId: SELF_DIALOG_ID,
                    online: true
                  })}
              <span className="chat-title-copy">
              <h3>
                {selectedDialog?.id === SELF_DIALOG_ID
                  ? renderNameWithBadge(selectedDialog?.title ?? "Чат", profileVerified)
                  : selectedDialog?.title ?? "Чат"}
              </h3>
              <p className={selectedDialog && isDialogTyping(selectedDialog.id) ? "typing-status-text" : ""}>
                {getSelectedDialogStatus()}
              </p>
              </span>
            </button>

            <div className="chat-head-actions">
              <button
                type="button"
                className="icon-button"
                aria-label="Звонок"
                onClick={() => {
                  void handleStartCall();
                }}
              >
                <IconPhone size={20} stroke={1.8} />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Поиск"
                onClick={handleOpenChatSearch}
              >
                <IconSearch size={20} stroke={1.8} />
              </button>
              <button
                type="button"
                className={`icon-button pinned-list-toggle ${pinnedViewOpen ? "active" : ""}`}
                aria-label="Закреплённые сообщения"
                onClick={() => setPinnedViewOpen((prev) => !prev)}
                disabled={pinnedMessages.length === 0}
                title="Закреплённые сообщения"
              >
                <IconPinned size={20} stroke={1.8} />
              </button>
            </div>
          </header>

          {chatSearchOpen ? (
            <div className="chat-search-panel">
              <input
                ref={chatSearchInputRef}
                type="text"
                value={chatSearchQuery}
                onChange={(event) => setChatSearchQuery(event.target.value)}
                placeholder="Поиск по сообщениям"
              />
              <span className="chat-search-counter">
                {chatSearchMatches.length === 0
                  ? "0"
                  : `${chatSearchIndex + 1}/${chatSearchMatches.length}`}
              </span>
              <div className="chat-search-actions">
                <button type="button" onClick={() => handleNextSearchResult(-1)} disabled={chatSearchMatches.length === 0}>
                  ↑
                </button>
                <button type="button" onClick={() => handleNextSearchResult(1)} disabled={chatSearchMatches.length === 0}>
                  ↓
                </button>
                <button type="button" onClick={handleOpenChatSearch}>
                  ✕
                </button>
              </div>
            </div>
          ) : null}

          {uiHint ? <div className="ui-hint">{uiHint}</div> : null}

          {activePinnedMessage && !pinnedViewOpen ? (
            <button type="button" className="pinned-strip" onClick={() => revealMessage(activePinnedMessage.id)}>
              <span className="pinned-strip-line" aria-hidden="true" />
              <span className="pinned-strip-copy">
                <strong>Закреплённое сообщение</strong>
                <small>{getDialogSubtitleFromMessage(activePinnedMessage)}</small>
              </span>
              <span className="pinned-strip-count">{pinnedMessages.length}</span>
            </button>
          ) : null}

          <div
            className={`chat-stream ${draggingFile ? "dragging-file" : ""}`}
            onWheel={handleChatWheel}
            onDragEnter={handleChatDragEnter}
            onDragOver={handleChatDragOver}
            onDragLeave={handleChatDragLeave}
            onDrop={(event) => {
              void handleChatDrop(event);
            }}
          >
            {draggingFile ? (
              <div className="chat-drop-overlay" aria-live="polite">
                <div className="chat-drop-target">
                  <IconPaperclip size={28} stroke={1.8} />
                  <strong>Отпусти файл</strong>
                  <span>Он сразу прикрепится в этот чат</span>
                </div>
              </div>
            ) : null}
            <div
              ref={messageListRef}
              className={`message-list ${pinnedViewOpen ? "pinned-mode" : ""}`}
              onScroll={handleMessageListScroll}
            >
              {pinnedViewOpen ? (
                <div className="pinned-message-view">
                  <div className="pinned-view-head">
                    <div>
                      <strong>Закреплённые</strong>
                      <span>{pinnedMessages.length} сообщений</span>
                    </div>
                    <button type="button" onClick={() => setPinnedViewOpen(false)}>
                      К чату
                    </button>
                  </div>

                  {pinnedMessages.map((message) => (
                    <article
                      key={message.id}
                      className={`message-bubble pinned-preview ${message.mine ? "mine" : ""} ${message.replyTo ? "has-reply" : ""} ${selectedMessageId === message.id ? "selected" : ""} ${message.kind === "video_note" ? "video-note-message" : ""} ${message.kind === "sticker" ? "sticker-bubble" : ""} ${message.kind === "file" && message.mimeType?.startsWith("image/") ? "image-message" : ""}`}
                      onClick={() => revealMessage(message.id)}
                      onContextMenu={(event) => handleMessageContextMenu(event, message)}
                    >
                      <div className="pinned-preview-meta">
                        <span>📌 {message.author}</span>
                        <time>{message.time}</time>
                      </div>
                      {renderMessageBody(message)}
                      {renderMessageReactions(message)}
                    </article>
                  ))}
                </div>
              ) : (
                <>
                  {selectedMessages.length === 0 ? (
                    <div className="chat-empty-state">
                      <strong>{selectedDialog?.type === "group" ? "Группа готова" : "Диалог готов"}</strong>
                      <span>
                        {selectedDialog?.type === "group"
                          ? "Напишите первое сообщение, отправьте файл, голосовое или кружок."
                          : "Начните переписку сообщением, голосовым или файлом."}
                      </span>
                    </div>
                  ) : null}
                  {selectedMessages.map((message, index) => {
                    const dateKey = messageDateKey(message);
                    const previousMessage = selectedMessages[index - 1] ?? null;
                    const showDateSeparator = !previousMessage || messageDateKey(previousMessage) !== dateKey;

                    return (
                      <Fragment key={message.id}>
                        {showDateSeparator ? (
                          <div className="chat-day-separator">{formatMessageDateLabel(dateKey)}</div>
                        ) : null}
                        <article
                          ref={(node) => {
                            messageRefs.current[message.id] = node;
                          }}
                          className={`message-bubble ${message.mine ? "mine" : ""} ${message.replyTo ? "has-reply" : ""} ${selectedMessageId === message.id ? "selected" : ""} ${activeSearchMessageId === message.id ? "search-match-active" : ""} ${message.pinned ? "pinned" : ""} ${message.kind === "video_note" ? "video-note-message" : ""} ${message.kind === "sticker" ? "sticker-bubble" : ""} ${message.kind === "file" && message.mimeType?.startsWith("image/") ? "image-message" : ""}`}
                          onContextMenu={(event) => handleMessageContextMenu(event, message)}
                          onClick={() => setSelectedMessageId((current) => (current === message.id ? null : message.id))}
                        >
                          {message.pinned ? <span className="message-pin-mark" title="Закреплено">📌</span> : null}
                          {!message.mine && selectedDialog?.type === "group" ? (
                            <span className="message-author">{message.author}</span>
                          ) : null}
                          {renderMessageBody(message)}
                          {renderMessageReactions(message)}
                          <footer>
                            <time>{message.time}</time>
                            {message.mine ? (
                              <span className="message-status" title="Доставлено">
                                <IconChecks size={15} stroke={2.2} />
                              </span>
                            ) : null}
                          </footer>
                        </article>
                      </Fragment>
                    );
                  })}
                </>
              )}
            </div>

            {showScrollDown && !pinnedViewOpen ? (
              <button
                type="button"
                className="scroll-down-button"
                onClick={() => scrollMessagesToBottom()}
                aria-label="Вниз"
              >
                <IconArrowDown size={18} stroke={2.2} />
              </button>
            ) : null}

            {selectedMessage && !pinnedViewOpen && !messageContextMenu ? (
              <div className="selected-message-bar">
                <div className="selected-message-copy">
                  <strong>{selectedMessage.author}</strong>
                  <span>{getDialogSubtitleFromMessage(selectedMessage)}</span>
                </div>
                <div className="selected-message-actions">
                  <button type="button" onClick={() => handleStartReply(selectedMessage)} aria-label="Ответить">
                    <IconCornerUpLeft size={18} stroke={2} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyMessageText(selectedMessage)}
                    disabled={!selectedMessage.text.trim()}
                    aria-label="Копировать"
                  >
                    <IconCopy size={18} stroke={2} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void handleTogglePin(selectedMessage);
                    }}
                    aria-label={selectedMessage.pinned ? "Открепить" : "Закрепить"}
                  >
                    <IconPinned size={18} stroke={2} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartEdit(selectedMessage)}
                    disabled={!selectedMessage.mine || selectedMessage.kind !== "text"}
                    aria-label="Изменить"
                  >
                    <IconPencil size={18} stroke={2} />
                  </button>
                  <button type="button" onClick={() => handleOpenForward(selectedMessage)} aria-label="Переслать">
                    <IconShare3 size={18} stroke={2} />
                  </button>
                  {selectedMessage.mine ? (
                    <button
                      type="button"
                      className="danger"
                      onClick={() => {
                        void handleDeleteMessage(selectedMessage.id);
                      }}
                      aria-label="Удалить"
                    >
                      <IconTrash size={18} stroke={2} />
                    </button>
                  ) : null}
                  <button type="button" onClick={() => setSelectedMessageId(null)} aria-label="Снять выбор">
                    <IconX size={18} stroke={2} />
                  </button>
                </div>
              </div>
            ) : null}

            {getSelectedTypingLabel() ? (
              <div className="typing-compose-bar" aria-live="polite">
                <span className="typing-mini-dots" aria-hidden="true"><i /><i /><i /></span>
                <strong>{getSelectedTypingLabel()}</strong>
              </div>
            ) : null}

            <form className="composer" onSubmit={handleSend}>
              {replyDraft || editingMessageId ? (
                <div className="composer-context-bar">
                  <div className="composer-context-copy">
                    <strong>{editingMessageId ? "Редактирование" : `Ответ: ${replyDraft?.author ?? ""}`}</strong>
                    <span>{editingMessageId ? "Изменяешь выбранное сообщение" : replyDraft?.text}</span>
                  </div>
                  <button
                    type="button"
                    className="composer-context-close"
                    onClick={() => {
                      setReplyDraft(null);
                      setEditingMessageId(null);
                      setSelectedMessageId(null);
                      setDraft("");
                    }}
                  >
                    ✕
                  </button>
                </div>
              ) : null}

              <div className="compose-tools">
                <button type="button" aria-label="Эмодзи" onClick={handleEmojiToggle}>
                  <IconMoodSmile size={20} stroke={1.8} />
                </button>
                <button type="button" aria-label="Файл" onClick={handleFileButtonClick}>
                  <IconPaperclip size={20} stroke={1.8} />
                </button>
                <button
                  type="button"
                  aria-label={recordingVoice ? "Остановить и отправить голосовое" : "Голос"}
                  className={recordingVoice ? "recording" : ""}
                  onClick={() => {
                    void handleVoiceToggle();
                  }}
                  disabled={recordingVideoNote}
                >
                  {recordingVoice ? "⏹" : <IconMicrophone size={20} stroke={1.8} />}
                </button>
                <button
                  type="button"
                  aria-label={recordingVideoNote ? "Остановить и отправить кружок" : "Кружок"}
                  className={recordingVideoNote ? "recording" : ""}
                  onClick={() => {
                    void handleVideoNoteToggle();
                  }}
                  disabled={recordingVoice}
                >
                  {recordingVideoNote ? <IconSquareRoundedFilled size={16} /> : <IconVideo size={20} stroke={1.8} />}
                </button>
              </div>

              <div className="composer-field" ref={composerFieldRef}>
                {showEmojiPicker ? (
                  <div className="emoji-picker-popover">
                    <p className="emoji-section-title">Эмодзи</p>
                    <EmojiPicker emojis={EMOJI_SET} onSelect={handleEmojiSelect} />
                    <p className="emoji-section-title">Стикеры</p>
                    <div className="sticker-pack-tabs" role="tablist" aria-label="Наборы стикеров">
                      {recentStickers.length > 0 ? (
                        <button
                          type="button"
                          className={activeStickerPackId === "recent" ? "active" : ""}
                          onClick={() => setActiveStickerPackId("recent")}
                          aria-label="Недавние стикеры"
                        >
                          🕘
                        </button>
                      ) : null}
                      {STICKER_PACKS.map((pack) => (
                        <button
                          key={pack.id}
                          type="button"
                          className={activeStickerPackId === pack.id ? "active" : ""}
                          onClick={() => setActiveStickerPackId(pack.id)}
                          aria-label={pack.title}
                        >
                          {pack.icon}
                        </button>
                      ))}
                      <button
                        type="button"
                        className={activeStickerPackId === "custom" ? "active" : ""}
                        onClick={() => setActiveStickerPackId("custom")}
                        aria-label="Мои стикеры"
                      >
                        ＋
                      </button>
                    </div>
                    <input
                      className="sticker-search-input"
                      type="text"
                      value={stickerSearch}
                      onChange={(event) => setStickerSearch(event.target.value)}
                      placeholder="Найти стикер"
                    />
                    {activeStickerPackId === "custom" ? (
                      <button type="button" className="sticker-add-button" onClick={() => stickerInputRef.current?.click()}>
                        ＋ Добавить стикер
                      </button>
                    ) : null}
                    <div className="sticker-grid">
                      {displayedStickerItems.map((sticker) => (
                        <button
                          key={sticker.key}
                          type="button"
                          className="sticker-button"
                          title={sticker.title}
                          onClick={() => {
                            void handleStickerSelect(sticker);
                          }}
                        >
                          {isImageSticker(sticker.symbol) ? (
                            <img src={sticker.symbol} alt={sticker.title} className="sticker-thumb" />
                          ) : (
                            sticker.symbol
                          )}
                        </button>
                      ))}
                    </div>
                    {displayedStickerItems.length === 0 && stickerSearch.trim() ? (
                      <p className="sticker-empty">Ничего не найдено</p>
                    ) : null}
                    {activeStickerPackId === "recent" && recentStickers.length === 0 && !stickerSearch.trim() ? (
                      <p className="sticker-empty">Недавних стикеров пока нет</p>
                    ) : null}
                    {activeStickerPackId === "custom" && customStickers.length === 0 && !stickerSearch.trim() ? (
                      <p className="sticker-empty">Добавь PNG, JPG, WEBP или GIF</p>
                    ) : null}
                  </div>
                ) : null}

                <textarea
                  ref={draftInputRef}
                  value={draft}
                  onChange={(event) => handleDraftChange(event.target.value)}
                  onKeyDown={handleDraftKeyDown}
                  placeholder={editingMessageId ? "Изменить сообщение..." : "Сообщение..."}
                  maxLength={1500}
                  rows={1}
                />
                {showDraftCounter ? (
                  <span className={`draft-counter ${draft.length > 1450 ? "limit" : ""}`}>{draft.length}/1500</span>
                ) : null}
              </div>

              <button className="send-button" type="submit" disabled={!draft.trim() || spamSendBlocked}>
                <IconSend size={18} stroke={2} />
                <span>{editingMessageId ? "Сохранить" : "Отправить"}</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden-file-input"
                onChange={handleFileSelected}
              />
            </form>
          </div>

          {(recordingVoice || recordingVideoNote) && (
            <div className="recording-status-bar" role="status" aria-live="polite">
              <span>
                {recordingVoice
                  ? `Запись голосового: ${formatDuration(liveVoiceDuration)}`
                  : `Запись кружка: ${formatDuration(liveVideoDuration)}`}
              </span>
              <div className="recording-status-actions">
                <button
                  type="button"
                  className="recording-cancel-button"
                  onClick={() => {
                    if (recordingVoice) {
                      stopVoiceRecording(false);
                      return;
                    }
                    stopVideoNoteRecording(false);
                  }}
                >
                  Отменить
                </button>
                <button
                  type="button"
                  className="recording-send-button"
                  onClick={() => {
                    if (recordingVoice) {
                      stopVoiceRecording(true);
                      return;
                    }
                    stopVideoNoteRecording(true);
                  }}
                >
                  Отправить
                </button>
              </div>
            </div>
          )}

          {openedImage ? (
            <div className="media-modal-backdrop" onClick={() => setOpenedImage(null)}>
              {chatImageItems.length > 1 ? (
                <button
                  type="button"
                  className="media-modal-arrow prev"
                  onClick={(event) => {
                    event.stopPropagation();
                    handleNavigateImage(-1);
                  }}
                  aria-label="Предыдущее фото"
                >
                  ‹
                </button>
              ) : null}
              <img
                src={openedImage.url}
                alt={openedImage.title}
                className="media-modal-image"
                onClick={(event) => event.stopPropagation()}
              />
              {chatImageItems.length > 1 ? (
                <button
                  type="button"
                  className="media-modal-arrow next"
                  onClick={(event) => {
                    event.stopPropagation();
                    handleNavigateImage(1);
                  }}
                  aria-label="Следующее фото"
                >
                  ›
                </button>
              ) : null}
              <p className="video-modal-duration">{openedImage.title}</p>
            </div>
          ) : null}

          {openedVideoNote ? (
            <div className="video-modal-backdrop video-note-modal" onClick={handleCloseVideoNote}>
              <button type="button" className="video-modal-close" onClick={handleCloseVideoNote} aria-label="Закрыть кружок">
                <IconX size={22} stroke={2} />
              </button>
              <div
                className={`video-modal-circle-wrap ${openedVideoNotePlaying ? "" : "paused"}`}
                style={{ "--video-note-progress": openedVideoNoteProgressPercent } as CSSProperties}
                onClick={(event) => event.stopPropagation()}
              >
                <video
                  ref={openedVideoNotePlayerRef}
                  autoPlay
                  playsInline
                  src={openedVideoNote.url}
                  className="video-modal-player video-modal-player-circle"
                  onLoadedMetadata={(event) => handleVideoNoteLoadedMetadata(openedVideoNote.id, event)}
                  onTimeUpdate={(event) => handleVideoNoteTimeUpdate(openedVideoNote.id, openedVideoNote.durationSec, event)}
                  onEnded={() => handleVideoNoteEnded(openedVideoNote.id)}
                  onPause={(event) => {
                    if (!event.currentTarget.ended) {
                      setPlayingVideoNoteId((current) => (current === openedVideoNote.id ? null : current));
                    }
                  }}
                  onPlay={(event) => {
                    setPlayingVideoNoteId(openedVideoNote.id);
                    setVideoNoteProgressValue(openedVideoNote.id, getVideoProgress(event.currentTarget, openedVideoNote.durationSec));
                  }}
                />
                <button
                  type="button"
                  className="video-modal-toggle"
                  onClick={handleToggleOpenedVideoNote}
                  aria-label={openedVideoNotePlaying ? "Пауза" : "Воспроизвести"}
                >
                  {openedVideoNotePlaying ? <IconPlayerPauseFilled size={28} /> : <IconPlayerPlayFilled size={28} />}
                </button>
              </div>
              <p className="video-modal-duration">
                {formatPlaybackTime(openedVideoNoteElapsed)} / {formatPlaybackTime(openedVideoNoteDuration || openedVideoNote.durationSec)}
              </p>
            </div>
          ) : null}

          {messageContextMenu && contextMenuMessage ? (
            <div
              className="message-context-menu"
              style={{
                left: Math.max(8, Math.min(messageContextMenu.x, window.innerWidth - 334)),
                top: Math.max(8, Math.min(messageContextMenu.y, window.innerHeight - 390))
              }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="context-reaction-row" aria-label="Быстрые реакции">
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className="context-reaction-button"
                    onClick={() => {
                      void handleToggleReaction(contextMenuMessage.id, emoji);
                    }}
                    aria-label={`Поставить реакцию ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => handleStartReply(contextMenuMessage)}>
                Ответить
              </button>
              <button type="button" onClick={() => void handleCopyMessageText(contextMenuMessage)}>
                Копировать текст
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleTogglePin(contextMenuMessage);
                }}
              >
                {contextMenuMessage.pinned ? "Открепить" : "Закрепить"}
              </button>
              <button
                type="button"
                onClick={() => handleStartEdit(contextMenuMessage)}
                disabled={!contextMenuMessage.mine || contextMenuMessage.kind !== "text"}
              >
                Изменить
              </button>
              <button type="button" onClick={() => handleOpenForward(contextMenuMessage)}>
                Переслать
              </button>
              {!contextMenuMessage.mine ? (
                <button type="button" className="danger" onClick={() => void handleReportMessage(contextMenuMessage)}>
                  Жалоба
                </button>
              ) : null}
              {contextMenuMessage.mine ? (
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    void handleDeleteMessage(contextMenuMessage.id);
                  }}
                >
                  Удалить
                </button>
              ) : null}
            </div>
          ) : null}
        </main>

      </section>

      <Modal
        opened={createChatOpen}
        onClose={() => setCreateChatOpen(false)}
        title="Новый чат"
        centered
        radius="md"
        size={560}
        overlayProps={{ backgroundOpacity: 0.62, blur: 10 }}
        classNames={{ content: "mantine-chat-modal", header: "mantine-chat-modal-head" }}
      >
        <form className="create-chat-card mantine-create-chat-card" onSubmit={handleSubmitCreateChat}>
          <SegmentedControl
            fullWidth
            radius="md"
            value={createChatMode}
            onChange={(value) => {
              const nextMode = value as CreateChatMode;
              setCreateChatMode(nextMode);
              if (nextMode === "DIRECT") {
                setCreateChatTitle("");
                return;
              }
              setCreateChatUserQuery("");
              setCreateChatUserResults([]);
            }}
            data={[
              { label: "Чат", value: "DIRECT" },
              { label: "Группа", value: "GROUP" }
            ]}
          />

          {createChatMode === "DIRECT" ? (
            <Stack gap="sm">
              <TextInput
                autoFocus
                label="Найти человека"
                leftSection={<IconSearch size={16} stroke={1.8} />}
                value={createChatUserQuery}
                onChange={(event) => setCreateChatUserQuery(event.currentTarget.value)}
                placeholder="Имя или @id пользователя"
                maxLength={40}
                radius="md"
              />

              <Paper className="create-chat-user-list mantine-create-chat-user-list" withBorder radius="md">
                <Group justify="space-between" px="xs" py={6}>
                  <Text size="xs" c="dimmed" fw={700}>
                    {createChatUserLoading
                      ? "Ищу..."
                      : createChatUserQuery.trim().replace(/^@+/, "").length < 2
                        ? "Введите минимум 2 символа"
                        : createChatUserResults.length > 0
                          ? "Люди"
                          : "Никого не нашёл"}
                  </Text>
                  {createChatUserResults.length > 0 ? (
                    <Badge variant="light" color="psuBlue" size="sm">{createChatUserResults.length}</Badge>
                  ) : null}
                </Group>
                <ScrollArea.Autosize mah={300} offsetScrollbars>
                  <Stack gap={4}>
                    {createChatUserResults.map((result) => (
                      <Button
                        key={result.id}
                        type="button"
                        className="create-chat-user-row mantine-create-chat-user-row"
                        variant="subtle"
                        color="gray"
                        justify="space-between"
                        fullWidth
                        radius="md"
                        loading={createChatUserOpeningId === result.id}
                        onClick={() => {
                          void handleOpenCreateChatUser(result);
                        }}
                        leftSection={renderPresenceAvatar({
                          className: "dialog-avatar",
                          initials: initials(result.displayName),
                          dialogId: result.id,
                          avatarUrl: result.avatarUrl,
                          online: result.isOnline
                        })}
                        rightSection={<Text size="xs" c="psuBlue.3" fw={800}>Открыть</Text>}
                      >
                        <Stack gap={1} align="flex-start" className="create-chat-user-copy">
                          <Text size="sm" fw={800} truncate="end">
                            {result.displayName}
                          </Text>
                          <Text size="xs" c="dimmed" truncate="end">
                            {result.tag} · {result.isOnline ? "онлайн" : "не в сети"}
                          </Text>
                        </Stack>
                      </Button>
                    ))}
                  </Stack>
                </ScrollArea.Autosize>
              </Paper>
            </Stack>
          ) : (
            <TextInput
              autoFocus
              label="Название группы"
              value={createChatTitle}
              onChange={(event) => setCreateChatTitle(event.currentTarget.value)}
              placeholder="Например: ПГУ 2 курс"
              maxLength={40}
              radius="md"
            />
          )}

          <Group className="create-chat-folder-row" gap="sm">
            <Select
              className="create-chat-folder-select"
              label="Папка"
              value={createChatFolderId}
              onChange={(value) => setCreateChatFolderId(value ?? "personal")}
              data={folders.map((folder) => ({
                value: folder.id,
                label: folder.name
              }))}
              radius="md"
            />
            <Button
              type="button"
              variant="light"
              radius="md"
              leftSection={<IconPlus size={16} stroke={2} />}
              onClick={handleCreateChatFolder}
            >
              Новая папка
            </Button>
          </Group>

          <Group justify="space-between" gap="sm">
            <Button type="button" variant="default" radius="md" onClick={() => setCreateChatOpen(false)}>
              Отмена
            </Button>
            {createChatMode === "GROUP" ? (
              <Button type="submit" radius="md" loading={createChatSubmitting} disabled={createChatTitle.trim().length < 2}>
                Создать
              </Button>
            ) : (
              <Button
                type="submit"
                variant="light"
                radius="md"
                loading={createChatSubmitting}
                disabled={normalizeUserSearchQuery(createChatUserQuery).length < 2}
              >
                Открыть по ID
              </Button>
            )}
          </Group>
        </form>
      </Modal>

      <Modal
        opened={folderPanelOpen}
        onClose={() => setFolderPanelOpen(false)}
        title="Папки чатов"
        centered
        radius="md"
        size={560}
        overlayProps={{ backgroundOpacity: 0.62, blur: 10 }}
        classNames={{ content: "mantine-chat-modal", header: "mantine-chat-modal-head" }}
      >
        <form className="create-chat-card folder-panel-card" onSubmit={handleSubmitFolderPanel}>
          <Paper className="folder-manager-list" withBorder radius="md">
            <Group justify="space-between" px="xs" py={6}>
              <Text size="xs" c="dimmed" fw={700}>
                Все папки
              </Text>
              <Badge variant="light" color="psuBlue" size="sm">{folders.length}</Badge>
            </Group>
            <Stack gap={6}>
              {folders.map((folder) => (
                <Button
                  key={folder.id}
                  type="button"
                  variant={activeFolderId === folder.id ? "light" : "subtle"}
                  color={activeFolderId === folder.id ? "psuBlue" : "gray"}
                  justify="space-between"
                  fullWidth
                  radius="md"
                  onClick={() => setActiveFolderId(folder.id)}
                  rightSection={activeFolderId === folder.id ? <Badge size="xs" color="psuBlue">активна</Badge> : null}
                >
                  {folder.name}
                </Button>
              ))}
            </Stack>
          </Paper>

          <Group className="create-chat-folder-row" gap="sm">
            <TextInput
              className="create-chat-folder-select"
              label="Новая папка"
              value={folderDraftName}
              onChange={(event) => setFolderDraftName(event.currentTarget.value)}
              placeholder="Например: Проект"
              maxLength={20}
              radius="md"
            />
            <Button type="submit" radius="md" leftSection={<IconPlus size={16} stroke={2} />}>
              Создать
            </Button>
          </Group>

          <Group justify="space-between" gap="sm">
            <Button type="button" variant="default" radius="md" onClick={() => setFolderPanelOpen(false)}>
              Закрыть
            </Button>
            <Button
              type="button"
              variant="light"
              radius="md"
              onClick={() => {
                setCreateChatFolderId(activeFolderId);
                setFolderPanelOpen(false);
                void handleCreateChat();
              }}
            >
              Новый чат тут
            </Button>
          </Group>
        </form>
      </Modal>

      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        className="hidden-file-input"
        onChange={handleAvatarSelected}
      />

      <input
        ref={stickerInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden-file-input"
        onChange={handleCustomStickerSelected}
      />

      {chatProfileOpen && selectedDialog ? (
        <div className="chat-profile-backdrop" onClick={() => setChatProfileOpen(false)}>
          <section className="chat-profile-sheet" onClick={(event) => event.stopPropagation()}>
            <div className="chat-profile-top">
              <button
                type="button"
                className="icon-button"
                onClick={() => setChatProfileOpen(false)}
                aria-label="Закрыть профиль"
              >
                ✕
              </button>
            </div>

            <div className="chat-profile-hero">
              {renderDialogPresenceAvatar(selectedDialog, "chat-profile-avatar")}
              <h4>
                {selectedDialog.id === SELF_DIALOG_ID
                  ? renderNameWithBadge(selectedDialog.title, profileVerified)
                  : selectedDialog.title}
              </h4>
              <p className={isDialogTyping(selectedDialog.id) ? "typing-status-text" : ""}>
                {getSelectedDialogStatus()}
              </p>
            </div>

            <div className="chat-profile-actions">
              <button type="button" onClick={() => setChatProfileOpen(false)}>
                <span>●</span>
                Чат
              </button>
              <button
                type="button"
                onClick={() => {
                  setChatProfileOpen(false);
                  void handleStartCall();
                }}
              >
                <span>☎</span>
                Звонок
              </button>
              <button type="button" onClick={() => setChatProfileMoreOpen((prev) => !prev)}>
                <span>•••</span>
                Ещё
              </button>
            </div>

            {chatProfileMoreOpen ? (
              <div className="chat-profile-more-menu">
                {selectedDialog.type === "group" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleOpenGroupPanel("add")}
                      disabled={!canManageSelectedGroup}
                    >
                      Добавить участника
                    </button>
                    <button type="button" onClick={() => handleOpenGroupPanel("members")}>
                      Участники
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
                >
                  {theme === "dark" ? "Светлая тема" : "Тёмная тема"}
                </button>
                {selectedDialog.type !== "group" || canManageSelectedGroup ? (
                  <button
                    type="button"
                    className="danger"
                    onClick={() => {
                      void handleDeleteSelectedChat();
                    }}
                    disabled={selectedDialog.id === SELF_DIALOG_ID}
                  >
                    {selectedDialog.type === "group" ? "Удалить группу" : "Удалить чат"}
                  </button>
                ) : (
                  <span className="chat-profile-admin-note">
                    Удаление группы доступно только создателю.
                  </span>
                )}
              </div>
            ) : null}

            {selectedDialog.type === "group" && groupMemberPanel ? (
              <div className="group-management-panel">
                <div className="group-management-head">
                  <div>
                    <strong>{groupMemberPanel === "add" ? "Добавить участника" : "Участники"}</strong>
                    <span>
                      {selectedDialog.memberCount ?? (groupMembers.length || 1)} участников
                      {canManageSelectedGroup ? " · вы создатель" : ""}
                    </span>
                  </div>
                  <button type="button" className="icon-button" onClick={() => setGroupMemberPanel(null)} aria-label="Закрыть">
                    <IconX size={18} stroke={2} />
                  </button>
                </div>

                {groupMemberPanel === "add" ? (
                  <>
                    <input
                      type="text"
                      value={groupMemberSearch}
                      onChange={(event) => setGroupMemberSearch(event.target.value)}
                      placeholder="Имя или @id пользователя"
                      disabled={!canManageSelectedGroup}
                    />
                    {!canManageSelectedGroup ? (
                      <p className="group-management-empty">Добавлять участников может только создатель группы.</p>
                    ) : groupMemberSearch.trim().length < 2 ? (
                      <p className="group-management-empty">Введите минимум 2 символа для поиска.</p>
                    ) : groupMemberCandidates.length === 0 ? (
                      <div className="group-management-empty group-management-empty-action">
                        <span>Пользователи не найдены или уже в группе.</span>
                        <button
                          type="button"
                          onClick={() => {
                            void handleAddGroupMemberByIdentifier();
                          }}
                          disabled={groupMemberActionLoading === normalizeUserSearchQuery(groupMemberSearch)}
                        >
                          Добавить по ID
                        </button>
                      </div>
                    ) : (
                      <div className="group-member-list">
                        {groupMemberCandidates.map((candidate) => (
                          <div key={candidate.id} className="group-member-row">
                            {renderPresenceAvatar({
                              className: "dialog-avatar",
                              initials: initials(candidate.displayName),
                              dialogId: candidate.id,
                              avatarUrl: candidate.avatarUrl,
                              online: candidate.isOnline
                            })}
                            <span className="group-member-copy">
                              <strong>{renderNameWithBadge(candidate.displayName, Boolean(candidate.verified))}</strong>
                              <small>{candidate.tag} · {candidate.isOnline ? "онлайн" : "не в сети"}</small>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                void handleAddGroupMember(candidate.id);
                              }}
                              disabled={groupMemberActionLoading === candidate.id}
                            >
                              Добавить
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {groupMembersLoading ? <p className="group-management-empty">Загружаю участников...</p> : null}
                    {!groupMembersLoading && groupMembers.length === 0 ? (
                      <p className="group-management-empty">Участники пока не загружены.</p>
                    ) : null}
                    <div className="group-member-list">
                      {groupMembers.map((member) => {
                        const isOwner = member.role === "owner";
                        const canRemove = canManageSelectedGroup && !isOwner;
                        return (
                          <div key={member.userId} className="group-member-row">
                            {renderPresenceAvatar({
                              className: "dialog-avatar",
                              initials: initials(member.displayName),
                              dialogId: member.userId,
                              avatarUrl: member.avatarUrl,
                              online: member.isOnline
                            })}
                            <span className="group-member-copy">
                              <strong>{renderNameWithBadge(member.displayName, member.verified)}</strong>
                              <small>@{member.handle} · {isOwner ? "создатель" : "участник"} · {member.isOnline ? "онлайн" : "не в сети"}</small>
                            </span>
                            <button
                              type="button"
                              className={canRemove ? "danger" : ""}
                              onClick={() => {
                                void handleRemoveGroupMember(member);
                              }}
                              disabled={!canRemove || groupMemberActionLoading === member.userId}
                            >
                              Удалить
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            ) : null}

            <div className="chat-profile-info">
              <div>
                <span>Имя пользователя</span>
                <strong>@{selectedDialogHandle}</strong>
              </div>
              <div>
                <span>О себе</span>
                <strong>
                  {selectedDialog.id === SELF_DIALOG_ID
                    ? "Личные заметки, файлы и медиа"
                    : selectedDialog.type === "group"
                      ? "Групповой чат"
                      : "Личные сообщения"}
                </strong>
              </div>
              <div>
                <span>Статус</span>
                <strong>был(а) в сети недавно</strong>
              </div>
              <div className="chat-profile-folder-control">
                <Text size="sm" c="dimmed">
                  Папка выбранного чата
                </Text>
                <Group className="create-chat-folder-row" gap="sm">
                  <Select
                    className="create-chat-folder-select"
                    value={selectedDialog.folderId}
                    onChange={(value) => {
                      if (value) {
                        moveSelectedDialogToFolder(value);
                      }
                    }}
                    data={folders.map((folder) => ({
                      value: folder.id,
                      label: folder.name
                    }))}
                    radius="md"
                  />
                  <Button
                    type="button"
                    variant="light"
                    radius="md"
                    leftSection={<IconPlus size={16} stroke={2} />}
                    onClick={() => {
                      setFolderDraftName("");
                      setFolderPanelOpen(true);
                    }}
                  >
                    Папка
                  </Button>
                </Group>
              </div>
            </div>

            {selectedDialog.id === SELF_DIALOG_ID ? (
              <div className="chat-profile-self-actions">
                <button
                  type="button"
                  onClick={() => {
                    setChatProfileOpen(false);
                    handleOpenSelectedProfile();
                  }}
                >
                  Полный профиль
                </button>
                <button type="button" onClick={() => avatarInputRef.current?.click()}>
                  Фото профиля
                </button>
              </div>
            ) : null}

            <div className="chat-profile-media-head">
              <h5>Медиа</h5>
              <span>{chatMediaItems.length}</span>
            </div>
            <div className="chat-profile-media-grid">
              {chatMediaItems.length === 0 ? (
                <p>Медиа пока нет</p>
              ) : (
                chatMediaItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="chat-profile-media-item"
                    onClick={() => {
                      if (item.type === "image") {
                        handleOpenImage({ id: item.id, url: item.url, title: item.title });
                        return;
                      }

                      setOpenedVideoNote({
                        id: item.id,
                        url: item.url,
                        durationSec: item.durationSec
                      });
                    }}
                  >
                    {item.type === "image" ? (
                      <img src={item.url} alt={item.title} />
                    ) : (
                      <>
                        <video src={item.url} muted playsInline preload="metadata" />
                        <span>{formatDuration(item.durationSec)}</span>
                      </>
                    )}
                  </button>
                ))
              )}
            </div>

          </section>
        </div>
      ) : null}

      <Modal
        opened={Boolean(reportBanConfirmationId)}
        onClose={() => setReportBanConfirmationId(null)}
        title="Подтвердить нарушение"
        centered
        radius="md"
        size={480}
        zIndex={1300}
        overlayProps={{ backgroundOpacity: 0.72, blur: 10 }}
        classNames={{ content: "mantine-chat-modal", header: "mantine-chat-modal-head" }}
      >
        <Stack gap="md">
          <Text>Сообщение будет удалено, а его автор будет заблокирован.</Text>
          <Text size="sm" c="dimmed">
            Пользователь получит уведомление о нарушении и больше не сможет войти в аккаунт.
          </Text>
          <Group justify="flex-end" gap="sm">
            <Button type="button" variant="default" radius="md" onClick={() => setReportBanConfirmationId(null)}>
              Отмена
            </Button>
            <Button
              type="button"
              color="red"
              radius="md"
              loading={Boolean(reportBanConfirmationId && adminActionLoading === `resolve:${reportBanConfirmationId}`)}
              onClick={() => {
                if (reportBanConfirmationId) {
                  void handleAdminReviewReport(reportBanConfirmationId, "resolve");
                }
              }}
            >
              Подтвердить нарушение и бан
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal
        opened={Boolean(banNotice)}
        onClose={onLogout}
        title="Аккаунт заблокирован"
        centered
        radius="md"
        size={460}
        closeOnClickOutside={false}
        closeOnEscape={false}
        overlayProps={{ backgroundOpacity: 0.72, blur: 10 }}
        classNames={{ content: "mantine-chat-modal", header: "mantine-chat-modal-head" }}
      >
        <Stack gap="md">
          <Text>{banNotice}</Text>
          <Text size="sm" c="dimmed">
            Подтверждённое нарушение было рассмотрено администратором. Сообщение удалено.
          </Text>
          <Button type="button" color="red" radius="md" onClick={onLogout}>
            Выйти
          </Button>
        </Stack>
      </Modal>

      <Modal
        opened={adminPanelOpen && isSystemAdmin}
        onClose={() => setAdminPanelOpen(false)}
        title="Админ-панель"
        centered
        radius="md"
        size={920}
        zIndex={1200}
        overlayProps={{ backgroundOpacity: 0.62, blur: 10 }}
        classNames={{ content: "mantine-chat-modal admin-modal", header: "mantine-chat-modal-head" }}
      >
        <Stack className="create-chat-card profile-modal-form mantine-profile-modal-form admin-panel" gap="md">
          <SegmentedControl
            fullWidth
            radius="md"
            value={adminPanelTab}
            onChange={(value) => setAdminPanelTab(value as AdminPanelTab)}
            data={[
              { label: "Обзор", value: "overview" },
              { label: "Пользователи", value: "users" },
              { label: "Чаты", value: "chats" },
              { label: "Жалобы", value: "reports" }
            ]}
          />

          {adminPanelTab === "overview" ? (
            <div className="admin-stats-grid">
              {adminStats.length > 0 ? (
                adminStats.map((item) => (
                  <div key={item.label} className="admin-stat">
                    <strong>{item.value}</strong>
                    <span>{item.label}</span>
                  </div>
                ))
              ) : (
                <p className="admin-empty">{adminLoading ? "Загружаю статистику..." : "Статистика пока недоступна"}</p>
              )}
            </div>
          ) : null}

          {adminPanelTab === "users" ? (
            <Stack gap="sm">
              <TextInput
                label="Поиск пользователя"
                placeholder="Имя, @id или UUID"
                value={adminSearch}
                onChange={(event) => setAdminSearch(event.currentTarget.value)}
                leftSection={<IconSearch size={18} stroke={1.8} />}
                radius="md"
              />
              <div className="admin-list">
                {adminUsers.length === 0 ? (
                  <p className="admin-empty">{adminLoading ? "Ищу пользователей..." : "Пользователи не найдены"}</p>
                ) : (
                  adminUsers.map((item) => (
                    <div key={item.id} className="admin-row">
                      <Avatar src={item.avatarUrl ? resolveApiUrl(item.avatarUrl) : undefined} radius="xl">
                        {initials(item.displayName)}
                      </Avatar>
                      <span className="admin-row-main">
                        <strong>{renderNameWithBadge(item.displayName, item.verified)}</strong>
                        <small>@{item.handle} · id: {item.id}</small>
                      </span>
                      <div className="admin-row-actions">
                        <Badge className="admin-status-badge" variant="light" color={item.verified ? "psuBlue" : "gray"}>
                          {item.verified ? "Подтверждён" : "Без галочки"}
                        </Badge>
                        <Badge className="admin-status-badge" variant="light" color={item.banned ? "red" : "green"}>
                          {item.banned ? "В бане" : "Активен"}
                        </Badge>
                        <Button
                          type="button"
                          className="admin-action-button"
                          size="xs"
                          radius="md"
                          variant="light"
                          disabled={adminActionLoading === `verify:${item.id}`}
                          onClick={() => {
                            void handleAdminVerification(item.id, !item.verified);
                          }}
                        >
                          {item.verified ? "Снять" : "Выдать"}
                        </Button>
                        <Button
                          type="button"
                          className="admin-action-button danger"
                          size="xs"
                          radius="md"
                          color={item.banned ? "gray" : "red"}
                          variant="light"
                          disabled={item.id === user.id || adminActionLoading === `ban:${item.id}`}
                          onClick={() => {
                            void handleAdminBan(item.id, !item.banned);
                          }}
                        >
                          {item.banned ? "Разбан" : "Бан"}
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Stack>
          ) : null}

          {adminPanelTab === "chats" ? (
            <div className="admin-list">
              {adminChats.length === 0 ? (
                <p className="admin-empty">{adminLoading ? "Загружаю чаты..." : "Чаты не найдены"}</p>
              ) : (
                adminChats.map((item) => (
                  <div key={item.id} className="admin-row">
                    <Avatar radius="xl" color={item.type === "GROUP" ? "psuBlue" : "cyan"}>
                      {item.type === "GROUP" ? <IconUsers size={18} /> : <IconMessageCircle2 size={18} />}
                    </Avatar>
                    <span className="admin-row-main">
                      <strong>{item.title}</strong>
                      <small>
                        {item.type === "GROUP" ? "Группа" : "Личный чат"} · {item.memberCount} участн. · владелец @{item.ownerHandle}
                      </small>
                    </span>
                    <div className="admin-row-actions">
                      <Badge variant="light" color={item.type === "GROUP" ? "psuBlue" : "cyan"}>
                        {item.type === "GROUP" ? "GROUP" : "DIRECT"}
                      </Badge>
                      {item.type === "GROUP" ? (
                        <Button
                          type="button"
                          size="xs"
                          radius="md"
                          color="red"
                          variant="light"
                          disabled={adminActionLoading === `delete:${item.id}`}
                          onClick={() => {
                            if (window.confirm(`Удалить группу "${item.title}"?`)) {
                              void handleAdminDeleteGroup(item.id, item.title);
                            }
                          }}
                        >
                          Удалить
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : null}

          {adminPanelTab === "reports" ? (
            <Stack gap="sm">
              <Group justify="space-between" gap="sm">
                <Text size="sm" c="dimmed">
                  Администратор видит только сообщения и вложения, на которые пользователи отправили жалобу.
                </Text>
                <Button type="button" size="xs" radius="md" variant="light" onClick={() => void loadAdminPanelData()}>
                  Обновить
                </Button>
              </Group>
              <div className="admin-list">
                {adminReports.length === 0 ? (
                  <p className="admin-empty">
                    {adminLoading ? "Загружаю жалобы..." : "Новых жалоб нет"}
                  </p>
                ) : (
                  adminReports.map((item) => (
                    <div key={item.id} className="admin-row admin-moderation-row">
                      {item.mediaUrl && item.mimeType?.startsWith("image/") ? (
                        <button
                          type="button"
                          className="admin-image-preview"
                          onClick={() => {
                            handleOpenImage({
                              id: item.messageId,
                              url: resolveMediaUrl(item.mediaUrl as string, token),
                              title: item.fileName ?? "Изображение"
                            });
                          }}
                        >
                          <img src={resolveMediaUrl(item.mediaUrl, token)} alt={item.fileName ?? "Изображение"} />
                        </button>
                      ) : (
                        <Avatar radius="xl" color="red">
                          <IconFlag size={18} />
                        </Avatar>
                      )}
                      <span className="admin-row-main">
                        <strong>{item.text || item.fileName || "Вложение"}</strong>
                        <small>
                          Автор: {item.senderName} · жалоба от {item.reporterName}
                        </small>
                        <small>{item.reason} · {formatBackendTime(item.createdAt)}</small>
                        {item.fileName ? <small>{item.fileName} · {formatBytes(item.fileSize)}</small> : null}
                        {item.mediaUrl && !item.mimeType?.startsWith("image/") ? (
                          <a
                            href={resolveMediaUrl(item.mediaUrl, token)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Открыть вложение
                          </a>
                        ) : null}
                      </span>
                      <div className="admin-row-actions">
                        <Button
                          type="button"
                          size="xs"
                          radius="md"
                          color="red"
                          variant="light"
                          disabled={adminActionLoading === `resolve:${item.id}`}
                          onClick={() => setReportBanConfirmationId(item.id)}
                        >
                          Нарушение и бан
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          radius="md"
                          color="gray"
                          variant="light"
                          disabled={adminActionLoading === `dismiss:${item.id}`}
                          onClick={() => void handleAdminReviewReport(item.id, "dismiss")}
                        >
                          Отклонить
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Stack>
          ) : null}

          <Group justify="space-between" gap="sm">
            <Button type="button" variant="default" radius="md" onClick={() => void loadAdminPanelData()}>
              Обновить
            </Button>
            <Button type="button" radius="md" onClick={() => setAdminPanelOpen(false)}>
              Готово
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal
        opened={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        title={profileModalIsSelf ? "Профиль" : "Профиль пользователя"}
        centered
        radius="md"
        size={560}
        overlayProps={{ backgroundOpacity: 0.62, blur: 10 }}
        classNames={{ content: "mantine-chat-modal", header: "mantine-chat-modal-head" }}
      >
        {profileModalIsSelf ? (
          <form className="create-chat-card profile-modal-form mantine-profile-modal-form" onSubmit={handleProfileModalSubmit}>
            <SegmentedControl
              fullWidth
              radius="md"
              value={profileModalSection}
              onChange={(value) => setProfileModalSection(value as ProfileModalSection)}
              data={[
                { label: "Редактировать", value: "profile" },
                { label: "Настройки", value: "settings" }
              ]}
            />

            {profileModalSection === "profile" ? (
              <Stack gap="sm">
                <TextInput
                  label="Имя профиля"
                  value={profileDraftName}
                  onChange={(event) => setProfileDraftName(event.currentTarget.value)}
                  minLength={2}
                  maxLength={40}
                  required
                  radius="md"
                />
                <TextInput
                  label="ID"
                  leftSection={<Text size="sm" c="psuBlue.3" fw={800}>@</Text>}
                  leftSectionWidth={42}
                  value={profileDraftHandle}
                  onChange={(event) => setProfileDraftHandle(event.currentTarget.value)}
                  minLength={3}
                  maxLength={32}
                  required
                  radius="md"
                />
                <TextInput
                  label="Номер студенческого билета"
                  value={profileDraftStudentTicket}
                  onChange={(event) => setProfileDraftStudentTicket(normalizeStudentTicket(event.currentTarget.value))}
                  placeholder="Введите номер"
                  minLength={4}
                  maxLength={9}
                  radius="md"
                />
                <Text size="xs" c={profileVerified ? "psuBlue.3" : "dimmed"} className="verification-note">
                  {profileVerified
                    ? "Профиль подтверждён. Галочка уже активна."
                    : "Номер используется только для подтверждения профиля."}
                </Text>
                <TextInput label="Телефон" value={maskPhone(user.login)} readOnly radius="md" />
              </Stack>
            ) : (
              <Stack gap="sm" className="profile-modal-settings">
                <Text size="sm" fw={800}>
                  Оформление и медиа
                </Text>
                <SegmentedControl
                  fullWidth
                  radius="md"
                  value={theme}
                  onChange={(value) => setTheme(value as ThemeMode)}
                  data={[
                    { label: "Тёмная", value: "dark" },
                    { label: "Светлая", value: "light" }
                  ]}
                />
                <Group grow gap="sm">
                  <Button type="button" variant="light" radius="md" onClick={() => avatarInputRef.current?.click()}>
                    Фото профиля
                  </Button>
                  <Button type="button" variant="light" radius="md" onClick={() => stickerInputRef.current?.click()}>
                    Стикер
                  </Button>
                </Group>
                {isSystemAdmin ? (
                  <Button type="button" variant="light" radius="md" leftSection={<IconShieldCheck size={18} />} onClick={openAdminPanel}>
                    Админ-панель
                  </Button>
                ) : null}
                <div className="settings-summary-grid">
                  <span>
                    <strong>{customStickers.length}</strong>
                    своих стикеров
                  </span>
                  <span>
                    <strong>{recentStickerKeys.length}</strong>
                    недавних
                  </span>
                  <span>
                    <strong>{theme === "dark" ? "Dark" : "Light"}</strong>
                    тема
                  </span>
                </div>
                <Button type="button" color="red" variant="light" radius="md" onClick={onLogout}>
                  Выйти
                </Button>
              </Stack>
            )}

            <Group justify="space-between" gap="sm">
              <Button type="button" variant="default" radius="md" onClick={() => setProfileModalOpen(false)}>
                Отмена
              </Button>
              <Button type="submit" radius="md">
                Сохранить
              </Button>
            </Group>
          </form>
        ) : (
          <Stack className="create-chat-card profile-modal-form mantine-profile-modal-form" gap="sm">
            <TextInput label="Имя профиля" value={profileModalDialog?.title ?? "Пользователь"} readOnly radius="md" />
            <TextInput
              label="ID"
              leftSection={<Text size="sm" c="psuBlue.3" fw={800}>@</Text>}
              leftSectionWidth={42}
              value={normalizeHandle(profileModalDialog?.title ?? "") || "psu_user"}
              readOnly
              radius="md"
            />
            <TextInput
              label="Чат"
              value={
                profileModalDialog?.type === "group"
                  ? "Групповой чат"
                  : profileModalDialog
                    ? "Личные сообщения"
                    : "Диалог"
              }
              readOnly
              radius="md"
            />
            <Group justify="flex-end">
              <Button type="button" radius="md" onClick={() => setProfileModalOpen(false)}>
                Закрыть
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>

      {forwardDraft ? (
        <div className="profile-modal-backdrop" onClick={() => setForwardDraft(null)}>
          <div className="profile-modal-card forward-modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="profile-modal-head">
              <h4 className="profile-view-title">Переслать сообщение</h4>
              <button
                type="button"
                className="icon-button"
                onClick={() => setForwardDraft(null)}
                aria-label="Закрыть окно пересылки"
              >
                ✕
              </button>
            </div>

            <div className="forward-preview">
              <strong>{forwardDraft.message.author}</strong>
              <p>{getDialogSubtitleFromMessage(forwardDraft.message)}</p>
            </div>

            <div className="forward-targets">
              {forwardTargets.map((dialog) => (
                <button
                  key={dialog.id}
                  type="button"
                  className="forward-target"
                  onClick={() => {
                    void handleForwardToDialog(dialog.id);
                  }}
                >
                  {renderDialogPresenceAvatar(dialog)}
                  <span className="forward-target-copy">
                    <strong>{dialog.title}</strong>
                    <small>{dialog.type === "group" ? "Группа" : "Личные сообщения"}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
