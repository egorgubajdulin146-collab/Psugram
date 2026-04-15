package ru.psu.psugram.api.message;

import java.time.OffsetDateTime;

public record MessageDto(
  String id,
  String chatId,
  String senderUserId,
  String senderName,
  String text,
  String replyToMessageId,
  OffsetDateTime createdAt,
  OffsetDateTime editedAt,
  boolean mine
) {
  public static MessageDto from(ChatMessage message, String currentUserId) {
    return new MessageDto(
      message.getId(),
      message.getChat().getId(),
      message.getSender().getId(),
      message.getSender().getDisplayName(),
      message.getText(),
      message.getReplyToMessageId(),
      message.getCreatedAt(),
      message.getEditedAt(),
      message.getSender().getId().equals(currentUserId)
    );
  }
}
