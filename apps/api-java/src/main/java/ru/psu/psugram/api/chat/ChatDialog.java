package ru.psu.psugram.api.chat;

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

@Entity
@Table(name = "chat_dialogs")
public class ChatDialog {
  @Id
  private String id;

  @Column(nullable = false)
  private String title;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false)
  private ChatType type;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "owner_user_id", nullable = false)
  private UserAccount owner;

  @Column(nullable = false)
  private OffsetDateTime createdAt;

  protected ChatDialog() {
  }

  public ChatDialog(String title, ChatType type, UserAccount owner) {
    this.id = UUID.randomUUID().toString();
    this.title = title;
    this.type = type;
    this.owner = owner;
    this.createdAt = OffsetDateTime.now();
  }

  public String getId() {
    return id;
  }

  public String getTitle() {
    return title;
  }

  public ChatType getType() {
    return type;
  }

  public UserAccount getOwner() {
    return owner;
  }

  public OffsetDateTime getCreatedAt() {
    return createdAt;
  }
}
