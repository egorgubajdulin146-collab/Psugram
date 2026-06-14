package ru.psu.psugram.api.admin;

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
class AdminReportSecurityTests {
  @Autowired
  private MockMvc mockMvc;

  @Autowired
  private ObjectMapper objectMapper;

  @Test
  void adminsCanViewOnlyReportedMessagesAndAttachmentsAreVisibleWithoutPremoderation() throws Exception {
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

    String textMessageId = objectMapper.readTree(mockMvc.perform(post("/api/messages/chat/{chatId}", chatId)
        .header("Authorization", bearer(firstUser.token()))
        .contentType(MediaType.APPLICATION_JSON)
        .content("""
          {"text":"Сообщение с сука внутри","kind":"text"}
        """))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.text").value("Сообщение с **** внутри"))
      .andReturn()
      .getResponse()
      .getContentAsString()).path("id").asText();

    String imageMessageId = uploadImage(chatId, firstUser.token(), "photo.png");
    String unreportedImageMessageId = uploadImage(chatId, firstUser.token(), "other.png");

    mockMvc.perform(get("/api/messages/{messageId}/attachment", imageMessageId)
        .header("Authorization", bearer(secondUser.token())))
      .andExpect(status().isOk());

    mockMvc.perform(get("/api/messages/{messageId}/attachment", unreportedImageMessageId)
        .header("Authorization", bearer(admin.token())))
      .andExpect(status().isForbidden());

    mockMvc.perform(get("/api/admin/direct-chat")
        .header("Authorization", bearer(admin.token()))
        .param("firstUserId", firstUser.userId())
        .param("secondUserId", secondUser.userId()))
      .andExpect(status().isNotFound());

    mockMvc.perform(post("/api/messages/{messageId}/report", textMessageId)
        .header("Authorization", bearer(secondUser.token()))
        .contentType(MediaType.APPLICATION_JSON)
        .content("""
          {"reason":"Оскорбление"}
        """))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.status").value("PENDING"));

    mockMvc.perform(post("/api/messages/{messageId}/report", imageMessageId)
        .header("Authorization", bearer(secondUser.token()))
        .contentType(MediaType.APPLICATION_JSON)
        .content("""
          {"reason":"Запрещённое изображение"}
        """))
      .andExpect(status().isOk());

    mockMvc.perform(get("/api/admin/reports")
        .header("Authorization", bearer(secondUser.token())))
      .andExpect(status().isForbidden());

    JsonNode reports = objectMapper.readTree(mockMvc.perform(get("/api/admin/reports")
        .header("Authorization", bearer(admin.token())))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$[0].messageId").value(textMessageId))
      .andExpect(jsonPath("$[0].text").value("Сообщение с **** внутри"))
      .andExpect(jsonPath("$[1].messageId").value(imageMessageId))
      .andExpect(jsonPath("$[1].mediaUrl").isString())
      .andReturn()
      .getResponse()
      .getContentAsString());

    mockMvc.perform(get("/api/messages/{messageId}/attachment", imageMessageId)
        .header("Authorization", bearer(admin.token())))
      .andExpect(status().isOk());

    String reportId = reports.get(0).path("id").asText();
    mockMvc.perform(post("/api/admin/reports/{reportId}/resolve", reportId)
        .header("Authorization", bearer(admin.token()))
        .contentType(MediaType.APPLICATION_JSON)
        .content("""
          {"comment":"Нарушение подтверждено"}
        """))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.status").value("RESOLVED"));

    mockMvc.perform(get("/api/messages/chat/{chatId}", chatId)
        .header("Authorization", bearer(secondUser.token())))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$[0].id").value(imageMessageId));

    mockMvc.perform(get("/api/messages/chat/{chatId}", chatId)
        .header("Authorization", bearer(firstUser.token())))
      .andExpect(status().isForbidden())
      .andExpect(jsonPath("$.message").value("Вы нарушили правила, и ваш аккаунт заблокирован администратором"));

    mockMvc.perform(get("/api/admin/reports")
        .header("Authorization", bearer(admin.token())))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$[0].messageId").value(imageMessageId));
  }

  private String uploadImage(String chatId, String token, String fileName) throws Exception {
    MockMultipartFile image = new MockMultipartFile(
      "file",
      fileName,
      "image/png",
      new byte[] { 1, 2, 3, 4 }
    );
    return objectMapper.readTree(mockMvc.perform(multipart("/api/messages/chat/{chatId}/attachments", chatId)
        .file(image)
      .param("messageType", "image")
      .header("Authorization", bearer(token)))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.mediaUrl").isString())
      .andReturn()
      .getResponse()
      .getContentAsString()).path("id").asText();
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
