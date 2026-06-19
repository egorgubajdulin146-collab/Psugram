package ru.psu.psugram.api.message;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.auth.UserAccountRepository;
import ru.psu.psugram.api.chat.ChatDto;
import ru.psu.psugram.api.chat.ChatService;
import ru.psu.psugram.api.chat.OpenDirectChatRequest;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:message-interactions-test;MODE=PostgreSQL;DATABASE_TO_UPPER=false;DB_CLOSE_DELAY=-1")
@Transactional
class MessageInteractionTests {
  @Autowired
  private UserAccountRepository users;

  @Autowired
  private ChatService chats;

  @Autowired
  private MessageService messages;

  @Test
  void replyAndForwardArePersisted() {
    UserAccount first = users.save(new UserAccount("+70000000011", "hash", "First", "message_first"));
    UserAccount second = users.save(new UserAccount("+70000000012", "hash", "Second", "message_second"));
    UserAccount third = users.save(new UserAccount("+70000000013", "hash", "Third", "message_third"));
    ChatDto sourceChat = chats.openDirect(first, new OpenDirectChatRequest(second.getId()));
    ChatDto targetChat = chats.openDirect(first, new OpenDirectChatRequest(third.getId()));

    MessageDto source = messages.send(first, sourceChat.id(), new SendMessageRequest("Исходное сообщение", null, "text"));
    MessageDto reply = messages.send(second, sourceChat.id(), new SendMessageRequest("Ответ", source.id(), "text"));
    MessageDto forwarded = messages.forward(first, source.id(), new ForwardMessageRequest(targetChat.id()));

    assertThat(reply.replyToMessageId()).isEqualTo(source.id());
    assertThat(messages.list(second, sourceChat.id()))
      .anyMatch((message) -> message.id().equals(reply.id()) && source.id().equals(message.replyToMessageId()));
    assertThat(messages.list(first, targetChat.id()))
      .anyMatch((message) -> message.id().equals(forwarded.id()) && message.text().equals("Исходное сообщение"));
  }
}
