# Security Policy

## Supported Versions

Orion is under active development. The latest release on `main` is the only supported version.

## Reporting a Vulnerability

If you discover a security issue — such as a bot token leak path, a privilege escalation in admin commands, or a denial-of-service vector — please report it privately. **Do not open a public issue.**

You can report a vulnerability via:

- GitHub Security Advisories: open a private advisory on the [Orion repository](https://github.com/Arjun-M/Orion/security/advisories)

We will acknowledge your report within 7 days and work with you on a fix. Public disclosure will only happen after a patched release is available.

## Best practices for self-hosters

- Never commit your `.env` file or bot token to a public fork.
- Use the `ORION_WEBHOOK_SECRET` option in webhook deployments.
- Restrict the webhook endpoint to Telegram's IP ranges where possible.
- Give the bot only the permissions it needs in each group.
