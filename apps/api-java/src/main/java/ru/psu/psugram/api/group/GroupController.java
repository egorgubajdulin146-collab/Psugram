package ru.psu.psugram.api.group;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.psu.psugram.api.auth.AuthService;
import ru.psu.psugram.api.chat.ChatService;

@RestController
@RequestMapping("/api/groups")
public class GroupController {
  private final AuthService authService;
  private final ChatService chatService;

  public GroupController(AuthService authService, ChatService chatService) {
    this.authService = authService;
    this.chatService = chatService;
  }

  @DeleteMapping("/{groupId}")
  public void delete(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable String groupId
  ) {
    chatService.deleteGroup(groupId, authService.requireUser(authorization));
  }
}
