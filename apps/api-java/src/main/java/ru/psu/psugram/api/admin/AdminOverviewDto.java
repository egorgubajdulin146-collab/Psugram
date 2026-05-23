package ru.psu.psugram.api.admin;

public record AdminOverviewDto(
  long users,
  long verifiedUsers,
  long bannedUsers,
  long chats,
  long groups,
  long directChats,
  long messages,
  long attachments
) {
}
