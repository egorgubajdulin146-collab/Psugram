package ru.psu.psugram.api.admin;

import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import ru.psu.psugram.api.auth.AuthService;
import ru.psu.psugram.api.auth.UserAccount;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
  private final AuthService authService;
  private final AdminService adminService;

  public AdminController(AuthService authService, AdminService adminService) {
    this.authService = authService;
    this.adminService = adminService;
  }

  @GetMapping("/me")
  public Map<String, Boolean> me(@RequestHeader(name = "Authorization", required = false) String authorization) {
    return Map.of("admin", adminService.isAdmin(authService.requireUser(authorization)));
  }

  @GetMapping("/overview")
  public AdminOverviewDto overview(@RequestHeader(name = "Authorization", required = false) String authorization) {
    return adminService.overview(authService.requireUser(authorization));
  }

  @GetMapping("/users")
  public List<AdminUserDto> users(
    @RequestHeader(name = "Authorization", required = false) String authorization,
    @RequestParam(name = "q", defaultValue = "") String query
  ) {
    UserAccount user = authService.requireUser(authorization);
    return adminService.users(user, query);
  }

  @PatchMapping("/users/{userId}/verification")
  public AdminUserDto setUserVerified(
    @RequestHeader(name = "Authorization", required = false) String authorization,
    @PathVariable String userId,
    @RequestBody AdminVerifyUserRequest request
  ) {
    UserAccount user = authService.requireUser(authorization);
    return adminService.setUserVerified(user, userId, request.verified());
  }

  @PatchMapping("/users/{userId}/ban")
  public AdminUserDto setUserBanned(
    @RequestHeader(name = "Authorization", required = false) String authorization,
    @PathVariable String userId,
    @RequestBody AdminBanUserRequest request
  ) {
    UserAccount user = authService.requireUser(authorization);
    return adminService.setUserBanned(user, userId, request.banned());
  }

  @GetMapping("/chats")
  public List<AdminChatDto> chats(@RequestHeader(name = "Authorization", required = false) String authorization) {
    return adminService.chats(authService.requireUser(authorization));
  }

  @DeleteMapping("/groups/{groupId}")
  public void deleteGroup(
    @RequestHeader(name = "Authorization", required = false) String authorization,
    @PathVariable String groupId
  ) {
    adminService.deleteGroup(authService.requireUser(authorization), groupId);
  }
}
