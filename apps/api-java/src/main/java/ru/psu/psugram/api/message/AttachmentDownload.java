package ru.psu.psugram.api.message;

import java.nio.file.Path;

public record AttachmentDownload(
  Path path,
  String fileName,
  String mimeType
) {
}
