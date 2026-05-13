package ru.psu.psugram.api.users;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import ru.psu.psugram.api.auth.AuthService;

@RestController
@RequestMapping("/api/users")
public class UsersController {
  private final AuthService authService;
  private final UsersService usersService;

  public UsersController(AuthService authService, UsersService usersService) {
    this.authService = authService;
    this.usersService = usersService;
  }

  @GetMapping("/search")
  public Map<String, List<SearchUserDto>> search(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestParam(defaultValue = "") String q
  ) {
    return Map.of("users", usersService.search(authService.requireUser(authorization), q));
  }

  @GetMapping("/{userId}/profile")
  public Map<String, UserProfileDto> profile(@PathVariable String userId) {
    return Map.of("user", usersService.profile(userId));
  }

  @GetMapping("/{userId}/avatar")
  public ResponseEntity<Resource> avatar(@PathVariable String userId) {
    AvatarDownload download = usersService.avatar(userId);
    String encodedName = URLEncoder.encode(download.fileName(), StandardCharsets.UTF_8).replace("+", "%20");

    return ResponseEntity.ok()
      .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename*=UTF-8''" + encodedName)
      .header(HttpHeaders.CACHE_CONTROL, "no-store, no-cache, must-revalidate, max-age=0")
      .header(HttpHeaders.PRAGMA, "no-cache")
      .contentType(MediaType.parseMediaType(download.mimeType()))
      .body(new FileSystemResource(download.path()));
  }
}
