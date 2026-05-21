package ru.psu.psugram.api.system.calls;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.psu.psugram.api.auth.AuthService;
import ru.psu.psugram.api.auth.UserAccount;

@RestController
@RequestMapping("/api/system/calls")
public class CallIceController {
  private final AuthService authService;
  private final List<String> stunUrls;
  private final List<String> turnUrls;
  private final String turnUsername;
  private final String turnCredential;
  private final String turnSharedSecret;
  private final long turnTtlSeconds;

  public CallIceController(
    AuthService authService,
    @Value("${psugram.calls.stun-urls:stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302}") String stunUrls,
    @Value("${psugram.calls.turn-urls:}") String turnUrls,
    @Value("${psugram.calls.turn-username:}") String turnUsername,
    @Value("${psugram.calls.turn-credential:}") String turnCredential,
    @Value("${psugram.calls.turn-shared-secret:}") String turnSharedSecret,
    @Value("${psugram.calls.turn-ttl-seconds:3600}") long turnTtlSeconds
  ) {
    this.authService = authService;
    this.stunUrls = splitUrls(stunUrls);
    this.turnUrls = splitUrls(turnUrls);
    this.turnUsername = turnUsername.trim();
    this.turnCredential = turnCredential.trim();
    this.turnSharedSecret = turnSharedSecret.trim();
    this.turnTtlSeconds = Math.max(300, turnTtlSeconds);
  }

  @GetMapping("/ice-servers")
  public Map<String, List<CallIceServerDto>> iceServers(
    @RequestHeader(value = "Authorization", required = false) String authorization
  ) {
    UserAccount user = authService.requireUser(authorization);
    List<CallIceServerDto> servers = new ArrayList<>();
    if (!stunUrls.isEmpty()) {
      servers.add(new CallIceServerDto(stunUrls, null, null));
    }
    if (!turnUrls.isEmpty()) {
      servers.add(buildTurnServer(user));
    }

    return Map.of("iceServers", servers);
  }

  private CallIceServerDto buildTurnServer(UserAccount user) {
    if (!turnSharedSecret.isBlank()) {
      String username = (Instant.now().getEpochSecond() + turnTtlSeconds) + ":" + user.getId();
      return new CallIceServerDto(turnUrls, username, hmacSha1Base64(username, turnSharedSecret));
    }

    return new CallIceServerDto(turnUrls, turnUsername.isBlank() ? null : turnUsername, turnCredential.isBlank() ? null : turnCredential);
  }

  private String hmacSha1Base64(String value, String secret) {
    try {
      Mac mac = Mac.getInstance("HmacSHA1");
      mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA1"));
      return Base64.getEncoder().encodeToString(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
    } catch (Exception exception) {
      throw new IllegalStateException("Не удалось создать TURN credential", exception);
    }
  }

  private List<String> splitUrls(String value) {
    return java.util.Arrays.stream(value.split(","))
      .map(String::trim)
      .filter((url) -> !url.isBlank())
      .toList();
  }
}
