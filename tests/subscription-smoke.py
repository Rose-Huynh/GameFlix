"""Subscription API assertions against the disposable MySQL database."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
import sys
from account_test_client import login, request

root = "/api/subscriptions"
current = root + "/me"
history = current + "/history"
cancel = current + "/cancel"
token = login("updated@example.com", "updated-gameflix-password")
other = login("legacy@example.com", "old-password")


def quote(plan):
    return request(f"{root}/plans/{plan}/quote")


def select(plan, status=201, method="POST", prior=None, owner=token, **overrides):
    offer = quote(plan)
    body = {
        "planId": plan, "currentId": prior, "startDate": offer["startDate"],
        "monthlyPrice": offer["plan"]["monthlyPrice"], **overrides
    }
    return request(current, status, method, body, owner)


if "restart" in sys.argv:
    state = request(current, token=token)
    assert state["status"] == "EXPIRED"
    assert state["subscription"]["accessAvailable"] is False
    assert state["subscription"]["cancellationReason"] == "Testing cancellation"
    assert state["subscription"]["canceledAt"]
    history_entries = request(history, token=token)
    assert [entry["plan"]["id"] for entry in history_entries] == ["standard", "premium", "basic"]
    assert all(entry["status"] == "EXPIRED" for entry in history_entries)
    assert request(current, token=other)["status"] == "EXPIRED"
    assert [plan["id"] for plan in request(root + "/plans")] == ["basic", "standard"]
    request(root + "/plans/premium/quote", 404)
    request(current, 404, "POST", {"planId": "premium", "currentId": state["subscription"]["id"]}, token)
    assert select("standard", prior=state["subscription"]["id"])["status"] == "ACTIVE"
    print("Subscription history and plan availability survived restart; canceled and active periods expired as scheduled.")
    sys.exit()

plans = request(root + "/plans")
assert [(plan["id"], plan["monthlyPrice"]) for plan in plans] == [
    ("basic", 7.99), ("standard", 12.99), ("premium", 16.99)]
assert all(len(plan["benefits"]) == 4 for plan in plans)
assert request(current, token=token) == {"status": "NONE", "subscription": None}
assert request(history, token=token) == []
for path, method in ((current, "GET"), (history, "GET"), (current, "POST"), (current, "PUT"), (cancel, "POST")):
    request(path, 401, method)
request(root + "/plans/missing/quote", 404)
request(current, 404, "POST", {"planId": "missing"}, token)
request(current, 400, "POST", {}, token)
select("basic", 409, monthlyPrice=0.01)
select("basic", 409, startDate="2000-01-01")

offer = quote("basic")
body = {"planId": "basic", "startDate": offer["startDate"], "monthlyPrice": 7.99, "userId": 1}
# Each attempt holds its own connection and uses the same confirmed quote.
with ThreadPoolExecutor(max_workers=2) as pool:
    results = list(pool.map(lambda _: request(current, (201, 409), "POST", body, token), range(2)))
assert sorted(result.get("status", "CONFLICT") for result in results) == ["ACTIVE", "CONFLICT"]
basic = request(current, token=token)["subscription"]
assert basic["accessAvailable"] is True and basic["plan"]["id"] == "basic"
assert basic["startDate"] == offer["startDate"] and basic["nextBillingDate"] == offer["nextBillingDate"]
assert date.fromisoformat(basic["nextBillingDate"]) - date.fromisoformat(basic["startDate"]) >= timedelta(days=28)
assert request(current, token=other)["status"] == "NONE"
assert request(history, token=other) == []
request(cancel, 409, "POST", {"currentId": basic["id"]}, other)
select("standard", 409, prior=basic["id"])

premium = select("premium", 200, "PUT", basic["id"])["subscription"]
assert premium["plan"]["id"] == "premium"
select("premium", 409, "PUT", premium["id"])
standard = select("standard", 200, "PUT", premium["id"])["subscription"]
assert standard["plan"]["id"] == "standard"
request(cancel, 409, "POST", {"currentId": premium["id"]}, token)
request(cancel, 400, "POST", {"currentId": standard["id"], "reason": "x" * 501}, token)
canceled = request(cancel, 200, "POST", {"currentId": standard["id"], "reason": "Testing cancellation"}, token)
assert canceled["status"] == "CANCELED" and canceled["subscription"]["accessAvailable"] is True
assert canceled["subscription"]["endDate"] == standard["nextBillingDate"]
request(cancel, 409, "POST", {"currentId": standard["id"]}, token)
assert [item["status"] for item in request(history, token=token)] == ["CANCELED", "EXPIRED", "EXPIRED"]
assert select("basic", owner=other)["status"] == "ACTIVE"
print("Passed subscription plans, quotes, concurrent activation, account isolation, upgrades, downgrades, and cancellation.")
