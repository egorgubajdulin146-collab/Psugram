package ru.psu.psugram.api.message;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.chat.ChatDialog;
import ru.psu.psugram.api.chat.ChatService;
import ru.psu.psugram.api.shared.error.ApiException;

@Service
public class MessageService {
  private final ChatService chatService;
  private final ChatMessageRepository messages;

  public MessageService(ChatService chatService, ChatMessageRepository messages) {
    this.chatService = chatService;
    this.messages = messages;
  }

  @Transactional(readOnly = true)
  public List<MessageDto> list(UserAccount user, String chatId) {
    ChatDialog chat = chatService.requireMemberChat(chatId, user);
    return messages.findByChatOrderByCreatedAtAsc(chat).stream()
      .map((message) -> MessageDto.from(message, user.getId()))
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
      .map((message) -> MessageDto.from(message, user.getId()))
      .toList();
  }

  @Transactional
  public MessageDto send(UserAccount user, String chatId, SendMessageRequest request) {
    ChatDialog chat = chatService.requireMemberChat(chatId, user);
    ChatMessage message = messages.save(new ChatMessage(
      chat,
      user,
      request.text().trim(),
      request.replyToMessageId()
    ));

    return MessageDto.from(message, user.getId());
  }

  @Transactional
  public MessageDto edit(UserAccount user, String messageId, EditMessageRequest request) {
    ChatMessage message = requireOwnMessage(user, messageId);
    message.setText(request.text().trim());
    return MessageDto.from(messages.save(message), user.getId());
  }

  @Transactional
  public void delete(UserAccount user, String messageId) {
    ChatMessage message = requireOwnMessage(user, messageId);
    messages.delete(message);
  }

  @Transactional
  public MessageDto forward(UserAccount user, String messageId, ForwardMessageRequest request) {
    ChatMessage source = messages.findById(messageId)
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Сообщение не найдено"));

    chatService.requireMemberChat(source.getChat().getId(), user);
    ChatDialog targetChat = chatService.requireMemberChat(request.targetChatId(), user);

    ChatMessage forwarded = messages.save(new ChatMessage(
      targetChat,
      user,
      source.getText(),
      null
    ));

    return MessageDto.from(forwarded, user.getId());
  }

  private ChatMessage requireOwnMessage(UserAccount user, String messageId) {
    ChatMessage message = messages.findById(messageId)
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Сообщение не найдено"));

    chatService.requireMemberChat(message.getChat().getId(), user);
    if (!message.getSender().getId().equals(user.getId())) {
      throw new ApiException(HttpStatus.FORBIDDEN, "Можно менять только свои сообщения");
    }

    return message;
  }
}
