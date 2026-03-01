import type { DmSearchResultMessage } from "../../types";
import {
  decryptLocalE2eeCacheJson,
  encryptLocalE2eeCacheJson
} from "./e2ee";

export type E2eeSearchScanState = {
  nextCursor: string | null;
  complete: boolean;
  initialized: boolean;
};

const DB_NAME = "discord_clone_e2ee_search";
const DB_VERSION = 1;
const MESSAGES_STORE = "dm_search_messages";
const SCAN_STATE_STORE = "dm_search_scan_state";

type StoredDmSearchMessage = DmSearchResultMessage & {
  key: string;
};

type EncryptedSearchMessageRecord = {
  key: string;
  dmId: string;
  format: "enc-v1";
  encryptedPayloadJson: string;
};

type EncryptedScanStateRecord = {
  dmId: string;
  format: "enc-v1";
  encryptedPayloadJson: string;
};

export type SearchIndexEncryptionContext = {
  userId: string;
  privateKeyJwk: JsonWebKey;
};

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction failed"));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
  });
}

let openDbPromise: Promise<IDBDatabase | null> | null = null;

async function openSearchDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return null;
  }

  if (openDbPromise) {
    return openDbPromise;
  }

  openDbPromise = new Promise<IDBDatabase | null>((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(MESSAGES_STORE)) {
        const messagesStore = db.createObjectStore(MESSAGES_STORE, {
          keyPath: "key"
        });
        messagesStore.createIndex("by_dm", "dmId", { unique: false });
      }

      if (!db.objectStoreNames.contains(SCAN_STATE_STORE)) {
        db.createObjectStore(SCAN_STATE_STORE, {
          keyPath: "dmId"
        });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        openDbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
  }).catch(() => null);

  return openDbPromise;
}

export async function saveDmSearchMessagesToIndexDb(
  dmId: string,
  messages: DmSearchResultMessage[],
  encryption?: SearchIndexEncryptionContext | null
): Promise<void> {
  if (messages.length === 0) {
    return;
  }

  const db = await openSearchDb();
  if (!db) {
    return;
  }

  const transaction = db.transaction(MESSAGES_STORE, "readwrite");
  const store = transaction.objectStore(MESSAGES_STORE);

  if (encryption) {
    const encryptedRecords = await Promise.all(
      messages.map(async (message): Promise<EncryptedSearchMessageRecord> => {
        const key = `${dmId}:${message.id}`;
        const encryptedPayloadJson = await encryptLocalE2eeCacheJson({
          plaintextJson: JSON.stringify(message),
          userId: encryption.userId,
          privateKeyJwk: encryption.privateKeyJwk,
          purpose: `search-message:${key}`
        });

        return {
          key,
          dmId,
          format: "enc-v1",
          encryptedPayloadJson
        };
      })
    );

    for (const record of encryptedRecords) {
      store.put(record);
    }
  } else {
    for (const message of messages) {
      const record: StoredDmSearchMessage = {
        ...message,
        dmId,
        key: `${dmId}:${message.id}`
      };
      store.put(record);
    }
  }

  await transactionDone(transaction);
}

export async function loadDmSearchMessagesFromIndexDb(
  dmId: string,
  encryption?: SearchIndexEncryptionContext | null
): Promise<DmSearchResultMessage[]> {
  const db = await openSearchDb();
  if (!db) {
    return [];
  }

  const transaction = db.transaction(MESSAGES_STORE, "readonly");
  const store = transaction.objectStore(MESSAGES_STORE);
  const index = store.index("by_dm");
  const records = await requestToPromise(index.getAll(IDBKeyRange.only(dmId)));
  await transactionDone(transaction);

  const normalized: DmSearchResultMessage[] = [];

  for (const record of records as Array<StoredDmSearchMessage | EncryptedSearchMessageRecord>) {
    if (
      record &&
      typeof record === "object" &&
      "format" in record &&
      record.format === "enc-v1" &&
      typeof record.encryptedPayloadJson === "string"
    ) {
      if (!encryption) {
        continue;
      }

      try {
        const decryptedJson = await decryptLocalE2eeCacheJson({
          encryptedJson: record.encryptedPayloadJson,
          userId: encryption.userId,
          privateKeyJwk: encryption.privateKeyJwk,
          purpose: `search-message:${record.key}`
        });
        const message = JSON.parse(decryptedJson) as DmSearchResultMessage;
        if (message && typeof message.id === "string" && typeof message.content === "string") {
          normalized.push(message);
        }
      } catch {
        // Skip corrupted or undecryptable cached records.
      }
      continue;
    }

    const plain = record as StoredDmSearchMessage;
    if (plain && typeof plain.id === "string" && typeof plain.content === "string") {
      const { key: _key, ...message } = plain;
      normalized.push(message);
    }
  }

  return normalized;
}

export async function saveDmSearchScanStateToIndexDb(
  dmId: string,
  state: E2eeSearchScanState,
  encryption?: SearchIndexEncryptionContext | null
): Promise<void> {
  const db = await openSearchDb();
  if (!db) {
    return;
  }

  const transaction = db.transaction(SCAN_STATE_STORE, "readwrite");
  const store = transaction.objectStore(SCAN_STATE_STORE);

  if (encryption) {
    const encryptedPayloadJson = await encryptLocalE2eeCacheJson({
      plaintextJson: JSON.stringify(state),
      userId: encryption.userId,
      privateKeyJwk: encryption.privateKeyJwk,
      purpose: `search-scan:${dmId}`
    });
    const record: EncryptedScanStateRecord = {
      dmId,
      format: "enc-v1",
      encryptedPayloadJson
    };
    store.put(record);
  } else {
    store.put({
      dmId,
      nextCursor: state.nextCursor,
      complete: state.complete,
      initialized: state.initialized
    });
  }
  await transactionDone(transaction);
}

export async function loadDmSearchScanStateFromIndexDb(
  dmId: string,
  encryption?: SearchIndexEncryptionContext | null
): Promise<E2eeSearchScanState | null> {
  const db = await openSearchDb();
  if (!db) {
    return null;
  }

  const transaction = db.transaction(SCAN_STATE_STORE, "readonly");
  const result = await requestToPromise(
    transaction.objectStore(SCAN_STATE_STORE).get(dmId)
  );
  await transactionDone(transaction);

  if (!result || typeof result !== "object") {
    return null;
  }

  if (
    result &&
    typeof result === "object" &&
    "format" in (result as Record<string, unknown>) &&
    (result as { format?: unknown }).format === "enc-v1"
  ) {
    if (!encryption) {
      return null;
    }

    try {
      const decryptedJson = await decryptLocalE2eeCacheJson({
        encryptedJson: (result as EncryptedScanStateRecord).encryptedPayloadJson,
        userId: encryption.userId,
        privateKeyJwk: encryption.privateKeyJwk,
        purpose: `search-scan:${dmId}`
      });
      const parsed = JSON.parse(decryptedJson) as Partial<E2eeSearchScanState>;
      if (
        typeof parsed.complete === "boolean" &&
        typeof parsed.initialized === "boolean"
      ) {
        return {
          nextCursor: typeof parsed.nextCursor === "string" ? parsed.nextCursor : null,
          complete: parsed.complete,
          initialized: parsed.initialized
        };
      }
    } catch {
      return null;
    }

    return null;
  }

  const candidate = result as Partial<E2eeSearchScanState>;
  if (typeof candidate.complete !== "boolean" || typeof candidate.initialized !== "boolean") {
    return null;
  }

  return {
    nextCursor: typeof candidate.nextCursor === "string" ? candidate.nextCursor : null,
    complete: candidate.complete,
    initialized: candidate.initialized
  };
}
