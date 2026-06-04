package ru.psu.psugram.api.message;

import java.time.OffsetDateTime;

public record MessageReportDto(
  String id,
  String messageId,
  String status,
  String reason,
  OffsetDateTime createdAt
) {
  public static MessageReportDto from(MessageReport report) {
    return new MessageReportDto(
      report.getId(),
      report.getMessage().getId(),
      report.getStatus().name(),
      report.getReason(),
      report.getCreatedAt()
    );
  }
}
