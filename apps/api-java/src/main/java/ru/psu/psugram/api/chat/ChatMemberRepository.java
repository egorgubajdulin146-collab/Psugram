package ru.psu.psugram.api.chat;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.psu.psugram.api.auth.UserAccount;

public interface ChatMemberRepository extends JpaRepository<ChatMember, String> {
  List<ChatMember> findByUserOrderByJoinedAtDesc(UserAccount user);

  List<ChatMember> findByChat(ChatDialog chat);

  long countByChat(ChatDialog chat);

  Optional<ChatMember> findByChatAndUser(ChatDialog chat, UserAccount user);

  boolean existsByChatAndUser(ChatDialog chat, UserAccount user);

  void deleteByChat(ChatDialog chat);

  void deleteByChatAndUser(ChatDialog chat, UserAccount user);

  @Query("""
    select member.user.id from ChatMember member
    where member.chat = :chat
  """)
  List<String> findUserIdsByChat(@Param("chat") ChatDialog chat);

  @Query("""
    select member.user.id from ChatMember member
    where member.chat.id = :chatId
  """)
  List<String> findUserIdsByChatId(@Param("chatId") String chatId);

  @Query("""
    select distinct peer.user.id from ChatMember currentMember, ChatMember peer
    where currentMember.chat = peer.chat
      and currentMember.user.id = :userId
      and peer.user.id <> :userId
  """)
  List<String> findPeerUserIdsForUser(@Param("userId") String userId);

  @Query("""
    select firstMember.chat from ChatMember firstMember, ChatMember secondMember
    where firstMember.chat = secondMember.chat
      and firstMember.chat.type = ru.psu.psugram.api.chat.ChatType.DIRECT
      and firstMember.user = :firstUser
      and secondMember.user = :secondUser
  """)
  List<ChatDialog> findDirectChatsBetween(
    @Param("firstUser") UserAccount firstUser,
    @Param("secondUser") UserAccount secondUser
  );
}
