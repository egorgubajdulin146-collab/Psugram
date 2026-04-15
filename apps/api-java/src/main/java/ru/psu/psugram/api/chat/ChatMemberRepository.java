package ru.psu.psugram.api.chat;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import ru.psu.psugram.api.auth.UserAccount;

public interface ChatMemberRepository extends JpaRepository<ChatMember, String> {
  List<ChatMember> findByUserOrderByJoinedAtDesc(UserAccount user);

  boolean existsByChatAndUser(ChatDialog chat, UserAccount user);

  void deleteByChat(ChatDialog chat);
}
