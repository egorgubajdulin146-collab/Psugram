package ru.psu.psugram.api.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class PasswordSecurity {
  private static final int BCRYPT_MAX_BYTES = 72;

  private final PasswordEncoder passwordEncoder;
  private final String pepper;

  public PasswordSecurity(
    PasswordEncoder passwordEncoder,
    @Value("${psugram.security.password-pepper}") String pepper
  ) {
    this.passwordEncoder = passwordEncoder;
    this.pepper = pepper;
  }

  public String hash(String password) {
    return passwordEncoder.encode(prehashWithPepper(password));
  }

  public boolean matches(String password, String passwordHash) {
    if (passwordEncoder.matches(prehashWithPepper(password), passwordHash)) {
      return true;
    }

    String legacyPepperedPassword = withPepper(password);
    return utf8Length(legacyPepperedPassword) <= BCRYPT_MAX_BYTES
      && passwordEncoder.matches(legacyPepperedPassword, passwordHash);
  }

  public boolean matchesLegacyWithoutPepper(String password, String passwordHash) {
    return utf8Length(password) <= BCRYPT_MAX_BYTES
      && passwordEncoder.matches(password, passwordHash);
  }

  private String withPepper(String password) {
    return password + "\u001f" + pepper;
  }

  private String prehashWithPepper(String password) {
    try {
      byte[] digest = MessageDigest
        .getInstance("SHA-256")
        .digest(withPepper(password).getBytes(StandardCharsets.UTF_8));
      return Base64.getEncoder().encodeToString(digest);
    } catch (Exception exception) {
      throw new IllegalStateException("Не удалось подготовить пароль к хэшированию", exception);
    }
  }

  private int utf8Length(String value) {
    return value.getBytes(StandardCharsets.UTF_8).length;
  }
}
