"""Estado persistente para no responder dos veces el mismo mensaje."""

from __future__ import annotations

import json
import logging
import os
import tempfile
import time
from pathlib import Path

LOGGER = logging.getLogger(__name__)


class ReplyState:
    def __init__(self, path: Path) -> None:
        self.path = path
        self._data: dict[str, dict[str, str | float]] = {}
        self._load()

    def _load(self) -> None:
        if not self.path.exists():
            return
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                self._data = raw
        except (OSError, json.JSONDecodeError) as exc:
            LOGGER.warning("No se pudo leer el estado %s: %s", self.path, exc)

    def seen(
        self,
        chat_key: str,
        fingerprint: str,
        message_id: str = "",
        legacy_fingerprint: str = "",
    ) -> bool:
        entry = self._data.get(chat_key)
        if not entry:
            return False
        stored_message_id = entry.get("message_id")
        if isinstance(stored_message_id, str) and stored_message_id:
            return bool(message_id and stored_message_id == message_id)
        stored_fingerprint = entry.get("fingerprint")
        return stored_fingerprint in {fingerprint, legacy_fingerprint}

    def has_chat(self, chat_key: str) -> bool:
        entry = self._data.get(chat_key)
        return isinstance(entry, dict) and isinstance(entry.get("fingerprint"), str)

    def has_processed_incoming(self, chat_key: str) -> bool:
        entry = self._data.get(chat_key)
        return isinstance(entry, dict) and entry.get("direction") == "incoming"

    def mark(self, chat_key: str, fingerprint: str, message_id: str = "") -> None:
        entry: dict[str, str | float] = {
            "fingerprint": fingerprint,
            "updated_at": time.time(),
            "direction": "incoming",
        }
        if message_id:
            entry["message_id"] = message_id
        self._data[chat_key] = entry
        self._save()

    def _save(self) -> None:
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            payload = json.dumps(self._data, ensure_ascii=False, indent=2, sort_keys=True)
            fd, temp_path = tempfile.mkstemp(
                prefix=f"{self.path.name}.",
                suffix=".tmp",
                dir=str(self.path.parent),
            )
            try:
                with os.fdopen(fd, "w", encoding="utf-8") as handle:
                    handle.write(payload)
                    handle.flush()
                    os.fsync(handle.fileno())
                os.replace(temp_path, self.path)
            finally:
                if os.path.exists(temp_path):
                    os.unlink(temp_path)
        except OSError as exc:
            LOGGER.warning("No se pudo guardar el estado %s: %s", self.path, exc)
