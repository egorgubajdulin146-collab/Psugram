package ru.psu.psugram.api.chat;

import jakarta.validation.constraints.NotBlank;

public record OpenDirectChatRequest(
  @NotBlank String targetUserId
) {
}
