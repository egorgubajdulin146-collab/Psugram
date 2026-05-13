package ru.psu.psugram.api.auth;

import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.http.MediaType;
import org.springframework.web.multipart.MultipartFile;
import ru.psu.psugram.api.profile.ProfileService;
import ru.psu.psugram.api.profile.ProfileUpdateRequest;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
  private final AuthService authService;
  private final ProfileService profileService;

  public AuthController(AuthService authService, ProfileService profileService) {
    this.authService = authService;
    this.profileService = profileService;
  }

  @PostMapping("/register")
  public AuthResponse register(@Valid @RequestBody RegisterRequest request) {
    return authService.register(request);
  }

  @PostMapping("/login")
  public AuthResponse login(@Valid @RequestBody LoginRequest request) {
    return authService.login(request);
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

  @PostMapping(value = "/me/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public Map<String, UserDto> uploadAvatar(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestPart("avatar") MultipartFile avatar
  ) {
    return Map.of("user", profileService.uploadAvatar(authService.requireUser(authorization), avatar));
  }
}
