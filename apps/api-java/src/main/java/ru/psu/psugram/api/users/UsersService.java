package ru.psu.psugram.api.users;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.auth.UserAccountRepository;
import ru.psu.psugram.api.shared.error.ApiException;

@Service
public class UsersService {
  private final UserAccountRepository users;
  private final Path avatarStorageDir;

  public UsersService(
    UserAccountRepository users,
    @Value("${psugram.uploads.avatars-dir:./data/avatars}") String avatarStorageDir
  ) {
    this.users = users;
    this.avatarStorageDir = Path.of(avatarStorageDir).toAbsolutePath().normalize();
  }

  @Transactional(readOnly = true)
  public List<SearchUserDto> search(UserAccount currentUser, String query) {
    String q = normalizeSearchQuery(query);
    if (q.length() < 2) {
      return List.of();
    }

    return users.searchUsers(currentUser.getId(), q).stream()
      .limit(20)
      .map(SearchUserDto::from)
      .toList();
  }

  private String normalizeSearchQuery(String query) {
    if (query == null) {
      return "";
    }

    return query.trim()
      .replaceFirst("^@+", "")
      .replaceFirst("(?i)^id:", "");
  }

  @Transactional(readOnly = true)
  public UserProfileDto profile(String userId) {
    return users.findById(userId)
      .map(UserProfileDto::from)
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Пользователь не найден"));
  }

  @Transactional(readOnly = true)
  public AvatarDownload avatar(String userId) {
    UserAccount user = users.findById(userId)
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Пользователь не найден"));
    if (user.getAvatarStoredFileName() == null || user.getAvatarStoredFileName().isBlank()) {
      throw new ApiException(HttpStatus.NOT_FOUND, "Фото профиля не найдено");
    }

    Path path = avatarStorageDir.resolve(user.getAvatarStoredFileName()).normalize();
    if (!path.startsWith(avatarStorageDir) || !Files.isRegularFile(path)) {
      throw new ApiException(HttpStatus.NOT_FOUND, "Файл фото профиля не найден");
    }

    return new AvatarDownload(
      path,
      user.getAvatarFileName() == null ? "avatar" : user.getAvatarFileName(),
      user.getAvatarMimeType() == null ? "application/octet-stream" : user.getAvatarMimeType()
    );
  }
}
