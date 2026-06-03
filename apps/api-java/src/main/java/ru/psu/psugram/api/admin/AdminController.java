package ru.psu.psugram.api.admin;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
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
  public Map<String, Boolean> me(
    @RequestHeader(name = "Authorization", required = false) String authorization,
    HttpServletRequest request
  ) {
    return Map.of("admin", adminService.isAdmin(authService.requireUser(authorization), clientIp(request)));
  }

  @GetMapping("/overview")
  public AdminOverviewDto overview(
    @RequestHeader(name = "Authorization", required = false) String authorization,
    HttpServletRequest request
  ) {
    return adminService.overview(authService.requireUser(authorization), clientIp(request));
  }

  @GetMapping("/users")
  public List<AdminUserDto> users(
    @RequestHeader(name = "Authorization", required = false) String authorization,
    @RequestParam(name = "q", defaultValue = "") String query,
    HttpServletRequest request
  ) {
    UserAccount user = authService.requireUser(authorization);
    return adminService.users(user, clientIp(request), query);
  }

  @PatchMapping("/users/{userId}/verification")
  public AdminUserDto setUserVerified(
    @RequestHeader(name = "Authorization", required = false) String authorization,
    @PathVariable String userId,
    @RequestBody AdminVerifyUserRequest body,
    HttpServletRequest request
  ) {
    UserAccount user = authService.requireUser(authorization);
    return adminService.setUserVerified(user, clientIp(request), userId, body.verified());
  }

  @PatchMapping("/users/{userId}/ban")
  public AdminUserDto setUserBanned(
    @RequestHeader(name = "Authorization", required = false) String authorization,
    @PathVariable String userId,
    @RequestBody AdminBanUserRequest body,
    HttpServletRequest request
  ) {
    UserAccount user = authService.requireUser(authorization);
    return adminService.setUserBanned(user, clientIp(request), userId, body.banned());
  }

  @GetMapping("/chats")
  public List<AdminChatDto> chats(
    @RequestHeader(name = "Authorization", required = false) String authorization,
    HttpServletRequest request
  ) {
    return adminService.chats(authService.requireUser(authorization), clientIp(request));
  }

  @DeleteMapping("/groups/{groupId}")
  public void deleteGroup(
    @RequestHeader(name = "Authorization", required = false) String authorization,
    @PathVariable String groupId,
    HttpServletRequest request
  ) {
    adminService.deleteGroup(authService.requireUser(authorization), clientIp(request), groupId);
  }

  @GetMapping("/moderation/images")
  public List<AdminImageModerationDto> pendingImages(
    @RequestHeader(name = "Authorization", required = false) String authorization,
    HttpServletRequest request
  ) {
    return adminService.pendingImages(authService.requireUser(authorization), clientIp(request));
  }

  @PostMapping("/moderation/images/{messageId}/approve")
  public AdminImageModerationDto approveImage(
    @RequestHeader(name = "Authorization", required = false) String authorization,
    @PathVariable String messageId,
    @RequestBody(required = false) AdminModerationDecisionRequest body,
    HttpServletRequest request
  ) {
    return adminService.approveImage(
      authService.requireUser(authorization),
      clientIp(request),
      messageId,
      body == null ? null : body.reason()
    );
  }

  @PostMapping("/moderation/images/{messageId}/reject")
  public AdminImageModerationDto rejectImage(
    @RequestHeader(name = "Authorization", required = false) String authorization,
    @PathVariable String messageId,
    @RequestBody(required = false) AdminModerationDecisionRequest body,
    HttpServletRequest request
  ) {
    return adminService.rejectImage(
      authService.requireUser(authorization),
      clientIp(request),
      messageId,
      body == null ? null : body.reason()
    );
  }

  @GetMapping("/direct-chat")
  public AdminDirectChatViewDto directChat(
    @RequestHeader(name = "Authorization", required = false) String authorization,
    @RequestParam String firstUserId,
    @RequestParam String secondUserId,
    HttpServletRequest request
  ) {
    return adminService.directChat(
      authService.requireUser(authorization),
      clientIp(request),
      firstUserId,
      secondUserId
    );
  }

  private static String clientIp(HttpServletRequest request) {
    String realIp = request.getHeader("X-Real-IP");
    if (realIp != null && !realIp.isBlank()) {
      return realIp.trim();
    }

    String forwardedFor = request.getHeader("X-Forwarded-For");
    if (forwardedFor != null && !forwardedFor.isBlank()) {
      return forwardedFor.split(",")[0].trim();
    }

    return request.getRemoteAddr();
  }
}
