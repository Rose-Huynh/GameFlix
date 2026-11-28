"""Admin API permissions, feature gates, archival, and subscription history."""
import os
import sys
from account_test_client import login, request

root = "/api/admin"
profile = "/api/users/me"
auth = "/api/auth"
admin = login("admin-smoke@example.com", os.environ["TEST_ADMIN_PASSWORD"])
regular_email = "second-support-customer@example.com"
regular_password = "support-test-password"
target = login(regular_email, regular_password)

def api(path, status=200, method="GET", body=None, token=admin):
    return request(root + path, status, method, body, token)

def toggle(flags):
    return api("/features", 200, "PUT", {"features": flags})

if "restart" in sys.argv:
    login("admin-smoke@example.com", os.environ["ADMIN_PASSWORD"], 401)
    login("ignored-admin@example.com", os.environ["ADMIN_PASSWORD"], 401)
    print("Bootstrap administrator kept its original password and no duplicate account was created.")
    assert request("/api/features")["GAME_SEARCH"] is False
    request("/api/games?q=orbit", 503)
    assert any(item["action"] == "FEATURE_CHANGED" for item in api("/activity-logs"))
    toggle({"GAME_SEARCH": True})
    assert request("/api/games?q=orbit")[0]["title"] == "Orbit Test"
    print("Admin flags and audit records persisted after restart.")
    sys.exit()

staff = login("legacy@example.com", "old-password")
target_id = request(profile, token=target)["id"]
admin_id = request(profile, token=admin)["id"]
assert not request(profile, token=target)["admin"] and request(profile, token=admin)["admin"]
for token, status in ((None, 401), (target, 403), (staff, 403)):
    for path in ("/dashboard", "/games", "/users", "/subscriptions", "/features", "/activity-logs"):
        api(path, status, token=token)
    api("/users/1/access", status, "PUT", {"role": "ADMIN", "suspended": False}, token)
assert request("/api/support/staff/tickets", token=admin)["total"] >= 2
assert api("/dashboard")["totals"]["Total registered users"] >= 4
assert api("/dashboard")["distribution"]
assert {row["id"] for row in api("/users")} >= {admin_id, target_id}
assert "password" not in str(api(f"/users/{target_id}")).lower()

data = {"title": "Audit game", "description": "A newly managed title", "genre": "Strategy",
        "platforms": ["PC", "macOS"], "coverUrl": "/assets/hero.jpg", "releaseDate": "2026-11-27", "available": True}
api("/games", 400, "POST", dict(data, platforms=["Unsupported"]))
api("/games", 400, "POST", dict(data, coverUrl="javascript:alert(1)"))
game = api("/games", 201, "POST", data)
gid = game["id"]
assert set(request(f"/api/games/{gid}")["platforms"]) == {"PC", "macOS"}
api(f"/games/{gid}", 200, "PUT", dict(data, title="Updated audit game"))
assert request("/api/games?q=updated+audit&genre=Strategy")[0]["id"] == gid
request(f"{profile}/favorites/{gid}", 204, "PUT", token=target)
api(f"/games/{gid}/availability", 200, "PUT", {"available": False})
request(f"/api/games/{gid}", 404)
assert gid not in [row["id"] for row in request("/api/games")]
assert gid in request(profile + "/favorites", token=target)
request(f"{profile}/favorites/{gid}", 404, "PUT", token=target)
api(f"/games/{gid}/availability", 200, "PUT", {"available": True})
assert request(f"/api/games/{gid}")["title"] == "Updated audit game"

api(f"/users/{admin_id}/access", 409, "PUT", {"role": "USER", "suspended": False})
api(f"/users/{admin_id}/access", 409, "PUT", {"role": "ADMIN", "suspended": True})
api(f"/users/{target_id}", 200, "PUT", {"firstName": "Updated", "lastName": "Customer",
    "username": "second_support_customer", "email": regular_email, "role": "ADMIN"})
assert request(profile, token=target)["firstName"] == "Updated"
assert not request(profile, token=target)["admin"]
api(f"/users/{target_id}/access", 200, "PUT", {"role": "USER", "suspended": True})
request(profile, 401, token=target)
login(regular_email, regular_password, 401)
api(f"/users/{target_id}/access", 200, "PUT", {"role": "SUPPORT", "suspended": False})
request(profile, 401, token=target)
target = login(regular_email, regular_password)
assert request(profile, token=target)["supportStaff"]
api("/dashboard", 403, token=target)
api(f"/users/{target_id}/access", 200, "PUT", {"role": "USER", "suspended": False})
request(profile, 401, token=target)
target = login(regular_email, regular_password)

path = f"/subscriptions/users/{target_id}"
assert api(path)["current"]["status"] == "NONE"
quote = request("/api/subscriptions/plans/basic/quote")
start = {"planId": "basic", "currentId": None, "startDate": quote["startDate"], "monthlyPrice": quote["plan"]["monthlyPrice"]}
first = api(path, 201, "POST", start)["subscription"]
assert request("/api/subscriptions/me", token=target)["status"] == "ACTIVE"
api(path, 409, "POST", start)
basic = next(row for row in api("/subscription-plans") if row["id"] == "basic")
api("/subscription-plans/basic", 200, "PUT", dict(basic, name="Revised Basic", monthlyPrice=9.99, benefits=["Revised benefit"]))
retained = request("/api/subscriptions/me", token=target)["subscription"]
assert retained["plan"] == first["plan"] and retained["monthlyPrice"] == 7.99
quote = request("/api/subscriptions/plans/standard/quote")
second = api(path, 200, "PUT", {"planId": "standard", "currentId": first["id"],
    "startDate": quote["startDate"], "monthlyPrice": quote["plan"]["monthlyPrice"]})["subscription"]
assert api("/subscriptions") and len(api(path)["history"]) == 2

keys = ["REGISTRATION", "CATALOG", "GAME_SEARCH", "FAVORITES", "SUBSCRIPTION_ACTIVATE", "SUBSCRIPTION_CHANGE", "SUPPORT_CREATE"]
toggle(dict.fromkeys(keys, False))
assert all(value is False for value in request("/api/features").values())
request(auth + "/register", 503, "POST", {})
request("/api/games", 503)
request(f"/api/games/{gid}", 503)
request(profile + "/favorites", 503, token=target)
request(f"{profile}/favorites/{gid}", 503, "DELETE", token=target)
request("/api/subscriptions/me", 503, "POST", {}, target)
request("/api/subscriptions/me", 503, "PUT", {}, target)
request("/api/support/tickets", 503, "POST", {}, target)
assert request("/api/support/tickets", token=target) == []
assert request(profile, token=target)["email"] == regular_email
request("/api/subscriptions/me/cancel", 200, "POST", {"currentId": second["id"]}, target)
third = api(path, 201, "POST", dict(start, currentId=second["id"], monthlyPrice=9.99))["subscription"]
api(path + "/cancel", 200, "POST", {"currentId": third["id"], "reason": "Private cancellation reason"})
assert request("/api/subscriptions/me", token=target)["status"] == "CANCELED"
toggle({key: True for key in keys if key != "GAME_SEARCH"})
request("/api/games?q=orbit", 503)
assert request("/api/games")
api("/features", 400, "PUT", {"features": {"LOGOUT": False}})
api("/subscription-plans/basic", 200, "PUT", basic)
activity = api("/activity-logs")
assert {"GAME_CREATED", "GAME_UPDATED", "GAME_ARCHIVED", "GAME_RESTORED", "USER_UPDATED", "USER_SUSPENDED",
    "USER_REACTIVATED", "USER_ROLE_CHANGED", "SUBSCRIPTION_ACTIVATED", "SUBSCRIPTION_CHANGED", "PLAN_UPDATED",
    "SUBSCRIPTION_CANCELED", "FEATURE_CHANGED"} <= {row["action"] for row in activity}
assert "Private cancellation reason" not in str(activity) and regular_password not in str(activity)
print("Admin game lifecycle, access controls, account protection, subscriptions, flags, and audit passed.")
