package ru.psu.psugram.api.profile;

import java.util.Locale;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

@Component
public class StudentTicketValidator {
  private static final Pattern STUDENT_TICKET_PATTERN = Pattern.compile("^(ИКНТ|ФМИ|ФС|ФК|ИП)[1-9]\\d{3,4}$");

  public String normalize(String value) {
    if (value == null) {
      return "";
    }

    return value.toUpperCase(Locale.ROOT).replaceAll("[^А-ЯA-Z0-9]", "");
  }

  public boolean isValid(String value) {
    String normalized = normalize(value);
    return !normalized.isBlank() && STUDENT_TICKET_PATTERN.matcher(normalized).matches();
  }
}
