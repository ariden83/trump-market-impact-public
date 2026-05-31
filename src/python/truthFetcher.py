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


def do_fetch(account, since_id=None, before_id=None):
    Api = _import_api()
    token = os.environ.get("TRUTHSOCIAL_TOKEN")
    if not token:
        sys.stderr.write("Missing Truth Social token\n")
        sys.exit(2)
    api = Api(token=token)
    statuses = []
    try:
        if before_id is not None:
            # One page strictly older than before_id (max_id pagination).
            user_id = api.lookup(account)["id"]
            page = api._get(
                f"/v1/accounts/{user_id}/statuses?exclude_replies=true",
                params={"max_id": before_id},
            )
            raw = page if isinstance(page, list) else []
            for status in raw:
                statuses.append(_normalize(status, account))
        else:
            for i, status in enumerate(
                api.pull_statuses(account, replies=False, verbose=False, since_id=since_id)
            ):
                statuses.append(_normalize(status, account))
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


def do_status(status_id):
    Api = _import_api()
    token = os.environ.get("TRUTHSOCIAL_TOKEN")
    if not token:
        sys.stderr.write("Missing Truth Social token\n")
        sys.exit(2)
    if not status_id:
        sys.stderr.write("Missing status id\n")
        sys.exit(1)
    api = Api(token=token)
    try:
        st = api._get(f"/v1/statuses/{status_id}")
    except Exception as e:
        msg = str(e)
        sys.stderr.write(f"status fetch failed: {msg}\n")
        low = msg.lower()
        if "401" in msg or "unauthor" in low or "auth" in low or "token" in low:
            sys.exit(2)
        sys.exit(1)
    if not isinstance(st, dict):
        print(json.dumps([]))
        return
    account = (st.get("account") or {}).get("username", "realDonaldTrump")
    print(json.dumps([_normalize(st, account)]))


def _extract_text(status):
    content = status.get("content") or ""
    if content.strip():
        return content
    reblog = status.get("reblog") or {}
    if (reblog.get("content") or "").strip():
        orig = (reblog.get("account") or {}).get("username") or "?"
        return f"<p>\U0001F501 @{orig}:</p>" + reblog.get("content")
    quote = status.get("quote") or {}
    if (quote.get("content") or "").strip():
        orig = (quote.get("account") or {}).get("username") or "?"
        return f"<p>↪️ @{orig}:</p>" + quote.get("content")
    media = status.get("media_attachments") or []
    if media:
        kinds = ", ".join(sorted({m.get("type", "media") for m in media}))
        desc = next((m.get("description") for m in media if m.get("description")), None)
        return f"<p>[{kinds}{': ' + desc if desc else ''}]</p>"
    card = status.get("card") or {}
    if card.get("title") or card.get("description"):
        return f"<p>\U0001F517 {card.get('title', '')} {card.get('description', '')}</p>".strip()
    return ""


def _normalize(status, account):
    return {
        "id": status.get("id"),
        "created_at": status.get("created_at"),
        "content": _extract_text(status),
        "url": status.get("url"),
        "account": {"username": (status.get("account") or {}).get("username", account)},
    }


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "fetch"
    if cmd == "login":
        do_login()
    elif cmd == "fetch":
        account = sys.argv[2] if len(sys.argv) > 2 else "realDonaldTrump"
        since_id = None
        before_id = None
        if "--since" in sys.argv:
            since_id = sys.argv[sys.argv.index("--since") + 1]
        if "--before" in sys.argv:
            before_id = sys.argv[sys.argv.index("--before") + 1]
        do_fetch(account, since_id=since_id, before_id=before_id)
    elif cmd == "status":
        status_id = sys.argv[2] if len(sys.argv) > 2 else None
        do_status(status_id)
    else:
        sys.stderr.write(f"Unknown command: {cmd}\n")
        sys.exit(1)


if __name__ == "__main__":
    main()
