"""Generate the agent signing key pair for the Render deployment.

Run locally:

    python scripts/render_keys.py

Paste the printed values into the Render Dashboard when the Blueprint asks for
AGENT_TOKEN_PRIVATE_KEY_PEM, AGENT_TOKEN_PUBLIC_KEY_PEM and
CREDENTIAL_ENCRYPTION_KEY. The PEM values are printed on one line with literal
``\\n`` escapes; AgentTrust converts them back to real newlines when it loads
the key.
"""

from __future__ import annotations

import base64
import os


def main() -> None:
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa

    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode()
    public_pem = private_key.public_key().public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode()

    print("AGENT_TOKEN_PRIVATE_KEY_PEM=" + private_pem.replace("\n", "\\n"))
    print("AGENT_TOKEN_PUBLIC_KEY_PEM=" + public_pem.replace("\n", "\\n"))
    print()
    # Fernet needs url-safe base64. Render's generateValue produces standard
    # base64, which Fernet rejects when it contains + or /.
    print("CREDENTIAL_ENCRYPTION_KEY=" + base64.urlsafe_b64encode(os.urandom(32)).decode())


if __name__ == "__main__":
    main()
