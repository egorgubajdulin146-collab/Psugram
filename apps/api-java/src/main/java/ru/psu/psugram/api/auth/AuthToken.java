package ru.psu.psugram.api.auth;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "auth_tokens")
public class AuthToken {
  @Id
  private String token;

  @ManyToOne
  @JoinColumn(name = "user_id", nullable = false)
  private UserAccount user;

  @Column(nullable = false)
  private OffsetDateTime createdAt;

  protected AuthToken() {
  }

  public AuthToken(UserAccount user) {
    this.token = UUID.randomUUID().toString().replace("-", "") + UUID.randomUUID().toString().replace("-", "");
    this.user = user;
    this.createdAt = OffsetDateTime.now();
  }

  public String getToken() {
    return token;
  }

  public UserAccount getUser() {
    return user;
  }
}
