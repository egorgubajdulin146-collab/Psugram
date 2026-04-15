package ru.psu.psugram.api.chat;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateChatRequest(
  @NotBlank @Size(min = 2, max = 60) String title,
  @NotNull ChatType type
) {
}
