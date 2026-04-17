import { CSSProperties, ChangeEvent, FormEvent, KeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode, SyntheticEvent, useEffect, useMemo, useRef, useState, WheelEvent } from "react";
import { EmojiPicker } from "../emoji/EmojiPicker";
import { SystemEmoji, User } from "../../types";
import microphoneIcon from "../../assets/icons/microphone.png";
import paperclipIcon from "../../assets/icons/paperclip.png";
import searchIcon from "../../assets/icons/search.png";
import phoneIcon from "../../assets/icons/phone.png";
import circleCameraIcon from "../../assets/icons/circle-camera.png";
import stickersIcon from "../../assets/icons/stickers.png";
import verifyBadgeIcon from "../../assets/icons/verify-badge.png";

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
  peerTitle: string;
  startedAt: number;
  muted: boolean;
  status: "connecting" | "active";
};

type ChatMessage = {
  id: string;
  author: string;
  mine: boolean;
  kind: MessageKind;
  text: string;
  time: string;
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
const SELF_DIALOG_ID = "dm-self";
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

const STICKER_SET: SystemEmoji[] = [
  { key: "sticker-heart", symbol: "💖", title: "Сердечко" },
  { key: "sticker-sparkles", symbol: "✨", title: "Искры" },
  { key: "sticker-cat", symbol: "😺", title: "Кот" },
  { key: "sticker-party", symbol: "🥳", title: "Праздник" },
  { key: "sticker-coffee", symbol: "☕", title: "Кофе" },
  { key: "sticker-star", symbol: "🌟", title: "Звезда" }
];

const QUICK_REACTIONS = ["😢", "🤬", "👏", "❤️", "👍", "👎", "🔥"];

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
    durationSec: null,
    fileName: null,
    fileSize: null,
    mediaUrl: null,
    mimeType: null
  };
}

function getPreferredVoiceMimeType(): string | undefined {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  return candidates.find((value) => MediaRecorder.isTypeSupported(value));
}

function getPreferredVideoMimeType(): string | undefined {
  const candidates = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  return candidates.find((value) => MediaRecorder.isTypeSupported(value));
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

    const dialogs = parsedDialogs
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const messageRefs = useRef<Record<string, HTMLElement | null>>({});
  const draftInputRef = useRef<HTMLTextAreaElement | null>(null);
  const chatSearchInputRef = useRef<HTMLInputElement | null>(null);
  const composerFieldRef = useRef<HTMLDivElement | null>(null);
  const circlePreviewRef = useRef<HTMLVideoElement | null>(null);

  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const videoRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const callStreamRef = useRef<MediaStream | null>(null);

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
  const [folders, setFolders] = useState<FolderItem[]>(initialFolders);
  const [selectedDialogId, setSelectedDialogId] = useState<string>(initialSelectedDialogId);
  const [activeFolderId, setActiveFolderId] = useState<string>(initialActiveFolderId);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState("");
  const [chatSearchIndex, setChatSearchIndex] = useState(0);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [recordingVideoNote, setRecordingVideoNote] = useState(false);
  const [voiceStartedAt, setVoiceStartedAt] = useState<number | null>(null);
  const [videoStartedAt, setVideoStartedAt] = useState<number | null>(null);
  const [recordingTick, setRecordingTick] = useState(0);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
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
  const [profileHandle, setProfileHandle] = useState(() => buildDefaultHandle(user.displayName, user.id));
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileModalSection, setProfileModalSection] = useState<ProfileModalSection>("profile");
  const [profileModalDialogId, setProfileModalDialogId] = useState<string>(SELF_DIALOG_ID);
  const [profileDraftName, setProfileDraftName] = useState(user.displayName);
  const [profileDraftHandle, setProfileDraftHandle] = useState(buildDefaultHandle(user.displayName, user.id));
  const [profileStudentTicket, setProfileStudentTicket] = useState("");
  const [profileDraftStudentTicket, setProfileDraftStudentTicket] = useState("");
  const [profileVerified, setProfileVerified] = useState(false);
  const [uiHint, setUiHint] = useState<string>("");
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const stored = localStorage.getItem(THEME_KEY);
    return stored === "light" ? "light" : "dark";
  });

  const selectedDialog = useMemo(
    () => dialogs.find((item) => item.id === selectedDialogId) ?? dialogs.find((item) => item.id === SELF_DIALOG_ID) ?? null,
    [dialogs, selectedDialogId]
  );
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
  const pinnedMessages = useMemo(() => selectedMessages.filter((message) => message.pinned), [selectedMessages]);
  const activePinnedMessage = pinnedMessages[pinnedMessages.length - 1] ?? null;
  const chatMediaItems = useMemo<ChatMediaItem[]>(() => {
    return selectedMessages
      .map((message) => {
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
    return dialogs.filter((item) => {
      if (item.folderId !== activeFolderId) {
        return false;
      }

      if (!search.trim()) {
        return true;
      }

      const q = search.trim().toLowerCase();
      return item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q);
    });
  }, [activeFolderId, dialogs, search]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    if (!token) {
      onLogout();
    }
  }, [onLogout, token]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(profileKey);
      if (!raw) {
        setProfileHandle(buildDefaultHandle(user.displayName, user.id));
        setProfileAvatarUrl(null);
        return;
      }

      const parsed = JSON.parse(raw) as {
        handle?: string;
        avatarUrl?: string | null;
        studentTicket?: string;
        verified?: boolean;
      };

      const nextHandle = normalizeHandle(parsed.handle ?? "");
      const nextStudentTicket = normalizeStudentTicket(parsed.studentTicket ?? "");
      setProfileHandle(nextHandle || buildDefaultHandle(user.displayName, user.id));
      setProfileAvatarUrl(typeof parsed.avatarUrl === "string" ? parsed.avatarUrl : null);
      setProfileStudentTicket(nextStudentTicket);
      setProfileVerified(Boolean(parsed.verified) || isVerifiedStudentTicket(nextStudentTicket));
    } catch {
      setProfileHandle(buildDefaultHandle(user.displayName, user.id));
      setProfileAvatarUrl(null);
      setProfileStudentTicket("");
      setProfileVerified(false);
    }
  }, [profileKey, user.displayName, user.id]);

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
    if (!uiHint) {
      return;
    }

    const timer = window.setTimeout(() => setUiHint(""), 2000);
    return () => window.clearTimeout(timer);
  }, [uiHint]);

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

    list.scrollTo({
      top: list.scrollHeight,
      behavior: "smooth"
    });
  }, [selectedDialog?.id, selectedMessages.length]);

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
      if (voiceRecorderRef.current?.state === "recording") {
        voiceRecorderRef.current.stop();
      }
      if (videoRecorderRef.current?.state === "recording") {
        videoRecorderRef.current.stop();
      }

      videoStreamRef.current?.getTracks().forEach((track) => track.stop());
      callStreamRef.current?.getTracks().forEach((track) => track.stop());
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

  function submitCurrentDraft() {
    const text = draft.trim();
    if (!text || !selectedDialog) {
      return;
    }

    if (editingMessageId) {
      setDialogs((prev) =>
        prev.map((dialog) => {
          if (dialog.id !== selectedDialog.id) {
            return dialog;
          }

          const nextMessages = dialog.messages.map((message) =>
            message.id === editingMessageId
              ? {
                  ...message,
                  text,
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

    appendMessage(selectedDialog.id, buildTextMessage(text, replyDraft), text);
    setDraft("");
    setShowEmojiPicker(false);
    setReplyDraft(null);
    setSelectedMessageId(null);
  }

  function handleDraftKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submitCurrentDraft();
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
      durationSec: null,
      fileName: null,
      fileSize: null,
      mediaUrl: null,
      mimeType: null,
      replyTo
    };
  }

  function buildStickerMessage(sticker: SystemEmoji, replyTo: MessageReplyDraft | null = null): ChatMessage {
    return {
      id: `m-${Date.now()}`,
      author: user.displayName,
      mine: true,
      kind: "sticker",
      text: sticker.symbol,
      time: nowTime(),
      durationSec: null,
      fileName: sticker.title,
      fileSize: null,
      mediaUrl: null,
      mimeType: null,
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
      replyTo: message.replyTo ?? null
    };
  }

  function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitCurrentDraft();
  }

  function handleDeleteMessage(messageId: string) {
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
    setSelectedMessageId(message.id);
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
    setSelectedMessageId(message.id);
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
    setSelectedMessageId(message.id);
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

  function handleTogglePin(message: ChatMessage) {
    if (!selectedDialog) {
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
    setSelectedMessageId(message.id);
    setMessageContextMenu(null);
    setUiHint(nextPinned ? "Сообщение закреплено" : "Сообщение откреплено");
  }

  function handleToggleReaction(messageId: string, emoji: string) {
    if (!selectedDialog) {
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

    setSelectedMessageId(messageId);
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
    setSelectedMessageId(message.id);
  }

  function handleForwardToDialog(targetDialogId: string) {
    if (!forwardDraft) {
      return;
    }

    const targetDialog = dialogs.find((dialog) => dialog.id === targetDialogId);
    if (!targetDialog) {
      return;
    }

    const forwardedMessage = cloneMessageForForward(forwardDraft.message);
    appendMessage(targetDialogId, forwardedMessage, getDialogSubtitleFromMessage(forwardedMessage));
    setSelectedDialogId(targetDialogId);
    setForwardDraft(null);
    setSelectedMessageId(null);
    setUiHint(`Сообщение переслано в "${targetDialog.title}"`);
  }

  function handleDeleteGroup() {
    if (!selectedDialog || selectedDialog.type !== "group") {
      return;
    }

    const confirmed = window.confirm(`Удалить группу "${selectedDialog.title}"?`);
    if (!confirmed) {
      return;
    }

    const nextSelectedId =
      dialogs.find((dialog) => dialog.id !== selectedDialog.id && dialog.folderId === selectedDialog.folderId)?.id ??
      dialogs.find((dialog) => dialog.id !== selectedDialog.id)?.id ??
      SELF_DIALOG_ID;

    setDialogs((prev) => prev.filter((dialog) => dialog.id !== selectedDialog.id));
    setSelectedDialogId(nextSelectedId);
    if (profileModalDialogId === selectedDialog.id) {
      setProfileModalOpen(false);
      setProfileModalDialogId(SELF_DIALOG_ID);
    }
    setUiHint(`Группа "${selectedDialog.title}" удалена`);
  }

  function handleDeleteSelectedChat() {
    if (!selectedDialog) {
      return;
    }

    if (selectedDialog.id === SELF_DIALOG_ID) {
      setUiHint("Чат с собой нельзя удалить");
      return;
    }

    const confirmed = window.confirm(`Удалить чат "${selectedDialog.title}"?`);
    if (!confirmed) {
      return;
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
    setUiHint(`Чат "${selectedDialog.title}" удалён`);
  }

  function handleCreateChat() {
    const candidate = window.prompt("Имя нового чата или группы", "");
    if (!candidate) {
      return;
    }

    const title = candidate.trim().slice(0, 40);
    if (title.length < 2) {
      setUiHint("Название должно быть минимум 2 символа");
      return;
    }

    const createAsGroup = window.confirm("Создать как группу? Нажми OK для группы или Отмена для личного чата.");
    const introMessage = createAsGroup
      ? buildIntroMessage("PSUgram", `Группа "${title}" создана. Добавляйте участников и начинайте обсуждение.`)
      : buildIntroMessage(title, "Новый диалог создан. Можно отправить первое сообщение.");

    const nextDialog: DialogItem = {
      id: `dlg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      folderId: activeFolderId,
      type: createAsGroup ? "group" : "private",
      title,
      subtitle: createAsGroup ? "Новая группа" : "Новый чат",
      initials: initials(title),
      unread: 0,
      lastTime: introMessage.time,
      messages: [introMessage]
    };

    setDialogs((prev) => [nextDialog, ...prev]);
    setSelectedDialogId(nextDialog.id);
    setUiHint(createAsGroup ? `Группа "${title}" создана` : `Чат "${title}" создан`);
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

  async function handleStartCall() {
    if (!selectedDialog) {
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

    if (!navigator.mediaDevices?.getUserMedia) {
      setUiHint("Звонки не поддерживаются в этом браузере");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      callStreamRef.current = stream;
      setActiveCall({
        peerTitle: selectedDialog.title,
        startedAt: Date.now(),
        muted: false,
        status: "connecting"
      });
      window.setTimeout(() => {
        setActiveCall((current) =>
          current
            ? {
                ...current,
                status: "active"
              }
            : null
        );
      }, 900);
    } catch {
      setUiHint("Не удалось получить доступ к микрофону");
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
    callStreamRef.current?.getTracks().forEach((track) => track.stop());
    callStreamRef.current = null;
    setActiveCall(null);
  }

  function handleMessageContextMenu(event: ReactMouseEvent<HTMLElement>, message: ChatMessage) {
    event.preventDefault();
    setSelectedMessageId(message.id);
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

  function handleStickerSelect(sticker: SystemEmoji) {
    if (!selectedDialog) {
      return;
    }

    appendMessage(selectedDialog.id, buildStickerMessage(sticker, replyDraft), `Стикер ${sticker.symbol}`);
    setShowEmojiPicker(false);
    setReplyDraft(null);
    setSelectedMessageId(null);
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

  function handleFileButtonClick() {
    fileInputRef.current?.click();
  }

  function handleFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file || !selectedDialog) {
      return;
    }

    const message: ChatMessage = {
      id: `m-${Date.now()}`,
      author: user.displayName,
      mine: true,
      kind: "file",
      text: "",
      time: nowTime(),
      durationSec: null,
      fileName: file.name,
      fileSize: file.size,
      mediaUrl: URL.createObjectURL(file),
      mimeType: file.type || null
    };

    appendMessage(selectedDialog.id, message, `Файл: ${file.name}`);
    setUiHint(`Файл добавлен: ${file.name}`);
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
      setUiHint("Голосовые не поддерживаются в этом браузере");
      return;
    }

    if (recordingVoice) {
      setUiHint("Обработка голосового...");
      voiceRecorderRef.current?.stop();
      return;
    }

    try {
      const dialogId = selectedDialog.id;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getPreferredVoiceMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const startedAt = Date.now();

      voiceChunksRef.current = [];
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
        voiceChunksRef.current = [];
        voiceRecorderRef.current = null;
        setRecordingVoice(false);
        setVoiceStartedAt(null);
        stream.getTracks().forEach((track) => track.stop());

        if (chunks.length === 0) {
          setUiHint("Голосовое пустое");
          return;
        }

        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" });
        const mediaUrl = URL.createObjectURL(blob);

        const message: ChatMessage = {
          id: `m-${Date.now()}`,
          author: user.displayName,
          mine: true,
          kind: "voice",
          text: "",
          time: nowTime(),
          durationSec: elapsedSec,
          fileName: `voice-${Date.now()}.webm`,
          fileSize: blob.size,
          mediaUrl,
          mimeType: blob.type || "audio/webm"
        };

        appendMessage(dialogId, message, `Голосовое ${formatDuration(elapsedSec)}`);
        setUiHint("Голосовое отправлено");
      };

      recorder.start();
    } catch {
      setRecordingVoice(false);
      setVoiceStartedAt(null);
      setUiHint("Не удалось включить микрофон");
    }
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
      setUiHint("Кружки не поддерживаются в этом браузере");
      return;
    }

    if (recordingVideoNote) {
      setUiHint("Обработка кружка...");
      videoRecorderRef.current?.stop();
      return;
    }

    try {
      const dialogId = selectedDialog.id;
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

        videoChunksRef.current = [];
        videoRecorderRef.current = null;
        setRecordingVideoNote(false);
        setVideoStartedAt(null);
        videoStreamRef.current?.getTracks().forEach((track) => track.stop());
        videoStreamRef.current = null;

        if (chunks.length === 0) {
          setUiHint("Кружок пустой");
          return;
        }

        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || "video/webm" });
        const mediaUrl = URL.createObjectURL(blob);

        const message: ChatMessage = {
          id: `m-${Date.now()}`,
          author: user.displayName,
          mine: true,
          kind: "video_note",
          text: "",
          time: nowTime(),
          durationSec: elapsedSec,
          fileName: `circle-${Date.now()}.webm`,
          fileSize: blob.size,
          mediaUrl,
          mimeType: blob.type || "video/webm"
        };

        appendMessage(dialogId, message, `Кружок ${formatDuration(elapsedSec)}`);
        setUiHint("Кружок отправлен");
      };

      recorder.start();
    } catch {
      setRecordingVideoNote(false);
      setVideoStartedAt(null);
      setUiHint("Не удалось включить камеру/микрофон");
    }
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

  function handleProfileModalSubmit(event: FormEvent<HTMLFormElement>) {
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

    onUserUpdate({
      ...user,
      displayName: nextDisplayName
    });
    setProfileHandle(nextHandle);
    setProfileStudentTicket(nextStudentTicket);
    setProfileVerified(nextVerified);
    setProfileModalOpen(false);
    setUiHint(nextVerified ? `Профиль подтверждён: @${nextHandle}` : `Профиль обновлён: @${nextHandle}`);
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

  async function handleAvatarSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    const dataUrl = await fileToDataUrl(file);
    setProfileAvatarUrl(dataUrl);
    setUiHint("Фото профиля обновлено");
  }

  function handleAddFolder() {
    const candidate = window.prompt("Название новой папки", "Проект");
    if (!candidate) {
      return;
    }

    const nextName = candidate.trim().slice(0, 20);
    if (!nextName) {
      return;
    }

    const duplicate = folders.some((folder) => folder.name.toLowerCase() === nextName.toLowerCase());
    if (duplicate) {
      setUiHint("Такая папка уже существует");
      return;
    }

    const nextId = `folder-${Date.now()}`;
    setFolders((prev) => [...prev, { id: nextId, name: nextName, required: false }]);
    setActiveFolderId(nextId);
    setUiHint(`Папка "${nextName}" создана`);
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

  function renderDialogAvatar(avatarInitials: string, dialogId: string) {
    if (dialogId === SELF_DIALOG_ID && profileAvatarUrl) {
      return <img src={profileAvatarUrl} alt="Мой аватар" className="avatar-image" />;
    }

    return avatarInitials;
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
      <div className="message-reply-chip">
        <strong>{renderHighlightedText(message.replyTo.author)}</strong>
        <span>{renderHighlightedText(message.replyTo.text)}</span>
      </div>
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
      const progress = voiceProgress[message.id] ?? 1;
      const progressPercent = `${Math.round(clampProgress(progress) * 100)}%`;
      const isPlaying = playingVoiceId === message.id;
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
              {isPlaying ? "❚❚" : "▶"}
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
              <small>{formatDuration(fallbackDurationSec)}</small>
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
      return (
        <>
          {replyBlock}
          <div className="sticker-message" title={message.fileName ?? "Стикер"}>
            {message.text}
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
              <span className="video-note-play">{isVideoNotePlaying ? "❚❚" : "▶"}</span>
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
              handleToggleReaction(message.id, reaction.emoji);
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
  const openedVideoNoteProgress = openedVideoNote ? clampProgress(videoNoteProgress[openedVideoNote.id] ?? 0) : 0;
  const openedVideoNoteDuration = openedVideoNote
    ? Math.max(0, videoNoteDurations[openedVideoNote.id] ?? openedVideoNote.durationSec ?? 0)
    : 0;
  const openedVideoNoteElapsed =
    openedVideoNoteDuration > 0 ? Math.min(openedVideoNoteDuration, openedVideoNoteDuration * openedVideoNoteProgress) : 0;
  const openedVideoNoteProgressPercent = `${Math.round(openedVideoNoteProgress * 100)}%`;

  return (
    <div className="messenger-layout">
      <section className="dialog-column">
        <div className="dialogs-head">
          <h2>Чаты</h2>
          <button className="icon-button" type="button" onClick={handleCreateChat} aria-label="Создать чат">
            +
          </button>
        </div>

        <label className="search-box">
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
          {filteredDialogs.length === 0 ? (
            <p className="empty-list">В этой папке пока нет чатов</p>
          ) : null}

          {filteredDialogs.map((item) => (
            <button
              key={item.id}
              className={`dialog-item ${selectedDialog?.id === item.id ? "active" : ""}`}
              type="button"
              onClick={() => setSelectedDialogId(item.id)}
            >
              <span className="dialog-avatar">{renderDialogAvatar(item.initials, item.id)}</span>
              <span className="dialog-copy">
                <span className="dialog-title-row">
                  <strong>{item.id === SELF_DIALOG_ID ? renderNameWithBadge(item.title, profileVerified) : item.title}</strong>
                  <time>{item.lastTime}</time>
                </span>
                <span className="dialog-subtitle-row">
                  <small>{item.subtitle}</small>
                </span>
              </span>
              {item.unread > 0 ? <span className="dialog-unread">{item.unread}</span> : null}
            </button>
          ))}
        </div>

        <div className="current-user-panel">
          <button className="current-user-box" type="button" onClick={() => setSelectedDialogId(SELF_DIALOG_ID)}>
            <span className="dialog-avatar self">{renderDialogAvatar(initials(user.displayName), SELF_DIALOG_ID)}</span>
            <span>
              <strong>{renderNameWithBadge(user.displayName, profileVerified)}</strong>
              <small>{maskPhone(user.login)}</small>
            </span>
          </button>
          <div className="current-user-actions">
            <button type="button" className="icon-button" aria-label="Редактировать профиль" onClick={handleRename}>
              ✎
            </button>
            <button type="button" className="icon-button" aria-label="Настройки профиля" onClick={handleProfileSettings}>
              ⚙
            </button>
          </div>
        </div>
      </section>

      <section className="chat-composite">
        <main className={`chat-column ${recordingVideoNote ? "recording-mode" : ""}`}>
          {activeCall ? (
            <div className="call-overlay" role="status" aria-live="polite">
              <div className="call-card">
                <p className="call-status">{activeCall.status === "connecting" ? "Подключение..." : "Звонок активен"}</p>
                <h4>{activeCall.peerTitle}</h4>
                <strong>{formatDuration(liveCallDuration)}</strong>
                <div className="call-actions">
                  <button type="button" className="theme-toggle" onClick={handleToggleCallMute}>
                    {activeCall.muted ? "Включить микрофон" : "Выключить микрофон"}
                  </button>
                  <button type="button" className="danger-toggle" onClick={handleEndCall}>
                    Завершить звонок
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {recordingVideoNote ? (
            <div className="circle-record-overlay" role="status" aria-live="polite">
              <div className="circle-record-card">
                <div className="circle-preview-shell">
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
                <button
                  type="button"
                  className="circle-stop-button"
                  onClick={() => {
                    void handleVideoNoteToggle();
                  }}
                >
                  Остановить и отправить
                </button>
              </div>
            </div>
          ) : null}

          <header className="chat-head">
            <button type="button" className="chat-title-button" onClick={handleOpenChatProfile}>
              <span className="chat-head-avatar">
                {selectedDialog ? renderDialogAvatar(selectedDialog.initials, selectedDialog.id) : initials(user.displayName)}
              </span>
              <span className="chat-title-copy">
              <h3>
                {selectedDialog?.id === SELF_DIALOG_ID
                  ? renderNameWithBadge(selectedDialog?.title ?? "Чат", profileVerified)
                  : selectedDialog?.title ?? "Чат"}
              </h3>
              <p>
                {selectedDialog?.id === SELF_DIALOG_ID
                  ? "Чат с собой"
                  : selectedDialog?.type === "group"
                    ? "Группа"
                    : "Личные сообщения"}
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
                <img src={phoneIcon} alt="" className="header-tool-icon" />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Поиск"
                onClick={handleOpenChatSearch}
              >
                <img src={searchIcon} alt="" className="header-tool-icon" />
              </button>
              <button
                type="button"
                className={`icon-button pinned-list-toggle ${pinnedViewOpen ? "active" : ""}`}
                aria-label="Закреплённые сообщения"
                onClick={() => setPinnedViewOpen((prev) => !prev)}
                disabled={pinnedMessages.length === 0}
                title="Закреплённые сообщения"
              >
                <span className="hamburger-lines" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <span aria-hidden="true">📌</span>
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

          <div className="chat-stream" onWheel={handleChatWheel}>
            <div ref={messageListRef} className="message-list">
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
                      className={`message-bubble pinned-preview ${message.mine ? "mine" : ""} ${selectedMessageId === message.id ? "selected" : ""} ${message.kind === "video_note" ? "video-note-message" : ""} ${message.kind === "sticker" ? "sticker-bubble" : ""} ${message.kind === "file" && message.mimeType?.startsWith("image/") ? "image-message" : ""}`}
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
                selectedMessages.map((message) => (
                  <article
                    key={message.id}
                    ref={(node) => {
                      messageRefs.current[message.id] = node;
                    }}
                    className={`message-bubble ${message.mine ? "mine" : ""} ${selectedMessageId === message.id ? "selected" : ""} ${activeSearchMessageId === message.id ? "search-match-active" : ""} ${message.pinned ? "pinned" : ""} ${message.kind === "video_note" ? "video-note-message" : ""} ${message.kind === "sticker" ? "sticker-bubble" : ""} ${message.kind === "file" && message.mimeType?.startsWith("image/") ? "image-message" : ""}`}
                    onContextMenu={(event) => handleMessageContextMenu(event, message)}
                    onClick={() => setSelectedMessageId(message.id)}
                  >
                    {message.pinned ? <span className="message-pin-mark" title="Закреплено">📌</span> : null}
                    {renderMessageBody(message)}
                    {renderMessageReactions(message)}
                    <footer>
                      <time>{message.time}</time>
                      {message.mine ? <span className="message-status">✓✓</span> : null}
                    </footer>
                  </article>
                ))
              )}
            </div>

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
                  <img src={stickersIcon} alt="" className="tool-icon" />
                </button>
                <button type="button" aria-label="Файл" onClick={handleFileButtonClick}>
                  <img src={paperclipIcon} alt="" className="tool-icon" />
                </button>
                <button
                  type="button"
                  aria-label="Голос"
                  className={recordingVoice ? "recording" : ""}
                  onClick={() => {
                    void handleVoiceToggle();
                  }}
                  disabled={recordingVideoNote}
                >
                  {recordingVoice ? "⏹" : <img src={microphoneIcon} alt="" className="tool-icon" />}
                </button>
                <button
                  type="button"
                  aria-label="Кружок"
                  className={recordingVideoNote ? "recording" : ""}
                  onClick={() => {
                    void handleVideoNoteToggle();
                  }}
                  disabled={recordingVoice}
                >
                  {recordingVideoNote ? "⏹" : <img src={circleCameraIcon} alt="" className="tool-icon" />}
                </button>
              </div>

              <div className="composer-field" ref={composerFieldRef}>
                {showEmojiPicker ? (
                  <div className="emoji-picker-popover">
                    <p className="emoji-section-title">Эмодзи</p>
                    <EmojiPicker emojis={EMOJI_SET} onSelect={handleEmojiSelect} />
                    <p className="emoji-section-title">Стикеры</p>
                    <div className="sticker-grid">
                      {STICKER_SET.map((sticker) => (
                        <button
                          key={sticker.key}
                          type="button"
                          className="sticker-button"
                          title={sticker.title}
                          onClick={() => handleStickerSelect(sticker)}
                        >
                          {sticker.symbol}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                <textarea
                  ref={draftInputRef}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={handleDraftKeyDown}
                  placeholder={editingMessageId ? "Изменить сообщение..." : "Сообщение..."}
                  maxLength={1500}
                  rows={1}
                />
              </div>

              <button className="send-button" type="submit" disabled={!draft.trim()}>
                {editingMessageId ? "Сохранить" : "Отправить"}
              </button>

              <input
                ref={fileInputRef}
                type="file"
                className="hidden-file-input"
                onChange={handleFileSelected}
              />
            </form>
          </div>

          {(recordingVoice || recordingVideoNote) && (
            <div className="ui-hint">
              {recordingVoice
                ? `Запись голосового: ${formatDuration(liveVoiceDuration)}`
                : `Запись кружка: ${formatDuration(liveVideoDuration)}`}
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
            <div className="video-modal-backdrop" onClick={() => setOpenedVideoNote(null)}>
              <div
                className="video-modal-circle-wrap"
                style={{ "--video-note-progress": openedVideoNoteProgressPercent } as CSSProperties}
                onClick={(event) => event.stopPropagation()}
              >
                <video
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
                    onClick={() => handleToggleReaction(contextMenuMessage.id, emoji)}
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
              <button type="button" onClick={() => handleTogglePin(contextMenuMessage)}>
                {contextMenuMessage.pinned ? "Открепить" : "Закрепить"}
              </button>
              <button type="button" onClick={() => handleStartEdit(contextMenuMessage)}>
                Изменить
              </button>
              <button type="button" onClick={() => handleOpenForward(contextMenuMessage)}>
                Переслать
              </button>
              {contextMenuMessage.mine ? (
                <button type="button" className="danger" onClick={() => handleDeleteMessage(contextMenuMessage.id)}>
                  Удалить
                </button>
              ) : null}
            </div>
          ) : null}
        </main>

      </section>

      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        className="hidden-file-input"
        onChange={handleAvatarSelected}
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
              <div className="chat-profile-avatar">
                {renderDialogAvatar(selectedDialog.initials, selectedDialog.id)}
              </div>
              <h4>
                {selectedDialog.id === SELF_DIALOG_ID
                  ? renderNameWithBadge(selectedDialog.title, profileVerified)
                  : selectedDialog.title}
              </h4>
              <p>был(а) в сети недавно</p>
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
                <button
                  type="button"
                  onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
                >
                  {theme === "dark" ? "Светлая тема" : "Тёмная тема"}
                </button>
                <button
                  type="button"
                  className="danger"
                  onClick={handleDeleteSelectedChat}
                  disabled={selectedDialog.id === SELF_DIALOG_ID}
                >
                  Удалить чат
                </button>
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
              <label>
                Папка выбранного чата
                <select
                  value={selectedDialog.folderId}
                  onChange={(event) => moveSelectedDialogToFolder(event.target.value)}
                >
                  {folders.map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {folder.name}
                    </option>
                  ))}
                </select>
              </label>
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

      {profileModalOpen ? (
        <div className="profile-modal-backdrop" onClick={() => setProfileModalOpen(false)}>
          <div className="profile-modal-card" onClick={(event) => event.stopPropagation()}>
            {profileModalIsSelf ? (
              <>
                <div className="profile-modal-head">
                  <div className="profile-modal-tabs" role="tablist" aria-label="Профиль">
                    <button
                      type="button"
                      className={profileModalSection === "profile" ? "active" : ""}
                      onClick={() => setProfileModalSection("profile")}
                    >
                      Редактировать
                    </button>
                    <button
                      type="button"
                      className={profileModalSection === "settings" ? "active" : ""}
                      onClick={() => setProfileModalSection("settings")}
                    >
                      Настройки
                    </button>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setProfileModalOpen(false)}
                    aria-label="Закрыть окно"
                  >
                    ✕
                  </button>
                </div>

                <form className="profile-modal-form" onSubmit={handleProfileModalSubmit}>
                  <label>
                    Имя профиля
                    <input
                      type="text"
                      value={profileDraftName}
                      onChange={(event) => setProfileDraftName(event.target.value)}
                      minLength={2}
                      maxLength={40}
                      required
                    />
                  </label>

                  <label>
                    ID
                    <div className="handle-input-wrap">
                      <span>@</span>
                      <input
                        type="text"
                        value={profileDraftHandle}
                        onChange={(event) => setProfileDraftHandle(event.target.value)}
                        minLength={3}
                        maxLength={32}
                        required
                      />
                    </div>
                  </label>

                  <label>
                    Номер студенческого билета
                    <input
                      type="text"
                      value={profileDraftStudentTicket}
                      onChange={(event) => setProfileDraftStudentTicket(normalizeStudentTicket(event.target.value))}
                      placeholder="Введите номер"
                      minLength={4}
                      maxLength={9}
                    />
                  </label>

                  <p className={`verification-note ${profileVerified ? "verified" : ""}`}>
                    {profileVerified
                      ? "Профиль подтверждён. Галочка уже активна."
                      : "Номер используется только для подтверждения профиля."}
                  </p>

                  <label>
                    Телефон
                    <input type="text" value={maskPhone(user.login)} readOnly />
                  </label>

                  {profileModalSection === "settings" ? (
                    <div className="profile-modal-settings">
                      <p>Оформление и медиа профиля</p>
                      <div className="profile-modal-media-row">
                        <button type="button" onClick={() => avatarInputRef.current?.click()}>
                          Фото профиля
                        </button>
                      </div>
                      <button type="button" className="logout-button settings-logout" onClick={onLogout}>
                        Выйти
                      </button>
                    </div>
                  ) : null}

                  <div className="profile-modal-actions">
                    <button type="button" className="theme-toggle" onClick={() => setProfileModalOpen(false)}>
                      Отмена
                    </button>
                    <button type="submit" className="send-button">
                      Сохранить
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <>
                <div className="profile-modal-head">
                  <h4 className="profile-view-title">Профиль пользователя</h4>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setProfileModalOpen(false)}
                    aria-label="Закрыть окно"
                  >
                    ✕
                  </button>
                </div>
                <div className="profile-modal-form">
                  <label>
                    Имя профиля
                    <input type="text" value={profileModalDialog?.title ?? "Пользователь"} readOnly />
                  </label>
                  <label>
                    ID
                    <div className="handle-input-wrap">
                      <span>@</span>
                      <input
                        type="text"
                        value={normalizeHandle(profileModalDialog?.title ?? "") || "psu_user"}
                        readOnly
                      />
                    </div>
                  </label>
                  <label>
                    Чат
                    <input
                      type="text"
                      value={
                        profileModalDialog?.type === "group"
                          ? "Групповой чат"
                          : profileModalDialog
                            ? "Личные сообщения"
                            : "Диалог"
                      }
                      readOnly
                    />
                  </label>
                  <div className="profile-modal-actions">
                    <button type="button" className="send-button" onClick={() => setProfileModalOpen(false)}>
                      Закрыть
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}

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
                  onClick={() => handleForwardToDialog(dialog.id)}
                >
                  <span className="dialog-avatar">{renderDialogAvatar(dialog.initials, dialog.id)}</span>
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
