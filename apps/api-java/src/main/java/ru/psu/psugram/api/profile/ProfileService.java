package ru.psu.psugram.api.profile;

import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.psu.psugram.api.auth.UserAccount;
import ru.psu.psugram.api.auth.UserAccountRepository;
import ru.psu.psugram.api.auth.UserDto;
import ru.psu.psugram.api.shared.error.ApiException;

@Service
public class ProfileService {
  private final UserAccountRepository users;
  private final StudentTicketValidator studentTicketValidator;

  public ProfileService(UserAccountRepository users, StudentTicketValidator studentTicketValidator) {
    this.users = users;
    this.studentTicketValidator = studentTicketValidator;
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
}
