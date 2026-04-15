package ru.psu.psugram.api.message;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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

  private String replyToMessageId;

  @Column(nullable = false)
  private OffsetDateTime createdAt;

  private OffsetDateTime editedAt;

  protected ChatMessage() {
  }

  public ChatMessage(ChatDialog chat, UserAccount sender, String text, String replyToMessageId) {
    this.id = UUID.randomUUID().toString();
    this.chat = chat;
    this.sender = sender;
    this.text = text;
    this.replyToMessageId = replyToMessageId;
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

  public String getReplyToMessageId() {
    return replyToMessageId;
  }

  public OffsetDateTime getCreatedAt() {
    return createdAt;
  }

  public OffsetDateTime getEditedAt() {
    return editedAt;
  }
}
