package ru.psu.psugram.api.realtime;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import ru.psu.psugram.api.chat.ChatDialog;
import ru.psu.psugram.api.chat.ChatDialogRepository;
import ru.psu.psugram.api.chat.ChatMemberRepository;

@Service
public class RealtimeHub {
  private final ConcurrentMap<String, Set<WebSocketSession>> sessionsByUserId = new ConcurrentHashMap<>();
  private final ChatMemberRepository members;
  private final ChatDialogRepository chats;
  private final ObjectMapper objectMapper;

  public RealtimeHub(ChatMemberRepository members, ChatDialogRepository chats, ObjectMapper objectMapper) {
    this.members = members;
    this.chats = chats;
    this.objectMapper = objectMapper;
  }

  public void addSession(String userId, WebSocketSession session) {
    sessionsByUserId
      .computeIfAbsent(userId, ignored -> ConcurrentHashMap.newKeySet())
      .add(session);
  }

  public void removeSession(String userId, WebSocketSession session) {
    Set<WebSocketSession> sessions = sessionsByUserId.get(userId);
    if (sessions == null) {
      return;
    }

    sessions.remove(session);
    if (sessions.isEmpty()) {
      sessionsByUserId.remove(userId, sessions);
    }
  }

  public void sendReady(WebSocketSession session) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("type", "ws.ready");
    payload.put("at", Instant.now().toString());
    send(session, payload);
  }

  @Transactional(readOnly = true)
  public void broadcastChatUpdated(ChatDialog chat, String reason, String actorUserId, String messageId) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("type", "dm.updated");
    payload.put("dmId", chat.getId());
    payload.put("reason", reason);
    payload.put("actorUserId", actorUserId);
    if (messageId != null && !messageId.isBlank()) {
      payload.put("messageId", messageId);
    }
    payload.put("at", Instant.now().toString());

    broadcast(members.findUserIdsByChat(chat), payload);
  }

  @Transactional(readOnly = true)
  public void broadcastTyping(String actorUserId, String chatId, boolean isTyping) {
    if (chatId == null || chatId.isBlank()) {
      return;
    }

    ChatDialog chat = chats.findById(chatId).orElse(null);
    if (chat == null) {
      return;
    }

    List<String> userIds = members.findUserIdsByChatId(chatId);
    if (!userIds.contains(actorUserId)) {
      return;
    }

    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("type", "typing");
    payload.put("dmId", chat.getId());
    payload.put("userId", actorUserId);
    payload.put("isTyping", isTyping);
    payload.put("at", Instant.now().toString());

    broadcast(
      userIds.stream().filter((userId) -> !userId.equals(actorUserId)).toList(),
      payload
    );
  }

  private void broadcast(List<String> userIds, Map<String, Object> payload) {
    for (String userId : userIds) {
      Set<WebSocketSession> sessions = sessionsByUserId.get(userId);
      if (sessions == null || sessions.isEmpty()) {
        continue;
      }

      for (WebSocketSession session : sessions) {
        send(session, payload);
      }
    }
  }

  private void send(WebSocketSession session, Map<String, Object> payload) {
    if (!session.isOpen()) {
      return;
    }

    try {
      String json = objectMapper.writeValueAsString(payload);
      synchronized (session) {
        if (session.isOpen()) {
          session.sendMessage(new TextMessage(json));
        }
      }
    } catch (JsonProcessingException ignored) {
      // Static event payloads should always be serializable.
    } catch (IOException ignored) {
      // Reconnect and polling on the client cover transient realtime failures.
    }
  }
}
