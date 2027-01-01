"""Shared pytest configuration."""

import os

# Prevent local .env development rate limits from interfering with rapid API tests.
# Dedicated rate-limit tests patch `main.get_settings` explicitly.
os.environ["APP_ENV"] = "test"
