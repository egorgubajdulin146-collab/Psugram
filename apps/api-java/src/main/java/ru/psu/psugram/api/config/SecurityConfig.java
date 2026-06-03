package ru.psu.psugram.api.config;

import java.util.Arrays;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.security.web.header.writers.StaticHeadersWriter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
public class SecurityConfig {
  private final List<String> allowedOrigins;

  public SecurityConfig(
    @Value("${psugram.security.allowed-origins:http://localhost:5173,http://127.0.0.1:5173}") String allowedOrigins
  ) {
    this.allowedOrigins = Arrays.stream(allowedOrigins.split(","))
      .map(String::trim)
      .filter((origin) -> !origin.isBlank())
      .toList();
  }

  @Bean
  SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
    http
      .cors(Customizer.withDefaults())
      .csrf(AbstractHttpConfigurer::disable)
      .headers((headers) -> headers
        .contentTypeOptions(Customizer.withDefaults())
        .httpStrictTransportSecurity((hsts) -> hsts
          .includeSubDomains(true)
          .preload(true)
          .maxAgeInSeconds(31536000)
        )
        .frameOptions((frameOptions) -> frameOptions.sameOrigin())
        .referrerPolicy((referrer) ->
          referrer.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN)
        )
        .contentSecurityPolicy((csp) ->
          csp.policyDirectives("default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'")
        )
        .addHeaderWriter(new StaticHeadersWriter(
          "Permissions-Policy",
          "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()"
        ))
        .addHeaderWriter(new StaticHeadersWriter("Cross-Origin-Opener-Policy", "same-origin"))
        .cacheControl(Customizer.withDefaults())
      )
      .authorizeHttpRequests((auth) -> auth
        .requestMatchers("/api/**", "/h2-console/**").permitAll()
        .anyRequest().permitAll()
      )
      .httpBasic(Customizer.withDefaults());

    return http.build();
  }

  @Bean
  PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder(12);
  }

  @Bean
  CorsConfigurationSource corsConfigurationSource() {
    CorsConfiguration configuration = new CorsConfiguration();
    configuration.setAllowedOrigins(allowedOrigins);
    configuration.setAllowedMethods(List.of("GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"));
    configuration.setAllowedHeaders(List.of("Authorization", "Content-Type"));
    configuration.setExposedHeaders(List.of("Location"));
    configuration.setAllowCredentials(false);

    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/api/**", configuration);
    return source;
  }
}
