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
        cols = {r[1] for r in c.execute("PRAGMA table_info(users)")}
        for col, ddl in (("role", "TEXT NOT NULL DEFAULT 'user'"), ("plan", "TEXT NOT NULL DEFAULT 'free'"),
                         ("plan_until", "REAL"), ("last_seen", "REAL"), ("disabled", "INTEGER NOT NULL DEFAULT 0"),
                         ("exports", "INTEGER NOT NULL DEFAULT 0")):
            if col not in cols:
                c.execute(f"ALTER TABLE users ADD COLUMN {col} {ddl}")
        # the very first account is the owner / admin
        if not c.execute("SELECT 1 FROM users WHERE role = 'admin'").fetchone():
            c.execute("UPDATE users SET role = 'admin' WHERE id = (SELECT id FROM users ORDER BY created LIMIT 1)")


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
    with _lock, _conn() as c:
        if c.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
            raise AuthError("Un compte existe déjà avec cette adresse.")
        first = c.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0
        c.execute("INSERT INTO users (id, email, name, pw_hash, created, role) VALUES (?,?,?,?,?,?)",
                  (uid, email, name, _hash(password), time.time(), "admin" if first else "user"))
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
