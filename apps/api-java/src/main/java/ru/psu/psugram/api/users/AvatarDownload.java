package ru.psu.psugram.api.users;

import java.nio.file.Path;

public record AvatarDownload(Path path, String fileName, String mimeType) {
}
