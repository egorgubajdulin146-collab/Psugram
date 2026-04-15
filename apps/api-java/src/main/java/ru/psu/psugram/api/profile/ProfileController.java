package ru.psu.psugram.api.profile;

import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.psu.psugram.api.auth.AuthService;
import ru.psu.psugram.api.auth.UserDto;

@RestController
@RequestMapping("/api/profile")
public class ProfileController {
  private final AuthService authService;
  private final ProfileService profileService;

  public ProfileController(AuthService authService, ProfileService profileService) {
    this.authService = authService;
    this.profileService = profileService;
  }

  @GetMapping("/me")
  public Map<String, UserDto> me(@RequestHeader(value = "Authorization", required = false) String authorization) {
    return Map.of("user", UserDto.from(authService.requireUser(authorization)));
  }

  @PatchMapping("/me")
  public Map<String, UserDto> updateMe(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @Valid @RequestBody ProfileUpdateRequest request
  ) {
    return Map.of("user", profileService.updateProfile(authService.requireUser(authorization), request));
  }
}
