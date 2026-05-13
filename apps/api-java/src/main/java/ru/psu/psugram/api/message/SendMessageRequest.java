package ru.psu.psugram.api.message;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record SendMessageRequest(
  @NotBlank @Size(max = 2000) String text,
  String replyToMessageId,
  @Size(max = 24) String kind
) {
}
