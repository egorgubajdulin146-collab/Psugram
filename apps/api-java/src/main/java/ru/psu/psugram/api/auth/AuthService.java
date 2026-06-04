package ru.psu.psugram.api.auth;

import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.psu.psugram.api.shared.error.ApiException;

@Service
public class AuthService {
  private final UserAccountRepository users;
  private final AuthTokenRepository tokens;
  private final PasswordSecurity passwordSecurity;
  private final TokenSecurity tokenSecurity;

  public AuthService(
    UserAccountRepository users,
    AuthTokenRepository tokens,
    PasswordSecurity passwordSecurity,
    TokenSecurity tokenSecurity
  ) {
    this.users = users;
    this.tokens = tokens;
    this.passwordSecurity = passwordSecurity;
    this.tokenSecurity = tokenSecurity;
  }

  @Transactional
  public AuthResponse register(RegisterRequest request) {
    String phone = normalizePhone(request.phone());
    if (users.existsByPhone(phone) || users.countByStoredPhone(phone) > 0) {
      throw new ApiException(HttpStatus.CONFLICT, "Пользователь с таким телефоном уже существует");
    }

    String handle = buildHandle(request.displayName());
    UserAccount user = new UserAccount(
      phone,
      passwordSecurity.hash(request.password()),
      request.displayName().trim(),
      handle
    );

    users.save(user);
    return issueToken(user);
  }

  @Transactional
  public AuthResponse login(LoginRequest request) {
    String phone = normalizePhone(request.phone());
    UserAccount user = users.findByPhone(phone)
      .or(() -> users.findByStoredPhone(phone))
      .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Неверный телефон или пароль"));
    ensureActive(user);

    boolean passwordMatches = passwordSecurity.matches(request.password(), user.getPasswordHash());
    if (!passwordMatches && passwordSecurity.matchesLegacyWithoutPepper(request.password(), user.getPasswordHash())) {
      user.setPasswordHash(passwordSecurity.hash(request.password()));
      users.save(user);
      passwordMatches = true;
    }

    if (!passwordMatches) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, "Неверный телефон или пароль");
    }

    user.setPhone(phone);
    users.save(user);
    return issueToken(user);
  }

  public UserAccount requireUser(String authorizationHeader) {
    String token = extractBearerToken(authorizationHeader);
    UserAccount user = tokens.findByTokenHash(tokenSecurity.hashToken(token))
      .map(AuthToken::getUser)
      .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Нужна авторизация"));
    ensureActive(user);
    return user;
  }

  private AuthResponse issueToken(UserAccount user) {
    String rawToken = tokenSecurity.generateToken();
    tokens.save(new AuthToken(user, rawToken, tokenSecurity.hashToken(rawToken)));
    return new AuthResponse(rawToken, UserDto.from(user));
  }

  private void ensureActive(UserAccount user) {
    if (user.isBanned()) {
      throw new ApiException(HttpStatus.FORBIDDEN, "Вы нарушили правила, и ваш аккаунт заблокирован администратором");
    }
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
