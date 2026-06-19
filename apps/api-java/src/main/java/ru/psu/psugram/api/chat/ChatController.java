package ru.psu.psugram.api.chat;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.psu.psugram.api.auth.AuthService;

@RestController
@RequestMapping("/api/chats")
public class ChatController {
  private final AuthService authService;
  private final ChatService chatService;

  public ChatController(AuthService authService, ChatService chatService) {
    this.authService = authService;
    this.chatService = chatService;
  }

  @GetMapping
  public List<ChatDto> list(@RequestHeader(value = "Authorization", required = false) String authorization) {
    return chatService.list(authService.requireUser(authorization));
  }

  @PostMapping
  public ChatDto create(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @Valid @RequestBody CreateChatRequest request
  ) {
    return chatService.create(authService.requireUser(authorization), request);
  }

  @PostMapping("/direct")
  public ChatDto openDirect(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @Valid @RequestBody OpenDirectChatRequest request
  ) {
    return chatService.openDirect(authService.requireUser(authorization), request);
  }

  @DeleteMapping("/{chatId}")
  public void deleteDirect(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable String chatId
  ) {
    chatService.deleteDirect(chatId, authService.requireUser(authorization));
  }
}
