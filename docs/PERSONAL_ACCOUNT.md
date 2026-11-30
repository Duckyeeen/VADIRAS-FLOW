# Personal account backend

Personal accounts use the shared `users` identity table plus a `personal_workspaces` row. They do not need an organization or membership. Enterprise login and its membership-based authorization remain separate.

## API

- `POST /api/v1/auth/personal/register` creates a user and their personal workspace in one transaction and returns access/refresh tokens.
- `POST /api/v1/auth/personal/login` authenticates by email and password without an organization slug.
- `POST /api/v1/auth/personal/refresh` rotates a Personal refresh token.
- `POST /api/v1/auth/personal/logout` revokes a Personal refresh token.
- `GET /api/v1/personal/me` returns the authenticated user's profile and workspace. It accepts only a Personal access token.

Registration accepts `full_name`, `email`, and `password`. Passwords must contain at least 12 characters and are stored as Argon2id hashes. The API does not log or return the password. A globally registered email cannot be registered a second time through this endpoint. Since email verification is not configured yet, public registration is disabled when `APP_ENV` is `prod` or `production`.

## Database

Migration `0009_personal_workspaces` adds `personal_workspaces` and `personal_refresh_token_sessions`. Personal refresh sessions have no organization or membership foreign key. The workspace is owned by `users.id` and is unique per user.

Apply the migration with the repo's normal deployment migration process before using these routes. No account is seeded by this migration; the user creates a development account through the registration endpoint. Email verification, password reset, and Personal request/workflow data APIs are not included in this identity foundation.

## Registration example

```json
{
  "full_name": "Your name",
  "email": "you@example.com",
  "password": "choose-a-new-12-character-or-longer-secret"
}
```

Do not place real passwords in source code, migration files, shell history, or version control.
