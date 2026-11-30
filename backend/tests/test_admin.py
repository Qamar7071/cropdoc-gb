"""Staff accounts and roles, market prices, experts, farmer consultations, translation review, monitoring."""

from __future__ import annotations

from datetime import date, timedelta

from tests.conftest import image_bytes

ADMIN = ("chief", "a-very-long-test-password")
H = {"X-Requested-With": "CropDoc"}
FARM = {"X-Farm-Key": "f" * 40}


def _admin_client(make_client, tiny_model_dir):
    return make_client(tiny_model_dir, admin_username=ADMIN[0], admin_password=ADMIN[1])


def _login(client, username, password):
    return client.post("/api/auth/login", json={"username": username, "password": password})


def _staff(client, username, role):
    password = f"{username}-password-123"
    assert (
        client.post(
            "/api/admin/users",
            json={"username": username, "role": role, "password": password, "name": username.title()},
            headers=H,
        ).status_code
        == 200
    )
    return password


def test_sign_in_needs_the_right_password_and_sets_a_safe_cookie(make_client, tiny_model_dir):
    client = _admin_client(make_client, tiny_model_dir)
    assert client.get("/api/auth/me").status_code == 401
    assert _login(client, ADMIN[0], "wrong-password").status_code == 401
    response = _login(client, ADMIN[0], ADMIN[1])
    assert response.status_code == 200 and response.json()["user"]["role"] == "admin"
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie
    assert client.get("/api/auth/me").json()["user"]["username"] == "chief"
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401


def test_changes_need_the_cross_site_protection_header(make_client, tiny_model_dir):
    client = _admin_client(make_client, tiny_model_dir)
    _login(client, *ADMIN)
    body = {"username": "editor1", "role": "editor", "password": "long-enough-password"}
    assert client.post("/api/admin/users", json=body).status_code == 403
    assert client.post("/api/admin/users", json=body, headers=H).status_code == 200


def test_roles_limit_what_staff_can_do(make_client, tiny_model_dir):
    client = _admin_client(make_client, tiny_model_dir)
    _login(client, *ADMIN)
    translator_pw = _staff(client, "translator1", "translator")
    editor_pw = _staff(client, "editor1", "editor")
    assert (
        client.post(
            "/api/admin/users",
            json={"username": "x", "role": "boss", "password": "long-enough-password"},
            headers=H,
        ).status_code
        == 422
    )
    client.post("/api/auth/logout")
    _login(client, "translator1", translator_pw)
    price = {
        "crop": "potato",
        "market": "Gilgit",
        "price": 100,
        "unit": "per kg",
        "observed_on": str(date.today()),
        "source": "test",
    }
    assert client.post("/api/admin/market", json=price, headers=H).status_code == 403
    assert client.get("/api/admin/users").status_code == 403
    client.post("/api/auth/logout")
    _login(client, "editor1", editor_pw)
    assert client.post("/api/admin/market", json=price, headers=H).status_code == 200


def test_market_prices_exist_only_with_a_source_and_are_never_invented(make_client, tiny_model_dir):
    client = _admin_client(make_client, tiny_model_dir)
    empty = client.get("/api/market").json()
    assert empty["latest"] == [] and "not live" in empty["note"]
    _login(client, *ADMIN)
    base = {"crop": "Potato", "market": "Gilgit sabzi mandi", "district": "Gilgit", "unit": "per kg"}
    assert (
        client.post(
            "/api/admin/market", json={**base, "price": 90, "observed_on": str(date.today())}, headers=H
        ).status_code
        == 422
    )
    future = str(date.today() + timedelta(days=5))
    assert (
        client.post(
            "/api/admin/market",
            json={**base, "price": 90, "observed_on": future, "source": "Market committee"},
            headers=H,
        ).status_code
        == 422
    )
    bad_link = {
        **base,
        "price": 90,
        "observed_on": str(date.today()),
        "source": "x list",
        "source_url": "javascript:alert(1)",
    }
    assert client.post("/api/admin/market", json=bad_link, headers=H).status_code == 422
    old = {
        **base,
        "price": 80,
        "observed_on": str(date.today() - timedelta(days=7)),
        "source": "Market committee list",
    }
    new = {**base, "price": 95, "observed_on": str(date.today()), "source": "Market committee list"}
    for body in (old, new):
        assert client.post("/api/admin/market", json=body, headers=H).status_code == 200
    data = client.get("/api/market?crop=potato").json()
    assert [p["price"] for p in data["latest"]] == [95] and [p["price"] for p in data["history"]] == [95, 80]
    assert data["latest"][0]["source"] == "Market committee list" and data["crops"] == ["potato"]


def test_experts_are_listed_only_when_verified_and_contactable(make_client, tiny_model_dir):
    client = _admin_client(make_client, tiny_model_dir)
    assert client.get("/api/experts").json()["items"] == []
    _login(client, *ADMIN)
    expert = {
        "name": "Test Expert",
        "district": "Hunza",
        "verification": "Checked with the district office list",
    }
    assert client.post("/api/admin/experts", json=expert, headers=H).status_code == 422  # no phone or e-mail
    added = client.post("/api/admin/experts", json={**expert, "phone": "0000-0000000"}, headers=H).json()
    assert [e["name"] for e in client.get("/api/experts?district=Hunza").json()["items"]] == ["Test Expert"]
    assert client.get("/api/experts?district=Skardu").json()["items"] == []
    client.delete(f"/api/admin/experts/{added['id']}", headers=H)
    assert client.get("/api/experts").json()["items"] == []


def test_a_farmer_asks_an_expert_and_reads_the_answer(make_client, tiny_model_dir):
    client = _admin_client(make_client, tiny_model_dir)
    files = [("photos", ("leaf.jpg", image_bytes(), "image/jpeg"))]
    data = {
        "question": "Brown spots on my apricot leaves, what is it?",
        "crop": "apricot",
        "district": "Hunza",
        "contact": "0300",
    }
    assert client.post("/api/consultations", data=data, files=files).status_code == 401  # needs the farm key
    asked = client.post("/api/consultations", data=data, files=files, headers=FARM).json()
    assert asked["status"] == "open" and len(asked["photos"]) == 1 and "contact" not in asked
    photo_url = f"/api/consultations/{asked['id']}/photos/{asked['photos'][0]}"
    assert client.get(photo_url, headers=FARM).status_code == 200
    assert (
        client.get(photo_url, headers={"X-Farm-Key": "g" * 40}).status_code == 404
    )  # someone else's question
    _login(client, *ADMIN)
    expert_pw = _staff(client, "expert1", "expert")
    client.post("/api/auth/logout")
    _login(client, "expert1", expert_pw)
    staff_view = client.get("/api/admin/consultations?status=open").json()["items"]
    assert staff_view[0]["contact"] == "0300"
    reply = client.post(
        f"/api/admin/consultations/{asked['id']}/answer",
        json={"answer": "Please send a closer photo."},
        headers=H,
    )
    assert reply.status_code == 200
    mine = client.get("/api/consultations", headers=FARM).json()["items"][0]
    assert (
        mine["status"] == "answered"
        and mine["answer"] == "Please send a closer photo."
        and mine["answered_by"] == "Expert1"
    )


def test_translations_are_served_only_after_someone_else_reviews_them(make_client, tiny_model_dir):
    client = _admin_client(make_client, tiny_model_dir)
    _login(client, *ADMIN)
    translator_pw = _staff(client, "translator1", "translator")
    client.post("/api/auth/logout")
    _login(client, "translator1", translator_pw)
    assert (
        client.post(
            "/api/admin/translations",
            json={"lang": "scl", "key": "nav.home", "value": "SHINA-HOME"},
            headers=H,
        ).json()["status"]
        == "draft"
    )
    assert (
        client.post(
            "/api/admin/translations/review",
            json={"lang": "scl", "key": "nav.home", "approve": True},
            headers=H,
        ).status_code
        == 403
    )
    assert client.get("/api/i18n/scl").json()["strings"] == {}
    client.post("/api/auth/logout")
    _login(client, *ADMIN)
    assert (
        client.post(
            "/api/admin/translations/review",
            json={"lang": "scl", "key": "nav.home", "approve": True},
            headers=H,
        ).status_code
        == 200
    )
    assert client.get("/api/i18n/scl").json()["strings"] == {"nav.home": "SHINA-HOME"}


def test_monitoring_and_content_reviews(make_client, tiny_model_dir):
    client = _admin_client(make_client, tiny_model_dir)
    client.post(
        "/api/predict", files={"image": ("l.jpg", image_bytes(), "image/jpeg")}, data={"save": "true"}
    )
    _login(client, *ADMIN)
    stats = client.get("/api/admin/stats").json()
    assert stats["saved_scans"] == 1 and stats["live"]["since"]
    items = client.get("/api/admin/content").json()["items"]
    first = items[0]["item"]
    client.post(
        "/api/admin/content/review", json={"item": first, "note": "Checked against the sources"}, headers=H
    )
    reviewed = next(i for i in client.get("/api/admin/content").json()["items"] if i["item"] == first)
    assert reviewed["reviewed_by"] == "Administrator" and reviewed["note"] == "Checked against the sources"


def test_admin_cannot_lock_themselves_out_and_short_passwords_fail(make_client, tiny_model_dir):
    client = _admin_client(make_client, tiny_model_dir)
    me = _login(client, *ADMIN).json()["user"]
    assert client.post(f"/api/admin/users/{me['id']}", json={"active": False}, headers=H).status_code == 400
    assert (
        client.post(
            "/api/admin/users", json={"username": "shorty", "role": "editor", "password": "short"}, headers=H
        ).status_code
        == 422
    )
