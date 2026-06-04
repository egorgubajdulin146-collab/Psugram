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
import jakarta.persistence.UniqueConstraint;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;
import ru.psu.psugram.api.auth.UserAccount;

@Entity
@Table(
  name = "message_reports",
  uniqueConstraints = @UniqueConstraint(columnNames = { "message_id", "reporter_user_id" })
)
public class MessageReport {
  @Id
  private String id;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "message_id", nullable = false)
  @OnDelete(action = OnDeleteAction.CASCADE)
  private ChatMessage message;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "reporter_user_id", nullable = false)
  private UserAccount reporter;

  @Column(nullable = false, length = 500)
  private String reason;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false)
  private MessageReportStatus status;

  private String reviewedByUserId;

  private OffsetDateTime reviewedAt;

  @Column(length = 500)
  private String reviewComment;

  @Column(nullable = false)
  private OffsetDateTime createdAt;

  protected MessageReport() {
  }

  public MessageReport(ChatMessage message, UserAccount reporter, String reason) {
    this.id = UUID.randomUUID().toString();
    this.message = message;
    this.reporter = reporter;
    this.reason = reason;
    this.status = MessageReportStatus.PENDING;
    this.createdAt = OffsetDateTime.now();
  }

  public String getId() {
    return id;
  }

  public ChatMessage getMessage() {
    return message;
  }

  public UserAccount getReporter() {
    return reporter;
  }

  public String getReason() {
    return reason;
  }

  public MessageReportStatus getStatus() {
    return status;
  }

  public void setStatus(MessageReportStatus status) {
    this.status = status;
  }

  public String getReviewedByUserId() {
    return reviewedByUserId;
  }

  public void setReviewedByUserId(String reviewedByUserId) {
    this.reviewedByUserId = reviewedByUserId;
  }

  public OffsetDateTime getReviewedAt() {
    return reviewedAt;
  }

  public void setReviewedAt(OffsetDateTime reviewedAt) {
    this.reviewedAt = reviewedAt;
  }

  public String getReviewComment() {
    return reviewComment;
  }

  public void setReviewComment(String reviewComment) {
    this.reviewComment = reviewComment;
  }

  public OffsetDateTime getCreatedAt() {
    return createdAt;
  }
}
