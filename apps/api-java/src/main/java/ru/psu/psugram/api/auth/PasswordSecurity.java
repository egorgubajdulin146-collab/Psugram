package ru.psu.psugram.api.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class PasswordSecurity {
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
    return passwordEncoder.encode(withPepper(password));
  }

  public boolean matches(String password, String passwordHash) {
    return passwordEncoder.matches(withPepper(password), passwordHash);
  }

  public boolean matchesLegacyWithoutPepper(String password, String passwordHash) {
    return passwordEncoder.matches(password, passwordHash);
  }

  private String withPepper(String password) {
    return password + "\u001f" + pepper;
  }
}
