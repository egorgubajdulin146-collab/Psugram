package ru.psu.psugram.api.chat;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.auth.UserAccountRepository;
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

  public ChatService(
    ChatDialogRepository chats,
    ChatMemberRepository members,
    ChatMessageRepository messages,
    UserAccountRepository users,
    RealtimeHub realtimeHub
  ) {
    this.chats = chats;
    this.members = members;
    this.messages = messages;
    this.users = users;
    this.realtimeHub = realtimeHub;
  }

  @Transactional
  public ChatDto create(UserAccount user, CreateChatRequest request) {
    ChatDialog chat = chats.save(new ChatDialog(request.title().trim(), request.type(), user));
    members.save(new ChatMember(chat, user, "owner"));
    realtimeHub.broadcastChatUpdated(chat, "chat.create", user.getId(), null);
    return ChatDto.from(chat);
  }

  @Transactional(readOnly = true)
  public List<ChatDto> list(UserAccount user) {
    return members.findByUserOrderByJoinedAtDesc(user).stream()
      .map(ChatMember::getChat)
      .map((chat) -> ChatDto.from(chat, user, members.findByChat(chat)))
      .toList();
  }

  @Transactional
  public ChatDto openDirect(UserAccount user, OpenDirectChatRequest request) {
    UserAccount target = users.findById(request.targetUserId())
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Пользователь не найден"));

    if (target.getId().equals(user.getId())) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Чат с собой уже есть в избранном");
    }

    List<ChatDialog> existing = members.findDirectChatsBetween(user, target);
    if (!existing.isEmpty()) {
      ChatDialog chat = existing.get(0);
      realtimeHub.broadcastChatUpdated(chat, "chat.open", user.getId(), null);
      return ChatDto.from(chat, user, members.findByChat(chat));
    }

    ChatDialog chat = chats.save(new ChatDialog(target.getDisplayName(), ChatType.DIRECT, user));
    members.save(new ChatMember(chat, user, "member"));
    members.save(new ChatMember(chat, target, "member"));
    realtimeHub.broadcastChatUpdated(chat, "chat.create", user.getId(), null);
    return ChatDto.from(chat, user, members.findByChat(chat));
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
    ChatDialog chat = requireMemberChat(chatId, user);
    if (chat.getType() != ChatType.GROUP) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Удалять через этот endpoint можно только группы");
    }

    if (!chat.getOwner().getId().equals(user.getId())) {
      throw new ApiException(HttpStatus.FORBIDDEN, "Удалить группу может только владелец");
    }

    messages.deleteByChat(chat);
    realtimeHub.broadcastChatUpdated(chat, "chat.delete", user.getId(), null);
    members.deleteByChat(chat);
    chats.delete(chat);
  }
}
