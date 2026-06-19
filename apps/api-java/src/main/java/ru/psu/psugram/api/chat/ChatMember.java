package ru.psu.psugram.api.chat;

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

@Entity
@Table(name = "chat_members")
public class ChatMember {
  @Id
  private String id;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "chat_id", nullable = false)
  private ChatDialog chat;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "user_id", nullable = false)
  private UserAccount user;

  @Column(nullable = false)
  private String role;

  @Column(nullable = false)
  private OffsetDateTime joinedAt;

  private Boolean hidden;

  protected ChatMember() {
  }

  public ChatMember(ChatDialog chat, UserAccount user, String role) {
    this.id = UUID.randomUUID().toString();
    this.chat = chat;
    this.user = user;
    this.role = role;
    this.joinedAt = OffsetDateTime.now();
    this.hidden = Boolean.FALSE;
  }

  public ChatDialog getChat() {
    return chat;
  }

  public UserAccount getUser() {
    return user;
  }

  public String getRole() {
    return role;
  }

  public OffsetDateTime getJoinedAt() {
    return joinedAt;
  }

  public boolean isHidden() {
    return Boolean.TRUE.equals(hidden);
  }

  public void setHidden(boolean hidden) {
    this.hidden = hidden;
  }
}
