import { db } from "./client";

function hasColumn(table: string, column: string): boolean {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return rows.some((row) => row.name === column);
}

export function runMigrations(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      login TEXT NOT NULL UNIQUE,
      tag_suffix TEXT NOT NULL,
      tag TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_seen_at TEXT,
      avatar_key TEXT,
      avatar_mime_type TEXT,
      banner_key TEXT,
      banner_mime_type TEXT,
      coins_balance INTEGER NOT NULL DEFAULT 10000,
      owned_avatar_frames_json TEXT NOT NULL DEFAULT '[]',
      selected_avatar_frame_key TEXT
    );

    CREATE TABLE IF NOT EXISTS dms (
      id TEXT PRIMARY KEY,
      user_a_id TEXT NOT NULL,
      user_b_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_a_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (user_b_id) REFERENCES users(id) ON DELETE CASCADE,
      CHECK (user_a_id < user_b_id),
      UNIQUE (user_a_id, user_b_id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      dm_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      content TEXT NOT NULL,
      message_type TEXT NOT NULL DEFAULT 'text',
      attachment_id TEXT,
      client_group_id TEXT,
      client_group_order INTEGER,
      created_at TEXT NOT NULL,
      FOREIGN KEY (dm_id) REFERENCES dms(id) ON DELETE CASCADE,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      dm_id TEXT NOT NULL,
      uploader_id TEXT NOT NULL,
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL UNIQUE,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (dm_id) REFERENCES dms(id) ON DELETE CASCADE,
      FOREIGN KEY (uploader_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS message_reads (
      message_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      read_at TEXT NOT NULL,
      PRIMARY KEY (message_id, user_id),
      FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS message_reactions (
      message_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      emoji TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (message_id, user_id, emoji),
      FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS blocked_users (
      blocker_id TEXT NOT NULL,
      blocked_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (blocker_id, blocked_id),
      FOREIGN KEY (blocker_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (blocked_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      action TEXT NOT NULL,
      meta_json TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_messages_dm_created
      ON messages(dm_id, created_at);

    CREATE INDEX IF NOT EXISTS idx_dms_user_a
      ON dms(user_a_id);

    CREATE INDEX IF NOT EXISTS idx_dms_user_b
      ON dms(user_b_id);

    CREATE INDEX IF NOT EXISTS idx_attachments_dm
      ON attachments(dm_id, created_at);

    CREATE INDEX IF NOT EXISTS idx_message_reads_user
      ON message_reads(user_id, read_at);

    CREATE INDEX IF NOT EXISTS idx_message_reactions_message
      ON message_reactions(message_id, created_at);

    CREATE INDEX IF NOT EXISTS idx_blocked_users_blocked
      ON blocked_users(blocked_id);

    CREATE INDEX IF NOT EXISTS idx_audit_logs_created
      ON audit_logs(created_at);

    CREATE TABLE IF NOT EXISTS user_e2ee_keys (
      user_id TEXT PRIMARY KEY,
      algorithm TEXT NOT NULL,
      public_key_jwk_json TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_e2ee_devices (
      device_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      device_label TEXT,
      algorithm TEXT NOT NULL,
      public_key_jwk_json TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_user_e2ee_devices_user
      ON user_e2ee_devices(user_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS servers (
      id TEXT PRIMARY KEY,
      owner_user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      avatar_key TEXT,
      avatar_mime_type TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS server_members (
      server_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      muted_until TEXT,
      joined_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (server_id, user_id),
      FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS server_channels (
      id TEXT PRIMARY KEY,
      server_id TEXT NOT NULL,
      name TEXT NOT NULL,
      channel_type TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      is_system_locked INTEGER NOT NULL DEFAULT 0,
      created_by_user_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE CASCADE,
      FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS server_invites (
      code TEXT PRIMARY KEY,
      server_id TEXT NOT NULL,
      created_by_user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE CASCADE,
      FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_servers_owner
      ON servers(owner_user_id, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_server_members_user
      ON server_members(user_id, updated_at DESC);

    CREATE INDEX IF NOT EXISTS idx_server_channels_server
      ON server_channels(server_id, position ASC, created_at ASC);

    CREATE INDEX IF NOT EXISTS idx_server_invites_server
      ON server_invites(server_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS server_voice_states (
      server_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      channel_id TEXT,
      mic_muted INTEGER NOT NULL DEFAULT 0,
      deafened INTEGER NOT NULL DEFAULT 0,
      is_speaking INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (server_id, user_id),
      FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (channel_id) REFERENCES server_channels(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_server_voice_states_channel
      ON server_voice_states(server_id, channel_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS server_channel_messages (
      id TEXT PRIMARY KEY,
      server_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      content TEXT NOT NULL,
      message_type TEXT NOT NULL DEFAULT 'text',
      attachment_id TEXT,
      client_group_id TEXT,
      client_group_order INTEGER,
      media_duration_sec REAL,
      waveform_json TEXT,
      edited_at TEXT,
      reply_to_message_id TEXT,
      is_e2ee INTEGER NOT NULL DEFAULT 0,
      e2ee_payload_json TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE CASCADE,
      FOREIGN KEY (channel_id) REFERENCES server_channels(id) ON DELETE CASCADE,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_server_channel_messages_channel_created
      ON server_channel_messages(channel_id, created_at ASC, id ASC);

    CREATE TABLE IF NOT EXISTS server_channel_attachments (
      id TEXT PRIMARY KEY,
      server_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      uploader_id TEXT NOT NULL,
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL UNIQUE,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE CASCADE,
      FOREIGN KEY (channel_id) REFERENCES server_channels(id) ON DELETE CASCADE,
      FOREIGN KEY (uploader_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_server_channel_attachments_channel_created
      ON server_channel_attachments(channel_id, created_at ASC);

    CREATE TABLE IF NOT EXISTS server_channel_message_reactions (
      message_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      emoji TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (message_id, user_id, emoji),
      FOREIGN KEY (message_id) REFERENCES server_channel_messages(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_server_channel_message_reactions_message
      ON server_channel_message_reactions(message_id, created_at ASC);
  `);

  if (!hasColumn("users", "last_seen_at")) {
    db.exec(`ALTER TABLE users ADD COLUMN last_seen_at TEXT`);
    db.exec(`UPDATE users SET last_seen_at = created_at WHERE last_seen_at IS NULL`);
  }

  if (!hasColumn("users", "avatar_key")) {
    db.exec(`ALTER TABLE users ADD COLUMN avatar_key TEXT`);
  }

  if (!hasColumn("users", "avatar_mime_type")) {
    db.exec(`ALTER TABLE users ADD COLUMN avatar_mime_type TEXT`);
  }

  if (!hasColumn("messages", "message_type")) {
    db.exec(`ALTER TABLE messages ADD COLUMN message_type TEXT NOT NULL DEFAULT 'text'`);
  }

  if (!hasColumn("messages", "attachment_id")) {
    db.exec(`ALTER TABLE messages ADD COLUMN attachment_id TEXT`);
  }

  if (!hasColumn("messages", "client_group_id")) {
    db.exec(`ALTER TABLE messages ADD COLUMN client_group_id TEXT`);
  }

  if (!hasColumn("messages", "client_group_order")) {
    db.exec(`ALTER TABLE messages ADD COLUMN client_group_order INTEGER`);
  }

  if (!hasColumn("messages", "media_duration_sec")) {
    db.exec(`ALTER TABLE messages ADD COLUMN media_duration_sec REAL`);
  }

  if (!hasColumn("messages", "waveform_json")) {
    db.exec(`ALTER TABLE messages ADD COLUMN waveform_json TEXT`);
  }

  if (!hasColumn("messages", "edited_at")) {
    db.exec(`ALTER TABLE messages ADD COLUMN edited_at TEXT`);
  }

  if (!hasColumn("messages", "reply_to_message_id")) {
    db.exec(`ALTER TABLE messages ADD COLUMN reply_to_message_id TEXT`);
  }

  if (!hasColumn("messages", "is_e2ee")) {
    db.exec(`ALTER TABLE messages ADD COLUMN is_e2ee INTEGER NOT NULL DEFAULT 0`);
  }

  if (!hasColumn("messages", "e2ee_payload_json")) {
    db.exec(`ALTER TABLE messages ADD COLUMN e2ee_payload_json TEXT`);
  }

  if (!hasColumn("dms", "e2ee_enabled")) {
    db.exec(`ALTER TABLE dms ADD COLUMN e2ee_enabled INTEGER NOT NULL DEFAULT 0`);
  }

  if (!hasColumn("users", "avatar_key")) {
    db.exec(`ALTER TABLE users ADD COLUMN avatar_key TEXT`);
  }

  if (!hasColumn("users", "avatar_mime_type")) {
    db.exec(`ALTER TABLE users ADD COLUMN avatar_mime_type TEXT`);
  }

  if (!hasColumn("users", "banner_key")) {
    db.exec(`ALTER TABLE users ADD COLUMN banner_key TEXT`);
  }

  if (!hasColumn("users", "banner_mime_type")) {
    db.exec(`ALTER TABLE users ADD COLUMN banner_mime_type TEXT`);
  }

  if (!hasColumn("users", "coins_balance")) {
    db.exec(`ALTER TABLE users ADD COLUMN coins_balance INTEGER NOT NULL DEFAULT 10000`);
  }

  if (!hasColumn("users", "owned_avatar_frames_json")) {
    db.exec(`ALTER TABLE users ADD COLUMN owned_avatar_frames_json TEXT NOT NULL DEFAULT '[]'`);
  }

  if (!hasColumn("users", "selected_avatar_frame_key")) {
    db.exec(`ALTER TABLE users ADD COLUMN selected_avatar_frame_key TEXT`);
  }

  if (!hasColumn("servers", "avatar_key")) {
    db.exec(`ALTER TABLE servers ADD COLUMN avatar_key TEXT`);
  }

  if (!hasColumn("servers", "avatar_mime_type")) {
    db.exec(`ALTER TABLE servers ADD COLUMN avatar_mime_type TEXT`);
  }

  db.exec(`UPDATE users SET coins_balance = 10000 WHERE coins_balance IS NULL`);
  db.exec(`UPDATE users SET owned_avatar_frames_json = '[]' WHERE owned_avatar_frames_json IS NULL`);
}
