package ru.psu.psugram.api.realtime;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {
  private final RealtimeWebSocketHandler realtimeHandler;

  public WebSocketConfig(RealtimeWebSocketHandler realtimeHandler) {
    this.realtimeHandler = realtimeHandler;
  }

  @Override
  public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
    registry
      .addHandler(realtimeHandler, "/ws")
      .setAllowedOriginPatterns("*");
  }
}
