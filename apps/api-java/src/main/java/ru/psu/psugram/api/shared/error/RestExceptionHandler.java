package ru.psu.psugram.api.shared.error;

import java.time.OffsetDateTime;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class RestExceptionHandler {

  @ExceptionHandler(ApiException.class)
  ResponseEntity<Map<String, Object>> handleApiException(ApiException error) {
    return ResponseEntity.status(error.getStatus()).body(errorBody(error.getStatus(), error.getMessage()));
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  ResponseEntity<Map<String, Object>> handleValidation(MethodArgumentNotValidException error) {
    String message = error.getBindingResult().getFieldErrors().stream()
      .findFirst()
      .map((fieldError) -> fieldError.getField() + ": " + fieldError.getDefaultMessage())
      .orElse("Validation error");

    return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(errorBody(HttpStatus.BAD_REQUEST, message));
  }

  private Map<String, Object> errorBody(HttpStatus status, String message) {
    return Map.of(
      "status", status.value(),
      "message", message,
      "timestamp", OffsetDateTime.now().toString()
    );
  }
}
