"""Iteration-3 endpoint tests:
- /api/agri/crop-calendar, /api/agri/pest-risk
- /api/water/drought-risk
- /api/energy/mix, /api/forest/trend
- /api/ocean/coral-risk
- /api/satellite/compare (auth, AI; 502 expected when LLM budget=0)
- /api/alerts/check (auth)
- /api/threads* (auth CRUD + replies)
- /api/teams* (auth CRUD + invite)
"""
import os
import time
import uuid
import pytest
import requests

BASE_URL = (os.environ.get("REACT_APP_BACKEND_URL") or "").rstrip("/")
API = f"{BASE_URL}/api"
ADMIN_EMAIL = "admin@earthos.app"
ADMIN_PASSWORD = "EarthOS@2026"


# ------------- fixtures -------------
@pytest.fixture(scope="session")
def admin_session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=20)
    assert r.status_code == 200, f"admin login failed: {r.status_code} {r.text[:300]}"
    tok = r.json().get("token") or r.json().get("access_token")
    if tok:
        s.headers.update({"Authorization": f"Bearer {tok}"})
    return s


@pytest.fixture(scope="session")
def user_session():
    """Register a fresh disposable test user (used as invitee for /teams/invite)."""
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    email = f"TEST_iter3_{uuid.uuid4().hex[:8]}@earthos.app"
    password = "Test@1234"
    r = s.post(f"{API}/auth/register",
               json={"email": email, "password": password, "name": "Iter3 Tester"}, timeout=20)
    assert r.status_code in (200, 201), f"register failed: {r.status_code} {r.text[:200]}"
    tok = r.json().get("token") or r.json().get("access_token")
    if tok:
        s.headers.update({"Authorization": f"Bearer {tok}"})
    s.email = email
    s.password = password
    return s


# ------------- AGRI -------------
class TestCropCalendar:
    def test_default_no_state(self, admin_session):
        r = admin_session.get(f"{API}/agri/crop-calendar", timeout=15)
        assert r.status_code == 200, r.text[:300]
        d = r.json()
        assert d["active_season"] in ("kharif", "rabi", "zaid")
        assert "seasons" in d
        for k in ("kharif", "rabi", "zaid"):
            assert k in d["seasons"]
            assert isinstance(d["seasons"][k], list) and len(d["seasons"][k]) >= 1

    def test_state_punjab(self, admin_session):
        r = admin_session.get(f"{API}/agri/crop-calendar", params={"state": "Punjab"}, timeout=15)
        assert r.status_code == 200
        d = r.json()
        assert d["state"] == "Punjab"
        assert d["active_season"] in ("kharif", "rabi", "zaid")
        assert isinstance(d["seasons"]["kharif"], list)
        assert isinstance(d["seasons"]["rabi"], list)
        assert isinstance(d["seasons"]["zaid"], list)


class TestPestRisk:
    def test_pest_risk_india(self, admin_session):
        r = admin_session.get(f"{API}/agri/pest-risk", params={"lat": 20.59, "lng": 78.96}, timeout=40)
        assert r.status_code == 200, r.text[:300]
        d = r.json()
        assert "inputs" in d and "risks" in d
        inputs = d["inputs"]
        assert "temperature_c" in inputs
        assert "humidity_pct" in inputs
        assert "rainfall_7d_mm" in inputs
        assert isinstance(d["risks"], list) and len(d["risks"]) >= 5
        for r_ in d["risks"]:
            assert "pest" in r_ and "level" in r_ and "why" in r_


# ------------- WATER: DROUGHT -------------
class TestDrought:
    def test_drought_india(self, admin_session):
        r = admin_session.get(f"{API}/water/drought-risk",
                              params={"lat": 20.59, "lng": 78.96}, timeout=60)
        assert r.status_code == 200, r.text[:400]
        d = r.json()
        for k in ("current_rain_mm", "baseline_mean_mm", "ratio", "severity", "label", "source"):
            assert k in d, f"missing {k} in {d}"
        assert isinstance(d["current_rain_mm"], (int, float))
        # severity may be "unknown" only if all 5 baselines failed; accept it but warn
        assert d["severity"] in {"extreme", "severe", "moderate", "normal", "wet", "flood_risk", "unknown"}


# ------------- ENERGY -------------
class TestEnergyMix:
    def test_energy_india(self, admin_session):
        r = admin_session.get(f"{API}/energy/mix", params={"country": "IN"}, timeout=30)
        assert r.status_code == 200, r.text[:300]
        d = r.json()
        assert d["country"] == "IN"
        assert "indicators" in d
        assert isinstance(d["indicators"], list) and len(d["indicators"]) >= 3
        codes = {i.get("code") for i in d["indicators"]}
        # at least these three
        for must in ("EG.ELC.RNEW.ZS", "EG.ELC.FOSL.ZS", "EG.ELC.HYRO.ZS"):
            assert must in codes, f"missing indicator {must}; got {codes}"
        for ind in d["indicators"]:
            assert "value" in ind and isinstance(ind["value"], (int, float))
            assert "year" in ind


# ------------- FOREST -------------
class TestForestTrend:
    def test_forest_brazil(self, admin_session):
        r = admin_session.get(f"{API}/forest/trend", params={"country": "BR"}, timeout=30)
        assert r.status_code == 200, r.text[:300]
        d = r.json()
        assert d["country"] == "BR"
        assert "series" in d and isinstance(d["series"], list) and len(d["series"]) >= 5
        for pt in d["series"][:5]:
            assert "year" in pt and isinstance(pt["year"], int)
            assert "pct" in pt and isinstance(pt["pct"], (int, float))


# ------------- OCEAN: CORAL -------------
class TestCoral:
    def test_coral_gbr(self, admin_session):
        r = admin_session.get(f"{API}/ocean/coral-risk", params={"lat": -18, "lng": 147}, timeout=30)
        assert r.status_code == 200, r.text[:300]
        d = r.json()
        assert "mmm_c" in d and isinstance(d["mmm_c"], (int, float))
        assert "alert" in d
        assert d["alert"] in {"watch_off", "watch", "warning", "alert1", "alert2", "unknown"}
        # if not unknown, the numeric fields should exist
        if d["alert"] != "unknown":
            assert isinstance(d.get("current_sst"), (int, float))
            assert isinstance(d.get("max_7d_sst"), (int, float))
            assert isinstance(d.get("anomaly_c"), (int, float))


# ------------- SATELLITE COMPARE (AI) -------------
class TestSatelliteCompare:
    def test_shape_or_502(self, admin_session):
        body = {"layer": "true_color", "before": "2024-01-01", "after": "2024-06-01",
                "region": "Indian subcontinent"}
        r = admin_session.post(f"{API}/satellite/compare", json=body, timeout=45)
        # Accept either valid 200 with analysis text OR 502 (LLM budget exhausted)
        assert r.status_code in (200, 502), r.text[:300]
        if r.status_code == 200:
            d = r.json()
            assert "analysis" in d and isinstance(d["analysis"], str) and len(d["analysis"]) > 0
            assert d["layer"] == "true_color"
            assert d["before"] == "2024-01-01"
            assert d["after"] == "2024-06-01"

    def test_missing_dates_400(self, admin_session):
        r = admin_session.post(f"{API}/satellite/compare", json={"layer": "true_color"}, timeout=15)
        assert r.status_code == 400


# ------------- ALERTS CHECK -------------
class TestAlertsCheck:
    def test_check_aqi_low_threshold_delhi(self, admin_session):
        # create an AQI alert in Delhi with very low threshold so it definitely triggers
        payload = {"type": "aqi", "city": "Delhi", "lat": 28.61, "lng": 77.21,
                   "threshold": 5, "enabled": True}
        cr = admin_session.post(f"{API}/alerts", json=payload, timeout=20)
        assert cr.status_code in (200, 201), cr.text[:200]
        created_alert = cr.json()
        # check
        chk = admin_session.get(f"{API}/alerts/check", timeout=60)
        assert chk.status_code == 200, chk.text[:300]
        d = chk.json()
        assert "checked" in d and "triggered" in d and "ts" in d
        assert isinstance(d["triggered"], list)
        assert d["checked"] >= 1
        # the alert we created should be in triggered (AQI is virtually always > 5 in Delhi)
        triggered_types = [t.get("type") for t in d["triggered"]]
        assert "aqi" in triggered_types, f"AQI alert with threshold=5 not triggered: {d}"
        # cleanup
        try:
            admin_session.delete(f"{API}/alerts/{created_alert['id']}", timeout=15)
        except Exception:
            pass


# ------------- THREADS -------------
class TestThreads:
    def test_thread_full_lifecycle(self, admin_session):
        # create
        cr = admin_session.post(f"{API}/threads",
                                json={"topic": "TEST_iter3 thread",
                                      "body": "hello world",
                                      "category": "general"}, timeout=20)
        assert cr.status_code == 200, cr.text[:300]
        thread = cr.json()
        assert thread["topic"] == "TEST_iter3 thread"
        assert thread["replies"] == 0
        assert "id" in thread
        tid = thread["id"]
        # list
        lr = admin_session.get(f"{API}/threads", timeout=20)
        assert lr.status_code == 200
        assert any(t["id"] == tid for t in lr.json()["threads"])
        # get
        gr = admin_session.get(f"{API}/threads/{tid}", timeout=20)
        assert gr.status_code == 200
        gd = gr.json()
        assert gd["thread"]["id"] == tid
        assert isinstance(gd["replies"], list) and len(gd["replies"]) == 0
        # reply
        rr = admin_session.post(f"{API}/threads/{tid}/replies",
                                json={"body": "first reply"}, timeout=20)
        assert rr.status_code == 200, rr.text[:300]
        assert rr.json()["body"] == "first reply"
        # get again — replies count should be 1
        gr2 = admin_session.get(f"{API}/threads/{tid}", timeout=20)
        assert gr2.status_code == 200
        gd2 = gr2.json()
        assert gd2["thread"]["replies"] == 1
        assert len(gd2["replies"]) == 1
        # delete
        dr = admin_session.delete(f"{API}/threads/{tid}", timeout=20)
        assert dr.status_code == 200
        # verify gone
        gr3 = admin_session.get(f"{API}/threads/{tid}", timeout=20)
        assert gr3.status_code == 404

    def test_non_owner_delete_forbidden(self, admin_session, user_session):
        cr = user_session.post(f"{API}/threads",
                               json={"topic": "TEST_iter3 owned by user",
                                     "body": "body"}, timeout=20)
        assert cr.status_code == 200
        tid = cr.json()["id"]
        # try to delete as admin -- admin is allowed by role rule
        # Instead create as admin and try delete as non-owner user
        cr2 = admin_session.post(f"{API}/threads",
                                 json={"topic": "TEST_iter3 admin owned", "body": "x"}, timeout=20)
        tid2 = cr2.json()["id"]
        dr = user_session.delete(f"{API}/threads/{tid2}", timeout=20)
        assert dr.status_code == 403
        # cleanup
        admin_session.delete(f"{API}/threads/{tid2}", timeout=10)
        user_session.delete(f"{API}/threads/{tid}", timeout=10)


# ------------- TEAMS -------------
class TestTeams:
    def test_team_lifecycle_and_invite(self, admin_session, user_session):
        # create team as admin
        cr = admin_session.post(f"{API}/teams",
                                json={"name": "TEST_iter3 team", "description": "desc"}, timeout=20)
        assert cr.status_code == 200, cr.text[:300]
        team = cr.json()
        assert team["name"] == "TEST_iter3 team"
        assert len(team["members"]) == 1
        tid = team["id"]
        # list as admin (should appear)
        lr = admin_session.get(f"{API}/teams", timeout=20)
        assert lr.status_code == 200
        assert any(t["id"] == tid for t in lr.json()["teams"])
        # invite the test user
        invitee_email = getattr(user_session, "email", None)
        assert invitee_email
        ir = admin_session.post(f"{API}/teams/{tid}/invite",
                                json={"email": invitee_email, "role": "member"}, timeout=20)
        assert ir.status_code == 200, ir.text[:300]
        # verify member was added
        lr2 = admin_session.get(f"{API}/teams", timeout=20)
        members = [t for t in lr2.json()["teams"] if t["id"] == tid][0]["members"]
        assert any(m["email"].lower() == invitee_email.lower() for m in members)
        # non-owner cannot invite anyone else
        ir2 = user_session.post(f"{API}/teams/{tid}/invite",
                                json={"email": "someone-else@x.com", "role": "member"}, timeout=20)
        assert ir2.status_code in (403, 404)
        # non-owner cannot delete
        d_user = user_session.delete(f"{API}/teams/{tid}", timeout=20)
        assert d_user.status_code in (403, 404)
        # owner deletes
        dr = admin_session.delete(f"{API}/teams/{tid}", timeout=20)
        assert dr.status_code == 200
