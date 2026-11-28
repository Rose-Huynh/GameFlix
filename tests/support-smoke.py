"""Support ticket authorization, lifecycle, and persistence assertions."""
import sys
from account_test_client import login, request

base = "/api/support"
customer = base + "/tickets"
staff = base + "/staff/tickets"
account = "/api/users/me"
owner = login("updated@example.com", "updated-gameflix-password")
other = login("second-support-customer@example.com", "support-test-password") if "restart" in sys.argv else None
agent = login("legacy@example.com", "old-password")
payload = {"subject": "Controller question", "category": "TECHNICAL",
           "description": "Controller input needs investigation.", "gameId": 1, "additionalInfo": "PC"}

if "restart" in sys.argv:
    queue = request(staff, token=agent)
    assert queue["total"] == 2 and queue["counts"]["CLOSED"] == 1
    ticket = next(item for item in queue["tickets"] if item["status"] == "CLOSED")
    detail = request(f'{customer}/{ticket["id"]}', token=owner)
    assert detail["ticket"]["priority"] == "HIGH" and detail["closedAt"]
    assert any(event["role"] == "SUPPORT" and event["content"] == "Please try again." for event in detail["conversation"])
    request(f'{customer}/{ticket["id"]}', 404, token=other)
    assert request(account, token=owner)["unresolvedTickets"] == 1
    print("Tickets, assignments, counts, and conversation survived restart.")
    sys.exit()

request("/api/auth/register", 201, "POST", {
    "profile": {"firstName": "Other", "lastName": "Customer", "username": "second_support_customer",
                "email": "second-support-customer@example.com", "accountRole": "SUPPORT"},
    "password": "support-test-password", "confirmPassword": "support-test-password", "acceptTerms": True})
other = login("second-support-customer@example.com", "support-test-password")
assert request(account, token=agent)["supportStaff"]
assert not request(account, token=other)["supportStaff"]
for path, method in ((customer, "GET"), (customer, "POST"), (staff, "GET"), (base + "/staff/assignees", "GET")):
    request(path, 401, method)
request(staff, 403, token=owner)
request(base + "/staff/assignees", 403, token=other)
assert request(customer, token=owner) == []
assert {"subject", "description", "category"} <= request(customer, 400, "POST", {}, owner)["fields"].keys()
assert "gameId" in request(customer, 400, "POST", dict(payload, gameId=999999), owner)["fields"]
request(customer, 400, "POST", dict(payload, category="bogus"), owner)

result = request(customer, 201, "POST", dict(payload, customerId=1, status="CLOSED", priority="URGENT"), owner)
ticket = result["ticket"]
assert ticket["status"] == "OPEN" and ticket["priority"] == "NORMAL" and ticket["number"].startswith("GF-")
assert result["relatedGame"]["id"] == 1
assert result["description"] == payload["description"] and result["additionalInfo"] == "PC"
second = request(customer, 201, "POST", dict(payload, subject="Separate question"), owner)["ticket"]
assert second["number"] != ticket["number"]
assert [item["id"] for item in request(customer, token=owner)] == [second["id"], ticket["id"]]
assert request(customer, token=other) == []
assert request(account, token=owner)["unresolvedTickets"] == 2

path = f'{customer}/{ticket["id"]}'
staff_path = f'{staff}/{ticket["id"]}'
request(path, 404, token=other)
request(path + "/messages", 404, "POST", {"content": "forged"}, other)
request(path + "/status", 404, "PUT", {"status": "CLOSED"}, other)
request(staff_path, 403, token=owner)
request(staff_path + "/management", 403, "PUT", {"priority": "URGENT"}, owner)
request(staff_path + "/status", 403, "PUT", {"status": "CLOSED"}, owner)
request(staff_path + "/messages", 403, "POST", {"content": "forged staff response"}, owner)
request(path + "/status", 409, "PUT", {"status": "CLOSED"}, owner)
request(path + "/messages", 400, "POST", {"content": "  "}, owner)
manager, = request(base + "/staff/assignees", token=agent)
other_id = request(account, token=other)["id"]
request(staff_path + "/management", 400, "PUT", {"assignedId": other_id, "priority": "HIGH"}, agent)
managed = request(staff_path + "/management", 200, "PUT", {"assignedId": manager["id"], "priority": "HIGH"}, agent)
assert managed["ticket"]["assigned"] == manager and managed["ticket"]["priority"] == "HIGH"
request(staff_path + "/messages", 200, "POST", {"content": "Please try again."}, agent)
request(staff_path + "/status", 200, "PUT", {"status": "AWAITING_CUSTOMER"}, agent)
reply = request(path + "/messages", 200, "POST", {"content": "<script>Plain text</script>"}, owner)
assert reply["ticket"]["status"] == "IN_PROGRESS"
assert [event["role"] for event in reply["conversation"]] == ["SUPPORT", "SUPPORT", "CUSTOMER", "CUSTOMER"]
assert reply["conversation"][2]["content"] == "<script>Plain text</script>"
assert reply["conversation"][-1]["previousStatus"] == "AWAITING_CUSTOMER"
assert reply["ticket"]["updatedAt"] >= ticket["updatedAt"]
resolved = request(staff_path + "/status", 200, "PUT", {"status": "RESOLVED"}, agent)
assert resolved["resolvedAt"] and request(account, token=owner)["unresolvedTickets"] == 1
reopened = request(path + "/status", 200, "PUT", {"status": "IN_PROGRESS"}, owner)
assert reopened["ticket"]["status"] == "IN_PROGRESS" and request(account, token=owner)["unresolvedTickets"] == 2
request(staff_path + "/status", 200, "PUT", {"status": "RESOLVED"}, agent)
closed = request(path + "/status", 200, "PUT", {"status": "CLOSED"}, owner)
assert closed["closedAt"] and closed["resolvedAt"]
request(path + "/messages", 409, "POST", {"content": "Closed reply"}, owner)
request(path + "/status", 409, "PUT", {"status": "IN_PROGRESS"}, owner)
reopened = request(staff_path + "/status", 200, "PUT", {"status": "IN_PROGRESS"}, agent)
assert reopened["closedAt"] is None
request(staff_path + "/status", 200, "PUT", {"status": "CLOSED"}, agent)
assert request(account, token=owner)["unresolvedTickets"] == 1
print("Passed ticket creation, validation, unique IDs, customer isolation, staff access, messages, assignment, transitions, and counts.")
