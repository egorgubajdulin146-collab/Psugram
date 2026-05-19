package ru.psu.psugram.api.chat;

import java.time.OffsetDateTime;
import java.util.List;
import ru.psu.psugram.api.auth.UserAccount;

public record ChatDto(
  String id,
  String title,
  ChatType type,
  String ownerUserId,
  String peerUserId,
  String peerTitle,
  String peerHandle,
  int memberCount,
  String currentUserRole,
  OffsetDateTime createdAt
) {
  public static ChatDto from(ChatDialog chat) {
    return new ChatDto(
      chat.getId(),
      chat.getTitle(),
      chat.getType(),
      chat.getOwner().getId(),
      null,
      null,
      null,
      1,
      "owner",
      chat.getCreatedAt()
    );
  }

  public static ChatDto from(ChatDialog chat, UserAccount currentUser, List<ChatMember> members) {
    UserAccount peer = members.stream()
      .map(ChatMember::getUser)
      .filter((member) -> !member.getId().equals(currentUser.getId()))
      .findFirst()
      .orElse(null);
    String currentUserRole = members.stream()
      .filter((member) -> member.getUser().getId().equals(currentUser.getId()))
      .findFirst()
      .map(ChatMember::getRole)
      .orElse(null);

    return new ChatDto(
      chat.getId(),
      peer == null ? chat.getTitle() : peer.getDisplayName(),
      chat.getType(),
      chat.getOwner().getId(),
      peer == null ? null : peer.getId(),
      peer == null ? null : peer.getDisplayName(),
      peer == null ? null : peer.getHandle(),
      members.size(),
      currentUserRole,
      chat.getCreatedAt()
    );
  }
}
