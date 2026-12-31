# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 0.2.x   | Yes       |
| < 0.2.0 | No        |

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities (including credential handling, Fernet encryption, read-only bypasses, or Redis command safety).

Report privately using **GitHub Security Advisories**:
https://github.com/erdcpatel/kvlens/security/advisories/new

Please do not include sensitive vulnerability details in public issues or pull requests.

Include:
- Affected version (`kvlens --version`)
- Steps to reproduce or proof of concept
- Potential impact (e.g., credential exposure, read-only bypass, denial of service)

The maintainer aims to acknowledge reports within 48 hours and provide a fix or mitigation plan within 7 days.
