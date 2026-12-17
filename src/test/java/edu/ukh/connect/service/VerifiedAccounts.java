package edu.ukh.connect.service;

import edu.ukh.connect.model.Student;

/** Creates verified fixture accounts without exposing a production registration endpoint. */
public final class VerifiedAccounts {
    private VerifiedAccounts() {}

    public static Student register(AuthenticationService accounts, String name, String email, String password,
            String department, int year) {
        return accounts.register(name, email, password, department, year);
    }
}
