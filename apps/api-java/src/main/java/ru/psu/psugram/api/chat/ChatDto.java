package ru.psu.psugram.api.chat;

import java.time.OffsetDateTime;

public record ChatDto(
  String id,
  String title,
  ChatType type,
  String ownerUserId,
  OffsetDateTime createdAt
) {
  public static ChatDto from(ChatDialog chat) {
    return new ChatDto(
      chat.getId(),
      chat.getTitle(),
      chat.getType(),
      chat.getOwner().getId(),
      chat.getCreatedAt()
    );
  }
}
