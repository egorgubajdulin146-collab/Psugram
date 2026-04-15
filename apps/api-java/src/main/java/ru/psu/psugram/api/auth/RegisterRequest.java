package ru.psu.psugram.api.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RegisterRequest(
  @NotBlank String phone,
  @NotBlank @Size(min = 6, max = 80) String password,
  @NotBlank @Size(min = 2, max = 40) String displayName
) {
}
