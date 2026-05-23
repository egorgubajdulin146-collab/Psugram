package ru.psu.psugram.api.auth;

import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import ru.psu.psugram.api.shared.error.ApiException;

@Service
public class SystemAdminService {
  private final Set<String> adminUserIds;
  private final Set<String> adminHandles;

  public SystemAdminService(
    @Value("${psugram.system-admin-user-ids:}") String systemAdminUserIds,
    @Value("${psugram.system-admin-handles:psuadm7q9x2k4v8r}") String systemAdminHandles
  ) {
    this.adminUserIds = parseList(systemAdminUserIds);
    this.adminHandles = parseList(systemAdminHandles).stream()
      .map((handle) -> handle.replaceFirst("^@+", "").toLowerCase())
      .collect(Collectors.toSet());
  }

  public boolean isAdmin(UserAccount user) {
    if (user == null) {
      return false;
    }

    String handle = user.getHandle() == null ? "" : user.getHandle().toLowerCase();
    return adminUserIds.contains(user.getId()) || adminHandles.contains(handle);
  }

  public void requireAdmin(UserAccount user) {
    if (!isAdmin(user)) {
      throw new ApiException(HttpStatus.FORBIDDEN, "Доступно только администратору");
    }
  }

  private static Set<String> parseList(String raw) {
    return Arrays.stream((raw == null ? "" : raw).split(","))
      .map(String::trim)
      .filter((value) -> !value.isBlank())
      .collect(Collectors.toSet());
  }
}
