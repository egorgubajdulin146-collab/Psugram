package ru.psu.psugram.api.message;

import java.util.List;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;

@Service
public class ProfanityFilterService {
  private static final String MASK = "****";

  private final List<Pattern> blockedPatterns = List.of(
    word("бля\\w*"),
    word("сука\\w*"),
    word("хуй\\w*"),
    word("хуе\\w*"),
    word("хуё\\w*"),
    word("пизд\\w*"),
    word("еба\\w*"),
    word("ёба\\w*"),
    word("ебл\\w*"),
    word("ёбл\\w*"),
    word("ебан\\w*"),
    word("ёбан\\w*"),
    word("муд\\w*"),
    word("гандон\\w*"),
    word("долбо\\w*")
  );

  public String mask(String value) {
    if (value == null || value.isBlank()) {
      return value;
    }

    String result = value;
    for (Pattern pattern : blockedPatterns) {
      result = pattern.matcher(result).replaceAll(MASK);
    }
    return result;
  }

  private static Pattern word(String value) {
    return Pattern.compile("(?iu)(?<![\\p{L}\\p{N}_])" + value + "(?![\\p{L}\\p{N}_])");
  }
}
