package ru.psu.psugram.api.users;

import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.auth.UserDto;

public record SearchUserDto(
  String id,
  String login,
  String tag,
  String phone,
  String displayName,
  String handle,
  String avatarUrl,
  String avatarFrameKey,
  boolean isOnline,
  String lastSeenAt,
  boolean isBlockedByMe,
  boolean hasBlockedMe,
  boolean verified
) {
  public static SearchUserDto from(UserAccount user) {
    return new SearchUserDto(
      user.getId(),
      user.getPhone(),
      "@" + user.getHandle(),
      user.getPhone(),
      user.getDisplayName(),
      user.getHandle(),
      UserDto.avatarUrl(user),
      null,
      false,
      null,
      false,
      false,
      user.isVerified()
    );
  }
}
