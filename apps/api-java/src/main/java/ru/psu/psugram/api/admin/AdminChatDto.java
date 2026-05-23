package ru.psu.psugram.api.admin;

import java.time.OffsetDateTime;
import ru.psu.psugram.api.chat.ChatDialog;
import ru.psu.psugram.api.chat.ChatType;

public record AdminChatDto(
  String id,
  String title,
  ChatType type,
  String ownerUserId,
  String ownerName,
  String ownerHandle,
  long memberCount,
  OffsetDateTime createdAt
) {
  public static AdminChatDto from(ChatDialog chat, long memberCount) {
    return new AdminChatDto(
      chat.getId(),
      chat.getTitle(),
      chat.getType(),
      chat.getOwner().getId(),
      chat.getOwner().getDisplayName(),
      chat.getOwner().getHandle(),
      memberCount,
      chat.getCreatedAt()
    );
  }
}
