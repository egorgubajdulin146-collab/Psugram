package ru.psu.psugram.api.auth;

import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.psu.psugram.api.shared.error.ApiException;

@Service
public class AuthService {
  private final UserAccountRepository users;
  private final AuthTokenRepository tokens;
  private final PasswordEncoder passwordEncoder;

  public AuthService(UserAccountRepository users, AuthTokenRepository tokens, PasswordEncoder passwordEncoder) {
    this.users = users;
    this.tokens = tokens;
    this.passwordEncoder = passwordEncoder;
  }

  @Transactional
  public AuthResponse register(RegisterRequest request) {
    String phone = normalizePhone(request.phone());
    if (users.existsByPhone(phone)) {
      throw new ApiException(HttpStatus.CONFLICT, "Пользователь с таким телефоном уже существует");
    }

    String handle = buildHandle(request.displayName());
    UserAccount user = new UserAccount(
      phone,
      passwordEncoder.encode(request.password()),
      request.displayName().trim(),
      handle
    );

    users.save(user);
    AuthToken token = tokens.save(new AuthToken(user));
    return new AuthResponse(token.getToken(), UserDto.from(user));
  }

  @Transactional
  public AuthResponse login(LoginRequest request) {
    UserAccount user = users.findByPhone(normalizePhone(request.phone()))
      .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Неверный телефон или пароль"));

    if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, "Неверный телефон или пароль");
    }

    AuthToken token = tokens.save(new AuthToken(user));
    return new AuthResponse(token.getToken(), UserDto.from(user));
  }

  public UserAccount requireUser(String authorizationHeader) {
    String token = extractBearerToken(authorizationHeader);
    return tokens.findByToken(token)
      .map(AuthToken::getUser)
      .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Нужна авторизация"));
  }

  private String extractBearerToken(String header) {
    if (header == null || !header.startsWith("Bearer ")) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, "Нужен заголовок Authorization: Bearer <token>");
    }

    String token = header.substring("Bearer ".length()).trim();
    if (token.isBlank()) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, "Пустой токен авторизации");
    }

    return token;
  }

  private String normalizePhone(String phone) {
    return phone.replaceAll("[^0-9+]", "");
  }

  private String buildHandle(String displayName) {
    String base = displayName.toLowerCase(Locale.ROOT)
      .replaceAll("[^a-z0-9а-я_]+", "_")
      .replaceAll("_+", "_")
      .replaceAll("^_+|_+$", "");

    if (base.length() < 3) {
      base = "psu";
    }

    String candidate = base.substring(0, Math.min(base.length(), 24));
    int suffix = 1;
    while (users.existsByHandle(candidate)) {
      candidate = base.substring(0, Math.min(base.length(), 20)) + "_" + suffix;
      suffix++;
    }

    return candidate;
  }
}
