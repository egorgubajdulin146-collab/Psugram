package ru.psu.psugram.api.message;

import jakarta.validation.constraints.NotBlank;

public record ForwardMessageRequest(
  @NotBlank String targetChatId
) {
}
