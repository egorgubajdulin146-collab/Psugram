package ru.psu.psugram.api.auth;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import java.time.OffsetDateTime;

@Entity
@Table(name = "auth_tokens")
public class AuthToken {
  @Id
  @Column(name = "token")
  private String tokenHash;

  @Transient
  private String rawToken;

  @ManyToOne
  @JoinColumn(name = "user_id", nullable = false)
  private UserAccount user;

  @Column(nullable = false)
  private OffsetDateTime createdAt;

  protected AuthToken() {
  }

  public AuthToken(UserAccount user, String rawToken, String tokenHash) {
    this.rawToken = rawToken;
    this.tokenHash = tokenHash;
    this.user = user;
    this.createdAt = OffsetDateTime.now();
  }

  public String getToken() {
    return rawToken;
  }

  public String getTokenHash() {
    return tokenHash;
  }

  public UserAccount getUser() {
    return user;
  }
}
