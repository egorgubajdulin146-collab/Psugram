package ru.psu.psugram.api.profile;

import java.io.IOException;
import java.io.InputStream;
import java.util.Locale;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import ru.psu.psugram.api.auth.PasswordSecurity;
import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.auth.UserAccountRepository;
import ru.psu.psugram.api.auth.UserDto;
import ru.psu.psugram.api.shared.error.ApiException;

@Service
public class ProfileService {
  private static final long MAX_AVATAR_BYTES = 5L * 1024L * 1024L;
  private static final Set<String> ALLOWED_AVATAR_MIME_TYPES = Set.of(
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif"
  );

  private final UserAccountRepository users;
  private final StudentTicketValidator studentTicketValidator;
  private final PasswordSecurity passwordSecurity;
  private final Path avatarStorageDir;

  public ProfileService(
    UserAccountRepository users,
    StudentTicketValidator studentTicketValidator,
    PasswordSecurity passwordSecurity,
    @Value("${psugram.uploads.avatars-dir:./data/avatars}") String avatarStorageDir
  ) {
    this.users = users;
    this.studentTicketValidator = studentTicketValidator;
    this.passwordSecurity = passwordSecurity;
    this.avatarStorageDir = Path.of(avatarStorageDir).toAbsolutePath().normalize();
  }

  @Transactional
  public UserDto updateProfile(UserAccount user, ProfileUpdateRequest request) {
    if (request.displayName() != null && !request.displayName().isBlank()) {
      user.setDisplayName(request.displayName().trim());
    }

    if (request.handle() != null && !request.handle().isBlank()) {
      String handle = normalizeHandle(request.handle());
      users.findByHandle(handle).ifPresent((existing) -> {
        if (!existing.getId().equals(user.getId())) {
          throw new ApiException(HttpStatus.CONFLICT, "Этот ID уже занят");
        }
      });
      user.setHandle(handle);
    }

    if (request.studentTicket() != null && !request.studentTicket().isBlank()) {
      String ticket = studentTicketValidator.normalize(request.studentTicket());
      if (!studentTicketValidator.isValid(ticket)) {
        throw new ApiException(HttpStatus.BAD_REQUEST, "Номер студенческого билета не прошёл проверку");
      }
      user.setStudentTicket(ticket);
      user.setVerified(true);
    }

    boolean hasCurrentPassword = request.currentPassword() != null && !request.currentPassword().isBlank();
    boolean hasNewPassword = request.newPassword() != null && !request.newPassword().isBlank();
    if (hasCurrentPassword || hasNewPassword) {
      if (!hasCurrentPassword || !hasNewPassword) {
        throw new ApiException(HttpStatus.BAD_REQUEST, "Для смены пароля нужны текущий и новый пароль");
      }

      boolean passwordMatches = passwordSecurity.matches(request.currentPassword(), user.getPasswordHash());
      if (!passwordMatches && passwordSecurity.matchesLegacyWithoutPepper(request.currentPassword(), user.getPasswordHash())) {
        passwordMatches = true;
      }
      if (!passwordMatches) {
        throw new ApiException(HttpStatus.UNAUTHORIZED, "Текущий пароль неверный");
      }

      user.setPasswordHash(passwordSecurity.hash(request.newPassword()));
    }

    return UserDto.from(users.save(user));
  }

  @Transactional
  public UserDto uploadAvatar(UserAccount user, MultipartFile avatar) {
    if (avatar == null || avatar.isEmpty()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Файл пустой");
    }
    if (avatar.getSize() > MAX_AVATAR_BYTES) {
      throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "Фото профиля слишком большое");
    }

    String mimeType = normalizeAvatarMimeType(avatar.getContentType());
    String originalName = sanitizeFileName(avatar.getOriginalFilename());
    String extension = extensionFrom(originalName, mimeType);
    String storedFileName = UUID.randomUUID() + extension;
    Path target = avatarStorageDir.resolve(storedFileName).normalize();
    if (!target.startsWith(avatarStorageDir)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Некорректное имя файла");
    }

    try {
      Files.createDirectories(avatarStorageDir);
      try (InputStream input = avatar.getInputStream()) {
        Files.copy(input, target, StandardCopyOption.REPLACE_EXISTING);
      }
    } catch (IOException exception) {
      throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Не удалось сохранить фото профиля");
    }

    user.setAvatarFileName(originalName);
    user.setAvatarStoredFileName(storedFileName);
    user.setAvatarMimeType(mimeType);
    return UserDto.from(users.save(user));
  }

  private String normalizeHandle(String value) {
    String handle = value.toLowerCase(Locale.ROOT)
      .replaceFirst("^@+", "")
      .replaceAll("[^a-z0-9_]", "_")
      .replaceAll("_+", "_")
      .replaceAll("^_+|_+$", "");

    if (handle.length() < 3) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "ID должен быть минимум 3 символа");
    }

    return handle;
  }

  private String normalizeAvatarMimeType(String value) {
    String mimeType = value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    if (!ALLOWED_AVATAR_MIME_TYPES.contains(mimeType)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "Загрузите изображение JPG, PNG, WEBP или GIF");
    }
    return mimeType;
  }

  private String sanitizeFileName(String value) {
    String fileName = value == null ? "avatar" : value.trim();
    fileName = fileName.replaceAll("[^a-zA-Z0-9а-яА-ЯёЁ._ -]", "_").replaceAll("\\s+", " ").trim();
    if (fileName.isBlank()) {
      return "avatar";
    }
    return fileName.length() > 120 ? fileName.substring(0, 120) : fileName;
  }

  private String extensionFrom(String fileName, String mimeType) {
    int dotIndex = fileName.lastIndexOf('.');
    if (dotIndex >= 0 && dotIndex < fileName.length() - 1) {
      String extension = fileName.substring(dotIndex).toLowerCase(Locale.ROOT);
      if (extension.matches("\\.(jpe?g|png|webp|gif)")) {
        return extension;
      }
    }

    return switch (mimeType) {
      case "image/jpeg" -> ".jpg";
      case "image/png" -> ".png";
      case "image/webp" -> ".webp";
      case "image/gif" -> ".gif";
      default -> ".img";
    };
  }
}
