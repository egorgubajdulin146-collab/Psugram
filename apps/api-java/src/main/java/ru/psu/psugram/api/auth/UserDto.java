package ru.psu.psugram.api.auth;

import java.time.OffsetDateTime;

public record UserDto(
  String id,
  String login,
  String tag,
  String phone,
  String displayName,
  String handle,
  String avatarUrl,
  String bannerUrl,
  String avatarFrameKey,
  int coinsBalance,
  OffsetDateTime createdAt,
  OffsetDateTime lastSeenAt,
  boolean verified,
  boolean banned,
  String studentTicket
) {
  public static UserDto from(UserAccount user) {
    return new UserDto(
      user.getId(),
      user.getPhone(),
      "@" + user.getHandle(),
      user.getPhone(),
      user.getDisplayName(),
      user.getHandle(),
      avatarUrl(user),
      null,
      null,
      0,
      user.getCreatedAt(),
      null,
      user.isVerified(),
      user.isBanned(),
      user.getStudentTicket()
    );
  }

  public static String avatarUrl(UserAccount user) {
    if (user.getAvatarStoredFileName() == null || user.getAvatarStoredFileName().isBlank()) {
      return null;
    }

    return "/api/users/" + user.getId() + "/avatar";
  }
}
