package ru.psu.psugram.api.chat;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.function.Function;
import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.auth.UserDto;

public record ChatDto(
  String id,
  String title,
  ChatType type,
  String ownerUserId,
  String peerUserId,
  String peerTitle,
  String peerHandle,
  String peerAvatarUrl,
  boolean peerIsOnline,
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
      null,
      false,
      1,
      "owner",
      chat.getCreatedAt()
    );
  }

  public static ChatDto from(ChatDialog chat, UserAccount currentUser, List<ChatMember> members) {
    return from(chat, currentUser, members, ignored -> false);
  }

  public static ChatDto from(
    ChatDialog chat,
    UserAccount currentUser,
    List<ChatMember> members,
    Function<UserAccount, Boolean> onlineResolver
  ) {
    UserAccount peer = chat.getType() == ChatType.DIRECT
      ? members.stream()
        .map(ChatMember::getUser)
        .filter((member) -> !member.getId().equals(currentUser.getId()))
        .findFirst()
        .orElse(null)
      : null;
    String currentUserRole = members.stream()
      .filter((member) -> member.getUser().getId().equals(currentUser.getId()))
      .findFirst()
      .map(ChatMember::getRole)
      .orElse(null);

    return new ChatDto(
      chat.getId(),
      chat.getType() == ChatType.DIRECT && peer != null ? peer.getDisplayName() : chat.getTitle(),
      chat.getType(),
      chat.getOwner().getId(),
      peer == null ? null : peer.getId(),
      peer == null ? null : peer.getDisplayName(),
      peer == null ? null : peer.getHandle(),
      peer == null ? null : UserDto.avatarUrl(peer),
      peer != null && Boolean.TRUE.equals(onlineResolver.apply(peer)),
      members.size(),
      currentUserRole,
      chat.getCreatedAt()
    );
  }
}
