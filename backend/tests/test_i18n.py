"""Local-language strings are served only after review (no machine-made Shina or Balti)."""

from __future__ import annotations

from app.db import Translation


def test_only_reviewed_strings_are_served(make_client, tiny_model_dir):
    client = make_client(tiny_model_dir)
    empty = client.get("/api/i18n/scl").json()
    assert empty == {"lang": "scl", "language": "Shina", "strings": {}, "reviewed": 0, "drafts": 0}
    session = client.app.state.session_factory()
    session.add_all(
        [
            Translation(
                lang="scl",
                key="nav.home",
                value="REVIEWED-TEXT",
                status="reviewed",
                author="t1",
                reviewer="r1",
            ),
            Translation(lang="scl", key="nav.farm", value="DRAFT-TEXT", status="draft", author="t1"),
        ]
    )
    session.commit()
    session.close()
    body = client.get("/api/i18n/scl").json()
    assert body["strings"] == {"nav.home": "REVIEWED-TEXT"} and body["drafts"] == 1
    assert client.get("/api/i18n/bft").json()["strings"] == {}
    assert client.get("/api/i18n/fr").status_code == 404
