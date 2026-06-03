package ru.psu.psugram.api.admin;

import java.util.List;

public record AdminDirectChatViewDto(
  String chatId,
  String firstUserId,
  String secondUserId,
  List<AdminDirectChatMessageDto> messages
) {
}
