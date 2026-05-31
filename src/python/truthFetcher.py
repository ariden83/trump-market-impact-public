# src/python/truthFetcher.py
# Two subcommands:
#   login            -> reads TRUTHSOCIAL_USERNAME/PASSWORD from env,
#                       prints {"token": "..."} on success.
#   fetch <account>  -> reads TRUTHSOCIAL_TOKEN from env, prints a JSON array
#                       of statuses.
# Exit codes: 0 ok, 1 transient/other failure, 2 auth failure (re-login needed).
import sys
import json
import os


def _import_api():
    try:
        from truthbrush.api import Api
        return Api
    except Exception as e:  # truthbrush not installed
        sys.stderr.write(f"truthbrush import failed: {e}\n")
        sys.exit(1)


def do_login():
    Api = _import_api()
    username = os.environ.get("TRUTHSOCIAL_USERNAME")
    password = os.environ.get("TRUTHSOCIAL_PASSWORD")
    if not username or not password:
        print(json.dumps({"error": "Missing Truth Social credentials"}))
        sys.stderr.write("Missing Truth Social credentials\n")
        sys.exit(1)
    try:
        # truthbrush's get_auth_id takes the creds as method args (not via the
        # constructor) and returns the session token.
        token = Api().get_auth_id(username, password)
    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.stderr.write(f"login failed: {e}\n")
        sys.exit(2)
    if not token:
        print(json.dumps({"error": "login returned no token"}))
        sys.stderr.write("login returned no token\n")
        sys.exit(2)
    print(json.dumps({"token": token}))


def do_fetch(account):
    Api = _import_api()
    token = os.environ.get("TRUTHSOCIAL_TOKEN")
    if not token:
        sys.stderr.write("Missing Truth Social token\n")
        sys.exit(2)
    api = Api(token=token)
    statuses = []
    try:
        for i, status in enumerate(api.pull_statuses(account, replies=False, verbose=False)):
            statuses.append({
                "id": status.get("id"),
                "created_at": status.get("created_at"),
                "content": status.get("content", ""),
                "url": status.get("url"),
                "account": {"username": (status.get("account") or {}).get("username", account)},
            })
            if i >= 19:
                break
    except Exception as e:
        msg = str(e)
        sys.stderr.write(f"fetch failed: {msg}\n")
        low = msg.lower()
        if "401" in msg or "unauthor" in low or "auth" in low or "token" in low:
            sys.exit(2)
        sys.exit(1)
    print(json.dumps(statuses))


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "fetch"
    if cmd == "login":
        do_login()
    elif cmd == "fetch":
        account = sys.argv[2] if len(sys.argv) > 2 else "realDonaldTrump"
        do_fetch(account)
    else:
        sys.stderr.write(f"Unknown command: {cmd}\n")
        sys.exit(1)


if __name__ == "__main__":
    main()
