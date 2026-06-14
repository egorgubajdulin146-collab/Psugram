package ru.psu.psugram.api.message;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class ProfanityFilterServiceTest {
  private final ProfanityFilterService filter = new ProfanityFilterService();

  @Test
  void masksBlockedWordsWithoutChangingCleanText() {
    assertThat(filter.mask("Привет, нормальное сообщение")).isEqualTo("Привет, нормальное сообщение");
    assertThat(filter.mask("Сообщение с сука внутри")).isEqualTo("Сообщение с **** внутри");
    assertThat(filter.mask("Сообщение с блять внутри")).isEqualTo("Сообщение с **** внутри");
  }
}
