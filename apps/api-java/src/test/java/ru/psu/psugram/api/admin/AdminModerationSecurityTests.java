package ru.psu.psugram.api.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class AdminModerationSecurityTests {
  @Autowired
  private MockMvc mockMvc;

  @Autowired
  private ObjectMapper objectMapper;

  @Test
  void regularUsersCannotUseAdminChatViewAndImagesRequireModeration() throws Exception {
    AuthData firstUser = register("+79000000001", "First User");
    AuthData secondUser = register("+79000000002", "Second User");
    AuthData admin = register("+79000000003", "psuadm7q9x2k4v8r");

    String chatId = objectMapper.readTree(mockMvc.perform(post("/api/chats/direct")
        .header("Authorization", bearer(firstUser.token()))
        .contentType(MediaType.APPLICATION_JSON)
        .content("""
          {"targetUserId":"%s"}
        """.formatted(secondUser.userId())))
      .andExpect(status().isOk())
      .andReturn()
      .getResponse()
      .getContentAsString()).path("id").asText();

    mockMvc.perform(post("/api/messages/chat/{chatId}", chatId)
        .header("Authorization", bearer(firstUser.token()))
        .contentType(MediaType.APPLICATION_JSON)
        .content("""
          {"text":"Сообщение с сука внутри","kind":"text"}
        """))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.text").value("Сообщение с *** внутри"));

    MockMultipartFile image = new MockMultipartFile(
      "file",
      "photo.png",
      "image/png",
      new byte[] { 1, 2, 3, 4 }
    );
    JsonNode imageMessage = objectMapper.readTree(mockMvc.perform(multipart("/api/messages/chat/{chatId}/attachments", chatId)
        .file(image)
        .param("messageType", "image")
        .header("Authorization", bearer(firstUser.token())))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.moderationStatus").value("PENDING_MODERATION"))
      .andExpect(jsonPath("$.mediaUrl").doesNotExist())
      .andReturn()
      .getResponse()
      .getContentAsString());
    String imageMessageId = imageMessage.path("id").asText();

    mockMvc.perform(get("/api/messages/{messageId}/attachment", imageMessageId)
        .header("Authorization", bearer(secondUser.token())))
      .andExpect(status().isForbidden());

    mockMvc.perform(get("/api/admin/direct-chat")
        .header("Authorization", bearer(secondUser.token()))
        .param("firstUserId", firstUser.userId())
        .param("secondUserId", secondUser.userId()))
      .andExpect(status().isForbidden());

    mockMvc.perform(get("/api/admin/direct-chat")
        .header("Authorization", bearer(admin.token()))
        .param("firstUserId", firstUser.userId())
        .param("secondUserId", secondUser.userId()))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.chatId").value(chatId))
      .andExpect(jsonPath("$.messages[0].text").value("Сообщение с *** внутри"));

    String pendingPayload = mockMvc.perform(get("/api/admin/moderation/images")
        .header("Authorization", bearer(admin.token())))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$[0].id").value(imageMessageId))
      .andExpect(jsonPath("$[0].mediaUrl").isString())
      .andReturn()
      .getResponse()
      .getContentAsString();
    assertThat(pendingPayload).contains("photo.png");

    mockMvc.perform(get("/api/messages/{messageId}/attachment", imageMessageId)
        .header("Authorization", bearer(admin.token())))
      .andExpect(status().isOk());

    mockMvc.perform(post("/api/admin/moderation/images/{messageId}/approve", imageMessageId)
        .header("Authorization", bearer(admin.token()))
        .contentType(MediaType.APPLICATION_JSON)
        .content("""
          {"reason":"ok"}
        """))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.moderationStatus").value("APPROVED"));

    mockMvc.perform(get("/api/messages/chat/{chatId}", chatId)
        .header("Authorization", bearer(secondUser.token())))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$[1].moderationStatus").value("APPROVED"))
      .andExpect(jsonPath("$[1].mediaUrl").isString());
  }

  private AuthData register(String phone, String displayName) throws Exception {
    String body = """
      {
        "phone": "%s",
        "password": "StrongPassword123!",
        "displayName": "%s"
      }
    """.formatted(phone, displayName);

    JsonNode payload = objectMapper.readTree(mockMvc.perform(post("/api/auth/register")
        .contentType(MediaType.APPLICATION_JSON)
        .content(body))
      .andExpect(status().isOk())
      .andReturn()
      .getResponse()
      .getContentAsString());

    return new AuthData(payload.path("token").asText(), payload.path("user").path("id").asText());
  }

  private String bearer(String token) {
    return "Bearer " + token;
  }

  private record AuthData(String token, String userId) {
  }
}
