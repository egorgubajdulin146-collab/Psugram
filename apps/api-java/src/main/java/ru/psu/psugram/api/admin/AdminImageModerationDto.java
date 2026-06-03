package ru.psu.psugram.api.admin;

import java.time.OffsetDateTime;
import ru.psu.psugram.api.message.ChatMessage;

public record AdminImageModerationDto(
  String id,
  String chatId,
  String senderUserId,
  String senderName,
  String fileName,
  Long fileSize,
  String mediaUrl,
  String mimeType,
  String moderationStatus,
  String moderationReason,
  OffsetDateTime createdAt
) {
  public static AdminImageModerationDto from(ChatMessage message) {
    return new AdminImageModerationDto(
      message.getId(),
      message.getChat().getId(),
      message.getSender().getId(),
      message.getSender().getDisplayName(),
      message.getFileName(),
      message.getFileSize(),
      "/api/messages/" + message.getId() + "/attachment",
      message.getMimeType(),
      message.getModerationStatus().name(),
      message.getModerationReason(),
      message.getCreatedAt()
    );
  }
}
