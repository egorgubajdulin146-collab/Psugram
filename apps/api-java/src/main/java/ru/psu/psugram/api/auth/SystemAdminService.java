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
  private static final String PROJECT_ADMIN_PHONES = "+79526542272";

  private final Set<String> adminUserIds;
  private final Set<String> adminHandles;
  private final Set<String> adminPhones;
  private final Set<String> adminIps;

  public SystemAdminService(
    @Value("${psugram.system-admin-user-ids:}") String systemAdminUserIds,
    @Value("${psugram.system-admin-handles:psuadm7q9x2k4v8r}") String systemAdminHandles,
    @Value("${psugram.system-admin-phones:}") String systemAdminPhones,
    @Value("${psugram.system-admin-ips:}") String systemAdminIps
  ) {
    this.adminUserIds = parseList(systemAdminUserIds);
    this.adminHandles = parseList(systemAdminHandles).stream()
      .map((handle) -> handle.replaceFirst("^@+", "").toLowerCase())
      .collect(Collectors.toSet());
    this.adminPhones = parseList(systemAdminPhones + "," + PROJECT_ADMIN_PHONES).stream()
      .map(SystemAdminService::normalizePhone)
      .filter((phone) -> !phone.isBlank())
      .collect(Collectors.toSet());
    this.adminIps = parseList(systemAdminIps);
  }

  public boolean isAdmin(UserAccount user) {
    return isAdmin(user, null);
  }

  public boolean isAdmin(UserAccount user, String remoteIp) {
    if (user == null) {
      return false;
    }

    String handle = user.getHandle() == null ? "" : user.getHandle().toLowerCase();
    String phone = normalizePhone(user.getPhone());
    String ip = normalizeIp(remoteIp);
    return adminUserIds.contains(user.getId())
      || adminHandles.contains(handle)
      || adminPhones.contains(phone)
      || (!ip.isBlank() && adminIps.contains(ip));
  }

  public void requireAdmin(UserAccount user) {
    requireAdmin(user, null);
  }

  public void requireAdmin(UserAccount user, String remoteIp) {
    if (!isAdmin(user, remoteIp)) {
      throw new ApiException(HttpStatus.FORBIDDEN, "Доступно только администратору");
    }
  }

  private static Set<String> parseList(String raw) {
    return Arrays.stream((raw == null ? "" : raw).split(","))
      .map(String::trim)
      .filter((value) -> !value.isBlank())
      .collect(Collectors.toSet());
  }

  private static String normalizePhone(String phone) {
    return (phone == null ? "" : phone).replaceAll("[^0-9+]", "");
  }

  private static String normalizeIp(String ip) {
    return ip == null ? "" : ip.trim();
  }
}
