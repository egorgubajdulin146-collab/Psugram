package ru.psu.psugram.api.config;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class SecurityHeadersTests {
  @Autowired
  private MockMvc mockMvc;

  @Test
  void apiResponsesIncludeBrowserSecurityHeaders() throws Exception {
    mockMvc.perform(get("/api/health"))
      .andExpect(status().isOk())
      .andExpect(header().string("X-Content-Type-Options", "nosniff"))
      .andExpect(header().string("X-Frame-Options", "SAMEORIGIN"))
      .andExpect(header().string("Referrer-Policy", "strict-origin-when-cross-origin"))
      .andExpect(header().string("Permissions-Policy", "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()"))
      .andExpect(header().string("Cross-Origin-Opener-Policy", "same-origin"));
  }

  @Test
  void corsAllowsConfiguredLocalFrontendOrigin() throws Exception {
    mockMvc.perform(get("/api/health")
        .header("Origin", "http://localhost:5173"))
      .andExpect(status().isOk())
      .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));
  }
}
