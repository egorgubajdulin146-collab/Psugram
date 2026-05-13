package ru.psu.psugram.api.auth;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
@Converter
public class SensitiveStringCrypto implements AttributeConverter<String, String> {
  private static final String PREFIX = "enc:v1:";
  private static final String AES_ALGORITHM = "AES";
  private static final String CIPHER_ALGORITHM = "AES/GCM/NoPadding";
  private static final String HMAC_ALGORITHM = "HmacSHA256";
  private static final int NONCE_BYTES = 12;
  private static final int TAG_BITS = 128;

  private final SecretKeySpec encryptionKey;
  private final SecretKeySpec nonceKey;

  public SensitiveStringCrypto(@Value("${psugram.security.data-key}") String dataKey) {
    byte[] keyBytes = sha256(dataKey);
    this.encryptionKey = new SecretKeySpec(keyBytes, AES_ALGORITHM);
    this.nonceKey = new SecretKeySpec(sha256("nonce:" + dataKey), HMAC_ALGORITHM);
  }

  @Override
  public String convertToDatabaseColumn(String value) {
    if (value == null || value.isBlank() || value.startsWith(PREFIX)) {
      return value;
    }

    try {
      byte[] plainText = value.getBytes(StandardCharsets.UTF_8);
      byte[] nonce = nonceFor(plainText);
      Cipher cipher = Cipher.getInstance(CIPHER_ALGORITHM);
      cipher.init(Cipher.ENCRYPT_MODE, encryptionKey, new GCMParameterSpec(TAG_BITS, nonce));
      byte[] cipherText = cipher.doFinal(plainText);
      byte[] payload = ByteBuffer.allocate(nonce.length + cipherText.length)
        .put(nonce)
        .put(cipherText)
        .array();
      return PREFIX + Base64.getUrlEncoder().withoutPadding().encodeToString(payload);
    } catch (Exception exception) {
      throw new IllegalStateException("Не удалось зашифровать чувствительные данные", exception);
    }
  }

  @Override
  public String convertToEntityAttribute(String storedValue) {
    if (storedValue == null || storedValue.isBlank() || !storedValue.startsWith(PREFIX)) {
      return storedValue;
    }

    try {
      byte[] payload = Base64.getUrlDecoder().decode(storedValue.substring(PREFIX.length()));
      byte[] nonce = Arrays.copyOfRange(payload, 0, NONCE_BYTES);
      byte[] cipherText = Arrays.copyOfRange(payload, NONCE_BYTES, payload.length);
      Cipher cipher = Cipher.getInstance(CIPHER_ALGORITHM);
      cipher.init(Cipher.DECRYPT_MODE, encryptionKey, new GCMParameterSpec(TAG_BITS, nonce));
      return new String(cipher.doFinal(cipherText), StandardCharsets.UTF_8);
    } catch (Exception exception) {
      throw new IllegalStateException("Не удалось расшифровать чувствительные данные", exception);
    }
  }

  private byte[] nonceFor(byte[] plainText) throws Exception {
    Mac mac = Mac.getInstance(HMAC_ALGORITHM);
    mac.init(nonceKey);
    return Arrays.copyOf(mac.doFinal(plainText), NONCE_BYTES);
  }

  private static byte[] sha256(String value) {
    try {
      return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
    } catch (Exception exception) {
      throw new IllegalStateException("Не удалось подготовить ключ шифрования", exception);
    }
  }
}
