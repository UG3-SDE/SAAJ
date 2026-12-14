package edu.ukh.connect.controller;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/** Serves the compiled React application on its public and authenticated routes. */
@Controller
@ConditionalOnProperty(name = "ukh.ui.mode", havingValue = "spa", matchIfMissing = true)
public class SpaController {
    /** React Router handles these paths after the browser loads the compiled application. */
    @GetMapping({"/", "/about", "/login", "/register", "/forgot-password", "/update-password",
            "/dashboard", "/calendar", "/account", "/account/edit", "/profiles/{id}", "/clubs",
            "/clubs/{id}", "/my-clubs", "/study-groups", "/study-groups/create", "/study-groups/{id}",
            "/my-study-groups", "/schedules", "/leader", "/admin", "/access-denied"})
    public String application() {
        return "forward:/index.html";
    }
}
