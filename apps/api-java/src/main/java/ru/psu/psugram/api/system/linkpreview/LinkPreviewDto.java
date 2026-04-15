package ru.psu.psugram.api.system.linkpreview;

public record LinkPreviewDto(
  String url,
  String title,
  String description,
  String image,
  String siteName
) {
}
