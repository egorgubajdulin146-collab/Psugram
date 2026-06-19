package ru.psu.psugram.api.chat;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;
import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.auth.UserAccountRepository;
import ru.psu.psugram.api.message.MessageService;
import ru.psu.psugram.api.message.SendMessageRequest;

@SpringBootTest
@Transactional
class ChatVisibilityTests {
  @Autowired
  private UserAccountRepository users;

  @Autowired
  private ChatService chats;

  @Autowired
  private MessageService messages;

  @Test
  void hiddenDirectChatReturnsOnlyAfterNewMessage() {
    UserAccount first = users.save(new UserAccount("+70000000001", "hash", "First", "first_test"));
    UserAccount second = users.save(new UserAccount("+70000000002", "hash", "Second", "second_test"));
    ChatDto chat = chats.openDirect(first, new OpenDirectChatRequest(second.getId()));

    chats.deleteDirect(chat.id(), first);

    assertThat(chats.list(first)).noneMatch((item) -> item.id().equals(chat.id()));
    assertThat(chats.list(second)).anyMatch((item) -> item.id().equals(chat.id()));

    messages.send(second, chat.id(), new SendMessageRequest("Новое сообщение", null, "text"));

    assertThat(chats.list(first)).anyMatch((item) -> item.id().equals(chat.id()));
    assertThat(chats.list(second)).anyMatch((item) -> item.id().equals(chat.id()));
  }
}
