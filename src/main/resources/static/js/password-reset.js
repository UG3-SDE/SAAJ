'use strict';

const tokenInput = document.getElementById('reset-token');
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const url = new URL(window.location.href);

if (url.hash) {
    const token = new URLSearchParams(url.hash.slice(1)).get('token');
    if (token && tokenPattern.test(token)) {
        tokenInput.value = token;
    }
    window.history.replaceState(window.history.state, '', url.pathname + url.search);
}

const hasToken = tokenPattern.test(tokenInput.value);
document.getElementById('reset-fields').hidden = !hasToken;
document.getElementById('missing-reset-token').hidden = hasToken;
