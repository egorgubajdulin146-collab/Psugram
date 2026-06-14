package ru.psu.psugram.api.message;

import java.util.List;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;

@Service
public class ProfanityFilterService {
  private static final String MASK = "****";

  private final List<Pattern> blockedPatterns = List.of(
    word(stem("бля")),
    word(stem("сука")),
    word(stem("хуй")),
    word(stem("хуе")),
    word(stem("хуё")),
    word(stem("пизд")),
    word(stem("еба")),
    word(stem("ёба")),
    word(stem("ебл")),
    word(stem("ёбл")),
    word(stem("ебан")),
    word(stem("ёбан")),
    word(stem("муд")),
    word(stem("пидр")),
    word(stem("пидар")),
    word(stem("гандон")),
    word(stem("долбо"))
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

  private static String stem(String value) {
    return value + "[\\p{L}\\p{N}_]*";
  }
}
