package ru.psu.psugram.api.message;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;
import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.chat.ChatDialog;

@Entity
@Table(name = "chat_messages")
public class ChatMessage {
  @Id
  private String id;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "chat_id", nullable = false)
  private ChatDialog chat;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "sender_user_id", nullable = false)
  private UserAccount sender;

  @Column(nullable = false, length = 2000)
  private String text;

  private String kind;

  private String fileName;

  private String storedFileName;

  private String mimeType;

  private Long fileSize;

  private Double durationSec;

  private String replyToMessageId;

  private Boolean pinned;

  @Enumerated(EnumType.STRING)
  private MessageModerationStatus moderationStatus;

  private String moderationReason;

  private String moderatedByUserId;

  private OffsetDateTime moderatedAt;

  @Column(length = 4000)
  private String reactionsJson;

  @Column(nullable = false)
  private OffsetDateTime createdAt;

  private OffsetDateTime editedAt;

  protected ChatMessage() {
  }

  public ChatMessage(ChatDialog chat, UserAccount sender, String text, String replyToMessageId) {
    this(chat, sender, text, replyToMessageId, "text");
  }

  public ChatMessage(ChatDialog chat, UserAccount sender, String text, String replyToMessageId, String kind) {
    this.id = UUID.randomUUID().toString();
    this.chat = chat;
    this.sender = sender;
    this.text = text;
    this.kind = kind;
    this.replyToMessageId = replyToMessageId;
    this.pinned = Boolean.FALSE;
    this.moderationStatus = MessageModerationStatus.APPROVED;
    this.reactionsJson = "{}";
    this.createdAt = OffsetDateTime.now();
  }

  public ChatMessage(
    ChatDialog chat,
    UserAccount sender,
    String kind,
    String fileName,
    String storedFileName,
    String mimeType,
    long fileSize,
    Double durationSec
  ) {
    this.id = UUID.randomUUID().toString();
    this.chat = chat;
    this.sender = sender;
    this.text = "";
    this.kind = kind;
    this.fileName = fileName;
    this.storedFileName = storedFileName;
    this.mimeType = mimeType;
    this.fileSize = fileSize;
    this.durationSec = durationSec;
    this.pinned = Boolean.FALSE;
    this.moderationStatus = MessageModerationStatus.APPROVED;
    this.reactionsJson = "{}";
    this.createdAt = OffsetDateTime.now();
  }

  public String getId() {
    return id;
  }

  public ChatDialog getChat() {
    return chat;
  }

  public UserAccount getSender() {
    return sender;
  }

  public String getText() {
    return text;
  }

  public void setText(String text) {
    this.text = text;
    this.editedAt = OffsetDateTime.now();
  }

  public String getKind() {
    return kind == null ? "text" : kind;
  }

  public String getFileName() {
    return fileName;
  }

  public String getStoredFileName() {
    return storedFileName;
  }

  public String getMimeType() {
    return mimeType;
  }

  public Long getFileSize() {
    return fileSize;
  }

  public Double getDurationSec() {
    return durationSec;
  }

  public String getReplyToMessageId() {
    return replyToMessageId;
  }

  public boolean isPinned() {
    return Boolean.TRUE.equals(pinned);
  }

  public void setPinned(boolean pinned) {
    this.pinned = pinned;
  }

  public MessageModerationStatus getModerationStatus() {
    return moderationStatus == null ? MessageModerationStatus.APPROVED : moderationStatus;
  }

  public void setModerationStatus(MessageModerationStatus moderationStatus) {
    this.moderationStatus = moderationStatus == null ? MessageModerationStatus.APPROVED : moderationStatus;
  }

  public String getModerationReason() {
    return moderationReason;
  }

  public void setModerationReason(String moderationReason) {
    this.moderationReason = moderationReason;
  }

  public String getModeratedByUserId() {
    return moderatedByUserId;
  }

  public void setModeratedByUserId(String moderatedByUserId) {
    this.moderatedByUserId = moderatedByUserId;
  }

  public OffsetDateTime getModeratedAt() {
    return moderatedAt;
  }

  public void setModeratedAt(OffsetDateTime moderatedAt) {
    this.moderatedAt = moderatedAt;
  }

  public String getReactionsJson() {
    return reactionsJson;
  }

  public void setReactionsJson(String reactionsJson) {
    this.reactionsJson = reactionsJson;
  }

  public OffsetDateTime getCreatedAt() {
    return createdAt;
  }

  public OffsetDateTime getEditedAt() {
    return editedAt;
  }
}
