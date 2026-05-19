package ru.psu.psugram.api.group;

import jakarta.validation.constraints.NotBlank;

public record GroupMemberRequest(
  @NotBlank String userId
) {
}
