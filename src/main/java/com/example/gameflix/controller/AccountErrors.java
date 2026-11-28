package com.example.gameflix.controller;

import com.example.gameflix.dto.Account;
import com.example.gameflix.service.UserService;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice(assignableTypes = {AuthController.class, UserController.class})
public class AccountErrors {
    @ExceptionHandler(UserService.InvalidAccount.class)
    public ResponseEntity<Account.Error> invalid(UserService.InvalidAccount error) {
        String message = error.isConflict() ? "An account already uses these details." : "Check the highlighted fields.";
        return ResponseEntity.status(error.isConflict() ? 409 : 400).body(new Account.Error(message, error.getFields()));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Account.Error> unreadable() {
        return ResponseEntity.badRequest().body(new Account.Error("Check the request format and any dates.", Map.of()));
    }
}
