package com.example.gameflix.controller;

import com.example.gameflix.dto.Support;
import com.example.gameflix.service.SupportService;
import com.example.gameflix.service.FeatureService;
import com.example.gameflix.service.FeatureService.Key;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/support")
public class SupportController {
    private final SupportService support;

    private final FeatureService features;

    public SupportController(SupportService support, FeatureService features) {
        this.features = features; this.support = support; }

    @GetMapping("/tickets")
    public List<Support.Summary> list(@AuthenticationPrincipal Jwt jwt) { return support.customerTickets(id(jwt)); }

    @PostMapping("/tickets")
    @ResponseStatus(HttpStatus.CREATED)
    public Support.Detail create(@AuthenticationPrincipal Jwt jwt, @RequestBody Support.Create request) {
        features.require(Key.SUPPORT_CREATE);
        return support.create(id(jwt), request);
    }

    @GetMapping("/tickets/{ticket}")
    public Support.Detail detail(@AuthenticationPrincipal Jwt jwt, @PathVariable("ticket") long ticket) {
        return support.get(id(jwt), ticket, false);
    }

    @PostMapping("/tickets/{ticket}/messages")
    public Support.Detail reply(@AuthenticationPrincipal Jwt jwt, @PathVariable("ticket") long ticket, @RequestBody Support.Reply reply) {
        return support.reply(id(jwt), ticket, false, reply);
    }

    @PutMapping("/tickets/{ticket}/status")
    public Support.Detail customerStatus(@AuthenticationPrincipal Jwt jwt, @PathVariable("ticket") long ticket,
                                         @RequestBody Support.Transition change) {
        return support.changeStatus(id(jwt), ticket, false, change);
    }

    @GetMapping("/staff/tickets")
    public Support.Queue queue(@AuthenticationPrincipal Jwt jwt) { return support.staffTickets(id(jwt)); }

    @GetMapping("/staff/assignees")
    public List<Support.Person> assignees(@AuthenticationPrincipal Jwt jwt) { return support.staffDirectory(id(jwt)); }

    @GetMapping("/staff/tickets/{ticket}")
    public Support.Detail staffDetail(@AuthenticationPrincipal Jwt jwt, @PathVariable("ticket") long ticket) {
        return support.get(id(jwt), ticket, true);
    }

    @PostMapping("/staff/tickets/{ticket}/messages")
    public Support.Detail staffReply(@AuthenticationPrincipal Jwt jwt, @PathVariable("ticket") long ticket,
                                     @RequestBody Support.Reply reply) {
        return support.reply(id(jwt), ticket, true, reply);
    }

    @PutMapping("/staff/tickets/{ticket}/status")
    public Support.Detail staffStatus(@AuthenticationPrincipal Jwt jwt, @PathVariable("ticket") long ticket,
                                      @RequestBody Support.Transition change) {
        return support.changeStatus(id(jwt), ticket, true, change);
    }

    @PutMapping("/staff/tickets/{ticket}/management")
    public Support.Detail manage(@AuthenticationPrincipal Jwt jwt, @PathVariable("ticket") long ticket,
                                 @RequestBody Support.Management change) {
        return support.manage(id(jwt), ticket, change);
    }

    @ExceptionHandler(SupportService.Validation.class)
    public ResponseEntity<Support.Error> validation(SupportService.Validation error) {
        return ResponseEntity.badRequest().body(new Support.Error("Check the highlighted fields.", error.fields()));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<Support.Error> malformed() {
        return ResponseEntity.badRequest().body(new Support.Error("Check the request format and selected values.", Map.of()));
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Support.Error> error(ResponseStatusException error) {
        return ResponseEntity.status(error.getStatusCode()).body(new Support.Error(error.getReason(), Map.of()));
    }

    private static int id(Jwt jwt) {
        try {
            return Integer.parseInt(jwt.getSubject());
        } catch (NumberFormatException exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
    }
}
