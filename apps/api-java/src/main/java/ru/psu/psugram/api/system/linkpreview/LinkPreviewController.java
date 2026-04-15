package ru.psu.psugram.api.system.linkpreview;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Collections;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/system/link-preview")
public class LinkPreviewController {
  private static final Pattern TITLE_PATTERN = Pattern.compile("<title[^>]*>(.*?)</title>", Pattern.CASE_INSENSITIVE | Pattern.DOTALL);
  private static final Pattern DESCRIPTION_PATTERN = Pattern.compile("<meta[^>]+name=[\"']description[\"'][^>]+content=[\"']([^\"']+)[\"'][^>]*>", Pattern.CASE_INSENSITIVE);

  private final HttpClient httpClient = HttpClient.newBuilder()
    .connectTimeout(Duration.ofSeconds(3))
    .followRedirects(HttpClient.Redirect.NORMAL)
    .build();

  @GetMapping
  public Map<String, LinkPreviewDto> preview(@RequestParam String url) {
    try {
      URI uri = URI.create(url);
      if (!"http".equalsIgnoreCase(uri.getScheme()) && !"https".equalsIgnoreCase(uri.getScheme())) {
        return Collections.singletonMap("preview", null);
      }

      HttpRequest request = HttpRequest.newBuilder(uri)
        .timeout(Duration.ofSeconds(4))
        .header("User-Agent", "PSUgramLinkPreview/1.0")
        .GET()
        .build();

      HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
      String html = response.body() == null ? "" : response.body();
      String title = find(TITLE_PATTERN, html);
      String description = find(DESCRIPTION_PATTERN, html);
      String host = uri.getHost() == null ? uri.toString() : uri.getHost();

      return Map.of("preview", new LinkPreviewDto(
        uri.toString(),
        title.isBlank() ? host : title,
        description.isBlank() ? null : description,
        null,
        host
      ));
    } catch (Exception ignored) {
      return Collections.singletonMap("preview", null);
    }
  }

  private String find(Pattern pattern, String html) {
    Matcher matcher = pattern.matcher(html);
    if (!matcher.find()) {
      return "";
    }

    return matcher.group(1)
      .replaceAll("\\s+", " ")
      .replace("&amp;", "&")
      .replace("&lt;", "<")
      .replace("&gt;", ">")
      .trim();
  }
}
