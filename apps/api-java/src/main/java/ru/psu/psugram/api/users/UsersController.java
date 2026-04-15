package ru.psu.psugram.api.users;

import java.util.List;
import java.util.Map;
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
}
