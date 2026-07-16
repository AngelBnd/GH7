"""Phone number normalization for Indonesian-market input.

Users will type 08xx…; we normalize to +628xx… rather than rejecting them.
The caller is expected to show the normalized number back so the user can
correct it — never silently "fix" a number and then call it.
"""

from __future__ import annotations

import re

DEFAULT_COUNTRY_CODE = "62"  # Indonesia

E164_RE = re.compile(r"^\+[1-9]\d{6,14}$")


class InvalidPhoneNumber(ValueError):
    pass


def normalize_e164(raw: str, default_cc: str = DEFAULT_COUNTRY_CODE) -> str:
    """Best-effort normalize a typed number to E.164.

    08123456789  -> +628123456789   (national trunk '0' -> country code)
    628123456789 -> +628123456789
    +62 812-3456 -> +628123456
    """
    if not raw or not raw.strip():
        raise InvalidPhoneNumber("Enter a phone number.")

    s = re.sub(r"[\s\-()./]", "", raw.strip())

    if s.startswith("+"):
        candidate = s
    elif s.startswith("00"):
        candidate = "+" + s[2:]           # international prefix
    elif s.startswith("0"):
        candidate = "+" + default_cc + s[1:]   # national trunk prefix
    elif s.startswith(default_cc):
        candidate = "+" + s
    else:
        candidate = "+" + default_cc + s

    if not E164_RE.match(candidate):
        raise InvalidPhoneNumber(
            "That doesn't look like a phone number we can dial. "
            "Try it with the country code, like +62 812 3456 7890."
        )
    return candidate
