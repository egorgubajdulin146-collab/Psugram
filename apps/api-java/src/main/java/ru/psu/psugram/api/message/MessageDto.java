package ru.psu.psugram.api.message;

import java.time.OffsetDateTime;
import java.util.List;

public record MessageDto(
  String id,
  String chatId,
  String senderUserId,
  String senderName,
  String kind,
  String text,
  Double durationSec,
  String fileName,
  Long fileSize,
  String mediaUrl,
  String mimeType,
  String replyToMessageId,
  boolean pinned,
  List<MessageReactionDto> reactions,
  OffsetDateTime createdAt,
  OffsetDateTime editedAt,
  boolean mine
) {
  public static MessageDto from(ChatMessage message, String currentUserId, List<MessageReactionDto> reactions) {
    return new MessageDto(
      message.getId(),
      message.getChat().getId(),
      message.getSender().getId(),
      message.getSender().getDisplayName(),
      message.getKind(),
      message.getText(),
      message.getDurationSec(),
      message.getFileName(),
      message.getFileSize(),
      message.getStoredFileName() == null ? null : "/api/messages/" + message.getId() + "/attachment",
      message.getMimeType(),
      message.getReplyToMessageId(),
      message.isPinned(),
      reactions,
      message.getCreatedAt(),
      message.getEditedAt(),
      message.getSender().getId().equals(currentUserId)
    );
  }
}
