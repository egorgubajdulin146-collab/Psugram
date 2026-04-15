package ru.psu.psugram.api.profile;

import jakarta.validation.constraints.Size;

public record ProfileUpdateRequest(
  @Size(min = 2, max = 40) String displayName,
  @Size(min = 3, max = 32) String handle,
  @Size(max = 9) String studentTicket
) {
}
