package ru.psu.psugram.api.chat;

import java.time.OffsetDateTime;
import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.auth.UserDto;

public record ChatMemberDto(
  String userId,
  String displayName,
  String handle,
  String avatarUrl,
  boolean verified,
  boolean isOnline,
  String role,
  OffsetDateTime joinedAt
) {
  public static ChatMemberDto from(ChatMember member) {
    return from(member, false);
  }

  public static ChatMemberDto from(ChatMember member, boolean isOnline) {
    UserAccount user = member.getUser();
    return new ChatMemberDto(
      user.getId(),
      user.getDisplayName(),
      user.getHandle(),
      UserDto.avatarUrl(user),
      user.isVerified(),
      isOnline,
      member.getRole(),
      member.getJoinedAt()
    );
  }
}
