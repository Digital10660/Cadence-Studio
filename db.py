# -*- coding: utf-8 -*-
"""
Cadence — local database (SQLite, works fully offline).

  data/cadence.db
    users     : accounts (email + name + salted PBKDF2 password hash)
    sessions  : login sessions (random token stored in an HttpOnly cookie)
    projects  : video projects, one JSON document per project, per user
    kv        : per-user documents (saved styles, brand kits)

The first account created inherits the projects/styles/brands that existed
before accounts were added (data/projects/*.json, styles.json, brands.json).
"""
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import threading
import time

_lock = threading.Lock()
_db_path = None
SESSION_DAYS = 30
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _conn():
    c = sqlite3.connect(_db_path, timeout=10)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys = ON")
    return c


def init(data_dir):
    global _db_path
    _db_path = os.path.join(data_dir, "cadence.db")
    with _lock, _conn() as c:
        c.executescript("""
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
            pw_hash TEXT NOT NULL, created REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            expires REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS projects (
            id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            name TEXT NOT NULL, data TEXT NOT NULL, updated REAL NOT NULL,
            PRIMARY KEY (user_id, id));
        CREATE TABLE IF NOT EXISTS kv (
            user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            k TEXT NOT NULL, v TEXT NOT NULL, PRIMARY KEY (user_id, k));
        CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id, updated DESC);
        """)
        c.executescript("""
        CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, ts REAL NOT NULL, user_id TEXT, type TEXT NOT NULL, meta TEXT);
        CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts DESC);
        CREATE INDEX IF NOT EXISTS idx_events_user ON events(user_id, ts DESC);
        CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);
        """)
        cols = {r[1] for r in c.execute("PRAGMA table_info(users)")}
        for col, ddl in (("role", "TEXT NOT NULL DEFAULT 'user'"), ("plan", "TEXT NOT NULL DEFAULT 'free'"),
                         ("plan_until", "REAL"), ("last_seen", "REAL"), ("disabled", "INTEGER NOT NULL DEFAULT 0"),
                         ("exports", "INTEGER NOT NULL DEFAULT 0")):
            if col not in cols:
                c.execute(f"ALTER TABLE users ADD COLUMN {col} {ddl}")
        # the very first account is the owner / admin
        if not c.execute("SELECT 1 FROM users WHERE role = 'admin'").fetchone():
            c.execute("UPDATE users SET role = 'admin' WHERE id = (SELECT id FROM users ORDER BY created LIMIT 1)")


# ---------------------------------------------------------------- activity log & app settings
DEFAULT_SETTINGS = {"app_name": "Kadro", "currency": "EUR", "price_pro": 19.0, "price_business": 49.0,
                    "signups_open": True, "trial_days": 0, "free_exports_month": 10,
                    "free_max_duration": 90, "free_brand_kits": 1}


def log(c, uid, typ, meta=None):
    c.execute("INSERT INTO events (ts, user_id, type, meta) VALUES (?,?,?,?)",
              (time.time(), uid, typ, json.dumps(meta, ensure_ascii=False) if meta else None))


def get_settings():
    with _lock, _conn() as c:
        rows = {r["k"]: json.loads(r["v"]) for r in c.execute("SELECT k, v FROM settings")}
    return {**DEFAULT_SETTINGS, **rows}


def set_settings(changes, me):
    out = {}
    for k, v in (changes or {}).items():
        if k not in DEFAULT_SETTINGS:
            continue
        d = DEFAULT_SETTINGS[k]
        try:
            v = bool(v) if isinstance(d, bool) else type(d)(v)
        except Exception:
            raise AuthError(f"Valeur invalide pour {k}.")
        if isinstance(v, (int, float)) and not isinstance(v, bool) and v < 0:
            raise AuthError("Les valeurs ne peuvent pas être négatives.")
        out[k] = v
    with _lock, _conn() as c:
        for k, v in out.items():
            c.execute("INSERT INTO settings VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", (k, json.dumps(v)))
        if out:
            log(c, me, "settings", out)


# ---------------------------------------------------------------- passwords
def _hash(pw, salt=None, it=240000):
    salt = salt or secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode("utf-8"), salt, it)
    return f"pbkdf2${it}${salt.hex()}${dk.hex()}"


def _check(pw, stored):
    try:
        _, it, salt, dk = stored.split("$")
        return hmac.compare_digest(_hash(pw, bytes.fromhex(salt), int(it)).split("$")[3], dk)
    except Exception:
        return False


# ---------------------------------------------------------------- accounts
class AuthError(Exception):
    pass


def register(email, name, password, legacy_dir=None):
    email = (email or "").strip().lower()
    name = (name or "").strip() or email.split("@")[0]
    if not EMAIL_RE.match(email):
        raise AuthError("Adresse e-mail invalide.")
    if len(password or "") < 8:
        raise AuthError("Le mot de passe doit contenir au moins 8 caractères.")
    uid = secrets.token_hex(8)
    cfg = get_settings()
    with _lock, _conn() as c:
        if c.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
            raise AuthError("Un compte existe déjà avec cette adresse.")
        first = c.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0
        if not first and not cfg["signups_open"]:
            raise AuthError("Les inscriptions sont fermées pour le moment.")
        c.execute("INSERT INTO users (id, email, name, pw_hash, created, role) VALUES (?,?,?,?,?,?)",
                  (uid, email, name, _hash(password), time.time(), "admin" if first else "user"))
        if not first and cfg["trial_days"] > 0:
            c.execute("UPDATE users SET plan = 'pro', plan_until = ? WHERE id = ?", (time.time() + cfg["trial_days"] * 86400, uid))
        log(c, uid, "signup", {"email": email})
    if first and legacy_dir:
        _adopt_legacy(uid, legacy_dir)
    return login(email, password)


_fails = {}


def login(email, password):
    email = (email or "").strip().lower()
    now = time.time()
    recent = [x for x in _fails.get(email, []) if now - x < 600]
    if len(recent) >= 8:
        raise AuthError("Trop de tentatives. Réessaie dans quelques minutes.")
    with _lock, _conn() as c:
        u = c.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not u or not _check(password or "", u["pw_hash"]):
            _fails[email] = recent + [now]
            raise AuthError("E-mail ou mot de passe incorrect.")
        if u["disabled"]:
            raise AuthError("Ce compte est suspendu. Contacte l'administrateur.")
        _fails.pop(email, None)
        log(c, u["id"], "login")
        token = secrets.token_urlsafe(32)
        c.execute("DELETE FROM sessions WHERE expires < ?", (time.time(),))
        c.execute("INSERT INTO sessions VALUES (?,?,?)", (token, u["id"], time.time() + SESSION_DAYS * 86400))
        return token, _public(u)


def _public(u):
    plan = u["plan"]
    if plan != "free" and u["plan_until"] and u["plan_until"] < time.time():
        plan = "free"
    return {"id": u["id"], "email": u["email"], "name": u["name"], "role": u["role"], "plan": plan}


def user_for(token):
    if not token:
        return None
    now = time.time()
    with _lock, _conn() as c:
        r = c.execute("SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id "
                      "WHERE s.token = ? AND s.expires > ? AND u.disabled = 0", (token, now)).fetchone()
        if not r:
            return None
        if not r["last_seen"] or now - r["last_seen"] > 60:
            c.execute("UPDATE users SET last_seen = ? WHERE id = ?", (now, r["id"]))
        return _public(r)


# ---------------------------------------------------------------- admin
def count_export(uid):
    with _lock, _conn() as c:
        c.execute("UPDATE users SET exports = exports + 1 WHERE id = ?", (uid,))
        log(c, uid, "export")


def admin_overview():
    now = time.time()
    with _lock, _conn() as c:
        users = [dict(r) for r in c.execute(
            "SELECT u.id, u.email, u.name, u.role, u.plan, u.plan_until, u.created, u.last_seen, u.disabled, u.exports, "
            "(SELECT COUNT(*) FROM projects p WHERE p.user_id = u.id) AS projects FROM users u ORDER BY u.created DESC")]
    for u in users:
        if u["plan"] != "free" and u["plan_until"] and u["plan_until"] < now:
            u["expired"] = True
    paying = [u for u in users if u["plan"] != "free" and not u.get("expired") and not u["disabled"]]
    stats = {
        "users": len(users),
        "active7": sum(1 for u in users if u["last_seen"] and now - u["last_seen"] < 7 * 86400),
        "new30": sum(1 for u in users if now - u["created"] < 30 * 86400),
        "paying": len(paying),
        "byPlan": {p: sum(1 for u in paying if u["plan"] == p) for p in ("pro", "business")},
        "projects": sum(u["projects"] for u in users),
        "exports": sum(u["exports"] for u in users),
    }
    return {"stats": stats, "users": users}


PLANS = ("free", "pro", "business")


def month_start(now=None):
    t = time.localtime(now or time.time())
    return time.mktime((t.tm_year, t.tm_mon, 1, 0, 0, 0, 0, 0, -1))


def quota(user):
    """What the user's plan allows right now (None = unlimited)."""
    cfg = get_settings()
    free = user.get("plan", "free") == "free" and user.get("role") != "admin"  # the owner is never limited
    with _lock, _conn() as c:
        used = c.execute("SELECT COUNT(*) FROM events WHERE user_id = ? AND type = 'export' AND ts >= ?",
                         (user["id"], month_start())).fetchone()[0]
    return {"plan": user.get("plan", "free"), "exportsUsed": used,
            "exportsLimit": int(cfg["free_exports_month"]) if free else None,
            "maxDuration": int(cfg["free_max_duration"]) if free else None,
            "brandKits": int(cfg["free_brand_kits"]) if free else None,
            "premiumStyles": not free}


def _series(c, typ, days=30, distinct=False):
    now = time.time()
    start = now - days * 86400
    marks = ",".join("?" * len(typ))
    rows = c.execute(f"SELECT ts, user_id FROM events WHERE type IN ({marks}) AND ts >= ?", (*typ, start)).fetchall()
    buckets = [set() if distinct else 0 for _ in range(days)]
    for r in rows:
        i = min(days - 1, int((r["ts"] - start) // 86400))
        if distinct:
            buckets[i].add(r["user_id"])
        else:
            buckets[i] += 1
    return [len(b) if distinct else b for b in buckets]


def admin_dashboard():
    base = admin_overview()
    cfg = get_settings()
    now = time.time()
    price = {"pro": cfg["price_pro"], "business": cfg["price_business"]}
    paying = [u for u in base["users"] if u["plan"] != "free" and not u.get("expired") and not u["disabled"]]
    with _lock, _conn() as c:
        series = {"signups": _series(c, ("signup",)), "active": _series(c, ("login", "export", "project"), distinct=True),
                  "exports": _series(c, ("export",))}
        recent = [dict(r) for r in c.execute("SELECT e.ts, e.type, e.meta, u.name, u.email FROM events e LEFT JOIN users u ON u.id = e.user_id ORDER BY e.ts DESC LIMIT 12")]
    base["stats"]["mrr"] = round(sum(price.get(u["plan"], 0) for u in paying), 2)
    base["stats"]["expiring"] = [u for u in paying if u["plan_until"] and 0 < u["plan_until"] - now < 7 * 86400]
    base["stats"]["conversion"] = round(100 * len(paying) / max(1, len(base["users"])), 1)
    base.update(series=series, recent=recent, settings=cfg)
    return base


def admin_user_detail(uid):
    with _lock, _conn() as c:
        u = c.execute("SELECT id, email, name, role, plan, plan_until, created, last_seen, disabled, exports FROM users WHERE id = ?", (uid,)).fetchone()
        if not u:
            return None
        projects = [dict(r) for r in c.execute("SELECT id, name, updated FROM projects WHERE user_id = ? ORDER BY updated DESC", (uid,))]
        events = [dict(r) for r in c.execute("SELECT ts, type, meta FROM events WHERE user_id = ? ORDER BY ts DESC LIMIT 40", (uid,))]
        sessions = c.execute("SELECT COUNT(*) FROM sessions WHERE user_id = ? AND expires > ?", (uid, time.time())).fetchone()[0]
    return {"user": dict(u), "projects": projects, "events": events, "sessions": sessions}


def admin_events(limit=200, typ=None):
    q = "SELECT e.ts, e.type, e.meta, e.user_id, u.name, u.email FROM events e LEFT JOIN users u ON u.id = e.user_id"
    args = []
    if typ:
        q += " WHERE e.type = ?"
        args.append(typ)
    q += " ORDER BY e.ts DESC LIMIT ?"
    args.append(int(limit))
    with _lock, _conn() as c:
        return [dict(r) for r in c.execute(q, args)]


def admin_delete_user(uid, me):
    if uid == me:
        raise AuthError("Tu ne peux pas supprimer ton propre compte.")
    with _lock, _conn() as c:
        u = c.execute("SELECT email FROM users WHERE id = ?", (uid,)).fetchone()
        if not u:
            raise AuthError("Utilisateur introuvable.")
        c.execute("DELETE FROM users WHERE id = ?", (uid,))
        log(c, me, "admin_delete", {"email": u["email"]})


def admin_reset_password(uid, me):
    temp = secrets.token_urlsafe(7)
    with _lock, _conn() as c:
        if not c.execute("SELECT 1 FROM users WHERE id = ?", (uid,)).fetchone():
            raise AuthError("Utilisateur introuvable.")
        c.execute("UPDATE users SET pw_hash = ? WHERE id = ?", (_hash(temp), uid))
        c.execute("DELETE FROM sessions WHERE user_id = ?", (uid,))
        log(c, uid, "admin_reset", {"by": me})
    return temp


def admin_update(uid, changes, me):
    sets, vals = [], []
    if "plan" in changes:
        if changes["plan"] not in PLANS:
            raise AuthError("Formule inconnue.")
        sets.append("plan = ?"); vals.append(changes["plan"])
    if "plan_until" in changes:
        sets.append("plan_until = ?"); vals.append(float(changes["plan_until"]) if changes["plan_until"] else None)
    if "disabled" in changes:
        if uid == me and changes["disabled"]:
            raise AuthError("Tu ne peux pas suspendre ton propre compte.")
        sets.append("disabled = ?"); vals.append(1 if changes["disabled"] else 0)
    if "role" in changes:
        if changes["role"] not in ("user", "admin"):
            raise AuthError("Rôle inconnu.")
        if uid == me and changes["role"] != "admin":
            raise AuthError("Tu ne peux pas retirer ton propre accès admin.")
        sets.append("role = ?"); vals.append(changes["role"])
    if not sets:
        return
    with _lock, _conn() as c:
        c.execute(f"UPDATE users SET {', '.join(sets)} WHERE id = ?", (*vals, uid))
        meta = {k: changes[k] for k in changes if k in ("plan", "plan_until", "disabled", "role")}
        meta["by"] = me
        log(c, uid, "admin_change", meta)
        if changes.get("disabled"):
            c.execute("DELETE FROM sessions WHERE user_id = ?", (uid,))


def logout(token):
    with _lock, _conn() as c:
        c.execute("DELETE FROM sessions WHERE token = ?", (token,))


def has_users():
    with _lock, _conn() as c:
        return c.execute("SELECT COUNT(*) FROM users").fetchone()[0] > 0


# ---------------------------------------------------------------- projects
def list_projects(uid):
    with _lock, _conn() as c:
        rows = c.execute("SELECT id, name, updated, data FROM projects WHERE user_id = ? ORDER BY updated DESC", (uid,)).fetchall()
    out = []
    for r in rows:
        try:
            main = json.loads(r["data"]).get("main") or {}
        except Exception:
            main = {}
        out.append({"id": r["id"], "name": r["name"], "updated": r["updated"], "thumb": main.get("url") if isinstance(main, dict) else None})
    return out


def get_project(uid, pid):
    with _lock, _conn() as c:
        r = c.execute("SELECT data FROM projects WHERE user_id = ? AND id = ?", (uid, pid)).fetchone()
    return json.loads(r["data"]) if r else None


def save_project(uid, pid, data):
    name = str((data or {}).get("name") or "Projet sans titre")[:200]
    with _lock, _conn() as c:
        if not c.execute("SELECT 1 FROM projects WHERE user_id = ? AND id = ?", (uid, pid)).fetchone():
            log(c, uid, "project", {"name": name})
        c.execute("INSERT INTO projects VALUES (?,?,?,?,?) ON CONFLICT(user_id, id) DO UPDATE SET "
                  "name = excluded.name, data = excluded.data, updated = excluded.updated",
                  (pid, uid, name, json.dumps(data, ensure_ascii=False), time.time()))


def delete_project(uid, pid):
    with _lock, _conn() as c:
        c.execute("DELETE FROM projects WHERE user_id = ? AND id = ?", (uid, pid))


# ---------------------------------------------------------------- per-user documents (styles, brands)
def get_doc(uid, key, default):
    with _lock, _conn() as c:
        r = c.execute("SELECT v FROM kv WHERE user_id = ? AND k = ?", (uid, key)).fetchone()
    return json.loads(r["v"]) if r else default


def set_doc(uid, key, value):
    with _lock, _conn() as c:
        c.execute("INSERT INTO kv VALUES (?,?,?) ON CONFLICT(user_id, k) DO UPDATE SET v = excluded.v",
                  (uid, key, json.dumps(value, ensure_ascii=False)))


def _adopt_legacy(uid, data_dir):
    """Give the very first account everything created before accounts existed."""
    pdir = os.path.join(data_dir, "projects")
    if os.path.isdir(pdir):
        for n in os.listdir(pdir):
            if n.endswith(".json"):
                try:
                    with open(os.path.join(pdir, n), encoding="utf-8") as f:
                        save_project(uid, n[:-5], json.load(f))
                except Exception:
                    pass
    for key, fn in (("styles", "styles.json"), ("brands", "brands.json")):
        fp = os.path.join(data_dir, fn)
        if os.path.exists(fp):
            try:
                with open(fp, encoding="utf-8") as f:
                    set_doc(uid, key, json.load(f))
            except Exception:
                pass
