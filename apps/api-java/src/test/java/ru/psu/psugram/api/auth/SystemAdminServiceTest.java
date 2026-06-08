package ru.psu.psugram.api.auth;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class SystemAdminServiceTest {
  @Test
  void grantsAdminByConfiguredPhoneHandleOrIp() {
    SystemAdminService service = new SystemAdminService(
      "",
      "psuadm7q9x2k4v8r",
      "+7 (999) 111-22-00",
      "10.12.10.238,217.60.10.222"
    );

    UserAccount phoneAdmin = new UserAccount("+79991112200", "hash", "Phone Admin", "student_user");
    UserAccount projectPhoneAdmin = new UserAccount("+79526542272", "hash", "Project Phone Admin", "project_admin");
    UserAccount handleAdmin = new UserAccount("+79990000000", "hash", "Handle Admin", "psuadm7q9x2k4v8r");
    UserAccount ipAdmin = new UserAccount("+79990000001", "hash", "Ip Admin", "regular_user");
    UserAccount regular = new UserAccount("+79990000002", "hash", "Regular", "regular_user_2");

    assertThat(service.isAdmin(phoneAdmin)).isTrue();
    assertThat(service.isAdmin(projectPhoneAdmin)).isTrue();
    assertThat(service.isAdmin(handleAdmin)).isTrue();
    assertThat(service.isAdmin(ipAdmin, "10.12.10.238")).isTrue();
    assertThat(service.isAdmin(regular, "203.0.113.10")).isFalse();
  }
}
