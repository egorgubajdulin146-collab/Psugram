package ru.psu.psugram.api.chat;

import org.springframework.data.jpa.repository.JpaRepository;

public interface ChatDialogRepository extends JpaRepository<ChatDialog, String> {
  long countByType(ChatType type);
}
