"""Tests for new Earth OS iteration-2 endpoints: mandi, sst, sst-grid, heatmap, forecast."""
import os
import pytest
import requests

BASE_URL = (os.environ.get("REACT_APP_BACKEND_URL") or "").rstrip("/")
API = f"{BASE_URL}/api"


@pytest.fixture(scope="session")
def s():
    sess = requests.Session()
    sess.headers.update({"Content-Type": "application/json"})
    return sess


# ---------- MANDI ----------
class TestMandi:
    def test_mandi_onion(self, s):
        r = s.get(f"{API}/earth/mandi", params={"commodity": "Onion", "limit": 3}, timeout=40)
        assert r.status_code == 200, r.text[:300]
        d = r.json()
        assert "records" in d and isinstance(d["records"], list)
        assert d["count"] > 0, "Expected >0 onion records from data.gov.in"
        assert d.get("total") is not None and int(d["total"]) > 0
        rec = d["records"][0]
        assert rec.get("state") is not None
        assert rec.get("market") is not None
        assert rec.get("commodity") is not None
        assert rec.get("modal_price") is not None
        assert isinstance(rec["modal_price"], (int, float))

    def test_mandi_tomato_maharashtra(self, s):
        r = s.get(f"{API}/earth/mandi",
                  params={"commodity": "Tomato", "state": "Maharashtra"}, timeout=40)
        assert r.status_code == 200, r.text[:300]
        d = r.json()
        assert "records" in d and isinstance(d["records"], list)
        # If any rows present, ensure they are Maharashtra
        for rec in d["records"][:10]:
            if rec.get("state"):
                assert rec["state"].lower() == "maharashtra"


# ---------- SST ----------
class TestSST:
    def test_sst_bay_of_bengal(self, s):
        r = s.get(f"{API}/earth/sst", params={"lat": 15, "lng": 88}, timeout=40)
        assert r.status_code == 200, r.text[:300]
        d = r.json()
        assert "summary" in d and "hourly" in d and "daily" in d
        assert d["summary"].get("current_sst") is not None
        assert isinstance(d["summary"]["current_sst"], (int, float))
        assert "current_wave_height" in d["summary"]
        assert isinstance(d["hourly"], dict)
        assert isinstance(d["daily"], dict)

    def test_sst_grid(self, s):
        r = s.get(f"{API}/earth/sst-grid", timeout=60)
        assert r.status_code == 200, r.text[:300]
        d = r.json()
        assert "points" in d and len(d["points"]) == 9
        for p in d["points"]:
            assert "name" in p and "lat" in p and "lng" in p and "sst" in p
        # Most points (>=6) should have numeric sst
        numeric = [p for p in d["points"] if isinstance(p.get("sst"), (int, float))]
        assert len(numeric) >= 6, f"Only {len(numeric)}/9 points returned numeric SST"


# ---------- HEATMAP ----------
class TestHeatmap:
    @pytest.mark.parametrize("metric", ["aqi", "temperature", "rainfall"])
    def test_heatmap_metric(self, s, metric):
        r = s.get(f"{API}/earth/heatmap", params={"metric": metric}, timeout=90)
        assert r.status_code == 200, r.text[:300]
        d = r.json()
        assert d.get("metric") == metric
        assert "cities" in d and len(d["cities"]) == 25
        for c in d["cities"]:
            assert "name" in c and "lat" in c and "lng" in c and "value" in c
        # at least some cities should have numeric values; many may be None
        # due to Open-Meteo rate-limit on 25 parallel requests (known flakiness)
        numeric = [c for c in d["cities"] if isinstance(c.get("value"), (int, float))]
        assert len(numeric) >= 10, f"{metric}: only {len(numeric)}/25 cities returned numeric value"


# ---------- FORECAST ----------
class TestForecast:
    def test_forecast_14days_delhi(self, s):
        r = s.get(f"{API}/earth/forecast",
                  params={"lat": 28.61, "lng": 77.21, "days": 14}, timeout=40)
        assert r.status_code == 200, r.text[:300]
        d = r.json()
        assert "daily" in d
        daily = d["daily"]
        for key in ("time", "temperature_2m_max", "temperature_2m_min", "precipitation_sum"):
            assert key in daily, f"missing daily.{key}"
            assert len(daily[key]) == 14, f"daily.{key} length={len(daily[key])} expected 14"
