package ru.psu.psugram.api.message;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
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

  @PostMapping(value = "/chat/{chatId}/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public MessageDto uploadAttachment(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable String chatId,
    @RequestPart("file") MultipartFile file,
    @RequestParam(defaultValue = "file") String messageType,
    @RequestParam(required = false) Double durationSec,
    @RequestParam(required = false) String replyToMessageId
  ) {
    return messageService.uploadAttachment(
      authService.requireUser(authorization),
      chatId,
      file,
      messageType,
      durationSec,
      replyToMessageId
    );
  }

  @GetMapping("/{messageId}/attachment")
  public ResponseEntity<Resource> downloadAttachment(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestParam(required = false) String token,
    @PathVariable String messageId,
    HttpServletRequest request
  ) {
    String authValue = authorization != null ? authorization : token == null ? null : "Bearer " + token;
    AttachmentDownload download = messageService.getAttachment(authService.requireUser(authValue), clientIp(request), messageId);
    String encodedName = URLEncoder.encode(download.fileName(), StandardCharsets.UTF_8).replace("+", "%20");

    return ResponseEntity.ok()
      .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename*=UTF-8''" + encodedName)
      .contentType(MediaType.parseMediaType(download.mimeType()))
      .body(new FileSystemResource(download.path()));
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

  @PostMapping("/{messageId}/pin/toggle")
  public MessageDto togglePin(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable String messageId
  ) {
    return messageService.togglePin(authService.requireUser(authorization), messageId);
  }

  @PostMapping("/{messageId}/reactions/toggle")
  public MessageDto toggleReaction(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable String messageId,
    @Valid @RequestBody ToggleReactionRequest request
  ) {
    return messageService.toggleReaction(authService.requireUser(authorization), messageId, request);
  }

  @PostMapping("/{messageId}/report")
  public MessageReportDto report(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @PathVariable String messageId,
    @RequestBody(required = false) ReportMessageRequest request
  ) {
    return messageService.report(
      authService.requireUser(authorization),
      messageId,
      request == null ? null : request.reason()
    );
  }
}
