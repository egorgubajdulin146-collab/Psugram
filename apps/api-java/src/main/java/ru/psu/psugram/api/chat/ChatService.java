package ru.psu.psugram.api.chat;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.psu.psugram.api.auth.SystemAdminService;
import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.auth.UserAccountRepository;
import ru.psu.psugram.api.users.SearchUserDto;
import ru.psu.psugram.api.message.ChatMessageRepository;
import ru.psu.psugram.api.realtime.RealtimeHub;
import ru.psu.psugram.api.shared.error.ApiException;

@Service
public class ChatService {
  private final ChatDialogRepository chats;
  private final ChatMemberRepository members;
  private final ChatMessageRepository messages;
  private final UserAccountRepository users;
  private final RealtimeHub realtimeHub;
  private final SystemAdminService systemAdminService;

  public ChatService(
    ChatDialogRepository chats,
    ChatMemberRepository members,
    ChatMessageRepository messages,
    UserAccountRepository users,
    RealtimeHub realtimeHub,
    SystemAdminService systemAdminService
  ) {
    this.chats = chats;
    this.members = members;
    this.messages = messages;
    this.users = users;
    this.realtimeHub = realtimeHub;
    this.systemAdminService = systemAdminService;
  }

  @Transactional
  public ChatDto create(UserAccount user, CreateChatRequest request) {
    ChatDialog chat = chats.save(new ChatDialog(request.title().trim(), request.type(), user));
    members.save(new ChatMember(chat, user, "owner"));
    realtimeHub.broadcastChatUpdated(chat, "chat.create", user.getId(), null);
    return toDto(chat, user);
  }

  @Transactional(readOnly = true)
  public List<ChatDto> list(UserAccount user) {
    return members.findByUserOrderByJoinedAtDesc(user).stream()
      .filter((member) -> !member.isHidden())
      .map(ChatMember::getChat)
      .map((chat) -> toDto(chat, user))
      .toList();
  }

  @Transactional
  public ChatDto openDirect(UserAccount user, OpenDirectChatRequest request) {
    UserAccount target = findUserByPublicIdentifier(request.targetUserId())
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Пользователь не найден"));

    if (target.getId().equals(user.getId())) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Чат с собой уже есть в избранном");
    }

    List<ChatDialog> existing = members.findDirectChatsBetween(user, target);
    if (!existing.isEmpty()) {
      ChatDialog chat = existing.get(0);
      members.findByChatAndUser(chat, user).ifPresent((member) -> {
        member.setHidden(false);
        members.save(member);
      });
      realtimeHub.broadcastChatUpdated(chat, "chat.open", user.getId(), null);
      return toDto(chat, user);
    }

    ChatDialog chat = chats.save(new ChatDialog(target.getDisplayName(), ChatType.DIRECT, user));
    members.save(new ChatMember(chat, user, "member"));
    members.save(new ChatMember(chat, target, "member"));
    realtimeHub.broadcastChatUpdated(chat, "chat.create", user.getId(), null);
    return toDto(chat, user);
  }

  @Transactional(readOnly = true)
  public ChatDialog requireMemberChat(String chatId, UserAccount user) {
    ChatDialog chat = chats.findById(chatId)
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Чат не найден"));

    if (!members.existsByChatAndUser(chat, user)) {
      throw new ApiException(HttpStatus.FORBIDDEN, "Нет доступа к этому чату");
    }

    return chat;
  }

  @Transactional
  public void deleteGroup(String chatId, UserAccount user) {
    ChatDialog chat = chats.findById(chatId)
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Чат не найден"));
    if (chat.getType() != ChatType.GROUP) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Удалять через этот endpoint можно только группы");
    }

    boolean canDelete = chat.getOwner().getId().equals(user.getId()) || systemAdminService.isAdmin(user);
    if (!canDelete) {
      throw new ApiException(HttpStatus.FORBIDDEN, "Удалить группу может только создатель или администратор системы");
    }

    messages.deleteByChat(chat);
    realtimeHub.broadcastChatUpdated(chat, "chat.delete", user.getId(), null);
    members.deleteByChat(chat);
    chats.delete(chat);
  }

  @Transactional
  public void deleteDirect(String chatId, UserAccount user) {
    ChatDialog chat = requireMemberChat(chatId, user);
    if (chat.getType() != ChatType.DIRECT) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Удалять через этот endpoint можно только личные чаты");
    }

    ChatMember member = members.findByChatAndUser(chat, user)
      .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "Нет доступа к этому чату"));
    member.setHidden(true);
    members.save(member);
    realtimeHub.broadcastChatUpdated(chat, "chat.delete", user.getId(), null);
  }

  @Transactional
  public void revealChatForMembers(ChatDialog chat) {
    List<ChatMember> hiddenMembers = members.findByChat(chat).stream()
      .filter(ChatMember::isHidden)
      .toList();
    if (hiddenMembers.isEmpty()) {
      return;
    }
    hiddenMembers.forEach((member) -> member.setHidden(false));
    members.saveAll(hiddenMembers);
  }

  @Transactional(readOnly = true)
  public List<ChatMemberDto> listGroupMembers(String chatId, UserAccount user) {
    ChatDialog chat = requireGroupMemberChat(chatId, user);
    return members.findByChat(chat).stream()
      .map((member) -> ChatMemberDto.from(member, realtimeHub.isUserOnline(member.getUser().getId())))
      .toList();
  }

  @Transactional(readOnly = true)
  public List<SearchUserDto> searchGroupMemberCandidates(String chatId, UserAccount user, String query) {
    ChatDialog chat = requireGroupOwnerChat(chatId, user);
    String q = query == null ? "" : query.trim().replaceFirst("^@+", "").replaceFirst("(?i)^id:", "");
    if (q.length() < 2) {
      return List.of();
    }

    Set<String> existingMemberIds = members.findUserIdsByChat(chat).stream().collect(java.util.stream.Collectors.toSet());
    return users.searchUsers(user.getId(), q).stream()
      .filter((candidate) -> !existingMemberIds.contains(candidate.getId()))
      .limit(20)
      .map(SearchUserDto::from)
      .toList();
  }

  @Transactional
  public ChatDto addGroupMember(String chatId, UserAccount user, String targetUserId) {
    ChatDialog chat = requireGroupOwnerChat(chatId, user);
    UserAccount target = findUserByPublicIdentifier(targetUserId)
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Пользователь не найден"));

    if (members.existsByChatAndUser(chat, target)) {
      throw new ApiException(HttpStatus.CONFLICT, "Пользователь уже в группе");
    }

    members.save(new ChatMember(chat, target, "member"));
    realtimeHub.broadcastChatUpdated(chat, "chat.member.add", user.getId(), null);
    return toDto(chat, user);
  }

  @Transactional
  public ChatDto removeGroupMember(String chatId, UserAccount user, String targetUserId) {
    ChatDialog chat = requireGroupOwnerChat(chatId, user);
    UserAccount target = users.findById(targetUserId)
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Пользователь не найден"));

    if (target.getId().equals(chat.getOwner().getId())) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Нельзя удалить создателя группы");
    }

    if (!members.existsByChatAndUser(chat, target)) {
      throw new ApiException(HttpStatus.NOT_FOUND, "Пользователь не состоит в группе");
    }

    members.deleteByChatAndUser(chat, target);
    realtimeHub.broadcastChatUpdated(chat, "chat.member.remove", user.getId(), null);
    return toDto(chat, user);
  }

  private Optional<UserAccount> findUserByPublicIdentifier(String value) {
    String identifier = normalizePublicIdentifier(value);
    if (identifier.isBlank()) {
      return Optional.empty();
    }

    Optional<UserAccount> byId = users.findById(identifier);
    if (byId.isPresent()) {
      return byId;
    }

    String lowerIdentifier = identifier.toLowerCase(java.util.Locale.ROOT);
    if (!lowerIdentifier.equals(identifier)) {
      byId = users.findById(lowerIdentifier);
      if (byId.isPresent()) {
        return byId;
      }
    }

    return users.findByHandle(lowerIdentifier);
  }

  private String normalizePublicIdentifier(String value) {
    if (value == null) {
      return "";
    }

    return value.trim()
      .replaceFirst("^@+", "")
      .replaceFirst("(?i)^id:", "")
      .replaceAll("\\s+", "");
  }

  private ChatDialog requireGroupMemberChat(String chatId, UserAccount user) {
    ChatDialog chat = requireMemberChat(chatId, user);
    if (chat.getType() != ChatType.GROUP) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Операция доступна только для группы");
    }
    return chat;
  }

  private ChatDialog requireGroupOwnerChat(String chatId, UserAccount user) {
    ChatDialog chat = requireGroupMemberChat(chatId, user);
    if (!chat.getOwner().getId().equals(user.getId())) {
      throw new ApiException(HttpStatus.FORBIDDEN, "Управлять участниками может только создатель группы");
    }
    return chat;
  }

  private ChatDto toDto(ChatDialog chat, UserAccount user) {
    return ChatDto.from(chat, user, members.findByChat(chat), (peer) -> realtimeHub.isUserOnline(peer.getId()));
  }
}
