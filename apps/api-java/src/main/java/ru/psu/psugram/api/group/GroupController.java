package ru.psu.psugram.api.group;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.psu.psugram.api.auth.AuthService;
import ru.psu.psugram.api.chat.ChatDto;
import ru.psu.psugram.api.chat.ChatMemberDto;
import ru.psu.psugram.api.chat.ChatService;
import ru.psu.psugram.api.users.SearchUserDto;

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

  @GetMapping("/{groupId}/members")
  public List<ChatMemberDto> members(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable String groupId
  ) {
    return chatService.listGroupMembers(groupId, authService.requireUser(authorization));
  }

  @GetMapping("/{groupId}/member-candidates")
  public List<SearchUserDto> memberCandidates(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable String groupId,
    @RequestParam(name = "q", defaultValue = "") String query
  ) {
    return chatService.searchGroupMemberCandidates(groupId, authService.requireUser(authorization), query);
  }

  @PostMapping("/{groupId}/members")
  public ChatDto addMember(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable String groupId,
    @Valid @RequestBody GroupMemberRequest request
  ) {
    return chatService.addGroupMember(groupId, authService.requireUser(authorization), request.userId());
  }

  @DeleteMapping("/{groupId}/members/{userId}")
  public ChatDto removeMember(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable String groupId,
    @PathVariable String userId
  ) {
    return chatService.removeGroupMember(groupId, authService.requireUser(authorization), userId);
  }
}
