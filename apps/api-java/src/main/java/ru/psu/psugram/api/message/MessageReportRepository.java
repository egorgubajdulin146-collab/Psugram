package ru.psu.psugram.api.message;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import ru.psu.psugram.api.auth.UserAccount;

public interface MessageReportRepository extends JpaRepository<MessageReport, String> {
  boolean existsByMessageAndStatus(ChatMessage message, MessageReportStatus status);

  boolean existsByMessageAndReporter(ChatMessage message, UserAccount reporter);

  List<MessageReport> findByStatusOrderByCreatedAtAsc(MessageReportStatus status);

  void deleteByMessage(ChatMessage message);
}
