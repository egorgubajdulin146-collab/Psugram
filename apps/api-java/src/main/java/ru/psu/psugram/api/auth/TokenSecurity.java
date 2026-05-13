package ru.psu.psugram.api.auth;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class TokenSecurity {
  private static final int TOKEN_BYTES = 32;
  private static final String HMAC_ALGORITHM = "HmacSHA256";

  private final SecureRandom secureRandom = new SecureRandom();
  private final SecretKeySpec tokenPepperKey;

  public TokenSecurity(@Value("${psugram.security.token-pepper}") String tokenPepper) {
    this.tokenPepperKey = new SecretKeySpec(tokenPepper.getBytes(StandardCharsets.UTF_8), HMAC_ALGORITHM);
  }

  public String generateToken() {
    byte[] bytes = new byte[TOKEN_BYTES];
    secureRandom.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }

  public String hashToken(String token) {
    try {
      Mac mac = Mac.getInstance(HMAC_ALGORITHM);
      mac.init(tokenPepperKey);
      return HexFormat.of().formatHex(mac.doFinal(token.getBytes(StandardCharsets.UTF_8)));
    } catch (Exception exception) {
      throw new IllegalStateException("Не удалось защитить auth token", exception);
    }
  }
}
