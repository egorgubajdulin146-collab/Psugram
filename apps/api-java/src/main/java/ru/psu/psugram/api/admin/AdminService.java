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
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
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
import ru.psu.psugram.api.message.MessageReport;
import ru.psu.psugram.api.message.MessageReportRepository;
import ru.psu.psugram.api.message.MessageReportStatus;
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
  private final MessageReportRepository reports;
  private final ChatService chatService;
  private final RealtimeHub realtimeHub;

  public AdminService(
    SystemAdminService systemAdminService,
    UserAccountRepository users,
    ChatDialogRepository chats,
    ChatMemberRepository members,
    ChatMessageRepository messages,
    MessageReportRepository reports,
    ChatService chatService,
    RealtimeHub realtimeHub
  ) {
    this.systemAdminService = systemAdminService;
    this.users = users;
    this.chats = chats;
    this.members = members;
    this.messages = messages;
    this.reports = reports;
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
  public List<AdminMessageReportDto> reports(UserAccount currentUser, String remoteIp) {
    systemAdminService.requireAdmin(currentUser, remoteIp);
    List<MessageReport> pending = reports.findByStatusOrderByCreatedAtAsc(MessageReportStatus.PENDING);
    pending.forEach((report) -> LOGGER.info(
      "Admin {} viewed reported message {} from report {} at {}",
      currentUser.getId(),
      report.getMessage().getId(),
      report.getId(),
      remoteIp
    ));
    return pending.stream()
      .limit(100)
      .map(AdminMessageReportDto::from)
      .toList();
  }

  @Transactional
  public AdminMessageReportDto resolveReport(UserAccount currentUser, String remoteIp, String reportId, String comment) {
    systemAdminService.requireAdmin(currentUser, remoteIp);
    MessageReport report = requireReport(reportId);
    ChatMessage message = report.getMessage();
    UserAccount sender = message.getSender();
    ChatDialog chat = message.getChat();
    if (currentUser.getId().equals(sender.getId())) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Нельзя подтвердить жалобу на своё сообщение");
    }

    report.setStatus(MessageReportStatus.RESOLVED);
    report.setReviewedByUserId(currentUser.getId());
    report.setReviewedAt(OffsetDateTime.now());
    report.setReviewComment(normalizeReviewComment(comment));
    AdminMessageReportDto result = AdminMessageReportDto.from(report);

    sender.setBanned(true);
    users.save(sender);
    reports.deleteByMessage(message);
    messages.delete(message);

    LOGGER.warn(
      "Admin {} confirmed report {} for message {}; sender {} was banned and message was deleted from {}",
      currentUser.getId(),
      reportId,
      message.getId(),
      sender.getId(),
      remoteIp
    );

    afterCommit(() -> {
      realtimeHub.broadcastChatUpdated(chat, "message.delete", currentUser.getId(), message.getId());
      realtimeHub.broadcastAccountBanned(sender.getId(), "Вы нарушили правила, и ваш аккаунт заблокирован");
    });
    return result;
  }

  @Transactional
  public AdminMessageReportDto dismissReport(UserAccount currentUser, String remoteIp, String reportId, String comment) {
    return reviewReport(currentUser, remoteIp, reportId, MessageReportStatus.DISMISSED, comment);
  }

  private AdminMessageReportDto reviewReport(
    UserAccount currentUser,
    String remoteIp,
    String reportId,
    MessageReportStatus status,
    String comment
  ) {
    systemAdminService.requireAdmin(currentUser, remoteIp);
    MessageReport report = requireReport(reportId);
    report.setStatus(status);
    report.setReviewedByUserId(currentUser.getId());
    report.setReviewedAt(OffsetDateTime.now());
    report.setReviewComment(normalizeReviewComment(comment));
    MessageReport saved = reports.save(report);

    LOGGER.info(
      "Admin {} changed report {} for message {} to {} from {}",
      currentUser.getId(),
      saved.getId(),
      saved.getMessage().getId(),
      status,
      remoteIp
    );

    return AdminMessageReportDto.from(saved);
  }

  private MessageReport requireReport(String reportId) {
    return reports.findById(reportId)
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Жалоба не найдена"));
  }

  private void afterCommit(Runnable action) {
    if (!TransactionSynchronizationManager.isSynchronizationActive()) {
      action.run();
      return;
    }

    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
      @Override
      public void afterCommit() {
        action.run();
      }
    });
  }

  private String normalizeReviewComment(String comment) {
    String normalized = comment == null ? "" : comment.trim();
    return normalized.length() > 500 ? normalized.substring(0, 500) : normalized;
  }

  private static String normalizeQuery(String query) {
    return (query == null ? "" : query.trim())
      .replaceFirst("^@+", "")
      .replaceFirst("(?i)^id:", "");
  }
}
