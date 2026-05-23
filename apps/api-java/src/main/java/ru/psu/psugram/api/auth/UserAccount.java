package ru.psu.psugram.api.auth;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Convert;
import jakarta.persistence.Table;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "user_accounts")
public class UserAccount {
  @Id
  private String id;

  @Column(nullable = false, unique = true)
  @Convert(converter = SensitiveStringCrypto.class)
  private String phone;

  @Column(nullable = false)
  private String passwordHash;

  @Column(nullable = false)
  private String displayName;

  @Column(nullable = false, unique = true)
  private String handle;

  @Column(nullable = false)
  private boolean verified;

  private Boolean banned = Boolean.FALSE;

  @Convert(converter = SensitiveStringCrypto.class)
  private String studentTicket;

  private String avatarFileName;

  @Column(unique = true)
  private String avatarStoredFileName;

  private String avatarMimeType;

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

  public void setPhone(String phone) {
    this.phone = phone;
  }

  public String getPasswordHash() {
    return passwordHash;
  }

  public void setPasswordHash(String passwordHash) {
    this.passwordHash = passwordHash;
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

  public boolean isBanned() {
    return Boolean.TRUE.equals(banned);
  }

  public void setBanned(boolean banned) {
    this.banned = banned;
  }

  public String getStudentTicket() {
    return studentTicket;
  }

  public void setStudentTicket(String studentTicket) {
    this.studentTicket = studentTicket;
  }

  public String getAvatarFileName() {
    return avatarFileName;
  }

  public void setAvatarFileName(String avatarFileName) {
    this.avatarFileName = avatarFileName;
  }

  public String getAvatarStoredFileName() {
    return avatarStoredFileName;
  }

  public void setAvatarStoredFileName(String avatarStoredFileName) {
    this.avatarStoredFileName = avatarStoredFileName;
  }

  public String getAvatarMimeType() {
    return avatarMimeType;
  }

  public void setAvatarMimeType(String avatarMimeType) {
    this.avatarMimeType = avatarMimeType;
  }

  public OffsetDateTime getCreatedAt() {
    return createdAt;
  }
}
