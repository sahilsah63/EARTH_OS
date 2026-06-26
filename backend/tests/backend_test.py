"""Earth OS - End-to-end backend tests against the public preview URL.

Tests cover: auth, earth data (public APIs), reports, alerts, places,
AI assistant, and admin routes.
"""
import os
import uuid
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL") or "https://agri-brain-3.preview.emergentagent.com"
BASE_URL = BASE_URL.rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@earthos.app"
ADMIN_PASS = "EarthOS@2026"

TEST_USER_EMAIL = f"test_{uuid.uuid4().hex[:8]}@earthos.app"
TEST_USER_PASS = "Test@1234"

state = {}


# ---------- fixtures ----------
@pytest.fixture(scope="session")
def s():
    sess = requests.Session()
    sess.headers.update({"Content-Type": "application/json"})
    return sess


@pytest.fixture(scope="session")
def admin_token(s):
    r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASS}, timeout=30)
    assert r.status_code == 200, f"admin login failed: {r.status_code} {r.text}"
    data = r.json()
    assert data["user"]["role"] == "admin"
    assert data.get("token")
    return data["token"]


@pytest.fixture(scope="session")
def citizen(s):
    r = s.post(f"{API}/auth/register", json={
        "email": TEST_USER_EMAIL, "password": TEST_USER_PASS,
        "name": "TEST User", "city": "Delhi", "lat": 28.61, "lng": 77.21,
    }, timeout=30)
    assert r.status_code == 200, f"register failed: {r.status_code} {r.text}"
    d = r.json()
    assert d["user"]["email"] == TEST_USER_EMAIL
    assert d["user"]["role"] == "citizen"
    return {"token": d["token"], "user": d["user"]}


def auth_headers(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


# ---------- HEALTH ----------
class TestHealth:
    def test_root(self, s):
        r = s.get(f"{API}/", timeout=15)
        assert r.status_code == 200
        assert r.json().get("status") == "online"

    def test_health(self, s):
        r = s.get(f"{API}/health", timeout=15)
        assert r.status_code == 200
        assert r.json().get("db") == "up"


# ---------- AUTH ----------
class TestAuth:
    def test_login_admin(self, admin_token):
        assert isinstance(admin_token, str) and len(admin_token) > 20

    def test_register_citizen(self, citizen):
        assert citizen["user"]["role"] == "citizen"

    def test_me(self, s, citizen):
        r = s.get(f"{API}/auth/me", headers=auth_headers(citizen["token"]), timeout=15)
        assert r.status_code == 200
        assert r.json()["email"] == TEST_USER_EMAIL

    def test_login_wrong_password(self, s):
        r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"}, timeout=15)
        assert r.status_code == 401

    def test_duplicate_register(self, s):
        r = s.post(f"{API}/auth/register", json={
            "email": TEST_USER_EMAIL, "password": TEST_USER_PASS, "name": "dup"}, timeout=15)
        assert r.status_code == 400


# ---------- EARTH DATA ----------
class TestEarth:
    def test_earthquakes(self, s):
        r = s.get(f"{API}/earth/earthquakes", timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert "events" in d and "count" in d
        # USGS all_day usually has events; warn if 0
        if d["count"] > 0:
            ev = d["events"][0]
            assert "mag" in ev and "lat" in ev and "lng" in ev

    def test_disasters(self, s):
        r = s.get(f"{API}/earth/disasters", timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert "events" in d
        if d["events"]:
            e = d["events"][0]
            assert "category" in e
            assert "lat" in e and "lng" in e

    def test_wildfires(self, s):
        r = s.get(f"{API}/earth/wildfires", timeout=30)
        assert r.status_code == 200
        assert "events" in r.json()

    def test_storms(self, s):
        r = s.get(f"{API}/earth/storms", timeout=30)
        assert r.status_code == 200
        assert "events" in r.json()

    def test_floods(self, s):
        r = s.get(f"{API}/earth/floods", timeout=30)
        assert r.status_code == 200
        assert "events" in r.json()

    def test_volcanoes(self, s):
        r = s.get(f"{API}/earth/volcanoes", timeout=30)
        assert r.status_code == 200
        assert "events" in r.json()

    def test_weather(self, s):
        r = s.get(f"{API}/earth/weather", params={"lat": 28.61, "lng": 77.21}, timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert "current" in d and "daily" in d
        assert "temperature_2m" in d["current"]

    def test_aqi(self, s):
        r = s.get(f"{API}/earth/aqi", params={"lat": 28.61, "lng": 77.21}, timeout=30)
        assert r.status_code == 200
        assert "current" in r.json()

    def test_city_status(self, s):
        r = s.get(f"{API}/earth/city-status", params={"lat": 28.61, "lng": 77.21}, timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert "weather" in d and "aqi" in d

    def test_india_status(self, s):
        r = s.get(f"{API}/earth/india-status", timeout=60)
        assert r.status_code == 200
        d = r.json()
        assert len(d["cities"]) == 6

    def test_global_indicators(self, s):
        r = s.get(f"{API}/earth/global-indicators", timeout=60)
        assert r.status_code == 200
        d = r.json()
        assert len(d["indicators"]) >= 3


# ---------- REPORTS ----------
class TestReports:
    def test_create_and_list(self, s, citizen):
        body = {"category": "fire", "description": "TEST urgent fire near school",
                "lat": 28.61, "lng": 77.21, "location_name": "TEST"}
        r = s.post(f"{API}/reports", json=body, headers=auth_headers(citizen["token"]), timeout=15)
        assert r.status_code == 200
        d = r.json()
        assert d["category"] == "fire"
        assert d["priority"] == "high"  # AI triage for fire
        assert "_id" not in d
        state["report_id"] = d["id"]

        # list
        r2 = s.get(f"{API}/reports", timeout=15)
        assert r2.status_code == 200
        reports = r2.json()["reports"]
        assert any(x["id"] == d["id"] for x in reports)

    def test_upvote(self, s, citizen):
        rid = state["report_id"]
        r = s.post(f"{API}/reports/{rid}/upvote",
                   headers=auth_headers(citizen["token"]), timeout=15)
        assert r.status_code == 200
        assert r.json()["upvotes"] == 1

    def test_unauth_create(self, s):
        r = s.post(f"{API}/reports", json={
            "category": "fire", "description": "x", "lat": 1, "lng": 1}, timeout=15)
        assert r.status_code == 401

    def test_delete(self, s, citizen):
        rid = state["report_id"]
        r = s.delete(f"{API}/reports/{rid}", headers=auth_headers(citizen["token"]), timeout=15)
        assert r.status_code == 200


# ---------- ALERTS ----------
class TestAlerts:
    def test_alert_crud(self, s, citizen):
        body = {"type": "aqi", "city": "Delhi", "lat": 28.61, "lng": 77.21,
                "threshold": 150.0, "enabled": True}
        r = s.post(f"{API}/alerts", json=body, headers=auth_headers(citizen["token"]), timeout=15)
        assert r.status_code == 200
        aid = r.json()["id"]

        r2 = s.get(f"{API}/alerts", headers=auth_headers(citizen["token"]), timeout=15)
        assert r2.status_code == 200
        assert any(a["id"] == aid for a in r2.json()["alerts"])

        r3 = s.delete(f"{API}/alerts/{aid}", headers=auth_headers(citizen["token"]), timeout=15)
        assert r3.status_code == 200


# ---------- PLACES ----------
class TestPlaces:
    def test_place_crud(self, s, citizen):
        body = {"name": "TEST_Place", "lat": 28.61, "lng": 77.21, "notes": "n"}
        r = s.post(f"{API}/places", json=body, headers=auth_headers(citizen["token"]), timeout=15)
        assert r.status_code == 200
        pid = r.json()["id"]
        r2 = s.get(f"{API}/places", headers=auth_headers(citizen["token"]), timeout=15)
        assert any(p["id"] == pid for p in r2.json()["places"])
        r3 = s.delete(f"{API}/places/{pid}", headers=auth_headers(citizen["token"]), timeout=15)
        assert r3.status_code == 200


# ---------- AI ----------
class TestAI:
    def test_ai_chat(self, s, citizen):
        r = s.post(f"{API}/ai/chat",
                   json={"message": "In one sentence, what is Earth OS?"},
                   headers=auth_headers(citizen["token"]), timeout=120)
        assert r.status_code == 200, f"AI chat: {r.status_code} {r.text[:200]}"
        d = r.json()
        assert d.get("reply") and len(d["reply"]) > 5
        assert d.get("session_id")
        state["ai_session"] = d["session_id"]

    def test_ai_history(self, s, citizen):
        # small delay to ensure insert completed
        time.sleep(1)
        r = s.get(f"{API}/ai/history", headers=auth_headers(citizen["token"]), timeout=20)
        assert r.status_code == 200
        msgs = r.json()["messages"]
        assert len(msgs) >= 1

    def test_ai_briefing(self, s, citizen):
        r = s.get(f"{API}/ai/briefing", headers=auth_headers(citizen["token"]), timeout=120)
        assert r.status_code == 200
        d = r.json()
        assert d.get("briefing") and len(d["briefing"]) > 5
        assert "snapshot" in d


# ---------- ADMIN ----------
class TestAdmin:
    def test_stats(self, s, admin_token):
        r = s.get(f"{API}/admin/stats", headers=auth_headers(admin_token), timeout=20)
        assert r.status_code == 200
        d = r.json()
        for k in ("users", "reports", "alerts", "ai_messages", "users_by_role", "reports_by_category"):
            assert k in d

    def test_users(self, s, admin_token):
        r = s.get(f"{API}/admin/users", headers=auth_headers(admin_token), timeout=20)
        assert r.status_code == 200
        assert "users" in r.json()

    def test_reports(self, s, admin_token):
        r = s.get(f"{API}/admin/reports", headers=auth_headers(admin_token), timeout=20)
        assert r.status_code == 200

    def test_audit(self, s, admin_token):
        r = s.get(f"{API}/admin/audit", headers=auth_headers(admin_token), timeout=20)
        assert r.status_code == 200

    def test_non_admin_forbidden(self, s, citizen):
        r = s.get(f"{API}/admin/stats", headers=auth_headers(citizen["token"]), timeout=15)
        assert r.status_code == 403

    def test_set_role_and_status(self, s, admin_token, citizen):
        uid = citizen["user"]["id"]
        r = s.patch(f"{API}/admin/users/{uid}/role",
                    params={"role": "ngo"},
                    headers=auth_headers(admin_token), timeout=15)
        assert r.status_code == 200
        # verify via /admin/users
        r2 = s.get(f"{API}/admin/users", headers=auth_headers(admin_token), timeout=15)
        users = r2.json()["users"]
        found = [u for u in users if u["id"] == uid]
        assert found and found[0]["role"] == "ngo"

        # Create a new report quickly to test status update
        body = {"category": "garbage", "description": "TEST status",
                "lat": 28.61, "lng": 77.21}
        rep = s.post(f"{API}/reports", json=body, headers=auth_headers(citizen["token"]), timeout=15)
        assert rep.status_code == 200
        rid = rep.json()["id"]
        r3 = s.patch(f"{API}/admin/reports/{rid}/status",
                     params={"status": "verified"},
                     headers=auth_headers(admin_token), timeout=15)
        assert r3.status_code == 200
        # cleanup
        s.delete(f"{API}/reports/{rid}", headers=auth_headers(admin_token), timeout=15)
