package ru.psu.psugram.api.admin;

import java.time.OffsetDateTime;
import ru.psu.psugram.api.message.ChatMessage;
import ru.psu.psugram.api.message.MessageReport;

public record AdminMessageReportDto(
  String id,
  String status,
  String reason,
  String reporterUserId,
  String reporterName,
  String messageId,
  String senderUserId,
  String senderName,
  String kind,
  String text,
  String fileName,
  Long fileSize,
  String mediaUrl,
  String mimeType,
  OffsetDateTime messageCreatedAt,
  OffsetDateTime createdAt
) {
  public static AdminMessageReportDto from(MessageReport report) {
    ChatMessage message = report.getMessage();
    return new AdminMessageReportDto(
      report.getId(),
      report.getStatus().name(),
      report.getReason(),
      report.getReporter().getId(),
      report.getReporter().getDisplayName(),
      message.getId(),
      message.getSender().getId(),
      message.getSender().getDisplayName(),
      message.getKind(),
      message.getText(),
      message.getFileName(),
      message.getFileSize(),
      message.getStoredFileName() == null ? null : "/api/messages/" + message.getId() + "/attachment",
      message.getMimeType(),
      message.getCreatedAt(),
      report.getCreatedAt()
    );
  }
}
