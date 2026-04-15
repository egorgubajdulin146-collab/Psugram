package ru.psu.psugram.api.message;

import jakarta.validation.Valid;
import java.util.List;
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

@RestController
@RequestMapping("/api/messages")
public class MessageController {
  private final AuthService authService;
  private final MessageService messageService;

  public MessageController(AuthService authService, MessageService messageService) {
    this.authService = authService;
    this.messageService = messageService;
  }

  @GetMapping("/chat/{chatId}")
  public List<MessageDto> list(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable String chatId
  ) {
    return messageService.list(authService.requireUser(authorization), chatId);
  }

  @GetMapping("/chat/{chatId}/search")
  public List<MessageDto> search(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable String chatId,
    @RequestParam(defaultValue = "") String q
  ) {
    return messageService.search(authService.requireUser(authorization), chatId, q);
  }

  @PostMapping("/chat/{chatId}")
  public MessageDto send(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable String chatId,
    @Valid @RequestBody SendMessageRequest request
  ) {
    return messageService.send(authService.requireUser(authorization), chatId, request);
  }

  @PatchMapping("/{messageId}")
  public MessageDto edit(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable String messageId,
    @Valid @RequestBody EditMessageRequest request
  ) {
    return messageService.edit(authService.requireUser(authorization), messageId, request);
  }

  @DeleteMapping("/{messageId}")
  public void delete(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable String messageId
  ) {
    messageService.delete(authService.requireUser(authorization), messageId);
  }

  @PostMapping("/{messageId}/forward")
  public MessageDto forward(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable String messageId,
    @Valid @RequestBody ForwardMessageRequest request
  ) {
    return messageService.forward(authService.requireUser(authorization), messageId, request);
  }
}
