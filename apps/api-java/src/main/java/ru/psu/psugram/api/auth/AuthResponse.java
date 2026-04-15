package ru.psu.psugram.api.auth;

public record AuthResponse(String token, UserDto user) {
}
