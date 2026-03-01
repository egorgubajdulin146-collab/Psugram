type LocalE2eeIdentity = {
  deviceId: string;
  algorithm: "P-256";
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
};

type E2eeWrap = {
  userId?: string;
  deviceId?: string;
  ownerUserId?: string;
  ephPublicKeyJwk: JsonWebKey;
  ivB64: string;
  ciphertextB64: string;
};

type E2eeEnvelopeV1 = {
  version: 1;
  algorithm: "P256-ECDH-AESGCM";
  body: {
    ivB64: string;
    ciphertextB64: string;
  };
  wraps: E2eeWrap[];
};

const E2EE_FILE_MAGIC = new Uint8Array([0x45, 0x32, 0x46, 0x31]); // E2F1

const LOCAL_E2EE_IDENTITY_KEY = "discord_clone_e2ee_identity_v1";
const LOCAL_E2EE_CACHE_KEY_SALT = "discord_clone_local_e2ee_cache_v1";

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function requireWebCrypto(): Crypto {
  if (typeof window === "undefined" || !window.crypto?.subtle) {
    throw new Error("WebCrypto недоступен в этом браузере");
  }
  return window.crypto;
}

async function importEcdhPublicKey(jwk: JsonWebKey): Promise<CryptoKey> {
  const crypto = requireWebCrypto();
  return crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDH", namedCurve: "P-256" },
    true,
    []
  );
}

async function importEcdhPrivateKey(jwk: JsonWebKey): Promise<CryptoKey> {
  const crypto = requireWebCrypto();
  return crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"]
  );
}

async function deriveKekBytes(
  privateKey: CryptoKey,
  publicKey: CryptoKey
): Promise<Uint8Array> {
  const crypto = requireWebCrypto();
  const bits = await crypto.subtle.deriveBits(
    {
      name: "ECDH",
      public: publicKey
    },
    privateKey,
    256
  );
  return new Uint8Array(bits);
}

async function importAesGcmKey(raw: Uint8Array, usages: KeyUsage[]): Promise<CryptoKey> {
  const crypto = requireWebCrypto();
  return crypto.subtle.importKey("raw", raw as BufferSource, { name: "AES-GCM" }, false, usages);
}

async function aesGcmEncrypt(rawKey: Uint8Array, plaintext: Uint8Array): Promise<{
  ivB64: string;
  ciphertextB64: string;
}> {
  const crypto = requireWebCrypto();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await importAesGcmKey(rawKey, ["encrypt"]);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    plaintext as BufferSource
  );
  return {
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(ciphertext))
  };
}

async function aesGcmDecrypt(
  rawKey: Uint8Array,
  input: { ivB64: string; ciphertextB64: string }
): Promise<Uint8Array> {
  const key = await importAesGcmKey(rawKey, ["decrypt"]);
  const plaintext = await requireWebCrypto().subtle.decrypt(
    { name: "AES-GCM", iv: base64ToBytes(input.ivB64) as BufferSource },
    key,
    // DOM typings are stricter than runtime accepts for TypedArray generics.
    base64ToBytes(input.ciphertextB64) as BufferSource
  );
  return new Uint8Array(plaintext);
}

function parseStoredIdentity(raw: string | null): LocalE2eeIdentity | null {
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<LocalE2eeIdentity>;
    if (!parsed || parsed.algorithm !== "P-256" || !parsed.publicKeyJwk || !parsed.privateKeyJwk) {
      return null;
    }
    return {
      deviceId: typeof parsed.deviceId === "string" && parsed.deviceId.trim() ? parsed.deviceId : "",
      algorithm: "P-256",
      publicKeyJwk: parsed.publicKeyJwk,
      privateKeyJwk: parsed.privateKeyJwk
    };
  } catch {
    return null;
  }
}

function generateLocalDeviceId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `dev_${crypto.randomUUID().replace(/-/g, "")}`;
  }

  const randomBytes = requireWebCrypto().getRandomValues(new Uint8Array(16));
  return `dev_${Array.from(randomBytes)
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

function canonicalizeJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeJsonValue);
  }

  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) =>
      left.localeCompare(right)
    );
    const next: Record<string, unknown> = {};
    for (const [key, entryValue] of entries) {
      if (typeof entryValue === "undefined") {
        continue;
      }
      next[key] = canonicalizeJsonValue(entryValue);
    }
    return next;
  }

  return value;
}

async function deriveLocalCacheAesKeyBytes(input: {
  userId: string;
  privateKeyJwk: JsonWebKey;
  purpose: string;
}): Promise<Uint8Array> {
  const crypto = requireWebCrypto();
  const material = new TextEncoder().encode(
    [
      LOCAL_E2EE_CACHE_KEY_SALT,
      input.userId,
      input.purpose,
      JSON.stringify(canonicalizeJsonValue(input.privateKeyJwk))
    ].join("\n")
  );
  const digest = await crypto.subtle.digest("SHA-256", material as BufferSource);
  return new Uint8Array(digest);
}

export async function ensureLocalE2eeIdentity(): Promise<LocalE2eeIdentity> {
  const stored = parseStoredIdentity(window.localStorage.getItem(LOCAL_E2EE_IDENTITY_KEY));
  if (stored) {
    if (!stored.deviceId) {
      const migrated: LocalE2eeIdentity = {
        ...stored,
        deviceId: generateLocalDeviceId()
      };
      window.localStorage.setItem(LOCAL_E2EE_IDENTITY_KEY, JSON.stringify(migrated));
      return migrated;
    }
    return stored;
  }

  const crypto = requireWebCrypto();
  const keyPair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"]
  );

  const publicKeyJwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey("jwk", keyPair.privateKey);
  const identity: LocalE2eeIdentity = {
    deviceId: generateLocalDeviceId(),
    algorithm: "P-256",
    publicKeyJwk,
    privateKeyJwk
  };

  window.localStorage.setItem(LOCAL_E2EE_IDENTITY_KEY, JSON.stringify(identity));
  return identity;
}

export async function encryptE2eeTextEnvelope(input: {
  plaintext: string;
  recipientDevices: Array<{
    userId: string;
    deviceId: string;
    publicKeyJwk: JsonWebKey;
  }>;
}): Promise<string> {
  const crypto = requireWebCrypto();
  const bodyKey = crypto.getRandomValues(new Uint8Array(32));
  const plaintextBytes = new TextEncoder().encode(input.plaintext);
  const body = await aesGcmEncrypt(bodyKey, plaintextBytes);

  const wraps: E2eeWrap[] = [];
  const recipientsByDeviceId = new Map<string, { userId: string; deviceId: string; publicKeyJwk: JsonWebKey }>();
  for (const recipient of input.recipientDevices) {
    if (!recipient.deviceId) {
      continue;
    }
    recipientsByDeviceId.set(recipient.deviceId, recipient);
  }

  for (const recipient of recipientsByDeviceId.values()) {
    const ephKeyPair = await crypto.subtle.generateKey(
      { name: "ECDH", namedCurve: "P-256" },
      true,
      ["deriveBits"]
    );
    const recipientPublicKey = await importEcdhPublicKey(recipient.publicKeyJwk);
    const kekBytes = await deriveKekBytes(ephKeyPair.privateKey, recipientPublicKey);
    const wrapCipher = await aesGcmEncrypt(kekBytes, bodyKey);
    const ephPublicKeyJwk = await crypto.subtle.exportKey("jwk", ephKeyPair.publicKey);
    wraps.push({
      deviceId: recipient.deviceId,
      ownerUserId: recipient.userId,
      ephPublicKeyJwk,
      ivB64: wrapCipher.ivB64,
      ciphertextB64: wrapCipher.ciphertextB64
    });
  }

  const envelope: E2eeEnvelopeV1 = {
    version: 1,
    algorithm: "P256-ECDH-AESGCM",
    body,
    wraps
  };

  return JSON.stringify(envelope);
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function arrayBufferToBytes(value: ArrayBuffer): Uint8Array {
  return new Uint8Array(value);
}

async function wrapSharedSecretForUsers(input: {
  secretBytes: Uint8Array;
  recipientDevices: Array<{
    userId: string;
    deviceId: string;
    publicKeyJwk: JsonWebKey;
  }>;
}): Promise<E2eeWrap[]> {
  const crypto = requireWebCrypto();
  const wraps: E2eeWrap[] = [];
  const recipientsByDeviceId = new Map<string, { userId: string; deviceId: string; publicKeyJwk: JsonWebKey }>();
  for (const recipient of input.recipientDevices) {
    if (!recipient.deviceId) {
      continue;
    }
    recipientsByDeviceId.set(recipient.deviceId, recipient);
  }

  for (const recipient of recipientsByDeviceId.values()) {
    const ephKeyPair = await crypto.subtle.generateKey(
      { name: "ECDH", namedCurve: "P-256" },
      true,
      ["deriveBits"]
    );
    const recipientPublicKey = await importEcdhPublicKey(recipient.publicKeyJwk);
    const kekBytes = await deriveKekBytes(ephKeyPair.privateKey, recipientPublicKey);
    const wrapCipher = await aesGcmEncrypt(kekBytes, input.secretBytes);
    const ephPublicKeyJwk = await crypto.subtle.exportKey("jwk", ephKeyPair.publicKey);
    wraps.push({
      deviceId: recipient.deviceId,
      ownerUserId: recipient.userId,
      ephPublicKeyJwk,
      ivB64: wrapCipher.ivB64,
      ciphertextB64: wrapCipher.ciphertextB64
    });
  }

  return wraps;
}

async function unwrapSecretForUser(input: {
  wraps: E2eeWrap[];
  myUserId: string;
  myDeviceId?: string;
  myPrivateKeyJwk: JsonWebKey;
}): Promise<Uint8Array> {
  const myPrivateKey = await importEcdhPrivateKey(input.myPrivateKeyJwk);
  const candidates: E2eeWrap[] = [];

  if (input.myDeviceId) {
    for (const entry of input.wraps) {
      if (entry.deviceId === input.myDeviceId) {
        candidates.push(entry);
      }
    }
  }

  for (const entry of input.wraps) {
    if (entry.userId === input.myUserId && !candidates.includes(entry)) {
      candidates.push(entry);
    }
  }

  for (const entry of input.wraps) {
    if (entry.ownerUserId === input.myUserId && !candidates.includes(entry)) {
      candidates.push(entry);
    }
  }

  for (const wrap of candidates) {
    try {
      const ephPublicKey = await importEcdhPublicKey(wrap.ephPublicKeyJwk);
      const kekBytes = await deriveKekBytes(myPrivateKey, ephPublicKey);
      return await aesGcmDecrypt(kekBytes, {
        ivB64: wrap.ivB64,
        ciphertextB64: wrap.ciphertextB64
      });
    } catch {
      // Try next candidate wrap (multi-device / legacy fallback).
    }
  }

  throw new Error("Нет ключа для этого устройства/пользователя");
}

export async function encryptE2eeAttachment(input: {
  file: File;
  recipientDevices: Array<{
    userId: string;
    deviceId: string;
    publicKeyJwk: JsonWebKey;
  }>;
}): Promise<{
  encryptedFile: File;
  e2eePayloadJson: string;
}> {
  const crypto = requireWebCrypto();
  const fileKey = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aesKey = await importAesGcmKey(fileKey, ["encrypt"]);
  const inputBytes = new Uint8Array(await input.file.arrayBuffer());
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    aesKey,
    inputBytes as BufferSource
  );
  const payloadBytes = concatBytes([E2EE_FILE_MAGIC, iv, arrayBufferToBytes(encrypted)]);
  const encryptedFile = new File([payloadBytes as unknown as BlobPart], input.file.name, {
    type: input.file.type || "application/octet-stream",
    lastModified: input.file.lastModified
  });
  const wraps = await wrapSharedSecretForUsers({
    secretBytes: fileKey,
    recipientDevices: input.recipientDevices
  });

  const envelope = {
    version: 1,
    algorithm: "P256-ECDH-AESGCM",
    kind: "attachment-key",
    wraps
  } as const;

  return {
    encryptedFile,
    e2eePayloadJson: JSON.stringify(envelope)
  };
}

export async function decryptE2eeAttachmentBytes(input: {
  encryptedBytes: Uint8Array;
  e2eePayloadJson: string;
  myUserId: string;
  myDeviceId?: string;
  myPrivateKeyJwk: JsonWebKey;
}): Promise<Uint8Array> {
  let envelope: {
    version: 1;
    algorithm: "P256-ECDH-AESGCM";
    kind: "attachment-key";
    wraps: E2eeWrap[];
  };
  try {
    envelope = JSON.parse(input.e2eePayloadJson) as typeof envelope;
  } catch {
    throw new Error("Некорректный E2EE payload вложения");
  }

  if (
    !envelope ||
    envelope.version !== 1 ||
    envelope.algorithm !== "P256-ECDH-AESGCM" ||
    envelope.kind !== "attachment-key" ||
    !Array.isArray(envelope.wraps)
  ) {
    throw new Error("Неподдерживаемый E2EE payload вложения");
  }

  const fileKey = await unwrapSecretForUser({
    wraps: envelope.wraps,
    myUserId: input.myUserId,
    myDeviceId: input.myDeviceId,
    myPrivateKeyJwk: input.myPrivateKeyJwk
  });

  const bytes = input.encryptedBytes;
  if (bytes.length < E2EE_FILE_MAGIC.length + 12 + 16) {
    throw new Error("Поврежденный E2EE файл");
  }
  const magic = bytes.subarray(0, E2EE_FILE_MAGIC.length);
  if (!magic.every((b, i) => b === E2EE_FILE_MAGIC[i])) {
    throw new Error("Неверный формат E2EE файла");
  }
  const ivStart = E2EE_FILE_MAGIC.length;
  const ivEnd = ivStart + 12;
  const iv = bytes.subarray(ivStart, ivEnd);
  const cipherBytes = bytes.subarray(ivEnd);
  const aesKey = await importAesGcmKey(fileKey, ["decrypt"]);
  const decrypted = await requireWebCrypto().subtle.decrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    aesKey,
    cipherBytes as BufferSource
  );
  return new Uint8Array(decrypted);
}

export async function decryptE2eeTextEnvelope(input: {
  envelopeJson: string;
  myUserId: string;
  myDeviceId?: string;
  myPrivateKeyJwk: JsonWebKey;
}): Promise<string> {
  let envelope: E2eeEnvelopeV1;
  try {
    envelope = JSON.parse(input.envelopeJson) as E2eeEnvelopeV1;
  } catch {
    throw new Error("Некорректный E2EE payload");
  }

  if (
    !envelope ||
    envelope.version !== 1 ||
    envelope.algorithm !== "P256-ECDH-AESGCM" ||
    !envelope.body ||
    !Array.isArray(envelope.wraps)
  ) {
    throw new Error("Неподдерживаемый E2EE payload");
  }

  const bodyKey = await unwrapSecretForUser({
    wraps: envelope.wraps,
    myUserId: input.myUserId,
    myDeviceId: input.myDeviceId,
    myPrivateKeyJwk: input.myPrivateKeyJwk
  });
  const plaintextBytes = await aesGcmDecrypt(bodyKey, envelope.body);
  return new TextDecoder().decode(plaintextBytes);
}

export async function encryptLocalE2eeCacheJson(input: {
  plaintextJson: string;
  userId: string;
  privateKeyJwk: JsonWebKey;
  purpose: string;
}): Promise<string> {
  const keyBytes = await deriveLocalCacheAesKeyBytes({
    userId: input.userId,
    privateKeyJwk: input.privateKeyJwk,
    purpose: input.purpose
  });
  const cipher = await aesGcmEncrypt(keyBytes, new TextEncoder().encode(input.plaintextJson));
  return JSON.stringify({
    version: 1,
    algorithm: "AES-GCM-256",
    ...cipher
  });
}

export async function decryptLocalE2eeCacheJson(input: {
  encryptedJson: string;
  userId: string;
  privateKeyJwk: JsonWebKey;
  purpose: string;
}): Promise<string> {
  let payload: {
    version: 1;
    algorithm: "AES-GCM-256";
    ivB64: string;
    ciphertextB64: string;
  };
  try {
    payload = JSON.parse(input.encryptedJson) as typeof payload;
  } catch {
    throw new Error("Некорректный зашифрованный локальный кэш");
  }

  if (
    !payload ||
    payload.version !== 1 ||
    payload.algorithm !== "AES-GCM-256" ||
    typeof payload.ivB64 !== "string" ||
    typeof payload.ciphertextB64 !== "string"
  ) {
    throw new Error("Неподдерживаемый формат локального кэша");
  }

  const keyBytes = await deriveLocalCacheAesKeyBytes({
    userId: input.userId,
    privateKeyJwk: input.privateKeyJwk,
    purpose: input.purpose
  });
  const plaintextBytes = await aesGcmDecrypt(keyBytes, payload);
  return new TextDecoder().decode(plaintextBytes);
}

export type { LocalE2eeIdentity };
