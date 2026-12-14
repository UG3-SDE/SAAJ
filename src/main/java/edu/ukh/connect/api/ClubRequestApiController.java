package edu.ukh.connect.api;

import edu.ukh.connect.api.ClubRequestService.ClubRequestView;
import edu.ukh.connect.model.User;
import edu.ukh.connect.security.AuthenticatedAccountResolver;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** REST endpoints for US-11 student club creation proposals and administrator approvals. */
@RestController
public class ClubRequestApiController {

    public record SubmitRequest(
            String name,
            String category,
            String shortDescription,
            String description) {
    }

    public record ReviewRequest(String reason) {}

    private final ClubRequestService service;
    private final AuthenticatedAccountResolver accounts;

    public ClubRequestApiController(ClubRequestService service, AuthenticatedAccountResolver accounts) {
        this.service = service;
        this.accounts = accounts;
    }

    @PostMapping("/api/club-requests")
    @ResponseStatus(HttpStatus.CREATED)
    public ClubRequestView submit(Authentication authentication, @RequestBody SubmitRequest request) {
        return service.submitRequest(
                requireActorId(authentication),
                request.name(),
                request.category(),
                request.shortDescription(),
                request.description());
    }

    @GetMapping("/api/club-requests/mine")
    public List<ClubRequestView> mine(Authentication authentication) {
        return service.listForStudent(requireActorId(authentication));
    }

    @GetMapping("/api/admin/club-requests")
    public List<ClubRequestView> listForAdmin(Authentication authentication) {
        return service.listForAdmin(requireActorId(authentication));
    }

    @PostMapping("/api/admin/club-requests/{id}/approve")
    public ClubRequestView approve(
            Authentication authentication,
            @PathVariable Long id,
            @RequestBody(required = false) ReviewRequest request) {
        return service.approve(requireActorId(authentication), id, request == null ? "" : request.reason());
    }

    @PostMapping("/api/admin/club-requests/{id}/reject")
    public ClubRequestView reject(
            Authentication authentication,
            @PathVariable Long id,
            @RequestBody ReviewRequest request) {
        return service.reject(requireActorId(authentication), id, request == null ? "" : request.reason());
    }

    private Long requireActorId(Authentication authentication) {
        User user = accounts.resolveAccount(authentication)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in to continue."));
        return user.getUserId();
    }
}
