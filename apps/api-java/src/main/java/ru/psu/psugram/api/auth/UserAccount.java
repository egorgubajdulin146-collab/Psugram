package ru.psu.psugram.api.auth;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "user_accounts")
public class UserAccount {
  @Id
  private String id;

  @Column(nullable = false, unique = true)
  private String phone;

  @Column(nullable = false)
  private String passwordHash;

  @Column(nullable = false)
  private String displayName;

  @Column(nullable = false, unique = true)
  private String handle;

  @Column(nullable = false)
  private boolean verified;

  private String studentTicket;

  @Column(nullable = false)
  private OffsetDateTime createdAt;

  protected UserAccount() {
  }

  public UserAccount(String phone, String passwordHash, String displayName, String handle) {
    this.id = UUID.randomUUID().toString();
    this.phone = phone;
    this.passwordHash = passwordHash;
    this.displayName = displayName;
    this.handle = handle;
    this.verified = false;
    this.createdAt = OffsetDateTime.now();
  }

  public String getId() {
    return id;
  }

  public String getPhone() {
    return phone;
  }

  public String getPasswordHash() {
    return passwordHash;
  }

  public String getDisplayName() {
    return displayName;
  }

  public void setDisplayName(String displayName) {
    this.displayName = displayName;
  }

  public String getHandle() {
    return handle;
  }

  public void setHandle(String handle) {
    this.handle = handle;
  }

  public boolean isVerified() {
    return verified;
  }

  public void setVerified(boolean verified) {
    this.verified = verified;
  }

  public String getStudentTicket() {
    return studentTicket;
  }

  public void setStudentTicket(String studentTicket) {
    this.studentTicket = studentTicket;
  }

  public OffsetDateTime getCreatedAt() {
    return createdAt;
  }
}
