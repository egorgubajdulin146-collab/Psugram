package ru.psu.psugram.api.users;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.auth.UserAccountRepository;
import ru.psu.psugram.api.shared.error.ApiException;

@Service
public class UsersService {
  private final UserAccountRepository users;

  public UsersService(UserAccountRepository users) {
    this.users = users;
  }

  @Transactional(readOnly = true)
  public List<SearchUserDto> search(UserAccount currentUser, String query) {
    String q = query == null ? "" : query.trim();
    if (q.length() < 2) {
      return List.of();
    }

    return users.searchUsers(currentUser.getId(), q).stream()
      .limit(20)
      .map(SearchUserDto::from)
      .toList();
  }

  @Transactional(readOnly = true)
  public UserProfileDto profile(String userId) {
    return users.findById(userId)
      .map(UserProfileDto::from)
      .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Пользователь не найден"));
  }
}
