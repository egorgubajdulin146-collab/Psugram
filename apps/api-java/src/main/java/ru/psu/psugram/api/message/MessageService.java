package ru.psu.psugram.api.message;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import ru.psu.psugram.api.auth.SystemAdminService;
import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.chat.ChatDialog;
import ru.psu.psugram.api.chat.ChatService;
import ru.psu.psugram.api.realtime.RealtimeHub;
import ru.psu.psugram.api.shared.error.ApiException;

@Service
public class MessageService {
  private static final TypeReference<LinkedHashMap<String, List<String>>> REACTIONS_TYPE = new TypeReference<>() {
  };
  private static final Set<String> ATTACHMENT_KINDS = Set.of("file", "voice", "video_note", "sticker");
  private static final Set<String> TEXT_KINDS = Set.of("text", "sticker");
  private static final long MAX_ATTACHMENT_BYTES = 25L * 1024L * 1024L;

  private final ChatService chatService;
  private final ChatMessageRepository messages;
  private final ObjectMapper objectMapper;
  private final RealtimeHub realtimeHub;
  private final ProfanityFilterService profanityFilter;
  private final SystemAdminService systemAdminService;
  private final MessageReportRepository reports;
  private final Path attachmentStorageDir;

  public MessageService(
    ChatService chatService,
    ChatMessageRepository messages,
    ObjectMapper objectMapper,
    RealtimeHub realtimeHub,
    ProfanityFilterService profanityFilter,
    SystemAdminService systemAdminService,
    MessageReportRepository reports,
    @Value("${psugram.uploads.message-attachments-dir:./data/message-attachments}") String attachmentStorageDir
  ) {
    this.chatService = chatService;
    this.messages = messages;
    this.objectMapper = objectMapper;
    this.realtimeHub = realtimeHub;
    this.profanityFilter = profanityFilter;
    this.systemAdminService = systemAdminService;
    this.reports = reports;
    this.attachmentStorageDir = Path.of(attachmentStorageDir).toAbsolutePath().normalize();
  }

  @Transactional(readOnly = true)
  public List<MessageDto> list(UserAccount user, String chatId) {
    ChatDialog chat = chatService.requireMemberChat(chatId, user);
    return messages.findByChatOrderByCreatedAtAsc(chat).stream()
      .map((message) -> toDto(message, user))
      .toList();
  }

  @Transactional(readOnly = true)
  public List<MessageDto> search(UserAccount user, String chatId, String query) {
    ChatDialog chat = chatService.requireMemberChat(chatId, user);
    String q = query == null ? "" : query.trim();
    if (q.length() < 2) {
      return List.of();
    }

    return messages.searchByChatAndText(chat, q).stream()
      .limit(50)
      .map((message) -> toDto(message, user))
      .toList();
  }

  @Transactional
  public MessageDto send(UserAccount user, String chatId, SendMessageRequest request) {
    ChatDialog chat = chatService.requireMemberChat(chatId, user);
    chatService.revealChatForMembers(chat);
    ChatMessage message = messages.save(new ChatMessage(
      chat,
      user,
      profanityFilter.mask(request.text().trim()),
      requireReplyMessageId(chat, request.replyToMessageId()),
      normalizeTextKind(request.kind())
    ));

    realtimeHub.broadcastChatUpdated(chat, "message.send", user.getId(), message.getId());
    return toDto(message, user);
  }

  @Transactional
  public MessageDto uploadAttachment(
    UserAccount user,
    String chatId,
    MultipartFile file,
    String requestedKind,
    Double durationSec,
    String replyToMessageId
  ) {
    ChatDialog chat = chatService.requireMemberChat(chatId, user);
    chatService.revealChatForMembers(chat);
    if (file == null || file.isEmpty()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Файл пустой");
    }
    if (file.getSize() > MAX_ATTACHMENT_BYTES) {
      throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "Файл слишком большой");
    }

    String normalizedMimeType = normalizeMimeType(file.getContentType());
    String kind = normalizeAttachmentKind(requestedKind, normalizedMimeType);
    String originalName = sanitizeFileName(file.getOriginalFilename());
    String extension = extensionFrom(originalName);
    String storedFileName = UUID.randomUUID() + extension;
    Path target = attachmentStorageDir.resolve(storedFileName).normalize();
    if (!target.startsWith(attachmentStorageDir)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Некорректное имя файла");
    }

    try {
      Files.createDirectories(attachmentStorageDir);
      try (InputStream input = file.getInputStream()) {
        Files.copy(input, target, StandardCopyOption.REPLACE_EXISTING);
      }
    } catch (IOException exception) {
      throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Не удалось сохранить файл");
    }

    ChatMessage pendingMessage = new ChatMessage(
      chat,
      user,
      kind,
      originalName,
      storedFileName,
      normalizedMimeType,
      file.getSize(),
      normalizeDuration(kind, durationSec)
    );
    pendingMessage.setReplyToMessageId(requireReplyMessageId(chat, replyToMessageId));
    ChatMessage message = messages.save(pendingMessage);
    realtimeHub.broadcastChatUpdated(chat, "message.attachment", user.getId(), message.getId());
    return toDto(message, user);
  }

  @Transactional(readOnly = true)
  public AttachmentDownload getAttachment(UserAccount user, String remoteIp, String messageId) {
    ChatMessage message = messages.findById(messageId)
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Сообщение не найдено"));
    boolean admin = systemAdminService.isAdmin(user, remoteIp);
    if (!admin || !reports.existsByMessageAndStatus(message, MessageReportStatus.PENDING)) {
      chatService.requireMemberChat(message.getChat().getId(), user);
    }
    if (message.getStoredFileName() == null || message.getStoredFileName().isBlank()) {
      throw new ApiException(HttpStatus.NOT_FOUND, "Вложение не найдено");
    }
    Path path = attachmentStorageDir.resolve(message.getStoredFileName()).normalize();
    if (!path.startsWith(attachmentStorageDir) || !Files.isRegularFile(path)) {
      throw new ApiException(HttpStatus.NOT_FOUND, "Файл вложения не найден");
    }

    return new AttachmentDownload(
      path,
      message.getFileName() == null ? "attachment" : message.getFileName(),
      normalizeMimeType(message.getMimeType())
    );
  }

  @Transactional
  public MessageDto edit(UserAccount user, String messageId, EditMessageRequest request) {
    ChatMessage message = requireOwnMessage(user, messageId);
    message.setText(profanityFilter.mask(request.text().trim()));
    ChatMessage saved = messages.save(message);
    realtimeHub.broadcastChatUpdated(saved.getChat(), "message.edit", user.getId(), saved.getId());
    return toDto(saved, user);
  }

  @Transactional
  public void delete(UserAccount user, String messageId) {
    ChatMessage message = requireOwnMessage(user, messageId);
    ChatDialog chat = message.getChat();
    messages.delete(message);
    realtimeHub.broadcastChatUpdated(chat, "message.delete", user.getId(), messageId);
  }

  @Transactional
  public MessageDto forward(UserAccount user, String messageId, ForwardMessageRequest request) {
    ChatMessage source = messages.findById(messageId)
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Сообщение не найдено"));

    chatService.requireMemberChat(source.getChat().getId(), user);
    ChatDialog targetChat = chatService.requireMemberChat(request.targetChatId(), user);
    chatService.revealChatForMembers(targetChat);

    ChatMessage forwarded = messages.save(ChatMessage.forwarded(targetChat, user, source));

    realtimeHub.broadcastChatUpdated(targetChat, "message.forward", user.getId(), forwarded.getId());
    return toDto(forwarded, user);
  }

  @Transactional
  public MessageDto togglePin(UserAccount user, String messageId) {
    ChatMessage message = requireMemberMessage(user, messageId);
    message.setPinned(!message.isPinned());
    ChatMessage saved = messages.save(message);
    realtimeHub.broadcastChatUpdated(saved.getChat(), "message.pin", user.getId(), saved.getId());
    return toDto(saved, user);
  }

  @Transactional
  public MessageDto toggleReaction(UserAccount user, String messageId, ToggleReactionRequest request) {
    ChatMessage message = requireMemberMessage(user, messageId);
    LinkedHashMap<String, List<String>> reactions = readReactionState(message);
    String emoji = request.emoji().trim();
    List<String> userIds = new ArrayList<>(reactions.getOrDefault(emoji, List.of()));

    if (userIds.contains(user.getId())) {
      userIds.remove(user.getId());
    } else {
      userIds.add(user.getId());
    }

    if (userIds.isEmpty()) {
      reactions.remove(emoji);
    } else {
      reactions.put(emoji, userIds);
    }

    message.setReactionsJson(writeReactionState(reactions));
    ChatMessage saved = messages.save(message);
    realtimeHub.broadcastChatUpdated(saved.getChat(), "message.reaction", user.getId(), saved.getId());
    return toDto(saved, user);
  }

  @Transactional
  public MessageReportDto report(UserAccount user, String messageId, String reason) {
    ChatMessage message = requireMemberMessage(user, messageId);
    if (message.getSender().getId().equals(user.getId())) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Нельзя отправить жалобу на своё сообщение");
    }
    if (reports.existsByMessageAndReporter(message, user)) {
      throw new ApiException(HttpStatus.CONFLICT, "Вы уже отправили жалобу на это сообщение");
    }

    MessageReport report = reports.save(new MessageReport(message, user, normalizeReportReason(reason)));
    return MessageReportDto.from(report);
  }

  private ChatMessage requireMemberMessage(UserAccount user, String messageId) {
    ChatMessage message = messages.findById(messageId)
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Сообщение не найдено"));

    chatService.requireMemberChat(message.getChat().getId(), user);
    return message;
  }

  private ChatMessage requireOwnMessage(UserAccount user, String messageId) {
    ChatMessage message = requireMemberMessage(user, messageId);
    if (!message.getSender().getId().equals(user.getId())) {
      throw new ApiException(HttpStatus.FORBIDDEN, "Можно менять только свои сообщения");
    }

    return message;
  }

  private String requireReplyMessageId(ChatDialog chat, String replyToMessageId) {
    if (replyToMessageId == null || replyToMessageId.isBlank()) {
      return null;
    }

    ChatMessage replyMessage = messages.findById(replyToMessageId)
      .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Сообщение для ответа не найдено"));
    if (!replyMessage.getChat().getId().equals(chat.getId())) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Нельзя ответить на сообщение из другого чата");
    }
    return replyMessage.getId();
  }

  private MessageDto toDto(ChatMessage message, UserAccount user) {
    return MessageDto.from(message, user.getId(), toReactionDtos(message, user.getId()));
  }

  private String normalizeReportReason(String reason) {
    String normalized = reason == null ? "" : reason.trim();
    if (normalized.isBlank()) {
      return "Пользователь сообщил о возможном нарушении";
    }
    return normalized.length() > 500 ? normalized.substring(0, 500) : normalized;
  }

  private List<MessageReactionDto> toReactionDtos(ChatMessage message, String currentUserId) {
    return readReactionState(message).entrySet().stream()
      .filter((entry) -> !entry.getValue().isEmpty())
      .map((entry) -> new MessageReactionDto(
        entry.getKey(),
        entry.getValue().size(),
        entry.getValue().contains(currentUserId)
      ))
      .toList();
  }

  private LinkedHashMap<String, List<String>> readReactionState(ChatMessage message) {
    String raw = message.getReactionsJson();
    if (raw == null || raw.isBlank()) {
      return new LinkedHashMap<>();
    }

    try {
      return objectMapper.readValue(raw, REACTIONS_TYPE);
    } catch (JsonProcessingException ignored) {
      return new LinkedHashMap<>();
    }
  }

  private String writeReactionState(Map<String, List<String>> reactions) {
    try {
      return objectMapper.writeValueAsString(reactions);
    } catch (JsonProcessingException exception) {
      throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Не удалось сохранить реакцию");
    }
  }

  private String normalizeAttachmentKind(String value, String mimeType) {
    String normalized = value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    if (normalized.equals("attachment") || normalized.equals("image")) {
      return "file";
    }
    if (ATTACHMENT_KINDS.contains(normalized)) {
      return normalized;
    }
    if (mimeType != null && mimeType.toLowerCase(Locale.ROOT).startsWith("image/")) {
      return "file";
    }
    return "file";
  }

  private String normalizeTextKind(String value) {
    String normalized = value == null ? "text" : value.trim().toLowerCase(Locale.ROOT);
    return TEXT_KINDS.contains(normalized) ? normalized : "text";
  }

  private String sanitizeFileName(String value) {
    String fileName = value == null ? "attachment" : value.trim();
    fileName = fileName.replaceAll("[^a-zA-Z0-9а-яА-ЯёЁ._ -]", "_").replaceAll("\\s+", " ").trim();
    if (fileName.isBlank()) {
      return "attachment";
    }
    return fileName.length() > 160 ? fileName.substring(0, 160) : fileName;
  }

  private String extensionFrom(String fileName) {
    int dotIndex = fileName.lastIndexOf('.');
    if (dotIndex < 0 || dotIndex == fileName.length() - 1) {
      return ".bin";
    }
    String extension = fileName.substring(dotIndex).toLowerCase(Locale.ROOT);
    return extension.length() > 12 ? ".bin" : extension;
  }

  private String normalizeMimeType(String value) {
    if (value == null || value.isBlank()) {
      return "application/octet-stream";
    }

    String mimeType = value.trim().toLowerCase(Locale.ROOT);
    int parametersIndex = mimeType.indexOf(';');
    if (parametersIndex >= 0) {
      mimeType = mimeType.substring(0, parametersIndex).trim();
    }

    return mimeType.matches("[a-z0-9!#$&^_.+-]+/[a-z0-9!#$&^_.+-]+")
      ? mimeType
      : "application/octet-stream";
  }

  private Double normalizeDuration(String kind, Double durationSec) {
    if (!kind.equals("voice") && !kind.equals("video_note")) {
      return null;
    }
    if (durationSec == null || durationSec.isNaN() || durationSec.isInfinite() || durationSec <= 0) {
      return null;
    }
    return Math.min(durationSec, 3600);
  }
}
