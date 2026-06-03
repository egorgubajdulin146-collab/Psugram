package ru.psu.psugram.api.message;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.psu.psugram.api.chat.ChatDialog;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, String> {
  List<ChatMessage> findByChatOrderByCreatedAtAsc(ChatDialog chat);

  long countByStoredFileNameIsNotNull();

  @Query("""
    select m from ChatMessage m
    where m.storedFileName is not null
      and m.moderationStatus = :status
      and lower(coalesce(m.mimeType, '')) like 'image/%'
    order by m.createdAt asc
  """)
  List<ChatMessage> findImageAttachmentsByModerationStatus(
    @Param("status") MessageModerationStatus status
  );

  @Query("""
    select m from ChatMessage m
    where m.chat = :chat
      and lower(m.text) like lower(concat('%', :query, '%'))
    order by m.createdAt asc
  """)
  List<ChatMessage> searchByChatAndText(@Param("chat") ChatDialog chat, @Param("query") String query);

  void deleteByChat(ChatDialog chat);
}
