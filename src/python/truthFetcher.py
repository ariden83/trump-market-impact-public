# src/python/truthFetcher.py
# Reads recent statuses for a Truth Social account via truthbrush and prints them
# as a JSON array on stdout. Requires TRUTHSOCIAL_USERNAME / TRUTHSOCIAL_PASSWORD
# in the environment. Usage: python3 truthFetcher.py realDonaldTrump
import sys
import json
import os


def main():
    account = sys.argv[1] if len(sys.argv) > 1 else "realDonaldTrump"
    try:
        from truthbrush.api import Api
    except Exception as e:  # truthbrush not installed
        print(json.dumps([]))
        sys.stderr.write(f"truthbrush import failed: {e}\n")
        return

    username = os.environ.get("TRUTHSOCIAL_USERNAME")
    password = os.environ.get("TRUTHSOCIAL_PASSWORD")
    if not username or not password:
        print(json.dumps([]))
        sys.stderr.write("Missing Truth Social credentials\n")
        return

    api = Api(username, password)
    statuses = []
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

    print(json.dumps(statuses))


if __name__ == "__main__":
    main()
