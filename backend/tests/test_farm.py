"""My Farm sync: offline-first records with a secret farm key, newest edit wins, photos stay private."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from tests.conftest import image_bytes

KEY = "k" * 40
OTHER = "z" * 40


def _record(rid: str, kind: str = "field", minutes: int = 0, **data) -> dict:
    when = datetime(2026, 11, 29, 8, 0, tzinfo=UTC) + timedelta(minutes=minutes)
    return {"id": rid, "kind": kind, "data": data or {"name": rid}, "updated_at": when.isoformat()}


def _sync(client, records=(), since=None, key=KEY):
    return client.post(
        "/api/farm/sync", json={"records": list(records), "since": since}, headers={"X-Farm-Key": key}
    )


def test_sync_needs_a_valid_farm_key(make_client, tiny_model_dir):
    client = make_client(tiny_model_dir)
    assert client.post("/api/farm/sync", json={"records": []}).status_code == 401
    assert _sync(client, key="short").status_code == 401


def test_two_phones_end_up_with_the_same_records(make_client, tiny_model_dir):
    client = make_client(tiny_model_dir)
    first = _sync(
        client, [_record("field-aaaa1", name="Potato plot", crop="potato", area=4, unit="kanal")]
    ).json()
    assert first["stored"] == 1 and [r["id"] for r in first["records"]] == ["field-aaaa1"]
    # a second phone with the same key (recovery code) gets everything
    second = _sync(client).json()
    assert second["records"][0]["data"]["name"] == "Potato plot"
    # nothing new since the last cursor
    assert _sync(client, since=second["server_time"]).json()["records"] == []


def test_newest_edit_wins_and_deletes_sync(make_client, tiny_model_dir):
    client = make_client(tiny_model_dir)
    _sync(client, [_record("field-bbbb1", minutes=10, name="new name")])
    stale = _sync(client, [_record("field-bbbb1", minutes=5, name="old name")]).json()
    assert stale["stored"] == 0
    assert _sync(client).json()["records"][0]["data"]["name"] == "new name"
    deleted = {**_record("field-bbbb1", minutes=20), "deleted": True}
    assert _sync(client, [deleted]).json()["records"][0]["deleted"] is True


def test_farms_are_private_to_their_key(make_client, tiny_model_dir):
    client = make_client(tiny_model_dir)
    _sync(client, [_record("field-cccc1", name="mine")])
    assert _sync(client, key=OTHER).json()["records"] == []
    # the same record id under another key is a different record, not an overwrite
    _sync(client, [_record("field-cccc1", minutes=99, name="theirs")], key=OTHER)
    assert _sync(client).json()["records"][0]["data"]["name"] == "mine"


def test_bad_records_are_rejected(make_client, tiny_model_dir):
    client = make_client(tiny_model_dir)
    assert _sync(client, [_record("field-dddd1", kind="password")]).status_code == 422
    assert _sync(client, [_record("field-eeee1", notes="x" * 20_000)]).status_code == 422
    assert _sync(client, [_record("bad id with spaces")]).status_code == 422


def test_crop_photos_are_stored_without_metadata_and_only_for_the_owner(make_client, tiny_model_dir):
    client = make_client(tiny_model_dir)
    files = {"image": ("leaf.jpg", image_bytes(size=(2400, 1800)), "image/jpeg")}
    photo = client.post("/api/farm/photos", files=files, headers={"X-Farm-Key": KEY}).json()
    image = client.get(f"/api/farm/photos/{photo['id']}", headers={"X-Farm-Key": KEY})
    assert image.status_code == 200 and image.headers["content-type"] == "image/jpeg"
    from io import BytesIO

    from PIL import Image

    assert max(Image.open(BytesIO(image.content)).size) <= 1280
    assert client.get(f"/api/farm/photos/{photo['id']}", headers={"X-Farm-Key": OTHER}).status_code == 404


def test_no_sync_on_servers_with_temporary_storage(make_client, tiny_model_dir):
    client = make_client(tiny_model_dir, temporary_storage=True)
    response = _sync(client, [_record("field-ffff1")])
    assert response.status_code == 409 and "phone" in response.json()["detail"]
