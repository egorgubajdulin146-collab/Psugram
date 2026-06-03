package ru.psu.psugram.api.admin;

import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.psu.psugram.api.auth.SystemAdminService;
import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.auth.UserAccountRepository;
import ru.psu.psugram.api.chat.ChatDialog;
import ru.psu.psugram.api.chat.ChatDialogRepository;
import ru.psu.psugram.api.chat.ChatMemberRepository;
import ru.psu.psugram.api.chat.ChatService;
import ru.psu.psugram.api.chat.ChatType;
import ru.psu.psugram.api.message.ChatMessage;
import ru.psu.psugram.api.message.ChatMessageRepository;
import ru.psu.psugram.api.message.MessageModerationStatus;
import ru.psu.psugram.api.realtime.RealtimeHub;
import ru.psu.psugram.api.shared.error.ApiException;

@Service
public class AdminService {
  private static final Logger LOGGER = LoggerFactory.getLogger(AdminService.class);

  private final SystemAdminService systemAdminService;
  private final UserAccountRepository users;
  private final ChatDialogRepository chats;
  private final ChatMemberRepository members;
  private final ChatMessageRepository messages;
  private final ChatService chatService;
  private final RealtimeHub realtimeHub;

  public AdminService(
    SystemAdminService systemAdminService,
    UserAccountRepository users,
    ChatDialogRepository chats,
    ChatMemberRepository members,
    ChatMessageRepository messages,
    ChatService chatService,
    RealtimeHub realtimeHub
  ) {
    this.systemAdminService = systemAdminService;
    this.users = users;
    this.chats = chats;
    this.members = members;
    this.messages = messages;
    this.chatService = chatService;
    this.realtimeHub = realtimeHub;
  }

  public boolean isAdmin(UserAccount user) {
    return isAdmin(user, null);
  }

  public boolean isAdmin(UserAccount user, String remoteIp) {
    return systemAdminService.isAdmin(user, remoteIp);
  }

  @Transactional(readOnly = true)
  public AdminOverviewDto overview(UserAccount currentUser, String remoteIp) {
    systemAdminService.requireAdmin(currentUser, remoteIp);
    return new AdminOverviewDto(
      users.count(),
      users.countByVerifiedTrue(),
      users.countByBannedTrue(),
      chats.count(),
      chats.countByType(ChatType.GROUP),
      chats.countByType(ChatType.DIRECT),
      messages.count(),
      messages.countByStoredFileNameIsNotNull()
    );
  }

  @Transactional(readOnly = true)
  public List<AdminUserDto> users(UserAccount currentUser, String remoteIp, String query) {
    systemAdminService.requireAdmin(currentUser, remoteIp);
    String q = normalizeQuery(query);
    List<UserAccount> found = q.isBlank()
      ? users.findAll(Sort.by(Sort.Direction.DESC, "createdAt"))
      : users.searchAllUsers(q);

    return found.stream()
      .limit(100)
      .map(AdminUserDto::from)
      .toList();
  }

  @Transactional(readOnly = true)
  public List<AdminChatDto> chats(UserAccount currentUser, String remoteIp) {
    systemAdminService.requireAdmin(currentUser, remoteIp);
    return chats.findAll(Sort.by(Sort.Direction.DESC, "createdAt")).stream()
      .limit(100)
      .sorted(Comparator.comparing(ChatDialog::getCreatedAt).reversed())
      .map((chat) -> AdminChatDto.from(chat, members.countByChat(chat)))
      .toList();
  }

  @Transactional
  public AdminUserDto setUserVerified(UserAccount currentUser, String remoteIp, String userId, boolean verified) {
    systemAdminService.requireAdmin(currentUser, remoteIp);
    UserAccount target = users.findById(userId)
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Пользователь не найден"));
    target.setVerified(verified);
    return AdminUserDto.from(users.save(target));
  }

  @Transactional
  public AdminUserDto setUserBanned(UserAccount currentUser, String remoteIp, String userId, boolean banned) {
    systemAdminService.requireAdmin(currentUser, remoteIp);
    if (currentUser.getId().equals(userId) && banned) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Нельзя заблокировать свой аккаунт");
    }

    UserAccount target = users.findById(userId)
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Пользователь не найден"));
    target.setBanned(banned);
    return AdminUserDto.from(users.save(target));
  }

  @Transactional
  public void deleteGroup(UserAccount currentUser, String remoteIp, String groupId) {
    systemAdminService.requireAdmin(currentUser, remoteIp);
    chatService.deleteGroup(groupId, currentUser);
  }

  @Transactional(readOnly = true)
  public List<AdminImageModerationDto> pendingImages(UserAccount currentUser, String remoteIp) {
    systemAdminService.requireAdmin(currentUser, remoteIp);
    return messages.findImageAttachmentsByModerationStatus(MessageModerationStatus.PENDING_MODERATION).stream()
      .limit(100)
      .map(AdminImageModerationDto::from)
      .toList();
  }

  @Transactional
  public AdminImageModerationDto approveImage(UserAccount currentUser, String remoteIp, String messageId, String reason) {
    return moderateImage(currentUser, remoteIp, messageId, MessageModerationStatus.APPROVED, reason);
  }

  @Transactional
  public AdminImageModerationDto rejectImage(UserAccount currentUser, String remoteIp, String messageId, String reason) {
    return moderateImage(currentUser, remoteIp, messageId, MessageModerationStatus.REJECTED, reason);
  }

  @Transactional(readOnly = true)
  public AdminDirectChatViewDto directChat(UserAccount currentUser, String remoteIp, String firstUserId, String secondUserId) {
    systemAdminService.requireAdmin(currentUser, remoteIp);
    UserAccount firstUser = findUser(firstUserId);
    UserAccount secondUser = findUser(secondUserId);
    if (firstUser.getId().equals(secondUser.getId())) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Нужно указать двух разных пользователей");
    }

    ChatDialog chat = members.findDirectChatsBetween(firstUser, secondUser).stream()
      .findFirst()
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Личный чат между пользователями не найден"));

    LOGGER.info(
      "Admin {} viewed direct chat {} between {} and {} from {}",
      currentUser.getId(),
      chat.getId(),
      firstUser.getId(),
      secondUser.getId(),
      remoteIp
    );

    return new AdminDirectChatViewDto(
      chat.getId(),
      firstUser.getId(),
      secondUser.getId(),
      messages.findByChatOrderByCreatedAtAsc(chat).stream()
        .map(AdminDirectChatMessageDto::from)
        .toList()
    );
  }

  private AdminImageModerationDto moderateImage(
    UserAccount currentUser,
    String remoteIp,
    String messageId,
    MessageModerationStatus status,
    String reason
  ) {
    systemAdminService.requireAdmin(currentUser, remoteIp);
    ChatMessage message = messages.findById(messageId)
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Сообщение не найдено"));
    if (message.getStoredFileName() == null || !isImage(message)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Модерировать через этот endpoint можно только изображения");
    }

    message.setModerationStatus(status);
    message.setModerationReason(normalizeModerationReason(status, reason));
    message.setModeratedByUserId(currentUser.getId());
    message.setModeratedAt(OffsetDateTime.now());
    ChatMessage saved = messages.save(message);
    realtimeHub.broadcastChatUpdated(saved.getChat(), "message.moderation", currentUser.getId(), saved.getId());
    return AdminImageModerationDto.from(saved);
  }

  private UserAccount findUser(String userId) {
    String normalized = normalizeQuery(userId);
    if (normalized.isBlank()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Нужно указать ID пользователя");
    }
    return users.findById(normalized)
      .or(() -> users.findByHandle(normalized.toLowerCase()))
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Пользователь не найден: " + normalized));
  }

  private boolean isImage(ChatMessage message) {
    String mimeType = message.getMimeType() == null ? "" : message.getMimeType().toLowerCase();
    return "image".equals(message.getKind()) || mimeType.startsWith("image/");
  }

  private String normalizeModerationReason(MessageModerationStatus status, String reason) {
    String normalized = reason == null ? "" : reason.trim();
    if (!normalized.isBlank()) {
      return normalized.length() > 240 ? normalized.substring(0, 240) : normalized;
    }
    return status == MessageModerationStatus.APPROVED
      ? "Изображение одобрено администратором"
      : "Изображение отклонено: запрещённый контент";
  }

  private static String normalizeQuery(String query) {
    return (query == null ? "" : query.trim())
      .replaceFirst("^@+", "")
      .replaceFirst("(?i)^id:", "");
  }
}
