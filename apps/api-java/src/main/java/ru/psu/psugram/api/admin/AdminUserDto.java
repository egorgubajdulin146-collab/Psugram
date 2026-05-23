package ru.psu.psugram.api.admin;

import java.time.OffsetDateTime;
import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.auth.UserDto;

public record AdminUserDto(
  String id,
  String displayName,
  String handle,
  String avatarUrl,
  boolean verified,
  boolean banned,
  OffsetDateTime createdAt
) {
  public static AdminUserDto from(UserAccount user) {
    return new AdminUserDto(
      user.getId(),
      user.getDisplayName(),
      user.getHandle(),
      UserDto.avatarUrl(user),
      user.isVerified(),
      user.isBanned(),
      user.getCreatedAt()
    );
  }
}
