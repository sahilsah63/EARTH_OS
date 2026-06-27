"""Earth OS - AI Operating System for Earth (Backend)."""
from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import uuid
import logging
import asyncio
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Dict, Any

import bcrypt
import jwt
import httpx
from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, Query
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

# LLM
from emergentintegrations.llm.chat import LlmChat, UserMessage, TextDelta, StreamDone

# ---------- Config ----------
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALG = "HS256"
ADMIN_EMAIL = os.environ.get("ADMIN_EMAIL", "admin@earthos.app")
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "EarthOS@2026")
EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]

# ---------- DB ----------
client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]

# ---------- App ----------
app = FastAPI(title="Earth OS API", version="1.0.0")
api = APIRouter(prefix="/api")

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("earth_os")

# ---------- Helpers ----------
def now_utc() -> datetime:
    return datetime.now(timezone.utc)

def hash_password(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()

def verify_password(p: str, h: str) -> bool:
    try:
        return bcrypt.checkpw(p.encode(), h.encode())
    except Exception:
        return False

def create_access_token(user_id: str, email: str, role: str) -> str:
    return jwt.encode(
        {"sub": user_id, "email": email, "role": role,
         "exp": now_utc() + timedelta(hours=12), "type": "access"},
        JWT_SECRET, algorithm=JWT_ALG)

def serialize_user(u: dict) -> dict:
    return {
        "id": u["id"],
        "email": u["email"],
        "name": u.get("name", ""),
        "role": u.get("role", "citizen"),
        "city": u.get("city"),
        "lat": u.get("lat"),
        "lng": u.get("lng"),
        "created_at": u.get("created_at"),
    }

async def get_current_user(request: Request) -> dict:
    auth = request.headers.get("Authorization", "")
    token = auth[7:] if auth.startswith("Bearer ") else request.cookies.get("access_token")
    if not token:
        raise HTTPException(401, "Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
        if payload.get("type") != "access":
            raise HTTPException(401, "Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(401, "User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid token")

async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(403, "Admin only")
    return user

# ---------- Models ----------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str
    name: str
    city: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class ReportIn(BaseModel):
    category: str  # garbage, water_leakage, road_damage, flood, fire, illegal_dumping, tree_cutting
    description: str
    lat: float
    lng: float
    location_name: Optional[str] = None
    photo_base64: Optional[str] = None  # data url

class AlertIn(BaseModel):
    type: str  # flood, aqi, heatwave, rainfall, wildfire, water_shortage
    city: str
    lat: float
    lng: float
    threshold: Optional[float] = None
    enabled: bool = True

class PlaceIn(BaseModel):
    name: str
    lat: float
    lng: float
    notes: Optional[str] = None

class ChatIn(BaseModel):
    message: str
    session_id: Optional[str] = None
    context: Optional[Dict[str, Any]] = None  # e.g. {"topic":"disaster","data":{...}}

class AuditIn(BaseModel):
    action: str
    detail: Optional[str] = None

# ---------- AUTH ----------
@api.post("/auth/register")
async def register(body: RegisterIn, response: Response):
    email = body.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "Email already registered")
    uid = str(uuid.uuid4())
    doc = {
        "id": uid,
        "email": email,
        "password_hash": hash_password(body.password),
        "name": body.name,
        "role": "citizen",
        "city": body.city,
        "lat": body.lat,
        "lng": body.lng,
        "created_at": now_utc().isoformat(),
    }
    await db.users.insert_one(doc)
    token = create_access_token(uid, email, "citizen")
    response.set_cookie("access_token", token, httponly=True, secure=False, samesite="lax",
                        max_age=43200, path="/")
    return {"user": serialize_user(doc), "token": token}

@api.post("/auth/login")
async def login(body: LoginIn, response: Response):
    email = body.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(401, "Invalid credentials")
    token = create_access_token(user["id"], email, user.get("role", "citizen"))
    response.set_cookie("access_token", token, httponly=True, secure=False, samesite="lax",
                        max_age=43200, path="/")
    return {"user": serialize_user(user), "token": token}

@api.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}

@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return serialize_user(user)

# ---------- EARTH DATA (Free public APIs) ----------
USGS_URL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/{period}.geojson"
EONET_URL = "https://eonet.gsfc.nasa.gov/api/v3/events"
OPEN_METEO = "https://api.open-meteo.com/v1/forecast"
OPEN_METEO_AQ = "https://air-quality-api.open-meteo.com/v1/air-quality"
OPEN_METEO_MARINE = "https://marine-api.open-meteo.com/v1/marine"
WORLDBANK = "https://api.worldbank.org/v2"
DATA_GOV_IN = "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070"
DATA_GOV_IN_KEY = os.environ.get("DATA_GOV_IN_KEY", "579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b")

async def fetch_json(url: str, params: Optional[dict] = None, timeout: int = 15) -> dict:
    headers = {
        "User-Agent": "EarthOS/1.0 (+https://earthos.app)",
        "Accept": "application/json",
    }
    async with httpx.AsyncClient(timeout=timeout, headers=headers) as c:
        r = await c.get(url, params=params)
        r.raise_for_status()
        return r.json()

@api.get("/earth/earthquakes")
async def earthquakes(period: str = "all_day", min_mag: float = 0):
    if period not in {"all_hour", "all_day", "all_week", "all_month",
                      "significant_day", "significant_week", "significant_month",
                      "4.5_day", "4.5_week", "2.5_day", "2.5_week"}:
        period = "all_day"
    data = await fetch_json(USGS_URL.format(period=period))
    features = data.get("features", [])
    out = []
    for f in features:
        p = f.get("properties", {})
        g = f.get("geometry", {})
        coords = g.get("coordinates", [None, None, None])
        if p.get("mag") is None or p["mag"] < min_mag:
            continue
        out.append({
            "id": f.get("id"),
            "mag": p.get("mag"),
            "place": p.get("place"),
            "time": p.get("time"),
            "url": p.get("url"),
            "tsunami": p.get("tsunami"),
            "alert": p.get("alert"),
            "lng": coords[0], "lat": coords[1], "depth": coords[2],
        })
    out.sort(key=lambda x: x["mag"] or 0, reverse=True)
    return {"count": len(out), "events": out[:200]}

@api.get("/earth/disasters")
async def disasters(status: str = "open", limit: int = 50, days: int = 30):
    data = await fetch_json(EONET_URL, params={"status": status, "limit": limit, "days": days})
    events = []
    for e in data.get("events", []):
        cat = (e.get("categories") or [{}])[0]
        geom = (e.get("geometry") or [{}])
        latest = geom[-1] if geom else {}
        coords = latest.get("coordinates") or []
        lat, lng = None, None
        if isinstance(coords, list) and len(coords) >= 2:
            if isinstance(coords[0], list):
                lat, lng = coords[0][1], coords[0][0]
            else:
                lng, lat = coords[0], coords[1]
        events.append({
            "id": e.get("id"),
            "title": e.get("title"),
            "category": cat.get("title"),
            "category_id": cat.get("id"),
            "date": latest.get("date"),
            "sources": [s.get("url") for s in (e.get("sources") or [])],
            "lat": lat, "lng": lng,
            "link": e.get("link"),
        })
    return {"count": len(events), "events": events}

@api.get("/earth/weather")
async def weather(lat: float, lng: float):
    params = {
        "latitude": lat, "longitude": lng,
        "current": "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m",
        "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,uv_index_max",
        "timezone": "auto",
        "forecast_days": 7,
    }
    return await fetch_json(OPEN_METEO, params=params)

@api.get("/earth/aqi")
async def aqi(lat: float, lng: float):
    params = {
        "latitude": lat, "longitude": lng,
        "current": "european_aqi,us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone",
        "timezone": "auto",
    }
    return await fetch_json(OPEN_METEO_AQ, params=params)

@api.get("/earth/city-status")
async def city_status(lat: float, lng: float):
    w_task = fetch_json(OPEN_METEO, params={
        "latitude": lat, "longitude": lng,
        "current": "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code",
        "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum",
        "forecast_days": 3, "timezone": "auto"})
    a_task = fetch_json(OPEN_METEO_AQ, params={
        "latitude": lat, "longitude": lng,
        "current": "european_aqi,us_aqi,pm2_5,pm10", "timezone": "auto"})
    try:
        w, a = await asyncio.gather(w_task, a_task)
    except Exception as e:
        raise HTTPException(502, f"Upstream error: {e}")
    return {"weather": w, "aqi": a}

@api.get("/earth/global-indicators")
async def global_indicators():
    # World Bank indicators (returns nested arrays)
    indicators = [
        ("SP.POP.TOTL", "World Population"),
        ("AG.LND.FRST.ZS", "Forest area (% of land)"),
        ("EN.ATM.CO2E.PC", "CO2 emissions (metric tons per capita)"),
        ("ER.H2O.FWTL.ZS", "Freshwater withdrawals (% internal)"),
        ("EG.ELC.RNEW.ZS", "Renewable electricity (%)"),
    ]
    out = []
    async with httpx.AsyncClient(timeout=20) as c:
        for code, label in indicators:
            try:
                r = await c.get(f"{WORLDBANK}/country/WLD/indicator/{code}",
                                params={"format": "json", "per_page": 5})
                j = r.json()
                if isinstance(j, list) and len(j) > 1:
                    rows = [x for x in (j[1] or []) if x.get("value") is not None]
                    if rows:
                        latest = rows[0]
                        out.append({"code": code, "label": label,
                                    "value": latest["value"], "year": latest["date"]})
            except Exception:
                continue
    return {"indicators": out}

@api.get("/earth/wildfires")
async def wildfires(limit: int = 40, days: int = 14):
    data = await fetch_json(EONET_URL, params={"category": "wildfires", "status": "open",
                                               "limit": limit, "days": days})
    return data

@api.get("/earth/storms")
async def storms(limit: int = 40, days: int = 14):
    data = await fetch_json(EONET_URL, params={"category": "severeStorms", "status": "open",
                                               "limit": limit, "days": days})
    return data

@api.get("/earth/floods")
async def floods(limit: int = 40, days: int = 30):
    data = await fetch_json(EONET_URL, params={"category": "floods", "status": "open",
                                               "limit": limit, "days": days})
    return data

@api.get("/earth/volcanoes")
async def volcanoes(limit: int = 40, days: int = 90):
    data = await fetch_json(EONET_URL, params={"category": "volcanoes", "status": "open",
                                               "limit": limit, "days": days})
    return data

@api.get("/earth/mandi")
async def mandi(state: Optional[str] = None, commodity: Optional[str] = None,
                market: Optional[str] = None, limit: int = 80):
    """Live mandi (agricultural market) prices from data.gov.in."""
    params = {
        "api-key": DATA_GOV_IN_KEY,
        "format": "json",
        "limit": min(max(limit, 1), 500),
        "offset": 0,
    }
    if state:
        params["filters[state]"] = state
    if commodity:
        params["filters[commodity]"] = commodity
    if market:
        params["filters[market]"] = market
    try:
        data = await fetch_json(DATA_GOV_IN, params=params, timeout=20)
    except Exception as e:
        raise HTTPException(502, f"data.gov.in error: {e}")
    rows = data.get("records", [])
    # Normalise
    out = []
    for r in rows:
        try:
            out.append({
                "state": r.get("state"),
                "district": r.get("district"),
                "market": r.get("market"),
                "commodity": r.get("commodity"),
                "variety": r.get("variety"),
                "grade": r.get("grade"),
                "arrival_date": r.get("arrival_date"),
                "min_price": float(r["min_price"]) if r.get("min_price") not in (None, "", "NR") else None,
                "max_price": float(r["max_price"]) if r.get("max_price") not in (None, "", "NR") else None,
                "modal_price": float(r["modal_price"]) if r.get("modal_price") not in (None, "", "NR") else None,
            })
        except Exception:
            continue
    return {"count": len(out), "total": data.get("total"), "updated": data.get("updated_date"),
            "records": out}

@api.get("/earth/sst")
async def sea_surface_temperature(lat: float, lng: float, days: int = 7):
    """Sea Surface Temperature + wave/marine data from Open-Meteo Marine API.
    Source: NOAA + Copernicus marine reanalysis blended."""
    params = {
        "latitude": lat,
        "longitude": lng,
        "hourly": "sea_surface_temperature,wave_height,wave_period,wave_direction",
        "daily": "wave_height_max,wave_period_max",
        "forecast_days": max(1, min(days, 16)),
        "timezone": "auto",
    }
    try:
        data = await fetch_json(OPEN_METEO_MARINE, params=params, timeout=20)
    except Exception as e:
        raise HTTPException(502, f"Marine API error: {e}")
    # Compute simple latest reading
    hourly = data.get("hourly", {}) or {}
    times = hourly.get("time") or []
    ssts = hourly.get("sea_surface_temperature") or []
    waves = hourly.get("wave_height") or []
    now_idx = len(times) // 2 if times else 0  # approximate "current"
    summary = {
        "current_sst": ssts[now_idx] if ssts else None,
        "current_wave_height": waves[now_idx] if waves else None,
        "time": times[now_idx] if times else None,
    }
    return {"summary": summary, "hourly": hourly, "daily": data.get("daily", {})}

@api.get("/earth/sst-grid")
async def sst_grid():
    """SST snapshot across notable ocean regions for heatmap."""
    points = [
        {"name": "Arabian Sea", "lat": 15.0, "lng": 65.0},
        {"name": "Bay of Bengal", "lat": 15.0, "lng": 88.0},
        {"name": "South China Sea", "lat": 15.0, "lng": 115.0},
        {"name": "Mediterranean", "lat": 36.0, "lng": 18.0},
        {"name": "Gulf of Mexico", "lat": 25.0, "lng": -90.0},
        {"name": "North Atlantic", "lat": 45.0, "lng": -40.0},
        {"name": "Equatorial Pacific", "lat": 0.0, "lng": -160.0},
        {"name": "Southern Ocean", "lat": -55.0, "lng": 0.0},
        {"name": "Coral Triangle", "lat": -5.0, "lng": 130.0},
    ]
    async def one(p):
        try:
            d = await fetch_json(OPEN_METEO_MARINE, params={
                "latitude": p["lat"], "longitude": p["lng"],
                "hourly": "sea_surface_temperature",
                "forecast_days": 1, "timezone": "auto"}, timeout=12)
            ssts = d.get("hourly", {}).get("sea_surface_temperature") or []
            sst = next((v for v in ssts if v is not None), None)
            return {**p, "sst": sst}
        except Exception:
            return {**p, "sst": None}
    sem = asyncio.Semaphore(4)
    async def wrapped(p):
        async with sem:
            return await one(p)
    results = await asyncio.gather(*[wrapped(p) for p in points])
    return {"points": results}

@api.get("/earth/forecast")
async def forecast(lat: float, lng: float, days: int = 7):
    """7/14-day daily forecast for charts."""
    params = {
        "latitude": lat, "longitude": lng,
        "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,uv_index_max,weather_code",
        "timezone": "auto",
        "forecast_days": max(1, min(days, 16)),
    }
    return await fetch_json(OPEN_METEO, params=params)

@api.get("/earth/heatmap")
async def heatmap(metric: str = "aqi"):
    """Heatmap data across 25 major Indian cities for AQI / temperature / rainfall."""
    cities = [
        ("Delhi", 28.6139, 77.2090), ("Mumbai", 19.0760, 72.8777),
        ("Bengaluru", 12.9716, 77.5946), ("Kolkata", 22.5726, 88.3639),
        ("Chennai", 13.0827, 80.2707), ("Hyderabad", 17.3850, 78.4867),
        ("Pune", 18.5204, 73.8567), ("Ahmedabad", 23.0225, 72.5714),
        ("Jaipur", 26.9124, 75.7873), ("Lucknow", 26.8467, 80.9462),
        ("Kanpur", 26.4499, 80.3319), ("Nagpur", 21.1458, 79.0882),
        ("Indore", 22.7196, 75.8577), ("Bhopal", 23.2599, 77.4126),
        ("Patna", 25.5941, 85.1376), ("Ludhiana", 30.9000, 75.8573),
        ("Agra", 27.1767, 78.0081), ("Varanasi", 25.3176, 82.9739),
        ("Srinagar", 34.0837, 74.7973), ("Amritsar", 31.6340, 74.8723),
        ("Visakhapatnam", 17.6868, 83.2185), ("Surat", 21.1702, 72.8311),
        ("Coimbatore", 11.0168, 76.9558), ("Guwahati", 26.1445, 91.7362),
        ("Bhubaneswar", 20.2961, 85.8245),
    ]
    metric = metric.lower()
    sem = asyncio.Semaphore(5)
    async def one(c):
        name, lat, lng = c
        async with sem:
            try:
                if metric == "aqi":
                    d = await fetch_json(OPEN_METEO_AQ, params={
                        "latitude": lat, "longitude": lng,
                        "current": "us_aqi,pm2_5", "timezone": "auto"}, timeout=12)
                    return {"name": name, "lat": lat, "lng": lng,
                            "value": d.get("current", {}).get("us_aqi"),
                            "extra": d.get("current", {}).get("pm2_5")}
                elif metric == "temperature":
                    d = await fetch_json(OPEN_METEO, params={
                        "latitude": lat, "longitude": lng,
                        "current": "temperature_2m", "timezone": "auto"}, timeout=12)
                    return {"name": name, "lat": lat, "lng": lng,
                            "value": d.get("current", {}).get("temperature_2m")}
                else:  # rainfall — use daily sum so dry-season map isn't all zeros
                    d = await fetch_json(OPEN_METEO, params={
                        "latitude": lat, "longitude": lng,
                        "daily": "precipitation_sum",
                        "forecast_days": 1, "timezone": "auto"}, timeout=12)
                    series = d.get("daily", {}).get("precipitation_sum") or []
                    return {"name": name, "lat": lat, "lng": lng,
                            "value": series[0] if series else None}
            except Exception:
                return {"name": name, "lat": lat, "lng": lng, "value": None}
    results = await asyncio.gather(*[one(c) for c in cities])
    return {"metric": metric, "cities": results}

# ---------- AGRI: PEST + CROP CALENDAR ----------
OPEN_METEO_ARCHIVE = "https://archive-api.open-meteo.com/v1/archive"

CROP_CALENDAR_IN = {
    "default": {
        "kharif": ["Rice", "Maize", "Cotton", "Soybean", "Pulses (Tur, Moong)", "Groundnut"],
        "rabi": ["Wheat", "Barley", "Mustard", "Gram (Chana)", "Peas"],
        "zaid": ["Watermelon", "Cucumber", "Vegetables"],
    },
    "Punjab": {"kharif": ["Rice (Basmati)", "Cotton", "Maize"], "rabi": ["Wheat", "Mustard", "Barley"], "zaid": ["Maize", "Sunflower"]},
    "Haryana": {"kharif": ["Rice", "Cotton", "Bajra"], "rabi": ["Wheat", "Mustard"], "zaid": ["Sunflower"]},
    "Uttar Pradesh": {"kharif": ["Rice", "Sugarcane", "Maize", "Pulses"], "rabi": ["Wheat", "Mustard", "Gram"], "zaid": ["Sugarcane", "Watermelon"]},
    "Maharashtra": {"kharif": ["Cotton", "Soybean", "Pulses", "Bajra"], "rabi": ["Jowar", "Wheat", "Gram"], "zaid": ["Groundnut"]},
    "Karnataka": {"kharif": ["Ragi", "Jowar", "Cotton", "Pulses"], "rabi": ["Wheat", "Jowar"], "zaid": ["Rice (irrigated)"]},
    "Tamil Nadu": {"kharif": ["Rice", "Groundnut", "Pulses"], "rabi": ["Rice (Samba)", "Cotton"], "zaid": ["Sugarcane"]},
    "West Bengal": {"kharif": ["Rice (Aman)", "Jute", "Maize"], "rabi": ["Rice (Boro)", "Mustard", "Potato"], "zaid": ["Sesame"]},
    "Gujarat": {"kharif": ["Groundnut", "Cotton", "Bajra"], "rabi": ["Wheat", "Cumin"], "zaid": ["Tobacco"]},
    "Rajasthan": {"kharif": ["Bajra", "Pulses", "Cotton"], "rabi": ["Wheat", "Mustard", "Gram"], "zaid": ["Watermelon"]},
    "Madhya Pradesh": {"kharif": ["Soybean", "Maize", "Cotton"], "rabi": ["Wheat", "Gram", "Mustard"], "zaid": ["Moong"]},
    "Andhra Pradesh": {"kharif": ["Rice", "Cotton", "Groundnut"], "rabi": ["Rice", "Pulses"], "zaid": ["Sugarcane"]},
    "Telangana": {"kharif": ["Cotton", "Rice", "Maize"], "rabi": ["Rice", "Gram"], "zaid": ["Vegetables"]},
    "Bihar": {"kharif": ["Rice", "Maize", "Jute"], "rabi": ["Wheat", "Lentil", "Gram"], "zaid": ["Vegetables"]},
    "Odisha": {"kharif": ["Rice", "Pulses"], "rabi": ["Rice", "Mustard"], "zaid": ["Groundnut"]},
    "Keralam": {"kharif": ["Rice", "Coconut", "Spices"], "rabi": ["Rice (Mundakan)", "Pulses"], "zaid": ["Vegetables"]},
    "Assam": {"kharif": ["Rice (Sali)", "Jute"], "rabi": ["Rice (Boro)", "Wheat"], "zaid": ["Mustard"]},
}

@api.get("/agri/crop-calendar")
async def crop_calendar(state: Optional[str] = None):
    base = CROP_CALENDAR_IN.get(state, CROP_CALENDAR_IN["default"]) if state else CROP_CALENDAR_IN["default"]
    month = now_utc().month
    if 6 <= month <= 10:
        active = "kharif"
    elif month in (11, 12, 1, 2, 3):
        active = "rabi"
    else:
        active = "zaid"
    return {"state": state or "All India", "active_season": active,
            "seasons": base, "month": month, "source": "ICAR/MoAFW curated"}

def _pest_risks(temp, hum, rain_mm_7d):
    """Heuristic pest pressure based on agronomy literature (ICAR thresholds)."""
    out = []
    def add(name, level, why):
        out.append({"pest": name, "level": level, "why": why})
    # Aphids (cool + humid): 15-25°C, RH > 60%
    if temp is not None and 15 <= temp <= 25 and (hum or 0) > 60:
        add("Aphids", "HIGH", f"Temp {temp}°C + RH {hum}% favours aphid colonies on mustard/wheat/cotton.")
    elif temp is not None and 12 <= temp <= 28:
        add("Aphids", "MEDIUM", "Conditions partially favourable.")
    else:
        add("Aphids", "LOW", "Out of preferred range.")
    # Whitefly: 25-32°C, dry, RH 50-70
    if temp is not None and 25 <= temp <= 35 and (hum or 0) < 70 and (rain_mm_7d or 0) < 30:
        add("Whitefly", "HIGH", f"Hot ({temp}°C) and relatively dry conditions favour whitefly on cotton/vegetables.")
    else:
        add("Whitefly", "LOW", "Conditions not favourable.")
    # Brown plant hopper (rice): 25-30°C, RH > 80%
    if temp is not None and 25 <= temp <= 32 and (hum or 0) > 80:
        add("Brown Plant Hopper (Rice)", "HIGH", f"Humid {hum}% + {temp}°C in rice belt — high BPH pressure.")
    else:
        add("Brown Plant Hopper (Rice)", "LOW", "Humidity/temperature outside risk zone.")
    # Pink bollworm (cotton): 25-32°C
    if temp is not None and 25 <= temp <= 32:
        add("Pink Bollworm (Cotton)", "MEDIUM", "Optimal range for pink bollworm — monitor pheromone traps.")
    else:
        add("Pink Bollworm (Cotton)", "LOW", "Below optimal temperature.")
    # Fall Armyworm (maize): warm + recent rain
    if temp is not None and 22 <= temp <= 32 and (rain_mm_7d or 0) > 10:
        add("Fall Armyworm (Maize)", "HIGH", f"Warm + recent rainfall {rain_mm_7d}mm: high FAW egg-laying.")
    else:
        add("Fall Armyworm (Maize)", "LOW", "Either too dry or too cool.")
    # Locust swarm risk: warm + recent rain in semi-arid
    if temp is not None and temp >= 25 and (rain_mm_7d or 0) > 20:
        add("Locust (Desert)", "WATCH", "Recent rain in warm semi-arid zone — monitor FAO Locust Hub.")
    return out

@api.get("/agri/pest-risk")
async def pest_risk(lat: float, lng: float):
    """Agronomic pest pressure forecast based on temp/humidity/recent rainfall."""
    try:
        w = await fetch_json(OPEN_METEO, params={
            "latitude": lat, "longitude": lng,
            "current": "temperature_2m,relative_humidity_2m",
            "daily": "precipitation_sum",
            "past_days": 7, "forecast_days": 1, "timezone": "auto"})
    except Exception as e:
        raise HTTPException(502, f"Weather upstream error: {e}")
    cur = w.get("current", {}) or {}
    daily = w.get("daily", {}) or {}
    rain7 = sum((daily.get("precipitation_sum") or [])[:7]) if daily.get("precipitation_sum") else None
    risks = _pest_risks(cur.get("temperature_2m"), cur.get("relative_humidity_2m"), rain7)
    return {"location": {"lat": lat, "lng": lng}, "inputs": {
        "temperature_c": cur.get("temperature_2m"),
        "humidity_pct": cur.get("relative_humidity_2m"),
        "rainfall_7d_mm": round(rain7, 1) if rain7 is not None else None,
    }, "risks": risks, "source": "Open-Meteo + ICAR thresholds"}

# ---------- WATER: DROUGHT RISK ----------
@api.get("/water/drought-risk")
async def drought_risk(lat: float, lng: float):
    """SPI-90d proxy: compare last-90d rainfall against the same window over last 10y."""
    today = now_utc().date()
    end = today
    start = end - timedelta(days=90)
    # Pull current 90-day rainfall
    cur_task = fetch_json(OPEN_METEO_ARCHIVE, params={
        "latitude": lat, "longitude": lng,
        "start_date": start.isoformat(), "end_date": end.isoformat(),
        "daily": "precipitation_sum", "timezone": "auto"}, timeout=25)
    # Climatology: same window over previous 5 years (gives a baseline mean)
    async def baseline(yrs_ago):
        s = start.replace(year=start.year - yrs_ago)
        e = end.replace(year=end.year - yrs_ago)
        try:
            d = await fetch_json(OPEN_METEO_ARCHIVE, params={
                "latitude": lat, "longitude": lng,
                "start_date": s.isoformat(), "end_date": e.isoformat(),
                "daily": "precipitation_sum", "timezone": "auto"}, timeout=25)
            arr = d.get("daily", {}).get("precipitation_sum") or []
            return sum(v for v in arr if v is not None)
        except Exception:
            return None
    try:
        cur, *prev = await asyncio.gather(cur_task, baseline(1), baseline(2), baseline(3), baseline(4), baseline(5))
    except Exception as e:
        raise HTTPException(502, f"Archive upstream error: {e}")
    cur_total = sum(v for v in (cur.get("daily", {}).get("precipitation_sum") or []) if v is not None)
    prev_valid = [v for v in prev if v is not None and v > 0]
    baseline_mean = sum(prev_valid) / len(prev_valid) if prev_valid else None
    if baseline_mean:
        ratio = cur_total / baseline_mean
        if ratio < 0.40: severity, label = "extreme", "Extreme drought"
        elif ratio < 0.60: severity, label = "severe", "Severe drought"
        elif ratio < 0.80: severity, label = "moderate", "Moderate drought"
        elif ratio < 1.20: severity, label = "normal", "Normal rainfall"
        elif ratio < 1.60: severity, label = "wet", "Wet conditions"
        else: severity, label = "flood_risk", "Excess rain — flood watch"
    else:
        severity, label, ratio = "unknown", "Insufficient history", None
    return {
        "location": {"lat": lat, "lng": lng},
        "window_days": 90,
        "current_rain_mm": round(cur_total, 1),
        "baseline_mean_mm": round(baseline_mean, 1) if baseline_mean else None,
        "ratio": round(ratio, 2) if ratio else None,
        "severity": severity,
        "label": label,
        "source": "Open-Meteo ERA5 archive (5-year baseline)",
    }

# ---------- ENERGY MIX (WORLD BANK) ----------
@api.get("/energy/mix")
async def energy_mix(country: str = "IN"):
    """Renewable / fossil / hydro / nuclear share for a country (latest available year)."""
    indicators = [
        ("EG.ELC.RNEW.ZS", "Renewable electricity output (%)"),
        ("EG.ELC.FOSL.ZS", "Fossil-fuel electricity (%)"),
        ("EG.ELC.HYRO.ZS", "Hydro electricity (%)"),
        ("EG.ELC.NUCL.ZS", "Nuclear electricity (%)"),
        ("EG.USE.ELEC.KH.PC", "Electric power consumption (kWh per capita)"),
        ("EG.ELC.ACCS.ZS", "Access to electricity (% of pop)"),
    ]
    out = []
    async with httpx.AsyncClient(timeout=20, headers={"User-Agent": "EarthOS/1.0"}) as c:
        for code, label in indicators:
            try:
                r = await c.get(f"{WORLDBANK}/country/{country.upper()}/indicator/{code}",
                                params={"format": "json", "per_page": 10})
                j = r.json()
                if isinstance(j, list) and len(j) > 1:
                    rows = [x for x in (j[1] or []) if x.get("value") is not None]
                    if rows:
                        latest = rows[0]
                        out.append({"code": code, "label": label,
                                    "value": latest["value"], "year": latest["date"]})
            except Exception:
                continue
    return {"country": country.upper(), "indicators": out, "source": "World Bank Open Data"}

@api.get("/forest/trend")
async def forest_trend(country: str = "IN"):
    """Forest cover % over time."""
    try:
        async with httpx.AsyncClient(timeout=20, headers={"User-Agent": "EarthOS/1.0"}) as c:
            r = await c.get(f"{WORLDBANK}/country/{country.upper()}/indicator/AG.LND.FRST.ZS",
                            params={"format": "json", "per_page": 60})
            j = r.json()
            series = []
            if isinstance(j, list) and len(j) > 1:
                for x in (j[1] or []):
                    if x.get("value") is not None:
                        series.append({"year": int(x["date"]), "pct": x["value"]})
            series.sort(key=lambda x: x["year"])
        return {"country": country.upper(), "series": series, "source": "World Bank AG.LND.FRST.ZS"}
    except Exception as e:
        raise HTTPException(502, f"WB error: {e}")

# ---------- OCEAN: CORAL BLEACHING RISK (Degree Heating Week proxy) ----------
CORAL_THRESHOLDS = {  # local MMM (Maximum Monthly Mean) approximations
    "indo_pacific": 29.0, "great_barrier": 28.0, "caribbean": 29.5,
    "indian_ocean": 29.5, "default": 28.5,
}
def _region_for(lat, lng):
    if -25 <= lat <= 15 and 90 <= lng <= 160: return "indo_pacific"
    if -25 <= lat <= -10 and 142 <= lng <= 155: return "great_barrier"
    if 8 <= lat <= 28 and -90 <= lng <= -60: return "caribbean"
    if -30 <= lat <= 25 and 30 <= lng <= 90: return "indian_ocean"
    return "default"

@api.get("/ocean/coral-risk")
async def coral_risk(lat: float, lng: float):
    """Bleaching alert based on SST anomaly vs local MMM threshold."""
    try:
        d = await fetch_json(OPEN_METEO_MARINE, params={
            "latitude": lat, "longitude": lng,
            "hourly": "sea_surface_temperature",
            "forecast_days": 7, "timezone": "auto"}, timeout=15)
    except Exception as e:
        raise HTTPException(502, f"Marine API error: {e}")
    ssts = [v for v in (d.get("hourly", {}).get("sea_surface_temperature") or []) if v is not None]
    region = _region_for(lat, lng)
    mmm = CORAL_THRESHOLDS[region]
    if not ssts:
        return {"region": region, "mmm_c": mmm, "alert": "unknown",
                "current_sst": None, "max_7d_sst": None, "source": "Open-Meteo Marine"}
    cur = ssts[len(ssts) // 2]; mx = max(ssts)
    anomaly = mx - mmm
    if anomaly < 0: alert, label = "watch_off", "No bleaching stress"
    elif anomaly < 1: alert, label = "watch", "Bleaching Watch"
    elif anomaly < 2: alert, label = "warning", "Bleaching Warning"
    elif anomaly < 4: alert, label = "alert1", "Alert Level 1 (likely bleaching)"
    else: alert, label = "alert2", "Alert Level 2 (mortality risk)"
    return {"region": region, "mmm_c": mmm,
            "current_sst": round(cur, 2), "max_7d_sst": round(mx, 2),
            "anomaly_c": round(anomaly, 2),
            "alert": alert, "label": label,
            "source": "Open-Meteo Marine + NOAA CRW thresholds (regional MMM proxy)"}

# ---------- SATELLITE COMPARE (AI) ----------
@api.post("/satellite/compare")
async def satellite_compare(body: dict, user: dict = Depends(get_current_user)):
    layer = body.get("layer", "true_color")
    before = body.get("before")
    after = body.get("after")
    region = body.get("region", "Indian subcontinent")
    if not before or not after:
        raise HTTPException(400, "before and after dates required (YYYY-MM-DD)")
    chat = _build_chat(f"sat-{user['id']}-{layer}-{before}-{after}")
    prompt = (
        f"You are analysing two NASA GIBS satellite frames over {region}.\n"
        f"Layer: {layer.replace('_', ' ')}. Before date: {before}. After date: {after}.\n"
        f"Based on what is typically visible in {layer} imagery between these dates over {region}, "
        f"describe (in 4 short bullets) the most likely changes a remote-sensing analyst would expect to spot: "
        f"vegetation, water, fires, urban / construction, cloud cover. End with one suggested follow-up dataset."
    )
    full = []
    try:
        async for ev in chat.stream_message(UserMessage(text=prompt)):
            if isinstance(ev, TextDelta): full.append(ev.content)
            elif isinstance(ev, StreamDone): break
    except Exception as e:
        raise HTTPException(502, f"AI compare error: {e}")
    return {"analysis": "".join(full), "layer": layer, "before": before, "after": after}

# ---------- ALERT EVALUATION ----------
async def _evaluate_alert(a: dict) -> Optional[dict]:
    """Return trigger info if the alert is breached right now, else None."""
    t, lat, lng, th = a.get("type"), a.get("lat"), a.get("lng"), a.get("threshold")
    if not (lat and lng):
        return None
    try:
        if t == "aqi":
            d = await fetch_json(OPEN_METEO_AQ, params={
                "latitude": lat, "longitude": lng, "current": "us_aqi,pm2_5", "timezone": "auto"}, timeout=12)
            val = d.get("current", {}).get("us_aqi")
        elif t == "heatwave":
            d = await fetch_json(OPEN_METEO, params={
                "latitude": lat, "longitude": lng, "daily": "temperature_2m_max",
                "forecast_days": 2, "timezone": "auto"}, timeout=12)
            arr = d.get("daily", {}).get("temperature_2m_max") or []
            val = max(arr) if arr else None
        elif t == "rainfall":
            d = await fetch_json(OPEN_METEO, params={
                "latitude": lat, "longitude": lng, "daily": "precipitation_sum",
                "forecast_days": 2, "timezone": "auto"}, timeout=12)
            arr = d.get("daily", {}).get("precipitation_sum") or []
            val = max(arr) if arr else None
        elif t == "flood":
            # Use drought-risk endpoint logic light: use last 7d cumulative rain
            d = await fetch_json(OPEN_METEO, params={
                "latitude": lat, "longitude": lng, "daily": "precipitation_sum",
                "past_days": 7, "forecast_days": 1, "timezone": "auto"}, timeout=12)
            arr = d.get("daily", {}).get("precipitation_sum") or []
            val = sum(v for v in arr if v is not None)
        elif t == "wildfire":
            # Distance to nearest EONET wildfire
            data = await fetch_json(EONET_URL, params={"category": "wildfires", "status": "open", "limit": 80, "days": 14}, timeout=15)
            best = None
            for e in data.get("events", []):
                geom = (e.get("geometry") or [{}])[-1]
                c = geom.get("coordinates") or []
                if isinstance(c, list) and len(c) >= 2 and isinstance(c[0], (int, float)):
                    elng, elat = c[0], c[1]
                    # haversine quick
                    from math import radians, sin, cos, asin, sqrt
                    r = 6371.0
                    dlat = radians(elat - lat); dlng = radians(elng - lng)
                    aa = sin(dlat/2)**2 + cos(radians(lat))*cos(radians(elat))*sin(dlng/2)**2
                    dist = 2 * r * asin(sqrt(aa))
                    if best is None or dist < best:
                        best = dist
            val = best  # km
        elif t == "water_shortage":
            # drought severity ratio proxy (reuse drought-risk light)
            d = await fetch_json(OPEN_METEO, params={
                "latitude": lat, "longitude": lng, "daily": "precipitation_sum",
                "past_days": 30, "forecast_days": 1, "timezone": "auto"}, timeout=12)
            arr = d.get("daily", {}).get("precipitation_sum") or []
            val = sum(v for v in arr if v is not None)  # mm in last 30d
        else:
            return None
    except Exception:
        return None
    if val is None or th is None:
        return None
    # For wildfire & water_shortage, breach is LOW threshold; for others, HIGH
    triggered = (val <= th) if t in {"wildfire", "water_shortage"} else (val >= th)
    if not triggered:
        return None
    return {"alert_id": a.get("id"), "type": t, "city": a.get("city"),
            "value": val, "threshold": th, "lat": lat, "lng": lng}

@api.get("/alerts/check")
async def check_alerts(user: dict = Depends(get_current_user)):
    """Evaluate all of the user's enabled alerts against live data and return triggers."""
    alerts = await db.alerts.find({"user_id": user["id"], "enabled": True}, {"_id": 0}).to_list(200)
    sem = asyncio.Semaphore(5)
    async def _one(a):
        async with sem:
            return await _evaluate_alert(a)
    results = await asyncio.gather(*[_one(a) for a in alerts])
    triggers = [r for r in results if r]
    return {"checked": len(alerts), "triggered": triggers, "ts": now_utc().isoformat()}

# ---------- DISCUSSION THREADS (COMMUNITY) ----------
class ThreadIn(BaseModel):
    topic: str
    body: str
    category: Optional[str] = "general"

class ReplyIn(BaseModel):
    body: str

@api.post("/threads")
async def create_thread(body: ThreadIn, user: dict = Depends(get_current_user)):
    tid = str(uuid.uuid4())
    doc = {"id": tid, "user_id": user["id"], "user_name": user.get("name", "Anon"),
           "topic": body.topic, "body": body.body, "category": body.category or "general",
           "replies": 0, "created_at": now_utc().isoformat()}
    await db.threads.insert_one(doc)
    return {k: v for k, v in doc.items() if k != "_id"}

@api.get("/threads")
async def list_threads(limit: int = 60, category: Optional[str] = None):
    q = {}
    if category: q["category"] = category
    docs = await db.threads.find(q, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return {"threads": docs}

@api.get("/threads/{tid}")
async def get_thread(tid: str):
    th = await db.threads.find_one({"id": tid}, {"_id": 0})
    if not th: raise HTTPException(404, "Not found")
    replies = await db.thread_replies.find({"thread_id": tid}, {"_id": 0}).sort("created_at", 1).to_list(500)
    return {"thread": th, "replies": replies}

@api.post("/threads/{tid}/replies")
async def add_reply(tid: str, body: ReplyIn, user: dict = Depends(get_current_user)):
    th = await db.threads.find_one({"id": tid})
    if not th: raise HTTPException(404, "Not found")
    rid = str(uuid.uuid4())
    doc = {"id": rid, "thread_id": tid, "user_id": user["id"],
           "user_name": user.get("name", "Anon"), "body": body.body,
           "created_at": now_utc().isoformat()}
    await db.thread_replies.insert_one(doc)
    await db.threads.update_one({"id": tid}, {"$inc": {"replies": 1}})
    return {k: v for k, v in doc.items() if k != "_id"}

@api.delete("/threads/{tid}")
async def del_thread(tid: str, user: dict = Depends(get_current_user)):
    th = await db.threads.find_one({"id": tid})
    if not th: raise HTTPException(404, "Not found")
    if th["user_id"] != user["id"] and user.get("role") != "admin":
        raise HTTPException(403, "Forbidden")
    await db.threads.delete_one({"id": tid})
    await db.thread_replies.delete_many({"thread_id": tid})
    return {"ok": True}

# ---------- ORG TEAMS ----------
class TeamIn(BaseModel):
    name: str
    description: Optional[str] = None

class TeamInviteIn(BaseModel):
    email: EmailStr
    role: Optional[str] = "member"

@api.post("/teams")
async def create_team(body: TeamIn, user: dict = Depends(get_current_user)):
    tid = str(uuid.uuid4())
    doc = {"id": tid, "owner_id": user["id"], "name": body.name,
           "description": body.description, "members": [{"user_id": user["id"], "email": user["email"], "role": "owner"}],
           "created_at": now_utc().isoformat()}
    await db.teams.insert_one(doc)
    return {k: v for k, v in doc.items() if k != "_id"}

@api.get("/teams")
async def list_teams(user: dict = Depends(get_current_user)):
    docs = await db.teams.find({"members.user_id": user["id"]}, {"_id": 0}).to_list(50)
    return {"teams": docs}

@api.post("/teams/{tid}/invite")
async def invite_member(tid: str, body: TeamInviteIn, user: dict = Depends(get_current_user)):
    team = await db.teams.find_one({"id": tid})
    if not team: raise HTTPException(404, "Team not found")
    if team["owner_id"] != user["id"]:
        raise HTTPException(403, "Only owner can invite")
    invited = await db.users.find_one({"email": body.email.lower()}, {"_id": 0, "password_hash": 0})
    if not invited:
        raise HTTPException(404, "User must register first")
    if any(m["user_id"] == invited["id"] for m in team["members"]):
        raise HTTPException(400, "Already a member")
    await db.teams.update_one({"id": tid}, {"$push": {"members": {
        "user_id": invited["id"], "email": invited["email"], "role": body.role or "member"}}})
    return {"ok": True}

@api.delete("/teams/{tid}")
async def del_team(tid: str, user: dict = Depends(get_current_user)):
    team = await db.teams.find_one({"id": tid})
    if not team: raise HTTPException(404, "Not found")
    if team["owner_id"] != user["id"]:
        raise HTTPException(403, "Only owner can delete")
    await db.teams.delete_one({"id": tid})
    return {"ok": True}

@api.get("/earth/india-status")
async def india_status():
    # Cities to monitor
    cities = [
        {"name": "Delhi", "lat": 28.6139, "lng": 77.2090},
        {"name": "Mumbai", "lat": 19.0760, "lng": 72.8777},
        {"name": "Bengaluru", "lat": 12.9716, "lng": 77.5946},
        {"name": "Kolkata", "lat": 22.5726, "lng": 88.3639},
        {"name": "Chennai", "lat": 13.0827, "lng": 80.2707},
        {"name": "Hyderabad", "lat": 17.3850, "lng": 78.4867},
    ]
    async def one(city):
        try:
            w = await fetch_json(OPEN_METEO, params={
                "latitude": city["lat"], "longitude": city["lng"],
                "current": "temperature_2m,precipitation,weather_code,wind_speed_10m",
                "timezone": "auto"})
            a = await fetch_json(OPEN_METEO_AQ, params={
                "latitude": city["lat"], "longitude": city["lng"],
                "current": "european_aqi,us_aqi,pm2_5", "timezone": "auto"})
            return {**city,
                    "temp": w["current"]["temperature_2m"],
                    "precip": w["current"]["precipitation"],
                    "wind": w["current"]["wind_speed_10m"],
                    "aqi": a["current"].get("us_aqi"),
                    "pm25": a["current"].get("pm2_5")}
        except Exception:
            return {**city, "error": True}
    results = await asyncio.gather(*[one(c) for c in cities])
    return {"cities": results}

# ---------- REPORTS ----------
@api.post("/reports")
async def create_report(body: ReportIn, user: dict = Depends(get_current_user)):
    rid = str(uuid.uuid4())
    doc = {
        "id": rid,
        "user_id": user["id"],
        "user_name": user.get("name"),
        "category": body.category,
        "description": body.description,
        "lat": body.lat,
        "lng": body.lng,
        "location_name": body.location_name,
        "photo_base64": body.photo_base64,
        "status": "pending",
        "priority": classify_priority(body.category, body.description),
        "upvotes": 0,
        "created_at": now_utc().isoformat(),
    }
    await db.reports.insert_one(doc)
    await audit_log(user["id"], "report.create", f"category={body.category}")
    return {k: v for k, v in doc.items() if k != "_id"}

def classify_priority(category: str, desc: str) -> str:
    high = {"fire", "flood", "illegal_dumping"}
    if category in high:
        return "high"
    if any(w in desc.lower() for w in ["urgent", "emergency", "danger", "kids", "school"]):
        return "high"
    return "medium" if category in {"water_leakage", "tree_cutting"} else "low"

@api.get("/reports")
async def list_reports(limit: int = 50, category: Optional[str] = None,
                       mine: bool = False, request: Request = None):
    q = {}
    if category:
        q["category"] = category
    if mine:
        try:
            user = await get_current_user(request)
            q["user_id"] = user["id"]
        except HTTPException:
            return {"reports": []}
    docs = await db.reports.find(q, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return {"reports": docs}

@api.post("/reports/{rid}/upvote")
async def upvote(rid: str, user: dict = Depends(get_current_user)):
    res = await db.reports.update_one({"id": rid}, {"$inc": {"upvotes": 1}})
    if res.matched_count == 0:
        raise HTTPException(404, "Report not found")
    doc = await db.reports.find_one({"id": rid}, {"_id": 0})
    return doc

@api.delete("/reports/{rid}")
async def delete_report(rid: str, user: dict = Depends(get_current_user)):
    doc = await db.reports.find_one({"id": rid})
    if not doc:
        raise HTTPException(404, "Not found")
    if doc["user_id"] != user["id"] and user.get("role") != "admin":
        raise HTTPException(403, "Forbidden")
    await db.reports.delete_one({"id": rid})
    return {"ok": True}

# ---------- SMART ALERTS ----------
@api.post("/alerts")
async def create_alert(body: AlertIn, user: dict = Depends(get_current_user)):
    aid = str(uuid.uuid4())
    doc = {"id": aid, "user_id": user["id"], **body.model_dump(),
           "created_at": now_utc().isoformat()}
    await db.alerts.insert_one(doc)
    return {k: v for k, v in doc.items() if k != "_id"}

@api.get("/alerts")
async def list_alerts(user: dict = Depends(get_current_user)):
    docs = await db.alerts.find({"user_id": user["id"]}, {"_id": 0}).to_list(200)
    return {"alerts": docs}

@api.delete("/alerts/{aid}")
async def delete_alert(aid: str, user: dict = Depends(get_current_user)):
    await db.alerts.delete_one({"id": aid, "user_id": user["id"]})
    return {"ok": True}

# ---------- SAVED PLACES ----------
@api.post("/places")
async def create_place(body: PlaceIn, user: dict = Depends(get_current_user)):
    pid = str(uuid.uuid4())
    doc = {"id": pid, "user_id": user["id"], **body.model_dump(),
           "created_at": now_utc().isoformat()}
    await db.places.insert_one(doc)
    return {k: v for k, v in doc.items() if k != "_id"}

@api.get("/places")
async def list_places(user: dict = Depends(get_current_user)):
    docs = await db.places.find({"user_id": user["id"]}, {"_id": 0}).to_list(200)
    return {"places": docs}

@api.delete("/places/{pid}")
async def delete_place(pid: str, user: dict = Depends(get_current_user)):
    await db.places.delete_one({"id": pid, "user_id": user["id"]})
    return {"ok": True}

# ---------- AI ASSISTANT ----------
AI_SYSTEM = (
    "You are Earth OS, a planetary intelligence AI assistant. "
    "You analyze real-time Earth data: disasters, climate, agriculture, water, air quality, "
    "energy, and infrastructure. Always give concise, data-driven answers in 3-6 bullet points. "
    "When given context data, cite specific numbers. If asked about disasters or risks, "
    "include risk level, likely causes, suggested actions, and limitations of the data. "
    "Never invent data; if uncertain, say so."
)

def _build_chat(session_id: str) -> LlmChat:
    return LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message=AI_SYSTEM,
    ).with_model("anthropic", "claude-sonnet-4-5-20250929")

@api.post("/ai/chat")
async def ai_chat(body: ChatIn, user: dict = Depends(get_current_user)):
    session_id = body.session_id or str(uuid.uuid4())
    chat = _build_chat(session_id)
    user_text = body.message
    if body.context:
        user_text = f"Context data: {body.context}\n\nUser question: {body.message}"
    try:
        full = []
        async for ev in chat.stream_message(UserMessage(text=user_text)):
            if isinstance(ev, TextDelta):
                full.append(ev.content)
            elif isinstance(ev, StreamDone):
                break
        reply = "".join(full)
    except Exception as e:
        logger.exception("AI chat failed")
        raise HTTPException(502, f"AI service error: {e}")
    # store history
    await db.ai_messages.insert_one({
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "session_id": session_id,
        "user_message": body.message,
        "reply": reply,
        "context": body.context,
        "created_at": now_utc().isoformat(),
    })
    return {"session_id": session_id, "reply": reply}

@api.post("/ai/stream")
async def ai_stream(body: ChatIn, user: dict = Depends(get_current_user)):
    session_id = body.session_id or str(uuid.uuid4())
    chat = _build_chat(session_id)
    user_text = body.message
    if body.context:
        user_text = f"Context data: {body.context}\n\nUser question: {body.message}"

    async def gen():
        full = []
        try:
            async for ev in chat.stream_message(UserMessage(text=user_text)):
                if isinstance(ev, TextDelta):
                    full.append(ev.content)
                    yield f"data: {ev.content}\n\n"
                elif isinstance(ev, StreamDone):
                    yield "data: [DONE]\n\n"
                    break
        except Exception as e:
            yield f"data: [ERROR] {e}\n\n"
        # persist
        await db.ai_messages.insert_one({
            "id": str(uuid.uuid4()),
            "user_id": user["id"],
            "session_id": session_id,
            "user_message": body.message,
            "reply": "".join(full),
            "context": body.context,
            "created_at": now_utc().isoformat(),
        })

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

@api.get("/ai/history")
async def ai_history(user: dict = Depends(get_current_user), limit: int = 30):
    docs = await db.ai_messages.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return {"messages": list(reversed(docs))}

@api.get("/ai/briefing")
async def ai_briefing(user: dict = Depends(get_current_user)):
    # Pull a quick snapshot then ask Claude to brief
    try:
        eonet = await fetch_json(EONET_URL, params={"status": "open", "limit": 8, "days": 5})
        quakes = await fetch_json(USGS_URL.format(period="significant_week"))
    except Exception as e:
        raise HTTPException(502, f"Upstream error: {e}")
    snapshot = {
        "open_events": [{"title": x.get("title"), "category": (x.get("categories") or [{}])[0].get("title")}
                        for x in eonet.get("events", [])[:8]],
        "significant_quakes": [{"place": q["properties"]["place"], "mag": q["properties"]["mag"]}
                               for q in quakes.get("features", [])[:6]],
    }
    chat = _build_chat(f"briefing-{user['id']}-{now_utc().date()}")
    prompt = (
        "Generate today's Earth Briefing. Use the JSON snapshot below. "
        "Produce 5 bullets max: top global risk, biggest disaster, climate signal, "
        "regional hotspot, and one citizen action.\n\n" + str(snapshot)
    )
    full = []
    try:
        async for ev in chat.stream_message(UserMessage(text=prompt)):
            if isinstance(ev, TextDelta):
                full.append(ev.content)
            elif isinstance(ev, StreamDone):
                break
    except Exception as e:
        logger.exception("AI briefing failed")
        raise HTTPException(502, f"AI service error: {e}")
    return {"briefing": "".join(full), "snapshot": snapshot}

# ---------- ADMIN ----------
async def audit_log(uid: str, action: str, detail: str = ""):
    await db.audit_log.insert_one({
        "id": str(uuid.uuid4()), "user_id": uid, "action": action,
        "detail": detail, "ts": now_utc().isoformat()})

@api.get("/admin/stats")
async def admin_stats(_: dict = Depends(require_admin)):
    users = await db.users.count_documents({})
    reports = await db.reports.count_documents({})
    alerts = await db.alerts.count_documents({})
    ai_msgs = await db.ai_messages.count_documents({})
    by_role = {}
    async for u in db.users.find({}, {"role": 1, "_id": 0}):
        r = u.get("role", "citizen")
        by_role[r] = by_role.get(r, 0) + 1
    by_cat = {}
    async for r in db.reports.find({}, {"category": 1, "_id": 0}):
        c = r.get("category", "?")
        by_cat[c] = by_cat.get(c, 0) + 1
    return {
        "users": users, "reports": reports, "alerts": alerts,
        "ai_messages": ai_msgs, "users_by_role": by_role,
        "reports_by_category": by_cat,
    }

@api.get("/admin/users")
async def admin_users(_: dict = Depends(require_admin), limit: int = 200):
    docs = await db.users.find({}, {"_id": 0, "password_hash": 0}).sort("created_at", -1).to_list(limit)
    return {"users": docs}

@api.get("/admin/reports")
async def admin_reports(_: dict = Depends(require_admin), limit: int = 200):
    docs = await db.reports.find({}, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return {"reports": docs}

@api.get("/admin/audit")
async def admin_audit(_: dict = Depends(require_admin), limit: int = 100):
    docs = await db.audit_log.find({}, {"_id": 0}).sort("ts", -1).to_list(limit)
    return {"events": docs}

@api.patch("/admin/users/{uid}/role")
async def admin_set_role(uid: str, role: str = Query(...), admin: dict = Depends(require_admin)):
    if role not in {"citizen", "ngo", "researcher", "government", "organization", "admin"}:
        raise HTTPException(400, "Invalid role")
    await db.users.update_one({"id": uid}, {"$set": {"role": role}})
    await audit_log(admin["id"], "user.role_change", f"{uid}->{role}")
    return {"ok": True}

@api.patch("/admin/reports/{rid}/status")
async def admin_set_report_status(rid: str, status: str = Query(...), admin: dict = Depends(require_admin)):
    if status not in {"pending", "verified", "resolved", "rejected"}:
        raise HTTPException(400, "Invalid status")
    await db.reports.update_one({"id": rid}, {"$set": {"status": status}})
    await audit_log(admin["id"], "report.status", f"{rid}->{status}")
    return {"ok": True}

# ---------- HEALTH ----------
@api.get("/")
async def root():
    return {"name": "Earth OS API", "status": "online", "time": now_utc().isoformat()}

@api.get("/health")
async def health():
    try:
        await db.command("ping")
        return {"db": "up", "time": now_utc().isoformat()}
    except Exception as e:
        return {"db": "down", "error": str(e)}

app.include_router(api)

# ---------- Startup ----------
@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.reports.create_index([("created_at", -1)])
    await db.alerts.create_index("user_id")
    await db.places.create_index("user_id")
    await db.audit_log.create_index([("ts", -1)])
    # Seed admin
    existing = await db.users.find_one({"email": ADMIN_EMAIL.lower()})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": ADMIN_EMAIL.lower(),
            "password_hash": hash_password(ADMIN_PASSWORD),
            "name": "Admin",
            "role": "admin",
            "created_at": now_utc().isoformat(),
        })
        logger.info(f"Seeded admin {ADMIN_EMAIL}")
    elif not verify_password(ADMIN_PASSWORD, existing["password_hash"]):
        await db.users.update_one(
            {"email": ADMIN_EMAIL.lower()},
            {"$set": {"password_hash": hash_password(ADMIN_PASSWORD), "role": "admin"}})
        logger.info("Admin password updated")

@app.on_event("shutdown")
async def on_shutdown():
    client.close()
