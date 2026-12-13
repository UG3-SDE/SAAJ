# UKH Connect architecture

The public route shell mounts the Loxoshi campus renderer, camera director and photographic fallback. Authenticated routes use the dashboard layout. A restored session redirects returning visitors from the landing page to the dashboard.

React calls relative /api URLs through src/lib/api.ts. Vite proxies them to loopback during development. Spring serves the Vite build and forwards known React routes to index.html for same-origin operation. Campus assets, styles and animations remain under frontend/.

Spring Security resolves the acting account from its session. Mutations require CSRF protection. Controllers use DTOs with string identifiers at the JSON boundary. Transactional Java services enforce domain rules and PostgreSQL constraints protect durable relationships. PortalReads projects bounded result pages for directories. Group membership changes lock the group before checking seats.

Flyway owns versioned migrations, Hibernate validates the schema and Hikari bounds the connection pool. See the [root README](../../README.md) for configuration and [policy coverage](../../docs/requirements/hosted-policy-coverage.md) for the legacy-to-current enforcement map.
