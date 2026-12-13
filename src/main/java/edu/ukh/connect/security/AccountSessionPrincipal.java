package edu.ukh.connect.security;

import java.io.Serializable;
import java.security.Principal;

/** A signed-in account and the credential version verified at sign-in. */
record AccountSessionPrincipal(Long userId, String email, long credentialVersion)
        implements Principal, Serializable {
    @Override
    public String getName() {
        return email;
    }

    @Override
    public String toString() {
        return "AccountSessionPrincipal";
    }
}
