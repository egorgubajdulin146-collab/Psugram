package ru.psu.psugram.api.message;

public record MessageReactionDto(
  String emoji,
  int count,
  boolean reactedByMe
) {
}
