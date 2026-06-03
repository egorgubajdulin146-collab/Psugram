package ru.psu.psugram.api.admin;

import java.time.OffsetDateTime;
import ru.psu.psugram.api.message.ChatMessage;

public record AdminDirectChatMessageDto(
  String id,
  String senderUserId,
  String senderName,
  String kind,
  String text,
  String fileName,
  String mimeType,
  String moderationStatus,
  OffsetDateTime createdAt,
  OffsetDateTime editedAt
) {
  public static AdminDirectChatMessageDto from(ChatMessage message) {
    return new AdminDirectChatMessageDto(
      message.getId(),
      message.getSender().getId(),
      message.getSender().getDisplayName(),
      message.getKind(),
      message.getText(),
      message.getFileName(),
      message.getMimeType(),
      message.getModerationStatus().name(),
      message.getCreatedAt(),
      message.getEditedAt()
    );
  }
}
