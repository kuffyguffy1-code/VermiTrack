#!/usr/bin/env python3
"""
VermiTrack user store manager (bcrypt).

Usage:
  python manage_users.py add <username> "<Full Name>" <Student|Researcher>
  python manage_users.py verify <username>
  python manage_users.py list
  python manage_users.py remove <username>

Passwords are always prompted for (never passed on the command line)
and only the bcrypt hash is written to users.json.

Requires:  pip install bcrypt
"""
import getpass
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import bcrypt

DB_FILE = Path(__file__).with_name("users.json")
COST = 12  # bcrypt work factor (2^12 rounds)
MIN_LEN = 4  # matches minlength="4" on the register form


def load():
    if DB_FILE.exists():
        return json.loads(DB_FILE.read_text(encoding="utf-8"))
    return {"hash_algorithm": "bcrypt", "cost": COST, "users": []}


def save(db):
    DB_FILE.write_text(json.dumps(db, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def find(db, username):
    u = username.strip().lower()
    return next((x for x in db["users"] if x["username"] == u), None)


def hash_password(plain: str) -> str:
    # bcrypt only uses the first 72 bytes; encode explicitly
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt(COST)).decode("ascii")


def cmd_add(username, name, role):
    if role not in ("Student", "Researcher"):
        sys.exit("Role must be Student or Researcher.")
    db = load()
    if find(db, username):
        sys.exit(f"User '{username}' already exists.")
    pw = getpass.getpass("Password: ")
    if len(pw) < MIN_LEN:
        sys.exit(f"Password must be at least {MIN_LEN} characters.")
    if pw != getpass.getpass("Confirm password: "):
        sys.exit("Passwords do not match.")
    db["users"].append({
        "username": username.strip().lower(),
        "name": name,
        "role": role,
        "password_hash": hash_password(pw),
        "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    })
    save(db)
    print(f"Added '{username}'.")


def cmd_verify(username):
    db = load()
    user = find(db, username)
    if not user:
        sys.exit("No such user.")
    pw = getpass.getpass("Password: ")
    ok = bcrypt.checkpw(pw.encode("utf-8"), user["password_hash"].encode("ascii"))
    print("Password correct." if ok else "Wrong password.")
    sys.exit(0 if ok else 1)


def cmd_list():
    for u in load()["users"]:
        print(f"{u['username']:<15} {u['role']:<11} {u['name']}")


def cmd_remove(username):
    db = load()
    user = find(db, username)
    if not user:
        sys.exit("No such user.")
    db["users"].remove(user)
    save(db)
    print(f"Removed '{username}'.")


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] == ["add"] and len(a) == 4:
        cmd_add(*a[1:])
    elif a[:1] == ["verify"] and len(a) == 2:
        cmd_verify(a[1])
    elif a[:1] == ["list"]:
        cmd_list()
    elif a[:1] == ["remove"] and len(a) == 2:
        cmd_remove(a[1])
    else:
        print(__doc__)
