#!/usr/bin/env python3
"""Store a Meta *system user* token as the Worker secret META_TOKEN.

A system-user token is not tied to anyone's personal Facebook login, so it is not
invalidated by password changes or security checks (the user-token route kept dying).

Run from worker/:  python3 ../tools/meta_system_token.py
Asks for the system-user token and the app secret (both hidden). Nothing secret is printed.
"""
import getpass, json, subprocess, sys, urllib.error, urllib.parse, urllib.request

APP_ID = "1849989316134935"
PAGE_ID = "1494309847093140"
IG_ID = "17841455405508536"
G = "https://graph.facebook.com/v21.0"
NEED = {"pages_show_list", "pages_read_engagement", "pages_manage_posts", "instagram_basic", "instagram_content_publish"}


def get(path, quiet=False, **q):
    try:
        return json.load(urllib.request.urlopen(f"{G}/{path}?" + urllib.parse.urlencode(q)))
    except urllib.error.HTTPError as e:
        if quiet:
            return None
        sys.exit(f"Graph error on {path}: {e.read().decode()[:300]}")


sys_tok = getpass.getpass("System user token (hidden, paste then press Enter): ").strip()

page = get(PAGE_ID, fields="name,access_token", access_token=sys_tok)
if "access_token" not in page:
    sys.exit("The system user cannot get a Page token. Assign the Page to the system user with full control, then run again.")
print("Page:", page.get("name"))

# A token can inspect itself; only if Meta refuses do we need the app secret.
r = get("debug_token", quiet=True, input_token=page["access_token"], access_token=page["access_token"])
if r is None:
    app_secret = getpass.getpass("Meta wants the app secret for the check (hidden): ").strip()
    r = get("debug_token", input_token=page["access_token"], access_token=f"{APP_ID}|{app_secret}")
d = r["data"]
exp = d.get("expires_at", 0)
print("Token valid:", d.get("is_valid"), "| type:", d.get("type"), "| expires:", "never" if exp == 0 else exp)
missing = sorted(NEED - set(d.get("scopes", [])))
if missing:
    print("WARNING: missing permissions:", ", ".join(missing))
if not d.get("is_valid"):
    sys.exit("Token is not valid.")

ig = get(IG_ID, fields="username", access_token=page["access_token"])
print("Instagram account reachable:", ig.get("username"))

r = subprocess.run(["npx", "wrangler", "secret", "put", "META_TOKEN"], input=page["access_token"], text=True, capture_output=True)
print(("OK   " if r.returncode == 0 else "FAIL ") + "META_TOKEN")
if r.returncode:
    print(r.stderr[-400:])
