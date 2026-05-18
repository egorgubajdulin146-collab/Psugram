package ru.psu.psugram.api.realtime;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import ru.psu.psugram.api.auth.AuthToken;
import ru.psu.psugram.api.auth.AuthTokenRepository;
import ru.psu.psugram.api.auth.TokenSecurity;

@Component
public class RealtimeWebSocketHandler extends TextWebSocketHandler {
  private final AuthTokenRepository tokens;
  private final RealtimeHub hub;
  private final ObjectMapper objectMapper;
  private final TokenSecurity tokenSecurity;

  public RealtimeWebSocketHandler(
    AuthTokenRepository tokens,
    RealtimeHub hub,
    ObjectMapper objectMapper,
    TokenSecurity tokenSecurity
  ) {
    this.tokens = tokens;
    this.hub = hub;
    this.objectMapper = objectMapper;
    this.tokenSecurity = tokenSecurity;
  }

  @Override
  public void afterConnectionEstablished(WebSocketSession session) throws Exception {
    String token = extractQueryParam(session.getUri(), "token");
    AuthToken authToken = token == null ? null : tokens.findByTokenHash(tokenSecurity.hashToken(token)).orElse(null);
    if (authToken == null) {
      session.close(CloseStatus.POLICY_VIOLATION.withReason("Invalid token"));
      return;
    }

    String userId = authToken.getUser().getId();
    session.getAttributes().put("userId", userId);
    hub.addSession(userId, session);
    hub.sendReady(session);
  }

  @Override
  protected void handleTextMessage(WebSocketSession session, TextMessage message) throws Exception {
    String userId = sessionUserId(session);
    if (userId == null) {
      session.close(CloseStatus.POLICY_VIOLATION.withReason("Unauthenticated"));
      return;
    }

    JsonNode payload;
    try {
      payload = objectMapper.readTree(message.getPayload());
    } catch (IOException ignored) {
      return;
    }

    String eventType = payload.path("type").asText();
    if ("dm.call.signal".equals(eventType)) {
      hub.relayCallSignal(userId, payload);
      return;
    }

    if (!"typing".equals(eventType)) {
      return;
    }

    String chatId = payload.hasNonNull("dmId")
      ? payload.path("dmId").asText()
      : payload.path("chatId").asText();
    hub.broadcastTyping(userId, chatId, payload.path("isTyping").asBoolean(false));
  }

  @Override
  public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
    String userId = sessionUserId(session);
    if (userId != null) {
      hub.removeSession(userId, session);
    }
  }

  @Override
  public void handleTransportError(WebSocketSession session, Throwable exception) throws Exception {
    if (session.isOpen()) {
      session.close(CloseStatus.SERVER_ERROR);
    }
  }

  private String sessionUserId(WebSocketSession session) {
    Object userId = session.getAttributes().get("userId");
    return userId instanceof String value ? value : null;
  }

  private String extractQueryParam(URI uri, String name) {
    if (uri == null || uri.getRawQuery() == null) {
      return null;
    }

    for (String pair : uri.getRawQuery().split("&")) {
      String[] parts = pair.split("=", 2);
      String key = URLDecoder.decode(parts[0], StandardCharsets.UTF_8);
      if (!name.equals(key)) {
        continue;
      }

      return parts.length > 1 ? URLDecoder.decode(parts[1], StandardCharsets.UTF_8) : "";
    }

    return null;
  }
}
