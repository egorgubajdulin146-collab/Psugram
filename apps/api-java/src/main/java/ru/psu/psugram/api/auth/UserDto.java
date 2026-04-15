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
      null,
      null,
      null,
      0,
      user.getCreatedAt(),
      null,
      user.isVerified(),
      user.getStudentTicket()
    );
  }
}
