package ru.psu.psugram.api.system.calls;

import java.util.List;

public record CallIceServerDto(
  List<String> urls,
  String username,
  String credential
) {
}
