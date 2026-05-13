package ru.psu.psugram.api.users;

import java.time.OffsetDateTime;
import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.auth.UserDto;

public record UserProfileDto(
  String id,
  String login,
  String tag,
  String phone,
  String displayName,
  String handle,
  String avatarUrl,
  String bannerUrl,
  String avatarFrameKey,
  boolean verified,
  OffsetDateTime createdAt,
  OffsetDateTime lastSeenAt,
  boolean isOnline,
  boolean isBlockedByMe,
  boolean hasBlockedMe
) {
  public static UserProfileDto from(UserAccount user) {
    return new UserProfileDto(
      user.getId(),
      user.getPhone(),
      "@" + user.getHandle(),
      user.getPhone(),
      user.getDisplayName(),
      user.getHandle(),
      UserDto.avatarUrl(user),
      null,
      null,
      user.isVerified(),
      user.getCreatedAt(),
      null,
      false,
      false,
      false
    );
  }
}
