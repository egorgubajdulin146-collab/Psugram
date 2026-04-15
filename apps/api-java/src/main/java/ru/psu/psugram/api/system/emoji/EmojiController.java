package ru.psu.psugram.api.system.emoji;

import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/system/emojis")
public class EmojiController {
  private static final List<SystemEmojiDto> EMOJIS = List.of(
    new SystemEmojiDto("smile", "🙂", "Улыбка"),
    new SystemEmojiDto("laugh", "😂", "Смех"),
    new SystemEmojiDto("wink", "😉", "Подмигивание"),
    new SystemEmojiDto("cool", "😎", "Круто"),
    new SystemEmojiDto("heart", "❤️", "Сердце"),
    new SystemEmojiDto("fire", "🔥", "Огонь"),
    new SystemEmojiDto("ok", "👌", "Окей"),
    new SystemEmojiDto("thinking", "🤔", "Думаю"),
    new SystemEmojiDto("party", "🎉", "Праздник"),
    new SystemEmojiDto("thumbup", "👍", "Лайк"),
    new SystemEmojiDto("star", "⭐", "Звезда"),
    new SystemEmojiDto("book", "📚", "Учёба")
  );

  @GetMapping
  public Map<String, List<SystemEmojiDto>> list() {
    return Map.of("emojis", EMOJIS);
  }
}
